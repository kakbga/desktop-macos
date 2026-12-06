#!/bin/bash
# 双击运行：安装简体中文汉化。
cd "$(dirname "$0")" || exit 1
status=0
/bin/bash ./install.sh "$@" || status=$?
echo
read -n 1 -s -r -p '按任意键关闭窗口…' || true
exit "${status}"
