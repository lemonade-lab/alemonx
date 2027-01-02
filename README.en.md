# ALemonX

English · [中文](README.md)

Build and run AlemonJS bots on your computer, phone or server with the same ALemonX workbench.

## Downloads

| Edition | Download or install |
| --- | --- |
| [Desktop](desktop/README.md) · Dedicated window for development | [macOS Apple Silicon](https://github.com/lemonade-lab/alemonx/releases/latest/download/alemonx-desktop-macos_arm64.zip) · [Windows x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alemonx-desktop-windows_amd64-installer.exe) · [Linux x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alemonx-desktop-linux_amd64.tar.gz) · [Linux ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alemonx-desktop-linux_arm64.tar.gz) |
| Android ARM64 · Run the bundled bot offline | [Download signed APK](https://github.com/lemonade-lab/alemonx/releases/latest/download/ALemonX-release.apk) · [Build guide](mobile/android/README.md) |
| [Web](docs/en/cli.md) · Manage bots from a browser | macOS [x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-darwin-amd64.zip) / [ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-darwin-arm64.zip) · Windows [x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-windows-amd64.zip) / [ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-windows-arm64.zip) · Linux [x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-linux-amd64.zip) / [ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-linux-arm64.zip) · FreeBSD [x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-freebsd-amd64.zip) / [ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-freebsd-arm64.zip) |
| [Docker](docs/en/docker.md) · Keep bots running on a server | `docker pull ccr.ccs.tencentyun.com/ningmengchongshui/alemonx:latest` |

[All packages and checksums](https://github.com/lemonade-lab/alemonx/releases/latest)

## One-line install

macOS / Linux / FreeBSD

```sh
curl -fsSL https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.sh | sh
```

Windows PowerShell

```powershell
irm https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.ps1 | iex
```

For a manual install, download your platform archive from [GitHub Releases](https://github.com/lemonade-lab/alemonx/releases). On Unix, run `chmod +x alx` after extracting it. For mirrors, see [CLI](docs/en/cli.md).

## Start locally

```sh
alx --host 127.0.0.1
```

Open [the workbench](http://127.0.0.1:17390), choose **Develop** to create a bot or **Manage** to add a folder containing `package.json`. The default address `0.0.0.0` listens on all interfaces. Enable authentication and restrict access before exposing the port.

## Documentation

[All guides](docs/README.md) · [User manual](docs/en/user-manual.md) · [Docker](docs/en/docker.md) · [Development](DEV.md)
