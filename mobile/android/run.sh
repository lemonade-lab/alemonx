#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}
adb="$sdk/platform-tools/adb"
apk="build/${1:-ALemonX.apk}"
[[ -f "$apk" ]] || exec ./build.sh --run
[[ "$("$adb" shell getprop ro.product.cpu.abi | tr -d '\r')" == arm64-v8a ]] || { echo '需要已授权的 ARM64 安卓手机'; exit 1; }
"$adb" install --no-incremental -r "$apk"
"$adb" shell am start -W -n com.alemonjs.x.mobile/.MainActivity
