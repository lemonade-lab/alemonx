package robot

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"syscall"
	"time"
)

type RuntimeIdentity struct {
	ErrorsSupported      bool `json:"errorsSupported,omitempty"`
	ResourcesSupported   bool `json:"resourcesSupported,omitempty"`
	ChecksSupported      bool `json:"checksSupported,omitempty"`
	ComparisonSupported  bool `json:"comparisonSupported,omitempty"`
	DiagnosticsSupported bool `json:"diagnosticsSupported,omitempty"`
	ReloadSupported      bool `json:"reloadSupported,omitempty"`
	InspectSupported     bool `json:"inspectSupported,omitempty"`
	HealthSupported      bool `json:"healthSupported,omitempty"`
	Protocol             int  `json:"protocol,omitempty"`

	Kind     string `json:"kind"`
	Manager  string `json:"manager"`
	PID      int    `json:"pid"`
	Parent   int    `json:"parent"`
	Instance string `json:"instance"`
	CBPPort  int    `json:"cbpPort"`
}

type runtimeReply struct {
	Incidents    *PluginIncidents  `json:"errors,omitempty"`
	Resources    *PluginResources  `json:"resources,omitempty"`
	Incompatible []string          `json:"incompatible"`
	Image        *ImageCheck       `json:"image,omitempty"`
	Container    *ContainerCheck   `json:"container,omitempty"`
	Duplicates   *DuplicateReport  `json:"duplicates,omitempty"`
	ConfigDiff   *ConfigComparison `json:"configDiff,omitempty"`
	Conflicts    []CommandConflict `json:"conflicts,omitempty"`
	Environment  *environmentProbe `json:"environment,omitempty"`
	Truncated    bool              `json:"truncated,omitempty"`
	Plugins      []pluginProbe     `json:"plugins,omitempty"`
	Messages     []MessageHealth   `json:"messages,omitempty"`
	Package      string            `json:"package,omitempty"`
	Status       string            `json:"status,omitempty"`
	Inspection   *Inspection       `json:"inspection,omitempty"`
	Health       *PlatformHealth   `json:"health,omitempty"`
	Capabilities []string          `json:"capabilities,omitempty"`
	RuntimeIdentity
	Ticket  string `json:"ticket"`
	Success bool   `json:"success"`
	Running bool   `json:"running"`
	Port    int    `json:"port"`
	Error   string `json:"error"`
}

func runtimeDirectory(root string) (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	path, err := filepath.EvalSymlinks(root)
	if err != nil {
		return "", err
	}
	if runtime.GOOS == "windows" {
		path = strings.ToLower(path)
	}
	return filepath.Join(home, ".alemonjs", "run", fmt.Sprintf("%x", sha256.Sum256([]byte(path)))[:20]), nil
}

func callRuntime(file, action string, port int, scope string) (runtimeReply, error) {
	return sendRuntime(context.Background(), file, map[string]any{"action": action, "port": port, "scope": scope}, 3*time.Second)
}

func sendRuntime(ctx context.Context, file string, request map[string]any, timeout time.Duration) (runtimeReply, error) {
	var reply runtimeReply
	var conn io.ReadWriteCloser
	var err error
	if err := ctx.Err(); err != nil {
		return reply, err
	}
	if runtime.GOOS == "windows" {
		secret, e := os.ReadFile(file)
		if e != nil {
			return reply, e
		}
		request["secret"] = string(secret)
		conn, err = os.OpenFile(`\\.\pipe\alemonjs-`+filepath.Base(file), os.O_RDWR, 0)
	} else {
		conn, err = net.DialTimeout("unix", file, time.Second)
	}
	if err != nil {
		return reply, err
	}
	defer conn.Close()
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	stop := context.AfterFunc(ctx, func() { conn.Close() })
	defer stop()
	if err := ctx.Err(); err != nil {
		return reply, err
	}
	if err = json.NewEncoder(conn).Encode(request); err != nil {
		return reply, err
	}
	if err = json.NewDecoder(io.LimitReader(conn, 256<<10)).Decode(&reply); err != nil {
		return reply, err
	}
	if !reply.Success {
		return reply, fmt.Errorf("机器人应用服务操作失败：%s", reply.Error)
	}
	if reply.Port < 0 || reply.Port > 65535 || reply.Running != (reply.Port > 0) {
		return reply, errors.New("机器人返回的端口无效")
	}
	return reply, nil
}

// RuntimeAppPort discovers live clients afresh, including PM2 processes that
// predate the workbench. Never mutate an arbitrary sibling in the same root.
func (m Manager) RuntimeAppPort(root, action string, port int) (AppPortInfo, error) {
	info, err := m.AppPort(root)
	if err != nil {
		return info, err
	}
	project, err := projectPath(root)
	if err != nil {
		return info, err
	}
	dir, err := runtimeDirectory(project)
	if err != nil {
		return info, err
	}
	entries, err := os.ReadDir(dir)
	if os.IsNotExist(err) {
		return info, nil
	}
	if err != nil {
		return info, err
	}
	var selected string
	var current runtimeReply
	ambiguous := false
	for _, entry := range entries {
		if len(entry.Name()) != 24 || entry.Type()&os.ModeSymlink != 0 {
			continue
		}
		file := filepath.Join(dir, entry.Name())
		status, e := callRuntime(file, "server.status", 0, "")
		if e != nil {
			if os.IsNotExist(e) || errors.Is(e, syscall.ECONNREFUSED) {
				continue
			}
			return info, fmt.Errorf("无法查询机器人运行状态：%w", e)
		}
		if status.Kind == "sandbox" {
			continue
		}
		if selected != "" {
			if current.Kind != "dev" && status.Kind == "dev" {
				continue
			}
			if current.Kind == "dev" && status.Kind != "dev" {
				ambiguous = false
			} else {
				ambiguous = true
				continue
			}
		}
		selected, current = file, status
	}
	if ambiguous {
		return info, errors.New("同一目录存在多个同类型机器人实例，未操作任何进程。请在运行面板核对实例。")
	}
	if selected == "" {
		return info, nil
	}
	if action != "server.status" {
		if current.Protocol != 0 && !slices.Contains(current.Capabilities, action) {
			return info, errors.New("当前运行实例未提供此能力，未更改机器人。请检查运行版本。")
		}
		current, err = callRuntime(selected, action, port, "")
		if err != nil {
			return info, err
		}
	}
	current.ErrorsSupported = slices.Contains(current.Capabilities, "workbench.errors")
	current.ResourcesSupported = slices.Contains(current.Capabilities, "workbench.resources")
	current.ChecksSupported = slices.Contains(current.Capabilities, "workbench.check")
	current.ComparisonSupported = slices.Contains(current.Capabilities, "workbench.compare")
	current.DiagnosticsSupported = slices.Contains(current.Capabilities, "workbench.diagnose")
	current.ReloadSupported = slices.Contains(current.Capabilities, "plugin.reload")
	current.InspectSupported = slices.Contains(current.Capabilities, "workbench.inspect")
	current.HealthSupported = slices.Contains(current.Capabilities, "workbench.health")
	info.Runtime = &current.RuntimeIdentity
	info.endpoint = selected
	info.Source = "control"
	info.ActualPort = current.Port
	info.Port = current.Port
	info.Drifted = info.Configured && current.Running && current.Port != info.ConfiguredPort
	return info, nil
}

func (info AppPortInfo) Available() bool {
	if info.Source == "control" {
		return info.ActualPort > 0
	}
	return info.Configured
}

// Authorize the exact instance discovered for this request. Never return
// the ticket to a browser or put it in URLs or logs.
func (info AppPortInfo) WorkbenchTicket(scope string) (string, error) {
	if info.endpoint == "" || info.Runtime == nil || info.Runtime.Instance == "" || info.Port <= 0 {
		return "", errors.New("当前实例不支持工作台授权")
	}
	reply, err := callRuntime(info.endpoint, "console.authorize", info.Port, scope)
	if err != nil || reply.Ticket == "" || reply.Port != info.Port {
		return "", errors.New("应用实例已变更，请重新打开")
	}
	return reply.Ticket, nil
}

// ReloadPlugin targets the same live instance that advertised plugin.reload.
// A lost reply is not safe to retry: disposal or activation may already have run.
func (m Manager) ReloadPlugin(ctx context.Context, root, name string) (*RuntimeIdentity, error) {
	return m.ReloadPluginForInstance(ctx, root, name, "")
}

// ReloadPluginForInstance rejects a stale panel before sending the reload command.
func (m Manager) ReloadPluginForInstance(ctx context.Context, root, name, expected string) (*RuntimeIdentity, error) {
	if name == "main" || len(name) > 214 || !packageNamePattern.MatchString(name) {
		return nil, errors.New("请指定有效的插件包名")
	}
	info, err := m.RuntimeAppPort(root, "server.status", 0)
	if err != nil {
		return nil, err
	}
	if expected != "" && (info.Runtime == nil || info.Runtime.Instance != expected) {
		return nil, errors.New("运行实例已变化，请刷新后再重载")
	}
	return info.reloadPlugin(ctx, name)
}

func (info AppPortInfo) reloadPlugin(ctx context.Context, name string) (*RuntimeIdentity, error) {
	rt := info.Runtime
	if rt == nil {
		return nil, errors.New("未发现运行中的机器人控制通道，请检查运行状态和框架版本")
	}
	if !rt.ReloadSupported || rt.Instance == "" || rt.PID <= 0 {
		return nil, errors.New("当前实例不支持插件热重载，请检查 AlemonJS 版本及 Node.js 的 module.registerHooks 支持")
	}
	reply, err := sendRuntime(ctx, info.endpoint, map[string]any{"action": "plugin.reload", "instance": rt.Instance, "package": name}, time.Minute)
	if err != nil {
		if reply.Error != "" {
			return nil, err
		}
		return nil, uncertainReload
	}
	if reply.Instance != rt.Instance || reply.PID != rt.PID || reply.Package != name || reply.Status != "ready" {
		return nil, uncertainReload
	}
	return rt, nil
}
