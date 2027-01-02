.PHONY: help dev bundle-resources dsh-runtime build test test-agent test-all test-sqlite test-space format lint dev-fe build-frontend test-sse verify-sse release-check docker-build docker-buildx docker-buildx-push docker-yunzai-build docker-yunzai-buildx docker-base-build docker-base-buildx docker-base-buildx-push docker-up docker-down docker-logs docker-local-dev desktop-build

.DEFAULT_GOAL := help

ALX_RUNTIME_BASE ?= ccr.ccs.tencentyun.com/ningmengchongshui/alemonbase:latest

help: ## Show available commands
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

# The CLI is now part of ./internal/... and go:embed is resolved before tests run.
internal/cli/dist/index.html:
	$(MAKE) build-fe

internal/cli/resources/dsh/runtime.zip:
	$(MAKE) dsh-runtime

test test-all test-sqlite lint verify-sse: internal/cli/dist/index.html internal/cli/resources/dsh/runtime.zip

dev: internal/cli/dist/index.html ## Start the setup guide; prepare DSH asynchronously after startup
	@set -e; \
	port=17390; \
	pids="$$(lsof -tiTCP:$$port -sTCP:LISTEN 2>/dev/null || true)"; \
	for pid in $$pids; do \
		path="$$(ps -p "$$pid" -o comm=)"; \
		command="$${path##*/}"; \
		case "$$path" in */go-build*/exe/cli|*/go-build*/b*/exe/cli) command=alemonx ;; esac; \
		if [ "$$command" != "alemonx" ] && [ "$$command" != "app" ]; then \
			echo "端口 $$port 已被 $$command (PID $$pid) 占用；为避免误杀，未停止该进程。"; \
			exit 1; \
		fi; \
		echo "停止旧 ALemonX 后端（PID $$pid，端口 $$port）…"; \
		kill "$$pid"; \
	done; \
	for attempt in 1 2 3 4 5; do \
		[ -z "$$(lsof -tiTCP:$$port -sTCP:LISTEN 2>/dev/null || true)" ] && break; \
		sleep 1; \
	done; \
	if [ -n "$$(lsof -tiTCP:$$port -sTCP:LISTEN 2>/dev/null || true)" ]; then \
		echo "旧 ALemonX 后端未能在预期时间内退出，取消启动。"; \
		exit 1; \
	fi; \
	go run -tags alxdev ./internal/cli

bundle-resources: ## Install the embedded Yarn package before building
	@set -e; \
	for dir in internal/cli/resources/packages/*; do \
		[ "$$dir" = "internal/cli/resources/packages/dsh" ] && continue; \
		[ -f "$$dir/package.json" ] || continue; \
		[ -f "$$dir/package-lock.json" ] || { echo "缺少 $$dir/package-lock.json：请先执行 npm install --package-lock-only 并提交锁文件" >&2; exit 1; }; \
		echo "Bundling Yarn in $$dir"; \
		(cd "$$dir" && npm ci --no-bin-links --ignore-scripts --no-audit --no-fund); \
		done

dsh-runtime: ## Install and verify the pinned application-owned DSH runtime
	@set -e; \
	[ -f internal/cli/resources/packages/dsh/package-lock.json ] || { echo "缺少 DSH 锁文件" >&2; exit 1; }; \
	(cd internal/cli/resources/packages/dsh && npm ci --ignore-scripts --no-audit --no-fund && npm run check)
	go run ./scripts/pack-dsh.go

build: bundle-resources dsh-runtime build-fe ## Build the production binary
	go build -o app ./internal/cli

test: ## Run Go tests
	go test ./internal/...

test-space: ## Fail early when the Go test temporary volume is too small
	@tmp="$${ALX_TEST_TMPDIR:-$$(mktemp -d)}"; \
	min="$${ALX_TEST_MIN_KB:-1048576}"; \
	available="$$(df -Pk "$$tmp" | awk 'NR==2 {print $$4}')"; \
	if [ -z "$$available" ] || [ "$$available" -lt "$$min" ]; then \
		echo "测试临时目录空间不足：$$tmp 仅剩 $${available:-0} KiB，需要至少 $$min KiB。设置 ALX_TEST_TMPDIR 指向有足够空间的卷。"; \
		exit 1; \
	fi

test-agent: test-space ## Run Agent package tests
	@tmp="$${ALX_TEST_TMPDIR:-$$(mktemp -d)}"; \
	GOTMPDIR="$$tmp" GOCACHE="$${GOCACHE:-$$(mktemp -d)}" go test ./internal/agent ./internal/web

test-all: test-space ## Run the complete Go test suite with injectable test storage
	@tmp="$${ALX_TEST_TMPDIR:-$$(mktemp -d)}"; \
	ALX_TEST_CACHE_DIR="$${ALX_TEST_CACHE_DIR:-$$(mktemp -d)}" GOTMPDIR="$$tmp" GOCACHE="$${GOCACHE:-$$(mktemp -d)}" go test ./...

test-sqlite: test-space ## Run the complete suite using the production SQLite repository
	@tmp="$${ALX_TEST_TMPDIR:-$$(mktemp -d)}"; \
	ALX_OPS_STORAGE=sqlite ALX_OPS_SQLITE_PATH="$$tmp/ops.db" ALX_TEST_CACHE_DIR="$${ALX_TEST_CACHE_DIR:-$$(mktemp -d)}" GOTMPDIR="$$tmp" GOCACHE="$${GOCACHE:-$$(mktemp -d)}" go test ./...

format: ## Format Go files
	go fmt ./...

lint: ## Run Go vet and frontend lint
	GOCACHE="$${GOCACHE:-$$(mktemp -d)}" go vet ./internal/...
	cd frontend && yarn lint

dev-fe: ## Start the Vite development server
	cd frontend && yarn dev

build-fe: ## Build the frontend into internal/cli/dist/
	./scripts/build-frontend.sh

build-frontend: build-fe ## Alias for the release gate

test-sse: ## Run Chromium multi-tab SSE coordination tests
	cd frontend && yarn test:sse

verify-sse: ## Run the SSE reliability gate
	ALX_TEST_CACHE_DIR="$${ALX_TEST_CACHE_DIR:-$$(mktemp -d)}" go test ./...
	go test ./internal/web -run '^$$' -bench BenchmarkOperationOutputBatching -benchmem -benchtime=100x -count=1
	cd frontend && yarn lint
	cd frontend && yarn build
	$(MAKE) test-sse
	git diff --check

release-check: ## Run the publishability gate
	$(MAKE) test-agent
	$(MAKE) test-all
	$(MAKE) test-sqlite
	@tmp="$${ALX_TEST_TMPDIR:-$$(mktemp -d)}"; \
	GOTMPDIR="$$tmp" GOCACHE="$${GOCACHE:-$$(mktemp -d)}" go test -race ./internal/agent ./internal/web
	cd frontend && yarn lint
	$(MAKE) build-frontend
	git diff --check

docker-base-build: ## Build the runtime base image locally
	./scripts/docker-base-build.sh

docker-base-buildx: ## Validate the multi-architecture alemonbase image
	./scripts/docker-base-buildx.sh

docker-base-buildx-push: ## Build and publish the multi-architecture alemonbase image
	ALX_BASE_PUSH=1 ./scripts/docker-base-buildx.sh

docker-build: ## Build the local image from a verified Linux release
	ALX_RUNTIME_BASE="$(ALX_RUNTIME_BASE)" ./scripts/docker-build-local.sh

docker-buildx: ## Manually validate or publish the multi-architecture Docker image
	./scripts/docker-buildx.sh

docker-buildx-push: ## Manually validate or publish the multi-architecture Docker image
	ALX_PUSH=1 ./scripts/docker-buildx.sh

docker-yunzai-build: docker-build ## Build the local alemonx-yunzai image
	docker build -f Dockerfile.yunzai --build-arg ALX_YUNZAI_BASE=$${ALX_YUNZAI_BASE:-alemonx:local} -t $${ALX_YUNZAI_IMAGE:-alemonx-yunzai:local} .

docker-yunzai-buildx: ## Validate the multi-architecture alemonx-yunzai image
	./scripts/docker-yunzai-buildx.sh

docker-yunzai-buildx-push: ## Build and publish the multi-architecture alemonx-yunzai image
	ALX_YUNZAI_PUSH=1 ./scripts/docker-yunzai-buildx.sh

docker-local-dev: ## Start a local Docker development environment
	./scripts/docker-local-dev.sh

desktop-build: ## Start a local Docker development environment
	./desktop/build/darwin/package.sh

.PHONY: test-api
test-api: ## Test HTTP API contracts and generate the route coverage report
	@set -e; \
	tmp="$$(mktemp -d)"; \
	trap 'rm -rf "$$tmp"' EXIT; \
	go test ./internal/web -count=1 -coverprofile="$$tmp/api-coverage.out"; \
	node scripts/audit-api-tests.mjs "$$tmp/api-coverage.out"
