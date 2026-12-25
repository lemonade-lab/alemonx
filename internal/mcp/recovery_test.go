package mcp

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"alemonx/internal/workspace"
)

func TestMonitorAndSnapshotToolsRespectScopeAndRevision(t *testing.T) {
	root := t.TempDir()
	write := func(file, text string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(root, file), []byte(text), 0600); err != nil {
			t.Fatal(err)
		}
	}
	write("package.json", `{"name":"bot"}`)
	write("app.ts", "first")
	write("alemon.config.yaml", "hidden")
	s := NewServerWithPolicyAndWorkspace("test", nil, Policy{AllowedRoots: []string{root}, RobotList: func() (workspace.RobotList, error) {
		return workspace.RobotList{Projects: []workspace.RobotEntry{{Path: root}}}, nil
	}}, t.TempDir())
	call := func(name string, args map[string]any, wantError bool) map[string]any {
		t.Helper()
		if args["root"] == nil {
			args["root"] = root
		}
		data, _ := json.Marshal(args)
		result, err := s.execute(context.Background(), "alemonjs_"+name, data)
		if (err != nil) != wantError {
			t.Fatalf("%s: expected error %v got %v", name, wantError, err)
		}
		if err != nil {
			return nil
		}
		var parsed map[string]any
		if err := json.Unmarshal([]byte(result), &parsed); err != nil {
			t.Fatal(err)
		}
		return parsed
	}
	call("list_robot_incidents", map[string]any{}, true)
	call("create_project_snapshot", map[string]any{"paths": []string{"app.ts"}}, true)
	call("create_project_snapshot", map[string]any{"confirm": true, "paths": []string{"alemon.config.yaml"}}, true)
	call("list_project_snapshots", map[string]any{"root": t.TempDir()}, true)
	id := call("create_project_snapshot", map[string]any{"confirm": true, "paths": []string{"app.ts"}}, false)["snapshotId"]
	list := call("list_project_snapshots", map[string]any{}, false)
	if len(list["snapshots"].([]any)) != 1 {
		t.Fatal("expected one snapshot")
	}
	write("app.ts", "second")
	args := map[string]any{"snapshotId": id}
	preview := call("restore_project_snapshot", args, false)
	write("app.ts", "later edit")
	args["confirm"] = true
	args["preview"] = preview["preview"]
	call("restore_project_snapshot", args, true)
	data, _ := os.ReadFile(filepath.Join(root, "app.ts"))
	if string(data) != "later edit" {
		t.Fatal("overwrote later edits")
	}
	args["confirm"] = false
	args["preview"] = call("restore_project_snapshot", args, false)["preview"]
	args["confirm"] = true
	restored := call("restore_project_snapshot", args, false)
	data, _ = os.ReadFile(filepath.Join(root, "app.ts"))
	if string(data) != "first" || restored["backupSnapshotId"] == nil {
		t.Fatal("restore or backup failed")
	}
	defs, _ := json.Marshal(monitoringTools())
	if !strings.Contains(string(defs), "alemonjs_list_robot_alerts") {
		t.Fatal("missing alert tool")
	}
}

func TestMCPProfileFiltersDiscoveryAndExecution(t *testing.T) {
	root, other := t.TempDir(), t.TempDir()
	policy := LimitRobotScope(Policy{RobotList: func() (workspace.RobotList, error) {
		return workspace.RobotList{Projects: []workspace.RobotEntry{{Path: root}, {Path: other}}}, nil
	}}, "diagnostics", []string{root})
	s := NewServerWithPolicyAndWorkspace("test", nil, policy, t.TempDir())
	defs, _ := json.Marshal(s.availableTools())
	if strings.Contains(string(defs), "alemonjs_write_project_file") || !strings.Contains(string(defs), "alemonjs_get_robot_diagnostics") {
		t.Fatal("wrong tool list")
	}
	if _, err := s.execute(context.Background(), "alemonjs_write_project_file", []byte(`{}`)); err == nil || !strings.Contains(err.Error(), "未授权") {
		t.Fatal("tool not denied")
	}
	if _, err := s.registeredRobot(other); err == nil {
		t.Fatal("other robot visible")
	}
	if _, err := s.registeredRobot(root); err != nil {
		t.Fatal(err)
	}
}
