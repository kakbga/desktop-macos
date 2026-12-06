#!/bin/bash
# 恢复 GitHub Desktop 原版文件。
set -eu
cd "$(dirname "$0")" || exit 1
. ./package-info.sh
. ./common.sh

CHECK_ONLY=0
for argument in "$@"; do
  case "${argument}" in
    --check) CHECK_ONLY=1 ;;
    *) die "未知参数：${argument}" ;;
  esac
done

resolve_app
assert_app_version
assert_app_closed
ensure_writable

BACKUP="${RES}/.zh-cn-backup"
if [ ! -d "${BACKUP}" ]; then
  info '没有找到汉化备份，程序可能没有安装汉化。'
  exit 0
fi

for file in ${PATCH_FILES}; do
  [ -f "${BACKUP}/${file}" ] || die "缺少原版备份：${file}"
  [ "$(sha256_of "${BACKUP}/${file}")" = "$(original_sha "${file}")" ] || die "原版备份校验失败：${file}"
done

if [ "${CHECK_ONLY}" = 1 ]; then
  info '原版备份校验通过，未修改任何文件。'
  exit 0
fi

lock_patch
trap 'unlock_patch' EXIT INT TERM

for file in ${PATCH_FILES}; do
  temporary="${RES}/.${file}.zh-cn.tmp"
  cp "${BACKUP}/${file}" "${temporary}" || die "写入失败：${file}"
  if [ "$(sha256_of "${temporary}")" != "$(original_sha "${file}")" ]; then
    rm -f "${temporary}"
    die "复制校验失败：${file}"
  fi
  mv -f "${temporary}" "${RES}/${file}" || die "恢复失败：${file}"
  [ "$(sha256_of "${RES}/${file}")" = "$(original_sha "${file}")" ] || die "恢复后校验失败：${file}"
done

resign_app
info "GitHub Desktop ${PACKAGE_VERSION} 已恢复原版，备份仍保留在 ${BACKUP}。"
