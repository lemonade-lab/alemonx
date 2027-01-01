package robot

import (
	"context"
	"errors"
	"time"
)

type PluginIncidents struct {
	Groups []struct {
		Plugin      string `json:"plugin"`
		Phase       string `json:"phase"`
		Category    string `json:"category"`
		Occurrences []struct {
			Time    int64  `json:"time"`
			TraceID string `json:"traceId,omitempty"`
		} `json:"occurrences"`
	} `json:"groups"`
	Truncated bool `json:"truncated"`
}

func (m Manager) PluginErrors(ctx context.Context, root, name string) (*PluginIncidents, error) {
	if name != "" && (!packageNamePattern.MatchString(name) || len(name) > 214) {
		return nil, errors.New("插件名称无效")
	}
	info, e := m.RuntimeAppPort(root, "server.status", 0)
	if e != nil {
		return nil, e
	}
	rt := info.Runtime
	if rt == nil || !rt.ErrorsSupported || rt.Instance == "" {
		return nil, errors.New("实例未运行或不支持异常记录，请检查框架版本")
	}
	req := map[string]any{"action": "workbench.errors", "instance": rt.Instance}
	if name != "" {
		req["package"] = name
	}
	reply, e := sendRuntime(ctx, info.endpoint, req, 5*time.Second)
	if e != nil || reply.Instance != rt.Instance || reply.Incidents == nil {
		return nil, errors.New("无法核实当前实例的异常记录")
	}
	return reply.Incidents, nil
}
