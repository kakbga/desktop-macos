#!/bin/bash
# 下载官方最新 macOS 包并生成两个架构的汉化包。
set -euo pipefail
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo '需要安装 Node.js 22 或更高版本。' >&2
  exit 1
fi
if ! command -v ditto >/dev/null 2>&1; then
  echo '需要在 macOS 上运行（打包依赖 ditto）。' >&2
  exit 1
fi

node scripts/download-latest.cjs

source=work/upstream/source.json
version="$(node -p "require('./${source}').version")"
arm64="$(node -p "require('./${source}').arm64")"
x64="$(node -p "require('./${source}').x64")"

node scripts/generate.cjs --app "${arm64}" --arch arm64
node scripts/translate-ui-candidates.cjs --pending "dist/app-${version}-arm64/pending-ui-strings.json"
# The auto-translator updates the shared dictionary; regenerate both architectures
# so the published packages and their reports include the new translations.
node scripts/generate.cjs --app "${arm64}" --arch arm64
node scripts/generate.cjs --app "${x64}" --arch x64

for arch in arm64 x64; do
  directory="dist/app-${version}-${arch}"
  [ -d "${directory}" ] || { echo "生成失败：找不到 ${directory}" >&2; exit 1; }
  chmod +x "${directory}/install.sh" "${directory}/restore.sh" "${directory}/install.command" "${directory}/restore.command"
  zip="dist/GitHubDesktop-${version}-zh-CN-macos-${arch}.zip"
  rm -f "${zip}"
  ditto -c -k --sequesterRsrc --keepParent "${directory}" "${zip}"
  echo "压缩包：${zip}"
done
