#!/bin/bash
# 生成 macOS 汉化包并压缩。
# 用法：./generate.sh [--app "/Applications/GitHub Desktop.app"] [--arch arm64|x64]
set -euo pipefail
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo '需要安装 Node.js 22 或更高版本。' >&2
  exit 1
fi

node scripts/generate.cjs "$@"

directory="$(ls -dt dist/app-* 2>/dev/null | head -n 1 || true)"
if [ -z "${directory}" ]; then
  echo '生成失败：找不到 dist/app-* 目录。' >&2
  exit 1
fi

version="$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([0-9][0-9.]*\)".*/\1/p' "${directory}/manifest.json" | head -n 1)"
arch="$(sed -n 's/.*"arch"[[:space:]]*:[[:space:]]*"\([a-z0-9]*\)".*/\1/p' "${directory}/manifest.json" | head -n 1)"
if [ -z "${version}" ] || [ -z "${arch}" ]; then
  echo '生成失败：无法读取 manifest.json 中的版本或架构。' >&2
  exit 1
fi

# 设置了 DEEPL_AUTH_KEY 时顺便自动翻译；没有设置时脚本会跳过翻译。
pending="${directory}/pending-ui-strings.json"
if [ -f "${pending}" ]; then
  dictionary='locales/zh-CN.json'
  backup="$(mktemp)"
  cp "${dictionary}" "${backup}"
  node scripts/translate-ui-candidates.cjs --pending "${pending}"
  if ! cmp -s "${dictionary}" "${backup}"; then
    echo '词典已更新，重新生成汉化包…'
    node scripts/generate.cjs "$@"
  fi
  rm -f "${backup}"
fi

chmod +x "${directory}/install.sh" "${directory}/restore.sh" "${directory}/install.command" "${directory}/restore.command"
zip="dist/GitHubDesktop-${version}-zh-CN-macos-${arch}.zip"
rm -f "${zip}"
ditto -c -k --sequesterRsrc --keepParent "${directory}" "${zip}"
echo "压缩包：${zip}"
