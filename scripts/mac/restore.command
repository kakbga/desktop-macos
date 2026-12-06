#!/bin/bash
# 双击运行：恢复 GitHub Desktop 英文原版。
cd "$(dirname "$0")" || exit 1
status=0
/bin/bash ./restore.sh "$@" || status=$?
echo
read -n 1 -s -r -p '按任意键关闭窗口…' || true
exit "${status}"
