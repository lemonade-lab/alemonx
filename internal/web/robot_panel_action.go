package web

import (
	"alemonx/internal/robot"
	"errors"
)

// Panel commands are restricted to the runtime shown at confirmation time.
func validatePanelAction(input robotTaskRequest, rt *robot.RuntimeIdentity) error {
	switch input.Action {
	case "dev", "app", "pm2":
		if rt != nil || input.PanelInstance != "" {
			return errors.New("运行状态已变化，请刷新后再启动")
		}
		return nil
	case "plugin-reload", "dev-stop", "app-stop", "pm2-stop-project", "pm2-restart":
	default:
		return errors.New("侧栏不支持此操作")
	}
	if rt == nil || rt.Instance == "" || rt.Instance != input.PanelInstance {
		return errors.New("机器人实例已变化，请刷新侧栏后重试")
	}
	if input.Action == "plugin-reload" {
		if !rt.ReloadSupported || input.Package == "" {
			return errors.New("请选择支持热重载的插件和运行实例")
		}
		return nil
	}
	if rt.Manager == "pm2" && (input.Action == "pm2-stop-project" || input.Action == "pm2-restart") {
		return nil
	}
	if rt.Manager != "pm2" && ((rt.Kind == "dev" && input.Action == "dev-stop") || (rt.Kind != "dev" && input.Action == "app-stop")) {
		return nil
	}
	return errors.New("运行模式已变化，请刷新后重试")
}
