package web

import (
	"alemonx/internal/access"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
)

func TestPasswordHTTP(t *testing.T) {
	m, err := access.NewAt(filepath.Join(t.TempDir(), "auth.json"))
	if err != nil {
		t.Fatal(err)
	}
	admin, err := m.Enable("root", "old", "old")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = m.CreateAccount("alice", "old", "old"); err != nil {
		t.Fatal(err)
	}
	user, err := m.Login("alice", "old")
	if err != nil {
		t.Fatal(err)
	}
	handler := NewServerWithAuth("test", fstest.MapFS{"dist/index.html": &fstest.MapFile{Data: []byte("<!doctype html>")}}, m)
	call := func(token, method, path string, want int) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, "/api/v1/auth/"+path, strings.NewReader(`{"account":"root","currentPassword":"old","password":"new","confirmation":"new"}`))
		r.Header.Set("Content-Type", "application/json")
		r.AddCookie(&http.Cookie{Name: authCookieName, Value: token})
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s returned %d, want %d: %.160s", path, w.Code, want, w.Body.String())
		}
		return w
	}
	call(user, "PATCH", "accounts/root", 403)
	w := call(user, "POST", "password", 200)
	if !strings.Contains(w.Header().Get("Set-Cookie"), "Max-Age=0") {
		t.Fatal("cookie not cleared")
	}
	call(user, "POST", "password", 401)
	if _, err = m.Login("alice", "new"); err != nil {
		t.Fatal(err)
	}
	if _, err = m.Login("root", "old"); err != nil {
		t.Fatal(err)
	}
	call(admin, "PATCH", "accounts/alice", 200)
}
