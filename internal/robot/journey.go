package robot

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"alemonx/internal/system"
	"github.com/goccy/go-yaml"
)

type PlatformHealth struct {
	Configured bool `json:"configured"`
	Accounts   []struct {
		Platform string `json:"platform"`
		BotID    string `json:"botId"`
		State    string `json:"state"`
		Received int64  `json:"received"`
		Sent     int64  `json:"sent"`
		Failure  int64  `json:"failure"`
	} `json:"accounts"`
}

type Journey struct {
	Runtime    *RuntimeIdentity `json:"runtime,omitempty"`
	Health     *PlatformHealth  `json:"health,omitempty"`
	Port       int              `json:"port"`
	Configured bool             `json:"configured"`
}

func (m Manager) Journey(root string) (Journey, error) {
	info, err := m.RuntimeAppPort(root, "server.status", 0)
	if err != nil {
		return Journey{}, err
	}
	out := Journey{Runtime: info.Runtime}
	if info.Runtime != nil {
		out.Port = info.ActualPort
	}
	var config struct {
		Login string `yaml:"login"`
	}
	data, e := readRuntimeConfigFile(filepath.Join(root, "alemon.config.yaml"))
	if e == nil {
		if yaml.Unmarshal([]byte(normalizeRuntimeConfigYAML(string(data))), &config) != nil {
			return Journey{}, errors.New("无法读取平台配置，请检查 YAML")
		}
		out.Configured = strings.TrimSpace(config.Login) != ""
	} else if !os.IsNotExist(e) {
		return Journey{}, e
	}
	out.Health, err = info.PlatformStatus()
	if err != nil {
		return Journey{}, err
	}
	return out, nil
}

// PlatformStatus keeps account counters bound to the discovered process.
func (info AppPortInfo) PlatformStatus() (*PlatformHealth, error) {
	if info.Runtime == nil || !info.Runtime.HealthSupported {
		return nil, nil
	}
	reply, err := callRuntime(info.endpoint, "workbench.health", 0, "")
	if err != nil || reply.Instance != info.Runtime.Instance || reply.Health == nil {
		return nil, errors.New("暂时无法确认平台连接，稍后自动刷新")
	}
	return reply.Health, nil
}

// Use only the framework test harness and a fixed handler. Never start the
// project, load its YAML/plugins or pass an adapter's credentials to Node.
const firstMessageScript = `
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
const load = file => import(pathToFileURL(join(process.argv[1],file)).href)
const {Format,useMessage} = await load('index.js')
const {createTestApp} = await load('testing/index.js')
const app = createTestApp()
const event = app.events.privateMessage({text:'你好'})
const result = await app.runHandler(async e => {
  await useMessage()[0].send(Format.create().addText('收到：'+e.MessageText).value)
},event,'offline')
process.stdout.write('\nALX_SAMPLE='+JSON.stringify(result.messages[0].text)+'\n')
`

func (Manager) FirstMessage(ctx context.Context, root string) (string, error) {
	project, err := projectPath(root)
	if err != nil {
		return "", err
	}
	node, err := system.ResolveCommand("node")
	if err != nil {
		return "", err
	}
	_, entry := frameworkFiles(project, node)
	if entry == "" {
		return "", errors.New("请先安装项目依赖")
	}
	lib := filepath.Dir(entry)
	if _, err = os.Stat(filepath.Join(lib, "testing", "index.js")); err != nil {
		return "", errors.New("此版本没有内置消息样本，请在维护时升级框架")
	}
	dir, err := os.MkdirTemp("", "alx-sample-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(dir)
	if err = os.WriteFile(filepath.Join(dir, "alemon.config.yaml"), []byte("apps: []\n"), 0600); err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, node, "--input-type=module", "-e", firstMessageScript, lib)
	cmd.Dir = dir
	cmd.Env = []string{"HOME=" + dir, "USERPROFILE=" + dir, "PATH=" + os.Getenv("PATH"), "SYSTEMROOT=" + os.Getenv("SYSTEMROOT"), "LOG_FILE=false", "ALEMON_RUNTIME_KIND=sandbox"}
	HideWindow(cmd)
	raw, err := cmd.Output()
	if ctx.Err() != nil {
		return "", errors.New("离线样本超时，请重试")
	}
	var text string
	for _, line := range strings.Split(string(raw), "\n") {
		if err == nil && strings.HasPrefix(line, "ALX_SAMPLE=") && json.Unmarshal([]byte(strings.TrimPrefix(line, "ALX_SAMPLE=")), &text) == nil && text == "收到：你好" {
			return text, nil
		}
	}
	return "", errors.New("未收到模拟回复，请检查框架测试依赖后重试")
}

// Inspection intentionally excludes raw settings, paths and plugin exceptions.
type Inspection struct {
	ConfigState string   `json:"configState"`
	RestartKeys []string `json:"restartKeys"`
	Plugins     []struct {
		Name    string `json:"name"`
		Enabled bool   `json:"enabled"`
		Status  string `json:"status"`
	} `json:"plugins"`
}

func (m Manager) Inspect(root string) (Inspection, error) {
	info, err := m.RuntimeAppPort(root, "server.status", 0)
	if err != nil {
		return Inspection{}, err
	}
	if info.Runtime == nil || !info.Runtime.InspectSupported {
		return Inspection{ConfigState: "unknown"}, nil
	}
	reply, err := callRuntime(info.endpoint, "workbench.inspect", 0, "")
	if err != nil || reply.Instance != info.Runtime.Instance || reply.Inspection == nil {
		return Inspection{}, errors.New("未收到当前实例的检查结果")
	}
	return *reply.Inspection, nil
}
