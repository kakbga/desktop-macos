GitHub Desktop 4.0.0（macOS Apple 芯片）简体中文汉化包

本包包含 2018 条不同文案，共替换 2591 处。
仍有未翻译的文案；pending-ui-strings.json 是待审核候选清单。

安装：
1. 完全退出 GitHub Desktop。
2. 双击 install.command。
   如果提示“Apple 无法验证 install.command”，打开“系统设置 → 隐私与安全性”，
   在下方找到被拦截的 install.command，点“仍要打开”，然后重新双击。
3. 安装完成后重新打开 GitHub Desktop。

更换或更新同一版本的汉化：先运行旧包的 restore.command，再运行新包的 install.command。
恢复英文界面：双击 restore.command；被拦截时同样在“隐私与安全性”里允许运行。
只支持版本、架构和原文件校验值均匹配的安装，不可混用其他版本。

注意：
- 汉化会修改 GitHub Desktop.app 内的文件，可能破坏其代码签名；安装脚本会尝试 ad-hoc 重新签名。
- GitHub Desktop 自动更新会覆盖汉化，更新后需要用对应版本的包重新安装。
