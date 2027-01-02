# ALemonX User Manual

[中文](../user-manual.md) · [All docs](../README.md) · [Install](../../README.en.md#one-line-install) · [CLI](cli.md) · [Docker](docker.md) · [Android (中文)](../../mobile/android/README.md)

## Start your first bot

1. Run `alx --host 127.0.0.1` and open [the workbench](http://127.0.0.1:17390). [Enable authentication](cli.md#accounts-and-recovery) and restrict incoming traffic before allowing remote access.
2. Choose **Develop** to create a bot or **Manage** to add a folder containing `package.json`.
3. Check Git and choose Node.js 22 LTS or Bun. To switch an existing project, preview the migration in Robot → Run, stop that bot, confirm the change and start it again.
4. Install the platform connector, save your login settings, then start the bot in Run. Check the log for a successful connection.
5. Use the Test Center before publishing to npm or creating a Git release. Builds use the script named by `alemonjs.build` if it exists, then try `scripts.bundle`, `scripts.build`, and finally `npx lvy build`. A failed command stops the build. See [build rules (中文)](../user-manual.md#机器人发布构建).

## Choose a run mode

| Mode | Purpose | Characteristics |
| --- | --- | --- |
| Development (dev) | Daily development and debugging | Runs the project’s `dev` script. The script determines the entry point and hot reload. |
| Foreground | Temporary runs | Runs in the current terminal; Ctrl+C stops |
| PM2 persistent | Production runs | Managed by a daemon with auto-restart; supports `pm2 save` recovery lists; recommended for production |

Dependency installation, builds and background execution follow your runtime choice. See [PM2 recovery and logs](cli.md#robot-processes).

## Connections, modules and plugins

Set platform accounts and ports in `alemon.config.yaml` and scripts and dependencies in `package.json`. Only installed connectors appear as login choices. If the official catalog is offline, use local settings and install packages manually. Under Advanced settings, list one module per line, enable it and save. Installing dependencies alone leaves activation unchanged.

Bot plugins extend one project and may expose [app pages](bot-app-page.md). [System plugins](plugin-development.md) provide host features such as networking or Docker management. External URLs open in the built-in browser. See [WebView boundaries (中文)](../webview-architecture.md).

## Workspace and backups

```text
workspace/
├── templates/    project templates (materialized from embedded templates on first run; editable)
├── packages/     tooling directory (built-in Yarn materialized copy; PM2 is installed here on first use)
├── bots/          default destination for newly created robots
├── plugins/       installed system plugins (the sole installation target; takes priority over application plugins/)
└── store/         persistent plugin data (each plugin uses store/<plugin ID>/)
```

[Workspace precedence](cli.md#workspace-and-background-service) determines the active path. Back up the workspace, imported projects outside it and the service user’s configuration directory (accounts, settings, SQLite and caches). In Docker, keep both `./data` and `./workspace`. Protect credentials in backups. Save local changes before replacing templates.

## Accounts and the bot console

**Temporary administrator on Android.** Before you create a workbench account, open a registered bot’s console inside ALemonX for automatic administrator access without a verification code. The grant applies only to that app session and bot. Enabling authentication ends it. Signed-in super administrators retain automatic access. The bundled ALemonJS 2.2.9 supports this. If an older project prompts for a code, check the framework version and restart the bot. Explicitly signing out of the console switches back to manual login.

The workbench checks the signed-in account’s bot list. Each bot and workbench session has separate console cookies. Refreshing restores a valid login. Changing accounts requires a new console login. Signing out of one console leaves other bots signed in. Use trusted plugins on the shared origin and restrict direct bot ports.

Sign in with your password, then link GitHub in Settings → Authentication via device authorization. You can unlink it there. A password change keeps the link. Emergency recovery requires relinking. Desktop uses the OS password manager. Remove saved web passwords from your browser.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Command missing | Reopen the terminal and check `PATH`. See [CLI installation](cli.md#install) for mirror options. |
| Workbench unreachable | Run `alx health`, `alx status` and `alx doctor`. If the port is busy, try `alx --host 127.0.0.1 --port 17392`. |
| Runtime missing | Check Git and the runtime in Environment. Node.js below `v22.22.3` triggers a warning. A missing or broken runtime blocks startup. Restart affected processes after switching. |
| Bot fails to start | Read the first terminal or PM2 error. Check the task’s dependency stage and last output. Wait for cancellation before retrying. Changes already written remain. |
| Port conflict | Check the owner before changing the bot port. Use `--redis-port` or `--redis-off` for built-in Redis. |
| Service moved | Run `alx install` from the new location and check `alx status`. Removing the service preserves projects and accounts. |
| Lost administrator password | Read [emergency recovery](cli.md#accounts-and-recovery). It invalidates prior sessions and disables other super administrators. |
| MCP connection failure | Check the STDIO command path or the HTTP token and service in Settings → MCP. See [permission boundary](mcp.md#permission-boundary). |

Some installations, service changes and privileged plugin operations require elevation. Review the request before approving the system or password prompt. These actions are audited.

## Updates

Back up first. Run `alx update` for a native installation. For [Docker](docker.md), run `sh docker-install.sh restart` on the host.

## Glossary

| Technology | One-sentence explanation | Role in ALemonX |
| --- | --- | --- |
| Node.js | The "engine" that runs JavaScript on a computer | The runtime base of robots; ALemonX also uses it to manage robot processes |
| npm / Yarn | JavaScript "package managers" that download and install dependencies | Install robot dependencies, run scripts, package and publish |
| JSON | A general text format for data/configuration | `package.json` and other config files |
| YAML | A more human-readable configuration format | `alemon.config.yaml` robot configuration |
| JavaScript / TypeScript | The language for robot logic | Robot templates support JS or TS |
| Git | Code version control | Version management and Git Releases |
| PM2 | Node.js process daemon | Keeps robots running and auto-restarts on crash |
| Redis | In-memory database | Optional built-in cache; can be disabled |
| SSE | Server-to-browser one-way event push | Real-time log, task progress, and event refresh in the UI |
| MCP | Protocol for AI clients to connect local tools | Codex and others connect to the ALemonX control plane |

| Tool | Role |
| --- | --- |
| `alemonjs` | Core robot framework package |
| `alemonc` | Robot check/start helper (`npx alemonc start`) |
| `lvy` | Development/build tool (`lvy app.ts`, `lvy build`) |
| `jsxp` | Image/UI component rendering |
