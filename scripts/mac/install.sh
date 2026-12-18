#!/bin/bash
# 安装简体中文汉化。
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
assert_app_arch
assert_app_closed
ensure_writable

for file in ${PATCH_FILES}; do
  [ -f "resources/app/${file}" ] || die "汉化包缺少文件：${file}"
  [ "$(sha256_of "resources/app/${file}")" = "$(translated_sha "${file}")" ] || die "汉化包文件已损坏：${file}"
done

BACKUP="${RES}/.zh-cn-backup"
all_translated=1
for file in ${PATCH_FILES}; do
  current="$(sha256_of "${RES}/${file}")"
  if [ "${current}" = "$(translated_sha "${file}")" ]; then
    continue
  fi
  if [ "${current}" = "$(original_sha "${file}")" ]; then
    all_translated=0
    continue
  fi
  die "当前文件与该汉化包不匹配：${file}。请使用对应版本的原版文件，或先运行 restore.command"
done

if [ "${all_translated}" = 1 ]; then
  info '此版本已安装相同汉化包。'
  exit 0
fi
if [ "${CHECK_ONLY}" = 1 ]; then
  info '校验通过，未修改任何文件。'
  exit 0
fi

if [ ! -d "${BACKUP}" ]; then
  info '正在备份原版文件…'
  temporary_backup="${RES}/.zh-cn-backup-tmp.$$"
  rm -rf "${temporary_backup}"
  mkdir "${temporary_backup}" || die '无法创建备份目录'
  for file in ${PATCH_FILES}; do
    cp -p "${RES}/${file}" "${temporary_backup}/${file}" || die "备份失败：${file}"
    [ "$(sha256_of "${temporary_backup}/${file}")" = "$(original_sha "${file}")" ] || die "备份校验失败：${file}"
  done
  cp -p manifest.json "${temporary_backup}/backup-manifest.json" || die '备份 manifest 失败'
  mv "${temporary_backup}" "${BACKUP}" || { rm -rf "${temporary_backup}"; die '无法保存备份'; }
else
  for file in ${PATCH_FILES}; do
    [ -f "${BACKUP}/${file}" ] || die "缺少原版备份：${file}"
    [ "$(sha256_of "${BACKUP}/${file}")" = "$(original_sha "${file}")" ] || die "原版备份校验失败：${file}"
  done
  [ -f "${BACKUP}/backup-manifest.json" ] || die '缺少备份清单 backup-manifest.json'
fi

lock_patch
trap 'unlock_patch' EXIT INT TERM

for file in ${PATCH_FILES}; do
  temporary="${RES}/.${file}.zh-cn.tmp"
  cp "resources/app/${file}" "${temporary}" || { rm -f "${temporary}"; die "写入失败：${file}"; }
  if [ "$(sha256_of "${temporary}")" != "$(translated_sha "${file}")" ]; then
    rm -f "${temporary}"
    die "复制后校验失败：${file}"
  fi
  if ! mv -f "${temporary}" "${RES}/${file}"; then
    rm -f "${temporary}"
    cp -p "${BACKUP}/${file}" "${RES}/${file}"
    die "替换失败：${file}，已恢复原文件"
  fi
  if [ "$(sha256_of "${RES}/${file}")" != "$(translated_sha "${file}")" ]; then
    cp -p "${BACKUP}/${file}" "${RES}/${file}"
    die "安装后校验失败：${file}，已恢复原文件"
  fi
done

resign_app
info "GitHub Desktop ${PACKAGE_VERSION} 汉化已安装。"
info "原版备份：${BACKUP}"
info '提示：已安装汉化时应用内自动更新会因签名校验失败而不可用；升级请先安装官方新版，再安装对应版本的汉化包。'
