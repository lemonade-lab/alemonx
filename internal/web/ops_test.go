package web

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"alemonx/internal/agent"
	"alemonx/internal/mcp"
	"alemonx/internal/robot"
)

func TestMonitorableRootsFiltersNonProjects(t *testing.T) {
	valid := t.TempDir()
	if err := os.WriteFile(filepath.Join(valid, "package.json"), []byte(`{"name":"ok"}`), 0600); err != nil {
		t.Fatal(err)
	}
	notAProject := t.TempDir()
	s := &server{directoryRoots: []string{valid, notAProject, filepath.Join(notAProject, "does-not-exist")}, robots: robot.Manager{}}
	roots := s.monitorableRoots()
	if len(roots) != 1 || roots[0] != valid {
		t.Fatalf("monitorableRoots should keep only valid robot projects, got %v", roots)
	}
}

func TestOpsPrometheusMetrics(t *testing.T) {
	store := agent.NewOpsStoreAt(t.TempDir())
	s := &server{opsStore: store}
	req := httptest.NewRequest(http.MethodGet, "/api/v1/ops/metrics/prometheus", nil)
	rec := httptest.NewRecorder()
	s.opsHandler(rec, req)
	if rec.Code != http.StatusOK || !bytes.Contains(rec.Body.Bytes(), []byte("incident_total")) {
		t.Fatalf("prometheus response: %d %s", rec.Code, rec.Body.String())
	}
}

func TestMonitoringProjectScopeAndArchive(t *testing.T) {
	base := t.TempDir()
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "package.json"), []byte(`{"name":"bot"}`), 0600); err != nil {
		t.Fatal(err)
	}
	store := agent.NewOpsStoreAt(filepath.Join(base, "incidents"))
	s := &server{opsStore: store, opsProjects: agent.NewOpsProjectStore(filepath.Join(base, "ops-projects.json"))}
	if got := s.monitoringReport(root, 5); got.Enabled || got.Unavailable {
		t.Fatalf("unexpected default %+v", got)
	}
	if err := s.setMonitoring(root, "alice", true); err != nil {
		t.Fatal(err)
	}
	if roots := s.monitorableRoots(); len(roots) != 1 || roots[0] != root {
		t.Fatalf("registered roots: %v", roots)
	}
	other := t.TempDir()
	for _, item := range []agent.Incident{{ID: "inc-old", ProjectRoot: root, LastSeen: time.Unix(1, 0)}, {ID: "inc-new", ProjectRoot: root, LastSeen: time.Unix(3, 0), Sample: "password=private-value"}, {ID: "inc-foreign", ProjectRoot: other, LastSeen: time.Unix(4, 0)}} {
		if err := store.SaveIncident(item); err != nil {
			t.Fatal(err)
		}
	}
	got := s.monitoringReport(root, 1)
	if !got.Enabled || got.Total != 2 || len(got.Incidents) != 1 || got.Incidents[0].ID != "inc-new" || strings.Contains(got.Incidents[0].Sample, "private-value") {
		t.Fatalf("bad summary %+v", got)
	}
	if _, err := s.monitorAction("alice", "get_robot_incident", mcp.MonitorRequest{Root: root, IncidentID: "inc-foreign"}); err == nil {
		t.Fatal("cross-project incident")
	}
	if err := s.setMonitoring(root, "alice", false); err != nil {
		t.Fatal(err)
	}
	if s.monitoringReport(root, 5).Total != 2 || len(s.monitorableRoots()) != 0 {
		t.Fatal("disable lost history or kept collecting")
	}
	for _, path := range []string{"policy", "monitor/emergency-stop", "incidents/inc-old/approve", "todos", "maintenance/m1/rollback"} {
		rec := httptest.NewRecorder()
		s.opsHandler(rec, httptest.NewRequest(http.MethodPost, "/api/v1/ops/"+path, nil))
		if rec.Code != http.StatusGone {
			t.Errorf("%s: %d", path, rec.Code)
		}
	}
}

func TestScopedAlertSilenceAndArchive(t *testing.T) {
	root, other := t.TempDir(), t.TempDir()
	store := agent.NewOpsStoreAt(t.TempDir())
	s := &server{opsStore: store}
	for _, item := range []agent.Incident{{ID: "a", ProjectRoot: root}, {ID: "b", ProjectRoot: other}} {
		if err := store.SaveIncident(item); err != nil {
			t.Fatal(err)
		}
		if err := store.SaveMaintenance(agent.MaintenanceRun{ID: "run-" + item.ID, IncidentID: item.ID}); err != nil {
			t.Fatal(err)
		}
		if err := store.SaveTodo(agent.OpsTodo{ID: "todo-" + item.ID, ProjectRoot: item.ProjectRoot}); err != nil {
			t.Fatal(err)
		}
		if err := store.SaveAlert(agent.AlertRecord{Alert: agent.Alert{ProjectRoot: item.ProjectRoot, ID: "alert-" + item.ID}}); err != nil {
			t.Fatal(err)
		}
	}
	view, err := s.monitorArchive(root)
	if err != nil || len(view["todos"].([]map[string]any)) != 1 || len(view["maintenance"].([]map[string]any)) != 1 {
		t.Fatal("incorrect archive scope")
	}
	if _, err := s.monitorAlerts("alice", "ack_robot_alert", mcp.MonitorRequest{Root: root, AlertID: "alert-b"}); err == nil {
		t.Fatal("cross-project ack")
	}
	if _, err := s.monitorAlerts("alice", "silence_robot_alert", mcp.MonitorRequest{Root: root, AlertID: "alert-a", Minutes: 15}); err != nil {
		t.Fatal(err)
	}
	s.alerts.Record = func(agent.Alert) error { t.Fatal("silenced incident sent another alert"); return nil }
	s.notifyIncident(agent.Incident{ID: "a", ProjectRoot: root}, "incident", "high")
}
