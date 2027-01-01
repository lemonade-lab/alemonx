package mcp

import (
	"errors"
	"slices"
	"strings"

	"alemonx/internal/workspace"
)

// Restricted profiles are explicit allowlists. A newly registered tool is
// unavailable to them until its project and side-effect boundaries are reviewed.
func (s *Server) permitsTool(name string) bool {
	if s.policy.Profile == "" || s.policy.Profile == "full" {
		return true
	}
	switch strings.TrimPrefix(name, "alemonjs_") {
	case "get_plugin_errors", "get_plugin_resources", "diagnose_image", "diagnose_duplicates", "diagnose_docker", "compare_runtime_config", "detect_command_conflicts", "compare_runtime_environment", "diagnose_plugin", "verify_plugin", "diagnose_message", "list_robots", "get_robot_run_options", "get_robot_diagnostics", "list_robot_operations", "get_robot_logs", "list_robot_backpack", "get_robot_monitoring", "get_robot_incident", "list_robot_incidents", "list_robot_alerts", "verify_robot_runtime", "get_project_task", "list_project_tasks":
		return true
	case "reload_robot_plugin":
		return s.policy.Profile == "plugins" || s.policy.Profile == "runtime"
	case "send_test_image", "set_robot_monitoring", "ack_robot_alert", "silence_robot_alert", "control_robot_runtime", "restart_robot_process":
		return s.policy.Profile == "runtime"
	case "preflight_plugin_update", "rollback_plugin", "get_backpack_plugin_details", "list_backpack_plugin_versions", "update_backpack_plugins", "manage_backpack_plugin_version", "set_robot_plugin_enabled", "manage_robot_plugin":
		return s.policy.Profile == "plugins"
	case "read_project_file", "write_project_file", "list_project_files":
		return s.policy.Profile == "development"
	case "get_package_runtime_config", "save_package_runtime_config":
		return s.policy.Profile == "config"
	case "list_robot_backups", "create_project_snapshot", "list_project_snapshots", "restore_project_snapshot":
		return s.policy.Profile == "recovery" || s.policy.Profile == "development"
	}
	return false
}

func (s *Server) availableTools() []map[string]any {
	defs := tools()
	if s.policy.Monitor != nil {
		defs = append(defs, monitoringTools()...)
	}
	return slices.DeleteFunc(defs, func(d map[string]any) bool { return !s.permitsTool(d["name"].(string)) })
}

func LimitRobotScope(policy Policy, profile string, roots []string) Policy {
	policy.Profile = profile
	if len(roots) == 0 {
		return policy
	}
	list := policy.RobotList
	policy.RobotList = func() (workspace.RobotList, error) {
		if list == nil {
			return workspace.RobotList{}, errors.New("账户未连接")
		}
		data, err := list()
		if err != nil {
			return workspace.RobotList{}, err
		}
		visible := make([]workspace.RobotEntry, 0, len(roots))
		active := ""
		for _, entry := range data.Projects {
			if slices.ContainsFunc(roots, func(root string) bool { return workspace.SameRobotPath(root, entry.Path) }) {
				visible = append(visible, entry)
				if entry.ID == data.ActiveProjectID {
					active = entry.ID
				}
			}
		}
		data.Projects = visible
		data.ActiveProjectID = active
		return data, nil
	}
	return policy
}
