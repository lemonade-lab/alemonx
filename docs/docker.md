# Docker 部署

> 本页还有 [English version](en/docker.md)。

ALemonX 的 Docker 镜像包含工作台、Node.js、Corepack、Git 与 SSH 客户端，可管理挂载到容器内 `/app/workspace` 的 AlemonJS 项目。它不挂载 Docker socket，也不会获得宿主机 sudo 或桌面权限。

用 Compose 部署发布版。先限制宿主机端口的访问来源，再按引导创建管理员账户。

## 快速启动

```sh
mkdir alx-docker && cd alx-docker
curl -fsSLO https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/docker-install.sh
sh docker-install.sh up
```

脚本会下载 `docker-compose.yml` 和 `.env.example`，复制后生成可编辑的 `.env`。首次启动后打开 `http://localhost:17390`，按引导创建管理员账户。

国内用户可通过镜像获取部署脚本：把命令中的 `raw.githubusercontent.com` 前缀替换为镜像即可，例如 `https://ghfast.top/https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/docker-install.sh`。脚本支持 `ALX_RAW_BASE` 指向镜像源，例如：

```sh
ALX_RAW_BASE=https://ghfast.top/https://raw.githubusercontent.com/lemonade-lab/alemonx/main sh docker-install.sh up
```

没有网络脚本时，也可直接使用仓库文件：

```sh
cp .env.example .env
mkdir data workspace
docker compose up -d
```

容器内程序运行目录 `/app` 与持久工作区 `/app/workspace` 分开；创建机器人项目时即使选择了“当前目录”，程序也会自动保存到可写的 `ALEMONJS_SETUP_ROOTS`（Docker 默认指向挂载的 `/app/workspace`），因此项目始终位于宿主机持久化的工作区中。

## 配置与数据

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `ALX_IMAGE` | `ccr.ccs.tencentyun.com/ningmengchongshui/alemonx:latest` | 腾讯云默认镜像；本地构建使用 `alemonx:local`。 |
| `ALX_PORT` | `17390` | 工作台暴露到宿主机的端口。 |
| `ALX_CONTAINER_NAME` | `alx` | 容器名（`docker ps` 显示），多实例部署时自定义。 |
| `ALX_DEPLOYMENT` | `production` | 未开启认证时仍可启动，事件接口按访客权限处理未登录请求。 |
| `ALX_PRIVILEGED_MODE` | `enabled` | 控制容器内的系统权限操作，可设为 `disabled` 关闭。默认 Compose 监听所有网卡，设为 `local` 会启动失败。 |

## 日常操作与备份

```sh
sh docker-install.sh status
sh docker-install.sh logs
sh docker-install.sh restart
sh docker-install.sh down
```

在宿主机运行 `sh docker-install.sh restart` 会拉取镜像并强制重建容器。只需预下载镜像时使用 `pull`。

| 宿主目录 | 容器路径 | 内容 |
| --- | --- | --- |
| `./data` | `/root` | 工作台状态：账户、配置、SQLite、下载缓存 |
| `./workspace` | `/app/workspace` | 统一工作区：模板、机器人、内置工具、系统插件及 QQ 动态运行文件 |

升级前备份表中两个目录和额外挂载的项目。重建时复用相同挂载目录，`docker compose down` 会保留这些宿主机文件。日常部署不要启用 `privileged` 或挂载 `/var/run/docker.sock`。

Yarn Classic 的默认缓存目录是 `/root/cache/yarn`，对应宿主机的 `./data/cache/yarn`。更新镜像时保留同一个 `./data` 挂载，即可复用已下载的依赖。旧镜像的 `/app/.yarn_cache` 不会自动迁移。原生模块仍可能需要单独下载或编译。

容器内统一工作区为 `/app/workspace`：首次启动会把内嵌模板物化到其中的 `templates/`（可编辑，持久保存在宿主机 `./workspace`），新建机器人默认落在 `bots/`。内置 Yarn 物化到 `packages/yarn`；Docker 镜像提供 `/usr/local/bin/pm2`，工作台优先使用机器人目录中已安装的 PM2。

macOS（Docker Desktop）上唯一的宿主侧要求是让 Docker Desktop 能访问部署目录：先在“系统设置 → 隐私与安全 → 文件与文件夹”（必要时“完全磁盘访问”）中允许 Docker Desktop，并在 Docker Desktop 的 “Settings → Resources → File sharing” 中包含部署目录；若目录位于“桌面/文稿”等受保护位置仍无法挂载，把目录移到普通位置（如 `~/alx-docker`）即可。

MCP 的 stdio 连接可通过 `docker compose exec -T alx /app/alx mcp` 启动；如需限制它能访问的项目，设置 `MCP_ALLOWED_ROOTS=/app/workspace`。 [连接 MCP](mcp.md)

### 可选：启用 DSH

[密钥迁移和目录布局](webview-architecture.md#dsh-工作区目录与迁移)

1. 新安装脚本会同时下载 `docker-compose.dsh.yml`。旧部署可从同一仓库版本补齐该文件。
2. 创建权限受限的 `secrets/` 目录，用编辑器将 Key 写入 `secrets/deepseek_api_key`，建议目录权限 `700`、文件权限 `600`。不要把 Key 填入命令行或 `.env`。
3. 在 `.env` 中添加 `COMPOSE_FILE=docker-compose.yml:docker-compose.dsh.yml`，然后运行 `docker compose up -d`。如还使用 Yunzai 等覆盖文件，将其一并追加到 `COMPOSE_FILE`。

可用 `ALX_DSH_SECRET_SOURCE` 指定其他宿主机密钥文件路径。打开 DSH 页的“Web 版”后，在官方界面配置模型并使用；Secret 通过启动环境提供，官方凭据机制将它标记为只读，不能通过网页覆盖。密钥缺失或为空时只禁用 DSH；更新密钥文件后使用 `docker compose up -d --force-recreate`，避免旧容器仍挂载旧文件。所有机器人默认共用此 Secret。

注意：启用覆盖文件后，若宿主机 Secret 文件不存在，Docker Compose 会拒绝创建容器。应先创建文件，或暂时移除该覆盖文件。上述“只禁用 DSH”指已启动容器中 Secret 为空或无法读取的情形。

## 浏览器渲染与 QQ

镜像提供 Noto 中日韩字体、Emoji、Chromium 和 QQ/NapCat 所需的 Xvfb 等依赖，Compose 分配 1 GiB 共享内存。QQ 客户端下载和登录由插件处理。仅从已登录工作台访问容器内的桌面入口。容器以 root 运行，Chromium 和 Electron 使用 `--no-sandbox` 时只渲染可信内容。

下方可选覆盖文件允许注入 QQ 进程，将增加 `SYS_PTRACE` 并放宽 seccomp。仅在确实需要时启用。

```sh
docker compose -f docker-compose.yml -f docker-compose.snowluma.yml up -d
```

## Yunzai 预置版

`alemonx-yunzai` 在基础 ALemonX 镜像上预置 QQ、Finder（当前上游仅提供 Linux amd64 安装包）、LoadYunzai、TRSS-Yunzai、Miao、Genshin 与锅巴。QQ/Finder 必须通过 ALX 的正式 Release 安装流程下载和校验；Yunzai 相关仓库则保留 `.git`，可在工作区内自行更新。首次启动会把这些文件复制到持久化的 `workspace/`，而不会覆盖已有机器人、插件配置或 QQ 登录状态。

单独运行 **Docker alemonx Yunzai push**，在 `base_image_ref` 填写带标签或摘要的完整应用镜像地址。工作流将预置版发布到 `alemonx-yunzai`，同时使用本次运行的 Git 提交 SHA 和 `latest` 作为标签。

```sh
make docker-yunzai-build
ALX_YUNZAI_IMAGE=alemonx-yunzai:local docker compose -f docker-compose.yml -f docker-compose.yunzai.yml up -d
```

```sh
make docker-yunzai-buildx
ALX_YUNZAI_VERSION=v1.2.3 make docker-yunzai-buildx-push
```

## 从 Linux 原生发行包构建

首次构建或需要刷新 Debian 安全更新、Chromium、QQ/NapCat 系统依赖时，先由本机 Builder 手动发布 `alemonbase`。`Dockerfile.base` 基于 Debian 并安装 Node 24 LTS；应用构建会校验最终基础镜像的 Node 版本。必须执行带 `push` 的命令，普通的 `make docker-base-buildx` 只验证，不会更新腾讯云镜像：

镜像使用 Node 24 LTS，仍允许用户显式使用持久化 NVM 版本；Python 则固定由镜像提供，容器启动不会恢复本机 Python 选择记录。

```sh
docker login ccr.ccs.tencentyun.com
ALX_BASE_VERSION=20260822 make docker-base-buildx-push
```

```sh
make docker-build
ALX_IMAGE=alemonx:local docker compose up -d
```

默认执行 `make docker-build` 时，脚本先解析 GitHub 最新正式 Release。指定版本可用 `ALX_VERSION=v0.3.13 make docker-build` 或 `make docker-build VERSION=v0.3.13`。多架构构建也只解析一次版本。直接运行 Docker 时，建议用 `docker build --build-arg VERSION=v0.3.13 -t alemonx:local .` 固定版本，避免复用旧的 latest 构建缓存。

本地 `make docker-build` 由宿主机下载，默认缓存在 `~/.cache/alemonx/releases/<版本>/<架构>/`，可设置 `ALX_RELEASE_CACHE` 更改缓存根目录。每次构建都会重新获取官方校验清单，校验通过就复用本地压缩包。

Buildx 和 GitHub Actions 在多架构构建中共用一份版本号和校验清单，再按架构下载 `alx-linux-amd64.zip` 或 `alx-linux-arm64.zip`，核对同一 Release 的 `SHA256SUMS`、ELF 架构与程序版本。缺包或校验失败时构建终止。应用镜像直接使用 ZIP 中的 `alx`，不重新编译 Go、前端或 DSH。现有基础镜像所需的 Node.js 兼容配置和系统级 PM2 位于应用程序之前的镜像层，仅更换原生版本时可复用这些层。每个架构在断开外网的验证阶段启动工作台、初始化 DSH、创建会话并重启验证恢复。验证工具和临时数据不进入最终镜像。

需要验证尚未发布的源码时，使用 `make docker-local-dev`。该命令会构建本机基础镜像和当前工作树的应用，并重建本地开发容器。

## 发布与构建边界

运行 **Docker alemonbase push** 发布 `alemonbase`，工作流自动使用本次运行的 Git 提交 SHA 和 `latest` 作为标签。

优先使用仓库 Secrets，手填的凭据可能保留在工作流运行记录中。勾选 `build_only` 可只验证镜像。基础镜像与应用镜像分别发布，推送前在 [Actions](../.github/workflows/) 核对仓库、命名空间、凭据和目标版本。

```sh
# 仅验证应用镜像
make docker-buildx

# 手动推送应用镜像
ALX_VERSION=v0.3.13 make docker-buildx-push
```

仅需本机单架构开发时，可运行 `make docker-base-build`，它生成 `alemonbase:local`；再以 `ALX_RUNTIME_BASE=alemonbase:local make docker-build` 使用它。
