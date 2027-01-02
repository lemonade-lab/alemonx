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
	if err := new(UpdatePlan).describe(dir, old, next); err != nil {
		t.Fatal(err)
	}
	git("update-ref", rollbackRef("main", next), old)
	if commitID(dir, rollbackRef("main", next)) != old || commitID(dir, rollbackRef("other", next)) != "" {
		t.Fatal("wrong rollback target")
	}
	for _, fixture := range [][2]string{{"package.json", `{"name":"demo","dependencies":{"example":"*"}}`}, {"yarn.lock", "lock"}, {"migrate.ts", "migration"}, {"init.sql", "sql"}} {
		target := commit(fixture[0], fixture[1])
		var plan UpdatePlan
		if plan.describe(dir, next, target) == nil && plan.authorize(updateApproval{}, next, target) == nil {
			t.Fatalf("accepted %s", fixture[0])
		}
		next = target
	}
	from := commit("package.json", `{"name":"demo","version":"1.0.14","gitHead":"abc","scripts":{"test:browser":"old"},"dependencies":{"jsxp":"1.5.1"}}`)
	commit("migrate-contacts.js", "migration")
	to := commit("package.json", `{"name":"demo","version":"1.0.16","gitHead":"def","scripts":{"test:browser":"new"},"dependencies":{"jsxp":"1.6.0"}}`)
	var plan UpdatePlan
	if e := plan.describe(dir, from, to); e != nil || !plan.SyncDependencies || len(plan.Migrations) != 1 || plan.ChangeCount != 3 {
		t.Fatalf("plan=%+v err=%v", plan, e)
	}
	if row := plan.Changes[1]; row.Name != "test:browser" || row.Before != "" || row.After != "" {
		t.Fatalf("unsafe script summary: %+v", row)
	}
	approval := updateApproval{Name: "demo", From: from, Target: to, Migration: true}
	if plan.authorize(approval, from, to) != nil || plan.authorize(approval, from, old) == nil || plan.authorize(updateApproval{}, from, to) == nil {
		t.Fatal("migration approval must match revisions")
	}
	db := commit("chat.sqlite3", "fixture")
	var blocked UpdatePlan
	if blocked.describe(dir, to, db) == nil || len(blocked.DataFiles) != 1 || guardManualData(dir, to, true) == nil {
		t.Fatal("allowed database overwrite")
	}
	if err := os.WriteFile(filepath.Join(dir, "chat.sqlite3"), []byte("local"), 0600); err != nil {
		t.Fatal(err)
	}
	if guardManualData(dir, db, true) == nil {
		t.Fatal("allowed reset of local database")
	}
	git("restore", "chat.sqlite3")
	if err := os.WriteFile(filepath.Join(dir, "session.db-wal"), []byte("state"), 0600); err != nil {
		t.Fatal(err)
	}
	if guardManualData(dir, db, true) == nil {
		t.Fatal("allowed clean of untracked journal")
	}
	if guardManualData(dir, db, false) != nil {
		t.Fatal("blocked unrelated checkout")
	}
	if err := os.Remove(filepath.Join(dir, "session.db-wal")); err != nil {
		t.Fatal(err)
	}
	hook := commit("package.json", `{"name":"demo","scripts":{"postinstall":"test"}}`)
	if new(UpdatePlan).describe(dir, db, hook) == nil {
		t.Fatal("allowed installation hook change")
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

func TestOfflineDependencyUpgradeAndRecovery(t *testing.T) {
	if os.PathSeparator != '/' {
		t.Skip("uses a shell package manager fixture")
	}
	root := t.TempDir()
	t.Setenv("HOME", t.TempDir())
	dir := filepath.Join(root, "packages", "demo")
	if err := os.MkdirAll(dir, 0755); err != nil {
		t.Fatal(err)
	}
	writeFile := func(path, body string) {
		t.Helper()
		if err := os.WriteFile(path, []byte(body), 0755); err != nil {
			t.Fatal(err)
		}
	}
	writeFile(filepath.Join(root, "package.json"), `{"name":"host","private":true,"packageManager":"yarn@1.22.22","workspaces":["packages/*"]}`)
	bin := t.TempDir()
	t.Setenv("PATH", bin+":"+os.Getenv("PATH"))
	writeFile(filepath.Join(bin, "yarn"), `#!/bin/sh
test "$1" = install || exit 2
cat packages/demo/package.json >> installs
if test -f fail && grep -q '1.6.0' packages/demo/package.json; then exit 1; fi
`)
	git := func(args ...string) string {
		t.Helper()
		cmd := exec.Command("git", append([]string{"-c", "user.name=test", "-c", "user.email=test@example.org", "-c", "commit.gpgsign=false"}, args...)...)
		cmd.Dir = dir
		out, e := cmd.CombinedOutput()
		if e != nil {
			t.Fatalf("%s %v", out, e)
		}
		return strings.TrimSpace(string(out))
	}
	git("init", "-b", "release")
	commit := func(v string) string {
		writeFile(filepath.Join(dir, "package.json"), `{"name":"demo","version":"1.0.0","dependencies":{"jsxp":"`+v+`"}}`)
		git("add", ".")
		git("commit", "-m", v)
		return git("rev-parse", "HEAD")
	}
	from := commit("1.5.1")
	to := commit("1.6.0")
	git("update-ref", "refs/remotes/origin/release", to)
	git("checkout", "-B", "release", from)
	m := Manager{}
	item := LocalPackage{Path: dir, Name: "demo", Valid: true}
	batch := Backup{}
	update := func() error {
		_, e := m.prepareRevision(root, item, to, false, nil, &batch, updateApproval{Name: "demo", From: from, Target: to})
		return e
	}
	writeFile(filepath.Join(root, "fail"), "1")
	err := update()
	if err == nil || git("rev-parse", "HEAD") != from || batch.ID == "" {
		t.Fatalf("failed install did not restore: %v", err)
	}
	installs, _ := os.ReadFile(filepath.Join(root, "installs"))
	if !strings.Contains(string(installs), "1.6.0") || !strings.HasSuffix(string(installs), `"1.5.1"}}`) {
		t.Fatalf("expected both installs: %s %v", installs, err)
	}
	if err = os.Remove(filepath.Join(root, "fail")); err != nil {
		t.Fatal(err)
	}
	if err = update(); err != nil || git("rev-parse", "HEAD") != to {
		t.Fatalf("update failed: %v", err)
	}
	if _, err = m.RollbackBackpackPlugin(root, "demo"); err != nil || git("rev-parse", "HEAD") != from {
		t.Fatalf("rollback failed: %v", err)
	}

	// Exercise the same preflight and action payload as the workbench.
	remote := t.TempDir()
	git("init", "--bare", remote)
	git("remote", "add", "origin", remote)
	git("checkout", "-B", "release", to)
	writeFile(filepath.Join(dir, "migrate-contacts.js"), "// fixture")
	git("add", ".")
	git("commit", "-m", "migration")
	git("push", "origin", "release")
	git("checkout", "-B", "release", from)
	plan, e := m.PreflightPlugin(root, "demo")
	if e != nil || !plan.Allowed || len(plan.Migrations) != 1 || !plan.SyncDependencies {
		t.Fatalf("preflight: %+v %v", plan, e)
	}
	run := func(msg string) error {
		result, e := m.Run(root, "safe-update-backpack-plugins", msg, "demo", "", "", "", true)
		if e != nil {
			t.Log(result.Output)
		}
		return e
	}
	if run(`["demo"]`) == nil || git("rev-parse", "HEAD") != from {
		t.Fatal("unconfirmed migration was applied")
	}
	msg := `{"plans":[{"name":"demo","migration":true,"from":"` + plan.SourceCommit + `","target":"` + plan.Target + `"}]}`
	if e = run(msg); e != nil || git("rev-parse", "HEAD") != plan.Target {
		t.Fatalf("approved migration failed: %v", e)
	}
}
