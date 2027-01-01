// Package mcp exposes the guarded AlemonJS project operations through the
// Model Context Protocol (MCP) stdio transport.
package mcp

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"alemonx/internal/catalog"
	"alemonx/internal/project"
	"alemonx/internal/releases"
	"alemonx/internal/robot"
	"alemonx/internal/setupplugin"
	"alemonx/internal/system"
	"alemonx/internal/workspace"
)

const protocolVersion = "2025-06-18"

type Server struct {
	version       string
	templates     fs.FS
	workspaceRoot string
	robots        robot.Manager
	policy        Policy
	mu            sync.RWMutex
	tasks         map[string]operationTask
	processes     map[string]*exec.Cmd
	stopping      map[string]bool
	liveOutput    map[string]*runtimeLogBuffer
	taskID        atomic.Uint64
}

// Policy limits which local filesystem roots this MCP process may manage.
// An empty list preserves the legacy local-client behaviour.
type Policy struct {
	Profile               string
	Monitor               func(string, MonitorRequest) (any, error)
	CheckAccount          func() error
	OnToolCall            func(name string, success bool)
	WorkbenchTask         func(context.Context, string) (root, payload string, ok bool)
	Diagnostics           func(context.Context, string) robot.RobotDiagnostics
	WorkbenchOperations   func(context.Context, string) []robot.DiagnosticOperation
	WorkbenchProjectTasks func(context.Context, []string) []robot.DiagnosticOperation
	AllowedRoots          []string
	RobotList             func() (workspace.RobotList, error)
	RegisterRobot         func(string) error
	ControlRobot          func(root, mode, action string) (string, error)
	SubmitProjectAction   func(ProjectAction) (string, error)
	LocalRobotLogs        func(root, query string) (string, error)
}

// ProjectAction carries a confirmed operation to the workbench task runner.
type ProjectAction struct {
	Root        string `json:"root"`
	Action      string `json:"action"`
	Package     string `json:"package"`
	Message     string `json:"message"`
	Version     string `json:"version"`
	Tag         string `json:"tag"`
	ExpectedPID int    `json:"expectedPid,omitempty"`
}

type operationTask struct {
	ID         string     `json:"id"`
	Root       string     `json:"root"`
	Action     string     `json:"action"`
	Status     string     `json:"status"`
	Output     string     `json:"output,omitempty"`
	Error      string     `json:"error,omitempty"`
	CreatedAt  time.Time  `json:"createdAt"`
	FinishedAt *time.Time `json:"finishedAt,omitempty"`
}

// NewServer creates a local-only MCP server. It deliberately has no HTTP
// transport: stdio means an AI client must be explicitly configured on the
// same computer before it can access local robot projects.
func NewServer(version string, templates fs.FS) *Server {
	return NewServerWithPolicy(version, templates, Policy{})
}

func NewServerWithPolicy(version string, templates fs.FS, policy Policy) *Server {
	return &Server{version: version, templates: templates, policy: policy, tasks: map[string]operationTask{}, processes: map[string]*exec.Cmd{}, stopping: map[string]bool{}, liveOutput: map[string]*runtimeLogBuffer{}}
}

// NewServerWithPolicyAndWorkspace is NewServerWithPolicy plus an explicit
// workspace root used as the default destination for new projects.
func NewServerWithPolicyAndWorkspace(version string, templates fs.FS, policy Policy, workspaceRoot string) *Server {
	server := NewServerWithPolicy(version, templates, policy)
	server.workspaceRoot = workspaceRoot
	return server
}

func (s *Server) botsDir() (string, error) {
	root := s.workspaceRoot
	if root == "" {
		resolved, err := workspace.ResolveRoot("")
		if err != nil {
			return "", fmt.Errorf("无法解析工作区目录：%w", err)
		}
		root = resolved
	}
	return filepath.Join(root, "bots"), nil
}

// HTTPHandler exposes the Streamable HTTP MCP transport at /mcp. The caller
// must bind it to loopback or place it behind a real authorization gateway.
// A non-empty bearer token is mandatory so another local process cannot call
// project-management tools without the user's explicit configuration.
func (s *Server) HTTPHandler(token string) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		writer.Header().Set("Cache-Control", "no-store")
		writer.Header().Set("MCP-Protocol-Version", protocolVersion)
		if request.URL.Path != "/mcp" {
			writeHTTPError(writer, http.StatusNotFound, errorResponse(nil, -32600, "MCP 端点是 /mcp"))
			return
		}
		if !validLocalOrigin(request.Header.Get("Origin")) {
			writeHTTPError(writer, http.StatusForbidden, errorResponse(nil, -32002, "MCP HTTP Origin 不被允许"))
			return
		}
		if token == "" || request.Header.Get("Authorization") != "Bearer "+token {
			writeHTTPError(writer, http.StatusUnauthorized, errorResponse(nil, -32001, "MCP HTTP 认证失败"))
			return
		}
		switch request.Method {
		case http.MethodGet:
			// Server-to-client notifications are not required for the AlemonJS
			// control plane. Streamable HTTP explicitly permits a server to
			// decline an independent SSE stream with 405.
			writer.Header().Set("Allow", http.MethodGet+", "+http.MethodPost)
			writeHTTPError(writer, http.StatusMethodNotAllowed, errorResponse(nil, -32600, "此 MCP 端点不提供独立 SSE 流"))
			return
		case http.MethodPost:
		default:
			writer.Header().Set("Allow", http.MethodGet+", "+http.MethodPost)
			writeHTTPError(writer, http.StatusMethodNotAllowed, errorResponse(nil, -32600, "MCP HTTP 仅支持 POST 或 GET"))
			return
		}
		if version := request.Header.Get("MCP-Protocol-Version"); version != "" && version != protocolVersion {
			writeHTTPError(writer, http.StatusBadRequest, errorResponse(nil, -32600, "不支持的 MCP 协议版本"))
			return
		}
		var message rpcRequest
		if err := json.NewDecoder(io.LimitReader(request.Body, 1024*1024)).Decode(&message); err != nil {
			writeHTTPError(writer, http.StatusBadRequest, errorResponse(nil, -32700, "JSON 请求无法识别"))
			return
		}
		if message.ID == nil {
			writer.WriteHeader(http.StatusAccepted)
			return
		}
		writer.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(writer).Encode(s.handle(request.Context(), message))
	})
}

// validLocalOrigin prevents browser pages on arbitrary sites from using a
// loopback MCP endpoint as a DNS-rebinding target. Native MCP clients normally
// omit Origin; when it is present it must itself be a local HTTP(S) origin.
func validLocalOrigin(origin string) bool {
	if origin == "" {
		return true
	}
	parsed, err := url.Parse(origin)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Hostname() == "" {
		return false
	}
	host := strings.ToLower(parsed.Hostname())
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

func writeHTTPError(writer http.ResponseWriter, status int, response rpcResponse) {
	writer.Header().Set("Content-Type", "application/json")
	writer.WriteHeader(status)
	_ = json.NewEncoder(writer).Encode(response)
}

// Serve implements the newline-delimited JSON-RPC transport required by MCP
// stdio clients. Diagnostic output must never be written to stdout.
func (s *Server) Serve(input io.Reader, output io.Writer) error {
	scanner := bufio.NewScanner(input)
	scanner.Buffer(make([]byte, 64*1024), 1024*1024)
	encoder := json.NewEncoder(output)
	for scanner.Scan() {
		var request rpcRequest
		if err := json.Unmarshal(scanner.Bytes(), &request); err != nil {
			if err := encoder.Encode(errorResponse(nil, -32700, "JSON 请求无法识别")); err != nil {
				return err
			}
			continue
		}
		if request.ID == nil { // MCP notifications do not receive a response.
			continue
		}
		response := s.handle(context.Background(), request)
		if err := encoder.Encode(response); err != nil {
			return err
		}
	}
	return scanner.Err()
}

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (s *Server) handle(ctx context.Context, request rpcRequest) rpcResponse {
	if request.JSONRPC != "2.0" {
		return errorResponse(request.ID, -32600, "仅支持 JSON-RPC 2.0")
	}
	switch request.Method {
	case "initialize":
		return resultResponse(request.ID, map[string]any{
			"protocolVersion": protocolVersion,
			"capabilities":    map[string]any{"tools": map[string]any{"listChanged": false}, "resources": map[string]any{"listChanged": false}},
			"serverInfo":      map[string]string{"name": "alemonx", "version": s.version},
		})
	case "ping":
		return resultResponse(request.ID, map[string]any{})
	case "tools/list":
		return resultResponse(request.ID, map[string]any{"tools": s.availableTools()})
	case "tools/call":
		return s.callTool(ctx, request.ID, request.Params)
	case "resources/list":
		return resultResponse(request.ID, map[string]any{"resources": []map[string]any{{"uri": "alemonjs://mcp/capabilities", "name": "AlemonJS MCP capabilities", "description": "MCP control boundary and available management capabilities.", "mimeType": "application/json"}}})
	case "resources/read":
		return s.readResource(request.ID, request.Params)
	default:
		return errorResponse(request.ID, -32601, "不支持的 MCP 方法")
	}
}

func tools() []map[string]any {
	return append([]map[string]any{
		tool("alemonjs_project_status", "项目状态", "读取本机 AlemonJS/Node.js 机器人项目的依赖和包管理器状态，不修改文件。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径，目录必须含 package.json。")}, "root"), true, false),
		tool("alemonjs_check_environment", "检查环境", "检查 Setup 中指定目标所需的本机运行环境，不修改系统。", objectSchema(map[string]any{"goalId": map[string]any{"type": "string", "enum": []string{"install", "develop", "mobile", "web", "build"}, "description": "Setup 目标 ID。"}, "variant": stringSchema("web 可为 clean/docker；build 可为 npm/git；install 和 develop 可为 bun。")}, "goalId"), true, false),
		toolExternal("alemonjs_list_releases", "列出版本", "从官方 GitHub 仓库读取支持应用的发布版本。", objectSchema(map[string]any{"app": map[string]any{"type": "string", "enum": []string{"alemonapp", "alx", "alemonx"}, "description": "应用 ID。"}}, "app")),
		toolExternal("alemonjs_check_setup_update", "检查 Setup 更新", "检查当前 ALemonX 是否有官方更新。", objectSchema(map[string]any{})),
		toolExternal("alemonjs_search_resources", "搜索官方资源", "搜索官方资源，支持类型、子类型与分页。安装方式以 installMode 为准；登录和配置声明需读取本地已安装包。", objectSchema(map[string]any{"type": stringSchema("资源类型 ID，可省略；多个用逗号连接。"), "subtype": stringSchema("子类型 ID。"), "q": stringSchema("关键词，最多200字符。"), "page": map[string]any{"type": "integer", "minimum": 1, "maximum": 100000}, "pageSize": map[string]any{"type": "integer", "minimum": 1, "maximum": 100}})),
		toolExternal("alemonjs_get_resource", "读取官方资源详情", "按资源 ID 读取安装方式、包名、仓库和 Markdown 文档。", objectSchema(map[string]any{"id": stringSchema("官方资源 ID。")}, "id")),
		toolExternal("alemonjs_resource_taxonomy", "读取资源分类", "读取官方资源类型或指定父类型下的子类型，不根据 ID 前缀猜测归属。", objectSchema(map[string]any{"type": stringSchema("提供父类型 ID 时返回子类型，否则返回资源类型。")})),
		toolExternal("alemonjs_list_catalog", "读取生态目录", "读取官方 AlemonJS 应用或环境连接目录。", objectSchema(map[string]any{"kind": map[string]any{"type": "string", "enum": []string{"apps", "environment"}, "description": "目录类型。"}}, "kind")),
		toolExternal("alemonjs_get_catalog_document", "读取生态文档", "读取开放平台资源详情中的 Markdown 文档。", objectSchema(map[string]any{"source": stringSchema("开放平台资源 ID。")}, "source")),
		tool("alemonjs_get_catalog_package_config", "读取生态配置", "读取当前机器人已安装包的配置声明。", objectSchema(map[string]any{"root": stringSchema("机器人目录。"), "package": stringSchema("已安装包名。")}, "root", "package"), true, false),
		tool("alemonjs_list_project_files", "列出项目文件", "列出机器人项目内可由 AI 管理的源码和配置文件。大项目可按子目录或游标分页。", objectSchema(map[string]any{
			"root": stringSchema("机器人项目的绝对路径。"), "directory": stringSchema("可选的项目相对子目录。"),
			"limit": map[string]any{"type": "integer", "minimum": 1, "maximum": 200}, "cursor": stringSchema("上一页返回的 nextCursor。"),
		}, "root"), true, false),
		tool("alemonjs_read_project_file", "读取项目文件", "读取机器人项目内的源码或配置文件。不能读取 alemon.config.yaml、.env、.npmrc、密钥、Git 元数据、依赖目录或符号链接；运行配置使用脱敏接口。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。"), "path": stringSchema("相对于机器人项目根目录的文件路径，例如 src/index.ts。")}, "root", "path"), true, false),
		tool("alemonjs_write_project_file", "写入项目文件", "创建或更新机器人项目中的源码或配置文件。必须在用户明确确认后调用；不能写入密钥、Git 元数据、依赖目录或符号链接。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。"), "path": stringSchema("相对于机器人项目根目录的文件路径；父目录必须已存在。"), "content": stringSchema("完整的新文本内容。"), "confirm": map[string]any{"type": "boolean", "description": "用户已经明确确认本次文件写入时为 true。"}}, "root", "path", "content", "confirm"), false, true),
		tool("alemonjs_package_inventory", "读取本地安装状态", "读取项目依赖与背包的真实安装、启用状态，可与官方资源按包名或仓库匹配。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。")}, "root"), true, false),
		tool("alemonjs_list_local_packages", "列出本地包", "列出机器人项目 packages 目录中已发现的本地 AlemonJS 包。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。")}, "root"), true, false),
		tool("alemonjs_get_package_runtime_config", "读取运行配置", "读取已安装 AlemonJS 包声明的运行配置。凭据字段只返回是否已配置。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。"), "package": stringSchema("已安装的包名。")}, "root", "package"), true, false),
		tool("alemonjs_save_package_runtime_config", "保存运行配置", "按包声明的字段校验后保存 AlemonJS 运行配置。必须在用户明确确认后调用。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。"), "package": stringSchema("已安装的包名。"), "values": map[string]any{"type": "object", "additionalProperties": true, "description": "按配置声明传入原生 JSON 值，包括字符串、数字、布尔值、数组、对象或 null。"}, "confirm": boolSchema("用户已经确认保存运行配置时为 true。")}, "root", "package", "values", "confirm"), false, true),
		tool("alemonjs_get_package_manifest", "读取发布信息", "读取 package.json 中由 Setup 管理的发布信息。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。")}, "root"), true, false),
		tool("alemonjs_save_package_manifest", "保存发布信息", "校验并保存 package.json 的名称、版本、仓库和发布访问级别。必须在用户明确确认后调用。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。"), "manifest": manifestSchema(), "confirm": boolSchema("用户已经确认保存发布信息时为 true。")}, "root", "manifest", "confirm"), false, true),
		tool("alemonjs_get_npm_publish_status", "检查 NPM 发布", "读取 NPM 发布前检查结果，不会发布。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。")}, "root"), true, false),
		tool("alemonjs_get_npm_pack_preview", "预览 NPM 打包", "读取 npm pack 将包含的文件列表，不会发布。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。")}, "root"), true, false),
		tool("alemonjs_get_git_release_status", "检查 GIT 发布", "读取 GIT 发布与发布前检查结果，不会创建标签或推送。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。")}, "root"), true, false),
		tool("alemonjs_initialize_git", "初始化 Git", "按指定作者、仓库和首个提交初始化项目 Git 仓库。必须在用户明确确认后调用。", objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。"), "authorName": stringSchema("提交作者姓名。"), "authorEmail": stringSchema("提交作者邮箱。"), "repository": stringSchema("可选 origin 地址。"), "message": stringSchema("可选首个提交说明。"), "confirm": boolSchema("用户已经确认初始化 Git 时为 true。")}, "root", "authorName", "authorEmail", "confirm"), false, true),
		tool("alemonjs_start_project_action", "启动项目操作", "异步执行受限项目操作，并返回可供轮询的任务 ID。包含可停止的 dev 开发模式、PM2 生命周期、构建和发布操作；必须在用户明确同意后传 confirm=true，不支持任意 shell 命令。", actionSchema(), false, true),
		tool("alemonjs_stop_development", "停止开发模式", "停止由 alemonjs_start_project_action 的 dev 操作启动的开发机器人。必须在用户明确确认后调用。", objectSchema(map[string]any{"taskId": stringSchema("dev 操作返回的任务 ID。"), "confirm": boolSchema("用户已经确认停止开发机器人时为 true。")}, "taskId", "confirm"), false, true),
		tool("alemonjs_get_project_task", "查询项目操作", "查询一个 MCP 项目操作任务的实时状态和输出。", objectSchema(map[string]any{"taskId": stringSchema("alemonjs_start_project_action 返回的任务 ID。")}, "taskId"), true, false),
		tool("alemonjs_list_project_tasks", "列出项目操作", "列出项目操作任务。工作台 MCP 返回持久化任务历史。", objectSchema(map[string]any{"root": stringSchema("可选。仅返回该机器人项目的操作任务。")}), true, false),
		tool("alemonjs_list_setup_plugins", "列出 Setup 插件", "列出当前电脑可用的 Setup 插件及其 Web 界面入口（是否已安装、可运行）。不执行插件代码。", objectSchema(map[string]any{}), true, false),
		tool("alemonjs_create_project", "创建项目", "使用内置模板创建 AlemonJS 项目，并安装依赖。会写入磁盘、联网下载依赖，必须在用户明确确认后调用。", objectSchema(map[string]any{"config": map[string]any{"type": "object", "description": "与 ALemonX 创建向导相同的项目配置。"}, "confirm": boolSchema("用户已经确认创建项目时为 true。")}, "config", "confirm"), false, true),
	}, append(append(robotTools(), backpackTools()...), recoveryTools()...)...)
}

func tool(name, title, description string, schema map[string]any, readOnly, destructive bool) map[string]any {
	return map[string]any{"name": name, "title": title, "description": description, "inputSchema": schema, "annotations": map[string]any{"readOnlyHint": readOnly, "destructiveHint": destructive, "openWorldHint": false}}
}

func toolExternal(name, title, description string, schema map[string]any) map[string]any {
	result := tool(name, title, description, schema, true, false)
	result["annotations"] = map[string]any{"readOnlyHint": true, "destructiveHint": false, "openWorldHint": true}
	return result
}

func actionSchema() map[string]any {
	return objectSchema(map[string]any{"root": stringSchema("机器人项目的绝对路径。"), "action": map[string]any{"type": "string", "enum": []string{"install", "build", "dev", "pm2", "pm2-stop", "pm2-status", "install-package", "uninstall-package", "commit", "npm-version", "git-release", "npm-publish"}, "description": "要执行的受限操作。"}, "package": stringSchema("仅 install-package/uninstall-package 时需要，且必须是受支持的 AlemonJS 包。"), "message": stringSchema("commit 使用提交说明，git-release 和 npm-publish 使用所选源码提交。"), "version": stringSchema("npm-version 或 git-release 时需要，格式为 1.2.3。"), "tag": stringSchema("npm-publish 时使用的 npm 标签，默认 latest。"), "confirm": boolSchema("用户已经明确确认本次本机修改或命令执行时为 true。")}, "root", "action", "confirm")
}

func objectSchema(properties map[string]any, required ...string) map[string]any {
	schema := map[string]any{"type": "object", "properties": properties, "additionalProperties": false}
	// JSON Schema requires `required`, when present, to be an array. Omitting it
	// is the portable representation for zero required properties; encoding a
	// nil Go slice would otherwise emit `required: null`, which strict MCP
	// clients can reject while validating a tool schema.
	if len(required) > 0 {
		schema["required"] = required
	}
	return schema
}

func stringSchema(description string) map[string]any {
	return map[string]any{"type": "string", "description": description}
}

func boolSchema(description string) map[string]any {
	return map[string]any{"type": "boolean", "description": description}
}

func manifestSchema() map[string]any {
	return objectSchema(map[string]any{"name": stringSchema("npm 包名。"), "version": stringSchema("语义化版本，例如 1.2.3。"), "description": stringSchema("单行包说明。"), "homepage": stringSchema("可选主页 URL。"), "repository": stringSchema("可选仓库 URL。"), "license": stringSchema("可选许可证标识。"), "private": boolSchema("是否私有包。"), "access": map[string]any{"type": "string", "enum": []string{"", "public", "restricted"}, "description": "发布访问级别。"}}, "name", "version", "description", "private")
}

// Audit only registered tool names. The client controls the raw name field.
var auditableTools = sync.OnceValue(func() map[string]bool {
	names := make(map[string]bool)
	for _, tool := range append(tools(), monitoringTools()...) {
		names[tool["name"].(string)] = true
	}
	return names
})

func (s *Server) callTool(ctx context.Context, id json.RawMessage, params json.RawMessage) rpcResponse {
	var call struct {
		Name      string          `json:"name"`
		Arguments json.RawMessage `json:"arguments"`
	}
	if err := json.Unmarshal(params, &call); err != nil || call.Name == "" {
		return errorResponse(id, -32602, "tools/call 参数无效")
	}
	text, err := s.execute(ctx, call.Name, call.Arguments)
	if s.policy.OnToolCall != nil {
		name := "unknown"
		if auditableTools()[call.Name] {
			name = call.Name
		}
		s.policy.OnToolCall(name, err == nil)
	}
	return resultResponse(id, toolResult(text, err))
}

func (s *Server) execute(ctx context.Context, name string, arguments json.RawMessage) (string, error) {
	if s.policy.CheckAccount != nil {
		if err := s.policy.CheckAccount(); err != nil {
			return "", err
		}
	}
	if !s.permitsTool(name) {
		return "", errors.New("当前连接密钥未授权此工具")
	}
	switch name {
	case "alemonjs_create_project_snapshot", "alemonjs_list_project_snapshots", "alemonjs_restore_project_snapshot", "alemonjs_verify_robot_runtime":
		return s.recoveryTool(ctx, name, arguments)
	case "alemonjs_get_robot_monitoring", "alemonjs_set_robot_monitoring", "alemonjs_list_robot_incidents", "alemonjs_get_robot_incident", "alemonjs_list_robot_alerts", "alemonjs_ack_robot_alert", "alemonjs_silence_robot_alert":
		return s.monitorTool(ctx, name, arguments)
	case "alemonjs_get_plugin_errors", "alemonjs_get_plugin_resources", "alemonjs_preflight_plugin_update", "alemonjs_list_robot_backups", "alemonjs_export_robot", "alemonjs_restore_robot_backup", "alemonjs_import_robot":
		return s.robotTransfer(ctx, name, arguments)
	case "alemonjs_list_robots", "alemonjs_list_robot_backpack", "alemonjs_get_robot_run_options",
		"alemonjs_manage_robot_plugin", "alemonjs_set_robot_plugin_enabled", "alemonjs_diagnose_image", "alemonjs_diagnose_duplicates", "alemonjs_diagnose_docker", "alemonjs_send_test_image", "alemonjs_compare_runtime_config", "alemonjs_detect_command_conflicts", "alemonjs_compare_runtime_environment", "alemonjs_diagnose_plugin", "alemonjs_verify_plugin", "alemonjs_diagnose_message", "alemonjs_rollback_plugin", "alemonjs_reload_robot_plugin", "alemonjs_control_robot_runtime", "alemonjs_get_robot_logs",
		"alemonjs_get_robot_diagnostics", "alemonjs_list_robot_operations", "alemonjs_restart_robot_process":
		return s.robotTool(ctx, name, arguments)
	case "alemonjs_get_backpack_plugin_details", "alemonjs_list_backpack_plugin_versions",
		"alemonjs_update_backpack_plugins", "alemonjs_manage_backpack_plugin_version", "alemonjs_import_backpack_plugin",
		"alemonjs_clone_backpack_plugin", "alemonjs_set_backpack_plugins_enabled", "alemonjs_get_backpack_plugin_order",
		"alemonjs_move_backpack_plugin", "alemonjs_get_backpack_workspace", "alemonjs_set_backpack_workspace":
		return s.backpackTool(name, arguments)
	case "alemonjs_project_status":
		var input struct {
			Root string `json:"root"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		result, err := s.robots.Run(input.Root, "dependency-status", "", "", "", "", "", false)
		return result.Output, err
	case "alemonjs_check_environment":
		var input struct {
			GoalID  string `json:"goalId"`
			Variant string `json:"variant"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if !validEnvironmentCheck(input.GoalID, input.Variant) {
			return "", fmt.Errorf("环境检查目标或方式无效")
		}
		return encodeResult(system.NewChecker().CheckGoal(input.GoalID, input.Variant))
	case "alemonjs_list_releases":
		var input struct {
			App string `json:"app"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		items, err := releases.List(input.App)
		if err != nil {
			return "", err
		}
		return encodeResult(items)
	case "alemonjs_check_setup_update":
		update, err := releases.SetupUpdate(s.version)
		if err != nil {
			return "", err
		}
		return encodeResult(update)
	case "alemonjs_search_resources":
		var input struct {
			Type     string `json:"type"`
			Subtype  string `json:"subtype"`
			Q        string `json:"q"`
			Page     int    `json:"page"`
			PageSize int    `json:"pageSize"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if input.Page == 0 {
			input.Page = 1
		}
		if input.PageSize == 0 {
			input.PageSize = 20
		}
		if input.Page < 1 || input.Page > 100000 || input.PageSize < 1 || input.PageSize > 100 || len([]rune(strings.TrimSpace(input.Q))) > 200 {
			return "", errors.New("搜索分页参数无效")
		}
		query := url.Values{"page": {strconv.Itoa(input.Page)}, "pageSize": {strconv.Itoa(input.PageSize)}}
		if input.Type != "" {
			query.Set("type", input.Type)
		}
		if input.Subtype != "" {
			query.Set("subtype", input.Subtype)
		}
		if input.Q != "" {
			query.Set("q", input.Q)
		}
		var result catalog.ResourcePage
		if err := catalog.PlatformGet("resources", query, &result); err != nil {
			return "", err
		}
		return encodeResult(result)
	case "alemonjs_get_resource":
		var input struct {
			ID string `json:"id"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		resource, err := catalog.Detail(input.ID)
		if err != nil {
			return "", err
		}
		return encodeResult(resource)
	case "alemonjs_resource_taxonomy":
		var input struct {
			Type string `json:"type"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		path := "resource-types"
		query := url.Values{}
		if input.Type != "" {
			path = "resource-subtypes"
			query.Set("type", input.Type)
		}
		var result map[string]any
		if err := catalog.PlatformGet(path, query, &result); err != nil {
			return "", err
		}
		return encodeResult(result)
	case "alemonjs_list_catalog":
		var input struct {
			Kind string `json:"kind"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		items, err := catalog.Fetch(input.Kind)
		if err != nil {
			return "", err
		}
		return encodeResult(items)
	case "alemonjs_get_catalog_document":
		var input struct {
			Source string `json:"source"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		document, err := catalog.LoadDocument(input.Source)
		if err != nil {
			return "", err
		}
		return encodeResult(document)
	case "alemonjs_get_catalog_package_config":
		var input struct {
			Root    string `json:"root"`
			Package string `json:"package"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		return s.readPackageRuntimeConfig(input.Root, input.Package)
	case "alemonjs_read_project_file":
		var input struct {
			Root string `json:"root"`
			Path string `json:"path"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		if protectedRuntimeConfig(input.Path) {
			return "", fmt.Errorf("运行配置可能包含凭据，请使用脱敏配置或机器人诊断接口")
		}
		result, err := s.robots.ReadProjectFile(input.Root, input.Path)
		return result.Output, err
	case "alemonjs_list_project_files":
		var input struct {
			Root      string `json:"root"`
			Directory string `json:"directory"`
			Limit     int    `json:"limit"`
			Cursor    string `json:"cursor"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		if input.Limit != 0 || input.Cursor != "" || input.Directory != "" {
			page, err := s.robots.ListProjectFilePage(input.Root, input.Directory, input.Cursor, input.Limit)
			if err != nil {
				return "", err
			}
			return encodeResult(page)
		}
		files, err := s.robots.ListProjectFiles(input.Root)
		if err != nil {
			return "", err
		}
		return encodeResult(files)
	case "alemonjs_write_project_file":
		var input struct {
			Root    string `json:"root"`
			Path    string `json:"path"`
			Content string `json:"content"`
			Confirm bool   `json:"confirm"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		if !input.Confirm {
			return "", fmt.Errorf("此操作会写入本机项目；请在用户明确确认后传 confirm=true")
		}
		if protectedRuntimeConfig(input.Path) {
			return "", fmt.Errorf("请使用专用运行配置接口")
		}
		snapshotLock.Lock()
		defer snapshotLock.Unlock()
		result, err := s.robots.WriteProjectFile(input.Root, input.Path, input.Content)
		return result.Output, err
	case "alemonjs_package_inventory":
		var input struct {
			Root string `json:"root"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		items, err := s.robots.PackageInventory(input.Root)
		if err != nil {
			return "", err
		}
		return encodeResult(items)
	case "alemonjs_list_local_packages":
		var input struct {
			Root string `json:"root"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		packages, err := s.robots.LocalPackages(input.Root)
		if err != nil {
			return "", err
		}
		return encodeResult(packages)
	case "alemonjs_get_package_runtime_config":
		var input struct {
			Root    string `json:"root"`
			Package string `json:"package"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		return s.readPackageRuntimeConfig(input.Root, input.Package)
	case "alemonjs_save_package_runtime_config":
		var input struct {
			Root    string         `json:"root"`
			Package string         `json:"package"`
			Values  map[string]any `json:"values"`
			Confirm bool           `json:"confirm"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		if !input.Confirm {
			return "", fmt.Errorf("此操作会修改机器人运行配置；请在用户明确确认后传 confirm=true")
		}
		result, err := s.robots.SavePackageConfig(input.Root, input.Package, input.Values)
		return result.Output, err
	case "alemonjs_get_package_manifest":
		var input struct {
			Root string `json:"root"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		manifest, err := s.robots.PackageManifest(input.Root)
		if err != nil {
			return "", err
		}
		return encodeResult(manifest)
	case "alemonjs_save_package_manifest":
		var input struct {
			Root     string                `json:"root"`
			Manifest robot.PackageManifest `json:"manifest"`
			Confirm  bool                  `json:"confirm"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		if !input.Confirm {
			return "", fmt.Errorf("此操作会修改 package.json；请在用户明确确认后传 confirm=true")
		}
		result, err := s.robots.SavePackageManifest(input.Root, input.Manifest)
		return result.Output, err
	case "alemonjs_get_npm_publish_status":
		var input struct {
			Root string `json:"root"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		status, err := s.robots.NPMStatus(input.Root)
		if err != nil {
			return "", err
		}
		return encodeResult(status)
	case "alemonjs_get_npm_pack_preview":
		var input struct {
			Root string `json:"root"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		preview, err := s.robots.NPMPackPreview(input.Root)
		if err != nil {
			return "", err
		}
		return encodeResult(preview)
	case "alemonjs_get_git_release_status":
		var input struct {
			Root string `json:"root"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		status, err := robot.GitReleaseStatus(input.Root)
		if err != nil {
			return "", err
		}
		return encodeResult(status)
	case "alemonjs_initialize_git":
		var input struct {
			Root        string `json:"root"`
			AuthorName  string `json:"authorName"`
			AuthorEmail string `json:"authorEmail"`
			Repository  string `json:"repository"`
			Message     string `json:"message"`
			Confirm     bool   `json:"confirm"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		if !input.Confirm {
			return "", fmt.Errorf("此操作会初始化 Git 仓库；请在用户明确确认后传 confirm=true")
		}
		result, err := robot.InitializeGit(input.Root, robot.GitInitConfig{AuthorName: input.AuthorName, AuthorEmail: input.AuthorEmail, Repository: input.Repository, Message: input.Message})
		return result.Output, err
	case "alemonjs_start_project_action":
		var input struct {
			ProjectAction
			Confirm bool `json:"confirm"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if err := s.authorizeRoot(input.Root); err != nil {
			return "", err
		}
		if !input.Confirm {
			return "", fmt.Errorf("此操作会修改本机项目或执行项目命令；请在用户明确确认后传 confirm=true")
		}
		if !allowedAction(input.Action) {
			return "", fmt.Errorf("MCP 不允许该操作")
		}
		if input.Action == "pm2-status" {
			pm2, err := s.robots.DiagnosticPM2Status(ctx, input.Root)
			if err != nil {
				return "", err
			}
			return encodeResult(pm2.Processes)
		}
		if s.policy.ControlRobot != nil {
			switch input.Action {
			case "dev":
				return s.policy.ControlRobot(input.Root, "development", "start")
			case "pm2":
				return s.policy.ControlRobot(input.Root, "background", "start")
			case "pm2-stop":
				return s.policy.ControlRobot(input.Root, "background", "stop")
			}
		}
		if input.Action == "dev" {
			return encodeResult(s.startDevelopment(input.Root))
		}
		if input.Tag == "" {
			input.Tag = "latest"
		}
		return s.submitProjectAction(input.ProjectAction)
	case "alemonjs_stop_development":
		var input struct {
			TaskID  string `json:"taskId"`
			Confirm bool   `json:"confirm"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if !input.Confirm {
			return "", fmt.Errorf("此操作会停止开发机器人；请在用户明确确认后传 confirm=true")
		}
		if s.policy.WorkbenchTask != nil && s.policy.ControlRobot != nil {
			root, payload, ok := s.policy.WorkbenchTask(ctx, input.TaskID)
			if ok {
				var task struct {
					Mode              string
					ActiveDevelopment bool
				}
				if json.Unmarshal([]byte(payload), &task) != nil || task.Mode != "dev" || !task.ActiveDevelopment {
					return "", fmt.Errorf("请选择当前正在运行的开发任务")
				}
				if err := s.authorizeRoot(root); err != nil {
					return "", err
				}
				return s.policy.ControlRobot(root, "development", "stop")
			}
		}
		result, err := s.stopDevelopment(input.TaskID)
		return result, err
	case "alemonjs_get_project_task":
		var input struct {
			TaskID string `json:"taskId"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		task, ok := s.getTask(input.TaskID)
		if !ok && s.policy.WorkbenchTask != nil {
			root, result, found := s.policy.WorkbenchTask(ctx, input.TaskID)
			if found {
				if err := s.authorizeRoot(root); err != nil {
					return "", err
				}
				return result, nil
			}
		}
		if !ok {
			return "", fmt.Errorf("MCP 操作任务不存在")
		}
		if err := s.authorizeRoot(task.Root); err != nil {
			return "", err
		}
		task.Output = robot.BoundedDiagnosticText(task.Output, runtimeLogLimit)
		task.Error = robot.BoundedDiagnosticText(task.Error, 4096)
		return encodeResult(task)
	case "alemonjs_list_project_tasks":
		var input struct {
			Root string `json:"root"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if input.Root != "" {
			if err := s.authorizeRoot(input.Root); err != nil {
				return "", err
			}
		}
		if s.policy.WorkbenchProjectTasks != nil && s.policy.RobotList != nil {
			if input.Root != "" {
				return encodeResult(s.policy.WorkbenchProjectTasks(ctx, []string{input.Root}))
			}
			list, err := s.policy.RobotList()
			if err != nil {
				return "", err
			}
			roots := make([]string, 0, len(list.Projects))
			for _, entry := range list.Projects {
				if s.authorizePath(entry.Path) == nil {
					roots = append(roots, entry.Path)
				}
			}
			return encodeResult(s.policy.WorkbenchProjectTasks(ctx, roots))
		}
		return encodeResult(s.listTasks(input.Root))
	case "alemonjs_list_setup_plugins":
		plugins := setupplugin.NewWorkspaceRegistry(s.workspaceRoot).List()
		type setupPluginSummary struct {
			ID       string `json:"id"`
			Name     string `json:"name"`
			Version  string `json:"version"`
			Enabled  bool   `json:"enabled"`
			Runnable bool   `json:"runnable"`
			Web      bool   `json:"web"`
		}
		summary := make([]setupPluginSummary, 0, len(plugins))
		for _, plugin := range plugins {
			summary = append(summary, setupPluginSummary{
				ID:       plugin.ID,
				Name:     plugin.Name,
				Version:  plugin.Version,
				Enabled:  plugin.Enabled,
				Runnable: plugin.Runnable,
				Web:      plugin.Web != nil,
			})
		}
		return encodeResult(summary)
	case "alemonjs_create_project":
		var input struct {
			Config  project.Config `json:"config"`
			Confirm bool           `json:"confirm"`
		}
		if err := decodeArguments(arguments, &input); err != nil {
			return "", err
		}
		if !input.Confirm {
			return "", fmt.Errorf("创建项目会写入磁盘并安装依赖；请在用户明确确认后传 confirm=true")
		}
		if s.templates == nil {
			return "", fmt.Errorf("当前运行包未包含项目模板")
		}
		botsDir, err := s.botsDir()
		if err != nil {
			return "", err
		}
		destination := input.Config.Destination
		if input.Config.DestinationMode != "custom" {
			destination = filepath.Join(botsDir, input.Config.Name)
		}
		if err := s.authorizeDestination(destination); err != nil {
			return "", err
		}
		result, err := project.NewCreatorForWorkspace(s.templates, botsDir).Create(input.Config)
		if err == nil && s.policy.RegisterRobot != nil {
			err = s.policy.RegisterRobot(result.Path)
		}
		text, marshalErr := encodeResult(result)
		if marshalErr != nil {
			return "", marshalErr
		}
		return text, err
	default:
		return "", fmt.Errorf("未知 MCP 工具")
	}
}

func (s *Server) authorizeRoot(root string) error {
	if s.policy.RobotList != nil {
		if filepath.Clean(root) != root {
			return fmt.Errorf("请使用机器人列表返回的目录")
		}
		_, err := s.registeredRobot(root)
		return err
	}
	return s.authorizePath(root)
}

func (s *Server) authorizePath(root string) error {
	if len(s.policy.AllowedRoots) == 0 {
		return nil
	}
	if root == "." {
		current, err := os.Getwd()
		if err != nil {
			return fmt.Errorf("无法读取当前工作目录：%w", err)
		}
		root = current
	}
	candidate, err := canonicalPath(root)
	if err != nil {
		return fmt.Errorf("无法解析项目目录：%w", err)
	}
	for _, allowed := range s.policy.AllowedRoots {
		allowedPath, err := canonicalPath(allowed)
		if err != nil {
			return fmt.Errorf("MCP_ALLOWED_ROOTS 包含无法访问的目录：%w", err)
		}
		relative, err := filepath.Rel(allowedPath, candidate)
		if err == nil && relative != ".." && !strings.HasPrefix(relative, ".."+string(filepath.Separator)) {
			return nil
		}
	}
	return fmt.Errorf("项目目录不在 MCP_ALLOWED_ROOTS 允许范围内")
}

func canonicalPath(path string) (string, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", err
	}
	resolved, err := filepath.EvalSymlinks(abs)
	if err == nil {
		return resolved, nil
	}
	// EvalSymlinks fails when the leaf does not exist yet, such as a brand-new
	// project directory being created. Resolve the deepest existing ancestor
	// and re-attach the trailing component so authorization still works.
	if os.IsNotExist(err) {
		parent := filepath.Dir(abs)
		if parent == abs {
			return "", err
		}
		parentResolved, parentErr := canonicalPath(parent)
		if parentErr != nil {
			return "", err
		}
		return filepath.Join(parentResolved, filepath.Base(abs)), nil
	}
	return "", err
}

func (s *Server) authorizeDestination(destination string) error {
	if len(s.policy.AllowedRoots) == 0 {
		return nil
	}
	return s.authorizePath(destination)
}

func decodeArguments(data json.RawMessage, target any) error {
	if len(data) == 0 || string(data) == "null" {
		return fmt.Errorf("缺少工具参数")
	}
	if err := json.Unmarshal(data, target); err != nil {
		return fmt.Errorf("工具参数无效：%w", err)
	}
	return nil
}

func allowedAction(action string) bool {
	return slices.Contains([]string{"install", "build", "dev", "pm2", "pm2-stop", "pm2-status", "install-package", "uninstall-package", "commit", "npm-version", "git-release", "npm-publish"}, action)
}

func validEnvironmentCheck(goalID, variant string) bool {
	switch goalID {
	case "install", "develop":
		return variant == "" || variant == "bun"
	case "mobile":
		return variant == ""
	case "web":
		return variant == "clean" || variant == "docker"
	case "build":
		return variant == "npm" || variant == "git"
	default:
		return false
	}
}

func encodeResult(value any) (string, error) {
	encoded, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	return string(encoded), nil
}

func (s *Server) submitProjectAction(input ProjectAction) (string, error) {
	if s.policy.SubmitProjectAction != nil {
		return s.policy.SubmitProjectAction(input)
	}
	release, err := robot.BeginOperation(context.Background(), input.Root)
	if err != nil {
		return "", err
	}
	return encodeResult(s.startTask(input.Root, input.Action, func() (string, error) {
		defer release()
		if input.Action == "pm2-process-restart" && input.ExpectedPID > 0 {
			id, err := strconv.Atoi(input.Message)
			if err != nil {
				return "", err
			}
			result, err := s.robots.RestartPM2Process(context.Background(), input.Root, id, input.ExpectedPID)
			return result.Output, err
		}
		result, err := s.robots.Run(input.Root, input.Action, input.Message, input.Package, input.Version, input.Tag, "", true)
		return result.Output, err
	}))
}

func (s *Server) startTask(root, action string, run func() (string, error)) operationTask {
	id := fmt.Sprintf("mcp-%d", s.taskID.Add(1))
	task := operationTask{ID: id, Root: root, Action: action, Status: "running", CreatedAt: time.Now().UTC()}
	s.mu.Lock()
	s.tasks[id] = task
	s.mu.Unlock()
	go func() {
		output, err := run()
		finished := time.Now().UTC()
		s.mu.Lock()
		current := s.tasks[id]
		current.FinishedAt = &finished
		current.Output = output
		if s.stopping[id] {
			current.Status = "stopped"
			delete(s.stopping, id)
		} else if err != nil {
			current.Status, current.Error = "failed", err.Error()
		} else {
			current.Status = "completed"
		}
		s.tasks[id] = current
		s.pruneFinishedTasksLocked(time.Now())
		s.mu.Unlock()
	}()
	return task
}

func (s *Server) startDevelopment(root string) operationTask {
	id := fmt.Sprintf("mcp-%d", s.taskID.Add(1))
	task := operationTask{ID: id, Root: root, Action: "dev", Status: "running", CreatedAt: time.Now().UTC()}
	if _, err := s.robots.Run(root, "dependency-status", "", "", "", "", "", false); err != nil {
		task.Status, task.Error = "failed", err.Error()
		finished := time.Now().UTC()
		task.FinishedAt = &finished
		s.mu.Lock()
		s.tasks[id] = task
		s.mu.Unlock()
		return task
	}
	command, err := s.robots.DevelopmentCommand(root)
	if err != nil {
		task.Status, task.Error = "failed", err.Error()
		finished := time.Now().UTC()
		task.FinishedAt = &finished
		s.mu.Lock()
		s.tasks[id] = task
		s.mu.Unlock()
		return task
	}
	var output runtimeLogBuffer
	command.Stdout, command.Stderr = &output, &output
	if err := command.Start(); err != nil {
		task.Status, task.Error = "failed", err.Error()
		finished := time.Now().UTC()
		task.FinishedAt = &finished
		s.mu.Lock()
		s.tasks[id] = task
		s.mu.Unlock()
		return task
	}
	s.mu.Lock()
	s.tasks[id], s.processes[id], s.liveOutput[id] = task, command, &output
	s.mu.Unlock()
	go func() {
		err := command.Wait()
		finished := time.Now().UTC()
		s.mu.Lock()
		current := s.tasks[id]
		current.FinishedAt, current.Output = &finished, robot.RedactRuntimeLog(output.String())
		if s.stopping[id] {
			current.Status = "stopped"
			delete(s.stopping, id)
		} else if err != nil {
			current.Status, current.Error = "failed", err.Error()
		} else {
			current.Status = "completed"
		}
		s.tasks[id] = current
		delete(s.processes, id)
		delete(s.liveOutput, id)
		s.pruneFinishedTasksLocked(time.Now())
		s.mu.Unlock()
	}()
	return task
}

func (s *Server) stopDevelopment(id string) (string, error) {
	s.mu.RLock()
	task, taskOK := s.tasks[id]
	command, processOK := s.processes[id]
	s.mu.RUnlock()
	if !taskOK || task.Action != "dev" {
		return "", fmt.Errorf("开发任务不存在")
	}
	if err := s.authorizeRoot(task.Root); err != nil {
		return "", err
	}
	if !processOK || command.Process == nil {
		return "", fmt.Errorf("开发任务未在运行")
	}
	s.mu.Lock()
	s.stopping[id] = true
	s.mu.Unlock()
	if err := command.Process.Kill(); err != nil {
		s.mu.Lock()
		delete(s.stopping, id)
		s.mu.Unlock()
		return "", fmt.Errorf("停止开发机器人失败：%w", err)
	}
	return "已请求停止开发机器人。请继续查询任务状态确认进程已退出。", nil
}

func (s *Server) getTask(id string) (operationTask, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	task, ok := s.tasks[id]
	if buffer := s.liveOutput[id]; buffer != nil {
		task.Output = robot.RedactRuntimeLog(buffer.String())
	}
	return task, ok
}

// finishedTaskRetention bounds the in-memory task map on a long-running server.
// Running development tasks are always retained; finished entries older than
// this window are dropped after a task completes.
const finishedTaskRetention = time.Hour

func (s *Server) pruneFinishedTasksLocked(now time.Time) {
	for id, task := range s.tasks {
		if task.FinishedAt != nil && now.Sub(*task.FinishedAt) > finishedTaskRetention {
			delete(s.tasks, id)
			delete(s.processes, id)
		}
	}
}

func (s *Server) listTasks(root string) []operationTask {
	s.mu.RLock()
	defer s.mu.RUnlock()
	tasks := make([]operationTask, 0, len(s.tasks))
	for _, task := range s.tasks {
		if root == "" || task.Root == root {
			tasks = append(tasks, task)
		}
	}
	return tasks
}

func (s *Server) readResource(id json.RawMessage, params json.RawMessage) rpcResponse {
	if s.policy.CheckAccount != nil {
		if err := s.policy.CheckAccount(); err != nil {
			return errorResponse(id, -32001, err.Error())
		}
	}
	var input struct {
		URI string `json:"uri"`
	}
	if err := json.Unmarshal(params, &input); err != nil || input.URI != "alemonjs://mcp/capabilities" {
		return errorResponse(id, -32602, "资源不存在")
	}
	workspaceInfo := map[string]any{}
	if root, resolveErr := workspace.ResolveRoot(s.workspaceRoot); resolveErr == nil {
		layout := workspace.Layout{Root: root}
		workspaceInfo = map[string]any{"root": layout.Root, "templates": layout.Templates(), "bots": layout.Bots()}
	}
	names := []string{}
	for _, tool := range s.availableTools() {
		names = append(names, tool["name"].(string))
	}
	text, err := encodeResult(map[string]any{"version": s.version, "tools": names, "profile": s.policy.Profile, "transport": "stdio or protected local Streamable HTTP", "workspace": workspaceInfo, "scopes": []string{"account-robots", "robot-backpack", "robot-runtime", "robot-logs", "robot-diagnostics", "robot-operations", "project-status", "project-files", "local-packages", "confirmed-project-actions"}, "allowedRoots": s.policy.AllowedRoots, "blocked": []string{"arbitrary shell", "secret files", "git metadata", "dependency directories", "symbolic links"}, "confirmation": "任何写入、项目命令或对外发布都需要 confirm=true；NPM 发布和 GIT 发布还应先执行预检。"})
	if err != nil {
		return errorResponse(id, -32603, "资源编码失败")
	}
	return resultResponse(id, map[string]any{"contents": []map[string]string{{"uri": input.URI, "mimeType": "application/json", "text": text}}})
}

func toolResult(text string, err error) map[string]any {
	if err != nil {
		return map[string]any{"content": []map[string]string{{"type": "text", "text": err.Error()}}, "isError": true}
	}
	result := map[string]any{"content": []map[string]string{{"type": "text", "text": text}}}
	var structured any
	if json.Unmarshal([]byte(text), &structured) == nil {
		if object, ok := structured.(map[string]any); ok {
			result["structuredContent"] = object
		} else {
			result["structuredContent"] = map[string]any{"data": structured}
		}
	} else {
		result["structuredContent"] = map[string]any{"output": text}
	}
	return result
}

func resultResponse(id json.RawMessage, result any) rpcResponse {
	return rpcResponse{JSONRPC: "2.0", ID: id, Result: result}
}
func errorResponse(id json.RawMessage, code int, message string) rpcResponse {
	return rpcResponse{JSONRPC: "2.0", ID: id, Error: &rpcError{Code: code, Message: message}}
}
