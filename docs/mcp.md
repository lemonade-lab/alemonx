# ALemonX MCP 控制面

> 本页还有 [English version](en/mcp.md)。

ALemonX 同时支持 MCP 的两种标准传输：**stdio** 和 **Streamable HTTP**。两者均使用 JSON-RPC 2.0，向 Codex、豆包等本机 AI 客户端开放同一组受限的 Setup 控制工具。

## 客户端兼容性与验证范围

| 客户端类别 | 推荐方式 | 本项目的保证 | 客户端侧仍需完成 |
| --- | --- | --- | --- |
| Codex 桌面端 | STDIO；也可用流式 HTTP 表单 | 覆盖 `initialize`、`notifications/initialized`、工具发现、调用、资源发现/读取及两种传输 | 确保 `alx` 在 Codex 可启动的 PATH；HTTP 时填写 Token。 |
| 豆包等桌面 Agent | 该产品提供的标准 MCP 命令或 HTTP 表单 | 与 Codex 使用相同 JSON-RPC、工具和权限边界 | 在各自的 MCP 设置中选择 STDIO 或流式 HTTP；产品的授权 UI 由客户端负责。 |
| 其它 MCP 客户端 | STDIO 或 Streamable HTTP | 不依赖厂商私有 API；工具 schema、annotations、文本结果与 structuredContent 均为标准 MCP 数据 | 客户端必须支持 MCP 2025-06-18 或兼容版本，并展示真实的用户确认。 |

“支持”指协议互操作，不表示任一第三方客户端会绕过自身的账号、管理员策略、网络策略或人工确认机制。启动前可用 `command -v alx` 确认 STDIO 客户端能够找到二进制文件。

## 连接方式

### STDIO（推荐）

`alx mcp` 由 AI 客户端作为本机子进程启动，不复用浏览器会话，也不监听网络端口。在 Codex 的“连接至自定义 MCP”表单中填写：

| 字段 | 值 |
| --- | --- |
| 名称 | `alemonx` |
| 类型 | `STDIO` |
| 启动命令 | `alx` |
| 参数 | `mcp` |
| 环境变量（可选） | `MCP_ALLOWED_ROOTS=/你的/机器人目录` |

### 流式 HTTP

在 ALemonX 工作台打开「设置 → MCP」，每个已登录账户可以创建、撤销或重新生成自己的连接密钥。启用账户认证后，由超级管理员启动和停止 HTTP 服务。工作台会记住上次的启停选择。启动后，重启工作台会自动恢复服务。手动停止后，重启仍保持停止。服务运行时，在 MCP 客户端填入连接地址和自己的 Bearer 密钥。

密钥绑定签发账户及其机器人列表。退出工作台或重启服务后，客户端仍可使用同一把密钥。撤销或重新生成后，旧密钥立即失效。工作台只持久保存密钥摘要，明文在创建或重新生成时展示。升级前签发的临时密钥需要重新创建。工作台服务日志中的 `mcp.tool.called` 记录账户、工具和调用结果。

每个账户有一把工作台 HTTP 密钥。界面新建密钥默认只读诊断，已有完整权限密钥继续有效。创建或轮换时可选只读诊断、运行管理、插件管理、项目开发、运行配置、快照恢复或完整权限。前六类均含诊断，可勾选指定机器人，未勾选表示包含该账户以后添加的机器人。完整权限覆盖整个账户。修改后需重新生成并更新客户端。STDIO 仍使用本机账户策略。

| 字段 | 值 |
| --- | --- |
| 名称 | `alemonx` |
| 类型 | `流式 HTTP` |
| 地址 | 远程使用工作台 HTTPS 地址加 `/mcp`，本机可用 `http://127.0.0.1:17391/mcp` |
| 认证 | `Bearer <连接令牌>` |

工作台同域入口需要启用账户认证和 MCP，并由 HTTPS 反向代理保留 `/mcp` 路径及 `Authorization` 请求头。独立 MCP 监听仍绑定回环地址。客户端使用 `POST /mcp` 完成初始化和工具调用，有效密钥发起的独立 SSE 请求返回 `405`。

可选地用 `MCP_ALLOWED_ROOTS` 限制 Agent 只能管理特定工作区；多个路径以操作系统的路径分隔符连接（macOS/Linux 使用 `:`，Windows 使用 `;`）：

```bash
MCP_ALLOWED_ROOTS='/Users/me/robots:/Users/me/workspaces' alx mcp
```

一旦配置，项目读写、任务操作与新项目创建都会在服务端验证目录是否位于这些根路径内。

## 从机器人列表开始

工作台在服务端按账户保存机器人目录、置顶顺序和当前选择。重新登录或换浏览器时会读取该账户的列表。旧版本仅保存在浏览器里的列表可在工作台空白页导入一次。未启用账户认证时，使用当前工作区的本机列表。

MCP 连接使用同一份列表。启用账户认证后，CLI 启动的 STDIO 或 HTTP 服务需通过环境变量 `ALX_AUTH_TOKEN` 提供超级管理员会话。项目工具使用列表中的机器人路径，配置了 `MCP_ALLOWED_ROOTS` 时还会验证目录范围。

| 要做的事 | 工具 |
| --- | --- |
| 找到我的机器人和当前选择 | `alemonjs_list_robots` |
| 查看某个机器人的背包版本和启用状态 | `alemonjs_list_robot_backpack` |
| 安装官方 Git 插件或卸载背包插件 | `alemonjs_manage_robot_plugin` |
| 启用或停用背包插件 | `alemonjs_set_robot_plugin_enabled` |
| 查看可用启动模式、启用插件和后台状态 | `alemonjs_get_robot_run_options` |
| 启动或停止机器人 | `alemonjs_control_robot_runtime` |
| 查看本机运行日志、后台日志和诊断 | `alemonjs_get_robot_logs` |

工作台 HTTP 连接的运行操作与界面共用启动检查和任务记录，支持开发、前台和 PM2 后台模式。CLI 连接支持开发与 PM2，开发日志来自该 MCP 进程启动的开发任务。后台日志支持关键词和分页。启用或停用插件会修改加载配置，在下一次启动时生效。

### 背包维护

| 操作 | MCP 工具 |
| --- | --- |
| 查看状态、README、改动、差异和 stash | `alemonjs_get_backpack_plugin_details` |
| 查看当前版本、候选版本、领先提交和工作区改动 | `alemonjs_list_backpack_plugin_versions` |
| 安全更新一个或多个插件 | `alemonjs_update_backpack_plugins` |
| 刷新版本或完整历史、配置 Git、切换版本、保存改动后切换、恢复或删除 stash | `alemonjs_manage_backpack_plugin_version` |
| 将本地文件夹或 ZIP/TGZ/TAR.GZ 导入背包 | `alemonjs_import_backpack_plugin` |
| 按仓库、分支、目录名、镜像和深度克隆插件 | `alemonjs_clone_backpack_plugin` |
| 批量启停，查看和调整加载顺序 | `alemonjs_set_backpack_plugins_enabled`、`alemonjs_get_backpack_plugin_order`、`alemonjs_move_backpack_plugin` |
| 查看和设置 `packages/*` 工作区开关 | `alemonjs_get_backpack_workspace`、`alemonjs_set_backpack_workspace` |

Git 版本查询读取已拉取的远程引用。需要最新引用时，在确认后使用 `refresh-versions`。需要完整浅克隆历史时使用 `refresh-history`。安全更新跳过有本地改动或领先提交的插件，也跳过无法验证本地改动的非 Git 插件。后者可以在确认后通过 `switch` 指定 npm 版本。Git 的 `force-switch` 会丢弃本地修改或领先提交，`stash-switch` 会先保存修改并为领先提交创建备份分支。

导入路径以服务器上机器人目录为基准，例如 `imports/my-plugin.zip`。客户端也可通过 `archiveBase64` 直接传入不超过 700 KiB 的压缩包。同名插件不会被覆盖。所有写入操作需要 `confirm: true`。版本维护、安全更新、导入、克隆和工作区修改返回任务 ID，可用 `alemonjs_get_project_task` 查询。保存插件配置时按字段声明提交原生 JSON 值，包括布尔值、数字、数组和对象。

## 能力模型

| 层级 | MCP 能力 | 用途 |
| --- | --- | --- |
| 上下文 | `resources/list`、`resources/read` | 获取 `alemonjs://mcp/capabilities`，先了解可用范围与边界。 |
| 系统检查 | 环境、更新、版本与官方生态目录 | 让 Agent 在创建、安装或发布前取得当前事实。 |
| 只读 | 项目状态、文件列表、读取源码、本地包列表 | 让 Agent 先检查，再决定是否需要修改。 |
| 修改 | 写入项目文件、创建项目 | 每次调用都必须带 `confirm: true`。 |
| 异步操作 | 启动项目操作、查询任务、列出任务 | 安装、构建、Git 操作不会阻塞 MCP 连接。 |

所有工具同时提供文本结果和 `structuredContent`，因此客户端既可向模型展示结果，也可稳定读取字段。

`alemonjs://mcp/capabilities` 资源会返回工作区路径（`workspace.root`、`workspace.templates`、`workspace.bots`）。`alemonjs_create_project` 未指定自定义保存位置时，新项目默认创建在 `<workspace>/bots/<项目名>`。

## 与 Setup 机器人管理的对应关系

| Setup 能力 | MCP 工具 |
| --- | --- |
| 依赖检查、安装、构建 | `alemonjs_project_status`、`alemonjs_start_project_action`（`install`、`build`） |
| 开发与后台机器人生命周期 | `alemonjs_start_project_action`（`dev`、`pm2`、`pm2-status`、`pm2-stop`）及 `alemonjs_stop_development` |
| 运行配置 | `alemonjs_get_package_runtime_config`、`alemonjs_save_package_runtime_config` |
| 本地包与安装包 | `alemonjs_list_local_packages`、`alemonjs_start_project_action`（`install-package`、`uninstall-package`） |
| 包发布信息 | `alemonjs_get_package_manifest`、`alemonjs_save_package_manifest` |
| NPM 打包与发布 | `alemonjs_get_npm_publish_status`、`alemonjs_get_npm_pack_preview`、`alemonjs_start_project_action`（`npm-version`、`npm-publish`） |
| Git 初始化与打包 | `alemonjs_initialize_git`、`alemonjs_get_git_release_status`、`alemonjs_start_project_action`（`commit`、`git-release`） |
| Setup 系统扩展 | `alemonjs_list_setup_plugins`（列出插件及其 Web 入口，不执行插件代码） |
| Setup 系统检查 | `alemonjs_check_environment`、`alemonjs_check_setup_update`、`alemonjs_list_releases`、`alemonjs_list_catalog` |

`npm-publish` 与 `git-release` 会产生外部副作用，必须在发布前检查之后得到用户本次明确确认；MCP 不读取或传递 npm token。

## 官方资源查询

资源目录来自 `https://open.alemonjs.com/api/v2`，不会回退读取 GitHub 市场清单。

- `alemonjs_resource_taxonomy`：不传 `type` 返回类型，传入父类型返回子类型。
- `alemonjs_search_resources`：支持 `type`、`subtype`、`q`、`page`、`pageSize`；默认每页 20，最大 100。
- `alemonjs_get_resource`：按 `id` 读取安装信息与 Markdown 正文。
- `alemonjs_package_inventory`：传入项目 `root`，读取依赖与背包的声明、实际安装、可加载和启用状态。

先按包名（npm）或仓库（Git）匹配本地状态，再使用 `installMode` 选择安装操作。资源名称不等于登录标识；登录入口和配置字段来自本地已安装包声明。创建项目可传 `resourceIDs`，服务端会重新核对资源类型与安装目标。

## 生产排障

工作台「运行 → 生产诊断」和 MCP 共用同一套诊断逻辑。工具只在当前账户登记的机器人范围内读取。

1. 用 `alemonjs_get_robot_diagnostics` 查看采集时间、项目版本、依赖或登录配置缺项、本机受管运行记录、PM2 进程和已配置端口的回环 TCP 连通性。PM2 报告会区分守护进程离线、项目未登记、已登记和无法读取。工作台优先探测已观测到的实际端口（包括 autoPort），同时报告配置端口。TCP 可达性、监听归属和应用 HTTP 就绪分别报告。仅核实到本项目的监听进程后才访问本地应用入口，并记录 HTTP 状态。平台连接没有会话证据时返回 `unknown`，独立于这些信号。
2. 用 `alemonjs_list_robot_operations` 按 `status: "failed"` 查近期失败，按 `taskId` 调用 `alemonjs_get_project_task` 查看时间、步骤和脱敏输出。工作台 HTTP 合并实时任务、持久化任务和仍在保留期内的事件日志，每个机器人最多列出近期 40 条。事件日志的保留期最长为 7 天，并受存储上限限制。CLI 连接可查看本 MCP 进程的任务。
3. 用 `alemonjs_get_robot_logs` 的 `background` 模式默认读取 stdout 和 stderr，可用 `since`、`until`、`query` 和 `page` 缩小范围。AlemonJS 默认把 `logger.error` 的控制台输出写到 stdout。仅需查看某个通道时可指定 `source: "out"` 或 `source: "err"`，响应中的 `sourceFilter` 显示实际使用的来源筛选。时间范围采用带时区的 RFC3339。带时间戳的行会返回 `timestamp`。PM2 诊断只连接已有守护进程。后台日志从可信的进程登记或保存的进程列表定位，包含可归属的默认命名 `pm2-logrotate` 归档及系统 `logrotate` 的编号归档（普通或 gzip）。`readScope` 返回实际读取的当前文件数、归档数和限制，以及所选通道读取到的行数和时间跨度。每次最多 16 个文件，每个文件最多读取 4 MiB 和 20,000 行。普通文件从尾部读取，gzip 归档从开头限量解压。`undatedExcluded` 表示因日期或时间范围筛选而排除的匹配行数。`truncated` 为真表示部分文件或内容未读入。

诊断的 `runtimeBindings` 提供登录标识、QQ 应用 ID、后端来源地址及渠道模式，方便重启前核对目标。工作台观测到本次 PM2 启动后的平台就绪事件时，`platformConnection` 返回 `ready_observed` 和事件时间。

要重启单个后台进程，从诊断选择 `online` 进程，并将它的 `id` 和 `pid` 分别作为 `processId` 和 `expectedPid` 传给 `alemonjs_restart_robot_process`，附上项目 `root` 和 `confirm: true`。保存返回的任务 ID，待任务完成后重新读取诊断，核对新 PID、端口和应用状态。MCP 在重启前查询当前 PM2 登记，目标 PID 变化时拒绝执行。

`alemonjs_get_package_runtime_config` 和 `alemonjs_get_catalog_package_config` 用 `configured` 表示字段是否已有值。凭据值不会通过这些接口返回，MCP 也拒绝直接读取 `alemon.config.yaml`。

## 推荐的 Agent 工作流

1. 读取 `alemonjs://mcp/capabilities`。
2. 用 `alemonjs_project_status`、`alemonjs_list_project_files` 了解目标项目。
   大项目可传 `limit` 启用分页（每页最多 200 个文件），并用上次返回的 `nextCursor` 继续。可传 `directory` 限定项目内的子目录。
3. 读取必要的源码文件，提出修改和影响说明。
4. 得到用户确认后，以 `confirm: true` 写入文件或调用 `alemonjs_start_project_action`。
5. 保存提交结果中的任务 ID，用 `alemonjs_get_project_task` 查看执行结果。

工作台 HTTP MCP 发起的异步操作会先持久化任务并记录 `mcp.task.accepted`，执行结束后记录 `mcp.task.result`。重启后可按 ID 查询发起账户、目标机器人、提交时间和最终状态；任务记录独立于事件日志的保留期。重启前未记录结果的任务标为 `interrupted`，执行结果未知，工作台不会自动重跑。

## 权限边界

项目根目录必须包含 `package.json`。MCP 允许管理项目源码与普通配置，但永久拒绝：

- 任意宿主机 Shell 命令；
- `.env`、`.npmrc`、私钥/证书文件；
- `.git`、`node_modules`、符号链接；
- 超过 1 MiB 的文件读取或写入。

开发模式、NPM 发布、GIT 发布和 Setup 插件操作均经过显式工具与 `confirm: true` 控制；其中 NPM 发布和 GIT 发布还应在对应的预检工具通过后再执行。确认字段由 MCP 客户端发出，因此客户端必须提供真实的用户确认界面，不能将它视为独立的授权系统。

这些约束位于 Go 服务层，而不是依赖客户端提示。设置 `MCP_ALLOWED_ROOTS` 时，服务端会先解析真实路径再比较边界，避免符号链接绕过。未来如需接入远程 MCP，应将 HTTP adapter 放在带 OAuth、项目范围策略、审计日志和速率限制的网关之后；不能直接把当前本机控制器暴露到公网。

协议实现遵循 [MCP 2025-06-18 工具规范](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)：声明工具能力、工具元数据和结构化结果，并保持用户对修改性操作的确认权。

## 常驻监控与历史兼容

监控按项目启用，工作台服务运行期间可持续采集 PM2 异常。本地 Agent 离线时仍可记录。已有启用状态和历史数据保留。关闭监控不会删除历史。配置 `ALX_OPS_WEBHOOK_URL` 后可启用外部投递，可选 `ALX_OPS_WEBHOOK_SECRET`。启用前请确认通知目标和发送范围。

工作台 HTTP 连接的 `tools/list` 会按密钥过滤。以下工具都需要当前账户登记的 `root`。有写入的操作还需要用户确认和 `confirm: true`。

| 工具 | 用法 |
| --- | --- |
| `alemonjs_get_robot_diagnostics` | 增加 monitoring 字段，返回近期五条异常及采集、通知状态 |
| `alemonjs_get_robot_monitoring` / `alemonjs_set_robot_monitoring` | 查询或用 enabled 切换本项目监控 |
| `alemonjs_list_robot_incidents` / `alemonjs_get_robot_incident` | 按最近时间查询，limit 默认 10、最多 40。用 incidentId 获取脱敏堆栈 |
| `alemonjs_list_robot_alerts` | 查询近期告警和处理状态 |
| `alemonjs_ack_robot_alert` / `alemonjs_silence_robot_alert` | 用 alertId 确认或静默，minutes 为 1 至 1440。静默不取消已入队通知 |

旧自动维护接口返回 410。保留 `/api/v1/ops/events` 和 `/api/v1/ops/metrics/prometheus`。工作台账户可用 `GET /api/v1/robot/diagnostics?view=monitor-archive&root=...` 只读查询项目历史待办和关联维护摘要。旧策略不再触发模型、修复、审批或回滚。

## 验证和快照

STDIO 和工作台 HTTP 在具备相应权限时均可使用下列工具。常驻监控工具仅由工作台 HTTP 提供。

1. 调用 `alemonjs_create_project_snapshot`，传入 root、paths 和 confirm。可指定 1 至 20 个已存在的普通文本文件，每个最多 1 MiB。沿用文件访问限制。快照包含源码，保存在工作区的 `mcp-snapshots`，请按源码保护。
2. 修改后用 `alemonjs_verify_robot_runtime` 对比两次进程、端口和平台观测。seconds 为 1 至 30，默认 5。PM2 在线进程稳定不能证明平台登录成功，两次采样也不能证明期间始终在线。
3. 用 `alemonjs_list_project_snapshots` 查询最近 40 个快照。向 `alemonjs_restore_project_snapshot` 传入 root 和 snapshotId 预览，核对 changes 后传回 preview 和 confirm。版本变化会拒绝恢复。执行前保存恢复点，逐文件检查并写入，中途失败可能部分恢复，请按返回的快照 ID 核查。不会创建或删除项目文件，也不会重启进程。
