package main

import (
	"io/fs"
	"testing"
)

func TestDSHRecipeOnly(t *testing.T) {
	for _, name := range []string{"resources/packages/dsh/package-lock.json", "resources/packages/dsh/package.json", "resources/packages/dsh/plugins/approval-bridge/package.json"} {
		if _, err := fs.Stat(resourceFiles, name); err != nil {
			t.Fatal(err)
		}
	}
	for _, name := range []string{"resources/dsh/runtime.zip", "resources/packages/dsh/node_modules"} {
		if _, err := fs.Stat(resourceFiles, name); err == nil {
			t.Fatalf("unexpected bundled DSH: %s", name)
		}
	}
}
