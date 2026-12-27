# Docker Deployment

> 中文版：[../docker.md](../docker.md)。

The ALemonX Docker image bundles the workbench plus Node.js, Corepack, Git, and SSH clients, and can manage AlemonJS projects mounted at `/app/workspace` inside the container. It does not mount the Docker socket and never receives host sudo or desktop permissions.

## Quick start

On Linux or macOS:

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

The most common `.env` variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `ALX_IMAGE` | `ccr.ccs.tencentyun.com/ningmengchongshui/alemonx:latest` | Default Tencent Cloud image; use `alemonx:local` for local builds. |
| `ALX_PORT` | `17390` | Port exposed to the host. |
| `ALX_CONTAINER_NAME` | `alx` | Container name shown by `docker ps`; customize for multi-instance deployments. |
| `ALX_DEPLOYMENT` | `production` | Production mode: missing SQLite or local auth only prints reminders and does not block startup; an admin can be created from the setup guide. |

Runtime data is not kept in a named volume but in host directories next to the compose file:

| Host directory | Container path | Contents |
| --- | --- | --- |
| `./data` | `/data` | Workbench state: accounts, config, SQLite, download caches |
| `./workspace` | `/app/workspace` | Unified workspace: templates, robots, bundled tools, system plugins |

The unified workspace inside the container is `/app/workspace`: on first start the embedded templates are materialized into its `templates/` directory (editable and persisted on the host under `./workspace`), and new robots land in `bots/` by default. The built-in Yarn is materialized into `packages/yarn`; The Docker image provides `/usr/local/bin/pm2`. The workbench prefers an installed PM2 in the robot directory. System plugins installed from the workbench or `alx plugin install` are written only to `plugins/`; the image-level `/app/plugins` directory is consulted only for compatibility and has lower priority than workspace plugins. Every system plugin receives a persistent default data directory at `store/<plugin ID>/`, which survives container replacement; for example, the QQ plugin should save downloaded components, sessions, and configuration in `store/alemonx-qq/`.

The container runs as root, so the mounted directories work out of the box without any `chown`/`chmod` on the host. On macOS, the only host-side requirement is letting Docker Desktop access the deployment directory (System Settings → Privacy & Security → Files and Folders, and Docker Desktop → Settings → Resources → File sharing).

Do not switch the container to privileged for convenience, and do not mount `/var/run/docker.sock`. `docker compose down` does not delete `./data` or `./workspace`; only deleting these directories manually removes the data.

## Daily operations

### Optional DSH Secret

The workbench starts without a DSH key. To enable DSH, obtain `docker-compose.dsh.yml` from the same repository version (new installer runs download it automatically). Create a private `secrets/` directory and use an editor to store the key in `secrets/deepseek_api_key`; use directory mode `700` and file mode `600`. Do not put the key in shell commands, `.env`, Git, or the image.

Add `COMPOSE_FILE=docker-compose.yml:docker-compose.dsh.yml` to `.env` on Linux/macOS, then run `docker compose up -d`. Include any other overlays, such as Yunzai, in the same list. `ALX_DSH_SECRET_SOURCE` can override the host file path. The UI shows deployment-managed credentials and does not write the container's keyring. After rotating the file, recreate containers with `docker compose up -d --force-recreate`. Missing or empty credentials disable only DSH. All robots share this Secret by default.

The native release already embeds DSH. Its versioned programs, sessions and events live under `workspace/dsh/`. Preserve both `data/` and `workspace/`, and back up credentials separately. The image defaults to Node 24 LTS; explicitly selected persistent NVM versions remain supported. Python is image-managed and ignores native Python selection records on startup.

With the overlay enabled, a missing host Secret file prevents Compose from creating the container. Create the file first or disable the overlay. DSH-only errors apply to empty or unreadable credentials inside an already running container.

```sh
sh docker-install.sh status
sh docker-install.sh logs
sh docker-install.sh pull
sh docker-install.sh restart
sh docker-install.sh down
```

Update the image with `pull` followed by `restart`; do not run `alx update` inside the container. Self-update inside a container cannot safely replace the read-only image layer.

For an MCP stdio connection, run `docker compose exec -T alx /app/alx mcp`; to restrict which projects it can manage, set `MCP_ALLOWED_ROOTS=/app/workspace`.

## Building from a native Linux release

The final runtime base must supply Node 24 LTS; the application build fails if an older base is used. Every target architecture runs an SDK initialization and persisted-session recovery check against the final runtime environment, without sending model prompts. Verification tools and temporary state are excluded from the final image.

For the first build, or whenever Debian security updates, Chromium, or the QQ/NapCat system dependencies should be refreshed, manually publish `alemonbase` from the local Builder first:

```sh
docker login ccr.ccs.tencentyun.com
ALX_BASE_VERSION=20260822 make docker-base-buildx-push
```

Routine ALemonX builds reuse Tencent Cloud's `alemonbase` layer and do not run `apt-get update` or `apt-get upgrade` again:

```sh
make docker-build
ALX_IMAGE=alemonx:local docker compose up -d
```

The Make and Buildx commands resolve the latest stable GitHub release once for all architectures. Pin a published tag with `ALX_VERSION=v0.3.13 make docker-build` or `make docker-build VERSION=v0.3.13`. For a direct Docker build, use `docker build --build-arg VERSION=v0.3.13 -t alemonx:local .` to avoid stale latest caches.

Local `make docker-build` downloads on the host and caches archives under `~/.cache/alemonx/releases/<version>/<arch>/` by default. Override the cache root with `ALX_RELEASE_CACHE`. Each build checks the cached archive against a fresh official checksum list.

Buildx and GitHub Actions download `alx-linux-amd64.zip` or `alx-linux-arm64.zip`, check the matching release's `SHA256SUMS`, ELF architecture and executable version, and fail on missing or invalid assets. The executable includes the frontend, templates, Yarn and DSH. System PM2 is installed separately. Verification runs without external networking.

To test unpublished code, `make docker-local-dev` builds the local base and application from the checkout and recreates the development container.

The image ships Noto CJK and Emoji fonts plus **Chromium**, so Chinese text and emoji render correctly in robot image messages (jsxp) and browser automation with Puppeteer/Playwright works out of the box (no manual download). The container runs as root, so browser and QQ/NapCat Electron launches need `--no-sandbox`; the QQ plugin adds it automatically. The image size grows noticeably (Chromium adds roughly 500 MB).

It also preinstalls the Linux runtime required by QQ/NapCat: Xvfb, XKB, GTK/NSS/GBM, audio, CUPS, and X11 libraries. Compose reserves 1 GiB for `/dev/shm`, avoiding the small Docker default that can crash Electron renderers. Installing the QQ plugin therefore does not need the privileged “prepare QQ login runtime” action; the plugin still downloads QQ/NapCat and starts its isolated Xvfb display and login flow.

## Yunzai pre-seeded image

`alemonx-yunzai` layers QQ, Finder (its current upstream release only ships a Linux amd64 asset), LoadYunzai, TRSS-Yunzai, Miao, Genshin, and Guoba over the base ALemonX image. QQ and Finder use ALX's formal Release installation and verification flow; the Yunzai-related repositories retain their `.git` directories for in-workspace updates. On first start it copies the seed into the persistent `workspace/` directory without overwriting an existing bot, plugin configuration, or QQ login state.

Select `publish_yunzai` when running the **Docker alemonx push** workflow to publish the pre-seeded image alongside the application image. The Yunzai build uses the application image pushed by that run. It publishes the same version and `latest` tags to `<image_name>-yunzai` in the same namespace. The Tencent Cloud account needs push access to both image repositories.

Build and run it locally:

```sh
make docker-yunzai-build
ALX_YUNZAI_IMAGE=alemonx-yunzai:local docker compose -f docker-compose.yml -f docker-compose.yunzai.yml up -d
```

For multi-platform validation or publishing:

```sh
make docker-yunzai-buildx
ALX_YUNZAI_VERSION=v1.2.3 make docker-yunzai-buildx-push
```

## Publishing and build boundary

The application image can be released manually through the GitHub Actions **Docker alemonx push** workflow. On the repository's **Actions** page, choose the workflow and select **Run workflow**, then enter the Tencent Cloud TCR/CCR registry domain, namespace, image repository, login username, and password or access token. The form defaults to the current Tencent Cloud registry and also accepts a custom Tencent Cloud registry domain. The workflow masks the password in logs; however, GitHub Actions manual forms have no password field type, so it may be retained in workflow-run metadata. Use it only in trusted repositories. The workflow builds for `linux/amd64` and `linux/arm64` and publishes `latest` plus the supplied `version` tag. An empty `version` selects the latest stable release. Publish the binaries and checksum list before building the image.

The base image can be released manually through the **发布腾讯云 alemonbase 镜像** workflow. Provide a version tag (for example, `20260901`) and the workflow publishes both that version and `latest`; the application-image workflow should use that published version or `latest` as its runtime base image.

The base image is still built manually by the local Builder. Once `alemonbase` is published to Tencent Cloud, either GitHub Actions or the isolated Buildx builder can read it and build the multi-platform application image:

```sh
# Validate the application image only
make docker-buildx

# Manually publish the application image
ALX_VERSION=v0.3.13 make docker-buildx-push
```

For native single-platform development, use `make docker-base-build` to create `alemonbase:local`, then run `ALX_RUNTIME_BASE=alemonbase:local make docker-build`.
