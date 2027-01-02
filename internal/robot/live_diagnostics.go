package robot

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

type PluginHealth struct {
	ConfigComplete *bool    `json:"configComplete,omitempty"`
	Name           string   `json:"name"`
	Version        string   `json:"version,omitempty"`
	Installed      bool     `json:"installed"`
	Enabled        bool     `json:"enabled"`
	Entry          bool     `json:"entry"`
	LoadedEntry    bool     `json:"loadedEntry"`
	Invalid        bool     `json:"invalid,omitempty"`
	Status         string   `json:"status"`
	Commands       int      `json:"commands"`
	Missing        []string `json:"missing,omitempty"`
	Ready          bool     `json:"ready"`
	Advice         string   `json:"advice,omitempty"`
}
type pluginProbe struct {
	PluginHealth
	Directory string `json:"directory"`
}

type MessageStep struct {
	MS     float64 `json:"ms"`
	Label  string  `json:"label"`
	Plugin string  `json:"plugin,omitempty"`
}
type MessageHealth struct {
	ID        string        `json:"id"`
	Time      int64         `json:"time"`
	Result    string        `json:"result"`
	Steps     []MessageStep `json:"steps"`
	Truncated bool          `json:"truncated,omitempty"`
	Advice    string        `json:"advice"`
}

func (info AppPortInfo) diagnose(ctx context.Context, fields map[string]any) (runtimeReply, error) {
	rt := info.Runtime
	if rt == nil {
		return runtimeReply{}, errors.New("未发现运行中的机器人控制通道")
	}
	if !rt.DiagnosticsSupported || rt.Instance == "" {
		return runtimeReply{}, errors.New("当前实例不支持实时诊断，请升级 AlemonJS")
	}
	fields["action"] = "workbench.diagnose"
	fields["instance"] = rt.Instance
	reply, err := sendRuntime(ctx, info.endpoint, fields, 5*time.Second)
	if err != nil {
		return runtimeReply{}, errors.New("无法读取运行实例，请刷新后重试")
	}
	if reply.Instance != rt.Instance {
		return runtimeReply{}, errors.New("机器人实例已变更，请重新诊断")
	}
	return reply, nil
}

func (p *PluginHealth) evaluate() {
	p.Ready = false
	switch {
	case p.Invalid:
		p.Advice = "检查 package.json 与入口文件"
	case !p.Installed:
		p.Advice = "检查插件安装位置与工作区依赖"
	case !p.Enabled:
		p.Advice = "在插件配置中启用并检查运行状态"
	case !p.Entry:
		p.Advice = "检查插件入口或先构建插件"
	case len(p.Missing) > 0:
		p.Advice = "缺少依赖，检查 " + strings.Join(p.Missing, "、")
	case p.Status == "failed":
		p.Advice = "加载失败，检查插件日志后重载"
	case p.Status != "ready":
		p.Advice = "尚未就绪，检查启动配置与运行日志"
	case !p.LoadedEntry:
		p.Advice = "运行入口与磁盘不一致，请核对插件来源"
	default:
		p.Ready = true
		if p.Commands == 0 {
			p.Advice = "未注册指令，非指令类插件可忽略"
		}
	}
}

// Diagnostics must never trigger the legacy YAML repair write.
func readDiagnosticConfig(file string) ([]byte, error) {
	raw, err := os.ReadFile(file)
	if err != nil {
		return nil, err
	}
	return []byte(normalizeRuntimeConfigYAML(string(raw))), nil
}

func diagnosticEnabled(root string) ([]string, error) {
	raw, err := readDiagnosticConfig(filepath.Join(root, "alemon.config.yaml"))
	if os.IsNotExist(err) {
		return []string{}, nil
	}
	if err != nil {
		return nil, err
	}
	return enabledFromConfig(raw)
}

// Keep configuration values inside the workbench, including on error.
func (m Manager) checkPluginConfig(root string, p *PluginHealth) {
	if !p.Installed {
		return
	}
	if !packageNamePattern.MatchString(p.Name) {
		p.Ready = false
		p.Advice = "插件名无效"
		return
	}
	data, subject, err := installedPackageManifest(root, p.Name)
	var config PackageConfig
	if err == nil {
		config, err = parsePluginConfig(root, data, subject, readDiagnosticConfig)
	}
	complete := err == nil
	p.ConfigComplete = &complete
	if err != nil {
		p.Ready = false
		p.Advice = "无法核对配置，请检查插件声明和机器人配置"
		return
	}
	var missing []string
	for _, f := range config.Fields {
		if f.Required && isConfigEmpty(config.Values[f.Name]) && !f.DefaultConfigured() {
			missing = append(missing, f.Name)
		}
	}
	if len(missing) > 0 {
		complete = false
		p.Ready = false
		p.Advice = "缺少必填配置：" + strings.Join(missing, "、")
	}
}

func (m Manager) DiagnosePlugins(ctx context.Context, root, name string) ([]PluginHealth, error) {
	if name != "" && (len(name) > 214 || name == "main" || !packageNamePattern.MatchString(name)) {
		return nil, errors.New("插件包名无效")
	}
	info, err := m.RuntimeAppPort(root, "server.status", 0)
	if err != nil {
		return nil, err
	}
	return info.pluginReport(ctx, root, name)
}

// ProjectPlugins lists all packages for the selected runtime.
func (info AppPortInfo) ProjectPlugins(ctx context.Context, root string) ([]PluginHealth, error) {
	return info.pluginReport(ctx, root, "")
}

// pluginReport uses the same runtime snapshot as the message timeline.
func (info AppPortInfo) pluginReport(ctx context.Context, root string, name string) ([]PluginHealth, error) {
	m := Manager{}
	fields := map[string]any{}
	if name != "" {
		fields["package"] = name
	}
	local, err := m.LocalPackages(root)
	if err != nil {
		return nil, err
	}
	enabled, err := diagnosticEnabled(root)
	if err != nil {
		return nil, err
	}
	reply, liveErr := info.diagnose(ctx, fields)
	rows := []PluginHealth{}
	seen := map[string]bool{}
	for _, probe := range reply.Plugins {
		p := probe.PluginHealth
		if name != "" && p.Name != name {
			continue
		}
		p.evaluate()
		if p.Enabled != slices.Contains(enabled, p.Name) {
			p.Ready = false
			p.Advice = "运行时启用状态与磁盘配置不一致"
		}
		m.checkPluginConfig(root, &p)
		rows = append(rows, p)
		seen[p.Name] = true
	}
	for _, item := range local {
		if seen[item.Name] || name != "" && name != item.Name {
			continue
		}
		p := PluginHealth{Name: item.Name, Version: item.Version, Installed: item.Valid, Enabled: slices.Contains(enabled, item.Name), Status: "unknown"}
		if liveErr != nil {
			p.Advice = liveErr.Error()
		} else if !item.Valid {
			p.Advice = "插件清单无效"
		} else if !p.Enabled {
			p.Advice = "背包已安装，未启用"
		} else {
			p.Advice = "未在运行实例中检出，请单独诊断"
		}
		m.checkPluginConfig(root, &p)
		rows = append(rows, p)
		seen[item.Name] = true
	}
	if liveErr != nil && len(rows) == 0 {
		return nil, liveErr
	}
	return rows, nil
}

func (m Manager) DiagnoseMessages(ctx context.Context, root, id string) ([]MessageHealth, error) {
	if len(id) > 64 {
		return nil, errors.New("追踪编号过长")
	}
	info, err := m.RuntimeAppPort(root, "server.status", 0)
	if err != nil {
		return nil, err
	}
	return info.RecentMessages(ctx, id)
}

// RecentMessages reads from the instance identified by this status snapshot.
func (info AppPortInfo) RecentMessages(ctx context.Context, id string) ([]MessageHealth, error) {
	reply, err := info.diagnose(ctx, map[string]any{"traceId": id})
	if err != nil {
		return nil, err
	}
	for i := range reply.Messages {
		msg := &reply.Messages[i]
		msg.Advice = map[string]string{
			"未匹配":     "检查指令前缀、别名和插件启用状态",
			"已过滤":     "检查消息过滤、限流和维护策略",
			"权限拒绝":    "核对该指令的用户、群组和角色权限",
			"处理异常":    "按追踪编号检查处理器异常日志",
			"已处理，未发送": "检查处理器返回分支与回复条件",
			"发送失败":    "检查平台发送权限和接口错误",
			"未收到回执":   "核对平台连接和发送超时",
			"发送成功":    "发送接口已成功返回，未确认用户接收",
		}[msg.Result]
		for _, s := range msg.Steps {
			if slices.Contains([]string{"维护中", "重复消息", "高负载保护", "机器人循环防护", "请求过于频繁", "插件并发已满"}, s.Label) && (msg.Result == "已过滤" || msg.Result == "未匹配") {
				msg.Advice = s.Label + "，请核对流量策略"
				break
			}
		}
	}
	return reply.Messages, nil
}

func (info AppPortInfo) probePlugin(ctx context.Context, item LocalPackage) (PluginHealth, error) {
	reply, err := info.diagnose(ctx, map[string]any{"package": item.Name})
	if err != nil {
		return PluginHealth{}, err
	}
	if len(reply.Plugins) != 1 || reply.Plugins[0].Name != item.Name {
		return PluginHealth{}, errors.New("目标插件身份不匹配")
	}
	p := reply.Plugins[0]
	dir, err := filepath.EvalSymlinks(item.Path)
	if err != nil || dir != p.Directory {
		return PluginHealth{}, errors.New("运行中的插件未指向此背包目录")
	}
	p.evaluate()
	return p.PluginHealth, nil
}
