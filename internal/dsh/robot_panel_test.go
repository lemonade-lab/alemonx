package dsh

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRobotPanelScope(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "package.json"), []byte(`{"name":"fixture"}`), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(root, "packages", "demo"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "packages", "demo", "package.json"), []byte(`{"name":"demo-plugin","version":"1.2.0"}`), 0600); err != nil {
		t.Fatal(err)
	}
	handler := robotPanelHandler(root, "test")
	for _, tc := range []struct {
		path, token string
		status      int
	}{
		{"/", "", 404}, {"/?root=other", "test", 404}, {"/", "test", 200},
	} {
		req := httptest.NewRequest("GET", tc.path, nil)
		req.Header.Set("Authorization", "Bearer "+tc.token)
		w := httptest.NewRecorder()
		handler(w, req)
		if tc.status == 200 {
			for _, field := range []string{`"stopped":true`, `"name":"demo-plugin"`, `"name":"fixture"`} {
				if !strings.Contains(w.Body.String(), field) {
					t.Fatalf("missing %s: %s", field, w.Body.String())
				}
			}
		}
		if w.Code != tc.status || (tc.status == 200) != strings.Contains(w.Body.String(), filepath.Base(root)) {
			t.Fatalf("unexpected panel response: %d", w.Code)
		}
	}
}
