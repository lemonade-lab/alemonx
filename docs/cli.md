# ALemonX 命令行

[English](en/cli.md) · [文档导航](README.md)

## 安装

按[首页安装命令](../README.md#一行安装)执行，或直接下载解压。安装后重开终端。找不到 `alx` 时，检查 `PATH` 是否包含 `~/.local/bin`（类 Unix）或 `%LOCALAPPDATA%\Programs\ALemonX`（Windows）。

服务器无法直连 GitHub 时，脚本会自动依次尝试 `ghfast.top`、`ghproxy.net` 和 `gh-proxy.com`。国内用户可设置 `ALX_PREFER_MIRROR=1` 让镜像源优先于官方源，并可通过镜像取得脚本本身：

```sh
curl -fsSL https://ghfast.top/https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.sh | ALX_PREFER_MIRROR=1 sh
```

```powershell
$env:ALX_PREFER_MIRROR='1'; irm https://ghfast.top/https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.ps1 | iex
```

也可设置 HTTPS 的 `ALX_DOWNLOAD_BASE` 指向自建镜像；内置下载源会在它失败后继续尝试。

## 启动与排障

默认监听 `0.0.0.0:17390`，关闭认证时，能访问端口的人都可按本机信任模式操作。仅本机使用时绑定回环地址。远程使用前先开启认证、限制来源 IP，并使用 HTTPS。`ALX_DEPLOYMENT=production` 允许未开启认证的工作台启动。此时事件接口将未登录请求视为只读访客，忽略请求头中的操作人和角色。

系统权限操作默认开启（`ALX_PRIVILEGED_MODE=enabled`）。设为 `disabled` 可关闭。选择 `local` 时必须显式监听 `127.0.0.1` 或 `::1`。

```sh
alx --host 127.0.0.1 --port 17390
alx open
alx status
alx health
alx doctor
alx logs --lines 200 --follow
```

`alx health --port 17390` 只检查本机 `127.0.0.1` 的 `/healthz`，可用于确认服务是否已恢复。`alx doctor` 额外汇总后台服务、HTTP 健康、Node.js 与 Git 的环境状态。

`alx logs` 读取托管服务日志：macOS 读取 `~/Library/Logs/alx.log`，Linux 读取 `journalctl --user -u alx.service`，Windows 读取 `%LOCALAPPDATA%\\alx\\alx.log`。前台直接运行时日志只在启动它的终端内；FreeBSD 请使用其系统服务管理器的日志工具。

## 认证与恢复

使用 `--password-stdin` 从标准输入依次提供两次密码，请通过受保护的输入流传入，避免密码出现在命令历史和进程参数中。

```sh
alx auth status
alx auth enable --account admin --password-stdin
```

在「设置 → 认证」修改自己的密码。超级管理员在「设置 → 账户」重置普通账户密码。两种操作都会使对应账户的旧会话失效，保留 GitHub 绑定。

**仅在忘记超级管理员密码且已开启认证时执行。** 恢复会撤销旧会话、禁用其他超级管理员，保留普通账户与工作台数据。Docker 部署只执行容器内命令，确保修改正在使用的认证文件。

```sh
# 原生安装
alx auth reset-super-admin --account admin --password-stdin --yes

# Docker Compose
docker compose exec -T alx /app/alx auth status
docker compose exec -T alx /app/alx auth reset-super-admin --account admin --password-stdin --yes
```

开启认证后，已登录账户可以使用工作台，超级管理员负责账户管理及 MCP 服务启停。

## 工作区与后台服务

工作区默认取 `ALX_WORKSPACE` 环境变量，其次取 `ALEMONJS_SETUP_ROOTS` 中第一个可写目录，最后回退到 `<运行目录>/workspace`；`--workspace` 优先级最高。模板存放在 `<workspace>/templates`，新建机器人默认落在 `<workspace>/bots`，内置 Yarn 物化到 `<workspace>/packages/yarn`；PM2 不随包嵌入，首次需要时用内置 Yarn 安装到 `<workspace>/packages/pm2`（位置固定）。系统插件只安装到 `<workspace>/plugins`，插件的默认可恢复数据目录为 `<workspace>/store/<插件 ID>`。

```sh
alx install --host 127.0.0.1 --port 17390 --workspace /path/to/workspace
alx start
alx restart
alx stop
alx uninstall --yes
```

安装会以当前程序和解析出的工作区覆盖服务注册，程序仍在原位置。移动程序后，在新位置重新安装服务，或用 `alx start` 自动重新注册。用 `alx status` 核对路径。卸载只移除服务和自启项，保留账户与项目。

`alx install` 也支持 `--host`，安装的后台服务会按同样的地址监听；`--redis-port` 与 `--redis-off` 会持久化到 Redis 配置（`alx-redis.json`），设置页可随时重新调整。

`alx install` 默认开启**开机自启**：注册的服务会在登录/开机后启动，并在 macOS/Linux 上于异常退出后自动拉起。Linux 上安装时默认会尝试开启**无登录运行**（linger），让服务在用户未登录时、系统重启后也持续运行；若权限不足，安装会提示，可在设置 → 服务 → 保活与开机恢复中稍后启用。等效的管理员命令为：

```sh
loginctl enable-linger "$(id -un)"
```

## 机器人进程

机器人生产运行应使用 PM2。ALemonX 在启动、重启或 reload 成功后会执行 `pm2 save` 保存恢复清单；首次部署仍需由服务器管理员按 PM2 输出完成一次 `pm2 startup` 注册，避免在主机重启后丢失 PM2 守护进程。

新生成的 PM2 配置在应用环境中设置 `LOG_FILE: 'false'`，由 PM2 保存 stdout 和 stderr，并为输出添加带时区的时间戳，供历史查询使用。需要同时保留 AlemonJS 的项目日志时，将 PM2 环境变量设为 `LOG_FILE=true`。已有项目可在确认 PM2 日志轮转和现有采集需求后，将该值设为 `false`，并在下次应用配置时生效。

PM2 应用名使用**稳定的项目身份**：机器人根目录的 `.alemonx-id` 与 `package.json` 名称共同决定，移动或改名目录不会改变身份；存量项目没有该文件时沿用旧路径摘要名，直到配置被重写（重写时工作台会自动清理旧 PM2 登记）。生成的 `pm2.config.cjs` 使用 `cwd: __dirname`（配置随目录自定位）并内置重启退避字段。

生成的 start/stop 脚本直接调用 `pm2`（不再经过 npx），避免 npm 解析项目 `.npmrc` 并把异常配置值打印进日志；`npm run`/`yarn run` 会自动把项目 `node_modules/.bin` 加入 PATH。

如果移动机器人目录后仍看到指向旧路径的 `MODULE_NOT_FOUND`（如 `Cannot find module '.../pm2/lib/ProcessContainerFork.js'`），说明 PM2 守护进程里还保留着旧登记。从工作台重新启动一次会自动清理（登记路径已不存在且应用名匹配的旧应用），或手动执行 `pm2 delete <旧应用名>` 后再启动。

## 其他命令

- Redis：`alx redis status` / `alx redis start` / `alx redis stop` / `alx redis restart` · [启动与迁移](data-management.md#应用私有-redis-运行时)
- 系统插件：`alx plugin list` · [安装与版本管理](plugin-development.md)
- `alx mcp` · [MCP](mcp.md)
- `alx version` / `alx update` · [Docker](docker.md)
