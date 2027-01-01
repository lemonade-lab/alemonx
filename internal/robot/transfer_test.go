package robot

import (
	"archive/zip"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestRobotBackupRoundTrip(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	root := t.TempDir()
	writeAppPageFixture(t, filepath.Join(root, "package.json"), `{"name":"robot"}`)
	writeAppPageFixture(t, filepath.Join(root, "alemon.config.yaml"), "apps: []\n")
	writeAppPageFixture(t, filepath.Join(root, "node_modules", "ignored.js"), "skip")
	ctx := context.Background()
	b, e := (Manager{}).CreateBackup(ctx, root, "test")
	if e != nil {
		t.Fatal(e)
	}
	if b.Files != 2 || b.Skipped == 0 {
		t.Fatal(b)
	}
	if _, e = OpenBackup(root, "../bad"); e == nil {
		t.Fatal("invalid id")
	}
	f, e := OpenBackup(root, b.ID)
	if e != nil {
		t.Fatal(e)
	}
	defer f.Close()
	bots := t.TempDir()
	dest, e := ImportTransfer(ctx, f, bots, "copy")
	if e != nil {
		t.Fatal(e)
	}
	raw, e := os.ReadFile(filepath.Join(dest, "alemon.config.yaml"))
	if e != nil || string(raw) != "apps: []\n" {
		t.Fatal(e)
	}
	if _, e = ImportTransfer(ctx, f, bots, "copy"); e == nil {
		t.Fatal("overwrote project")
	}
	if _, e = ImportTransfer(ctx, f, bots, "../outside"); e == nil {
		t.Fatal("invalid name accepted")
	}
	if _, e = os.Stat(filepath.Join(dest, "node_modules")); !os.IsNotExist(e) {
		t.Fatal("dependency copied")
	}
}
func TestRobotImportRejectsCorruptOrEscapingEntries(t *testing.T) {
	for _, name := range []string{"project/../outside", "project/link", "project/package.json"} {
		f, e := os.CreateTemp(t.TempDir(), "bad")
		if e != nil {
			t.Fatal(e)
		}
		z := zip.NewWriter(f)
		header := &zip.FileHeader{Name: name}
		if name == "project/link" {
			header.SetMode(os.ModeSymlink | 0700)
		}
		w, e := z.CreateHeader(header)
		if e != nil {
			t.Fatal(e)
		}
		w.Write([]byte("{}"))
		w, _ = z.Create("alemonx.json")
		json.NewEncoder(w).Encode(transferManifest{Version: 1, Checksums: map[string]string{"package.json": "corrupt"}})
		if e = z.Close(); e != nil {
			t.Fatal(e)
		}
		bots := t.TempDir()
		if _, e = ImportTransfer(context.Background(), f, bots, "copy"); e == nil {
			t.Fatal(name)
		}
		f.Close()
		if _, e = os.Stat(filepath.Join(bots, "copy")); !os.IsNotExist(e) {
			t.Fatal("partial import")
		}
	}
}
