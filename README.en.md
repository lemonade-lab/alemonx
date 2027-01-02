# ALemonX - Workbench for Robots

> Create, run, manage, and extend AlemonJS robots from a workbench, and let an AI Agent help maintain projects with your confirmation.

English · [中文](README.md)

**Android ARM64** · [Download signed APK](https://github.com/lemonade-lab/alemonx/releases/latest/download/ALemonX-release.apk) · [Build guide](mobile/android/README.md)

[User manual](docs/en/user-manual.md) · [One-line install](#one-line-install) · [Docker deployment](docs/en/docker.md) · [Command line](docs/en/cli.md) · [MCP](docs/en/mcp.md) · [System plugin development](docs/en/plugin-development.md)

![ALemonX workbench: multi-robot project management, run configuration, and Agent collaboration](docs/images/alemonx-workbench.png)

## One-line install

On macOS, Linux, or FreeBSD, run in a terminal:

```sh
curl -fsSL https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.sh | sh
```

On Windows, run in PowerShell:

```powershell
irm https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.ps1 | iex
```

### Manual install

To install manually, pick the archive for your system from [GitHub Releases](https://github.com/lemonade-lab/alemonx/releases):

Run `alx.exe` directly on Windows. On macOS / Linux / FreeBSD:

```bash
chmod +x alx
./alx
```

## Docker deployment

See [Docker deployment docs](docs/en/docker.md) for persistence, authentication, updates, and the security boundary.

## Human-in-the-loop operations

The full capability model and permission boundaries are described in the [MCP docs](docs/en/mcp.md).

## Documentation

- [User manual](docs/en/user-manual.md)
- [MCP control plane](docs/en/mcp.md)
- [Docker deployment](docs/en/docker.md)
- [Command line](docs/en/cli.md)
- [System plugin development](docs/en/plugin-development.md)
- [Bot app page specification](docs/en/bot-app-page.md)
