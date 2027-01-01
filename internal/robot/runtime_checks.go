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

type ImageTarget struct {
	BotID       string `json:"botId"`
	Destination string `json:"destination"`
	Channel     bool   `json:"channel"`
	Confirm     bool   `json:"confirm"`
}
type ImageCheck struct {
	Canvas   bool   `json:"canvas"`
	Font     bool   `json:"font"`
	Chromium string `json:"chromium"`
	Bytes    int    `json:"bytes"`
	Delivery string `json:"delivery"`
}
type ContainerCheck struct {
	Container       bool     `json:"container"`
	Addresses       []string `json:"addresses"`
	Port            int      `json:"port"`
	Address         string   `json:"address,omitempty"`
	Reachable       *bool    `json:"reachable"`
	ProjectMounted  *bool    `json:"projectMounted"`
	ConfigMounted   *bool    `json:"configMounted"`
	PackagesMounted *bool    `json:"packagesMounted"`
	Accounts        int      `json:"accounts"`
	Offline         int      `json:"offline"`
	Advice          []string `json:"advice"`
}
type DuplicateFinding struct {
	Plugin string `json:"plugin"`
	Detail string `json:"detail"`
	Kind   string `json:"kind"`
	Count  int    `json:"count"`
}
type DuplicateReport struct {
	Findings  []DuplicateFinding `json:"findings"`
	Truncated bool               `json:"truncated,omitempty"`
}
type InstanceCheck struct {
	PID     int              `json:"pid"`
	Manager string           `json:"manager"`
	Kind    string           `json:"kind"`
	Report  *DuplicateReport `json:"report,omitempty"`
	Notice  string           `json:"notice,omitempty"`
}

func (c *ContainerCheck) explain() {
	if !c.Container {
		c.Advice = append(c.Advice, "未检测到容器标记")
	}
	if c.Port == 0 {
		c.Advice = append(c.Advice, "应用端口未开启")
	} else if c.Reachable == nil || !*c.Reachable {
		c.Advice = append(c.Advice, "应用服务未通过本机 TCP 检查")
	} else if c.Container {
		if c.Address == "::1" || strings.HasPrefix(c.Address, "127.") {
			c.Advice = append(c.Advice, "应用仅绑定容器回环地址，请核对监听配置")
		} else {
			c.Advice = append(c.Advice, "容器内可连接，宿主机端口映射仍需核实")
		}
	}
	if c.Container && c.ConfigMounted != nil && !*c.ConfigMounted {
		c.Advice = append(c.Advice, "配置路径未检测到挂载，请核对持久化目录")
	}
	if c.Offline > 0 {
		c.Advice = append(c.Advice, "有平台账号离线，请检查平台连接")
	}
}

// Enumeration is read-only. Mutation paths still require one unambiguous instance.
func duplicateInstances(ctx context.Context, root string) (any, error) {
	project, err := projectPath(root)
	if err != nil {
		return nil, err
	}
	dir, err := runtimeDirectory(project)
	if err != nil {
		return nil, err
	}
	entries, err := os.ReadDir(dir)
	if err != nil && !os.IsNotExist(err) {
		return nil, errors.New("无法读取本机控制目录")
	}
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	rows := []InstanceCheck{}
	partial := false
	for _, entry := range entries {
		if len(entry.Name()) != 24 || entry.Type()&os.ModeSymlink != 0 {
			continue
		}
		if ctx.Err() != nil || len(rows) >= 16 {
			partial = true
			break
		}
		file := filepath.Join(dir, entry.Name())
		status, e := sendRuntime(ctx, file, map[string]any{"action": "server.status"}, 2*time.Second)
		if e != nil {
			partial = true
			continue
		}
		if status.Kind == "sandbox" {
			continue
		}
		row := InstanceCheck{PID: status.PID, Manager: status.Manager, Kind: status.Kind}
		if !slices.Contains(status.Capabilities, "workbench.check") || status.Instance == "" {
			row.Notice = "当前版本仅支持实例检查"
		} else {
			reply, e := sendRuntime(ctx, file, map[string]any{"action": "workbench.check", "scope": "duplicates", "instance": status.Instance}, 3*time.Second)
			if e != nil || reply.Instance != status.Instance || reply.Duplicates == nil {
				row.Notice = "未能读取监听和定时任务"
			} else {
				row.Report = reply.Duplicates
			}
		}
		rows = append(rows, row)
	}
	if len(rows) == 0 {
		return nil, errors.New("未发现可查询的运行实例")
	}
	return map[string]any{"instances": rows, "multiple": len(rows) > 1, "partial": partial}, nil
}

func (m Manager) CheckRuntime(ctx context.Context, root, scope string, target *ImageTarget) (any, error) {
	if target != nil && (scope != "image" || !target.Confirm || strings.TrimSpace(target.BotID) == "" || strings.TrimSpace(target.Destination) == "" || len(target.BotID) > 128 || len(target.Destination) > 128) {
		return nil, errors.New("请指定机器人、接收目标并确认发送")
	}
	if scope == "duplicates" {
		return duplicateInstances(ctx, root)
	}
	if scope != "image" && scope != "container" {
		return nil, errors.New("未知自检类型")
	}
	info, err := m.RuntimeAppPort(root, "server.status", 0)
	if err != nil {
		return nil, err
	}
	rt := info.Runtime
	if rt == nil || !rt.ChecksSupported || rt.Instance == "" {
		return nil, errors.New("当前实例不支持此项自检，请检查运行状态和 AlemonJS 版本")
	}
	req := map[string]any{"action": "workbench.check", "instance": rt.Instance, "scope": scope}
	if target != nil {
		req["target"] = target
	}
	reply, err := sendRuntime(ctx, info.endpoint, req, 55*time.Second)
	if err != nil || reply.Instance != rt.Instance {
		if target != nil {
			return nil, errors.New("无法确认是否已发送，请先核对接收端，避免重复发送")
		}
		return nil, errors.New("自检未完成，请核对运行实例或稍后重试")
	}
	if scope == "image" && reply.Image != nil {
		return reply.Image, nil
	}
	if scope == "container" && reply.Container != nil {
		reply.Container.explain()
		return reply.Container, nil
	}
	return nil, errors.New("运行实例未返回自检结果")
}
