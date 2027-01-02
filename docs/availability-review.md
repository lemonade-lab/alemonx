# ALemonX 可用性复查与库选型


> 修复状态：下文保留故障基线。文末的租约复现已适配带租约回执接口，使用历史测试脚本时要匹配当时版本。当前版本的持续回归以四个包中的 availability_regression_test.go 为准。
>
> `go test -race -count=3 ./internal/agent ./internal/web ./internal/dsh ./internal/httpcache -run '^TestAvailability'`

**第一批建议先解决文件回滚、事件日志恢复、慢窗口断流和告警回执。** 这些故障涉及用户文件、持久进度和任务终态。已有并发队列能限制执行数，替换 FIFO 无法解决上述问题。

审查基线为当前工作树，HEAD 为 c8a2e50，包含本地未提交改动。Go 主模块声明 1.23.0，本机实测 Go 1.25.6、darwin/arm64。扫描 internal 下 24 个包目录，按功能抽查桌面、前端及后端关键路径。此次范围是可用性、数据一致性和故障恢复。外观、文案、设计令牌、图标和纯视觉交互不在本轮结论范围。未对每个 API、真实账号、Windows 设备或所有外部服务做端到端实测。

## 修复与验证记录

本轮覆盖下文的七项已复现故障。历史结果保留作对照。

| 位置 | 已落地的处理 | 验收 |
|---|---|---|
| 快照与文件操作 | 记录预期删除、内容哈希与原状态。普通回滚先整批检查冲突，再按文件原子替换。重复恢复跳过已还原项。手动回滚先取得项目写锁。 | 外部删除、同名重建、整批冲突、重复恢复、回滚状态校验 |
| 事件文件 | 逐行检查，损坏尾部先另存同步再截断，完整无换行记录补换行，中段损坏返回错误。按 ID 和稀疏偏移续读。 | 冷重启后原始残片逐字节保留，合法记录与下一条可读，带缺号的游标正确 |
| SSE 和桌面接管 | 慢订阅移除时终止通道，逐次写入设置期限，按提交顺序发布，客户端按游标去重、抖动重连并在过期时刷新 | 单订阅溢出、重放、游标边界、下表的实际窗口验证 |
| 告警 | 使用租约随机标识和条件更新，过期回执明确失败。文件仓通过 gofrs/flock 协调，SQLite 在事务内领取并校验受影响行数。重复入队保留已有状态，多接收端按成功进度补发。 | 新租约后旧成功、旧失败、确认后迟到结果、两实例抢占、两个本地 Webhook 部分失败重试 |
| 子进程 | 用 x/sync/semaphore 串行化写入，context.AfterFunc 管理超时传输，先移出运行时主锁再写。取消排队请求不会中断正在写入的请求。 | 阻塞写、等待取消、pending 清理、真实内置 SDK 初始化与迁移 |
| HTTP 大小与状态 | 读取上限加 1 字节识别超限。永久错误清退旧响应，仅在临时故障时允许短期历史回退。 | 8 MiB + 1、401、403、404、410、429、502、超过历史回退时间 |

**并发约束。** 新租约阻止旧执行者覆盖成功状态。外部接收端已处理请求、进程在记录成功前崩溃时，仍可能重新发送。Webhook 提供稳定的 Idempotency-Key，接收端需要支持该键才能去掉这段时间内的重复。回滚通过整批冲突预检和逐文件原子替换提供可重试恢复，多个文件的替换仍有先后顺序。

### 故障和竞态

- 6 个复现函数包含 7 个问题，修复前失败，修复后每个复测 3 轮均通过。告警测试现在保留两次领取的租约，分别验证相同 ID 的迟到成功与失败回执。另将 12 个持续回归用例用竞态检测跑了 3 轮。
- 主模块根包、internal 全部包、desktop 模块均运行 Go 竞态检测。内置 SDK 的首次解压在竞态检测下会耗尽初始化的 20 秒期限，已将安装准备单独校验，再按原 20 秒限制检查 SDK 初始化 RPC。冷安装时间单独计入测试总耗时。
- 前端生产构建、类型检查、改动文件 ESLint、19 个单元测试及相关 Go 包的 go vet 通过。原有共享 Go 缓存中两个历史依赖缺少图片、图表和采样文件，使用本地模块归档在独立目录重新展开，go mod verify 通过，复跑四个相关包的专项竞态检测通过。

### 原生多窗口高频测试

临时 Go 测试服务绑定本机回环，使用实际任务列表、任务详情、事件处理器及独立 SQLite。临时驱动生成安装日志，任务负载独立于真实账号和项目目录。Swift 使用四个 Cocoa 窗口分别加载 WKWebView。主窗口通过测试入口挂载项目实际工作台事件 Hook，另外三个窗口加载生产任务页。事件通过 Go SSE 和页面 BroadcastChannel 传递，没有拦截或伪造列表、详情及事件响应。压力脚本点击窗口中的真实任务按钮，以 aria-current 生效作为切换完成点。帧间隔来自 requestAnimationFrame。没有测试完整打包安装流程。

| 场景 | 服务端处理 6000 次输出 | 全部任务窗口切换次数 | 最慢切换 | 任务窗口最大帧间隔 |
|---|---:|---:|---:|---:|
| 40 条任务，主动断开一次 | 5.88 秒 | 78 | 30 ms | 31 ms |
| 40 条任务，两次放慢 SSE 写入触发溢出 | 6.05 秒 | 81 | 23 ms | 25 ms |
| 120 条任务，Go -race，三次慢写溢出 | 39.00 秒 | 466 | 24 ms | 38 ms |

每轮 12 个并发任务各写 500 次。每个任务窗口分别接收全部 6000 条输出并显示 12 条已完成。按事件 ID 检查重复，两次慢写测试还检查递增顺序。最终竞态构建统计到 3 次慢连接被移除、4 次连接建立、6012 行快照变更，三个任务窗点击失败均为零。第一轮 120 条任务的竞态构建在任务仍运行时达到 48 秒采样上限，未纳入表中。复测延长采样上限至 135 秒，并把慢写注入从 300 毫秒增加到 1.5 秒，单帧写入停顿从 9 毫秒提高到 40 毫秒。上表的 -race 吞吐仅用于检查并发完整性。

## 一、复现结果和修复验收

使用 Go overlay 临时加载 6 个测试函数。缓存测试含两个独立断言。四个包分别执行三次，七项风险三轮都复现。退出码 1 表示当前实现未满足这些新增的可靠性断言。证据仅覆盖列出的条件。末尾附原始测试，可直接再跑。

### P0 · 用户删除的文件被普通回滚重新创建

- 入口见 internal/web/agent.go:298、internal/web/agent_tasks.go:337、660 和 internal/agent/snapshots.go:77–124。
- 在临时项目保存原文件，模拟 Agent 写入并记录 AfterHash，随后模拟用户删除。Rollback(force=false) 返回成功、冲突为空，文件重新出现。当前判断只在读取成功时比较哈希。删除后又被外部重建的反向场景也要验证。
- 用三态数据表示预计写后状态：存在并带哈希、明确不存在、旧记录状态未知。缺失和存在也属于版本。先检查全部文件，再在项目写锁内复查并提交。按路径记录意图、落盘结果和恢复进度，每个文件先写同目录临时文件再替换。单文件 Rename 无法保证跨文件事务，批次中断要能继续恢复。旧快照缺信息时保留原件并要求明确处理冲突。
- 验收：外部修改、外部删除、外部重建、写后校验失败、第二个文件落盘失败、重复恢复。任一预检冲突时整个批次零写入，已确认处理过的文件不能被重复覆盖。无需额外库。

### P0 · Agent 日志半行导致下一条完整事件不可见

- 入口见 internal/agent/checkpoints.go:265、284、306、322、370，internal/web/agent_tasks.go 的 agentTaskEvents。
- 先写 ID 1，手动追加未结束的 JSON 片段，重开存储后再写一条。结果为 last ID 2，却只能读出 1 条有效事件。索引把尾部残片计作记录，追加后两段粘连。当前回放以行数定位，桌面通过事件 ID 续读，出现损坏或跳号时两者可能分离。
- 继续使用每 128 条一个稀疏索引，记录有效 ID 与字节位置，按 ID 二分定位后顺扫。冷启动和大范围回放用 bufio 分块，限制每页字节和条数。最后一行合法但缺换行时先补分隔符。若尾部损坏，先保存原始证据，隔离成功后才能恢复写入。中段损坏应显式报告并阻止静默跳过。关键终态提交前确认对应事件的持久化结果。
- 验收：在一批写入的每个字节边界模拟中断，覆盖中文、完整无换行、空行、缺号、重复 ID、文件缩短和百万条历史。成功返回的新增事件必须可在重启后按 ID 回放，且 ID 单调。使用 [bufio.Reader](https://pkg.go.dev/bufio#Reader.ReadSlice)、[json.Valid](https://pkg.go.dev/encoding/json#Valid) 与 sort.Search。

### P0 · 慢窗口被移出订阅后仍能收到心跳

- 入口见 internal/web/events_gateway.go:28、40、188、245，internal/web/operation_events.go:616，frontend/src/features/workbench/useWorkbenchEvents.tsx:114、206、230。
- 订阅容量 64，连发 65 条触发 slowDropped=1。清空积压，再发一条，50 毫秒内收不到新事件也收不到关闭通知。服务端从集合删除通道，HTTP 循环仍每 25 秒写心跳。窗口可能持续在线但部分数据停止刷新。前端选主心跳只判断连接所有权。任务页的轮询能补回部分状态，其他事件依赖各自的恢复逻辑。实测在订阅器层完成。
- 保留有界 channel。由同一把发布锁控制摘除及终止通知，接收端识别关闭并结束 SSE 请求。终止信号可独立于数据队列，避免先排空旧消息。给实际写入设置单次期限，验证现有 ResponseWriter 支持能力。避免仅关闭 channel 后继续用单值接收造成空转。
- 接管顺序：先订阅，再读一致性高水位 H，分段回放到 H，随后补收 H 之后的实时事件。按已持久化 ID 保证发布顺序。多个主题共享游标时允许过滤造成的 ID 跳跃。旧游标已过期时全量刷新相关快照并从新游标继续，登录二维码保持瞬态。前端对重复输出去重，窗口失去所有权后忽略旧连接回调，重连使用带抖动的退避。对照 [SSE 规范](https://html.spec.whatwg.org/multipage/server-sent-events.html) 和 [Go HTTP 写期限](https://pkg.go.dev/net/http#ResponseController.SetWriteDeadline)。
- 验收：快慢窗口并行、回放期间持续写、主窗口休眠和退出、服务重启、游标过期、数据库恢复后游标回退。快窗口持续可用，慢窗口解除阻塞后自动收齐最终状态，输出无重叠，订阅和协程数量回落。

### P0 · 旧告警执行者能覆盖新执行者的成功回执

- 入口见 internal/agent/alert_queue.go:109、155、169、185，internal/agent/alerts.go:152。ClaimDue 有一分钟租约，批量取 50 条后逐条投递。updateDelivery 的更新条件只有 ID。
- 在临时 SQLite 中领取 A，将租约时间拨到两分钟前，再由 B 领取并确认成功，随后提交 A 的迟到失败。数据库状态从 acked 变成 failed。已验证状态回退，未向外部发送告警。即使只有一个常驻 worker，也要考虑重启和多执行者。
- 保留 SQLite，领取时在事务内增加租约版本。Ack、Fail、续租同时匹配 ID、sending 和租约版本，检查 RowsAffected，零行视作失效回执。需要同步修改文件后端和接口。将重复入队时覆盖 acked 的策略一并定义。不同接收端分别记账，以告警 ID 和接收端 ID 构造幂等键。单次领取量按实际空槽计算，长任务提前续租。SQLite 事务只覆盖状态变化，网络发送移到事务外。[SQLite UPDATE](https://www.sqlite.org/lang_update.html) · [RETURNING](https://sqlite.org/lang_returning.html)
- 验收：旧成功和旧失败均无法修改新租约，发送完成后中断重启可安全重试，多个接收端部分失败时只补失败项。接收服务不支持幂等时，明确记录可能重复投递。

### P1 · 子进程停止读取时，RPC 取消超时失效

- 入口见 internal/dsh/runtime.go:368、815、880。Call 持有运行时主锁执行同步 stdin.Write，写完才进入 ctx.Done 分支。用 io.Pipe 模拟子进程停止读取，40 毫秒超时，300 毫秒后仍需由测试关闭管道解阻。Stop 也需要同一把锁。复现的是阻塞写路径。
- 复用单写协程、有限 channel、pending 请求表、运行代次和已有取消机制。锁内只登记请求，入队和等响应均响应取消。阻塞中的实际写入还需由监督者关闭旧管道或结束失效进程。每个请求只结算一次，旧进程迟到的响应不能完成新进程的请求。会改变状态的工具调用超时后先核对结果。参考 [Go exec.Cmd](https://pkg.go.dev/os/exec#Cmd.WaitDelay)。
- 验收：子进程不读、不回、写到一半退出、重启后旧帧迟到、停止与新调用并发。40 毫秒超时在空闲测试机上 300 毫秒内返回，清理完毕后 pending 为零。命令执行超时与队列等待时间分开记录。

### P1 · HTTP 元数据超限仍报告成功

- internal/httpcache/httpcache.go:104 使用 LimitReader 上限正好 8 MiB。测试发送 8 MiB 加 1 字节，返回 8 MiB 且没有错误。目录与市场 JSON 可能解析失败，文档可能只显示前半部分。
- 用 max+1 读入并判断长度，超限明确返回错误且不得写入成功缓存。Content-Length 只用于提前拒绝。覆盖定长、流式、压缩解码后超限和恰好达上限。项目已有 internal/resources/dsh.go:148 可借鉴。[io.LimitReader](https://pkg.go.dev/io#LimitReader)

### P1 · 过期缓存掩盖明确的资源删除

- internal/httpcache/httpcache.go:94–125。先保存 TTL 为零的成功响应，再使本地上游返回 404，实际得到旧正文、200、Stale=true、err=nil。上次账号隔离仍成立，这次复现发生在同一缓存键。
- 明确区分允许显示的历史元数据、必须在线验证的操作条件和身份数据。404、410 失效，401、403 不复用旧授权结果。限流响应需区分真实拒绝和配额耗尽。公共只读展示遇到暂时性故障才允许在有限陈旧期内回退，携带原始失败原因和数据时间。安装、发布前再次验证目标。遵守来源的缓存约束。[HTTP 缓存规范](https://www.rfc-editor.org/rfc/rfc9111.html)
- 存储目前限制 512 项，每项最多 8 MiB，正文理论上限 4 GiB，实际占用需要测量。超过条数上限时只清过期项。先按总字节预算加小型 LRU，容量与条目数双限制，缓存命中与请求合并的返回值继续隔离。若一次性扫描持续挤出热点，再试 TinyLFU。

## 二、其余功能复核

下表按功能给出保留项和下一步。以下风险来自静态阅读，未逐项故障复现。验证中先测现状再决定依赖。

| 功能与定位 | 可用性改进 | 验收重点 |
|---|---|---|
| 桌面启动、托盘、辅助窗口、跨平台退出，desktop/workbench.go、auxiliary.go、tray_network.go、internal/processutil | 保留后端退出等待和平台进程树清理。启动、可用、退避、停止分状态，给每次启动标代次，退出时取消旧回调 | 端口占用、后端崩溃后恢复、退出不重拉、无孤儿，Windows 和 macOS 分测 |
| 主工作台、机器人任务、日志详情、插件窗口，frontend/src/store/queryClient.ts、components/NativeAuxiliaryWindow.tsx | 已有请求合并、摘要读取和详情查询。全局查询默认长期新鲜，检查过期游标、登录切换和后台恢复时的精确失效。合并前先划分可丢的刷新通知与必须保留的输出 | 详情与列表终态一致，取消与切换不排在日志通知之后，离线恢复无需手动刷新 |
| SQLite 事件、备份、运维与诊断，internal/web/operation_events.go:393、468、616 | 保留按 ID 增量写、事务提交后更新内存。回放在锁内读出多条，维护也在锁内。按游标和字节分页，读事务短持有，观察检查点耗时再决定是否异步维护 | 真实备份、恢复、慢读与高频写同时进行，测事务 P99、WAL 峰值、回放滞后、任务恢复顺序。[SQLite WAL](https://sqlite.org/wal.html) |
| Agent、计划审批、重试、取消、归档，internal/agent/tasks.go:160、198、624、726 | 保留 4 个执行位、deque、128 条事件缓冲和稀疏索引。等待队列只有执行数上限，排队取消线性扫描，调度锁内有持久化。先测队长和存储等待。过载明确拒绝或延迟接收，按项目公平轮转。大量随机撤消时再换 list 加 ID 索引 | 同根目录顺序、不同根目录并行、批准后取消、慢盘下其他任务响应。重启继续等待显式恢复 |
| AI、会话、历史输出，internal/agent/task_service.go:26、checkpoints.go:306、internal/ai/client.go | 完成时仍会读全部历史，冷索引也会一次读到文件末尾。分块构建索引，终态摘要单独保留最后答复和错误，长输出按字节与条数分页 | 百万事件冷启动、空答案、错误事件、旧格式、尾部重读、进程退出后恢复 |
| MCP、审批、账号和权限，internal/access/mcp_keys.go、internal/mcp/monitoring.go、recovery.go | 保留监控条数、文本快照大小和授权边界。读取可合并，审批与副作用按操作 ID 记账。撤销授权后核对排队和运行请求的权限代次 | 跨账号、撤销后旧响应、重复确认、工具已执行但返回失败 |
| 机器人、脚本、安装、Git、发布，internal/robot/operation_context.go、internal/web/server.go | 保留目录互斥。共享重操作预算，进程启动、子进程常驻、下载、日志分别计量，避免持有目录锁等待另一把全局锁 | 并发目录、公平性、取消释放、同路径别名、命令超时后重新读取真实结果 |
| PM2、控制台、登录与终端，internal/robot/pm2_snapshot.go、pm2_log_audit.go:1273、frontend/src/components/ReadonlyConsole.tsx | 保留快照合并和现有 50 毫秒刷新。仅在重复读取同一日志可测时复用文件监听。固定容量环形缓冲并保留丢失标志与来源序号，终端状态由快照补齐 | 日志轮转、断流、不同进程代次隔离、多个窗口关闭后文件句柄回落 |
| Redis 服务、代理与持久化，internal/redis/proxy.go:40–123、persistence.go:59 | 当前接受连接后独立处理，首包逐项限制，拨号缺少显式期限。加入连接数与首包总字节预算、首读期限、可取消拨号。关闭时先等接收循环退出，再关闭已登记连接并等待退出 | 连接高峰、后端离线、关闭与新连接重叠，验证 Pub/Sub 和阻塞命令不会因通用短超时断开 |
| 远程数据库、SQLite、Redis 浏览，internal/datamanager/connect.go:116、redis.go、sqlite.go | 表浏览的 LIMIT 100 OFFSET 没有稳定排序。有唯一键时使用稳定复合游标，保留无键表原路径，SQL 和 Redis 按响应字节再限量 | 大偏移、重复值、同时插入、长字段、取消查询和连接归还。[SQLite 复合值分页](https://www.sqlite.org/rowvalue.html) |
| 插件市场、资源包、更新与版本管理，internal/catalog/catalog.go、setupplugin/registry.go:1986、2007、resources、releases | 保留下载校验、暂存替换和回滚。安装阶段记录持久进度，切换后重启先核实当前版本，避免重复安装。下载的线性等待可改成总时限内随机退避 | 429、失败镜像、半包、断网、磁盘已满、切换中断、旧版本仍可启动 |
| 依赖源、系统网络、网络预览，internal/systemnetwork/automatic.go、transport.go:164、status.go | 已有冷却和有限重试。为每个来源统一重试总额和并发上限，避免下载层与传输层叠加。失败率明显时再试按来源熔断，手动探测留独立通道 | 切网、恢复首个请求、单站失败不牵连其他来源、手动设置立即生效 |
| 项目创建、恢复、工作区、配置与依赖，internal/project/resume.go、workspace/robots.go、robot/operation_context.go | 保留已有临时文件和目录锁。项目恢复依赖进程内记录，若要求跨重启恢复，仅持久化可重新校验的步骤、版本与路径。写入前检查磁盘状态和同路径互斥 | 文件变化、路径移动、关机、旧配置迁移、同项目两个窗口同时操作 |
| DSH 事件订阅、插件开发与窗口，internal/dsh/runtime.go:880、internal/web/dsh_event_store.go | 已有序号和 512 条历史，发送队列满时存在跳过分支。区分可丢预览与命令结果，按代次和序号缺口补取，窗口落后太多时取权威状态 | 慢窗口、子进程重启、历史压缩、最后一个事件没有后续消息时也能恢复 |
| 聊天、富文本、机器人调试、本地记录，frontend/src/features/testone/core/chatlist.ts、component/MessageWindow.tsx | 现有 300 条裁剪、Map 去重、保存队列。先测复杂气泡与滚动锚点。只有测出长帧再按动态高度虚拟化，并保持输入法、搜索、历史定位和复制 | 图片晚到、切频道时后台写入、粘贴大消息、窄窗口、选中文本、多窗口竞争 |
| 系统偏好、向导、网络设置、浏览器与终端面板，frontend/src/components、desktop | 对后台窗口暂停可替代轮询，重新激活时取一次快照。保留控制信号和已运行进程。模式切换丢弃过期请求回包 | 休眠唤醒、快速切换、关闭后定时器回收、断网状态有可见恢复入口 |
| 本地访问、GitHub、目录授权与配置，internal/access、githubauth、httpcache | 保留凭据版本、请求合并、账号切换检查。退出时复核缓存、在途请求、跨窗口状态。凭据保存的中断恢复另测 | 双账号延迟回包、旧窗口恢复、凭据文件更换、缓存淘汰后旧请求完成 |
| 系统资源、网络与操作日志，internal/logging、internal/system、internal/web | 先使用已有事件诊断和结构化日志，区分读取等待、实际写入、队列等待和丢弃。指标按功能和错误类型分组，避免按任务 ID 建无限时间序列 | 高峰写入、日志不可写、错误风暴和长时间运行。记录内存、文件句柄、协程以及错误率 |

## 三、适合当前工程的库与数据结构

### 优先复用

| 选择 | 适用位置 | 取舍 |
|---|---|---|
| [Go channel 与 context](https://pkg.go.dev/context)、[标准库 HTTP](https://pkg.go.dev/net/http#ResponseController.SetWriteDeadline) | SSE 生命周期、DSH 单写队列、取消 | 有界 channel 负责传递，持久日志负责恢复。明确关闭者、超时后的资源释放和订阅失效。 |
| [SQLite 条件更新](https://www.sqlite.org/lang_update.html)、[RETURNING](https://sqlite.org/lang_returning.html) | 告警租约、回执、幂等状态转换 | 优先使用已有 SQLite。使用条件更新与受影响行数检查，若改用 RETURNING 先确认实际 SQLite 版本和驱动行为。文件后端需独立落实相同约束。 |
| [x/sync/semaphore](https://pkg.go.dev/golang.org/x/sync/semaphore)、[errgroup](https://pkg.go.dev/golang.org/x/sync/errgroup) | 安装、探测、资源密集型工作 | 主模块已有 x/sync v0.16.0。Weighted 约束同时占用的资源，TryAcquire 适合入口拒绝，SetLimit 适合同一批次。UI 线程不能等待槽位，单一大任务要避免阻挡交互查询。[版本约束](https://raw.githubusercontent.com/golang/sync/v0.16.0/go.mod) |
| [singleflight](https://pkg.go.dev/golang.org/x/sync/singleflight)、现有 deque、[container/heap](https://pkg.go.dev/container/heap) | 重复只读查询、先进先出、最近到期任务 | 保留现有 deque。带执行时刻的调度才需要小根堆。堆只保存可重建的到期提示，持久状态以数据库为准。单个等待者取消不得取消其他等待者。 |
| [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) 与现有 BroadcastChannel | 桌面查询、断线补快照 | 复用现有查询键，按账号、工作区和窗口范围做失效。无限新鲜期需要可靠的重新同步入口。 |

### 新依赖的引入条件

| 候选 | 何时值得加 | 适配与限制 |
|---|---|---|
| [Ristretto v2.2.0](https://raw.githubusercontent.com/dgraph-io/ristretto/v2.2.0/cache.go) | 有明显冷热分布，按字节 LRU 的命中率或并发性能不够 | TinyLFU 控制新条目准入，缓存成本可按正文长度设置。后台处理可能延迟可见，写入可能被拒绝。仅适合可回源元数据。总成本不等于进程内存硬上限。[模块要求 Go 1.23](https://raw.githubusercontent.com/dgraph-io/ristretto/v2.2.0/go.mod) |
| [hashicorp/golang-lru/v2](https://pkg.go.dev/github.com/hashicorp/golang-lru/v2) | 小对象尺寸接近、需要明确最近使用淘汰时 | 固定数量可直接复用。大小相差悬殊的响应优先考虑单独字节预算。 |
| [cenkalti/backoff v4.3.0](https://raw.githubusercontent.com/cenkalti/backoff/v4.3.0/exponential.go) | 多条可重试链路重复实现指数退避时 | 每次操作独立策略，限定总时长并处理服务端要求。SSE 在前端实现同样的随机退避即可。鉴权失败和写操作按语义单独处理。[模块最低版本](https://raw.githubusercontent.com/cenkalti/backoff/v4.3.0/go.mod) |
| [sony/gobreaker v2.3.0](https://pkg.go.dev/github.com/sony/gobreaker/v2@v2.3.0) | 上游持续失败反复占用预算，现有冷却机制不足时 | 按来源区分，主动取消、权限和业务错误剔除。避免与已有网络选路互相屏蔽。[模块要求](https://raw.githubusercontent.com/sony/gobreaker/v2.3.0/go.mod) |
| [golang.org/x/time/rate](https://pkg.go.dev/golang.org/x/time/rate) | 网络请求速率与突发量需要单独限制时 | 令牌桶控制速率。并发数仍由信号量负责。先验证版本和服务端配额。 |
| [TanStack Virtual](https://tanstack.com/virtual/latest/docs/introduction) | 复杂气泡、诊断日志或数据表实测 DOM 成本偏高时 | 保留原滚动锚点、焦点、动态高度测量和搜索。验收时同时对比生产包增量、帧耗时及无障碍操作。 |

主模块声明 Go 1.23，桌面模块单独管理。Otter v2.0.0 声明 Go 1.24，当前主模块先不选。所有新增依赖都需在实际锁定版本核对传递依赖、许可证、维护状态和包体。本轮做了接口与版本资料核对，未做候选库实装对比。[Otter 模块声明](https://raw.githubusercontent.com/maypok86/otter/v2.0.0/go.mod)

## 四、实施批次和验证范围

1. 先修复回滚冲突和事件文件尾部恢复。故障恢复必须保留原始文件证据，旧快照兼容按明确状态逐项验证。
2. 修复 SSE 满队列后的退出、重连和重复投递，联测真实 Go 服务和两个桌面窗口。保留任务快照增量写入与列表摘要，验证游标过期、输出重放、终态、当前选中项和滚动位置。
3. 给告警加租约版本，写入失败后检查返回值，只有本次确认成功才增加成功计数。验证 SQLite 和文件后端重启、多接收端、重复发送和超时。
4. 处理 DSH 管道、HTTP 上限和陈旧条件，验证 Redis 关闭、数据库浏览、安装和网络重试。记录可取消等待、峰值占用和断线恢复时长。其余性能型库依基线收益决定。
5. 多台设备或多个服务实例自动接管涉及目录所有权、进程归属和持久数据复制。以上设计针对当前本机工作台的恢复能力。跨主机接管须先明确允许丢失的数据量、可接受的恢复时间、外部操作幂等性和主机仲裁。

本轮新跑 13 个现有定向测试，使用 -race -count=1，全部通过。覆盖事件契约与游标、事件库恢复、输出合并、快照事务、任务摘要、告警持久化、稀疏回放与排队恢复、取消、子进程 Web 生命周期、请求头隔离、双账号延迟响应、Redis 代理兼容。完整二进制、生产服务、真实 GitHub 账号、Windows 与全功能 UI 均未重新压测。本轮使用场景测试，不以正常链路通过推断故障已消失。


## 附录 · 复测方法与原始断言

在项目根目录执行下列命令。Python 仅在临时目录展开文末四个测试文件，Go 通过 overlay 将它们提供给测试编译器。脚本使用临时 SQLite、本地 HTTP、内存管道和临时文件。首轮预期 6 个测试报告失败，修复后应全部通过。缓存测试有两项断言。测试使用内部类型，重构改名时需同步更新测试。

```sh
python3 - <<'PY'
import json, pathlib, re, subprocess, tempfile
root = pathlib.Path.cwd()
report = (root / 'docs/availability-review.md').read_text()
tests = re.findall(r'^```go\n(package [a-z]+\n.*?)^```$', report, re.M | re.S)
assert len(tests) == 4
with tempfile.TemporaryDirectory() as tmp:
    files = {}
    packages = []
    for source in tests:
        name = source.split()[1]
        package = root / 'internal' / name
        overlay = package / 'design_review_test.go'
        assert not overlay.exists()
        path = pathlib.Path(tmp) / (name + '_test.go')
        path.write_text(source)
        files[str(overlay)] = str(path)
        packages.append('./internal/' + name)
    manifest = pathlib.Path(tmp) / 'overlay.json'
    manifest.write_text(json.dumps({'Replace': files}))
    selection = '^(' + '|'.join(re.findall(r'^func (TestAudit\w+)\(', report, re.M)) + ')$'
    assert selection.count('TestAudit') == 6
    result = subprocess.run(['go', 'test', '-overlay', str(manifest), *packages,
                             '-run', selection, '-count=3', '-v', '-timeout=60s'])
    raise SystemExit(result.returncode)
PY
```

### internal/agent

```go
package agent

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestAuditTornTail(t *testing.T) {
	m := NewTaskManager(NewTaskStoreAt(t.TempDir()))
	m.EmitExternal("job", Event{Text: "before"})
	f, e := os.OpenFile(m.store.eventsPath("job"), os.O_WRONLY|os.O_APPEND, 0600)
	if e != nil {
		t.Fatal(e)
	}
	_, e = f.WriteString(`{"id":2,"text":`)
	if e != nil {
		t.Fatal(e)
	}
	f.Close()
	cold := NewTaskManager(NewTaskStoreAt(m.store.TasksDir()))
	cold.EmitExternal("job", Event{Text: "after"})
	rows, e := cold.Events("job", 0)
	if e != nil {
		t.Fatal(e)
	}
	fmt.Println("valid records", len(rows), "last ID", cold.store.LastEventID("job"))
	if len(rows) != 2 || rows[1].Text != "after" {
		t.Error("missing committed event after partial tail")
	}
}
func TestAuditLateLease(t *testing.T) {
	repo, err := NewSQLiteOpsRepository(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer repo.Close()
	if err = repo.Enqueue(AlertDelivery{ID: "a", NextAttempt: time.Now().Add(-time.Hour)}); err != nil {
		t.Fatal(err)
	}
	var leases [2]string
	for i := range 2 {
		if i == 1 {
			if _, err = repo.db.Exec("UPDATE alert_deliveries SET updated=? WHERE id='a'", time.Now().UTC().Add(-2*time.Minute).Format(time.RFC3339Nano)); err != nil {
				t.Fatal(err)
			}
		}
		items, err := repo.ClaimDue(context.Background(), 1)
		if err != nil || len(items) != 1 {
			t.Fatal("claim", i, err, len(items))
		}
		leases[i] = items[0].Lease
	}
	if err = repo.Ack("a", leases[0]); err != ErrStaleDelivery {
		t.Fatalf("expired acknowledgement: %v", err)
	}
	if err = repo.Fail("a", leases[0], time.Now(), "outdated"); err != ErrStaleDelivery {
		t.Fatalf("expired failure: %v", err)
	}
	if err = repo.Ack("a", leases[1]); err != nil {
		t.Fatal(err)
	}
	if err = repo.Fail("a", leases[0], time.Now(), "late result"); err != ErrStaleDelivery {
		t.Fatalf("late failure: %v", err)
	}
	var state string
	if err = repo.db.QueryRow("SELECT status FROM alert_deliveries WHERE id='a'").Scan(&state); err != nil {
		t.Fatal(err)
	}
	if state != "acked" {
		t.Error("late failure changed acknowledged delivery to", state)
	}
}

func TestAuditRollbackDeletion(t *testing.T) {
	root := t.TempDir()
	store := NewSnapshotStoreAt(t.TempDir())
	file := filepath.Join(root, "note.txt")
	if err := os.WriteFile(file, []byte("original"), 0600); err != nil {
		t.Fatal(err)
	}
	item, err := store.Capture("test", root, "note.txt")
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(file, []byte("edited"), 0600); err != nil {
		t.Fatal(err)
	}
	item.AfterHash = HashBytes([]byte("edited"))
	if err = store.Save("test", []FileSnapshot{item}); err != nil {
		t.Fatal(err)
	}
	if err = os.Remove(file); err != nil {
		t.Fatal(err)
	}
	conflicts, err := store.Rollback("test", root, false)
	if _, stat := os.Stat(file); !os.IsNotExist(stat) || err == nil || len(conflicts) == 0 {
		t.Error("external deletion silently undone")
	}
}
```

### internal/dsh

```go
package dsh

import (
	"context"
	"io"
	"testing"
	"time"
)

func TestAuditWriterCancellation(t *testing.T) {
	reader, writer := io.Pipe()
	defer writer.Close()
	r := &Runtime{stdin: writer, pending: map[uint64]chan response{}}
	ctx, cancel := context.WithTimeout(context.Background(), 40*time.Millisecond)
	defer cancel()
	done := make(chan error, 1)
	go func() { done <- r.Call(ctx, "test", nil, nil) }()
	select {
	case <-done:
		reader.Close()
	case <-time.After(300 * time.Millisecond):
		reader.Close()
		<-done
		t.Error("RPC still blocked after 300ms with 40ms deadline")
	}
}
```

### internal/httpcache

```go
package httpcache

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func TestAuditCache(t *testing.T) {
	var status atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/large" {
			w.Write(bytes.Repeat([]byte("x"), (8<<20)+1))
			return
		}
		w.WriteHeader(int(status.Load()))
		w.Write([]byte("public-v1"))
	}))
	defer server.Close()
	status.Store(200)
	got, err := Get(server.Client(), server.URL+"/large", time.Hour)
	if err == nil && len(got.Body) != (8<<20)+1 {
		t.Error("8MiB+1 truncated and reported success")
	}
	_, err = Get(server.Client(), server.URL, 0)
	if err != nil {
		t.Fatal(err)
	}
	status.Store(404)
	got, err = Get(server.Client(), server.URL, 0)
	if err == nil && got.Status == 200 {
		t.Error("404 served as stale 200")
	}
}
```

### internal/web

```go
package web

import (
	"fmt"
	"testing"
	"time"
)

func TestAuditSlowReconnect(t *testing.T) {
	g := newEventGateway()
	c := g.subscribe()
	defer g.unsubscribe(c)
	for i := 1; i <= cap(c)+1; i++ {
		g.publish(eventEnvelope{ID: int64(i), Topic: "robot"})
	}
	for range cap(c) {
        select {
        case _,open:=<-c:
            if !open { return }
        case <-time.After(200*time.Millisecond):
            t.Fatal("subscriber stuck while draining")
        }
    }
	g.publish(eventEnvelope{ID: 100, Topic: "robot"})
	fmt.Println("channel capacity", cap(c), "slow drops", g.slowDropped.Load())
	select {
	case _, ok := <-c:
		if ok {
			t.Log("subscriber still following")
		}
	case <-time.After(time.Millisecond * 50):
		t.Error("unsubscribed without notifying receiver")
	}
}
```

## 现有回归对照组

以下命令独立运行仓库已有的 13 个用例。

```sh
go test -race -count=1 ./internal/agent ./internal/dsh ./internal/githubauth ./internal/httpcache ./internal/redis ./internal/web -run '^(TestEventsGatewayContractReplayTopicAndCursor|TestOperationEventStoreRuntimeRecoveryAndNoUnpersistedEvent|TestOperationOutputBatchFlushPersistsOnce|TestIncrementalSnapshotCommitAndRecovery|TestDesktopTaskSummaryPreservesDetail|TestSQLiteAlertQueuePersistsDelivery|TestSparseReplayAndQueuedRecovery|TestPendingCancellationDoesNotRun|TestCancelPersistenceFailureKeepsQueue|TestWebRuntimeFailureAndCancellation|TestHeaderVariantsStayIsolated|TestSwitchAccountDuringDelayedLookup|TestPublicProxyKeepsDefaultUnauthenticatedRobotCompatibility)$'
```
