package mcp

import (
	"context"
	"fmt"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"alemonx/internal/catalog"
	"alemonx/internal/robot"
	"alemonx/internal/workspace"
)

func robotTools() []map[string]any {
	root := stringSchema("从机器人列表取得的机器人目录。")
	confirm := boolSchema("用户已确认本次操作。")
	return []map[string]any{
		tool("alemonjs_list_robots", "我的机器人", "列出当前账户保存的机器人，以及最近选中的机器人。", objectSchema(map[string]any{}), true, false),
		tool("alemonjs_list_robot_backpack", "查看机器人背包", "列出指定机器人的背包包、版本、有效性和启用状态。", objectSchema(map[string]any{"root": root}, "root"), true, false),
		tool("alemonjs_get_robot_run_options", "查看机器人启动方式", "查看已启用插件、项目可用的启动脚本和此机器人的后台进程。", objectSchema(map[string]any{"root": root}, "root"), true, false),
		tool("alemonjs_manage_robot_plugin", "安装或卸载机器人插件", "从官方资源目录安装 Git 插件到指定机器人的背包，或卸载背包内指定插件。返回操作任务。", objectSchema(map[string]any{"root": root, "action": map[string]any{"type": "string", "enum": []string{"install", "uninstall"}}, "resourceId": stringSchema("安装时填写官方 Git 插件资源 ID。"), "package": stringSchema("卸载时填写背包包名。"), "confirm": confirm}, "root", "action", "confirm"), false, true),
		tool("alemonjs_set_robot_plugin_enabled", "启用或停用背包插件", "调整指定机器人下次启动时加载的背包插件。", objectSchema(map[string]any{"root": root, "package": stringSchema("背包中的包名。"), "enabled": boolSchema("true 为启用，false 为停用。"), "confirm": confirm}, "root", "package", "enabled", "confirm"), false, true),
		tool("alemonjs_control_robot_runtime", "启动或停止机器人", "按开发模式或 PM2 后台模式启动或停止指定机器人。工作台连接还支持前台模式。", objectSchema(map[string]any{"root": root, "mode": map[string]any{"type": "string", "enum": []string{"development", "foreground", "background"}}, "action": map[string]any{"type": "string", "enum": []string{"start", "stop"}}, "confirm": confirm}, "root", "mode", "action", "confirm"), false, true),
		tool("alemonjs_restart_robot_process", "重启指定 PM2 进程", "按生产诊断返回的 PM2 进程 ID 和当前 PID 重启一个机器人后台进程。进程变更时拒绝执行。返回任务 ID，完成后另行核对启动状态。", objectSchema(map[string]any{
			"root": root, "processId": map[string]any{"type": "integer", "minimum": 0}, "expectedPid": map[string]any{"type": "integer", "minimum": 1}, "confirm": confirm,
		}, "root", "processId", "expectedPid", "confirm"), false, true),
		tool("alemonjs_get_robot_diagnostics", "检查机器人生产状态", "只读检查项目、登录配置缺项、PM2 进程、监听端口、本机运行和近期任务。报告会区分未登记、守护进程离线和无法读取。", objectSchema(map[string]any{"root": root}, "root"), true, false),
		tool("alemonjs_list_robot_operations", "列出机器人操作时间线", "列出当前机器人近期任务、状态、时间和失败原因。使用 get_project_task 按 ID 读取步骤和输出。工作台内置 HTTP 可以查询工作台任务。", objectSchema(map[string]any{
			"root": root, "status": map[string]any{"type": "string", "enum": []string{"running", "completed", "failed", "stopped", "cancelled"}},
			"limit": map[string]any{"type": "integer", "minimum": 1, "maximum": 40},
		}, "root"), true, false),
		tool("alemonjs_get_robot_logs", "查看机器人日志", "读取脱敏日志。本机模式返回近期运行日志。PM2 模式默认查询 stdout 和 stderr。排查应用错误时，请保留两路来源并用关键词或时间范围缩小结果。时间筛选会排除无法识别时间戳的行，并返回排除条数和实际读取范围。", objectSchema(map[string]any{
			"root": root, "mode": map[string]any{"type": "string", "enum": []string{"local", "background"}},
			"query":   stringSchema("可选关键词。"),
			"page":    map[string]any{"type": "integer", "minimum": 1},
			"perPage": map[string]any{"type": "integer", "minimum": 1, "maximum": 100},
			"source": map[string]any{
				"type": "string", "enum": []string{"all", "out", "err"},
				"description": "仅 PM2。省略或使用 all 时查询两路，out 为 stdout，err 为 stderr。AlemonJS 的 logger.error 默认写到 stdout。",
			},
			"date":  stringSchema("仅 PM2。工作台本地时区 YYYY-MM-DD。"),
			"since": stringSchema("仅 PM2。RFC3339 开始时间。"),
			"until": stringSchema("仅 PM2。RFC3339 结束时间。"),
		}, "root", "mode"), true, false),
	}
}

func (s *Server) registeredRobot(root string) (string, error) {
	if s.policy.RobotList == nil {
		return "", fmt.Errorf("请使用工作台 MCP 连接，或在 STDIO 配置中提供工作台账户认证")
	}
	list, err := s.policy.RobotList()
	if err != nil {
		return "", err
	}
	for _, item := range list.Projects {
		if workspace.SameRobotPath(item.Path, root) {
			if err := s.authorizePath(item.Path); err != nil {
				return "", err
			}
			return item.Path, nil
		}
	}
	return "", fmt.Errorf("请从当前账户的机器人列表选择机器人")
}

func (s *Server) listAccountRobots() (string, error) {
	if s.policy.RobotList == nil {
		return "", fmt.Errorf("请使用工作台 MCP 连接，或在 STDIO 配置中提供工作台账户认证")
	}
	list, err := s.policy.RobotList()
	if err != nil {
		return "", err
	}
	robots := make([]workspace.RobotEntry, 0, len(list.Projects))
	active := ""
	for _, item := range list.Projects {
		if s.authorizePath(item.Path) == nil {
			robots = append(robots, item)
			if item.ID == list.ActiveProjectID {
				active = item.ID
			}
		}
	}
	return encodeResult(map[string]any{"robots": robots, "activeRobotId": active})
}

func (s *Server) robotTool(ctx context.Context, name string, arguments []byte) (string, error) {
	if name == "alemonjs_list_robots" {
		return s.listAccountRobots()
	}
	var input struct {
		ResourceID  string `json:"resourceId"`
		Root        string `json:"root"`
		Package     string `json:"package"`
		Enabled     *bool  `json:"enabled"`
		Confirm     bool   `json:"confirm"`
		ProcessID   *int   `json:"processId"`
		ExpectedPID int    `json:"expectedPid"`
		Mode        string `json:"mode"`
		Action      string `json:"action"`
		Query       string `json:"query"`
		Page        int    `json:"page"`
		PerPage     int    `json:"perPage"`
		Source      string `json:"source"`
		Date        string `json:"date"`
		Since       string `json:"since"`
		Until       string `json:"until"`
		Status      string `json:"status"`
		Limit       int    `json:"limit"`
	}
	if err := decodeArguments(arguments, &input); err != nil {
		return "", err
	}
	root, err := s.registeredRobot(input.Root)
	if err != nil {
		return "", err
	}
	switch name {
	case "alemonjs_list_robot_backpack":
		packages, err := s.robots.LocalPackages(root)
		if err != nil {
			return "", err
		}
		enabled, err := s.robots.EnabledApps(root)
		if err != nil {
			return "", err
		}
		type backpackEntry struct {
			robot.LocalPackage
			Enabled bool `json:"enabled"`
		}
		entries := make([]backpackEntry, 0, len(packages))
		for _, item := range packages {
			entries = append(entries, backpackEntry{LocalPackage: item, Enabled: slices.Contains(enabled, item.Name)})
		}
		return encodeResult(entries)
	case "alemonjs_get_robot_run_options":
		return s.robotRunOptions(ctx, root)
	case "alemonjs_manage_robot_plugin":
		if !input.Confirm {
			return "", fmt.Errorf("请在用户确认后传 confirm=true")
		}
		return s.manageRobotPlugin(root, input.Action, input.ResourceID, input.Package)
	case "alemonjs_set_robot_plugin_enabled":
		if !input.Confirm || input.Enabled == nil {
			return "", fmt.Errorf("请明确确认并指定插件的启用状态")
		}
		packages, err := s.robots.LocalPackages(root)
		if err != nil {
			return "", err
		}
		if !slices.ContainsFunc(packages, func(item robot.LocalPackage) bool {
			return item.Name == input.Package && (!*input.Enabled || item.Valid)
		}) {
			return "", fmt.Errorf("请先从背包列表选择有效插件")
		}
		result, err := s.robots.SetAppEnabled(root, input.Package, *input.Enabled)
		if err != nil {
			return "", err
		}
		return encodeResult(map[string]any{"message": result.Output, "enabled": *input.Enabled, "appliesOnNextStart": true})
	case "alemonjs_control_robot_runtime":
		if !input.Confirm {
			return "", fmt.Errorf("请在用户确认后传 confirm=true")
		}
		return s.controlRobot(root, input.Mode, input.Action)
	case "alemonjs_restart_robot_process":
		if !input.Confirm || input.ProcessID == nil || *input.ProcessID < 0 || input.ExpectedPID <= 0 {
			return "", fmt.Errorf("请确认并指定 PM2 进程 ID 和诊断返回的当前 PID")
		}
		return s.submitProjectAction(ProjectAction{
			Root: root, Action: "pm2-process-restart", Message: strconv.Itoa(*input.ProcessID), ExpectedPID: input.ExpectedPID,
		})
	case "alemonjs_get_robot_diagnostics":
		return encodeResult(s.diagnoseRobot(ctx, root))
	case "alemonjs_list_robot_operations":
		operations, err := s.robotOperationList(ctx, root, input.Status, input.Limit)
		if err != nil {
			return "", err
		}
		return encodeResult(operations)
	case "alemonjs_get_robot_logs":
		if input.Mode == "background" {
			if input.PerPage < 0 || input.PerPage > 100 || input.Page < 0 {
				return "", fmt.Errorf("每页限制 1 到 100 行，页码从 1 开始")
			}
			perPage := input.PerPage
			if perPage == 0 {
				perPage = 100
			}
			ctx, cancel := context.WithTimeout(ctx, 8*time.Second)
			defer cancel()
			source := strings.ToLower(input.Source)
			if source == "" {
				source = "all"
			}
			result, err := s.robots.DiagnosticPM2Logs(ctx, root, robot.PM2AuditQuery{
				Page: input.Page, PerPage: perPage,
				Query: strings.TrimSpace(input.Query), Source: source, Date: input.Date, Since: input.Since, Until: input.Until,
			})
			if err != nil {
				return "", err
			}
			return encodeResult(struct {
				robot.PM2AuditPage
				SourceFilter string `json:"sourceFilter"`
			}{PM2AuditPage: result, SourceFilter: source})
		}
		if input.Source != "" || input.Date != "" || input.Since != "" || input.Until != "" || input.PerPage != 0 {
			return "", fmt.Errorf("日志来源、日期和分页筛选适用于 PM2 日志")
		}
		if input.Mode != "local" {
			return "", fmt.Errorf("请选择 local 或 background 日志")
		}
		if s.policy.LocalRobotLogs != nil {
			return s.policy.LocalRobotLogs(root, strings.TrimSpace(input.Query))
		}
		return s.developmentLogs(root, input.Query)
	}
	return "", fmt.Errorf("未知机器人操作")
}

func (s *Server) manageRobotPlugin(root, action, resourceID, name string) (string, error) {
	command := ""
	switch action {
	case "install":
		resource, err := catalog.Detail(resourceID)
		if err != nil {
			return "", err
		}
		target, err := catalog.InstallTarget(resource)
		if err != nil {
			return "", err
		}
		if resource.Type != "js-plugin" || !strings.HasPrefix(target, "git+") {
			return "", fmt.Errorf("请选择通过 Git 安装的机器人插件")
		}
		command, name = "install-package", target
	case "uninstall":
		packages, err := s.robots.LocalPackages(root)
		if err != nil {
			return "", err
		}
		if !slices.ContainsFunc(packages, func(item robot.LocalPackage) bool { return item.Name == name }) {
			return "", fmt.Errorf("请从此机器人的背包列表选择要卸载的插件")
		}
		command = "remove-local-package"
	default:
		return "", fmt.Errorf("请选择安装或卸载")
	}
	return s.submitProjectAction(ProjectAction{Root: root, Action: command, Package: name})
}

func (s *Server) robotRunOptions(ctx context.Context, root string) (string, error) {
	enabled, err := s.robots.EnabledApps(root)
	if err != nil {
		return "", err
	}
	status, err := s.robots.RuntimeOverview(root)
	if err != nil {
		return "", err
	}
	preflight, preflightErr := s.robots.RuntimePreflight(root)
	background, pm2Err := s.robots.DiagnosticPM2Status(ctx, root)
	available := make([]string, 0, 3)
	if status.HasDevScript {
		available = append(available, "development")
	}
	if status.HasAppScript && s.policy.ControlRobot != nil {
		available = append(available, "foreground")
	}
	if status.HasStartScript || status.PM2Configured || len(background.Processes) > 0 {
		available = append(available, "background")
	}
	return encodeResult(map[string]any{
		"robot": filepath.Base(root), "enabledPlugins": enabled, "project": status,
		"availableModes": available, "startTool": "alemonjs_control_robot_runtime",
		"backgroundProcesses": background.Processes, "backgroundStatusAvailable": pm2Err == nil, "backgroundState": background.State,
		"preflight": preflight, "preflightAvailable": preflightErr == nil,
	})
}

func (s *Server) controlRobot(root, mode, action string) (string, error) {
	if action != "start" && action != "stop" {
		return "", fmt.Errorf("请选择启动或停止")
	}
	if mode != "development" && mode != "foreground" && mode != "background" {
		return "", fmt.Errorf("请选择开发、前台或后台模式")
	}
	if s.policy.ControlRobot != nil {
		return s.policy.ControlRobot(root, mode, action)
	}
	if mode == "foreground" {
		return "", fmt.Errorf("前台模式请通过工作台 MCP 启动")
	}
	if mode == "development" {
		if action == "start" {
			return encodeResult(s.startDevelopment(root))
		}
		for _, task := range s.listTasks(root) {
			if task.Action == "dev" && task.Status == "running" {
				return s.stopDevelopment(task.ID)
			}
		}
		return encodeResult(map[string]string{"status": "stopped"})
	}
	command := "pm2"
	if action == "stop" {
		command = "pm2-stop-project"
	}
	return encodeResult(s.startTask(root, command, func() (string, error) {
		result, err := s.robots.Run(root, command, "", "", "", "", "", true)
		return result.Output, err
	}))
}
