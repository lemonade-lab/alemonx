#!/bin/sh
set -eu

desktop_dir=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
repo_dir=$(dirname "$desktop_dir")
output="$desktop_dir/bin"
mkdir -p "$output"
stage=$(mktemp -d "$output/.package.XXXXXX")
trap 'rm -rf "$stage"' EXIT

app="$stage/ALemonX Desktop.app"
mkdir -p "$app/Contents/MacOS"
mkdir -p "$app/Contents/Resources"
cp "$desktop_dir/build/darwin/AlemonX.icns" "$app/Contents/Resources/"
cp "$desktop_dir/build/darwin/Info.plist" "$app/Contents/Info.plist"

version=${ALX_DESKTOP_VERSION:-dev}
export VITE_ALX_BUILD_ID="$version"
case "$version" in
  v[0-9]* )
    bundle_version=${version#v}
    bundle_version=${bundle_version%%[-+]*}
    /usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $bundle_version" "$app/Contents/Info.plist"
    /usr/libexec/PlistBuddy -c "Set :CFBundleVersion $bundle_version" "$app/Contents/Info.plist"
    ;;
esac
cd "$repo_dir"
if [ "${ALX_PREBUILT_FRONTEND:-0}" = 1 ]; then
  test -s internal/cli/dist/index.html || { echo "缺少发布前端产物 internal/cli/dist/index.html" >&2; exit 1; }
else
  yarn --cwd frontend build
fi
(cd internal/cli/resources/packages/dsh && npm ci --ignore-scripts --no-audit --no-fund)
go run ./scripts/pack-dsh.go
for dir in internal/cli/resources/packages/yarn internal/cli/resources/packages/pm2; do
  (cd "$dir" && npm ci --no-bin-links --ignore-scripts --no-audit --no-fund)
done
CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X main.Version=$version -X main.FrontendBuild=$version" -o "$app/Contents/MacOS/alx" ./internal/cli

cd "$desktop_dir"
# Wails needs this tag to stop WKWebView drawing an opaque tray backdrop.
CGO_ENABLED=1 go build -tags "production private_mac_apis" -trimpath -ldflags "-X main.desktopVersion=$version" -o "$app/Contents/MacOS/ALemonX Desktop" .
codesign --force --sign - "$app/Contents/MacOS/alx"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
previous="$stage/previous.app"
if [ -e "$output/ALemonX Desktop.app" ]; then
  mv "$output/ALemonX Desktop.app" "$previous"
fi
if ! mv "$app" "$output/"; then
  if [ -e "$previous" ]; then
    mv "$previous" "$output/ALemonX Desktop.app"
  fi
  exit 1
fi
printf '%s\n' "$output/ALemonX Desktop.app"
arch=$(go env GOARCH)
archive="alemonx-desktop-macos-$arch.zip"
ditto -c -k --keepParent "$output/ALemonX Desktop.app" "$stage/$archive"
mv "$stage/$archive" "$output/"
printf '%s\n' "$output/$archive"
