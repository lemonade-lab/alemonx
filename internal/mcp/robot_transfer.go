package mcp

import (
	"alemonx/internal/robot"
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"regexp"
)

func (s *Server) robotTransfer(ctx context.Context, name string, args json.RawMessage) (string, error) {
	var input struct {
		Root    string `json:"root"`
		Package string `json:"package"`
		ID      string `json:"backupId"`
		Name    string `json:"name"`
		Confirm bool   `json:"confirm"`
	}
	if e := decodeArguments(args, &input); e != nil {
		return "", e
	}
	var root string
	var e error
	if name != "alemonjs_import_robot" {
		root, e = s.registeredRobot(input.Root)
		if e != nil {
			return "", e
		}
	}
	switch name {
	case "alemonjs_get_plugin_errors":
		data, e := s.robots.PluginErrors(ctx, root, input.Package)
		if e != nil {
			return "", e
		}
		return encodeResult(data)
	case "alemonjs_get_plugin_resources":
		data, e := s.robots.PluginResources(ctx, root, input.Package)
		if e != nil {
			return "", e
		}
		return encodeResult(data)
	case "alemonjs_preflight_plugin_update":
		data, e := s.robots.PreflightPlugin(root, input.Package)
		if e != nil {
			return "", e
		}
		return encodeResult(data)
	case "alemonjs_list_robot_backups":
		data, e := robot.ListBackups(root)
		if e != nil {
			return "", e
		}
		return encodeResult(data)
	}
	if !input.Confirm {
		return "", errors.New("请确认备份或新建机器人目录")
	}
	if name == "alemonjs_export_robot" {
		release, e := robot.BeginOperation(ctx, root)
		if e != nil {
			return "", e
		}
		defer release()
		data, e := s.robots.CreateBackup(ctx, root, "MCP 导出")
		if e != nil {
			return "", e
		}
		f, e := robot.OpenBackup(root, data.ID)
		if e != nil {
			return "", e
		}
		defer f.Close()
		return encodeResult(map[string]any{"backup": data, "path": f.Name()})
	}
	bots, e := s.botsDir()
	if e != nil {
		return "", e
	}
	if e = s.authorizeDestination(filepath.Join(bots, input.Name)); e != nil {
		return "", e
	}
	var f *os.File
	if name == "alemonjs_import_robot" {
		if !regexp.MustCompile("^[a-f0-9]{32}$").MatchString(input.ID) {
			return "", errors.New("请提供迁移包编号")
		}
		path := filepath.Join(filepath.Dir(bots), "imports", input.ID+".alx.zip")
		if e = s.authorizePath(path); e != nil {
			return "", e
		}
		stat, err := os.Lstat(path)
		if err != nil || !stat.Mode().IsRegular() {
			return "", errors.New("请先将同名迁移包放入工作区 imports 目录")
		}
		f, e = os.Open(path)
	} else {
		f, e = robot.OpenBackup(root, input.ID)
	}
	if e != nil {
		return "", e
	}
	defer f.Close()
	dest, e := robot.ImportTransfer(ctx, f, bots, input.Name)
	if e != nil {
		return "", e
	}
	if s.policy.RegisterRobot != nil {
		if e = s.policy.RegisterRobot(dest); e != nil {
			return "", e
		}
	}
	return encodeResult(map[string]any{"path": dest, "started": false, "dependenciesInstalled": false})
}
