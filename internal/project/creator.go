// Package project creates a configured AlemonJS project from the bundled templates.
package project

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"alemonx/internal/catalog"
	"alemonx/internal/packagemanager"
	"alemonx/internal/pm2config"
	"alemonx/internal/resources"
	"alemonx/internal/robot"
	"alemonx/internal/system"
	"alemonx/internal/systemnetwork"
)

type Config struct {
	Template            string   `json:"template"`
	Name                string   `json:"name"`
	DestinationMode     string   `json:"destinationMode"`
	Destination         string   `json:"destination"`
	Language            string   `json:"language"`
	Runtime             string   `json:"runtime,omitempty"`
	PackageManager      string   `json:"packageManager"`
	ESLint              bool     `json:"eslint"`
	InitializeGit       bool     `json:"initializeGit"`
	UsePM2              bool     `json:"usePM2"`
	ImageMode           string   `json:"imageMode"`
	StyleMode           string   `json:"styleMode"`
	DownloadSkills      bool     `json:"downloadSkills"`
	DevelopmentPackages []string `json:"developmentPackages"`
	ResourceIDs         []string `json:"resourceIDs,omitempty"`
	resolvedResources   []catalog.Resource
	bunVersion          string
}

type Result struct {
	Resume      string   `json:"resume,omitempty"`
	FailedStage string   `json:"failedStage,omitempty"`
	Path        string   `json:"path"`
	Status      string   `json:"status"`
	Logs        []string `json:"logs"`
}

type Creator struct {
	mu          sync.Mutex
	pending     map[string]checkpoint
	templates   fs.FS
	defaultBots string
}

func NewCreator(templates fs.FS) *Creator { return &Creator{templates: templates} }

// NewCreatorForWorkspace creates a creator whose "current" destination mode
// saves new projects into the workspace bots directory instead of the process
// working directory.
func NewCreatorForWorkspace(templates fs.FS, botsDir string) *Creator {
	return &Creator{templates: templates, defaultBots: botsDir}
}

var validName = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$`)

func (c *Creator) Create(config Config) (Result, error) {
	return c.CreateWithProgress(config, "", "", nil)
}

func (c *Creator) CreateWithProgress(config Config, scope, token string, notify func(Progress)) (result Result, failure error) {
	stage := "准备项目"
	emit := func(label, detail string) {
		stage = label
		if notify != nil {
			notify(Progress{label, detail})
		}
	}
	emit(stage, "检查安装选项和目标目录")
	if err := validate(config); err != nil {
		return Result{}, err
	}
	if config.PackageManager == "bun" {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		version, err := system.BunVersion(ctx)
		cancel()
		if err != nil {
			return Result{}, err
		}
		config.bunVersion = version
	}
	if err := resolveResources(&config, catalog.Detail); err != nil {
		return Result{}, err
	}
	destination, fallbackNote, err := resolveDestination(config, c.defaultBots)
	if err != nil {
		return Result{}, err
	}
	config.Destination = destination
	path := filepath.Join(config.Destination, config.Name)
	cp, err := c.take(token, scope, path, config)
	if err != nil {
		return Result{}, err
	}
	result = Result{Path: path, Status: "failed"}
	log := func(message string) { result.Logs = append(result.Logs, message) }
	if token == "" {
		if _, err := os.Stat(path); err == nil {
			return Result{}, errors.New("目标文件夹已经存在；请换一个项目名称或保存位置，工具不会覆盖已有文件")
		} else if !os.IsNotExist(err) {
			return Result{}, fmt.Errorf("无法检查目标文件夹：%w", err)
		}
		if info, err := os.Stat(config.Destination); err != nil {
			if isPermissionError(err) {
				return Result{}, permissionAdvice("访问所选保存位置")
			}
			return Result{}, errors.New("保存位置不存在或不是文件夹，请重新选择")
		} else if !info.IsDir() {
			return Result{}, errors.New("保存位置不存在或不是文件夹，请重新选择")
		}
		if err := ensureWritableDirectory(config.Destination); err != nil {
			if isPermissionError(err) {
				return Result{}, permissionAdvice("在所选保存位置创建项目")
			}
			return Result{}, err
		}

		if err := os.Mkdir(path, 0755); err != nil {
			return result, fmt.Errorf("创建项目目录失败：%w", err)
		}
		cp.dir, err = os.Lstat(path)
		if err != nil {
			return result, err
		}
		emit("创建项目", "复制模板并写入配置")
		if fallbackNote != "" {
			log(fallbackNote)
		}
		template := config.Template
		if template == "" {
			template = "dev"
		}
		log("正在创建项目文件夹…")
		if err := copyTemplate(c.templates, template, path); err != nil {
			return result, fmt.Errorf("复制内置模板失败：%w", err)
		}
		log(fmt.Sprintf("已复制 %s 模板。", map[string]string{"bot": "机器人", "dev": "开发"}[template]))
		if err := patchPackage(path, config); err != nil {
			return result, fmt.Errorf("写入项目配置失败：%w", err)
		}
		if err := patchDevelopmentSource(path, config); err != nil {
			return result, fmt.Errorf("调整开发模板失败：%w", err)
		}
		if err := writeAgentsFile(path, config); err != nil {
			return result, fmt.Errorf("写入开发约定失败：%w", err)
		}
		log("已按你的选择配置项目。")

	} else {
		log("继续安装，保留已创建的项目文件。")
	}
	defer func() {
		if failure != nil {
			result.FailedStage = stage
			result.Resume = c.remember(cp)
		}
	}()
	if !cp.installed {
		emit("安装依赖", "准备 "+config.PackageManager)
		packageCommand := config.PackageManager
		packagePrefix := []string{}
		if !projectCommandAvailable(config.PackageManager) {
			if config.PackageManager == "yarn" {
				if command, prefix, ok := resources.ToolCommand("yarn"); ok {
					log("未找到独立的 Yarn，已使用内置 Yarn 运行（无需联网下载）。")
					packageCommand = command
					packagePrefix = prefix
				}
			}
			// Do not try `npm install --global`: that commonly needs administrator
			// rights. npx is scoped to this one command and keeps a new machine
			// usable without modifying its global package directory.
			if len(packagePrefix) == 0 && (config.PackageManager == "yarn" || config.PackageManager == "pnpm") {
				log("未找到 " + strings.ToUpper(config.PackageManager) + "，临时使用 npm 下载并执行；不会修改电脑的全局安装。")
				packageCommand = "npx"
			}
		}
		log("正在安装项目依赖…")
		install := []string{"install"}
		install = append(append([]string{}, packagePrefix...), install...)
		if packageCommand == "npx" {
			install = append(packagemanager.NPXArgs(path, config.PackageManager), install...)
		}
		if err := runProgress(path, &result.Logs, func(label string) { emit("安装依赖", label) }, packageCommand, install...); err != nil {
			if packageCommand == "npx" {
				return result, fmt.Errorf("临时使用 %s 安装依赖失败；请确认 Node.js 已安装，或返回“包管理器”步骤选择 npm 后重试：%w", strings.ToUpper(config.PackageManager), err)
			}
			return result, fmt.Errorf("安装项目依赖失败：%w", err)
		}

		cp.installed = true
	}
	for idx, resource := range config.resolvedResources {
		if idx < cp.extensions {
			continue
		}
		if resource.InstallMode == "npm" {
			continue
		}
		target, _ := catalog.InstallTarget(resource)
		action := "install-package"
		if resource.Type == "connector" {
			action = "install-connection"
		}
		emit("安装扩展", resource.Name)
		log("正在安装官方扩展：" + resource.Name)
		installed, err := (robot.Manager{}).Run(path, action, "", target, "", "", "", false)
		log(installed.Output)
		if err != nil {
			return result, fmt.Errorf("安装扩展 %s 失败：%w", resource.Name, err)
		}
		cp.extensions = idx + 1
	}
	if config.InitializeGit {
		emit("初始化 Git", "保存项目首次存档")
		log("正在初始化 Git 存档…")
		for idx, command := range [][]string{{"init"}, {"config", "user.name", "ALemonX"}, {"config", "user.email", "setup@alemonjs.local"}, {"add", "."}, {"commit", "-m", "chore: initialize alemonjs project"}} {
			if idx < cp.git {
				continue
			}
			if err := run(path, &result.Logs, "git", command...); err != nil {
				return result, fmt.Errorf("初始化 Git 失败：%w", err)
			}
			cp.git = idx + 1
		}
	}
	if config.DownloadSkills {
		emit("下载开发技能", "可选步骤，失败不影响项目创建")
		// The canonical location is the cross-agent .agents/skills directory
		// (agentskills.io spec; Codex/OpenCode/Gemini read it natively). Claude
		// Code only reads .claude/skills, so link the same checkout in there
		// instead of keeping a second copy. A custom top-level .skills/ is read
		// by no agent and is therefore useless.
		//
		// A skill download is optional: a network or permission failure must not
		// abort the whole project creation, so it degrades to a logged warning.
		if err := run(path, &result.Logs, "git", "clone", "--depth", "1", "https://github.com/lemonade-lab/alemonjs-dev-skill.git", ".agents/skills/alemonjs-dev-skill"); err != nil {
			log("开发技能下载失败（不影响项目创建）：" + err.Error())
		} else {
			log("正在下载 AlemonJS 开发技能…")
			if err := os.MkdirAll(filepath.Join(path, ".claude", "skills"), 0755); err != nil {
				log("创建 Claude 技能目录失败（不影响项目创建）：" + err.Error())
			} else if err := os.Symlink(filepath.Join("..", "..", ".agents", "skills", "alemonjs-dev-skill"), filepath.Join(path, ".claude", "skills", "alemonjs-dev-skill")); err != nil {
				log("创建 Claude 技能链接失败（不影响项目创建）：" + err.Error())
			}
		}
	}
	result.Status = "ready"
	log("项目创建完成。")
	return result, nil
}

func validate(c Config) error {
	if c.Template != "" && c.Template != "bot" && c.Template != "dev" {
		return errors.New("项目模板无效")
	}
	if !validName.MatchString(c.Name) {
		return errors.New("项目名称只能使用字母、数字、点、下划线或短横线，且必须以字母或数字开头")
	}
	if c.DestinationMode != "current" && c.DestinationMode != "custom" {
		return errors.New("创建位置无效")
	}
	if c.DestinationMode == "custom" && !filepath.IsAbs(c.Destination) {
		return errors.New("保存位置必须是本机的完整文件夹路径")
	}
	if c.Language != "js" && c.Language != "ts" {
		return errors.New("开发语言无效")
	}
	if c.Runtime != "" && c.Runtime != "node" && c.Runtime != "bun" {
		return errors.New("JavaScript 运行时无效")
	}
	if c.Runtime == "bun" && c.PackageManager != "bun" {
		return errors.New("Bun 运行时需要通过 Bun 安装依赖")
	}
	if c.PackageManager != "yarn" && c.PackageManager != "npm" && c.PackageManager != "pnpm" && c.PackageManager != "bun" {
		return errors.New("包管理器无效")
	}
	if c.ImageMode != "none" && c.ImageMode != "html" && c.ImageMode != "react" {
		return errors.New("图片开发方式无效")
	}
	if c.StyleMode != "css" && c.StyleMode != "tailwind" && c.StyleMode != "sass" && c.StyleMode != "less" {
		return errors.New("样式方案无效")
	}
	for _, capability := range c.DevelopmentPackages {
		if _, ok := developmentPackageCapabilities[capability]; !ok {
			return errors.New("开发能力包无效")
		}
	}
	return nil
}

func copyTemplate(source fs.FS, template, target string) error {
	return fs.WalkDir(source, template, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel := strings.TrimPrefix(path, template)
		rel = strings.TrimPrefix(rel, "/")
		// Templates may have been installed locally before being bundled or
		// edited in the workspace. Each generated project installs its own
		// selected dependencies, so never inherit those installation artifacts.
		if entry.IsDir() && entry.Name() == "node_modules" {
			return fs.SkipDir
		}
		if !entry.IsDir() {
			switch rel {
			case "yarn.lock", "package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "bun.lock", "bun.lockb":
				return nil
			}
		}
		output := filepath.Join(target, rel)
		if entry.IsDir() {
			return os.MkdirAll(output, 0755)
		}
		data, err := fs.ReadFile(source, path)
		if err != nil {
			return err
		}
		return os.WriteFile(output, data, 0644)
	})
}

func patchPackage(root string, config Config) error {
	path := filepath.Join(root, "package.json")
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	var pkg map[string]any
	if err := json.Unmarshal(data, &pkg); err != nil {
		return err
	}
	pkg["name"] = config.Name
	// Persist the user's package-manager choice. Subsequent robot operations
	// read package.json first, so a copied project behaves consistently even
	// before a lock file exists.
	if config.Runtime == "bun" {
		pkg["alemonxRuntime"] = "bun"
		if err := os.WriteFile(filepath.Join(root, "bunfig.toml"), []byte("[run]\nbun = true\n"), 0644); err != nil {
			return err
		}
	}
	if config.PackageManager == "bun" {
		pkg["packageManager"] = "bun@" + config.bunVersion
	} else if config.PackageManager != "" {
		pkg["packageManager"] = map[string]string{"npm": "npm@10", "yarn": "yarn@" + packagemanager.YarnVersion, "pnpm": "pnpm@" + packagemanager.PNPMVersion}[config.PackageManager]
	}
	dependencies, _ := pkg["devDependencies"].(map[string]any)
	if dependencies == nil {
		dependencies = map[string]any{}
		pkg["devDependencies"] = dependencies
	}
	scripts, _ := pkg["scripts"].(map[string]any)
	if scripts == nil {
		scripts = map[string]any{}
		pkg["scripts"] = scripts
	}
	remove := func(name string) { delete(dependencies, name) }
	for _, dependency := range developmentPackageCapabilities {
		remove(dependency)
	}
	for _, capability := range config.DevelopmentPackages {
		dependencies[developmentPackageCapabilities[capability]] = developmentPackageVersions[capability]
	}
	for _, resource := range config.resolvedResources {
		if resource.InstallMode != "npm" {
			continue
		}
		version := "latest"
		for capability, name := range developmentPackageCapabilities {
			if name == resource.PackageName {
				version = developmentPackageVersions[capability]
			}
		}
		dependencies[resource.PackageName] = version
	}
	if config.Runtime == "bun" {
		scripts["app"] = "bun index.js"
		scripts["review"] = "bun x --bun alemonc start"
	}
	if !config.UsePM2 {
		remove("pm2")
		delete(scripts, "start")
		delete(scripts, "stop")
		delete(scripts, "delete")
		_ = os.Remove(filepath.Join(root, "pm2.config.cjs"))
	}
	if config.UsePM2 {
		dependencies["pm2"] = "^5"
		dependencies["yaml"] = "^2.6.0"
		// The embedded template is intentionally rewritten with this project's
		// stable identity so the PM2 app name survives directory moves.
		if err := pm2config.EnsureID(root); err != nil {
			return fmt.Errorf("写入项目身份失败：%w", err)
		}
	}
	if config.ImageMode != "react" {
		remove("jsxp")
		remove("react")
		remove("@types/react")
		_ = os.RemoveAll(filepath.Join(root, "src", "image"))
		_ = os.Remove(filepath.Join(root, "jsxp.config.tsx"))
		_ = os.Remove(filepath.Join(root, "jsxp.config.jsx"))
		delete(scripts, "view")
	}
	if config.ImageMode == "react" {
		dependencies["jsxp"] = "1.4.0"
		dependencies["react"] = "^19.0.0"
		if config.Language == "ts" {
			dependencies["@types/react"] = "^19.0.0"
		}
	}
	if config.ImageMode != "react" || config.StyleMode != "tailwind" {
		remove("tailwindcss")
		remove("cssnano")
		_ = os.Remove(filepath.Join(root, "tailwind.config.js"))
		_ = os.Remove(filepath.Join(root, "postcss.config.cjs"))
	}
	if config.ImageMode == "react" && config.StyleMode == "sass" {
		dependencies["sass"] = "^1.80.0"
	}
	if config.ImageMode == "react" && config.StyleMode == "less" {
		dependencies["less"] = "^4.2.0"
	}
	if config.Language == "js" {
		remove("@types/node")
		remove("@types/koa-router")
		remove("@types/react")
	}
	if config.ESLint {
		dependencies["eslint"] = "^9.0.0"
		dependencies["@eslint/js"] = "^9.0.0"
		if config.Language == "ts" {
			dependencies["@typescript-eslint/parser"] = "^8.0.0"
		}
		scripts["lint"] = "eslint ."
		if err := os.WriteFile(filepath.Join(root, "eslint.config.js"), []byte(eslintConfig(config)), 0644); err != nil {
			return err
		}
	}
	if !config.ESLint {
		_ = os.Remove(filepath.Join(root, "eslint.config.js"))
		delete(scripts, "lint")
	}
	encoded, err := json.MarshalIndent(pkg, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(path, append(encoded, '\n'), 0644); err != nil {
		return err
	}
	if config.UsePM2 {
		return os.WriteFile(filepath.Join(root, "pm2.config.cjs"), []byte(pm2config.Config(root)), 0644)
	}
	return nil
}

// eslintConfig generates a useful ESLint config for the guided projects.
// AlemonJS exposes defineChildren/logger as globals (no explicit import), and
// JSX uses the modern automatic runtime so React needs no import. Without the
// globals declaration `eslint .` would fail on the framework API, and the
// old bare-ignores config enforced nothing at all.
func eslintConfig(c Config) string {
	parser := ""
	if c.Language == "ts" {
		// TypeScript source needs the TS parser; the default espree cannot
		// understand type annotations (`: string`, `Map<string>`).
		parser = "    parser: '@typescript-eslint/parser',\n"
	}
	files := "**/*.{js,jsx}"
	jsxLine := "      parserOptions: { ecmaFeatures: { jsx: true } },\n"
	if c.Language == "ts" {
		files = "**/*.{ts,tsx}"
		jsxLine = ""
	}
	return `import js from '@eslint/js'

export default [
  { ignores: ['node_modules', 'dist', 'lib', 'eslint.config.js'] },
  {
    ...js.configs.recommended,
    files: ['` + files + `'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
` + jsxLine + `      globals: {
        defineChildren: 'readonly',
        logger: 'readonly'
      }
    },
` + parser + `    rules: {
      // JSX components (Word, Html, React, …) are used in markup, which the
      // core no-unused-vars rule does not count as usage. Ignore capitalised
      // identifiers (components) so the template's JSX imports lint clean.
      'no-unused-vars': ['warn', { varsIgnorePattern: '^[A-Z]', argsIgnorePattern: '^_' }]
    }
  }
]
`
}

var developmentPackageCapabilities = map[string]string{
	"bubble":   "@alemonjs/bubble",
	"database": "@alemonjs/db",
	"discord":  "@alemonjs/discord",
	"onebot":   "@alemonjs/onebot",
	"qqbot":    "@alemonjs/qq-bot",
}

var developmentPackageVersions = map[string]string{
	"bubble":   "^2.1.11",
	"database": "^0.0.17",
	"discord":  "^2.1.23",
	"onebot":   "^2.1.16",
	"qqbot":    "^2.1.23",
}

// writeAgentsFile writes an AGENTS.md that documents the project's conventions
// so coding agents (built-in or external) follow them. It reflects the chosen
// language and whether ESLint was enabled.
func writeAgentsFile(root string, config Config) error {
	extension := "ts"
	if config.Language == "js" {
		extension = "js"
	}
	runtimeName, execPrefix := "Node.js", "npx "
	if config.Runtime == "bun" {
		runtimeName, execPrefix = "Bun", "bun x --bun "
	}
	verify := execPrefix + "tsc --noEmit"
	if config.ESLint {
		verify += "\n" + execPrefix + "eslint src --ext ." + extension
	}
	lvyConfig := "lvy.config.ts"
	if config.Language == "js" {
		lvyConfig = "lvy.config.js"
	}
	content := `# AGENTS.md

这是一个 AlemonJS（聊天平台机器人开发框架）项目，基于 ` + runtimeName + ` 开发。

## 工作原则

- 在开始修改前，先查看 package.json、相关源码目录 src 和已有实现方式。
- 优先做最小改动，只修改完成当前任务所必需的文件。
- 优先复用现有模块、工具函数和数据结构，不要随意新增依赖。
- 不要无故重构、重命名或移动文件；不要修改与当前任务无关的代码。
- 修改代码时，保持现有项目结构、编码风格和运行方式一致。

## 验证

改完代码后运行项目验证命令，确认没有破坏现有功能：

` + "```" + `bash
` + verify + `
` + "```" + `

如果由于环境、依赖、权限或上下文限制无法执行，请明确说明原因，不要假装已经完成验证。

## 项目目录说明

- src/：项目源码目录
- ` + lvyConfig + `：基于 tsx 和 rollup 的开发工具配置，修改代码时需要符合其中的构建与运行约定
`
	return os.WriteFile(filepath.Join(root, "AGENTS.md"), []byte(content), 0644)
}

func patchDevelopmentSource(root string, config Config) error {
	if config.Template != "dev" {
		return nil
	}
	extension := "ts"
	if config.Language == "js" {
		extension = "js"
	}
	// Keep only the variant matching the chosen language. The template ships
	// both app.ts/app.js, src/index.ts/src/index.js, … as hand-maintained
	// counterparts; the unused one is removed so the generated project never
	// mixes extensions or keeps TypeScript syntax in a JavaScript project.
	for _, pair := range [][2]string{
		{"app.ts", "app.js"},
		{"lvy.config.ts", "lvy.config.js"},
		{"jsxp.config.tsx", "jsxp.config.jsx"},
		{"src/index.ts", "src/index.js"},
		{"src/expose.ts", "src/expose.js"},
		{"src/store.ts", "src/store.js"},
		{"src/response/hello.ts", "src/response/hello.js"},
		{"src/response/help.ts", "src/response/help.js"},
		{"src/image/component/Html.tsx", "src/image/component/Html.jsx"},
		{"src/image/component/help.tsx", "src/image/component/help.jsx"},
	} {
		keep, drop := pair[0], pair[1]
		if config.Language == "js" {
			keep, drop = pair[1], pair[0]
		}
		if err := os.Remove(filepath.Join(root, drop)); err != nil && !os.IsNotExist(err) {
			return err
		}
		if _, err := os.Stat(filepath.Join(root, keep)); err != nil {
			// A non-React project has no jsxp.config / image components; those
			// pairs are optional and may legitimately be absent after patchPackage.
			if os.IsNotExist(err) {
				continue
			}
			return err
		}
	}
	// TypeScript-only ambient declarations are not needed by JS projects.
	if config.Language == "js" {
		_ = os.Remove(filepath.Join(root, "src", "env.d.ts"))
	}
	if config.ImageMode != "react" {
		help := "import { Format, useMessage } from 'alemonjs';\n\nexport default async () => {\n  const [message] = useMessage();\n  await message.send({ format: Format.create().addText('AlemonJS 开发机器人已就绪。') });\n};\n"
		if err := os.WriteFile(filepath.Join(root, "src", "response", "help."+extension), []byte(help), 0644); err != nil {
			return err
		}
	}
	packagePath := filepath.Join(root, "package.json")
	packageData, err := os.ReadFile(packagePath)
	if err != nil {
		return err
	}
	var pkg map[string]any
	if err := json.Unmarshal(packageData, &pkg); err != nil {
		return err
	}
	scripts, _ := pkg["scripts"].(map[string]any)
	if scripts != nil && config.Language == "js" {
		scripts["dev"] = "lvy app.js"
		if config.ImageMode == "react" {
			scripts["view"] = "lvy app.js --jsxp"
		} else {
			delete(scripts, "view")
		}
	}
	encoded, err := json.MarshalIndent(pkg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(packagePath, append(encoded, '\n'), 0644)
}

// createCommandTimeout bounds how long one setup subprocess (dependency install,
// git init, skill clone) may run so a hung network never blocks the request.
func createCommandTimeout(name string, args ...string) time.Duration {
	base := filepath.Base(name)
	if base == "git" && len(args) > 0 && (args[0] == "clone" || args[0] == "fetch" || args[0] == "pull") {
		return 10 * time.Minute
	}
	if base == "npm" || base == "yarn" || base == "pnpm" || base == "bun" || base == "npx" {
		return 20 * time.Minute
	}
	if base == "node" && len(args) > 0 && strings.Contains(filepath.ToSlash(args[0]), "/packages/") {
		return 20 * time.Minute
	}
	return 5 * time.Minute
}

func run(directory string, logs *[]string, name string, args ...string) error {
	return runProgress(directory, logs, nil, name, args...)
}
func runProgress(directory string, logs *[]string, notify func(string), name string, args ...string) error {
	timeout := createCommandTimeout(name, args...)
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	commandName := projectCommandPath(name)
	command := exec.CommandContext(ctx, commandName, args...)
	command.Dir = directory
	if runtime, err := system.CurrentNodeRuntime(); err == nil {
		command.Env = runtime.Environment
	}
	system.HideWindow(command)
	cleanup, networkErr := systemnetwork.ApplyCommand(command)
	if networkErr != nil {
		return networkErr
	}
	defer cleanup()
	var output []byte
	var err error
	if notify == nil {
		output, err = command.CombinedOutput()
	} else {
		stream := &installOutput{notify: notify}
		command.Stdout, command.Stderr = stream, stream
		err = command.Run()
		output = stream.buffer.Bytes()
	}
	line := strings.TrimSpace(string(output))
	if line != "" {
		*logs = append(*logs, line)
	}
	if ctx.Err() == context.DeadlineExceeded {
		return fmt.Errorf("%s 执行超时（%s）；请检查网络后重试", filepath.Base(name), timeout.Round(time.Second))
	}
	if err != nil {
		if isPermissionError(err) || isPermissionError(errors.New(line)) {
			return permissionAdvice("执行 " + filepath.Base(name))
		}
		if commandNotFound(err, line) {
			return missingCommandAdvice(filepath.Base(name))
		}
		if line != "" {
			return fmt.Errorf("%s：%w", line, err)
		}
		return fmt.Errorf("%s %s：%w", name, strings.Join(args, " "), err)
	}
	return nil
}

func projectCommandPath(name string) string {
	if name == "bun" || name == "git" {
		if path, err := system.ResolveCommand(name); err == nil {
			return path
		}
	}
	base := filepath.Base(name)
	if base == "node" {
		if runtime, err := system.CurrentNodeRuntime(); err == nil {
			if path, pathErr := runtime.CommandPath(base); pathErr == nil {
				return path
			}
		}
	}
	if base == "npm" || base == "npx" {
		if runtime, err := system.CurrentNodeRuntime(); err == nil {
			if path, resolveErr := runtime.CommandPath(base); resolveErr == nil {
				return path
			}
		}
	}
	return name
}

func projectCommandAvailable(name string) bool {
	if projectCommandPath(name) != name {
		return true
	}
	_, err := exec.LookPath(name)
	return err == nil
}

// resolveDestination returns the effective save destination. In "current"
// mode the workspace bots directory is used when one is configured; otherwise
// the process working directory is used with the first writable
// ALEMONJS_SETUP_ROOTS entry as a fallback (for example the read-only /app
// directory inside container images). A writable user home is the final
// fallback for background services whose working directory is read-only.
func resolveDestination(config Config, defaultBots string) (string, string, error) {
	if config.DestinationMode != "current" {
		return config.Destination, "", nil
	}
	if strings.TrimSpace(defaultBots) != "" {
		if err := os.MkdirAll(defaultBots, 0o755); err != nil {
			if isPermissionError(err) {
				return "", "", permissionAdvice("在工作区创建机器人目录")
			}
			return "", "", fmt.Errorf("无法创建工作区机器人目录 %s：%w", defaultBots, err)
		}
		if err := ensureWritableDirectory(defaultBots); err != nil {
			if isPermissionError(err) {
				return "", "", permissionAdvice("在工作区创建机器人")
			}
			return "", "", err
		}
		return defaultBots, "", nil
	}
	current, err := os.Getwd()
	if err != nil {
		return "", "", errors.New("无法读取当前运行目录")
	}
	if err := ensureWritableDirectory(current); err == nil {
		return current, "", nil
	}
	if fallback, fallbackErr := firstWritableSetupRoot(); fallbackErr == nil {
		return fallback, "当前运行目录不可写，已切换到可写保存位置：" + fallback, nil
	}
	if fallback, fallbackErr := writableHomeDirectory(); fallbackErr == nil {
		return fallback, "当前运行目录不可写，已切换到用户主目录：" + fallback, nil
	}
	return current, "", nil
}

func firstWritableSetupRoot() (string, error) {
	value := strings.TrimSpace(os.Getenv("ALEMONJS_SETUP_ROOTS"))
	if value == "" {
		return "", errors.New("未配置可写的保存根目录")
	}
	for _, root := range filepath.SplitList(value) {
		root = strings.TrimSpace(root)
		if root == "" {
			continue
		}
		if err := ensureWritableDirectory(root); err == nil {
			return root, nil
		}
	}
	return "", errors.New("没有可写的保存根目录")
}

func writableHomeDirectory() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil || strings.TrimSpace(home) == "" {
		return "", errors.New("无法读取用户主目录")
	}
	if err := ensureWritableDirectory(home); err != nil {
		return "", err
	}
	return home, nil
}

func ensureWritableDirectory(directory string) error {
	file, err := os.CreateTemp(directory, ".alemonx-write-check-")
	if err != nil {
		if os.IsPermission(err) {
			return errors.New("保存位置当前不可写，需要申请系统权限")
		}
		if isReadonlyFilesystem(err) {
			return errors.New("保存位置是只读文件系统，请选择可写目录（Docker 部署请确认工作区卷已挂载且可写，容器内默认路径为 /app/workspace）")
		}
		return fmt.Errorf("无法写入保存位置：%w", err)
	}
	name := file.Name()
	if err := file.Close(); err != nil {
		_ = os.Remove(name)
		return fmt.Errorf("无法确认保存位置写入权限：%w", err)
	}
	if err := os.Remove(name); err != nil {
		return fmt.Errorf("无法清理保存位置检查文件：%w", err)
	}
	return nil
}

func isReadonlyFilesystem(err error) bool {
	if err == nil {
		return false
	}
	text := strings.ToLower(err.Error())
	return strings.Contains(text, "read-only file system") || strings.Contains(text, "readonly filesystem")
}

func isPermissionError(err error) bool {
	return os.IsPermission(err) || strings.Contains(strings.ToLower(err.Error()), "permission denied") || strings.Contains(strings.ToLower(err.Error()), "eacces")
}

func permissionAdvice(action string) error {
	if system.InContainer() {
		return fmt.Errorf("没有权限%s。当前运行在容器内：官方镜像以 root 运行，请确认宿主机挂载目录未被设为只读、Docker Desktop 已共享该目录；若你自定义为非 root 用户运行，请确保挂载目录对该用户（uid 1000）可写", action)
	}
	return fmt.Errorf("没有权限%s。请在系统设置中为 alx 授予该磁盘或文件夹的访问权限，或选择当前登录账户可读写的保存位置后重试", action)
}

func commandNotFound(err error, output string) bool {
	if errors.Is(err, exec.ErrNotFound) {
		return true
	}
	text := strings.ToLower(err.Error() + "\n" + output)
	return strings.Contains(text, "executable file not found") || strings.Contains(text, "command not found") || strings.Contains(text, "is not recognized as an internal or external command")
}

func missingCommandAdvice(name string) error {
	switch strings.ToLower(name) {
	case "node", "npm", "npx", "yarn", "pnpm":
		return errors.New("未检测到 Node.js 运行环境（含 npm/npx）。请先在左上角“环境”中安装 Node.js LTS，完成后重新创建项目")
	case "bun":
		return errors.New("未检测到 Bun。请在引导中安装 Bun 后重新创建项目")
	case "git":
		return errors.New("未检测到 Git。请先在左上角“环境”中安装 Git，完成后重新创建项目")
	default:
		return fmt.Errorf("未检测到 %s 命令。请安装对应的系统工具后重新创建项目", name)
	}
}

// Resolve before any filesystem writes and never trust client-supplied install targets.
func resolveResources(config *Config, load func(string) (catalog.Resource, error)) error {
	config.resolvedResources = nil
	if len(config.ResourceIDs) > 50 {
		return errors.New("一次最多选择 50 个扩展")
	}
	seen := map[string]bool{}
	for _, id := range config.ResourceIDs {
		if seen[id] {
			continue
		}
		seen[id] = true
		resource, err := load(id)
		if err != nil {
			return fmt.Errorf("核对扩展 %s 失败：%w", id, err)
		}
		if resource.Type != "connector" && resource.Type != "js-plugin" {
			return errors.New("项目扩展只能选择连接包或 JS 插件")
		}
		if _, err := catalog.InstallTarget(resource); err != nil {
			return err
		}
		config.resolvedResources = append(config.resolvedResources, resource)
	}
	return nil
}
