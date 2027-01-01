package robot

import (
	"os"
	"path/filepath"
	"testing"
)

func TestPM2RestartTargetMustMatchOnlineProcess(t *testing.T) {
	root := t.TempDir()
	processes := []PM2Process{
		{ID: 0, PID: 123, CWD: root, Status: "online"},
		{ID: 1, PID: 456, CWD: t.TempDir(), Status: "online"},
		{ID: 2, PID: 0, CWD: root, Status: "stopped"},
	}
	if err := validatePM2RestartTarget(root, 0, 123, processes); err != nil {
		t.Fatal(err)
	}
	for _, candidate := range [][2]int{{0, 999}, {1, 456}, {2, 123}, {-1, 123}, {10, 123}} {
		if err := validatePM2RestartTarget(root, candidate[0], candidate[1], processes); err == nil {
			t.Errorf("accepted unmatched process %v", candidate)
		}
	}
}

func TestRuntimeBindingsReadOnlyExposeIdentity(t *testing.T) {
	root := t.TempDir()
	files := map[string]string{
		"package.json": `{"name":"robot"}`,
		"alemon.config.yaml": `login: qq-bot
qq-bot:
  app_id: 1234567
  app_secret: confidential
"@fixture/game":
  backend:
    api_url: "https://someuser:secret@example.invalid:8443/a?token=secret"
    channel_mode: false
`,
	}
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(root, name), []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
	}
	bindings, err := runtimeBindings(root)
	if err != nil {
		t.Fatal(err)
	}
	if bindings == nil || bindings.Login != "qq-bot" || bindings.QQAppID != "1234567" || len(bindings.Backends) != 1 {
		t.Fatalf("unexpected configuration %+v", bindings)
	}
	backend := bindings.Backends[0]
	if backend.Namespace != "@fixture/game" || backend.Origin != "https://example.invalid:8443" || backend.ChannelMode == nil || *backend.ChannelMode {
		t.Fatalf("unexpected backend %+v", backend)
	}
}

func TestFailedRegistrationRequiresExactInactiveTarget(t *testing.T) {
	root := t.TempDir()
	settings := PM2RegistrationSettings{Name: "fixture", Script: "./index.js"}
	p := PM2Process{ID: 1, Name: "fixture", Namespace: "alemonx", CWD: root, Script: filepath.Join(root, "index.js"), Status: "stopped"}
	if !failedRegistrationMatches(p, root, settings) {
		t.Fatal("missing exact failed registration")
	}
	for _, change := range []func(*PM2Process){
		func(x *PM2Process) { x.PID = 123 },
		func(x *PM2Process) { x.Status = "online" },
		func(x *PM2Process) { x.Name = "other" },
		func(x *PM2Process) { x.Namespace = "other" },
		func(x *PM2Process) { x.CWD = t.TempDir() },
		func(x *PM2Process) { x.Script = filepath.Join(root, "other.js") },
	} {
		item := p
		change(&item)
		if failedRegistrationMatches(item, root, settings) {
			t.Fatal("unsafe cleanup target")
		}
	}
}
