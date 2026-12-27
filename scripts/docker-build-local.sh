#!/bin/sh
set -eu

# Fetch on the host so Docker Desktop does not need a second connection to
# GitHub. Only the selected platform's files are exposed to the build.
platform=${DOCKER_DEFAULT_PLATFORM:-$(docker info --format '{{.OSType}}/{{.Architecture}}')}
case "$platform" in
  linux/amd64|linux/x86_64) arch=amd64 ;;
  linux/arm64|linux/arm64/v8|linux/aarch64) arch=arm64 ;;
  *) echo "不支持的 Docker 运行平台：$platform" >&2; exit 1 ;;
esac
version=$(./scripts/docker-release.sh resolve "${ALX_VERSION:-${VERSION:-latest}}")
cache=${ALX_RELEASE_CACHE:-${XDG_CACHE_HOME:-$HOME/.cache}/alemonx/releases}
./scripts/docker-release.sh prepare "$version" "$arch" "$cache"
dir="$cache/$version/$arch"
digest=$(sha256sum "$dir/SHA256SUMS")
docker build --platform "linux/$arch" \
  --build-arg "ALX_TOOLS_PLATFORM=linux/$arch" \
  --build-context "release-cache=$dir" \
  --build-arg "ALX_SUMS_SHA256=${digest%% *}" \
  --build-arg "ALX_RUNTIME_BASE=$ALX_RUNTIME_BASE" \
  --build-arg "VERSION=$version" -t alemonx:local .
