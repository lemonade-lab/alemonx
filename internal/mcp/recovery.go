package mcp

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"alemonx/internal/agent"
	"alemonx/internal/robot"
	"alemonx/internal/workspace"
)

func recoveryTools() []map[string]any {
	root := stringSchema("机器人列表中的项目目录")
	confirm := boolSchema("已获得用户对本次操作的确认")
	return []map[string]any{
		tool("alemonjs_create_project_snapshot", "保存项目文件快照", "保存 1 至 20 个已存在的普通文本文件，每个最多 1 MiB。仅限 MCP 允许读取的文件。", objectSchema(map[string]any{"root": root, "paths": map[string]any{"type": "array", "items": stringSchema("项目相对路径"), "minItems": 1, "maxItems": 20, "uniqueItems": true}, "confirm": confirm}, "root", "paths", "confirm"), false, false),
		tool("alemonjs_list_project_snapshots", "查看项目快照", "列出最近 40 个 MCP 快照，不返回文件内容。", objectSchema(map[string]any{"root": root}, "root"), true, false),
		tool("alemonjs_restore_project_snapshot", "预览或恢复项目文件", "先不传 confirm 查看变更文件，核对后传入本次 preview 和 confirm=true。文件变化将拒绝恢复。", objectSchema(map[string]any{"root": root, "snapshotId": stringSchema("快照 ID"), "preview": stringSchema("本次预览凭据"), "confirm": confirm}, "root", "snapshotId"), false, true),
		tool("alemonjs_verify_robot_runtime", "观察机器人运行结果", "间隔指定秒数采样两次，比较 PM2 进程、重启次数、端口和平台观测。进程稳定不代表平台已登录。", objectSchema(map[string]any{"root": root, "seconds": map[string]any{"type": "integer", "minimum": 1, "maximum": 30}}, "root"), true, false),
	}
}

var snapshotLock sync.Mutex
var snapshotIDPattern = regexp.MustCompile("^[0-9]{20}-[0-9a-f]{24}$")

func protectedRuntimeConfig(name string) bool {
	base := filepath.Base(filepath.FromSlash(strings.ReplaceAll(name, "\\", "/")))
	base, _, _ = strings.Cut(base, ":")
	base = strings.TrimRight(base, ". ")
	return strings.EqualFold(base, "alemon.config.yaml") || strings.EqualFold(base, "alemon.config.yml")
}

func (s *Server) snapshotFile(root, path string) (agent.FileSnapshot, error) {
	if protectedRuntimeConfig(path) {
		return agent.FileSnapshot{}, errors.New("运行配置不能加入普通快照")
	}
	// Use the MCP file boundary before accessing the workspace editor, which also
	// supports configuration files that are deliberately unavailable over MCP.
	if _, err := s.robots.ReadProjectFile(root, path); err != nil {
		return agent.FileSnapshot{}, err
	}
	file, err := s.robots.ReadWorkspaceProjectText(root, path)
	if err != nil {
		return agent.FileSnapshot{}, err
	}
	return agent.FileSnapshot{Path: path, Exists: true, BeforeData: []byte(file.Content), BeforeHash: file.Revision}, nil
}

func saveSnapshot(store *agent.SnapshotStore, files []agent.FileSnapshot) (string, error) {
	var nonce [12]byte
	if _, err := rand.Read(nonce[:]); err != nil {
		return "", err
	}
	id := fmt.Sprintf("%020d-%s", time.Now().UnixNano(), hex.EncodeToString(nonce[:]))
	if err := store.Save(id, files); err != nil {
		return "", errors.New("快照保存失败")
	}
	return id, nil
}

func (s *Server) recoveryTool(ctx context.Context, name string, args []byte) (string, error) {
	var in struct {
		Root       string   `json:"root"`
		Paths      []string `json:"paths"`
		SnapshotID string   `json:"snapshotId"`
		Confirm    bool     `json:"confirm"`
		Preview    string   `json:"preview"`
		Seconds    int      `json:"seconds"`
	}
	if err := decodeArguments(args, &in); err != nil {
		return "", err
	}
	root, err := s.registeredRobot(in.Root)
	if err != nil {
		return "", err
	}
	if name == "alemonjs_verify_robot_runtime" {
		return s.verifyRobot(ctx, root, in.Seconds)
	}
	base, err := workspace.ResolveRoot(s.workspaceRoot)
	if err != nil {
		return "", err
	}
	dir := filepath.Join(base, "mcp-snapshots", agent.HashBytes([]byte(filepath.Clean(root))))
	store := agent.NewSnapshotStoreAt(dir)
	snapshotLock.Lock()
	defer snapshotLock.Unlock()
	if err := ctx.Err(); err != nil {
		return "", err
	}
	switch name {
	case "alemonjs_create_project_snapshot":
		if !in.Confirm || len(in.Paths) < 1 || len(in.Paths) > 20 {
			return "", errors.New("请确认并指定 1 到 20 个文件")
		}
		files := []agent.FileSnapshot{}
		seen := map[string]bool{}
		for _, path := range in.Paths {
			path = filepath.Clean(path)
			if seen[path] {
				return "", errors.New("快照路径重复")
			}
			seen[path] = true
			file, err := s.snapshotFile(root, path)
			if err != nil {
				return "", err
			}
			files = append(files, file)
		}
		id, err := saveSnapshot(store, files)
		if err != nil {
			return "", err
		}
		return encodeResult(map[string]any{"snapshotId": id, "paths": in.Paths})
	case "alemonjs_list_project_snapshots":
		entries, err := os.ReadDir(dir)
		if err != nil && !os.IsNotExist(err) {
			return "", errors.New("无法读取项目快照")
		}
		out := []map[string]any{}
		for i := len(entries) - 1; i >= 0 && len(out) < 40; i-- {
			entry := entries[i]
			id, ok := strings.CutSuffix(entry.Name(), ".json")
			if !ok || !snapshotIDPattern.MatchString(id) || !entry.Type().IsRegular() {
				continue
			}
			info, err := entry.Info()
			if err != nil {
				continue
			}
			out = append(out, map[string]any{"snapshotId": id, "createdAt": info.ModTime(), "bytes": info.Size()})
		}
		return encodeResult(map[string]any{"snapshots": out})
	case "alemonjs_restore_project_snapshot":
		if !snapshotIDPattern.MatchString(in.SnapshotID) {
			return "", errors.New("快照 ID 无效")
		}
		files, err := store.Load(in.SnapshotID)
		if err != nil || len(files) == 0 || len(files) > 20 {
			return "", errors.New("当前机器人没有该快照")
		}
		changes := []string{}
		current := []agent.FileSnapshot{}
		for _, file := range files {
			latest, err := s.snapshotFile(root, file.Path)
			if err != nil {
				return "", err
			}
			if latest.BeforeHash != file.BeforeHash {
				changes = append(changes, file.Path)
			}
			current = append(current, latest)
		}
		data, err := json.Marshal([]any{root, in.SnapshotID, files, current})
		if err != nil {
			return "", err
		}
		preview := agent.HashBytes(data)
		if !in.Confirm {
			return encodeResult(map[string]any{"preview": preview, "changes": changes})
		}
		if preview != in.Preview {
			return "", errors.New("快照或当前文件已变化，请重新预览并确认")
		}
		if len(changes) == 0 {
			return encodeResult(map[string]any{"restored": changes})
		}
		backup, err := saveSnapshot(store, current)
		if err != nil {
			return "", err
		}
		for i, file := range files {
			if file.BeforeHash == current[i].BeforeHash {
				continue
			}
			if _, err := s.robots.SaveWorkspaceProjectText(root, file.Path, string(file.BeforeData), current[i].BeforeHash); err != nil {
				return "", fmt.Errorf("恢复在 %s 停止，可能已部分写入。恢复前快照 %s：%w", file.Path, backup, err)
			}
		}
		return encodeResult(map[string]any{"restored": changes, "backupSnapshotId": backup})
	}
	return "", errors.New("未知快照操作")
}

func (s *Server) verifyRobot(ctx context.Context, root string, seconds int) (string, error) {
	if seconds == 0 {
		seconds = 5
	}
	if seconds < 1 || seconds > 30 {
		return "", errors.New("观察间隔为 1 到 30 秒")
	}
	before := s.diagnoseRobot(ctx, root)
	timer := time.NewTimer(time.Duration(seconds) * time.Second)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return "", ctx.Err()
	case <-timer.C:
	}
	after := s.diagnoseRobot(ctx, root)
	if err := ctx.Err(); err != nil {
		return "", err
	}
	keys := func(pm robot.DiagnosticPM2) []string {
		var out []string
		for _, p := range pm.Processes {
			if p.Status != "online" || p.PID <= 0 {
				return nil
			}
			out = append(out, fmt.Sprintf("%d/%d/%d", p.ID, p.PID, p.Restarts))
		}
		sort.Strings(out)
		return out
	}
	a, b := keys(before.PM2), keys(after.PM2)
	stable := len(a) > 0 && strings.Join(a, ",") == strings.Join(b, ",")
	view := func(report robot.RobotDiagnostics) map[string]any {
		return map[string]any{"observedAt": report.ObservedAt, "pm2": report.PM2, "ports": report.Ports, "platformConnection": report.PlatformConnection, "localRuntime": report.LocalRuntime}
	}
	return encodeResult(map[string]any{"before": view(before), "after": view(after), "sameOnlinePM2Processes": stable})
}
