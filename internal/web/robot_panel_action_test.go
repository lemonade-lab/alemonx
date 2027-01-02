package web

import (
	"testing"

	"alemonx/internal/robot"
)

func TestRobotPanelActionBinding(t *testing.T) {
	var req robotTaskRequest
	req.Action = "app"
	if validatePanelAction(req, nil) != nil {
		t.Fatal("start rejected")
	}
	rt := &robot.RuntimeIdentity{Instance: "live", Kind: "dev", ReloadSupported: true}
	if validatePanelAction(req, rt) == nil {
		t.Fatal("duplicate start")
	}
	req.PanelInstance = "live"
	req.Package = "demo"
	for action, allowed := range map[string]bool{"dev-stop": true, "app-stop": false, "pm2-restart": false, "plugin-reload": true, "delete": false} {
		req.Action = action
		if (validatePanelAction(req, rt) == nil) != allowed {
			t.Fatal(action)
		}
	}
	req.Action = "plugin-reload"
	rt.Instance = "replacement"
	if validatePanelAction(req, rt) == nil {
		t.Fatal("stale instance accepted")
	}
	rt.Manager = "pm2"
	req.PanelInstance = rt.Instance
	req.Action = "pm2-restart"
	if validatePanelAction(req, rt) != nil {
		t.Fatal("pm2 restart rejected")
	}
}
