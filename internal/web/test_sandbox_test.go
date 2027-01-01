package web

import (
	"context"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"alemonx/internal/access"
	"alemonx/internal/workspace"
)

func TestSandboxAccountIsolation(t *testing.T) {
	root := t.TempDir()
	identity, err := access.NewAt(filepath.Join(t.TempDir(), "auth.json"))
	if err != nil {
		t.Fatal(err)
	}
	s := &server{auth: identity, workspaceRequested: t.TempDir()}
	admin, err := identity.Enable("admin", "isolated-fixture", "isolated-fixture")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := identity.CreateAccount("member", "member-fixture", "member-fixture"); err != nil {
		t.Fatal(err)
	}
	member, err := identity.Login("member", "member-fixture")
	if err != nil {
		t.Fatal(err)
	}
	keys := map[string]bool{}
	for _, token := range []string{admin, member} {
		req := httptest.NewRequest("POST", "/", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		if _, e := s.runtimeProjectKey(req, root); e == nil {
			t.Fatal("unlisted robot accepted")
		}
		who, _ := identity.Status(token)
		list, err := workspace.LoadRobots(s.robotListWorkspace(), who.RobotScope)
		if err != nil {
			t.Fatal(err)
		}
		_, err = workspace.UpdateRobots(s.robotListWorkspace(), who.RobotScope, workspace.RobotListChange{Scope: list.Scope, Action: "add", Projects: []workspace.RobotEntry{{Path: root}}})
		if err != nil {
			t.Fatal(err)
		}
		key, err := s.runtimeProjectKey(req, root)
		if err != nil || keys[key] {
			t.Fatalf("sandbox not isolated: %v", err)
		}
		keys[key] = true
	}
}

func TestSandboxOldVersionFailsWithoutRunningApp(t *testing.T) {
	root := t.TempDir()
	writeFixture(t, root, "package.json", `{"name":"sandbox","scripts":{"app":"exit 1"}}`)
	config := "login: example\nport: 17000\nserverPort: 18000\n"
	writeFixture(t, root, "alemon.config.yaml", config)
	s := &server{}
	_, err := s.startSandbox(context.Background(), root, root)
	if err == nil {
		t.Fatal("expected unsupported fixture")
	}
	raw, err := os.ReadFile(filepath.Join(root, "alemon.config.yaml"))
	if err != nil || string(raw) != config {
		t.Fatal("configuration changed")
	}
	s.sandboxes.shutdown()
}

// Run with a disposable fixture containing the built framework.
func TestLiveIsolatedSandbox(t *testing.T) {
	root := os.Getenv("ALX_TEST_SANDBOX_FIXTURE")
	if root == "" {
		t.Skip("requires a disposable framework fixture")
	}
	s := &server{}
	defer s.sandboxes.shutdown()
	before, err := s.effectiveAppPort(root)
	if err != nil || before.Runtime == nil {
		t.Fatal("missing primary process")
	}
	var wg sync.WaitGroup
	ports := make(chan int, 8)
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			p, err := s.startSandbox(context.Background(), root, root)
			if err != nil {
				t.Error(err)
				return
			}
			ports <- p
		}()
	}
	wg.Wait()
	close(ports)
	port := 0
	for p := range ports {
		if port != 0 && port != p {
			t.Fatal("concurrent opens started multiple sandboxes")
		}
		port = p
	}
	if port == 0 || port == before.Port {
		t.Fatal("unexpected sandbox port")
	}
	s.sandboxes.Lock()
	b := s.sandboxes.items[root]
	temp := b.cmd.Dir
	s.sandboxes.Unlock()
	if temp == root || strings.HasPrefix(temp, root+string(os.PathSeparator)) {
		t.Fatal("shared working directory")
	}
	s.sandboxes.shutdown()
	select {
	case <-b.done:
	case <-time.After(time.Second):
		t.Fatal("sandbox did not exit")
	}
	if _, err := os.Stat(temp); !os.IsNotExist(err) {
		t.Fatal("sandbox directory not cleaned")
	}
	after, err := s.effectiveAppPort(root)
	if err != nil || after.Runtime == nil || *before.Runtime != *after.Runtime || before.Port != after.Port {
		t.Fatal("primary process changed")
	}
}
