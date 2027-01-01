//go:build !windows

package robot

import (
	"context"
	"encoding/json"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestReloadPluginBindsToDiscoveredInstance(t *testing.T) {
	home, err := os.MkdirTemp("/tmp", "alx-")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(home)
	t.Setenv("HOME", home)
	root := t.TempDir()
	writeAppPageFixture(t, filepath.Join(root, "package.json"), `{"name":"fixture"}`)
	dir, err := runtimeDirectory(root)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	listener, err := net.ListenUnix("unix", &net.UnixAddr{Name: filepath.Join(dir, "01234567890123456789abcd"), Net: "unix"})
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	for _, identity := range []string{"live", "replaced"} {
		listener.SetDeadline(time.Now().Add(5 * time.Second))
		done := make(chan error, 1)
		go func() {
			for _, action := range []string{"server.status", "plugin.reload"} {
				conn, err := listener.Accept()
				if err != nil {
					done <- err
					return
				}
				defer conn.Close()
				conn.SetDeadline(time.Now().Add(4 * time.Second))
				var req map[string]any
				if err = json.NewDecoder(conn).Decode(&req); err != nil {
					done <- err
					return
				}
				if req["action"] != action {
					t.Errorf("unexpected action %v", req["action"])
				}
				reply := runtimeReply{Success: true, Capabilities: []string{"plugin.reload"}, RuntimeIdentity: RuntimeIdentity{Instance: "live", PID: 123, Kind: "app", Manager: "pm2"}}
				if action == "plugin.reload" {
					if req["package"] != "@test/example" || req["instance"] != "live" {
						t.Error("missing package or instance binding")
					}
					reply.Instance = identity
					reply.Package = "@test/example"
					reply.Status = "ready"
				}
				if err = json.NewEncoder(conn).Encode(reply); err != nil {
					done <- err
					return
				}
			}
			done <- nil
		}()
		rt, err := (Manager{}).ReloadPlugin(context.Background(), root, "@test/example")
		if e := <-done; e != nil {
			t.Fatal(e)
		}
		if identity == "live" && (err != nil || rt == nil || rt.PID != 123) {
			t.Fatalf("unexpected result %+v %v", rt, err)
		}
		if identity != "live" && err == nil {
			t.Fatal("accepted stale reply")
		}
	}
}
