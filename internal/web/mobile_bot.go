package web

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// mobileConsoleKey is private to the Android host middleware. A client-supplied
// header, workbench token or user agent cannot opt into this session.
type mobileConsoleKey struct{}

// MobileSessionHandler authenticates the launcher's WebView before account
// setup. Only a derived identifier is used for robot console cookie isolation.
func MobileSessionHandler(next http.Handler, secret string) http.Handler {
	android := os.Getenv("ALX_ANDROID_PROOT") == "1"
	binding := fmt.Sprintf("android:%x", sha256.Sum256([]byte(secret)))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie("alx_mobile")
		if secret == "" || err != nil || subtle.ConstantTimeCompare([]byte(cookie.Value), []byte(secret)) != 1 {
			http.Error(w, "无效的本地会话", http.StatusForbidden)
			return
		}
		if android {
			r = r.WithContext(context.WithValue(r.Context(), mobileConsoleKey{}, binding))
		}
		next.ServeHTTP(w, r)
	})
}

// Only the unchanged Android seed may skip dependency synchronization.
// User-installed plugins and edited manifests follow normal project rules.
func offlineSeed(root string) bool {
	if os.Getenv("ALX_ANDROID_PROOT") != "1" {
		return false
	}
	data, err := os.ReadFile(filepath.Join(root, ".alx-seed"))
	if err != nil {
		return false
	}
	var fingerprint strings.Builder
	for _, name := range []string{"package.json", "yarn.lock", "index.js"} {
		content, err := os.ReadFile(filepath.Join(root, name))
		if err != nil {
			return false
		}
		fmt.Fprintf(&fingerprint, "%x\n", sha256.Sum256(content))
	}
	entries, err := os.ReadDir(filepath.Join(root, "packages"))
	return err == nil && len(entries) == 0 && fingerprint.String() == string(data)
}

func (s *server) prepareLaunchDependencies(root string) (string, error) {
	if offlineSeed(root) {
		missing, err := s.robots.RuntimeDependencies(root)
		if err == nil && len(missing) == 0 {
			return "已使用预装离线依赖", nil
		}
	}
	return s.robots.EnsureRuntimeDependencies(root)
}

// StartMobileBot uses the normal X foreground task, including port checks,
// managed process ownership, logs and cancellation.
func (r *ServerRuntime) StartMobileBot(ctx context.Context) {
	s := r.server
	name := os.Getenv("ALX_ANDROID_BOT")
	if name != "alemonb" && name != "alemonb-offline" {
		return
	}
	root := filepath.Join(s.workspace.Bots(), name)
	if !offlineSeed(root) {
		_, statErr := os.Stat(filepath.Join(root, ".alx-seed"))
		entries, dirErr := os.ReadDir(filepath.Join(root, "packages"))
		fmt.Println("ALX_MOBILE_STATUS=跳过非原始种子", root, statErr, len(entries), dirErr)
		return
	}
	identity, err := s.auth.Status("")
	if err != nil || identity.Enabled {
		fmt.Println("ALX_MOBILE_STATUS=需要账户授权", identity.Enabled, err)
		return
	}
	if err := s.addCreatedRobot(s.robotListWorkspace(), identity.RobotScope, root); err != nil {
		fmt.Println("ALX_MOBILE_STATUS=机器人登记失败", err)
		return
	}
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()
	timeout, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	for !s.redisManager.Status().PrivateRunning {
		select {
		case <-timeout.Done():
			fmt.Println("ALX_MOBILE_STATUS=私有 Redis 未就绪")
			return
		case <-ticker.C:
		}
	}
	fmt.Println("ALX_MOBILE_STATUS=Redis private ready")
	response := httptest.NewRecorder()
	var input robotTaskRequest
	input.Root, input.Action = root, "app"
	s.submitRobotTask(response, ctx, input, "")
	if response.Code != 202 {
		fmt.Println("ALX_MOBILE_STATUS=启动失败", response.Body.String())
		return
	}
	for {
		select {
		case <-timeout.Done():
			fmt.Println("ALX_MOBILE_STATUS=等待机器人响应超时")
			return
		case <-ticker.C:
			output, _, failure := s.operationOutput(root, "app")
			if !s.developmentRunning(root) {
				fmt.Println("ALX_MOBILE_STATUS=机器人退出", failure)
				return
			}
			if strings.Contains(output, "[ALX] ALEMON_APP_READY pid=") {
				fmt.Println("ALX_MOBILE_STATUS=Bot app_ready")
				return
			}
		}
	}
}
