package web

import (
	"alemonx/internal/robot"
	"alemonx/internal/workspace"
	"io"
	"net/http"
	"os"
	"path/filepath"
)

func (s *server) robotTransfer(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Method != "POST" || r.Header.Get("X-ALX-Transfer") != "1" {
		writeError(w, 400, "请从工作台操作")
		return
	}
	identity, e := s.auth.Status(s.authToken(r))
	if e != nil || identity.Enabled && !identity.Authenticated {
		writeError(w, 401, "请先登录工作台")
		return
	}
	ws := s.robotListWorkspace()
	list, e := workspace.LoadRobots(ws, identity.RobotScope)
	if e != nil {
		writeError(w, 500, "无法读取机器人列表")
		return
	}
	query := r.URL.Query()
	action := query.Get("action")
	var root string
	for _, item := range list.Projects {
		if workspace.SameRobotPath(item.Path, query.Get("root")) {
			root = item.Path
			break
		}
	}
	if action != "import" && root == "" {
		writeError(w, 403, "请选择已登记的机器人")
		return
	}
	ctx := r.Context()
	if action == "list" {
		rows, e := robot.ListBackups(root)
		if e != nil {
			writeError(w, 400, "无法读取备份")
			return
		}
		writeJSON(w, 200, rows)
		return
	}
	if action == "preflight" {
		plan, e := s.robots.PreflightPlugin(root, query.Get("package"))
		if e != nil {
			writeError(w, 400, e.Error())
			return
		}
		writeJSON(w, 200, plan)
		return
	}
	if query.Get("confirm") != "true" {
		writeError(w, 400, "请确认操作")
		return
	}
	switch action {
	case "backup":
		release, e := robot.BeginOperation(ctx, root)
		if e != nil {
			writeError(w, 409, e.Error())
			return
		}
		defer release()
		row, e := s.robots.CreateBackup(ctx, root, "手动备份")
		if e != nil {
			writeError(w, 400, e.Error())
			return
		}
		writeJSON(w, 200, row)
	case "download", "restore", "import":
		var file *os.File
		if action == "import" {
			file, e = os.CreateTemp("", "alx-import-*")
			if e == nil {
				defer os.Remove(file.Name())
				defer file.Close()
				_, e = io.Copy(file, http.MaxBytesReader(w, r.Body, robot.TransferLimit))
			}
		} else {
			file, e = robot.OpenBackup(root, query.Get("id"))
			if e == nil {
				defer file.Close()
			}
		}
		if e != nil {
			writeError(w, 400, "无法读取迁移包，请核对文件和大小")
			return
		}
		if action == "download" {
			w.Header().Set("Content-Disposition", "attachment; filename="+query.Get("id")+".alx.zip")
			w.Header().Set("Content-Type", "application/zip")
			_, _ = io.Copy(w, file)
			return
		}
		folder, e := workspace.ResolveRoot(ws)
		if e != nil {
			writeError(w, 400, "无法读取工作区")
			return
		}
		dest, e := robot.ImportTransfer(ctx, file, filepath.Join(folder, "bots"), query.Get("name"))
		if e != nil {
			writeError(w, 400, e.Error())
			return
		}
		_, e = workspace.UpdateRobots(ws, identity.RobotScope, workspace.RobotListChange{Scope: list.Scope, Action: "add", Projects: []workspace.RobotEntry{{Path: dest}}})
		if e != nil {
			writeError(w, 409, "已解包但登记失败，请手动添加目录 "+dest)
			return
		}
		writeJSON(w, 200, map[string]string{"path": dest})
	default:
		writeError(w, 400, "未知操作")
	}
}
