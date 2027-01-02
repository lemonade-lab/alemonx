# 工作台架构

[文档导航](README.md) · [机器人应用页](bot-app-page.md) · [系统插件](plugin-development.md) · [内置代理网络策略](network-settings.md)

[页面边界](#三个运行域) · [窗口导航](#窗口侧边栏导航) · [DSH 工作区](#dsh-工作区目录与迁移)

ALemonX 中“嵌入页面”不是同一种能力。系统插件页面、机器人应用页与内置浏览器是三个独立运行域；它们不能复用代理链、页面注入、SPA fallback、鉴权、路由或状态机。

## 三个运行域

| 运行域 | 用途 | 页面能力 | 网络模型 |
| --- | --- | --- | --- |
| 系统插件 WebView | 系统插件控制台及 `webview.open({ resource })` | `ALXHost`、系统插件受控能力 | 插件同源静态托管；不经过浏览器 HTTP 代理 |
| 机器人应用页 | 机器人包注册的应用页 | `window.__alxWebview`，仅当前机器人 `./api/*` | 机器人专用代理与 token；不经过系统插件或浏览器逻辑 |
| 内置浏览器 | 用户、服务预览、智能日志和插件打开 URL | 标签、历史、站点会话；不提供 `ALXHost` 或机器人桥 | HTTP 经浏览器专用后端代理；HTTPS 直连 |

桌面窗口外壳、无业务语义的类型和纯 URL 基元可作为基础设施共享；任何带有页面、代理、权限、注入或回退语义的代码都必须留在所属运行域。

## DSH Web 版

DSH 官方 Web UI 属于内置浏览器运行域：工作台只启动回环 Web 服务，并把官方认证链接交给内置浏览器。沿用浏览器 HTTP 代理的资源转换、Cookie 隔离、SSE/WebSocket 与导航机制，不注入 `ALXHost` 或机器人桥。DSH 会话、模型配置与审批由官方页面处理。受管启动插件通过官方工作区服务注册进程工作目录，并在页面初始化时选中该目录的最近未归档会话；目录由服务端启动上下文提供，页面导航使用官方客户端能力。

## 系统插件打开页面

- `ALXHost.webview.open({ resource })` 保持系统插件 WebView：资源必须位于插件 `web.root`，并保留主题、宿主桥接和插件窗口生命周期。
- `ALXHost.webview.open({ url })` 不创建普通 iframe。宿主在内置浏览器中创建新标签；返回的 `id` 是该标签的句柄。
- `ALXHost.webview.close(id)` 只能关闭同一插件通过 `url` 或 `resource` 打开的句柄。用户自行关闭标签或关闭浏览器窗口后，重复关闭是幂等操作。

URL 页面永远不获得 `ALXHost`、系统插件身份或机器人应用上下文。

## 内置浏览器 HTTP 兼容代理

HTTP 页面展示在工作台来源下，因此根绝对路径会天然逃逸到工作台，例如 `src="/app.js"` 会成为工作台的 `/app.js`。内置浏览器以三层方式处理：

1. **响应转换**：结构化转换 HTML、CSS、重定向和已知静态资源地址，将根绝对路径和 HTTP 跨源地址放入正确的目标代理挂载点。
2. **页面运行时**：在文档最早位置映射动态 API、表单、Worker、Service Worker、SSE、WebSocket 和弹窗地址，并接管链接、`location.assign()`、`location.replace()` 等文档导航；逻辑地址始终是目标站地址。
3. **网关逃逸回收**：在工作台 API、静态资源和 SPA fallback 之前检查有效的浏览器代理 Referer。任何逃逸到工作台的 `/`、`/assets/...`、`/api/...` 或升级请求都回收到其原目标站，而非返回工作台首页。

未带有效浏览器代理 Referer 的请求不参与回收：工作台 `/` 仍是首页，工作台 API 仍按原权限与路由处理。HTTP 代理页保留同源完整 Referer 供回收层识别；HTTPS 直连页仍不发送 Referer 给外部站点。

浏览器 HTTP Cookie、localStorage、sessionStorage、IndexedDB、Cache Storage 与认证状态均按目标 HTTP 源隔离；上游收到逻辑 `Origin` 与 `Referer`，不会看到工作台代理路径。

## 地址补全与导航边界

地址栏保存“逻辑地址”，不会因浏览器标准 URL 自动省略 `:80` 或 `:443`。补全规则为：端口单独输入时补为 `http://127.0.0.1:<port>`；无协议主机按 IP/localhost 使用 HTTP 与 80、按域名使用 HTTPS 与 443；显式 `:80` 使用 HTTP，显式 `:443` 使用 HTTPS；其他显式端口按 IP 使用 HTTP、按域名使用 HTTPS；带协议但无端口时 HTTPS 补 443，其余 HTTP 补 80。

已打开站点时，地址栏还接受纯路径引用，并自动以当前标签的逻辑站点地址补全：`/settings`、`./settings`、`../settings`、`settings/users`、`?page=2` 和 `#section` 都在当前站点内访问。没有已访问站点的首页标签不会猜测目标主机，而会提示用户先输入完整站点地址；普通无斜杠文本仍作为搜索词处理。

内置浏览器窗口始终至少保留一个“首页”标签。关闭最后一个标签会回到首页；关闭窗口按钮才会关闭整个浏览器窗口。这也保证将 URL 交给系统浏览器后，内置窗口不会出现无标签的首页画面。

“同站”比较协议、主机与有效端口。以下规则只作用于**页面导航**（地址栏、链接、弹窗和文档导航），不改变 fetch、图片、模块、SSE、WebSocket 等子资源请求：

| 导航目标 | 去向 |
| --- | --- |
| 同站 HTTP 或 HTTPS | 内置浏览器；地址栏仅显示路径、查询与锚点 |
| 跨站 HTTPS | 系统默认浏览器 |
| 跨站 HTTP，内网目标 | 内置浏览器 HTTP 代理 |
| 跨站 HTTP，公网目标 | 系统默认浏览器 |

内网目标包括 localhost、私网/回环/链路本地 IP，以及 DNS 解析到任一此类 IP 的域名。工作台无法解析的域名按公网交给系统默认浏览器，让本机浏览器、VPN 和其 DNS 环境决定最终访问。系统默认浏览器由操作系统处理，实际以新标签还是新窗口由用户浏览器设置决定。

跨站 GET 表单会序列化为目标 URL 后按上述导航规则处理。跨站 POST/PUT 等携带正文的表单不会自动转交系统浏览器：外部浏览器无法安全继承内置浏览器当前表单数据与会话，宿主会阻止提交并给出明确提示，避免误提交或静默丢失数据。

## 窗口侧边栏导航

[工作台 UI 规范](../AGENT.md) · [数据管理](data-management.md)

公共组件：`frontend/src/components/SidebarWindow.tsx`。

### 层级

- 一级：功能分组，例如 Redis、SQLite、Connect。
- 二级：分组下的独立页面，通过导航项 `children` 定义，最多两级。Redis 使用数据浏览、命令工作台、本地服务。
- 操作：新建、刷新、测试连接、保存等仍位于页面内容区。

没有子页的窗口继续使用现有单层配置。父节点和子节点的 ID 必须在窗口内唯一；父节点不再承担独立内容页，默认打开第一个子页。

### 手机与键盘

- 手机优先按 Android 宿主和设备特征选择交互，横屏也保留移动导航。窄窗口可独立采用紧凑布局。
- 工作台左侧工具栏和模拟窗口侧栏同宽。机器人目录和引导步骤从左侧滑出；点选、关闭、点击遮罩或 Android 返回键均收起抽屉。
- 模拟窗口左上角返回按钮关闭当前窗口。任务侧栏按状态、时间及短名区分记录；浏览器侧栏按标签切换，底部新建和关闭当前标签。
- 键盘使用方向键、Home、End 在同一层切换，Tab 在导航和正文间移动；激活后保留焦点。

### 选择和恢复

业务传入当前叶子页面 ID。组件计算所属一级分组，分别显示一级与二级选中状态。一级导航和二级导航使用独立、有名称的 tablist，内容区关联当前页面标签。

同一窗口挂载期间，一级分组恢复最近访问的子页；首次访问打开第一个子页。跨刷新当前页面由业务 Zustand 持久化恢复。数据页偏好升级至版本 5，旧 redis 迁移为 redis-browser，旧 sql 继续迁移至 connect，已有连接记录保留。

Redis 的数据浏览与命令工作台共用同一个浏览器实例，切换二级页面不丢失连接及编辑草稿。本地服务独立渲染，不依赖连接目录请求成功。离开 Redis 时沿用现有临时状态清理规则。

## DSH 工作区目录与迁移

[容器密钥](docker.md) · [内置运行包](../internal/cli/resources/packages/dsh/README.md)

DSH 程序、机器人运行数据和事件记录统一存放在所选工作区：

```text
workspace/
  dsh/
    packages/<系统-架构>/<程序包 SHA-256>/
      node_modules/@deepseek-ai/dsh/lib/bin.js
      plugins/approval-bridge/
      plugins/workspace-entry/
    runtimes/<存储 ID>/
      runtime.json
      sessions.json
      alemonx.patch.yml
      alemonx.web.patch.yml
      profiles/alemonx/
      profiles/web/
      node_modules/@alemonx/dsh-approval-bridge/
      .runtime.lock
    events/
  bots/
  templates/
  packages/
  plugins/
```

工作区由 `--workspace`、`ALX_WORKSPACE`、`ALEMONJS_SETUP_ROOTS` 或默认工作区规则确定。临时目录不再作为持久 DSH 数据的回退位置。原有 API Key 保留在系统钥匙串或只读 Secret 中；官方 Web 版的新增凭据由 DSH 自身管理，详见下方说明。

### Web 版入口

机器人侧栏的 DSH 页面提供“打开 Web 版”。工作台启动随安装包交付的官方 `dsh web --host 127.0.0.1 --port 0 --no-open`，再通过内置浏览器 WebView 的 HTTP 代理访问。远程部署时连接的是工作台主机上的 DSH，而非用户浏览器本机的端口。对话、模型、设置、工作区、插件和审批由官方界面负责，ALemonX 不再维护自定义聊天界面。

打开时自动注册或复用当前机器人目录对应的官方工作区，并选中其中最近的未归档会话；没有会话时复用或创建空白会话，无需再次选择目录。每次从 ALemonX 打开都以当前机器人目录为默认入口；进入后仍可使用官方工作区切换功能，网络重连不会强制切回。目录身份由 DSH 规范化，支持 Windows 路径与符号链接。

每个机器人沿用原有受管 `DSH_HOME`，官方 Web profile 放在 `profiles/web/`。SDK 与 Web 进程不会同时写入该目录；打开 Web 版会停止该项目的 SDK 进程。旧 `profiles/alemonx/`、`runtime.json`、`sessions.json` 和事件记录保留，不删除或改写；官方页面按 DSH 自身的持久化记录读取历史，不将 ALemonX 会话索引当成 Web 协议。

端口由 DSH 自动分配，仅绑定回环地址；启动认证链接只保留在进程内存和当前浏览器窗口，不保存到配置或日志。重复打开复用已运行的服务，启动失败可以重试，退出工作台或迁移旧项目时停止受管 Web 进程。关闭浏览器标签保留后台服务和会话。

已有系统钥匙串或 Docker Secret 凭据作为启动环境提供给官方 Web 版，官方界面将这些凭据显示为只读。首次使用可在官方模型设置中配置凭据；由官方管理的凭据可能写入 `DSH_HOME/.credentials.yaml`，备份该目录时按敏感数据处理。原 SDK 审批和网络桥仅保留给兼容接口，官方 Web 使用自己的审批与网络配置。

### 程序交付

`make dev` 使用 `alxdev` 开发构建：先启动工作台，再异步执行 DSH 的 npm 安装、校验、打包与工作区释放。首次开发启动不要求 `runtime.zip` 已存在；准备完成后无需重启即可连接。日志位于 `internal/cli/resources/dsh/prepare.log`，失败不会退出工作台，可通过 `make dsh-runtime` 重试。刷新期间已有的完整程序继续可用。

正式 `make build`、CI 和 Docker 构建仍等待打包成功；发布程序不在用户启动时运行 npm。

源代码与锁文件位于 `internal/cli/resources/packages/dsh/`。`make dsh-runtime` 安装并验证 SDK 兼容接口及官方 Web 启动、认证和静态资源，然后通过 `scripts/pack-dsh.go` 生成 `internal/cli/resources/dsh/runtime.zip`。该归档作为资源嵌入 `alx`；没有归档的构建会失败，避免发布缺少 DSH 的程序。

全局环境中的 DSH 页面展示内置版、外部覆盖状态、当前 Node 和凭据来源。检查更新只向 npm 请求官方包的 latest 元数据。内置 DSH 与工作台一起升级，Docker 需要使用包含新版工作台的镜像，并保留工作区挂载。更新前备份工作区，尤其是旧版 settings.yaml 和 profiles。新版会迁移配置，回滚二进制不会撤销数据迁移。

DSH 0.4.0-rc.1 声明支持 Node.js ^24.22.3 或 >=26.13.1。官方网页已支持通过非本地域名读取和修改设置。工作台保留原有登录校验、DSH 令牌交换和代理隔离，不修改网页的回环地址判断。仅本机可用的原生编辑器入口仍由 DSH 控制。

首次启动 DSH 时，程序包先在工作区临时目录解压并校验必要文件，再发布到内容指纹目录。程序与数据分开：更新 `alx` 后释放新的程序目录，回滚后使用旧二进制内的程序包；不会覆盖 SDK profile、会话或机器人代码。旧程序版本暂不自动清理，以支持回滚。

完成标记不等于程序始终完整：若入口、官方 Web 首页或审批桥接文件缺失，会从程序包自动重建。替换前先完成解压和校验，旧程序目录保留在同平台目录的 `.damaged-*/` 下；修复不操作 `runtimes/` 或 `events/`，多实例发布通过文件锁串行执行。

一行安装器和 `alx update` 继续交付单个可执行文件，其中已包含 DSH，因此不会遗漏外部 sidecar。发布流水线按目标系统和 CPU 安装 DSH 的原生依赖，运行时拒绝平台不匹配的程序包。

DSH 使用工作台当前 Node 的绝对路径启动 JavaScript 入口，不依赖用户全局 `dsh` 或 npm 的平台相关 `.bin` 启动脚本。`ALX_DSH_BIN` 仅保留给开发和测试中的显式启动覆盖。

### 旧数据迁移

升级前停止旧工作台，尤其避免新旧版本同时写入相同机器人会话。

旧用户配置目录中的 `alemonjs/dsh/runtimes/` 会复制到工作区 `dsh/runtimes/`。复制通过临时目录完成，目标已有数据时不覆盖；旧目录完整保留。旧审批桥接链接不作为用户数据复制，由新版本重建为托管模块，不再需要 Windows 符号链接权限。

旧 Agent 目录中的 `dsh-events` 在读取对应机器人事件时迁入工作区，原文件保留。备份应包含整个 `workspace/dsh/`；跨主机恢复还需要重新配置系统钥匙串凭据。仅复制 `bots/` 不包含 DSH 会话。

迁移跳过 SDK 自动生成的 `profiles/node_modules`、各 profile 的 `.dsh-module-fallback` 及指向它的托管链接，由 SDK 按当前安装位置重建。profile 配置、会话和用户插件仍保留；其他未知越界链接继续报错，不跟随复制。旧目录不作删除或修改。

工作区程序目录可重新生成，`runtimes/` 和 `events/` 是持久数据，不能作为缓存清理。运行中的数据目录具有 OS 文件锁，第二个工作台实例会明确报告占用；进程退出后锁自动释放。

### 机器人目录搬迁

搬迁后使用管理接口显式更新关联，不通过猜测路径自动接管其他项目。要求当前管理员权限、有效的新机器人目录及明确确认：

```text
POST /api/v1/dsh/relocate
Content-Type: application/json

{"oldRoot":"/原机器人绝对路径","newRoot":"/新机器人绝对路径","confirm":true}
```

此操作停止原 DSH 进程，保留存储 ID 和会话数据，备份原配置并更新项目路径，复制凭据关联和事件记录。目标已有 DSH 配置或不同凭据时拒绝覆盖。完成后在新机器人目录重新连接。

迁移不会移动机器人文件。更换工作区根目录时，应先停止工作台并完整复制 `dsh/` 数据；机器人绝对路径改变后，再调用此接口更新关联。旧配置备份和原凭据保留以便恢复。

### 验证官方 Web 访问

`make dsh-runtime` 包含官方 Web 启动、认证跳转和静态资源检查，不调用模型。可额外运行真实的受管启动与浏览器代理测试；浏览器检查需要先安装前端依赖，并能启动 Chrome：

```sh
ALX_DSH_WEB_SMOKE=1 ALX_DSH_WEB_BROWSER_SMOKE=1 go test ./internal/web -run TestDSHOfficialWebThroughBrowserProxy -count=1
```

该测试使用临时工作区，覆盖官方页面插件加载、实时连接、首次打开的默认目录、并发打开、刷新复用、最近未归档会话恢复以及切换项目后的目录和会话隔离，不读取用户已有 DSH 数据或发送模型请求。
