package robot

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

func TestCompareEnvironmentBoundaries(t *testing.T) {
	a := &environmentProbe{RuntimeSample: RuntimeSample{Runtime: "Node.js 22", Manager: "foreground"}, Settings: map[string]string{"TZ": "secret-digest"}, Dependencies: map[string]string{"plugin": "missing"}}
	first := compareEnvironment(a, nil)
	if first.Notice == "" || first.Previous != nil || len(first.Missing) != 1 {
		t.Fatal(first)
	}
	b := &environmentProbe{RuntimeSample: RuntimeSample{Runtime: "Bun 1", Manager: "pm2"}, Settings: map[string]string{"PATH": "other-digest"}, Dependencies: map[string]string{"plugin": "resolved-digest"}}
	result := compareEnvironment(a, b)
	raw, err := json.Marshal(result)
	if err != nil || strings.Contains(string(raw), "digest") || len(result.Differences) != 4 || result.Previous.Manager != "pm2" {
		t.Fatal(string(raw), err)
	}
	if len(compareEnvironment(a, a).Differences) != 0 {
		t.Fatal("identical samples differ")
	}
}

func TestComparisonSampleIsolation(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	for i, root := range []string{t.TempDir(), t.TempDir()} {
		writeAppPageFixture(t, root+"/package.json", `{"name":"demo"}`)
		path, e := projectPath(root)
		if e != nil {
			t.Fatal(e)
		}
		dir, e := runtimeDirectory(path)
		if e != nil {
			t.Fatal(e)
		}
		if err := os.MkdirAll(dir, 0700); err != nil {
			t.Fatal(err)
		}
		p := &environmentProbe{RuntimeSample: RuntimeSample{Runtime: "Node.js 22"}}
		a, e := captureEnvironment(root, "foreground", p)
		if e != nil || a.Previous != nil {
			t.Fatal(i, a, e)
		}
		b, e := captureEnvironment(root, "pm2", p)
		if e != nil || b.Previous == nil || b.Previous.Manager != "foreground" || b.Previous.Time == 0 {
			t.Fatal(i, b, e)
		}
	}
}
