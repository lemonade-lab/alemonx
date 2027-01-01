package systemnetwork

import (
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestPNPMCommandProxyOptions(t *testing.T) {
	previous := defaultManager
	t.Cleanup(func() { SetDefault(previous) })
	for _, mode := range []string{"direct", "proxy"} {
		for _, command := range [][]string{
			{"pnpm", "add", "@alemonjs/onebot"},
			{"pnpm.exe", "install"},
			{"pnpm.cmd", "update", "--latest", "alemonjs"},
			{"corepack", "pnpm", "remove", "@alemonjs/onebot"},
			{"node", "/tools/pnpm.cjs", "add", "@alemonjs/onebot"},
			{"npx", "--yes", "pnpm@latest", "add", "@alemonjs/onebot"},
			{"node", "/tools/npx-cli.js", "--yes", "pnpm@latest", "install"},
		} {
			t.Run(mode+"/"+strings.Join(command, " "), func(t *testing.T) {
				c := testConfig(mode)
				c.Proxy.URL = "http://127.0.0.1:1"
				SetDefault(&Manager{config: &c})
				cmd := exec.Command(command[0], command[1:]...)
				cmd.Env = []string{"HTTPS_PROXY=http://inherited.invalid:1"}
				original := inspectPackageCommand(cmd)
				if !ManagedCommand(cmd) {
					t.Fatal("pnpm installation must use managed networking")
				}
				cleanup, err := ApplyCommand(cmd)
				if err != nil {
					t.Fatal(err)
				}
				defer cleanup()
				proxyURL := ""
				for _, entry := range cmd.Env {
					if strings.HasPrefix(entry, "HTTPS_PROXY=") {
						proxyURL = strings.TrimPrefix(entry, "HTTPS_PROXY=")
					}
				}
				if mode == "proxy" && !strings.HasPrefix(proxyURL, "http://alx:") {
					t.Fatal("missing command-scoped proxy gateway")
				}
				if mode == "direct" && proxyURL != "" {
					t.Fatal("inherited proxy was not cleared")
				}
				for index, arg := range cmd.Args {
					if strings.HasPrefix(arg, "--proxy=") || strings.HasPrefix(arg, "--https-proxy=") {
						if original.bootstrap < 0 || index >= original.start+3 {
							t.Fatal("pnpm rejects raw proxy options")
						}
					}
				}
				for _, want := range []string{"--config.registry=https://registry.npmjs.org/", "--config.proxy=" + proxyURL, "--config.https-proxy=" + proxyURL} {
					found := false
					for _, arg := range cmd.Args {
						found = found || arg == want
					}
					if !found {
						t.Fatalf("missing %s option", strings.SplitN(want, "=", 2)[0])
					}
				}
			})
		}
	}
}

func TestPackageCommandArgumentBoundaries(t *testing.T) {
	previous := defaultManager
	t.Cleanup(func() { SetDefault(previous) })
	c := testConfig("direct")
	SetDefault(&Manager{config: &c})
	cases := []struct {
		args      []string
		managed   bool
		bootstrap int
	}{
		{[]string{"yarn", "run", "install", "--", "add"}, false, -1},
		{[]string{"npm", "run", "build", "--", "install"}, false, -1},
		{[]string{"pnpm", "exec", "tool", "install"}, false, -1},
		{[]string{"node", "/tools/not-npm.js", "install"}, false, -1},
		{[]string{"npx", "--yes", "lvy", "build", "--port", "1234"}, true, 1},
		{[]string{"npx", "--yes", "pm2", "start", "app.js"}, true, 1},
		{[]string{"npx", "--yes", "pnpm@9.15.0", "run", "build", "install"}, true, 1},
		{[]string{"node", "/tools/npx-cli.js", "--yes", "yarn@1.22.22", "run", "install"}, true, 2},
		{[]string{"npm", "exec", "--", "lvy", "build"}, true, 1},
		{[]string{"corepack", "yarn", "run", "install"}, false, -1},
	}
	for _, tc := range cases {
		t.Run(strings.Join(tc.args, " "), func(t *testing.T) {
			cmd := exec.Command(tc.args[0], tc.args[1:]...)
			if got := ManagedCommand(cmd); got != tc.managed {
				t.Fatalf("managed = %v, want %v", got, tc.managed)
			}
			cleanup, err := ApplyCommand(cmd)
			if err != nil {
				t.Fatal(err)
			}
			defer cleanup()
			want := append([]string(nil), tc.args...)
			if tc.bootstrap >= 0 {
				want = append([]string(nil), tc.args[:tc.bootstrap]...)
				want = append(want, "--registry=https://registry.npmjs.org/", "--proxy=false", "--https-proxy=false")
				want = append(want, tc.args[tc.bootstrap:]...)
			}
			if !reflect.DeepEqual(cmd.Args, want) {
				t.Fatalf("args = %#v, want %#v", cmd.Args, want)
			}
		})
	}
}

func TestModernYarnUsesEnvironmentInsteadOfClassicFlags(t *testing.T) {
	previous := defaultManager
	t.Cleanup(func() { SetDefault(previous) })
	for _, mode := range []string{"direct", "proxy"} {
		t.Run(mode, func(t *testing.T) {
			c := testConfig(mode)
			c.Proxy.URL = "http://127.0.0.1:1"
			SetDefault(&Manager{config: &c})
			root := t.TempDir()
			if err := os.WriteFile(filepath.Join(root, "package.json"), []byte(`{"packageManager":"yarn@4.9.2"}`), 0600); err != nil {
				t.Fatal(err)
			}
			cmd := exec.Command("corepack", "yarn", "add", "alemonjs")
			cmd.Dir = root
			cmd.Env = []string{"YARN_REGISTRY=https://wrong.invalid/"}
			cleanup, err := ApplyCommand(cmd)
			if err != nil {
				t.Fatal(err)
			}
			defer cleanup()
			if !reflect.DeepEqual(cmd.Args, []string{"corepack", "yarn", "add", "alemonjs"}) {
				t.Fatal("Classic flags leaked to modern Yarn")
			}
			env := strings.Join(cmd.Env, "\n")
			if strings.Contains(env, "YARN_REGISTRY=") || !strings.Contains(env, "YARN_NPM_REGISTRY_SERVER=https://registry.npmjs.org/") || !strings.Contains(env, "YARN_HTTP_PROXY=") || !strings.Contains(env, "YARN_HTTPS_PROXY=") {
				t.Fatal("incorrect modern Yarn network environment")
			}
		})
	}
}

func TestClassicYarnOverridesSavedProxy(t *testing.T) {
	previous := defaultManager
	t.Cleanup(func() { SetDefault(previous) })
	for _, mode := range []string{"direct", "proxy"} {
		for _, args := range [][]string{
			{"yarn", "install"},
			{"node", "/tools/yarn.js", "add", "alemonjs"},
			{"corepack", "yarn", "install"},
			{"npx", "--yes", "yarn@1.22.22", "install"},
		} {
			t.Run(mode+"/"+strings.Join(args, " "), func(t *testing.T) {
				c := testConfig(mode)
				c.Proxy.URL = "http://127.0.0.1:1"
				SetDefault(&Manager{config: &c})
				cmd := exec.Command(args[0], args[1:]...)
				cmd.Dir = t.TempDir()
				cmd.Env = []string{"YARN_PROXY=http://stale.invalid:1", "YARN_HTTPS_PROXY=http://stale.invalid:1"}
				cleanup, err := ApplyCommand(cmd)
				if err != nil {
					t.Fatal(err)
				}
				defer cleanup()
				env := make(map[string]string)
				for _, entry := range cmd.Env {
					key, value, _ := strings.Cut(entry, "=")
					env[key] = value
				}
				want := "false"
				if mode == "proxy" {
					want = env["HTTPS_PROXY"]
					if !strings.HasPrefix(want, "http://alx:") {
						t.Fatal("missing command-scoped proxy gateway")
					}
				}
				if env["YARN_PROXY"] != want || env["YARN_HTTPS_PROXY"] != want {
					t.Fatal("Classic Yarn did not override inherited proxy settings")
				}
				found := false
				for _, arg := range cmd.Args {
					found = found || arg == "--non-interactive"
				}
				if !found {
					t.Fatal("managed Yarn must not wait for interactive prompts")
				}
			})
		}
	}
}

func TestLocalInstallRegistrySelection(t *testing.T) {
	root := t.TempDir()
	write := func(name, body string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(root, name), []byte(body), 0600); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Mkdir(filepath.Join(root, "lib"), 0700); err != nil {
		t.Fatal(err)
	}
	write("lib/package.json", `{"name":"lib"}`)
	for _, tc := range []struct {
		body  string
		local bool
	}{
		{`{"dependencies":{"lib":"file:./lib"}}`, true},
		{`{"workspaces":["packages/*"]}`, false},
		{`{"optionalDependencies":{"a":"^1"}}`, false},
		{`{"dependencies":{"a":"file:missing"}}`, false},
		{`{"devDependencies":{"a":"latest"}}`, false},
	} {
		write("package.json", tc.body)
		for _, tool := range []string{"bun", "npm"} {
			cmd := exec.Command(tool, "install")
			cmd.Dir = root
			if inspectPackageCommand(cmd).localInstall(cmd) != tc.local {
				t.Errorf("%s %s", tool, tc.body)
			}
			cmd.Args = append(cmd.Args, "remote")
			if inspectPackageCommand(cmd).localInstall(cmd) {
				t.Error("explicit package treated as local")
			}
		}
	}
	write("package.json", `{"dependencies":{"lib":"file:./lib"}}`)
	write("lib/package.json", `{"peerDependencies":{"other":"*"}}`)
	cmd := exec.Command("bun", "install")
	cmd.Dir = root
	if inspectPackageCommand(cmd).localInstall(cmd) {
		t.Error("missed transitive dependency")
	}
}
