#!/bin/bash
set -e

find . -name '.DS_Store' -type f -delete
go test ./internal/...
go build -o /dev/null ./internal/cli
git diff --exit-code
