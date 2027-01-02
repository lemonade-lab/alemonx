package system

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func TestFontconfigRequiresAMatchingFile(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("fontconfig is a Unix runtime check")
	}
	bin := t.TempDir()
	t.Setenv("PATH", bin)
	for _, tt := range []struct {
		name   string
		result string
		match  bool
	}{
		{"empty", "exit 0", false},
		{"whitespace", "echo ' '", false},
		{"failed", "echo broken; exit 1", false},
		{"font", "echo /usr/share/fonts/NotoSansCJK-Regular.ttc", true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if err := os.WriteFile(filepath.Join(bin, "fc-list"), []byte("#!/bin/sh\n"+tt.result+"\n"), 0755); err != nil {
				t.Fatal(err)
			}
			if got := fontconfigMatches(context.Background(), ":lang=zh"); got != tt.match {
				t.Fatalf("got %v, want %v", got, tt.match)
			}
		})
	}
}
