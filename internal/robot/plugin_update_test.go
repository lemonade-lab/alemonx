package robot

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestOnlinePluginUpdateGuards(t *testing.T) {
	dir := t.TempDir()
	git := func(args ...string) string {
		cmd := exec.Command("git", append([]string{"-c", "user.name=test", "-c", "user.email=test@example.org", "-c", "commit.gpgsign=false"}, args...)...)
		cmd.Dir = dir
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("%s: %v", out, err)
		}
		return strings.TrimSpace(string(out))
	}
	git("init", "-b", "main")
	commit := func(file, body string) string {
		if err := os.WriteFile(filepath.Join(dir, file), []byte(body), 0600); err != nil {
			t.Fatal(err)
		}
		git("add", ".")
		git("commit", "-m", "fixture")
		return git("rev-parse", "HEAD")
	}
	old := commit("package.json", `{"name":"demo","version":"1"}`)
	next := commit("package.json", `{"name":"demo","version":"2"}`)
	if err := checkPluginDiff(dir, old, next); err != nil {
		t.Fatal(err)
	}
	git("update-ref", rollbackRef("main", next), old)
	if commitID(dir, rollbackRef("main", next)) != old || commitID(dir, rollbackRef("other", next)) != "" {
		t.Fatal("wrong rollback target")
	}
	for _, fixture := range [][2]string{{"package.json", `{"name":"demo","dependencies":{"example":"*"}}`}, {"yarn.lock", "lock"}, {"migrate.ts", "migration"}, {"init.sql", "sql"}} {
		target := commit(fixture[0], fixture[1])
		if checkPluginDiff(dir, next, target) == nil {
			t.Fatalf("accepted %s", fixture[0])
		}
		next = target
	}
}

func TestPluginReadiness(t *testing.T) {
	p := PluginHealth{Installed: true, Enabled: true, Entry: true, LoadedEntry: true, Status: "ready"}
	p.evaluate()
	if !p.Ready {
		t.Fatal("commandless plugins can be healthy")
	}
	p.Missing = []string{"dep"}
	p.evaluate()
	if p.Ready || !strings.Contains(p.Advice, "dep") {
		t.Fatal("missing dependency not reported")
	}
}

func TestDiagnosticConfigNeverWrites(t *testing.T) {
	root := t.TempDir()
	file := filepath.Join(root, "alemon.config.yaml")
	legacy := "apps:\ndemo: true\n"
	if err := os.WriteFile(file, []byte(legacy), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := diagnosticEnabled(root); err != nil {
		t.Fatal(err)
	}
	if raw, err := os.ReadFile(file); err != nil || string(raw) != legacy {
		t.Fatal("diagnostic rewrote YAML")
	}
}
