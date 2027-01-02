#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
dir="$PWD/mobile/android"
out="$dir/build"
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}
tools="$sdk/build-tools/36.0.0"
android="$sdk/platforms/android-36/android.jar"
for tool in python3 java javac keytool; do
    command -v "$tool" >/dev/null || { echo "缺少 $tool，请安装 Python 3.11+ 和 JDK 17"; exit 1; }
done
if [[ ! -f "$android" || ! -x "$tools/d8" ]]; then
    manager="$sdk/cmdline-tools/latest/bin/sdkmanager"
    [[ -x "$manager" ]] || { echo "请安装 Android SDK Command-line Tools 并设置 ANDROID_HOME"; exit 1; }
    "$manager" "platforms;android-36" "build-tools;36.0.0" "platform-tools"
fi
mkdir -p "$out"/{assets,classes,dex}
python3 "$dir/prepare.py"
python3 "$dir/renderer.py"
if [[ ${1:-} != --reuse-core ]]; then
    for tool in go npm corepack yarn make curl; do
        command -v "$tool" >/dev/null || { echo "缺少 $tool"; exit 1; }
    done
    python3 "$dir/bot.py"
    make build-fe
    # Isolate ARM64 npm artifacts from desktop builds and local template dependencies.
    stage=$(mktemp -d "$out/core.XXXXXXXX")
    trap 'rm -rf "$stage"' EXIT
    git ls-files -z --cached --others --exclude-standard -- '*.go' internal/web/alemonjs_theme.json internal/web/browser_requests.js go.mod go.sum internal/cli/resources Makefile | tar -cf - --null -T - | tar -xf - -C "$stage"
    cp -R internal/cli/dist "$stage/internal/cli/"
    cd "$stage"
    make bundle-resources
    (cd internal/cli/resources/packages/dsh && npm ci --ignore-scripts --no-audit --no-fund --os=linux --cpu=arm64)
    ALX_DSH_TARGET_OS=linux ALX_DSH_TARGET_ARCH=arm64 go run ./scripts/pack-dsh.go
    CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o "$out/assets/alx" ./internal/cli
    cd "$out"
    rm -rf "$stage"
    trap - EXIT
fi
cd "$out"
test -s assets/alx
head -c16 ../runtime.lock > assets/version
javac -source 17 -target 17 -classpath "$android" -d classes ../src/*.java
"$tools/d8" --min-api 29 --lib "$android" --output dex classes/com/alemonjs/x/mobile/*.class
mkdir -p launcher/drawable-xxxhdpi
sips -Z 432 "$dir/../../desktop/assets/alemonx.png" --out launcher/drawable-xxxhdpi/alemonx.png >/dev/null
"$tools/aapt2" compile --dir ../res -o launcher-res.zip
"$tools/aapt2" compile --dir launcher -o launcher-art.zip
"$tools/aapt2" link -I "$android" --manifest ../AndroidManifest.xml -o unsigned.apk launcher-res.zip launcher-art.zip
python3 - <<'PY'
from zipfile import ZipFile, ZIP_DEFLATED
from pathlib import Path
with ZipFile('unsigned.apk','a') as apk:
    apk.write('dex/classes.dex','classes.dex')
    apk.write('assets/version','assets/version')
    apk.write('assets/render.version','assets/render.version')
    apk.write('assets/render.tar.zst','assets/render.tar.zst')
    apk.write('../bot-ready.cjs','assets/bot-ready.cjs')
    apk.write('assets/bot.tar','assets/bot.tar',ZIP_DEFLATED,1)
    apk.write('assets/alx','assets/alx',ZIP_DEFLATED,1)
    apk.write('../runtime/bundles/rootfs-arm64.tar.zst','assets/rootfs-arm64.tar.zst')
    for line in Path('../runtime.lock').read_text().splitlines():
        path = Path('../runtime') / line.split()[1]
        if path.parent.name != 'bin': continue
        if path.name in ('proot','libloader.so'):
            name = 'libproot_exec.so' if path.name=='proot' else path.name
            apk.write(path,'lib/arm64-v8a/'+name)
        else:
            apk.write(path,'assets/bin/'+path.name,ZIP_DEFLATED,1)
PY
"$tools/zipalign" -f -P 16 4 unsigned.apk aligned.apk
if [[ " $* " == *" --release "* ]]; then
    apk=ALemonX-release.apk
    python3 ../sign-release.py "$tools/apksigner" aligned.apk "$apk"
else
    apk=ALemonX.apk
    key="$HOME/.android/debug.keystore"
    if [[ ! -f "$key" ]]; then
        mkdir -p "$HOME/.android"
        keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -validity 10000 -dname 'CN=Android Debug,O=Android,C=US'
    fi
    "$tools/apksigner" sign --ks "$key" --ks-pass pass:android --ks-key-alias androiddebugkey --out "$apk" aligned.apk
fi
"$tools/apksigner" verify "$apk"
rm -f unsigned.apk aligned.apk
echo "已构建并验证 $out/$apk"
if [[ ${!#} == --run ]]; then
    exec "$dir/run.sh" "$apk"
fi
