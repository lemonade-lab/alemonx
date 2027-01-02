# ALemonX 本地开发

[文档总览](docs/README.md) · [桌面版](desktop/README.md) · [Android](mobile/android/README.md)

在仓库根目录准备 Go（见 [go.mod](go.mod)）、Node.js 24（与 CI 一致）、Yarn Classic 和 Make。使用 Lefthook 时运行 `lefthook install`。

```sh
yarn --cwd frontend install --frozen-lockfile
make dev
```

另开终端运行 `make dev-fe` 启动 Vite。生产构建用 `make build`。

| 检查 | 命令 |
| --- | --- |
| Go vet 与前端 lint | `make lint` |
| Go 全量测试 / SQLite 测试 | `make test-all` / `make test-sqlite` |
| API 契约与覆盖报告生成 | `make test-api` |
| 多标签页事件协调 | `make test-sse` |

## Go 入口与构建

从仓库根目录执行命令。工作台和命令行入口在 `internal/cli`，桌面启动器使用独立的 `desktop` 模块。

- 开发时执行 `make dev`，等价的 Go 命令是 `go run -tags alxdev ./internal/cli`。开发版允许 DSH 归档在启动后生成。
- 发布时执行 `make build`，输出为根目录的 `app`。单独编译前先运行 `make build-fe bundle-resources dsh-runtime`，再执行 `go build -o app ./internal/cli`。
- `make test` 会在缺少前端或 DSH 产物时先构建它们。发布版入口测试为 `go test ./internal/cli`，开发版加 `-tags alxdev`。

前端产物位于 `internal/cli/dist/`，模板与运行时素材位于 `internal/cli/resources/`。这两个路径相对于入口包嵌入，运行时仍使用 `dist/` 和 `resources/`。

## 前端性能回归

在 `frontend` 下运行 `yarn check:performance`。它在临时目录构建生产产物，统计登录和工作台首屏所依赖的 JS/CSS 大小，包括原始、Gzip 和 Brotli 版本。超出脚本中的预算会返回非零退出码。

前端变更的 CI 同时验证认证和请求顺序、大目录收起、日志更新以及分栏交互。加载耗时可以用本地浏览器复测，CI 使用产物大小和页面行为作为可重复的检查项。
