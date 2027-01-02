# Docker Deployment

> 中文版：[../docker.md](../docker.md)。

The ALemonX Docker image bundles the workbench plus Node.js, Corepack, Git, and SSH clients, and can manage AlemonJS projects mounted at `/app/workspace` inside the container. It does not mount the Docker socket and never receives host sudo or desktop permissions.

Deploy a [release](../../README.en.md) with Compose. Keep the host port firewalled until you create the first administrator account.

## Quick start

```sh
mkdir alx-docker && cd alx-docker
curl -fsSLO https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/docker-install.sh
sh docker-install.sh up
```

The script downloads `docker-compose.yml` and `.env.example`, copies them, and generates an editable `.env`. After the first start, open `http://localhost:17390` and create the administrator account from the setup guide.

Users in mainland China can fetch the deployment script through a mirror by prefixing `raw.githubusercontent.com` accordingly, e.g. `https://ghfast.top/https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/docker-install.sh`. The script supports `ALX_RAW_BASE` for mirror sources:

```sh
ALX_RAW_BASE=https://ghfast.top/https://raw.githubusercontent.com/lemonade-lab/alemonx/main sh docker-install.sh up
```

Without the network script, use the repository files directly:

```sh
cp .env.example .env
mkdir data workspace
docker compose up -d
```

The container's `/app` directory is separate from the persistent `/app/workspace` mount. When creating a robot project with "current directory" selected, the program automatically saves into the writable `ALEMONJS_SETUP_ROOTS` (Docker defaults it to the mounted `/app/workspace`), so projects always live in the host-persisted workspace.

## Configuration and data

| Variable | Default | Purpose |
| --- | --- | --- |
| `ALX_IMAGE` | `ccr.ccs.tencentyun.com/ningmengchongshui/alemonx:latest` | Default Tencent Cloud image; use `alemonx:local` for local builds. |
| `ALX_PORT` | `17390` | Port exposed to the host. |
| `ALX_CONTAINER_NAME` | `alx` | Container name shown by `docker ps`; customize for multi-instance deployments. |
| `ALX_DEPLOYMENT` | `production` | Startup continues if authentication is off. Unauthenticated event requests receive the viewer role. |
| `ALX_PRIVILEGED_MODE` | `enabled` | Controls system operations inside the container. Use `disabled` to turn them off. The default Compose listener binds all interfaces, so `local` fails at startup. |

## Operations and backups

```sh
sh docker-install.sh status
sh docker-install.sh logs
sh docker-install.sh restart
sh docker-install.sh down
```

Run `sh docker-install.sh restart` on the host to pull the image and recreate the container. Use `pull` alone to download it for later.

| Host directory | Container path | Contents |
| --- | --- | --- |
| `./data` | `/root` | Workbench state: accounts, config, SQLite, download caches |
| `./workspace` | `/app/workspace` | Unified workspace: templates, robots, bundled tools, system plugins |

Back up both directories before an upgrade, including any external bot folders. Keep both mounts when recreating the container. `docker compose down` leaves the two bind mounts on disk. Never use `privileged` or mount `/var/run/docker.sock` for routine deployment.

Yarn Classic caches packages in `/root/cache/yarn`. Keep the same `./data` mount when replacing a container to reuse this cache. The old `/app/.yarn_cache` directory is not migrated automatically. Native modules may still need separate downloads or compilation.

The unified workspace inside the container is `/app/workspace`: on first start the embedded templates are materialized into its `templates/` directory (editable and persisted on the host under `./workspace`), and new robots land in `bots/` by default. The built-in Yarn is materialized into `packages/yarn`; The Docker image provides `/usr/local/bin/pm2`.

Do not switch the container to privileged for convenience, and do not mount `/var/run/docker.sock`. `docker compose down` does not delete `./data` or `./workspace`; only deleting these directories manually removes the data.

For an MCP stdio connection, run `docker compose exec -T alx /app/alx mcp`; to restrict which projects it can manage, set `MCP_ALLOWED_ROOTS=/app/workspace`. [MCP setup](mcp.md)

### Optional DSH Secret

[Secret migration and runtime layout (中文)](../webview-architecture.md#dsh-工作区目录与迁移)

The workbench starts without a DSH key. To enable DSH, obtain `docker-compose.dsh.yml` from the same repository version (new installer runs download it automatically). Create a private `secrets/` directory and use an editor to store the key in `secrets/deepseek_api_key`; use directory mode `700` and file mode `600`. Do not put the key in shell commands, `.env`, Git, or the image.

Add `COMPOSE_FILE=docker-compose.yml:docker-compose.dsh.yml` to `.env` on Linux/macOS, then run `docker compose up -d`. Include any other overlays, such as Yunzai, in the same list. `ALX_DSH_SECRET_SOURCE` can override the host file path. The UI shows deployment-managed credentials and does not write the container's keyring. After rotating the file, recreate containers with `docker compose up -d --force-recreate`. Missing or empty credentials disable only DSH. All robots share this Secret by default.

The native release already embeds DSH. Its versioned programs, sessions and events live under `workspace/dsh/`. Preserve both `data/` and `workspace/`, and back up credentials separately. The image defaults to Node 24 LTS; explicitly selected persistent NVM versions remain supported. Python is image-managed and ignores native Python selection records on startup.

## Browser rendering and QQ

The image includes Noto CJK, Emoji, Chromium and the Xvfb libraries for QQ/NapCat. Compose reserves 1 GiB of shared memory. The plugin downloads QQ and handles sign-in. The desktop view is loopback only; open it from an authenticated workbench. The root container uses `--no-sandbox` for Chromium and Electron. Only render trusted pages.

The optional injection overlay below adds `SYS_PTRACE` and relaxes seccomp. Only enable it on hosts that need it.

```sh
docker compose -f docker-compose.yml -f docker-compose.snowluma.yml up -d
```

## Yunzai pre-seeded image

`alemonx-yunzai` layers QQ, Finder (its current upstream release only ships a Linux amd64 asset), LoadYunzai, TRSS-Yunzai, Miao, Genshin, and Guoba over the base ALemonX image. QQ and Finder use ALX's formal Release installation and verification flow; the Yunzai-related repositories retain their `.git` directories for in-workspace updates. On first start it copies the seed into the persistent `workspace/` directory without overwriting an existing bot, plugin configuration, or QQ login state.

Run **Docker alemonx Yunzai push** separately. Set `base_image_ref` to the full application image reference, including its tag or digest. The workflow publishes `alemonx-yunzai` with the workflow commit SHA and `latest`.

```sh
make docker-yunzai-build
ALX_YUNZAI_IMAGE=alemonx-yunzai:local docker compose -f docker-compose.yml -f docker-compose.yunzai.yml up -d
```

```sh
make docker-yunzai-buildx
ALX_YUNZAI_VERSION=v1.2.3 make docker-yunzai-buildx-push
```

## Building from a native Linux release

The final runtime base must supply Node 24 LTS; the application build fails if an older base is used. Every target architecture runs an SDK initialization and persisted-session recovery check against the final runtime environment, without sending model prompts. Verification tools and temporary state are excluded from the final image.

With the overlay enabled, a missing host Secret file prevents Compose from creating the container. Create the file first or disable the overlay. DSH-only errors apply to empty or unreadable credentials inside an already running container.

```sh
docker login ccr.ccs.tencentyun.com
ALX_BASE_VERSION=20260822 make docker-base-buildx-push
```

```sh
make docker-build
ALX_IMAGE=alemonx:local docker compose up -d
```

The Make and Buildx commands resolve the latest stable GitHub release once for all architectures. Pin a published tag with `ALX_VERSION=v0.3.13 make docker-build` or `make docker-build VERSION=v0.3.13`. For a direct Docker build, use `docker build --build-arg VERSION=v0.3.13 -t alemonx:local .` to avoid stale latest caches.

Local `make docker-build` downloads on the host and caches archives under `~/.cache/alemonx/releases/<version>/<arch>/` by default. Override the cache root with `ALX_RELEASE_CACHE`. Each build checks the cached archive against a fresh official checksum list.

Buildx and GitHub Actions download `alx-linux-amd64.zip` or `alx-linux-arm64.zip`, check the matching release's `SHA256SUMS`, ELF architecture and executable version, and fail on missing or invalid assets. The executable includes the frontend, templates, Yarn and DSH. System PM2 is installed separately. Verification runs without external networking.

To test unpublished code, `make docker-local-dev` builds the local base and application from the checkout and recreates the development container.

## Publishing and build boundary

Run **Docker alemonbase push** to publish `alemonbase` with the workflow commit SHA and `latest`.

Use `build_only` for validation without publishing. The base and app image workflows are separate. Before pushing, verify the registry, namespace, credentials and target version in [Actions](../../.github/workflows/).

```sh
# Validate the application image only
make docker-buildx

# Manually publish the application image
ALX_VERSION=v0.3.13 make docker-buildx-push
```

For native single-platform development, use `make docker-base-build` to create `alemonbase:local`, then run `ALX_RUNTIME_BASE=alemonbase:local make docker-build`.
