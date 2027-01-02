# 运行环境与网络

[文档导航](README.md) · [运行时](#本机-nodejs-与-python-版本选择) · [网络](#全局策略) · [系统依赖源](#系统依赖源管理)

## 本机 Node.js 与 Python 版本选择

版本切换影响工作台后续启动的进程。已经运行的机器人和终端需重新启动才能继承新环境。用户终端有自己的环境，终端的 `node --version` 不代表工作台后台服务正在使用的版本。

在环境页切换 Node.js 或 Python 后，工作台将选择保存到当前服务账户主目录下的 `.alemonx/runtime-selection.json`。服务启动时先恢复 Node.js，再恢复 Python；尚无 Node.js 选择记录时，兼容读取已有 NVM 默认版本。

Python 切换直接使用已安装版本的 `bin` 目录，不执行 `pyenv global`。Node.js 切换也不改写用户的 NVM 默认别名。安装入口和版本列表复用同一 NVM 目录；已有用户 NVM 时继续复用，否则使用工作台内置 NVM。

环境检查只报告实际可执行文件的状态，不修改工作台进程的 PATH。安装其他工具时仅补充缺失目录，保留已有目录的优先级，避免 Git 等系统工具所在目录覆盖已选择的 Node.js。

如果所选解释器无法运行，切换失败并保留原环境；如果保存选择失败，工作台恢复原 PATH 并报告错误。配置随服务账户保存，迁移到另一账户或主机时应重新选择当地已安装的运行时。

## 全局策略

- 自动：按后端内置用途分组选路，不继承环境代理。未匹配的地址使用原始入口。
- 直连：原始入口，忽略旧资源镜像、代理及环境代理。
- 代理：HTTP、HTTPS 或 SOCKS5；认证可保留、更换、移除，连接失败不回退直连。
- 本地 IPC、回环服务、健康检查始终使用内部通道；不改系统代理、Docker 配置、部署文件或机器人自身的任意流量。

模式按请求固定，保存并应用后影响新请求。已有下载和 TCP 连接保持原策略。GitHub 的 API、发行包、原始文件和源码归档分别选路。

## 页面

官方源固定在最后，也可以单独测试。GitHub API 预置了支持公开 REST API 的 GH-Proxy 地址，使用工作台的公开发布列表检查镜像。

1. 选择「自动」按资源调整镜像顺序。官方源始终在末尾，可单独测试镜像草稿和官方源。
2. 普通镜像填写基础地址即可自动拼接资源路径。需要转发完整原始网址时可以使用 `{url}`。现有的 `{path}`、`{nodepath}` 和 `{pythonpath}` 模板仍可用。镜像地址不得携带认证。
3. 选择「代理」填写协议、主机、端口和可选认证。测试不保存。应用失败保留原模式和输入，切离代理清空未保存草稿，保存成功清除密码输入。凭据与草稿不进浏览器持久化。

## 选路与并发

每个分类按镜像列表顺序逐一检查，命中第一条可用镜像即停止。已选镜像实际请求失败时，继续尝试后续镜像，最后访问官方源。单次探测最多 2 秒，并按资源类型校验响应。可用结果通常缓存 10 分钟，官方回退与不可用状态 60 秒后重新选路。同组并发请求共享一次检测。

公开 GET/HEAD 请求可使用镜像，包括只带数字分页参数的 GitHub API 请求。携带认证、Cookie、自定义敏感头或请求体的请求，以及写入、发布和私有请求，继续访问原站。

## 配置与接口

磁盘模型：

```json
{
  "version": 2,
  "revision": 1,
  "mode": "auto",
  "automatic": {
    "groups": [
      { "id": "npm", "candidates": ["https://registry.npmmirror.com{path}"] }
    ]
  },
  "proxy": { "url": "" }
}
```

示例省略了其余必需分组；实际提交使用 GET 返回的完整配置。健康状态、延迟和检测时间不写入文件。

| 同一接口路径 `/api/v1/system/network` | 用途 |
| --- | --- |
| GET | 脱敏配置；必要时附带迁移确认信息 |
| PUT | 带 revision 保存；过期草稿返回 409 |
| GET `?view=status` | 当前修订的分组定义和运行状态 |
| POST `?action=detect&target=组ID` | 异步重新检测；省略 target 为全部 |
| POST `?action=test-mirror` | 单独测试请求体指定的 `target` 分类和 `mirror` 地址，或用 `official` 测试官方源 |
| POST `?target=github-api` | 当前直连／代理草稿连接测试 |

页面仅在检测进行中每 2 秒查询，结束、切换模式或关闭页面后停止。分组配置变更使用新缓存键；未变更分组复用结果，旧任务不能覆盖新镜像状态。旧式 connection/routes/overrides 提交明确要求升级，不生成隐藏规则。

代理 URL 的用户名和密码不会回传。请求认证操作为 `credentials: preserve | replace | remove`；replace 搭配独立 username/password。服务端文件及迁移备份使用 0600，网络接口请求体不记入日志。Windows 还应使用受保护的运行账户目录及 ACL。

## 迁移

读取旧配置只生成建议，不写文件、不改变旧运行策略。已有镜像转入列表并去重；不同代理单独列出，包括同地址不同认证。用户通过一次对话框确认全局模式和代理，再提交 confirmMigration。

确认后先创建 `network.json.v1.bak`，再通过同目录临时文件、Sync、Rename 保存版本 2。已有备份内容不符时拒绝覆盖。迁移后旧规则不参与执行。

## 联网入口清单

| 入口 | 统一方式 |
| --- | --- |
| 更新、资源目录、在线文档、环境下载、Redis 运行时 | `systemnetwork.DefaultClient` |
| GitHub 登录、AI、Agent Webhook、机器人 NPM 元数据、媒体代理 | 动态全局 HTTP 客户端 |
| 系统插件宿主下载与能力请求 | 宿主网络客户端；能力上下文只返回当前版本配置 |
| DSH SDK 兼容接口的 DeepSeek 请求与流式响应 | 受令牌保护的回环 bridge → 宿主网络客户端；不把 AI 凭据交给镜像 |
| DSH 官方 Web 版 | 页面使用内置浏览器 HTTP 代理；模型请求由官方运行时及其网络配置负责 |
| 手机 APK 浏览器下载 | 固定目标的认证宿主下载接口，不交给外部浏览器直接联网 |
| 项目创建、依赖安装、受管工具安装、Agent 包命令 | 命令级环境／参数适配，退出时关闭临时网络通道 |
| Git HTTPS 克隆、拉取、推送 | 覆盖命令级代理和 URL 专属代理，保留认证；停用独立镜像和 insteadOf 选路 |
| npm／Yarn／pnpm／npx、pip、pyenv、NVM | 原始源或已检测镜像；清理继承代理，不永久修改项目配置 |
| apt／dnf／yum、受控 sudo | 命令级代理参数与受限网络环境继承；不修改系统源文件 |
| 数据窗口远程 Redis、MySQL、PostgreSQL | 统一 TCP Dialer；数据库驱动负责自己的 TLS |
| 本地服务、健康检查、CLI 回环控制 | 明确禁用外部代理和外部重定向 |

项目锁文件或用户明确指定的第三方依赖 URL 仍属于依赖内容，不会永久改写。包管理器执行第三方安装脚本不能等同于 OS 级流量拦截；任意机器人进程、用户终端命令和外部浏览器站点不接管。

### 命令兼容边界

- 代理模式的 Git SSH 远端明确要求改用 HTTPS，不会悄悄绕过代理。
- WinGet 自动／直连使用单次 `--no-proxy`。当前安全通道要求认证，WinGet 代理模式明确阻止并提示使用受管下载／离线安装；不修改 WinGet 全局设置。命令参数与认证限制参考 [Microsoft 文档](https://learn.microsoft.com/en-us/windows/package-manager/winget/install) 和 [WinGet 代理设计](https://github.com/microsoft/winget-cli/blob/master/doc/specs/%23190%20-%20Proxy%20Support.md)。
- Chocolatey 使用命令级本地通道及临时认证，不传递外部代理密码，参数参考 [Chocolatey install](https://docs.chocolatey.org/en-us/choco/commands/install/)。
- 不支持这些命令参数的旧版外部工具应报错升级，不静默重试直连。

## 回归

覆盖模式互斥、迁移与备份、同地址不同认证、修订冲突、脱敏、不记录请求体、异步草稿、缓存与并发、失败冷却、私有请求保护、HTTP/HTTPS/SOCKS5、代理失败与超时、重定向快照、回环隔离、数据库 TCP 及 DSH bridge。

执行 Go 全量测试、网络及相关模块竞态测试、Windows 测试交叉编译、Linux/Windows 构建、前端 lint/build 和独立端口完整 Playwright。真实 Windows 安装器和需要外部账户的服务仍需目标平台集成验证；交叉编译不等于实机验收。

## 系统依赖源管理

[English](en/cli.md#system-dependency-sources)

ALemonX 把依赖源当作系统配置事务，而不是下载加速开关。当前 MVP 全平台只读：可以检查镜像元数据、审计备份和清理 ALemonX 遗留文件，但不会自动追加、切换或恢复系统仓库。

### DNF/YUM：不再追加 BaseOS/AppStream

CentOS Stream 的 BaseOS 和 AppStream 是同一套系统包集合。把一个镜像以新的仓库 ID（例如 `alemonx-baseos`）追加并启用，会让 DNF 同时使用系统原仓库和镜像仓库来求解依赖；两者元数据并非完全同步时，可能出现同一软件包的不同构建互相冲突，例如 Cockpit 组件。

因此，DNF/YUM 当前只提供只读元数据预检，并隔离旧版追加仓库模式。若系统已有 `/etc/yum.repos.d/alemonx-mirror.repo`，界面会在确认后备份并删除该带有 ALemonX 所有权标记的文件；不会修改任何发行版自带的仓库文件。同名但不带标记的文件会被拒绝删除。不要用 `--allowerasing`、`--nobest` 或 `--skip-broken` 掩盖由该旧模式产生的冲突。

后续若重新开放 DNF/YUM 写入，必须采用完整替换事务：只识别并修改确认为 CentOS Stream 官方仓库的现有条目，保留原仓库 ID、`gpgkey`、`enabled`、模块及第三方仓库；逐文件原样备份，索引刷新失败即还原。无法精确识别的系统保持只读。

### APT 与其他平台

APT 旧版 drop-in 与其他平台的自动写入入口均已停用。若存在带 ALemonX 所有权标记的固定遗留文件，用户可以确认后将其备份并移除；备份仅供审计，MVP 不提供恢复写入，以免重新启用不兼容仓库。

### 运维建议

- 在公开网络暴露工作台前开启认证并限制管理端访问。
- 镜像预检只表示元数据可访问，不表示该镜像已被系统采用。
- 出现依赖冲突时，优先移除 ALemonX 遗留管理文件，再分析已有第三方仓库和发行版仓库状态。
