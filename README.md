# ALemonX

[English](README.en.md) · 中文

ALemonX 让你在电脑、手机和服务器上用同一套工作台创建、运行和管理 AlemonJS 机器人。

## 下载与安装

| 版本 | 下载与安装 |
| --- | --- |
| [桌面版](desktop/README.md) · 独立窗口开发调试 | [macOS Apple Silicon](https://github.com/lemonade-lab/alemonx/releases/latest/download/alemonx-desktop-macos_arm64.zip) · [Windows x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alemonx-desktop-windows_amd64-installer.exe) · [Linux x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alemonx-desktop-linux_amd64.tar.gz) · [Linux ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alemonx-desktop-linux_arm64.tar.gz) |
| Android ARM64 · 手机离线运行预装机器人 | [下载签名 APK](https://github.com/lemonade-lab/alemonx/releases/latest/download/ALemonX-release.apk) · [构建说明](mobile/android/README.md) |
| [网页版](docs/cli.md) · 浏览器管理多个机器人 | macOS [x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-darwin-amd64.zip) / [ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-darwin-arm64.zip) · Windows [x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-windows-amd64.zip) / [ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-windows-arm64.zip) · Linux [x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-linux-amd64.zip) / [ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-linux-arm64.zip) · FreeBSD [x64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-freebsd-amd64.zip) / [ARM64](https://github.com/lemonade-lab/alemonx/releases/latest/download/alx-freebsd-arm64.zip) |
| [Docker](docs/docker.md) · 服务器常驻运行 | `docker pull ccr.ccs.tencentyun.com/ningmengchongshui/alemonx:latest` |

[全部安装包与校验文件](https://github.com/lemonade-lab/alemonx/releases/latest)

## 一行安装

macOS / Linux / FreeBSD

```sh
curl -fsSL https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.sh | sh
```

Windows PowerShell

```powershell
irm https://raw.githubusercontent.com/lemonade-lab/alemonx/main/scripts/install.ps1 | iex
```

也可以从 [GitHub Releases](https://github.com/lemonade-lab/alemonx/releases) 下载对应平台的压缩包。类 Unix 系统解压后执行 `chmod +x alx`。镜像安装见[命令行](docs/cli.md)。

## 本机启动

```sh
alx --host 127.0.0.1
```

打开[工作台](http://127.0.0.1:17390)，选择「开发」创建机器人，或在「管理」添加包含 `package.json` 的目录。默认地址 `0.0.0.0` 监听所有网卡，开放远程访问前请先开启认证，并限制访问来源。

## 文档

[文档总览](docs/README.md) · [用户手册](docs/user-manual.md) · [Docker 部署](docs/docker.md) · [源码开发](DEV.md)
