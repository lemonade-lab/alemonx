package dsh

import (
	"crypto/subtle"
	"encoding/json"
	"net"
	"net/http"
	"os/exec"
	"path/filepath"
	"time"

	"alemonx/internal/robot"
)

// Each Web process gets one read-only endpoint bound to its original project.
// The browser never supplies a root, runtime endpoint or control action.
func serveRobotPanel(cmd *exec.Cmd, root string) func() {
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return func() {}
	}
	token, err := randomToken()
	if err != nil {
		listener.Close()
		return func() {}
	}
	cmd.Env = append(cmd.Env, "ALX_ROBOT_ENDPOINT=http://"+listener.Addr().String(), "ALX_ROBOT_TOKEN="+token)
	server := &http.Server{ReadHeaderTimeout: 3 * time.Second, WriteTimeout: 12 * time.Second, Handler: robotPanelHandler(root, token)}
	go server.Serve(listener)
	return func() { server.Close(); listener.Close() }
}

func robotPanelHandler(root, token string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" || r.URL.RequestURI() != "/" || subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+token)) != 1 {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Type", "application/json")
		if root == "" {
			json.NewEncoder(w).Encode(map[string]any{"standalone": true, "name": "独立工作区"})
			return
		}
		result := map[string]any{"name": filepath.Base(root), "root": root}
		manager := robot.Manager{}
		if overview, e := manager.RuntimeOverview(root); e == nil {
			result["overview"] = overview
			if !overview.DependenciesComplete {
				if missing, e := manager.RuntimeDependencies(root); e == nil {
					result["missing"] = missing
				}
			}
		} else {
			result["overviewError"] = e.Error()
		}
		if packages, e := manager.LocalPackages(root); e == nil {
			result["packages"] = packages
		} else {
			result["packagesError"] = e.Error()
		}
		info, err := manager.RuntimeAppPort(root, "server.status", 0)
		if err == nil && info.Runtime == nil {
			result["stopped"] = true
		} else if err == nil {
			result["runtime"] = info.Runtime
			if info.Runtime.HealthSupported {
				if health, e := info.PlatformStatus(); e == nil {
					result["health"] = health
				} else {
					result["healthError"] = e.Error()
				}
			}
			if info.Runtime.DiagnosticsSupported && r.Context().Err() == nil {
				if plugins, e := info.ProjectPlugins(r.Context(), root); e == nil {
					result["plugins"] = plugins
				} else {
					result["pluginError"] = e.Error()
				}
			}
			result["messages"], err = info.RecentMessages(r.Context(), "")
		}
		if err != nil {
			result["error"] = err.Error()
		}
		json.NewEncoder(w).Encode(result)
	}
}
