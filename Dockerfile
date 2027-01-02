# Runtime system dependencies are maintained in a separately released image.
ARG ALX_RUNTIME_BASE=ccr.ccs.tencentyun.com/ningmengchongshui/alemonbase:latest

# BuildKit skips all source stages unless docker-local-dev explicitly opts in.
ARG ALX_BINARY_SOURCE=release
ARG ALX_TOOLS_PLATFORM=$BUILDPLATFORM

FROM ${ALX_RUNTIME_BASE} AS pm2
WORKDIR /out/pm2
COPY internal/cli/resources/packages/pm2/package.json internal/cli/resources/packages/pm2/package-lock.json ./
RUN --mount=type=cache,id=alx-pm2,target=/root/.npm npm ci --prefer-offline --no-bin-links --ignore-scripts --no-audit --no-fund

# Optional local BuildKit context for already downloaded official ZIP files.
FROM scratch AS release-cache

# Resolve the manifest once before Buildx fans out to the two Linux ZIPs.
# Local single-platform builds may only have the target's base image available.
FROM --platform=$ALX_TOOLS_PLATFORM ${ALX_RUNTIME_BASE} AS release-manifest
ARG VERSION=latest
ARG ALX_SUMS_SHA256
COPY scripts/docker-release.sh /tmp/docker-release.sh
RUN --mount=type=bind,from=release-cache,target=/downloads \
    sh /tmp/docker-release.sh manifest "$VERSION" /manifest

FROM release-manifest AS release
ARG TARGETARCH
RUN --mount=type=bind,from=release-cache,target=/downloads \
    sh /tmp/docker-release.sh install "$(cat /manifest/version)" "$TARGETARCH" /out /manifest/SHA256SUMS

# Build-time Node matches the runtime-base contract (Node 24 LTS), checked in the final image.
FROM node:24 AS node-runtime

# 资源准备阶段 - 安装内置 Yarn
FROM node-runtime AS yarn-runtime
WORKDIR /out
COPY internal/cli/resources/packages/yarn/package.json internal/cli/resources/packages/yarn/package-lock.json ./yarn/
RUN cd yarn && npm ci --no-bin-links --ignore-scripts --no-audit --no-fund

# DSH is an application-owned sidecar, never a user-global installation. The
# lockfile is copied separately so changes to Go or the frontend do not bust
# the expensive Harness dependency layer.
FROM node-runtime AS dsh-runtime
WORKDIR /out/dsh
COPY internal/cli/resources/packages/dsh/package.json internal/cli/resources/packages/dsh/package-lock.json ./
COPY internal/cli/resources/packages/dsh/plugins ./plugins
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY internal/cli/resources/packages/dsh/scripts ./scripts
ARG BUILDPLATFORM
ARG TARGETPLATFORM
ARG DSH_WEB_STARTUP_TIMEOUT_MS
# Keep the target-platform startup check, with more time under emulation.
RUN if [ "$BUILDPLATFORM" != "$TARGETPLATFORM" ]; then \
      export DSH_WEB_STARTUP_TIMEOUT_MS="${DSH_WEB_STARTUP_TIMEOUT_MS:-120000}"; \
    fi && npm run check

# 后端构建阶段
FROM golang:1.24 AS source
WORKDIR /src

# BuildKit automatic platform arguments are global before the first FROM, but
# must be re-declared inside this stage before GOARCH/GOOS can consume them.
# Without these declarations an ARM Docker build silently produced an amd64
# workbench binary, causing platform-aware plugins to download x64 runtimes.
ARG TARGETOS
ARG TARGETARCH
ARG TARGETVARIANT

# 配置 Go 模块代理为国内镜像源
ENV GOPROXY=https://goproxy.cn,https://goproxy.io,direct

# 先复制依赖文件，利用 Docker 缓存
COPY go.mod go.sum ./
RUN go mod download

# 复制源代码和其他资源
COPY . ./
# The workbench is compiled by the machine that invokes Docker (or the CI
# runner) before this build starts. Keeping Vite out of BuildKit avoids the
# virtualized/emulated CPU bottleneck, especially during multi-platform builds.
COPY internal/cli/dist ./internal/cli/dist
COPY --from=yarn-runtime /out/yarn ./internal/cli/resources/packages/yarn
COPY --from=dsh-runtime /out/dsh ./internal/cli/resources/packages/dsh
RUN go run ./scripts/pack-dsh.go

# 打包 go 支持多架构
ARG VERSION=dev

RUN set -eu; \
  GOARM_VALUE=""; \
  if [ "${TARGETARCH}" = "arm" ] && [ -n "${TARGETVARIANT:-}" ]; then \
    GOARM_VALUE="${TARGETVARIANT#v}"; \
  fi; \
  CGO_ENABLED=0 \
  GOOS=${TARGETOS} \
  GOARCH=${TARGETARCH} \
  GOARM=${GOARM_VALUE} \
  go build -trimpath -ldflags "-s -w -X main.Version=${VERSION} -X main.FrontendBuild=${VERSION}" -o /out/alx ./internal/cli

RUN printf '%s\n' "$VERSION" > /out/version

FROM ${ALX_BINARY_SOURCE} AS binary

# 最终运行阶段
FROM ${ALX_RUNTIME_BASE} AS runtime

# Fail early when latest still points to an old or incompatible runtime base.
# alemonbase 内置 Node.js 24 LTS，这里只校验主版本，避免小版本升级打断构建。
RUN test "$(/usr/local/bin/node --version | cut -d. -f1)" = "v24"

# 备份旧版本 Node.js
RUN mv /usr/bin/node /usr/bin/node.v18.bak || true && \
    mv /usr/bin/nodejs /usr/bin/nodejs.v18.bak || true

# 创建软链接指向新版本（假设新版本在 /usr/local/bin/node）
RUN ln -sf /usr/local/bin/node /usr/bin/node && \
    ln -sf /usr/local/bin/node /usr/bin/nodejs

RUN mkdir -p /app /app/plugins /app/workspace /data /root/.ssh

WORKDIR /app
COPY --from=pm2 /out/pm2/node_modules /opt/alx-pm2/node_modules
RUN chmod 755 /opt/alx-pm2/node_modules/pm2/bin/pm2 && \
    ln -sf /opt/alx-pm2/node_modules/pm2/bin/pm2 /usr/local/bin/pm2 && \
    test -x /usr/local/bin/pm2 && \
    /usr/local/bin/node -e 'require("/opt/alx-pm2/node_modules/pm2/lib/API")'

# 授权
# docker-compose 会将持久数据挂载到 /root；启动脚本会在挂载完成后写入
# GitHub、Gitee 的主机指纹，避免 known_hosts 被挂载覆盖。
COPY scripts/docker-entrypoint.sh /usr/local/bin/alx-entrypoint
RUN chmod 755 /usr/local/bin/alx-entrypoint

# Keep the version-specific binary after all reusable runtime layers.
COPY --from=binary /out/alx /app/alx

# 设置环境变量
ENV HOME=/root \
	PATH="/opt/venv/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin" \
	XDG_CONFIG_HOME=/root/config \
    XDG_CACHE_HOME=/root/cache \
    ALX_WORKSPACE=/app/workspace \
    ALEMONJS_SETUP_ROOTS=/app/workspace \
    YARN_CACHE_FOLDER=/root/cache/yarn

EXPOSE 17390
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/alx-entrypoint", "/app/alx"]
CMD ["--host", "0.0.0.0", "--port", "17390"]

# Exercise the actual packaged executable in an isolated workspace, without a model call.
FROM runtime AS runtime-verification
COPY --from=binary /out/version /tmp/expected-version
COPY scripts/verify-docker-runtime.mjs /tmp/verify-docker-runtime.mjs
RUN --network=none node /tmp/verify-docker-runtime.mjs && touch /tmp/passed

FROM runtime AS final
COPY --from=runtime-verification /tmp/passed /app/.dsh-runtime-verified
