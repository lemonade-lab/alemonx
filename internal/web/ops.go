package web

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"alemonx/internal/agent"
	"alemonx/internal/robot"
)

func (s *server) opsEnabled(root string) bool {
	if s == nil || s.opsProjects == nil {
		// Keeps focused legacy tests with hand-built server values compatible.
		return true
	}
	state, known, err := s.opsProjects.State(root)
	return err == nil && known && state.Enabled
}

func (s *server) startOpsServices() {
	if !s.opsBackground || len(s.monitorableRoots()) == 0 {
		return
	}
	if s.opsMonitor == nil {
		return
	}
	if !s.opsMonitor.Running() {
		_ = s.opsMonitor.Stop()
	}
	if len(s.alerts.Sinks) > 0 && s.alertWorker != nil && !s.alertWorker.Running() {
		if err := s.alertWorker.Start(context.Background()); err != nil {
			_ = s.opsStore.AppendSignal(agent.OpsSignal{Kind: "alert_delivery", Status: "unavailable", Message: err.Error(), Timestamp: time.Now()})
		}
	}
	if err := s.opsMonitor.Start(context.Background()); err != nil {
		log.Printf("无法启动机器人监控: %v", err)
	}
}

func (s *server) stopOpsServicesIfUnused() {
	if len(s.monitorableRoots()) != 0 {
		return
	}
	if s.opsMonitor != nil {
		_ = s.opsMonitor.Stop()
	}
	if s.alertWorker != nil {
		_ = s.alertWorker.Stop()
	}
}

func (s *server) publishOpsEvent(event opsEvent) {
	if _, ok := s.publishEvent("ops", event.Type, event, nil); !ok {
		return
	}
	if s.opsEvents != nil {
		s.opsEvents.publish(event)
	}
}

// monitorableRoots returns the directory roots that are actual robot
// projects. Browse roots (home, mounts, ALEMONJS_SETUP_ROOTS) are not managed
// robots themselves; a root without a valid robot project cannot produce a
// real runtime incident and must never be health-checked or log-read.
func (s *server) monitorableRoots() []string {
	roots := s.directoryRoots
	if s.opsProjects != nil {
		roots = s.opsProjects.EnabledRoots()
	}
	out := make([]string, 0, len(roots))
	for _, root := range roots {
		if _, err := s.robots.Validate(root); err == nil {
			out = append(out, root)
		}
	}
	return out
}

func (s *server) newOpsMonitor() *agent.OpsMonitor {
	aggregator := agent.NewIncidentAggregator(s.opsStore)
	return &agent.OpsMonitor{
		Aggregator:   aggregator,
		CursorStore:  s.opsStore,
		BatchSource:  robot.PM2LogBatchSource{Robots: s.robots},
		BatchRootsFn: s.monitorableRoots,
		BatchProcess: func(ctx context.Context, root string) []string {
			items, err := s.robots.PM2ProjectProcessesContext(ctx, root)
			if err != nil || len(items) == 0 {
				return []string{"pm2"}
			}
			out := make([]string, 0, len(items))
			for _, item := range items {
				if item.Name != "" {
					out = append(out, item.Name)
				}
			}
			if len(out) == 0 {
				return []string{"pm2"}
			}
			return out
		},
		Lease:      agent.NewLeaseManager(s.opsStore),
		LeaseKey:   "ops-monitor",
		LeaseOwner: s.nodeID,
		LeaseTTL:   3 * time.Minute,
		Interval:   60 * time.Second,
		Stream: func(ctx context.Context, emit func(agent.ErrorEvent)) error {
			var group sync.WaitGroup
			for _, root := range s.monitorableRoots() {
				root := root
				group.Add(1)
				go func() {
					defer group.Done()
					delay := time.Second
					for ctx.Err() == nil {
						if !s.opsEnabled(root) {
							return
						}
						processName := "pm2"
						if processes, err := s.robots.PM2ProjectProcessesContext(ctx, root); err == nil && len(processes) > 0 && processes[0].Name != "" {
							processName = processes[0].Name
						}
						name := processName
						err := s.robots.StreamPM2Logs(ctx, root, func(line string) {
							for _, event := range agent.ParsePM2LogOutput(root, name, line, time.Now()) {
								if !s.opsEnabled(root) {
									return
								}
								emit(event)
							}
						})
						if ctx.Err() != nil {
							return
						}
						_ = err
						select {
						case <-ctx.Done():
							return
						case <-time.After(delay):
						}
						if delay < 30*time.Second {
							delay *= 2
							if delay > 30*time.Second {
								delay = 30 * time.Second
							}
						}
					}
				}()
			}
			<-ctx.Done()
			group.Wait()
			return ctx.Err()
		},
		Signals: func(ctx context.Context) ([]agent.OpsSignal, error) {
			var signals []agent.OpsSignal
			for _, root := range s.monitorableRoots() {
				select {
				case <-ctx.Done():
					return signals, ctx.Err()
				default:
				}
				status, err := s.robots.PM2StatusContext(ctx, root)
				if err != nil {
					signals = append(signals, agent.OpsSignal{ProjectRoot: root, ProcessName: "pm2", Kind: "health", Status: "error", Message: err.Error(), Timestamp: time.Now()})
					continue
				}
				if !status.Running {
					signals = append(signals, agent.OpsSignal{ProjectRoot: root, ProcessName: "pm2", Kind: "process_exit", Status: status.Status, Message: "PM2 进程不在线", Timestamp: time.Now()})
				}
			}
			return signals, nil
		},
		OnSignal: func(signal agent.OpsSignal) {
			// A signal from a root that is not a valid robot project is
			// browse-root noise (for example a home directory without
			// package.json). Never turn it into an alert or an incident.
			if _, err := s.robots.Validate(signal.ProjectRoot); err != nil {
				return
			}
			if !s.opsEnabled(signal.ProjectRoot) {
				return
			}

			signal.Message = robot.BoundedDiagnosticText(signal.Message, 512)
			_ = s.opsStore.AppendSignal(signal)
			if signal.Kind == "process_exit" || signal.Status == "error" {
				event := agent.ErrorEvent{ProjectRoot: signal.ProjectRoot, ProcessName: signal.ProcessName, Timestamp: signal.Timestamp, RawMessage: signal.Kind + ": " + signal.Message}
				if incident, _, err := aggregator.Ingest(event); err == nil {
					s.notifyIncident(incident, signal.Kind, "high")
				}
			}
		},
		OnIncident: func(incident agent.Incident, _ bool) {
			if s.opsEnabled(incident.ProjectRoot) {
				s.notifyIncident(incident, "incident", incident.Severity)
			}
		},
	}
}

func (s *server) notifyIncident(incident agent.Incident, kind, severity string) {
	s.publishOpsEvent(opsEvent{Type: "incident.changed"})
	if !safeRecordID(incident.ID) {
		return
	}
	s.alertMu.Lock()
	defer s.alertMu.Unlock()
	alert := agent.Alert{ID: "alert-" + incident.ID, IncidentID: incident.ID, Kind: kind, Severity: severity, ProjectRoot: incident.ProjectRoot, Message: robot.BoundedDiagnosticText(incident.Sample, 512), Fingerprint: incident.Fingerprint, Timestamp: time.Now()}
	if record, err := s.opsStore.GetAlert(alert.ID); err == nil && (record.SilencedUntil.After(time.Now()) || time.Since(record.Timestamp) < 5*time.Minute) {
		return
	}
	if len(s.alerts.Sinks) == 0 {
		if s.alerts.Record != nil {
			_ = s.alerts.Record(alert)
		}
		return
	}
	s.alerts.Notify(context.Background(), alert)
}

func (s *server) opsEventsHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "该操作暂不支持。")
		return
	}
	if !s.requireEventRole(w, r, "viewer", "ops.events", "ops") {
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeError(w, http.StatusInternalServerError, "SSE 不受支持。")
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	if s.opsEvents == nil {
		writeError(w, http.StatusServiceUnavailable, "运维事件流尚未初始化。")
		return
	}
	sub := s.opsEvents.subscribe()
	defer s.opsEvents.unsubscribe(sub)
	heartbeat := time.NewTicker(25 * time.Second)
	defer heartbeat.Stop()
	for {
		select {
		case event := <-sub:
			data, err := json.Marshal(event)
			if err != nil {
				continue
			}
			if _, err := w.Write([]byte("data: " + string(data) + "\n\n")); err != nil {
				return
			}
			flusher.Flush()
		case <-heartbeat.C:
			if _, err := w.Write([]byte(": ping\n\n")); err != nil {
				return
			}
			flusher.Flush()
		case <-r.Context().Done():
			return
		}
	}
}

func (s *server) opsHandler(w http.ResponseWriter, r *http.Request) {
	if s.opsStore == nil {
		writeError(w, http.StatusServiceUnavailable, "运维中心尚未初始化")
		return
	}
	switch r.Method {
	case http.MethodGet, http.MethodPost, http.MethodPatch, http.MethodDelete:
	default:
		writeError(w, http.StatusMethodNotAllowed, "不支持的请求方法")
		return
	}
	path := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/v1/ops"), "/")
	if path == "metrics/prometheus" && r.Method == http.MethodGet {
		metrics, err := s.opsStore.Metrics()
		if err != nil {
			writeError(w, 500, err.Error())
			return
		}
		w.Header().Set("Content-Type", "text/plain; version=0.0.4")
		_, _ = fmt.Fprintf(w, "incident_total %d\nincident_deduplicated_total %d\nai_wakeup_total %d\nopen_todo_total %d\nmaintenance_runs_total %d\nmaintenance_success_total %d\nmaintenance_failure_total %d\nmaintenance_rollback_total %d\npm2_action_failure_total %d\nbudget_exhausted_total %d\nincident_resolved_total %d\nincident_mttr_seconds %f\nalert_delivery_total %d\nalert_delivery_failure_total %d\nlease_takeover_total %d\nrecovery_conflict_total %d\n", metrics.Incidents, metrics.IncidentDeduplicated, metrics.AIWakeups, metrics.OpenTodos, metrics.MaintenanceRuns, metrics.AutoFixSuccess, metrics.MaintenanceFailures, metrics.Rollbacks, metrics.PM2ActionFailures, metrics.BudgetExhausted, metrics.Resolved, metrics.AverageRecoverySecs, metrics.AlertDeliveryTotal, metrics.AlertDeliveryFailures, metrics.LeaseTakeovers, metrics.RecoveryConflicts)
		return
	}

	writeError(w, http.StatusGone, "旧运维中心已下线，请使用运行页面的生产诊断或工作台 MCP。")
}
