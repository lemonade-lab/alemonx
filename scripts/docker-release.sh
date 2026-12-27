#!/bin/sh
# Resolve once before Buildx fans out. The install step runs on Linux.
set -eu
repo=https://github.com/lemonade-lab/alemonx/releases
fail() { echo "$*" >&2; exit 1; }
version=${2:-latest}
if [ "$version" = latest ]; then
  redirect=$(curl -fsS --retry 3 --connect-timeout 15 --max-time 60 -o /dev/null -w '%{redirect_url}' "$repo/latest")
  version=${redirect#"$repo/tag/"}
fi
printf '%s\n' "$version" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+([.-][0-9A-Za-z._-]+)?$' || fail "无效的原生 Release 版本：$version"
case "$version" in *[!a-zA-Z0-9._-]*) fail '版本只能包含一个标签' ;; esac
download() {
  if [ "$mode" != prepare ] && [ -n "${ALX_SUMS_SHA256:-}" ]; then
    cp "/downloads/$1" "$1"
  else
    curl -fsSL --proto '=https' --retry 3 --connect-timeout 20 --max-time 900 "$repo/download/$version/$1" -o "$1"
  fi
}
mode=$1
case "$mode" in
  manifest)
    mkdir -p "$3"
    cd "$3"
    download SHA256SUMS
    printf '%s\n' "$version" > version
    exit 0 ;;
  resolve) printf '%s\n' "$version"; exit 0 ;;
  install|prepare) ;;
  *) fail '用法：docker-release.sh resolve [版本] | manifest 版本 输出目录 | prepare/install 版本 架构 输出目录' ;;
esac
arch=$3
case "$arch" in
  amd64) machine=3e00 ;;
  arm64) machine=b700 ;;
  *) fail "不支持的 Linux 架构：$arch" ;;
esac
out=$4
if [ "$mode" = prepare ]; then
  out="$out/$version/$arch"
fi
mkdir -p "$out"
out=$(cd "$out" && pwd)
if [ "$mode" = prepare ]; then
  tmp=$(mktemp -d "$out/.partial.XXXXXX")
else
  tmp=$(mktemp -d)
fi
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
asset="alx-linux-$arch.zip"
echo "ALemonX $version ($asset)"
if [ "$mode" = install ] && [ -n "${5:-}" ]; then
  cp "$5" SHA256SUMS
else
  download SHA256SUMS
fi
if [ "$mode" = install ] && [ -n "${ALX_SUMS_SHA256:-}" ]; then
  printf '%s  SHA256SUMS\n' "$ALX_SUMS_SHA256" | sha256sum -c -
fi
awk -v name="$asset" '
  $2 == name && NF == 2 && length($1) == 64 && $1 ~ /^[0-9a-fA-F]+$/ { print $1 "  " name; n++ }
  END { exit n != 1 }
' SHA256SUMS > expected || fail "校验项缺失、格式错误或重复：$asset"
if [ "$mode" = prepare ]; then
  if [ -f "$out/$asset" ] && (cd "$out" && sha256sum -c "$tmp/expected" >/dev/null 2>&1); then
    echo "复用已验证的 $asset"
  else
    download "$asset"
    sha256sum -c expected
    mv "$asset" "$out/$asset"
  fi
  if ! cmp -s SHA256SUMS "$out/SHA256SUMS"; then mv SHA256SUMS "$out/SHA256SUMS"; fi
  exit 0
fi
download "$asset"
sha256sum -c expected
unzip -p "$asset" alx > alx
test -s alx || fail '原生程序为空'
# ELF64 little-endian, then e_machine at offset 18. Emulation can hide a wrong binary.
elf=$(od -An -tx1 -N6 alx | tr -d '[:space:]')
cpu=$(od -An -tx1 -j18 -N2 alx | tr -d '[:space:]')
[ "$elf" = 7f454c460201 ] && [ "$cpu" = "$machine" ] || fail "原生程序与 Linux/$arch 不匹配"
chmod 0755 alx
mv alx "$out/alx"
printf '%s\n' "$version" > "$out/version"
