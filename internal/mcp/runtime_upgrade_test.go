package mcp

import (
	"encoding/json"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"alemonx/internal/packageschema"
	"alemonx/internal/robot"
)

func TestRuntimeRestartRequiresExplicitProcess(t *testing.T) {
	s, root := backpackFixture(t)
	var submitted ProjectAction
	s.policy.SubmitProjectAction = func(action ProjectAction) (string, error) {
		submitted = action
		return `{"id":"restart-task"}`, nil
	}
	const tool = "alemonjs_restart_robot_process"
	args := map[string]any{"root": root, "processId": 0, "expectedPid": 4321}
	if _, err := backpackCall(t, s, tool, args); err == nil || submitted.Action != "" {
		t.Fatal("accepted an unconfirmed restart")
	}
	args["confirm"] = true
	delete(args, "processId")
	if _, err := backpackCall(t, s, tool, args); err == nil || submitted.Action != "" {
		t.Fatal("accepted a restart without a PM2 ID")
	}
	args["processId"] = 0
	backpackOK(t, s, tool, args)
	if submitted.Root != root || submitted.Action != "pm2-process-restart" || submitted.Message != "0" || submitted.ExpectedPID != 4321 {
		t.Fatalf("unexpected submitted action %+v", submitted)
	}
}

func TestRuntimeConfigCredentialsAreExcluded(t *testing.T) {
	view := packageRuntimeConfigView(robot.PackageConfig{
		Fields: []packageschema.Field{
			{Name: "app_secret", Default: "secret-default"},
			{Name: "backend", Config: []*packageschema.Field{{Name: "opaque", Type: "password", Default: "nested-default"}}},
		},
		Values: map[string]any{
			"app_secret": "secret-value",
			"backend": map[string]any{
				"opaque": "nested-value", "api_url": "https://account:auth-value@example.invalid/api?key=query-value",
			},
		},
	})
	data, err := json.Marshal(view)
	if err != nil {
		t.Fatal(err)
	}
	for _, secret := range []string{"secret-default", "secret-value", "nested-default", "nested-value", "auth-value", "query-value"} {
		if strings.Contains(string(data), secret) {
			t.Fatalf("credential %s leaked", secret)
		}
	}
	if !view.Configured["app_secret"] || !strings.Contains(string(data), "https://example.invalid/api") {
		t.Fatal("missing safe configuration data")
	}
	s, root := backpackFixture(t)
	backpackWrite(t, filepath.Join(root, "alemon.config.yaml"), "app_secret: private")
	if _, err := backpackCall(t, s, "alemonjs_read_project_file", map[string]any{"root": root, "path": "alemon.config.yaml"}); err == nil {
		t.Fatal("raw runtime configuration was readable")
	}
}

func TestMalformedRuntimeConfigDoesNotReturnSourceLines(t *testing.T) {
	s, root := backpackFixture(t)
	backpackWrite(t, filepath.Join(root, "node_modules", "fixture-addon", "package.json"), `{"name":"fixture-addon","alemonjs":{"config":[{"name":"app_secret","type":"string"}]}}`)
	backpackWrite(t, filepath.Join(root, "alemon.config.yaml"), "fixture-addon:\n  app_secret: [confidential-token")
	_, err := s.readPackageRuntimeConfig(root, "fixture-addon")
	if err != robot.ErrRuntimeConfigSyntax {
		t.Fatalf("expected a safe configuration error, got %v", err)
	}
}

func TestProjectFileListingSupportsSubdirectoryAndCursor(t *testing.T) {
	s, root := backpackFixture(t)
	for _, name := range []string{"src/a.ts", "src/b.ts", "src/c.ts", "src/.env", "src/node_modules/lib.js"} {
		backpackWrite(t, filepath.Join(root, name), "fixture")
	}
	args := map[string]any{"root": root, "directory": "src", "limit": 2}
	var page robot.ProjectFilePage
	if err := json.Unmarshal([]byte(backpackOK(t, s, "alemonjs_list_project_files", args)), &page); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(page.Files, []string{"src/a.ts", "src/b.ts"}) || page.NextCursor != "src/b.ts" {
		t.Fatalf("unexpected first page %+v", page)
	}
	args["cursor"] = page.NextCursor
	page = robot.ProjectFilePage{}
	if err := json.Unmarshal([]byte(backpackOK(t, s, "alemonjs_list_project_files", args)), &page); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(page.Files, []string{"src/c.ts"}) || page.NextCursor != "" {
		t.Fatalf("unexpected final page %+v", page)
	}
	args["directory"] = "../"
	if _, err := backpackCall(t, s, "alemonjs_list_project_files", args); err == nil {
		t.Fatal("directory escaped the project")
	}
}

func TestSinglePluginReloadGuards(t *testing.T) {
	s, root := backpackFixture(t)
	const tool = "alemonjs_reload_robot_plugin"
	for profile, want := range map[string]bool{"runtime": true, "plugins": true, "full": true, "development": false, "diagnostics": false, "config": false, "recovery": false} {
		s.policy.Profile = profile
		if s.permitsTool(tool) != want {
			t.Errorf("unexpected access for %s", profile)
		}
	}
	s.policy.Profile = "plugins"
	args := map[string]any{"root": root, "package": "example"}
	if _, err := backpackCall(t, s, tool, args); err == nil || !strings.Contains(err.Error(), "confirm") {
		t.Fatalf("missing confirmation: %v", err)
	}
	args["confirm"] = true
	for _, name := range []string{"", "main", "../demo", "@scope/a/b", "file:local"} {
		args["package"] = name
		if _, err := backpackCall(t, s, tool, args); err == nil || !strings.Contains(err.Error(), "包名") {
			t.Fatalf("accepted %q: %v", name, err)
		}
	}
	args["package"] = "@scope/demo"
	if _, err := backpackCall(t, s, tool, args); err == nil || !strings.Contains(err.Error(), "控制通道") {
		t.Fatalf("offline project: %v", err)
	}
	args["root"] = t.TempDir()
	if _, err := backpackCall(t, s, tool, args); err == nil || !strings.Contains(err.Error(), "机器人列表") {
		t.Fatalf("unregistered project: %v", err)
	}
}
