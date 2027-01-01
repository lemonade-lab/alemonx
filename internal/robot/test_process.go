package robot

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"alemonx/internal/system"
	"github.com/goccy/go-yaml"
)

// TestProcess runs only the framework's dedicated sandbox entry, never app,
// dev, package install, or PM2. Resolve dependencies from the real project
// while keeping configuration, logs and testone files in a private directory.
func (Manager) TestProcess(root, id string) (*exec.Cmd, func(), error) {
	project, err := projectPath(root)
	if err != nil {
		return nil, nil, err
	}
	node, err := system.ResolveCommand("node")
	if err != nil {
		return nil, nil, err
	}
	caps, entry := frameworkFiles(project, node)
	if entry == "" {
		return nil, nil, errors.New("未找到当前机器人的 AlemonJS 依赖，请先安装依赖")
	}
	if !caps.Sandbox {
		return nil, nil, fmt.Errorf("当前 AlemonJS %s 未提供独立测试。可在应用控制台的「消息调试」体验内置样本，或安装带独立测试入口的版本。原机器人保持运行。", caps.Version)
	}
	data, err := os.ReadFile(filepath.Join(project, "alemon.config.yaml"))
	if err != nil && !os.IsNotExist(err) {
		return nil, nil, err
	}
	var cfg map[string]any
	if len(data) > 0 && yaml.Unmarshal(data, &cfg) != nil {
		return nil, nil, errors.New("测试配置解析失败，请检查 alemon.config.yaml")
	}
	isolated := map[string]any{}
	for _, key := range []string{"apps", "language", "processor", "master_id", "master_key", "bot_id", "bot_key"} {
		if v, ok := cfg[key]; ok {
			isolated[key] = v
		}
	}
	raw, err := json.Marshal(isolated)
	if err != nil {
		return nil, nil, err
	}
	dir, err := os.MkdirTemp("", "alx-test-")
	if err != nil {
		return nil, nil, err
	}
	cleanup := func() { _ = os.RemoveAll(dir) }
	if err = os.WriteFile(filepath.Join(dir, "alemon.config.yaml"), raw, 0600); err != nil {
		cleanup()
		return nil, nil, err
	}
	cmd := exec.Command(node, entry)
	cmd.Dir = dir
	for _, item := range os.Environ() {
		key, _, _ := strings.Cut(item, "=")
		switch strings.ToUpper(key) {
		case "PATH", "SYSTEMROOT", "COMSPEC", "PATHEXT", "LANG", "LC_ALL", "TZ", "NODE_PATH", "TMPDIR", "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA":
			cmd.Env = append(cmd.Env, item)
		}
	}
	cmd.Env = append(cmd.Env, "ALEMON_TEST_PROJECT="+project, "ALEMON_SANDBOX_ID="+id, "ALEMON_RUNTIME_KIND=sandbox", "LOG_FILE=false")
	return cmd, cleanup, nil
}

type FrameworkCapabilities struct {
	Version string `json:"version"`
	Sandbox bool   `json:"sandbox"`
	Control bool   `json:"control"`
}

func (Manager) FrameworkCapabilities(root string) FrameworkCapabilities {
	project, err := projectPath(root)
	if err != nil {
		return FrameworkCapabilities{}
	}
	node, err := system.ResolveCommand("node")
	if err != nil {
		return FrameworkCapabilities{}
	}
	caps, _ := frameworkFiles(project, node)
	return caps
}

// Inspect resolved package files, not a semver threshold. Local builds and
// published releases with the same version can have different entry points.
func frameworkFiles(project, node string) (FrameworkCapabilities, string) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	resolve := exec.CommandContext(ctx, node, "-p", "require.resolve('alemonjs/package')")
	resolve.Dir = project
	HideWindow(resolve)
	out, err := resolve.Output()

	if err != nil {
		return FrameworkCapabilities{}, ""
	}
	manifest := strings.TrimSpace(string(out))
	data, err := os.ReadFile(manifest)
	var pkg struct{ Version string }
	if err != nil || json.Unmarshal(data, &pkg) != nil {
		return FrameworkCapabilities{}, ""
	}
	lib := filepath.Join(filepath.Dir(manifest), "lib")
	entry := filepath.Join(lib, "sandbox.js")
	exists := func(path string) bool { stat, e := os.Stat(path); return e == nil && stat.Mode().IsRegular() }
	return FrameworkCapabilities{Version: pkg.Version, Sandbox: exists(entry), Control: exists(filepath.Join(lib, "application", "runtime", "runtime-control.js"))}, entry
}
