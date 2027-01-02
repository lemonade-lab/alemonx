package web

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"alemonx/internal/access"
)

func TestMobileConsoleSession(t *testing.T) {
	t.Setenv("ALX_ANDROID_PROOT", "1")
	const launch = "verified-launch-cookie"
	var session string
	var allowed bool
	var identity access.Status
	proxy := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		session, allowed = consoleSession(r, identity)
	})
	call := func(h http.Handler, cookie, token string, want int) {
		t.Helper()
		req := httptest.NewRequest("POST", "http://127.0.0.1:1234/", nil)
		if cookie != "" {
			req.AddCookie(&http.Cookie{Name: "alx_mobile", Value: cookie})
		}
		req.AddCookie(&http.Cookie{Name: authCookieName, Value: token})
		req.Header.Set("X-ALX-Workbench-Auto", "1")
		req.Header.Set("User-Agent", "ALemonXMobile/1.0")
		w := httptest.NewRecorder()
		allowed, session = false, ""
		h.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("unexpected status %d", w.Code)
		}
	}
	mobile := MobileSessionHandler(proxy, launch)
	call(mobile, "", "", 403)
	call(mobile, "forged", "", 403)
	call(MobileSessionHandler(proxy, ""), "", "", 403)
	call(proxy, launch, "stale", 200)
	if allowed || session != "" {
		t.Fatal("browser acquired an Android grant")
	}
	call(mobile, launch, "stale", 200)
	if !allowed || session == "" || strings.Contains(session, launch) {
		t.Fatal("missing isolated bootstrap session")
	}
	first := session
	call(mobile, launch, "", 200)
	if session != first {
		t.Fatal("old user cookie affected the temporary identity")
	}
	call(MobileSessionHandler(proxy, "next"), "next", "", 200)
	if session == first || session == "" {
		t.Fatal("temporary identity survived relaunch")
	}

	identity = access.Status{Enabled: true}
	call(mobile, launch, "", 200)
	if allowed || session != "" {
		t.Fatal("signed out after setup")
	}
	identity.Authenticated = true
	call(mobile, launch, "member", 200)
	if allowed || session != "member" {
		t.Fatal("member was elevated")
	}
	identity.SuperAdmin = true
	call(mobile, launch, "admin", 200)
	if !allowed || session != "admin" {
		t.Fatal("super admin lost existing workbench login")
	}
	identity = access.Status{}
	t.Setenv("ALX_ANDROID_PROOT", "")
	call(MobileSessionHandler(proxy, launch), launch, "", 200)
	if allowed || session != "" {
		t.Fatal("desktop received temporary authorization")
	}
}

func TestMobileConsoleRequiresRegisteredRobotAndHonorsSetup(t *testing.T) {
	t.Setenv("ALX_ANDROID_PROOT", "1")
	root := t.TempDir()
	auth, err := access.NewAt(filepath.Join(root, "auth.json"))
	if err != nil {
		t.Fatal(err)
	}
	s := &server{auth: auth, workspaceRequested: root}
	handler := MobileSessionHandler(http.HandlerFunc(s.robotAppHandler), "launch")
	bot := filepath.Join(root, "bot")
	call := func(want int) {
		t.Helper()
		r := httptest.NewRequest("POST", robotAppMount+robotAppToken(bot)+"/api/console/auth-options", nil)
		r.AddCookie(&http.Cookie{Name: "alx_mobile", Value: "launch"})
		out := httptest.NewRecorder()
		handler.ServeHTTP(out, r)
		if out.Code != want {
			t.Fatalf("want %d, got %d: %s", want, out.Code, out.Body.String())
		}
	}
	call(http.StatusForbidden)
	if err := s.addCreatedRobot(root, "", bot); err != nil {
		t.Fatal(err)
	}
	if _, err := auth.Enable("admin", "fixture", "fixture"); err != nil {
		t.Fatal(err)
	}
	call(http.StatusUnauthorized)
}

// Run only against a disposable, isolated ALemonJS fixture, never a user's bot.
func TestMobileConsoleWorkbenchIntegration(t *testing.T) {
	bot := os.Getenv("ALX_TEST_MOBILE_CONSOLE")
	if bot == "" {
		t.Skip("requires an isolated runtime with the console stopped")
	}
	t.Setenv("ALX_ANDROID_PROOT", "1")
	root := t.TempDir()
	auth, err := access.NewAt(filepath.Join(root, "auth.json"))
	if err != nil {
		t.Fatal(err)
	}
	s := &server{auth: auth, workspaceRequested: root}
	if err := s.addCreatedRobot(root, "", bot); err != nil {
		t.Fatal(err)
	}
	initial, err := s.robots.RuntimeAppPort(bot, "server.status", 0)
	if err != nil || initial.Runtime == nil || initial.Runtime.Instance == "" || initial.ActualPort > 0 {
		t.Fatalf("expected stopped console: %v", err)
	}
	info, err := s.robots.RuntimeAppPort(bot, "server.start", 0)
	if err != nil || info.ActualPort <= 0 {
		t.Fatalf("app start: %v", err)
	}
	defer s.robots.RuntimeAppPort(bot, "server.stop", 0)
	base := robotAppMount + robotAppToken(bot) + "/api/console/"
	h := MobileSessionHandler(http.HandlerFunc(s.robotAppHandler), "launch")
	call := func(action, input string, handler http.Handler, cookies []*http.Cookie) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest("POST", "http://127.0.0.1:23789"+base+action, strings.NewReader(input))
		req.Header.Set("Origin", "http://"+req.Host)
		req.Header.Set("Referer", "http://"+req.Host+base)
		req.Header.Set("Sec-Fetch-Site", "same-origin")
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-ALX-Authorize", "1")
		req.Header.Set("X-Console-Revision", "1")
		req.AddCookie(&http.Cookie{Name: "alx_mobile", Value: "launch"})
		for _, c := range cookies {
			req.AddCookie(c)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		return w
	}
	options := call("auth-options", "{}", h, nil)
	var response struct {
		Data struct {
			AutoLogin bool
			Workbench bool
			Method    string
		}
	}
	if options.Code != 200 || json.Unmarshal(options.Body.Bytes(), &response) != nil || !response.Data.AutoLogin || !response.Data.Workbench {
		t.Fatalf("no workbench hint: %d %.135s", options.Code, options.Body.String())
	}
	login := call("auth-login", `{"method":"workbench"}`, h, nil)
	if login.Code != 200 || json.Unmarshal(login.Body.Bytes(), &response) != nil || response.Data.Method != "workbench" || len(login.Result().Cookies()) == 0 {
		t.Fatalf("no automatic login: %d", login.Code)
	}
	restore := call("auth-restore", "{}", h, login.Result().Cookies())
	if restore.Code != 200 {
		t.Fatalf("restore failed: %d", restore.Code)
	}
	anonymous := call("auth-restore", "{}", http.HandlerFunc(s.robotAppHandler), login.Result().Cookies())
	if anonymous.Code == 200 {
		t.Fatal("outside browser inherited Android login")
	}
	if _, err = auth.Enable("admin", "fixture", "fixture"); err != nil {
		t.Fatal(err)
	}
	if call("auth-restore", "{}", h, login.Result().Cookies()).Code != 401 {
		t.Fatal("temporary session survived account setup")
	}
}
