# ALemonX Android ARM64

手机开启 USB 调试和 USB 安装，首次解压预留约 3 GiB。以下命令均在仓库根目录运行。

| 目标 | 命令 |
| --- | --- |
| 构建并在真机启动 | `./mobile/android/build.sh --run` |
| 只构建调试包 | `./mobile/android/build.sh` |
| 重装并启动已有 APK | `./mobile/android/run.sh` |

调试包使用本机调试签名，包名为 `com.alemonjs.x.mobile`。打开后加载页自动检查环境，准备完成后进入[工作台](../../docs/user-manual.md)。

只改 Java 或 Android 资源时，可用 `./mobile/android/build.sh --reuse-core --run` 复用已构建的核心。修改 Go、前端、内嵌模板或运行包后执行完整构建。

## 全新检出

准备 Python 3.11+、JDK 17、Go、Node、npm、Corepack、Yarn Classic、
Git、Make、ar、tar（支持 xz、zstd）和 Android SDK。设置 ANDROID_HOME 指向 SDK。
脚本通过已有 sdkmanager 补齐 Android 36、Build Tools 36.0.0 和 platform-tools。
构建会准备前端、嵌入工具、Linux ARM64 DSH 和 alx。

二进制来源按 runtime.lock 的 SHA-256 校验。优先复用本地 runtime 缓存，
其次读取同级 alemonapp/android/app/src/main/assets/runtime，支持通过
ALEMONAPP_RUNTIME 指定其他目录。独立检出可使用旧 Android CI 的
RUNTIME_ASSETS_URL 和 RUNTIME_ASSETS_SHA256，归档根目录应含 bin/ 和 bundles/。
单独运行 python3 mobile/android/prepare.py 可以预取或修复缺失文件。
只有维护者切换并审核运行包版本时才执行 --pin。

## 运行边界

- Android 前台服务持有 PRoot 子进程、标准输入和退出通知。Activity 可重新连接。
- Debian 运行同仓 Linux ARM64 alx。Android 私有 data 目录挂到 /runtime-var，
  工作区为 /runtime-var/workspace。X 自己管理 Redis 和业务进程。
- 当前使用系统 WebView 加载 X 内嵌站点，随机回环端口和每次启动独立的 HttpOnly 会话。
  宿主与业务之间只传递服务就绪地址和退出信号。通知提供停止入口。
- 旧 App 仅提供锁定的 PRoot、解包工具、依赖库和 Debian 归档。
  Bot 使用 X 的 internal/cli/resources/templates/bot 和锁定依赖。未导入旧账号和旧项目。
- 构建目录与二进制缓存均忽略提交。build/ALemonX.apk 为调试安装包。


## 手机端机器人控制台

未开启工作台认证时，在 ALemonX 自带的 WebView 中打开已登记机器人的控制台，
可通过当前运行实例签发的一次性票据获得临时管理权限。票据绑定本次启动会话和
机器人目录，不创建工作台账户。外部浏览器、普通账号和未登记目录没有临时授权。
启用认证后立即使用工作台账户权限。主动退出控制台后尊重手动登录选择。

预装 ALemonJS 2.2.9 支持工作台授权。仅升级指纹匹配、入口及依赖清单未改动且
packages 为空的原始 2.2.1 离线模板。旧依赖、清单和锁文件在 Android 私有
data/seed-backups 中留存。自建或改动过的项目需自行更新 ALemonJS 并重启机器人。

## GitHub Release

[下载 Android ARM64 正式包](https://github.com/lemonade-lab/alemonx/releases/latest/download/ALemonX-release.apk) · [手动发版](https://github.com/lemonade-lab/alemonx/actions/workflows/android-release.yml)

1. 先推送正式标签，等待主流程创建对应 Release。
2. 在 Actions → Release · Android → Run workflow 选择 `main`，在 `tag` 填入已有标签，例如 `v0.3.25`。
3. 构建机检出该标签，按 `主版本 × 1000000 + 次版本 × 1000 + 补丁版本` 生成版本码，各段范围为 0–999。独立签名任务验证证书、包名、版本和对齐后上传 `ALemonX-release.apk` 与 `.sha256` 文件。已有同名 APK 时停止。

构建依赖固定在 [v0.3.25 运行包](https://github.com/lemonade-lab/alemonx/releases/download/v0.3.25/alemonx-android-runtime-arm64.tar.zst)。更新运行包时同步更新 `runtime.lock`、工作流里的地址和 SHA-256。仓库 Secrets 使用 `ANDROID_KEYSTORE_BASE64`、`APP_RELEASE_KEY_ALIAS`、`APP_RELEASE_STORE_PASSWORD` 和 `APP_RELEASE_KEY_PASSWORD`。

## 正式签名

在仓库根目录执行 `./mobile/android/build.sh --release` 生成
`mobile/android/build/ALemonX-release.apk`。构建使用同级 alemonapp 的
Android 发布密钥，读取本机 Gradle 用户目录中已有的 `APP_RELEASE_*` 配置。
相对密钥路径以 `alemonapp/android/app` 为准。缺少配置时正式构建会失败。
正式包与调试包的应用 ID 相同，签名不同，Android 不支持两者互相覆盖。

## 离线默认 Bot 和 Redis

构建时 `bot.py` 使用冻结的 yarn.lock 安装依赖，并校验 Linux ARM64 的
Canvas 原生模块。首次构建需要联网。启动时在私有工作区准备 bots/alemonb。
同名目录已有用户项目时，使用 bots/alemonb-offline。两个目录都已占用时保留现状。
默认模板采用 X 的前台任务管理。验证运行时可用以下命令查看就绪信号。

```sh
adb logcat -s ALX
```

出现 `Redis private ready` 说明独立 Redis 已通过 X 的探活。
`Bot app_ready` 来自 AlemonJS 业务初始化完成后的子进程消息。
开启工作台身份认证后需登录并手动启动。修改入口、清单、锁文件或增加工作区插件后，
项目恢复常规依赖同步流程。默认离线验证不包含外部平台登录。

Debian ARM64 Redis 在 PRoot 下触发 ARM64-COW-BUG 防护。仅手机环境关闭自动
RDB 快照和自动 AOF 重写，同时使用 appendonly yes、appendfsync always。
数据在应用私有目录，覆盖安装会保留。AOF 会随写入增长，清除应用数据或卸载会删除本地数据。

## 字体与浏览器

`prepare.py` 从旧 App 的运行资源中校验并提取 Chromium ARM64 归档。
`renderer.py` 按 `fonts.lock` 校验 Debian 13 的 Fontconfig、动态库、Noto CJK、
Noto Color Emoji 和 Liberation，可用 `DEBIAN_MIRROR` 指向 Debian 镜像。
首次构建下载后缓存到本地。APK 内含所需文件，手机安装时可离线完成。

Debian 将独立版本的渲染目录挂载到 `/opt/alx-render`。升级时通过版本标识切换，
已有机器人、配置和 Redis 数据都位于独立目录。机器人通过 `CHROME_BIN`、
`PUPPETEER_EXECUTABLE_PATH` 或 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`
查找同一个无头 Chromium，也可直接执行 `chromium`。浏览器用于无头渲染，
PRoot 下沿用旧版的无浏览器沙箱模式，适合渲染受信任的本地模板。

真机验收构建可执行 `ALX_RENDER_VERIFY=1 ./mobile/android/build.sh --run`。
通过 `adb logcat -s ALX` 查看字体匹配、`alx doctor` 的三个检查项及本地中文截图结果。
常规构建省略该变量。版本只影响渲染资源，覆盖安装时无需删除旧版 Debian 工作区。
