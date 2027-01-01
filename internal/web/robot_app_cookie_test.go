package web

import (
	"encoding/hex"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"alemonx/internal/access"
)

// Exercise the full proxy with one browser jar. Both upstreams deliberately
// use the same cookie name, just like two ALemonJS consoles on one workbench.
func TestRobotAppPanelSessionIsolation(t *testing.T) {
	targets := map[string]*url.URL{}
	roots := []string{"/bots/demo", "/bots/Demo", `C:\bots\demo`, `\\server\share\demo`}
	for _, root := range roots {
		token := robotAppToken(root)
		upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			for _, c := range r.Cookies() {
				if c.Name != "alemon_apps" || c.Value != token {
					t.Error("unrelated session reached robot")
				}
			}
			switch r.URL.Path {
			case "/api/console/auth-login", "/api/console/auth-session", "/api/console/auth-password":
				for _, path := range []string{"/apps", "/app"} {
					cookie := &http.Cookie{Name: "alemon_apps", Value: token, Path: path, Domain: "upstream.invalid", HttpOnly: true, Secure: true, SameSite: http.SameSiteStrictMode, MaxAge: 3600}
					if r.URL.Path == "/api/console/auth-password" {
						cookie.MaxAge = -1
					}
					http.SetCookie(w, cookie)
				}
			case "/apps/qq-group-admin/", "/apps/qq-group-admin/api/state", "/app/demo":
				if c, err := r.Cookie("alemon_apps"); err != nil || c.Value != token {
					w.WriteHeader(http.StatusUnauthorized)
				}
			default:
				if len(r.Cookies()) != 0 {
					t.Error("session outside app path")
				}
			}
		}))
		t.Cleanup(upstream.Close)
		targets[token], _ = url.Parse(upstream.URL)
	}
	proxy := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, token := robotAppRootFromPath(r.URL.Path, robotAppMount)
		if targets[token] == nil {
			http.NotFound(w, r)
			return
		}
		serveRobotAppProxy(w, r, targets[token], token, robotAppScope(token, workbenchToken(r)))
	}))
	defer proxy.Close()
	client := proxy.Client()
	jar, _ := cookiejar.New(nil)
	client.Jar = jar
	origin, _ := url.Parse(proxy.URL)
	jar.SetCookies(origin, []*http.Cookie{{Name: authCookieName, Value: "workbench", Path: "/"}, {Name: "alemon_apps", Value: "stale", Path: "/"}, {Name: "other", Value: "site", Path: "/"}})
	visit := func(index int, path string, status int, extra ...*http.Cookie) []*http.Cookie {
		t.Helper()
		prefix := robotAppMount + robotAppToken(roots[index])
		method := "GET"
		if strings.HasPrefix(path, "/api/") {
			method = "POST"
		}
		req, _ := http.NewRequest(method, proxy.URL+prefix+path, nil)
		for _, c := range extra {
			req.AddCookie(c)
		}
		res, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		if res.StatusCode != status {
			t.Fatalf("robot %d %s returned %d, want %d", index, path, res.StatusCode, status)
		}
		return res.Cookies()
	}
	const panel = "/apps/qq-group-admin/"
	visit(0, panel, 401)
	cookies := visit(0, "/api/console/auth-login", 200)
	if len(cookies) != 2 {
		t.Fatal("missing panel cookies")
	}
	for i, c := range cookies {
		if c.Path != robotAppMount+robotAppToken(roots[0])+[]string{"/apps", "/app"}[i] || c.Domain != "" || !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteStrictMode || c.MaxAge != 3600 {
			t.Fatal("invalid cookie scope or lifetime")
		}
	}
	visit(0, panel, 200)
	jar.SetCookies(origin, []*http.Cookie{{Name: authCookieName, Value: "another-login", Path: "/"}})
	visit(0, panel, 401)
	jar.SetCookies(origin, []*http.Cookie{{Name: authCookieName, Value: "workbench", Path: "/"}})
	visit(0, panel, 200)
	visit(0, panel+"api/state", 200)
	visit(0, "/app/demo", 200)
	visit(0, "/apps-other", 200)
	visit(1, panel, 401, cookies[0])
	for i := 1; i < len(roots); i++ {
		visit(i, panel, 401)
		visit(i, "/api/console/auth-session", 200)
		visit(i, panel, 200)
	}
	visit(0, "/api/console/auth-password", 200)
	visit(0, panel, 401)
	visit(0, "/app/demo", 401)
	visit(1, panel, 200)
	c := visit(1, "/api/console/auth-session", 200)[0]
	c.MaxAge = 0
	c.Expires = time.Now().Add(-time.Hour)
	jar.SetCookies(origin, []*http.Cookie{c})
	visit(1, panel, 401)
	visit(2, panel, 200)
}

func TestWorkbenchBrowserAccountSwitch(t *testing.T) {
	m, err := access.NewAt(filepath.Join(t.TempDir(), "auth.json"))
	if err != nil {
		t.Fatal(err)
	}
	first, err := m.Enable("alice", "fixture", "fixture")
	if err != nil {
		t.Fatal(err)
	}
	other, err := m.Login("alice", "fixture")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = m.CreateAccount("bob", "fixture", "fixture"); err != nil {
		t.Fatal(err)
	}
	s := &server{auth: m}
	login := func(password string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", "https://workbench.local/api/v1/auth/login", strings.NewReader(`{"account":"bob","password":"`+password+`"}`))
		r.AddCookie(&http.Cookie{Name: authCookieName, Value: first})
		out := httptest.NewRecorder()
		s.authLoginHandler(out, r)
		return out
	}
	if login("wrong").Code != 401 || !m.Authenticate(first) {
		t.Fatal("failed switch revoked current login")
	}
	out := login("fixture")
	if out.Code != 200 || m.Authenticate(first) || !m.Authenticate(other) {
		t.Fatal("account switch did not retire only this browser login")
	}
	cookies := out.Result().Cookies()
	if len(cookies) != 1 || !cookies[0].Secure || !cookies[0].HttpOnly {
		t.Fatal("expected protected login cookie")
	}
	status, err := m.Status(cookies[0].Value)
	if err != nil || !status.Authenticated || status.Account != "bob" {
		t.Fatal("wrong active account")
	}
}

func TestConsoleLoginRequiresTrustedProxy(t *testing.T) {
	const token = "robot"
	base := robotAppMount + token + "/api/console/"
	scope := robotAppScope(token, "session")
	if scope == robotAppScope("another", "session") || scope == robotAppScope(token, "") {
		t.Fatal("scope did not bind both identities")
	}
	for _, tc := range []struct {
		name, action, origin, site string
		allowed, advertise, issue  bool
	}{
		{"options", "auth-options", "https://test", "same-origin", true, true, false},
		{"login", "auth-login", "https://test", "same-origin", true, false, true},
		{"ordinary", "auth-options", "https://test", "same-origin", false, false, false},
		{"forged", "auth-login", "https://test", "same-origin", false, false, false},
		{"wrong origin", "auth-login", "https://other", "same-origin", true, false, false},
		{"missing site", "auth-login", "https://test", "", true, false, false},
		{"cross-site", "auth-login", "https://test", "cross-site", true, false, false},
		{"other path", "auth-session", "https://test", "same-origin", true, false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodPost, "https://test"+base+tc.action, nil)
			r.Header.Set("Origin", tc.origin)
			r.Header.Set("Sec-Fetch-Site", tc.site)
			r.Header.Set("X-ALX-Authorize", "1")
			for _, key := range []string{"X-ALX-Workbench", "X-ALX-Workbench-Auto", "X-ALX-Ticket", "X-ALX-Session-Scope"} {
				r.Header.Set(key, "forged")
			}
			issued := false
			err := prepareConsoleLogin(r, token, scope, tc.allowed, func(value string) (string, error) {
				if value != hex.EncodeToString(scope[:]) {
					t.Fatal("wrong scope")
				}
				issued = true
				return "from-runtime", nil
			})
			if err != nil || issued != tc.issue {
				t.Fatalf("issued=%v err=%v", issued, err)
			}
			wantTicket, wantHint := "", ""
			if tc.issue {
				wantTicket = "from-runtime"
			}
			if tc.advertise {
				wantHint = "1"
			}
			if r.Header.Get("X-ALX-Workbench") != wantHint || r.Header.Get("X-ALX-Workbench-Auto") != wantHint || r.Header.Get("X-ALX-Ticket") != wantTicket || r.Header.Get("X-ALX-Session-Scope") != "" || r.Header.Get("X-ALX-Authorize") != "" {
				t.Fatal("unexpected proxy headers")
			}
		})
	}
}
