package web

import (
	"alemonx/internal/robot"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
)

// Opt-in integration test against a disposable, running AlemonJS fixture.
func TestRuntimeControlIntegration(t *testing.T) {
	root := os.Getenv("ALEMON_CONTROL_FIXTURE")
	if root == "" {
		t.Skip("requires an isolated AlemonJS fixture")
	}
	s := &server{}
	call := func(handler http.HandlerFunc, path, body string) string {
		method := "GET"
		if body != "" {
			method = "POST"
		}
		w := httptest.NewRecorder()
		handler(w, httptest.NewRequest(method, path, strings.NewReader(body)))
		if strings.HasSuffix(path, "api/system/state") && w.Code == 401 {
			return w.Body.String()
		}
		if w.Code != 200 {
			t.Fatalf("%s HTTP %d %.160s", path, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	query := func(body string) robot.AppPortInfo {
		data := call(s.robotAppPortHandler, "/api/v1/robot/app-port?root="+url.QueryEscape(root), body)
		var info robot.AppPortInfo
		if err := json.Unmarshal([]byte(data), &info); err != nil || info.Source != "control" || info.Configured {
			t.Fatalf("unexpected status %+v (%v)", info, err)
		}
		return info
	}
	if query("").Port != 0 {
		t.Fatal("expected inactive service")
	}
	defer s.robots.RuntimeAppPort(root, "server.stop", 0)
	const start = `{"action":"server.start"}`
	first := query(start)
	if first.Port <= 0 || query(start).Port != first.Port {
		t.Fatal("not idempotent")
	}
	t.Logf("port %d", first.Port)
	s = &server{}
	if query("").Port != first.Port {
		t.Fatal("lost on workbench restart")
	}
	mount := robotAppMount + robotAppToken(root) + "/"
	call(s.robotAppHandler, mount+"health/ready", "")
	call(s.robotAppHandler, mount, "")
	pages, err := s.robots.AppPages(root)
	if err != nil || len(pages) != 1 || !pages[0].RequiresServerPort {
		t.Fatalf("missing plugin fixture %v", err)
	}
	plugin := "/api/v1/robot/webview/" + robotAppToken(root) + "/" + pages[0].ID + "/"
	call(s.botAppPageHandler, plugin, "")
	call(s.botAppPageHandler, plugin+"api/system/state", "")
	busy, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer busy.Close()
	if _, err = s.robots.RuntimeAppPort(root, "server.change", busy.Addr().(*net.TCPAddr).Port); err == nil || query("").Port != first.Port {
		t.Fatal("failed change must preserve listener")
	}
	next, err := s.robots.RuntimeAppPort(root, "server.change", 0)
	if err != nil || next.Port == first.Port {
		t.Fatalf("change %v", err)
	}
	call(s.robotAppHandler, mount+"health/ready", "")
	t.Logf("changed to %d", next.Port)
	if _, err = s.robots.RuntimeAppPort(root, "server.stop", 0); err != nil || query("").Port != 0 {
		t.Fatal("stop failed")
	}
}

func TestStartAppWithoutControlPreservesLegacyConfig(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(root+"/package.json", []byte("{}"), 0600); err != nil {
		t.Fatal(err)
	}
	s := &server{}
	for _, config := range []string{"apps: []\n", "serverPort: 19321\n"} {
		if err := os.WriteFile(root+"/alemon.config.yaml", []byte(config), 0600); err != nil {
			t.Fatal(err)
		}
		w := httptest.NewRecorder()
		s.robotAppPortHandler(w, httptest.NewRequest("POST", "/api/v1/robot/app-port?root="+url.QueryEscape(root), strings.NewReader(`{"action":"server.start"}`)))
		var info robot.AppPortInfo
		if w.Code != http.StatusOK || json.Unmarshal(w.Body.Bytes(), &info) != nil || info.Source == "control" || info.Configured != strings.Contains(config, "serverPort") || info.Configured && info.Port != 19321 {
			t.Fatalf("legacy fallback: %d %s", w.Code, w.Body.String())
		}
		if data, err := os.ReadFile(root + "/alemon.config.yaml"); err != nil || string(data) != config {
			t.Fatal("unexpected config change")
		}
	}
}

func TestLegacyRunningRejectsPortBeforeWrite(t *testing.T) {
	root := t.TempDir()
	writeFixture(t, root, "package.json", "{}")
	writeFixture(t, root, "alemon.config.yaml", "apps: []\n")
	for _, local := range []bool{true, false} {
		s := newStatefulTestServer()
		if local {
			s.development[root] = developmentProcess{TaskID: "live"}
		}
		s.pm2Status = func(string) (robot.PM2Status, error) { return robot.PM2Status{Running: !local}, nil }
		for _, body := range []string{`{"action":"server.start"}`, `{"port":18000}`} {
			w := httptest.NewRecorder()
			s.robotAppPortHandler(w, httptest.NewRequest("POST", "/api/v1/robot/app-port?root="+url.QueryEscape(root), strings.NewReader(body)))
			if w.Code != 409 {
				t.Fatalf("unexpected status %d", w.Code)
			}
			if data, err := os.ReadFile(root + "/alemon.config.yaml"); err != nil || string(data) != "apps: []\n" {
				t.Fatal("config changed")
			}
		}
	}
}
