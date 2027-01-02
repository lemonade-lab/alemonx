package main

import "embed"

// All targets embed only the pinned recipe. Opening DSH provisions the runtime.
//
//go:embed all:resources/templates all:resources/nvm all:resources/packages/yarn all:resources/packages/pm2 resources/packages/dsh/package.json resources/packages/dsh/package-lock.json all:resources/packages/dsh/plugins
var resourceFiles embed.FS
