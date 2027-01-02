# ALemonX CLI

[中文](../cli.md) · [All docs](../README.md)

## Install

Use the [install commands](../../README.en.md#one-line-install) or extract the binary from Releases. Reopen your terminal after installation. If `alx` is missing, check `PATH` for `~/.local/bin` on Unix or `%LOCALAPPDATA%\Programs\ALemonX` on Windows.

When GitHub is not directly reachable, the script automatically tries `ghfast.top`, `ghproxy.net`, and `gh-proxy.com` in order. Users in mainland China can set `ALX_PREFER_MIRROR=1` so mirror sources are tried before the official source, and can also fetch the script itself through a mirror:

```sh
curl -fsSL https://ghfast.top/https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.sh | ALX_PREFER_MIRROR=1 sh
```

```powershell
$env:ALX_PREFER_MIRROR='1'; irm https://ghfast.top/https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.ps1 | iex
```

You can also point the HTTPS `ALX_DOWNLOAD_BASE` environment variable at a self-hosted mirror; the built-in download sources are tried after it fails.

## Start and diagnose

The default listener is `0.0.0.0:17390`. With authentication off, anyone who can reach it has trusted local access. Bind to loopback for local use. For remote access, enable authentication first, restrict source IPs and use HTTPS. `ALX_DEPLOYMENT=production` allows startup with authentication off. The events API treats unauthenticated callers as viewers and ignores operator and role headers.

System operations default to `ALX_PRIVILEGED_MODE=enabled`. Use `disabled` to turn them off. The `local` mode requires a literal `--host 127.0.0.1` or `--host ::1`.

```sh
alx --host 127.0.0.1 --port 17390
alx open
alx status
alx health
alx doctor
alx logs --lines 200 --follow
```

`alx health --port 17390` only checks `127.0.0.1` `/healthz` locally and can confirm whether the service has recovered. `alx doctor` additionally summarizes the background service, HTTP health, and Node.js/Git environment state.

`alx logs` reads the managed service logs: `~/Library/Logs/alx.log` on macOS, `journalctl --user -u alx.service` on Linux, and `%LOCALAPPDATA%\alx\alx.log` on Windows. When running in the foreground, logs only appear in the terminal that started it; on FreeBSD use its system service manager log tool.

## Accounts and recovery

Read the password twice from standard input with `--password-stdin`. Use an interactive terminal or a protected input stream. Never paste a real password into command arguments.

```sh
alx auth status
alx auth enable --account admin --password-stdin
```

Use Settings → Authentication to change a password. A super administrator can reset a member password in Settings → Accounts. Both invalidate that account’s existing sessions and keep its GitHub link.

**Emergency recovery only.** With authentication enabled, the following command revokes previous sessions and disables other super administrators. Regular accounts and workbench data remain. In Docker, use the container command **instead** so you change the correct authentication file.

```sh
# Native installation
alx auth reset-super-admin --account admin --password-stdin --yes

# Docker Compose
docker compose exec -T alx /app/alx auth status
docker compose exec -T alx /app/alx auth reset-super-admin --account admin --password-stdin --yes
```

With authentication enabled, signed-in users can use the workbench. Super administrators manage accounts and the MCP service.

## Workspace and background service

The workspace root is resolved from the `ALX_WORKSPACE` environment variable, then from the first writable entry in `ALEMONJS_SETUP_ROOTS`, and finally falls back to `<run-dir>/workspace`; `--workspace` takes the highest precedence. Templates live in `<workspace>/templates`, new robots land in `<workspace>/bots` by default, the built-in Yarn is materialized into `<workspace>/packages/yarn`, and PM2 is not embedded - when first needed it is installed with the built-in Yarn into `<workspace>/packages/pm2` (a stable location). System plugins are installed only in `<workspace>/plugins`; their default recoverable data directory is `<workspace>/store/<plugin ID>`.

```sh
alx install --host 127.0.0.1 --port 17390 --workspace /path/to/workspace
alx start
alx restart
alx stop
alx uninstall --yes
```

Install registers the current executable and resolved workspace. Reinstalling replaces the registration. After moving the executable, run `alx install` from the new location or `alx start` to re-register. Verify the paths with `alx status`. Uninstall removes the service and startup entry, keeping projects and accounts.

`alx install` also accepts `--host`; the installed background service listens on the same address. `--redis-port` and `--redis-off` are persisted to the Redis configuration (`alx-redis.json`) and can be changed anytime from the settings page.

The background service registered by `alx install` enables **startup recovery** by default: it starts after login/boot and is automatically restarted after abnormal exits on macOS/Linux. On Linux, installation also attempts to enable **run-without-login** (linger) by default so the service keeps running when the user is not logged in and after a system reboot; if permission is missing, installation reports it and you can enable it later under Settings → Service → Keep-alive & Startup Recovery. The equivalent admin command is:

```sh
loginctl enable-linger "$(id -un)"
```

## Robot processes

Robots should run with PM2 in production. ALemonX runs `pm2 save` after a successful start, restart, or reload to persist the recovery list; on first deployment a server administrator still needs to run `pm2 startup` once per the PM2 output, so the PM2 daemon survives host reboots.

New PM2 configurations set `LOG_FILE: 'false'` in the app environment so PM2 persists stdout and stderr and timestamps both streams for history queries. Set `LOG_FILE=true` in that environment to also keep AlemonJS project logs. For existing projects, check PM2 log rotation and any log collectors before setting the value to `false` and applying the configuration.

PM2 app names use a **stable project identity**: the `.alemonx-id` file in the robot root combined with the `package.json` name, so moving or renaming the directory does not change the identity. Projects without the identity file keep the legacy path-digest name until the config is rewritten (the workbench then removes the old PM2 registration). The generated `pm2.config.cjs` uses `cwd: __dirname` (the config self-locates with the directory) and includes restart backoff fields.

Generated start/stop scripts call `pm2` directly (no longer through npx), so npm never parses the project `.npmrc` and cannot echo stray config values into logs; `npm run`/`yarn run` add the project `node_modules/.bin` to PATH automatically.

If you still see a `MODULE_NOT_FOUND` pointing at an old path after moving a robot directory (for example `Cannot find module '.../pm2/lib/ProcessContainerFork.js'`), the PM2 daemon still holds a stale registration. Restarting the robot once from the workbench now removes it automatically (same readable name with a no-longer-existing cwd), or run `pm2 delete <old-app-name>` manually before starting again.

## Other commands

- Redis: `alx redis status` / `alx redis start` / `alx redis stop` / `alx redis restart` · [Runtime details (中文)](../data-management.md#应用私有-redis-运行时)
- Plugins: `alx plugin list` · [Management](plugin-development.md)
- `alx mcp` · [MCP](mcp.md)
- `alx version` / `alx update` · [Docker](docker.md)

## System dependency sources

[中文](../network-settings.md#系统依赖源管理)

ALemonX treats a dependency source as a system configuration transaction, not as a download-speed toggle. The current MVP is read-only on every platform: it can check mirror metadata, audit backups, and clean up ALemonX legacy files, but it never adds, switches, or restores system repositories automatically.

### DNF/YUM: never add a second BaseOS/AppStream set

CentOS Stream BaseOS and AppStream are one system package set. Enabling a mirror under new repository IDs (such as `alemonx-baseos`) makes DNF solve dependencies across both the system repositories and the mirror. Metadata that is not perfectly aligned can then select conflicting builds, including Cockpit components.

DNF/YUM therefore currently offers read-only metadata checks only, and quarantines the legacy appended-repository mode. If `/etc/yum.repos.d/alemonx-mirror.repo` exists, the UI can back up and remove it after confirmation only when it carries the ALemonX ownership marker; a same-name unmarked file is never removed. Do not hide a conflict from this legacy mode with `--allowerasing`, `--nobest`, or `--skip-broken`.

Any future DNF/YUM write support must be a full replacement transaction: modify only positively identified official CentOS Stream entries, preserve repository IDs, `gpgkey`, `enabled`, modules, and third-party repositories, back up every touched file byte-for-byte, and restore on index refresh failure. Systems that cannot be identified precisely remain read-only.

### APT and other platforms

The legacy APT drop-in and all other automatic write paths are disabled. A marked fixed legacy file can be backed up and removed after confirmation; backups are audit records only in the MVP and cannot be written back, because that could re-enable an incompatible repository.
