package project

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
)

func TestCopyTemplateExcludesInstallationArtifacts(t *testing.T) {
	for _, template := range []string{"dev", "bot"} {
		t.Run(template, func(t *testing.T) {
			source := fstest.MapFS{
				template + "/package.json":                     {Data: []byte(`{"name":"template"}`)},
				template + "/src/index.js":                     {Data: []byte(`export default 1`)},
				template + "/node_modules/dependency/index.js": {Data: []byte(`installed dependency`)},
			}
			locks := []string{"yarn.lock", "package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "bun.lock", "bun.lockb"}
			for _, name := range locks {
				source[template+"/"+name] = &fstest.MapFile{Data: []byte("stale lock")}
			}
			root := t.TempDir()
			if err := copyTemplate(source, template, root); err != nil {
				t.Fatal(err)
			}
			for _, name := range append(locks, "node_modules") {
				if _, err := os.Stat(filepath.Join(root, name)); !os.IsNotExist(err) {
					t.Errorf("generated project retained installation artifact %s: %v", name, err)
				}
			}
			for _, name := range []string{"package.json", "src/index.js"} {
				data, err := os.ReadFile(filepath.Join(root, name))
				if err != nil || string(data) != string(source[template+"/"+name].Data) {
					t.Errorf("template source %s was not preserved: %v", name, err)
				}
			}
		})
	}
}

func TestDevelopmentTemplatePackagesFollowSelections(t *testing.T) {
	root := t.TempDir()
	if err := copyTemplate(os.DirFS("../cli/resources/templates"), "dev", root); err != nil {
		t.Fatal(err)
	}
	config := Config{
		Template:            "dev",
		Language:            "js",
		UsePM2:              false,
		ImageMode:           "none",
		StyleMode:           "css",
		DevelopmentPackages: []string{"database", "onebot"},
	}
	if err := patchPackage(root, config); err != nil {
		t.Fatal(err)
	}
	if err := patchDevelopmentSource(root, config); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(root, "package.json"))
	if err != nil {
		t.Fatal(err)
	}
	var pkg struct {
		DevDependencies map[string]string `json:"devDependencies"`
		Scripts         map[string]string `json:"scripts"`
	}
	if err := json.Unmarshal(data, &pkg); err != nil {
		t.Fatal(err)
	}
	for _, dependency := range []string{"@alemonjs/db", "@alemonjs/onebot", "alemonjs", "lvyjs", "koa-router"} {
		if pkg.DevDependencies[dependency] == "" {
			t.Errorf("expected %s to be installed", dependency)
		}
	}
	for _, dependency := range []string{"@alemonjs/bubble", "@alemonjs/discord", "@alemonjs/qq-bot", "jsxp", "react", "pm2", "tailwindcss", "@types/node", "@types/koa-router", "@types/react"} {
		if _, ok := pkg.DevDependencies[dependency]; ok {
			t.Errorf("did not expect %s to be installed", dependency)
		}
	}
	if pkg.Scripts["dev"] != "lvy app.js" {
		t.Errorf("dev script = %q, want JavaScript entry", pkg.Scripts["dev"])
	}
	if _, ok := pkg.Scripts["view"]; ok {
		t.Error("non-image JavaScript project should not retain a jsxp view script")
	}
	for _, path := range []string{"jsxp.config.tsx", "jsxp.config.jsx", "src/image", "yarn.lock"} {
		if _, err := os.Stat(filepath.Join(root, path)); !os.IsNotExist(err) {
			t.Errorf("non-image project should not retain %s", path)
		}
	}
	if _, err := os.Stat(filepath.Join(root, "src", "index.js")); err != nil {
		t.Errorf("JavaScript entry missing: %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, "src", "response", "help.ts")); !os.IsNotExist(err) {
		t.Error("TypeScript help file should be renamed for JavaScript projects")
	}
	help, err := os.ReadFile(filepath.Join(root, "src", "response", "help.js"))
	if err != nil || string(help) == "" || strings.Contains(string(help), "jsxp") {
		t.Errorf("non-image help template = %q, %v", help, err)
	}
}

func TestCurrentDestinationUsesWorkspaceBots(t *testing.T) {
	bots := filepath.Join(t.TempDir(), "workspace", "bots")
	destination, note, err := resolveDestination(Config{DestinationMode: "current"}, bots)
	if err != nil {
		t.Fatal(err)
	}
	if destination != bots {
		t.Fatalf("destination = %q, want workspace bots %q", destination, bots)
	}
	if note != "" {
		t.Errorf("workspace destination should not produce a fallback note: %q", note)
	}
	if info, err := os.Stat(bots); err != nil || !info.IsDir() {
		t.Fatalf("workspace bots directory not created: %v", err)
	}
}

func TestLegacyCurrentDestinationFallsBackToWritableSetupRoot(t *testing.T) {
	if os.Geteuid() == 0 {
		t.Skip("root bypasses directory permission checks")
	}
	original, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	readonly := t.TempDir()
	if err := os.Chmod(readonly, 0o500); err != nil {
		t.Fatal(err)
	}
	defer os.Chmod(readonly, 0o700)
	if err := os.Chdir(readonly); err != nil {
		t.Fatal(err)
	}
	defer os.Chdir(original)
	writable := t.TempDir()
	t.Setenv("ALEMONJS_SETUP_ROOTS", writable)
	destination, note, err := resolveDestination(Config{DestinationMode: "current"}, "")
	if err != nil {
		t.Fatal(err)
	}
	if destination != writable {
		t.Fatalf("destination = %q, want fallback %q", destination, writable)
	}
	if !strings.Contains(note, writable) {
		t.Errorf("fallback note should mention the writable path: %q", note)
	}
}

func TestCurrentDestinationFallsBackToWritableHome(t *testing.T) {
	if os.Geteuid() == 0 {
		t.Skip("root bypasses directory permission checks")
	}
	original, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	readonly := t.TempDir()
	if err := os.Chmod(readonly, 0o500); err != nil {
		t.Fatal(err)
	}
	defer os.Chmod(readonly, 0o700)
	if err := os.Chdir(readonly); err != nil {
		t.Fatal(err)
	}
	defer os.Chdir(original)
	home := t.TempDir()
	t.Setenv("ALEMONJS_SETUP_ROOTS", "")
	t.Setenv("HOME", home)
	destination, note, err := resolveDestination(Config{DestinationMode: "current"}, "")
	if err != nil {
		t.Fatal(err)
	}
	if destination != home {
		t.Fatalf("destination = %q, want home fallback %q", destination, home)
	}
	if !strings.Contains(note, home) {
		t.Errorf("fallback note should mention the home path: %q", note)
	}
}

func TestPM2TemplateGetsAnIsolatedProjectIdentity(t *testing.T) {
	configs := make([]string, 0, 2)
	for _, template := range []string{"dev", "bot"} {
		root := filepath.Join(t.TempDir(), "same-name")
		if err := copyTemplate(os.DirFS("../cli/resources/templates"), template, root); err != nil {
			t.Fatal(err)
		}
		if err := patchPackage(root, Config{Template: template, Language: "js", UsePM2: true, ImageMode: "none", StyleMode: "css"}); err != nil {
			t.Fatal(err)
		}
		config, err := os.ReadFile(filepath.Join(root, "pm2.config.cjs"))
		if err != nil {
			t.Fatal(err)
		}
		content := string(config)
		for _, want := range []string{"name: \"alemonx-", "namespace: \"alemonx\"", "cwd: __dirname"} {
			if !strings.Contains(content, want) {
				t.Fatalf("%s generated PM2 config missing %q:\n%s", template, want, content)
			}
		}
		if strings.Contains(content, root) {
			t.Fatalf("%s generated PM2 config must not embed the absolute project path %q:\n%s", template, root, content)
		}
		configs = append(configs, content)
	}
	if configs[0] == configs[1] {
		t.Fatal("development and robot projects with the same directory name must get separate PM2 identities")
	}
}

func TestDevelopmentTemplateReactDependenciesFollowLanguage(t *testing.T) {
	for _, language := range []string{"js", "ts"} {
		t.Run(language, func(t *testing.T) {
			root := t.TempDir()
			if err := copyTemplate(os.DirFS("../cli/resources/templates"), "dev", root); err != nil {
				t.Fatal(err)
			}
			config := Config{Template: "dev", Language: language, ImageMode: "react", StyleMode: "css"}
			if err := patchPackage(root, config); err != nil {
				t.Fatal(err)
			}
			if err := patchDevelopmentSource(root, config); err != nil {
				t.Fatal(err)
			}
			data, err := os.ReadFile(filepath.Join(root, "package.json"))
			if err != nil {
				t.Fatal(err)
			}
			var pkg struct {
				DevDependencies map[string]string `json:"devDependencies"`
				Scripts         map[string]string `json:"scripts"`
			}
			if err := json.Unmarshal(data, &pkg); err != nil {
				t.Fatal(err)
			}
			for _, dependency := range []string{"jsxp", "react", "koa-router"} {
				if pkg.DevDependencies[dependency] == "" {
					t.Errorf("expected %s to be installed", dependency)
				}
			}
			if language == "ts" && pkg.DevDependencies["@types/react"] == "" {
				t.Error("TypeScript React project needs @types/react")
			}
			if language == "js" && pkg.DevDependencies["@types/react"] != "" {
				t.Error("JavaScript React project should not install @types/react")
			}
			if pkg.Scripts["view"] == "" {
				t.Error("React project should retain the jsxp view script")
			}
			if _, err := os.Stat(filepath.Join(root, "yarn.lock")); !os.IsNotExist(err) {
				t.Error("template must not ship a package-manager lock file")
			}
		})
	}
}

// TestDevelopmentTemplateKeepsOnlyChosenLanguageVariant verifies that after
// patching, a generated project holds exactly one variant per source file:
// .js for JS projects and .ts/.tsx for TS projects, with no leftover files
// that would mix extensions or carry TypeScript syntax into JavaScript.
func TestDevelopmentTemplateKeepsOnlyChosenLanguageVariant(t *testing.T) {
	pairs := [][2]string{
		{"app", "app"},
		{"lvy.config", "lvy.config"},
		{"src/index", "src/index"},
		{"src/expose", "src/expose"},
		{"src/store", "src/store"},
		{"src/response/hello", "src/response/hello"},
		{"src/response/help", "src/response/help"},
	}
	run := func(t *testing.T, language string, wantExt string, dropExts []string) {
		t.Helper()
		root := t.TempDir()
		if err := copyTemplate(os.DirFS("../cli/resources/templates"), "dev", root); err != nil {
			t.Fatal(err)
		}
		config := Config{Template: "dev", Language: language, ImageMode: "react", StyleMode: "css"}
		if err := patchPackage(root, config); err != nil {
			t.Fatal(err)
		}
		if err := patchDevelopmentSource(root, config); err != nil {
			t.Fatal(err)
		}
		for _, pair := range pairs {
			path := filepath.Join(root, pair[0]+"."+wantExt)
			if _, err := os.Stat(path); err != nil {
				t.Errorf("%s variant missing for %s project: %v", pair[0], language, err)
			}
		}
		for _, dropExt := range dropExts {
			for _, pair := range pairs {
				path := filepath.Join(root, pair[0]+"."+dropExt)
				if _, err := os.Stat(path); !os.IsNotExist(err) {
					t.Errorf("%s.%s should be removed in %s project", pair[0], dropExt, language)
				}
			}
		}
	}
	run(t, "js", "js", []string{"ts"})
	run(t, "ts", "ts", []string{"js"})
}

// LVY 0.3 uses tsdown with declaration generation disabled by default. The
// former Rollup TypeScript plugin options are no longer part of its API.
func TestJSLvyConfigUsesCurrentBuildAPI(t *testing.T) {
	root := t.TempDir()
	if err := copyTemplate(os.DirFS("../cli/resources/templates"), "dev", root); err != nil {
		t.Fatal(err)
	}
	config := Config{Template: "dev", Language: "js", ImageMode: "none", StyleMode: "css"}
	if err := patchPackage(root, config); err != nil {
		t.Fatal(err)
	}
	if err := patchDevelopmentSource(root, config); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(root, "lvy.config.js"))
	if err != nil {
		t.Fatal(err)
	}
	content := string(data)
	for _, legacy := range []string{"typescript:", "RollupOptions", "include: ['src/**/*.js']"} {
		if strings.Contains(content, legacy) {
			t.Fatalf("JS lvy.config.js must not use legacy build option %q:\n%s", legacy, content)
		}
	}
	for _, want := range []string{"defineConfig", "plugins:", "@src"} {
		if !strings.Contains(content, want) {
			t.Fatalf("JS lvy.config.js missing %q:\n%s", want, content)
		}
	}
}

// TestDevelopmentTemplateJSFilesCarryNoTypeScriptSyntax ensures the hand-kept
// JS variants really are plain JavaScript, so a JS project never parses TS.
func TestDevelopmentTemplateJSFilesCarryNoTypeScriptSyntax(t *testing.T) {
	for _, file := range []string{"src/store.js", "src/expose.js"} {
		data, err := os.ReadFile(filepath.Join("../cli/resources/templates/dev", file))
		if err != nil {
			t.Fatal(err)
		}
		content := string(data)
		if strings.Contains(content, "Map<string") || strings.Contains(content, ": string") {
			t.Errorf("%s still contains TypeScript syntax:\n%s", file, content)
		}
	}
}

func TestWriteAgentsFileReflectsSelections(t *testing.T) {
	root := t.TempDir()
	if err := writeAgentsFile(root, Config{Language: "ts", ESLint: true}); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(root, "AGENTS.md"))
	if err != nil {
		t.Fatal(err)
	}
	content := string(data)
	for _, want := range []string{"AlemonJS", "npx tsc --noEmit", "npx eslint src --ext .ts", "src/"} {
		if !strings.Contains(content, want) {
			t.Errorf("AGENTS.md 缺少 %q：\n%s", want, content)
		}
	}
	if strings.Contains(content, "main.ts") {
		t.Errorf("JS 项目不应含 .ts 验证命令")
	}
}

func TestWriteAgentsFileJSWithoutESLint(t *testing.T) {
	root := t.TempDir()
	if err := writeAgentsFile(root, Config{Language: "js", ESLint: false}); err != nil {
		t.Fatal(err)
	}
	data, _ := os.ReadFile(filepath.Join(root, "AGENTS.md"))
	if strings.Contains(string(data), "eslint") {
		t.Error("未启用 ESLint 时不应写入 eslint 验证命令")
	}
	if strings.Contains(string(data), "--ext .js") {
		t.Error("未启用 ESLint 时不应有 .js 扩展验证")
	}
}

func TestPatchPackageDeclaresSelectedPackageManager(t *testing.T) {
	root := t.TempDir()
	if err := copyTemplate(os.DirFS("../cli/resources/templates"), "bot", root); err != nil {
		t.Fatal(err)
	}
	if err := patchPackage(root, Config{Name: "example", PackageManager: "pnpm", Language: "ts", ImageMode: "none", StyleMode: "css"}); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(root, "package.json"))
	if err != nil {
		t.Fatal(err)
	}
	var pkg struct {
		PackageManager string `json:"packageManager"`
	}
	if err := json.Unmarshal(data, &pkg); err != nil || pkg.PackageManager != "pnpm@9.15.0" {
		t.Fatalf("package manager = %q, %v", pkg.PackageManager, err)
	}
}

func TestCreateCommandReportsMissingEnvironmentClearly(t *testing.T) {
	t.Setenv("PATH", "")
	logs := []string{}
	err := run(t.TempDir(), &logs, "npm", "--version")
	if err == nil || !strings.Contains(err.Error(), "左上角“环境”") {
		t.Fatalf("run error = %v, want Node.js installation guidance", err)
	}
	if strings.Contains(err.Error(), "executable file not found") {
		t.Fatalf("run error leaked raw exec error: %q", err)
	}
}

func TestPatchPackageConfiguresSelectedBunRuntime(t *testing.T) {
	root := t.TempDir()
	if err := copyTemplate(os.DirFS("../cli/resources/templates"), "dev", root); err != nil {
		t.Fatal(err)
	}
	config := Config{
		Name: "runtime-fixture", Language: "js", ImageMode: "none", StyleMode: "css",
		Runtime: "bun", PackageManager: "bun", bunVersion: "1.4.4", UsePM2: true,
	}
	if err := patchPackage(root, config); err != nil {
		t.Fatal(err)
	}
	for file, contents := range map[string][]string{
		"package.json":   {`"alemonxRuntime": "bun"`, `"packageManager": "bun@1.4.4"`, `"app": "bun index.js"`},
		"bunfig.toml":    {"[run]\nbun = true\n"},
		"pm2.config.cjs": {"interpreter: process.versions.bun ? process.execPath : 'bun'"},
	} {
		data, err := os.ReadFile(filepath.Join(root, file))
		if err != nil {
			t.Fatal(err)
		}
		for _, wanted := range contents {
			if !strings.Contains(string(data), wanted) {
				t.Errorf("%s is missing %q", file, wanted)
			}
		}
	}
}

func TestResumeOnlyOriginalCreation(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "package.json")
	if err := os.WriteFile(file, []byte("{}"), 0600); err != nil {
		t.Fatal(err)
	}
	c := NewCreator(nil)
	cfg := Config{Name: "fixture"}
	state, _ := c.take("", "owner", dir, cfg)
	state.dir, _ = os.Lstat(dir)
	state.git = 2
	state.installed = true
	token := c.remember(state)
	if token == "" {
		t.Fatal("missing token")
	}
	if _, err := c.take(token, "other", dir, cfg); err == nil {
		t.Fatal("cross account resume")
	}
	if _, err := c.take(token, "owner", dir, Config{Name: "changed"}); err == nil {
		t.Fatal("changed options")
	}
	if err := os.WriteFile(file, []byte("changed"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := c.take(token, "owner", dir, cfg); err == nil {
		t.Fatal("changed package")
	}
	if err := os.WriteFile(file, []byte("{}"), 0600); err != nil {
		t.Fatal(err)
	}
	got, err := c.take(token, "owner", dir, cfg)
	if err != nil || !got.installed || got.git != 2 {
		t.Fatalf("lost step %v", err)
	}
	if _, err := c.take(token, "owner", dir, cfg); err == nil {
		t.Fatal("replayed token")
	}
}
