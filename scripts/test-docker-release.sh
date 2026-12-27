#!/bin/sh
# Offline contract checks for the same download path used inside BuildKit.
set -eu
script="$(cd "$(dirname "$0")" && pwd)/docker-release.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export FIXTURES="$tmp" PATH="$tmp:$PATH"
unset ALX_SUMS_SHA256
cd "$tmp"
cat >curl <<'MOCK'
#!/bin/sh
set -eu
for arg do
  case "$arg" in
    https://github.com/lemonade-lab/alemonx/releases/latest)
      echo https://github.com/lemonade-lab/alemonx/releases/tag/v1.2.3
      exit 0 ;;
    https://github.com/lemonade-lab/alemonx/releases/download/v1.2.3/*)
      file=${arg##*/}
      echo "$file" >> "$FIXTURES/downloads"
      cp "$FIXTURES/$file" "$file"
      exit 0 ;;
  esac
done
exit 1
MOCK
chmod +x curl
reject() {
  if "$script" "$@" >"$tmp/rejected.log" 2>&1; then
    echo "应拒绝的参数意外通过：$*" >&2
    exit 1
  fi
}
[ "$("$script" resolve)" = v1.2.3 ]
[ "$("$script" resolve v1.2.1)" = v1.2.1 ]
reject resolve '../latest'
reject install v1.2.3 armv7 out

for arch in amd64 arm64; do
  case "$arch" in amd64) cpu='\076' ;; arm64) cpu='\267' ;; esac
  # Minimal ELF identification and machine fields. The fixture is never run.
  printf '\177ELF\002\001%012d%b\000' 0 "$cpu" > alx
  zip -q "alx-linux-$arch.zip" alx
  sha256sum "alx-linux-$arch.zip" >> SHA256SUMS
  "$script" install v1.2.3 "$arch" "$tmp/out"
  cmp alx out/alx
  test -x out/alx
  test "$(cat out/version)" = v1.2.3
  "$script" prepare v1.2.3 "$arch" "$tmp/cache"
  cached="cache/v1.2.3/$arch/alx-linux-$arch.zip"
  printf 'broken' > "$cached"
  "$script" prepare v1.2.3 "$arch" "$tmp/cache"
  cmp "$cached" "alx-linux-$arch.zip"
  mv "alx-linux-$arch.zip" saved.zip
  "$script" prepare v1.2.3 "$arch" "$tmp/cache"
  mv saved.zip "alx-linux-$arch.zip"
done
# Simulate the shared BuildKit stage, then both consumers. Each ZIP is
# fetched once and neither target re-fetches the checksum manifest.
: > downloads
"$script" manifest latest "$tmp/manifest"
test "$(cat manifest/version)" = v1.2.3
for arch in amd64 arm64; do
  "$script" install "$(cat manifest/version)" "$arch" "$tmp/$arch" "$tmp/manifest/SHA256SUMS"
  unzip -p "alx-linux-$arch.zip" alx | cmp - "$arch/alx"
done
printf '%s\n' SHA256SUMS alx-linux-amd64.zip alx-linux-arm64.zip | cmp - downloads
cp alx-linux-arm64.zip alx-linux-amd64.zip
reject install v1.2.3 amd64 out
sha256sum alx-linux-amd64.zip > SHA256SUMS
reject install v1.2.3 amd64 out
reject install v1.2.3 arm64 out
sha256sum alx-linux-arm64.zip alx-linux-arm64.zip > SHA256SUMS
reject install v1.2.3 arm64 out
echo '原生包版本、校验清单和架构检查通过'
