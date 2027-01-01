package robot

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
	"time"
)

type ConfigChange struct {
	Key    string `json:"key"`
	Action string `json:"action"`
	Advice string `json:"advice"`
}
type ConfigComparison struct {
	State     string         `json:"state"`
	Changes   []ConfigChange `json:"changes"`
	Truncated bool           `json:"truncated,omitempty"`
	Legacy    bool           `json:"legacy,omitempty"`
}
type CommandCandidate struct {
	App       string `json:"app"`
	Kind      string `json:"kind"`
	Completed int    `json:"completed"`
	Replied   bool   `json:"replied"`
}
type CommandConflict struct {
	Trigger    string             `json:"trigger"`
	Candidates []CommandCandidate `json:"candidates"`
	Truncated  bool               `json:"truncated,omitempty"`
}
type RuntimeSample struct {
	Manager    string `json:"manager"`
	Time       int64  `json:"time"`
	Runtime    string `json:"runtime"`
	Cwd        string `json:"cwd"`
	Executable string `json:"executable"`
	Truncated  bool   `json:"truncated,omitempty"`
}
type environmentProbe struct {
	RuntimeSample
	Settings     map[string]string `json:"settings"`
	Dependencies map[string]string `json:"dependencies"`
}
type EnvironmentComparison struct {
	Current     RuntimeSample  `json:"current"`
	Previous    *RuntimeSample `json:"previous,omitempty"`
	Differences []string       `json:"differences"`
	Missing     []string       `json:"missing"`
	Notice      string         `json:"notice,omitempty"`
}

func compareEnvironment(a, b *environmentProbe) EnvironmentComparison {
	out := EnvironmentComparison{Current: a.RuntimeSample, Differences: []string{}, Missing: []string{}}
	for k, v := range a.Dependencies {
		if v == "missing" {
			out.Missing = append(out.Missing, k)
		}
	}
	sort.Strings(out.Missing)
	if b == nil {
		out.Notice = "另一种运行模式尚未采样"
		return out
	}
	out.Previous = &b.RuntimeSample
	if a.Runtime != b.Runtime {
		out.Differences = append(out.Differences, "运行时版本")
	}
	if a.Cwd != b.Cwd {
		out.Differences = append(out.Differences, "工作目录")
	}
	if a.Executable != b.Executable {
		out.Differences = append(out.Differences, "可执行文件")
	}
	diff := func(prefix string, left, right map[string]string) {
		keys := map[string]bool{}
		for key := range left {
			keys[key] = true
		}
		for key := range right {
			keys[key] = true
		}
		for key := range keys {
			if left[key] != right[key] {
				out.Differences = append(out.Differences, prefix+key)
			}
		}
	}
	diff("环境变量 · ", a.Settings, b.Settings)
	diff("依赖解析 · ", a.Dependencies, b.Dependencies)
	sort.Strings(out.Differences)
	return out
}

// Store only the latest sample per manager, alongside this project's private
// control sockets. Never return fingerprints to HTTP or MCP callers.
func captureEnvironment(root, manager string, probe *environmentProbe) (EnvironmentComparison, error) {
	if manager != "pm2" && manager != "foreground" || probe == nil || probe.Runtime == "" {
		return EnvironmentComparison{}, errors.New("无法确认运行模式")
	}
	project, err := projectPath(root)
	if err != nil {
		return EnvironmentComparison{}, err
	}
	dir, err := runtimeDirectory(project)
	if err != nil {
		return EnvironmentComparison{}, err
	}
	path := func(mode string) string { return filepath.Join(dir, "environment-"+mode+".json") }
	other := "pm2"
	if manager == "pm2" {
		other = "foreground"
	}
	probe.Manager = manager
	probe.Time = time.Now().UnixMilli()
	var previous *environmentProbe
	if stat, e := os.Lstat(path(other)); e == nil && stat.Mode().IsRegular() && stat.Size() < 256*1024 {
		var sample environmentProbe
		if raw, e := os.ReadFile(path(other)); e == nil && json.Unmarshal(raw, &sample) == nil && sample.Manager == other && sample.Time > 0 {
			previous = &sample
		}
	}
	out := compareEnvironment(probe, previous)
	raw, err := json.Marshal(probe)
	if err != nil || writeFileAtomically(path(manager), raw, 0600) != nil {
		out.Notice = "本次采样未保存"
	}
	return out, nil
}

func (m Manager) CompareRuntime(ctx context.Context, root, scope string) (any, error) {
	info, err := m.RuntimeAppPort(root, "server.status", 0)
	if err != nil {
		return nil, err
	}
	rt := info.Runtime
	if rt == nil || rt.Instance == "" {
		return nil, errors.New("未发现运行中的机器人控制通道")
	}
	if scope != "config" && scope != "conflicts" && scope != "environment" {
		return nil, errors.New("未知诊断类型")
	}
	var reply runtimeReply
	if !rt.ComparisonSupported {
		if scope != "config" || !rt.InspectSupported {
			return nil, errors.New("当前实例不支持此项诊断，请升级 AlemonJS")
		}
		legacy, e := callRuntime(info.endpoint, "workbench.inspect", 0, "")
		if e != nil || legacy.Instance != rt.Instance || legacy.Inspection == nil {
			return nil, errors.New("无法确认当前实例")
		}
		diff := &ConfigComparison{State: legacy.Inspection.ConfigState, Changes: []ConfigChange{}, Legacy: true}
		for _, key := range legacy.Inspection.RestartKeys {
			diff.Changes = append(diff.Changes, ConfigChange{Key: key, Action: "restart"})
		}
		reply.ConfigDiff = diff
	} else {
		reply, err = sendRuntime(ctx, info.endpoint, map[string]any{"action": "workbench.compare", "scope": scope, "instance": rt.Instance}, 5*time.Second)
		if err != nil || reply.Instance != rt.Instance {
			return nil, errors.New("实例已变化或无法读取，请重新诊断")
		}
	}
	switch scope {
	case "config":
		if reply.ConfigDiff == nil {
			return nil, errors.New("未返回配置差异")
		}
		advice := map[string]string{"restart": "重启机器人后生效", "reload": "检查配置重载或重载对应插件", "override": "检查启动参数覆盖", "port": "核对应用端口与按需启动状态"}
		for i, c := range reply.ConfigDiff.Changes {
			reply.ConfigDiff.Changes[i].Advice = advice[c.Action]
		}
		return reply.ConfigDiff, nil
	case "conflicts":
		if reply.Conflicts == nil {
			return nil, errors.New("未返回指令目录")
		}
		return map[string]any{"conflicts": reply.Conflicts, "truncated": reply.Truncated}, nil
	default:
		return captureEnvironment(root, rt.Manager, reply.Environment)
	}
}
