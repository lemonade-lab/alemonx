package web

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strings"

	"alemonx/internal/dsh"
	"alemonx/internal/robot"
	"alemonx/internal/systemnetwork"
)

// DSHBridgeHandler is served only on a separate loopback listener. It is not
// mounted below the public workbench router because a browser must never be
// able to present a sidecar bridge token.
func (r *ServerRuntime) DSHBridgeHandler() http.Handler {
	if r == nil || r.server == nil {
		return http.NotFoundHandler()
	}
	return http.HandlerFunc(r.server.dshBridgeHandler)
}

func (s *server) dshBridgeHandler(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/approval" && r.URL.Path != "/pm2" && r.URL.Path != "/network" {
		http.NotFound(w, r)
		return
	}
	if r.Method != http.MethodPost && r.URL.Path != "/network" {
		w.Header().Set("Allow", http.MethodPost)
		writeError(w, http.StatusMethodNotAllowed, "该 bridge 操作暂不支持。")
		return
	}
	if !requestIsLoopback(r) {
		writeError(w, http.StatusForbidden, "DSH bridge 仅接受本机 sidecar。")
		return
	}
	if s.dshRuntimes == nil {
		writeError(w, http.StatusServiceUnavailable, "DSH runtime 不可用。")
		return
	}
	token := strings.TrimSpace(r.Header.Get("X-ALX-DSH-Bridge"))
	runtime, root, ok := s.dshRuntimes.RuntimeForBridgeToken(token)
	if !ok {
		writeError(w, http.StatusUnauthorized, "DSH bridge 凭据无效或已过期。")
		return
	}
	if r.URL.Path == "/network" {
		s.dshBridgeNetwork(w, r)
		return
	}
	var input struct {
		SessionID string `json:"sessionId"`
		ToolName  string `json:"toolName"`
		Reason    string `json:"reason"`
		Action    string `json:"action"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 16<<10)).Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "DSH bridge 请求格式无效。")
		return
	}
	if !validDSHSessionID(input.SessionID) || !runtime.HasSession(input.SessionID) {
		writeError(w, http.StatusForbidden, "DSH bridge 会话不属于当前 runtime。")
		return
	}
	if r.URL.Path == "/pm2" {
		s.dshBridgePM2(w, r, runtime, root, input.SessionID, input.Action)
		return
	}
	if len(input.ToolName) == 0 || len(input.ToolName) > 120 {
		writeError(w, http.StatusBadRequest, "DSH bridge 工具无效。")
		return
	}
	if err := s.awaitDSHBridgeApproval(r.Context(), runtime, root, input.SessionID, input.ToolName, safeApprovalSummary(input.ToolName)); err != nil {
		outcome := "rejected"
		if strings.Contains(err.Error(), "取消") {
			outcome = "cancelled"
		}
		writeJSON(w, http.StatusOK, map[string]string{"outcome": outcome})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"outcome": "allowed-once"})
}

func (s *server) dshBridgeNetwork(w http.ResponseWriter, r *http.Request) {
	target, err := url.Parse(r.Header.Get("X-ALX-Network-URL"))
	if err != nil || target.Scheme != "https" || target.Host != "api.deepseek.com" || target.User != nil || target.Fragment != "" {
		writeError(w, 400, "AI 服务地址无效")
		return
	}
	if r.Method != "GET" && r.Method != "POST" {
		writeError(w, 405, "不支持此 AI 请求")
		return
	}
	request, err := http.NewRequestWithContext(r.Context(), r.Method, target.String(), http.MaxBytesReader(w, r.Body, 16<<20))
	if err != nil {
		writeError(w, 400, "AI 请求无效")
		return
	}
	for _, key := range []string{"Authorization", "Content-Type", "Accept", "User-Agent"} {
		if value := r.Header.Get(key); value != "" {
			request.Header.Set(key, value)
		}
	}
	response, err := systemnetwork.DefaultClient(0).Do(request)
	if err != nil {
		writeError(w, 502, "AI 网络连接失败，请检查全局网络设置")
		return
	}
	defer response.Body.Close()
	for _, key := range []string{"Content-Type", "Cache-Control", "Retry-After"} {
		if value := response.Header.Get(key); value != "" {
			w.Header().Set(key, value)
		}
	}
	w.WriteHeader(response.StatusCode)
	buffer := make([]byte, 32<<10)
	for {
		n, readErr := response.Body.Read(buffer)
		if n > 0 {
			if _, err := w.Write(buffer[:n]); err != nil {
				return
			}
			if f, ok := w.(http.Flusher); ok {
				f.Flush()
			}
		}
		if readErr != nil {
			return
		}
	}
}

func (s *server) dshBridgePM2(w http.ResponseWriter, r *http.Request, runtime *dsh.Runtime, root, sessionID, action string) {
	if s.pm2Guard == nil {
		writeError(w, http.StatusForbidden, "受管 PM2 服务不可用。")
		return
	}
	action = strings.ToLower(strings.TrimSpace(action))
	switch action {
	case "status":
		status, err := s.robots.PM2StatusContext(r.Context(), root)
		if err != nil {
			writeError(w, http.StatusBadGateway, "无法读取 PM2 状态。")
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"summary": safePM2StatusSummary(status)})
		return
	case "logs":
		page, err := s.robots.PM2AuditLogs(root, robot.PM2AuditQuery{Page: 1, PerPage: 40})
		if err != nil {
			writeError(w, http.StatusBadGateway, "无法读取 PM2 日志。")
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"summary": truncateBridgeText(page.Output, 12000)})
		return
	case "restart", "reload":
		if err := s.awaitDSHBridgeApproval(r.Context(), runtime, root, sessionID, "pm2."+action, "请求"+map[string]string{"restart": "重启", "reload": "热重载"}[action]+"项目 PM2 进程"); err != nil {
			writeError(w, http.StatusForbidden, "PM2 操作未获批准。")
			return
		}
		ctx, finish, release, scopeErr := s.beginRobotWork(r.Context(), root, "pm2-"+action)
		if scopeErr != nil {
			writeError(w, http.StatusConflict, scopeErr.Error())
			return
		}
		defer release()
		output, err := s.pm2Guard.Run(ctx, root, action, "dsh:"+sessionID)
		err = finish(err)
		if err != nil {
			writeError(w, http.StatusConflict, "受管 PM2 操作失败。")
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"summary": truncateBridgeText(output, 12000)})
		return
	default:
		writeError(w, http.StatusBadRequest, "PM2 bridge 操作不在白名单。")
	}
}

// awaitDSHBridgeApproval applies the selected session preference without
// widening the bridge's capability whitelist. "auto" is deliberately narrow:
// only project-file edits skip a prompt; commands and PM2 writes still need a
// user decision. "full" is an explicit session-local override for callers
// who have selected it in the composer.
func (s *server) awaitDSHBridgeApproval(ctx context.Context, runtime *dsh.Runtime, root, sessionID, action, summary string) error {
	access := runtime.SessionAccess(sessionID)
	if access == "full" || (access == "auto" && isDSHFileEdit(action)) {
		return nil
	}
	return s.awaitDSHApproval(ctx, runtime, robotAppToken(root), root, sessionID, action, summary)
}

func isDSHFileEdit(action string) bool {
	switch strings.ToLower(strings.TrimSpace(action)) {
	case "write", "edit", "str_replace_editor", "file.write", "file.edit":
		return true
	default:
		return false
	}
}

func safePM2StatusSummary(status robot.PM2Status) string {
	if !status.Configured {
		return "当前项目尚未配置 PM2。"
	}
	if status.Running {
		return "当前项目 PM2 进程正在运行。"
	}
	return "当前项目 PM2 已配置但未运行。"
}

func truncateBridgeText(value string, limit int) string {
	if len(value) <= limit {
		return value
	}
	return value[:limit] + "\n[输出已截断]"
}

func safeApprovalSummary(tool string) string {
	switch strings.ToLower(strings.TrimSpace(tool)) {
	case "write", "edit", "str_replace_editor":
		return "请求修改机器人项目文件"
	case "bash", "pwsh":
		return "请求执行受控项目命令"
	default:
		return "请求执行一次受限工具操作"
	}
}
