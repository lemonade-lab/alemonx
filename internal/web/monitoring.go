package web

import (
	"encoding/json"
	"errors"
	"net/http"
	"path/filepath"
	"sort"
	"time"

	"alemonx/internal/agent"
	"alemonx/internal/mcp"
	"alemonx/internal/robot"
	"alemonx/internal/workspace"
)

func (s *server) monitoringReport(root string, limit int) *robot.Monitoring {
	report := &robot.Monitoring{Incidents: []robot.DiagnosticIncident{}, Webhook: len(s.alerts.Sinks) > 0}
	if s.opsProjects == nil || s.opsStore == nil {
		report.Unavailable = true
		return report
	}
	state, _, err := s.opsProjects.State(root)
	if err != nil {
		report.Unavailable = true
		return report
	}
	report.Enabled = state.Enabled
	if state.Enabled && s.opsMonitor.Running() {
		_, validationErr := s.robots.Validate(root)
		report.Running = validationErr == nil
	}
	if limit == 0 {
		return report
	}
	items, err := s.opsStore.ListIncidents()
	if err != nil {
		report.Unavailable = true
		return report
	}
	local := make([]agent.Incident, 0)
	for _, item := range items {
		if workspace.SameRobotPath(item.ProjectRoot, root) {
			local = append(local, item)
		}
	}
	sort.SliceStable(local, func(i, j int) bool { return local[i].LastSeen.After(local[j].LastSeen) })
	report.Total = len(local)
	for _, item := range local[:min(len(local), limit)] {
		report.Incidents = append(report.Incidents, incidentView(item, false))
	}
	return report
}

func incidentView(item agent.Incident, detail bool) robot.DiagnosticIncident {
	text := robot.BoundedDiagnosticText
	view := robot.DiagnosticIncident{ID: item.ID, Process: text(item.ProcessName, 120), Fingerprint: item.Fingerprint, Severity: item.Severity, Occurrences: item.Occurrences, FirstSeen: item.FirstSeen, LastSeen: item.LastSeen, Sample: text(item.Sample, 400)}
	if detail {
		view.Stack = text(item.Stack, 4096)
		view.File = text(item.File, 300)
		view.Line = item.Line
		view.Sample = text(item.Sample, 2048)
	}
	return view
}

func (s *server) setMonitoring(root, actor string, enabled bool) error {
	s.monitorMu.Lock()
	defer s.monitorMu.Unlock()
	if s.opsProjects == nil || s.opsStore == nil {
		return errors.New("监控存储暂不可用")
	}
	if enabled {
		if _, err := s.robots.Validate(root); err != nil {
			return errors.New("无法监控无效的机器人项目")
		}
	}
	if err := s.opsProjects.SetEnabled(root, enabled); err != nil {
		return errors.New("无法保存监控设置")
	}
	action := "monitor.disable"
	if enabled {
		action = "monitor.enable"
		s.startOpsServices()
	} else {
		s.stopOpsServicesIfUnused()
	}
	_ = s.opsStore.AppendAudit(agent.AuditEntry{Actor: actor, Action: action, Resource: root, Result: "accepted", Created: time.Now()})
	s.publishOpsEvent(opsEvent{Type: "monitor.changed"})
	return nil
}

func (s *server) robotMonitoringHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Method != http.MethodPost {
		writeError(w, 405, "仅支持修改监控设置。")
		return
	}
	identity, err := s.auth.Status(s.authToken(r))
	if err != nil || identity.Enabled && !identity.Authenticated {
		writeError(w, 401, "请先登录。")
		return
	}
	var input struct {
		Root    string `json:"root"`
		Enabled *bool  `json:"enabled"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384)).Decode(&input) != nil || input.Enabled == nil || input.Root == "" {
		writeError(w, 400, "监控参数无效。")
		return
	}
	list, err := workspace.LoadRobots(s.robotListWorkspace(), identity.RobotScope)
	if err != nil {
		writeError(w, 500, "无法读取机器人列表。")
		return
	}
	for _, entry := range list.Projects {
		if !workspace.SameRobotPath(input.Root, entry.Path) {
			continue
		}
		if err := s.setMonitoring(entry.Path, identity.Account, *input.Enabled); err != nil {
			writeError(w, 409, err.Error())
			return
		}
		writeJSON(w, 200, s.monitoringReport(entry.Path, 5))
		return
	}
	writeError(w, 403, "请从当前账户的机器人列表选择机器人。")
}

func (s *server) monitorAction(actor, action string, in mcp.MonitorRequest) (any, error) {
	if s.opsStore == nil || s.opsProjects == nil {
		return nil, errors.New("监控存储不可用")
	}
	switch action {
	case "set_robot_monitoring":
		if err := s.setMonitoring(in.Root, actor, *in.Enabled); err != nil {
			return nil, err
		}
		return s.monitoringReport(in.Root, 0), nil
	case "get_robot_monitoring":
		return s.monitoringReport(in.Root, 0), nil
	case "list_robot_incidents":
		return s.monitoringReport(in.Root, in.Limit), nil
	case "get_robot_incident":
		items, err := s.opsStore.ListIncidents()
		if err != nil {
			return nil, errors.New("无法读取异常记录")
		}
		for _, item := range items {
			if item.ID == in.IncidentID && workspace.SameRobotPath(in.Root, item.ProjectRoot) {
				return incidentView(item, true), nil
			}
		}
		return nil, errors.New("当前机器人没有该异常记录")
	case "list_robot_alerts", "ack_robot_alert", "silence_robot_alert":
		return s.monitorAlerts(actor, action, in)
	}
	return nil, errors.New("不支持的监控操作")
}

func (s *server) monitorAlerts(actor, action string, in mcp.MonitorRequest) (any, error) {
	s.alertMu.Lock()
	defer s.alertMu.Unlock()
	items, err := s.opsStore.ListAlerts()
	if err != nil {
		return nil, errors.New("无法读取告警记录")
	}
	sort.SliceStable(items, func(i, j int) bool { return items[i].Timestamp.After(items[j].Timestamp) })
	out := []map[string]any{}
	for _, item := range items {
		if !workspace.SameRobotPath(item.ProjectRoot, in.Root) {
			continue
		}
		if action != "list_robot_alerts" {
			if in.AlertID != item.ID || !safeRecordID(item.ID) {
				continue
			}
			item.Updated = time.Now()
			if action == "ack_robot_alert" {
				item.Status = "acked"
				item.Acknowledged = actor
			} else {
				item.Status = "silenced"
				item.SilencedUntil = item.Updated.Add(time.Duration(in.Minutes) * time.Minute)
			}
			if err := s.opsStore.SaveAlert(item); err != nil {
				return nil, errors.New("无法保存告警状态")
			}
			_ = s.opsStore.AppendAudit(agent.AuditEntry{Actor: actor, Action: action, Resource: item.ID, Result: "accepted", Created: item.Updated})
			return map[string]any{"id": item.ID, "status": item.Status, "silencedUntil": item.SilencedUntil}, nil
		}
		out = append(out, map[string]any{"id": item.ID, "incidentId": item.IncidentID, "status": item.Status, "silencedUntil": item.SilencedUntil, "message": robot.BoundedDiagnosticText(item.Message, 400), "timestamp": item.Timestamp})
		if len(out) >= in.Limit {
			break
		}
	}
	if action != "list_robot_alerts" {
		return nil, errors.New("当前机器人没有该告警")
	}
	return map[string]any{"alerts": out}, nil
}

func safeRecordID(id string) bool {
	return id != "" && filepath.Base(id) == id && id != "." && id != ".."
}

// monitorArchive is read-only. Do not expose old prompts, proposed commands,
// task output or sessions through the robot's diagnostics endpoint.
func (s *server) monitorArchive(root string) (map[string]any, error) {
	if s.opsStore == nil {
		return nil, errors.New("监控存储不可用")
	}
	incidents, err := s.opsStore.ListIncidents()
	if err != nil {
		return nil, err
	}
	ids := map[string]bool{}
	for _, item := range incidents {
		if workspace.SameRobotPath(root, item.ProjectRoot) {
			ids[item.ID] = true
		}
	}
	todos, err := s.opsStore.ListTodos()
	if err != nil {
		return nil, err
	}
	pending := []map[string]any{}
	for _, item := range todos {
		if workspace.SameRobotPath(root, item.ProjectRoot) {
			pending = append(pending, map[string]any{"id": item.ID, "status": item.Status, "created": item.Created, "title": robot.BoundedDiagnosticText(item.Title, 240)})
		}
	}
	runs, err := s.opsStore.ListMaintenance()
	if err != nil {
		return nil, err
	}
	history := []map[string]any{}
	for _, item := range runs {
		if ids[item.IncidentID] {
			history = append(history, map[string]any{"id": item.ID, "incidentId": item.IncidentID, "created": item.Created, "status": item.Status, "rolledBack": item.RollbackPerformed})
		}
	}
	return map[string]any{"todos": pending, "maintenance": history}, nil
}
