package mcp

import (
	"context"
	"errors"
	"strings"
)

type MonitorRequest struct {
	Root       string `json:"root"`
	IncidentID string `json:"incidentId"`
	AlertID    string `json:"alertId"`
	Enabled    *bool  `json:"enabled"`
	Minutes    int    `json:"minutes"`
	Limit      int    `json:"limit"`
	Confirm    bool   `json:"confirm"`
}

func monitoringTools() []map[string]any {
	root := stringSchema("当前账户已登记的机器人目录")
	confirm := boolSchema("用户确认本次修改")
	limit := map[string]any{"type": "integer", "minimum": 1, "maximum": 40}
	alert := stringSchema("告警列表返回的 ID")
	return []map[string]any{
		tool("alemonjs_get_robot_monitoring", "查看监控状态", "查询项目是否启用采集、监控器运行状态以及是否配置通知。", objectSchema(map[string]any{"root": root}, "root"), true, false),
		tool("alemonjs_list_robot_incidents", "查看近期异常", "按最近发生时间返回脱敏异常、次数和指纹。历史记录不能证明当前故障仍在持续。", objectSchema(map[string]any{"root": root, "limit": limit}, "root"), true, false),
		tool("alemonjs_get_robot_incident", "查看异常详情", "查看当前机器人的错误摘要、文件、行号和脱敏堆栈。", objectSchema(map[string]any{"root": root, "incidentId": stringSchema("异常 ID")}, "root", "incidentId"), true, false),
		tool("alemonjs_set_robot_monitoring", "调整运行监控", "仅切换指定机器人的后台监控，不改变进程或运行配置。", objectSchema(map[string]any{"root": root, "enabled": boolSchema("是否采集"), "confirm": confirm}, "root", "enabled", "confirm"), false, true),
		tool("alemonjs_list_robot_alerts", "查看告警", "查看当前机器人的近期告警及确认状态。", objectSchema(map[string]any{"root": root, "limit": limit}, "root"), true, false),
		tool("alemonjs_ack_robot_alert", "确认告警", "记录人工确认，不表示故障已恢复。", objectSchema(map[string]any{"root": root, "alertId": alert, "confirm": confirm}, "root", "alertId", "confirm"), false, true),
		tool("alemonjs_silence_robot_alert", "限时静默告警", "暂时停止该异常产生新通知，保留采集和已入队通知。", objectSchema(map[string]any{"root": root, "alertId": alert, "minutes": map[string]any{"type": "integer", "minimum": 1, "maximum": 1440}, "confirm": confirm}, "root", "alertId", "minutes", "confirm"), false, true),
	}
}

func (s *Server) monitorTool(ctx context.Context, name string, args []byte) (string, error) {
	if s.policy.Monitor == nil {
		return "", errors.New("请连接工作台 HTTP MCP 查询常驻监控")
	}
	var in MonitorRequest
	if err := decodeArguments(args, &in); err != nil {
		return "", err
	}
	root, err := s.registeredRobot(in.Root)
	if err != nil {
		return "", err
	}
	in.Root = root
	if in.Limit == 0 {
		in.Limit = 10
	}
	if in.Limit < 1 || in.Limit > 40 {
		return "", errors.New("一次可查询 1 到 40 条记录")
	}
	switch name {
	case "alemonjs_set_robot_monitoring", "alemonjs_ack_robot_alert", "alemonjs_silence_robot_alert":
		if !in.Confirm {
			return "", errors.New("请先取得用户确认")
		}
	}
	if name == "alemonjs_set_robot_monitoring" && in.Enabled == nil {
		return "", errors.New("请指定是否启用监控")
	}
	if name == "alemonjs_silence_robot_alert" && (in.Minutes < 1 || in.Minutes > 1440) {
		return "", errors.New("静默时间应为 1 到 1440 分钟")
	}
	if err := ctx.Err(); err != nil {
		return "", err
	}
	result, err := s.policy.Monitor(strings.TrimPrefix(name, "alemonjs_"), in)
	if err != nil {
		return "", err
	}
	return encodeResult(result)
}
