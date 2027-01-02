package resources

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"testing/fstest"

	"alemonx/internal/workspace"
)

func TestDSHOnDemand(t *testing.T) {
	root := workspace.Layout{Root: t.TempDir()}
	recipe := fstest.MapFS{"packages/dsh/package-lock.json": {Data: []byte("{}")}}
	Init(recipe, root)
	defer Init(nil, workspace.Layout{})
	if !DSHOnDemand() {
		t.Fatal("missing npm recipe")
	}
	if _, err := DSHProgram(); err != ErrDSHNotInstalled {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(root.Root, "dsh")); !os.IsNotExist(err) {
		t.Fatal("passive check installed DSH")
	}
	digest, err := dshRecipeID(dshRecipe())
	if err != nil {
		t.Fatal(err)
	}
	target := filepath.Join(dshPackageBase(), digest)
	for _, name := range append([]string{".complete"}, dshRequiredFiles...) {
		file := filepath.Join(target, name)
		if err := os.MkdirAll(filepath.Dir(file), 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte("ok"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := DSHProgram(); err != nil {
		t.Fatal(err)
	}
	// Offline reopens must reuse a complete version even with no npm on PATH.
	t.Setenv("PATH", t.TempDir())
	if err := InstallDSH(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(filepath.Join(target, filepath.FromSlash(dshEntry))); err != nil {
		t.Fatal(err)
	}
	if _, err := DSHProgram(); !errors.Is(err, ErrDSHNotInstalled) {
		t.Fatal("damaged program reported ready")
	}
	invalid := t.TempDir()
	if _, err := publishDSH(invalid, target, filepath.Join(target, dshEntry)); err == nil {
		t.Fatal("published an incomplete install")
	}
	if _, err := os.Stat(filepath.Join(target, ".complete")); err != nil {
		t.Fatal("failure moved previous contents", err)
	}
	recipe["packages/dsh/package-lock.json"] = &fstest.MapFile{Data: []byte("changed")}
	Init(recipe, root)
	if _, err := DSHProgram(); err != ErrDSHNotInstalled {
		t.Fatal("stale npm install")
	}
}
