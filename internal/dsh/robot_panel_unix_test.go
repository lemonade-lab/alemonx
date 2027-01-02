//go:build !windows

package dsh

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestRobotPanelInstanceTrace(t *testing.T) {
	home, err := os.MkdirTemp("/tmp", "alxp-")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(home)
	t.Setenv("HOME", home)
	root := t.TempDir()
	if err = os.WriteFile(filepath.Join(root, "package.json"), []byte(`{"name":"testbot"}`), 0600); err != nil {
		t.Fatal(err)
	}
	path, err := filepath.EvalSymlinks(root)
	if err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(home, ".alemonjs", "run", fmt.Sprintf("%x", sha256.Sum256([]byte(path)))[:20])
	if err = os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	listener, err := net.ListenUnix("unix", &net.UnixAddr{Name: filepath.Join(dir, "01234567890123456789abcd"), Net: "unix"})
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	listener.SetDeadline(time.Now().Add(5 * time.Second))
	done := make(chan error, 1)
	go func() {
		for _, action := range []string{"server.status", "workbench.health", "workbench.diagnose", "workbench.diagnose"} {
			conn, e := listener.Accept()
			if e != nil {
				done <- e
				return
			}
			defer conn.Close()
			var req map[string]any
			if e = json.NewDecoder(conn).Decode(&req); e != nil {
				done <- e
				return
			}
			if req["action"] != action || (action == "workbench.diagnose" && req["instance"] != "live") {
				done <- fmt.Errorf("unexpected action %s", action)
				return
			}
			if _, e = fmt.Fprintln(conn, `{"success":true,"pid":123,"instance":"live","capabilities":["workbench.diagnose","workbench.health"],"health":{"accounts":[{"platform":"qq","state":"ready","received":42}]},"plugins":[{"name":"demo","status":"failed","enabled":true}],"messages":[{"id":"sample","result":"未匹配"}]}`); e != nil {
				done <- e
				return
			}
		}
		done <- nil
	}()
	req := httptest.NewRequest("GET", "/", nil)
	req.Header.Set("Authorization", "Bearer test")
	w := httptest.NewRecorder()
	robotPanelHandler(root, "test")(w, req)
	if !strings.Contains(w.Body.String(), `"received":42`) || !strings.Contains(w.Body.String(), `"name":"demo"`) || !strings.Contains(w.Body.String(), "sample") || !strings.Contains(w.Body.String(), "检查指令前缀") {
		t.Fatal(w.Body.String())
	}
	if err = <-done; err != nil {
		t.Fatal(err)
	}
}
