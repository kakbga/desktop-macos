# GitHub Desktop macOS 简体中文汉化工具

[![GitHub Desktop 4.0.1](https://img.shields.io/badge/GitHub_Desktop-4.0.1-blue)](https://github.com/kakbga/desktop-macos/releases/tag/desktop-4.0.1-zh-CN)
[![GitHub Actions](https://img.shields.io/github/actions/workflow/status/kakbga/desktop-macos/update-language-pack.yml?branch=main&label=GitHub%20Actions&logo=github)](https://github.com/kakbga/desktop-macos/actions/workflows/update-language-pack.yml)
[![MIT License](https://img.shields.io/badge/License-MIT-green)](LICENSE)
[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-339933)](https://nodejs.org/zh-cn/download)

本仓库提供 macOS 版 GitHub Desktop 的简体中文词典、汉化包生成工具，以及可直接安装的汉化补丁。

汉化对象是程序包内的 `resources/app/main.js` 和 `resources/app/renderer.js`，由脚本按 source map 精确替换界面文案，并在替换后校验程序结构不变。崩溃页面 `crash.js` 不在处理范围内。

Electron 的内置菜单角色（`Window`、`Help`、`Minimize`、`Zoom`、`Services`、`Hide…`、`Quit…` 等）默认使用英文标签，不会随系统语言变化，生成器会在 `main.js` 里给这些项补上中文 label。

## 汉化统计

<!-- localization-stats:start -->
| 项目 | 数量 |
| --- | ---: |
| 匹配的不同文案 | 2017 条 |
| 实际文本替换 | 2590 处 |
| 待审核候选 | 143 条 |
| 自动翻译词条 | 4 条 |
| 目标版本 | 4.0.1 |
| 支持架构 | arm64 / x64 |
<!-- localization-stats:end -->

统计数据由 GitHub Actions 从对应版本的翻译报告同步。待审核候选大多是错误提示、日志、代码片段、产品名或快捷键，不代表界面上漏翻的完整文案。

## 两个架构

macOS 版有 Apple 芯片（arm64）和 Intel（x64）两个官方安装包。两个安装包里的文件并不完全相同，以3.7.2 为例实测结果：

| 文件 | arm64 | x64 | 是否相同 |
| --- | ---: | ---: | --- |
| `main.js` | 233,236 字节 | 233,236 字节 | 完全相同（SHA-256 一致） |
| `renderer.js` | 4,052,794 字节 | 4,052,782 字节 | 不同，相差 12 字节 |
| `crash.js` | 145,404 字节 | 145,404 字节 | 完全相同（不参与汉化） |

`main.js` 两个架构通用，汉化结果也相同；`renderer.js` 的唯一差异是更新源地址——arm64 里是 `.../desktop/desktop/arm64/latest`，x64 里是 `.../desktop/desktop/latest`，所以原始文件和汉化结果都不同。`crash.js` 虽然相同，但生成器不处理它。

因此汉化包按架构分别生成：

- `GitHubDesktop-版本号-zh-CN-macos-arm64.zip`
- `GitHubDesktop-版本号-zh-CN-macos-x64.zip`

词典 `locales/zh-CN.json` 两个架构共用。下载与自己的机器匹配的那一个，安装脚本会校验架构，不匹配会拒绝安装。

## 安装或恢复

1. 完全退出 GitHub Desktop。
2. 解压对应架构的汉化包，进入 `app-版本号-架构` 文件夹。
3. 双击 `install.command` 安装；如果提示无法执行，在该目录的终端里运行 `chmod +x install.command` 后再双击。
4. 恢复英文界面：双击同一文件夹里的 `restore.command`。

安装脚本会校验版本、架构和原文件哈希，并在替换前把原版文件备份到 `Contents/Resources/app/.zh-cn-backup`。架构校验读取的是 App 自身二进制（`lipo`），不是当前系统架构，所以在 Apple 芯片上通过 Rosetta 运行 x64 版时也能安装对应的 x64 包。更新同一版本的汉化时，先运行旧包的 `restore.command`，再运行新包的 `install.command`。不要混用不同版本或不同架构的包。

从网上下载的 zip 解压后，`install.command` 可能带隔离属性被 Gatekeeper 拦截。双击后如果提示“Apple 无法验证”，打开“系统设置 → 隐私与安全性”，在下方找到被拦截的 `install.command`，点“仍要打开”，然后重新双击即可。

如果 GitHub Desktop 装在 `/Applications` 之外，可以用环境变量指定：

```bash
APP_PATH="$HOME/Applications/GitHub Desktop.app" ./install.sh
```

没有写入权限时用 `sudo bash install.sh`。

## 历史版本

<!-- localization-history:start -->
| GitHub Desktop 版本 | 下载 |
| --- | --- |
| 4.0.1（最新） | [arm64](https://github.com/kakbga/desktop-macos/releases/download/desktop-4.0.1-zh-CN/GitHubDesktop-4.0.1-zh-CN-macos-arm64.zip) / [x64](https://github.com/kakbga/desktop-macos/releases/download/desktop-4.0.1-zh-CN/GitHubDesktop-4.0.1-zh-CN-macos-x64.zip) |
| 4.0.0 | [arm64](https://github.com/kakbga/desktop-macos/releases/download/desktop-4.0.0-zh-CN/GitHubDesktop-4.0.0-zh-CN-macos-arm64.zip) / [x64](https://github.com/kakbga/desktop-macos/releases/download/desktop-4.0.0-zh-CN/GitHubDesktop-4.0.0-zh-CN-macos-x64.zip) |
| 3.7.2 | [arm64](https://github.com/kakbga/desktop-macos/releases/download/desktop-3.7.2-zh-CN/GitHubDesktop-3.7.2-zh-CN-macos-arm64.zip) / [x64](https://github.com/kakbga/desktop-macos/releases/download/desktop-3.7.2-zh-CN/GitHubDesktop-3.7.2-zh-CN-macos-x64.zip) |
<!-- localization-history:end -->

## 签名与自动更新

macOS 的 `.app` 经过签名和公证。替换其中的 JavaScript 文件会让 GitHub 的原签名失效，安装脚本会在最后用 ad-hoc 重新签名（`codesign --force --deep --sign -`）；如果失败，程序通常仍可启动，必要时在终端手动执行该命令。

因此**安装汉化后，GitHub Desktop 的应用内自动更新会失败**，通常提示 `Code signature … did not pass validation`（代码未能满足指定的代码要求）：更新器会用当前应用的代码签名要求去校验下载的官方包，而 ad-hoc 重签后的应用已经和 GitHub 官方签名不一致。`restore.command` 不会恢复 GitHub 的原签名，所以也不能让应用内更新恢复可用。

升级时请直接下载官方新版 GitHub Desktop 安装包（替换现有应用），再安装对应版本的汉化包；旧包会因为版本或哈希不匹配而拒绝安装。

## 自动构建

GitHub Actions 每天北京时间 8:00 检查 GitHub Desktop 官方最新稳定版，发现新版本时下载官方 macOS 安装包，生成 arm64 和 x64 两个汉化包并发布到 Releases；当前版本已有对应 Release 时跳过。手动运行工作流时可勾选 `force`，强制重建并更新同一版本的 Release。

工作流在 macOS runner 上执行 `generate-latest.sh`：`scripts/download-latest.cjs` 下载官方两个架构的 zip，只解出 `Contents/Resources/app`，生成后打包成 `GitHubDesktop-版本号-zh-CN-macos-架构.zip`，最后用 `scripts/update-stats.cjs` 同步本文件的统计和历史版本。`dist/` 里的解包目录会随统计一起提交进仓库，ZIP 文件不入库。

[查看 Actions 运行记录](https://github.com/kakbga/desktop-macos/actions/workflows/update-language-pack.yml) · [查看 Releases](https://github.com/kakbga/desktop-macos/releases)

## 自动翻译（DeepL）

工作流在生成候选后会调用 `scripts/translate-ui-candidates.cjs`，把 source map 判定为渲染文案的候选交给 DeepL，写入词典后重新生成 arm64 和 x64 两个包。

使用前在仓库 **Settings → Secrets and variables → Actions** 新建 `DEEPL_AUTH_KEY`。以 `:fx` 结尾的免费版 Key 走 `api-free.deepl.com`，其他 Key 走 `api.deepl.com`；也可以用 `DEEPL_API_URL` 指定端点。没有配置时只记录 warning 并跳过，不影响打包。

只翻译 `app/src/ui` 下、确实会渲染到界面的字符串；日志、报错、代码片段、文件名、快捷键和产品名会被过滤。译文写入前会校验空译文、未翻译、不含中文和产品名被改动的情况，不通过的候选继续留在待审核清单。自动生成的新词条带 `"auto": true` 标记，已有词条只补充来源，不覆盖人工译文。

翻译脚本还会在包内生成 `auto-translation-report.json`：`summary` 记录候选、翻译、跳过和词典中 `auto` 词条的数量，`translated` 是本次译文，`skipped` 是被过滤的候选及原因，`autoEntries` 是词典里所有自动翻译词条的累计清单。即使这次没有候选需要翻译也会生成。

## 本地构建

需要 Node.js 22 或更高版本，建议在 macOS 上执行（打包用到 `ditto`，下载解包用系统自带的 `unzip`）。

| 命令 | 作用 | 额外要求 |
| --- | --- | --- |
| `./generate.sh` | 用本机已安装的 GitHub Desktop 生成，默认读取 `/Applications/GitHub Desktop.app`，只生成一个架构。 | 该版本已装汉化时，先运行对应包的 `restore.command` 恢复原版。 |
| `./generate-latest.sh` | 从 GitHub 官方下载最新 macOS 安装包，生成 arm64 和 x64 两个架构。 | 无，macOS 自带 `unzip`/`ditto`。 |

两个脚本都会调用自动翻译；没有设置 `DEEPL_AUTH_KEY` 时会跳过翻译、照常生成和打包。想临时启用一次，把 Key 加到命令前面即可，不需要写进配置：

```bash
DEEPL_AUTH_KEY='你的Key' ./generate.sh
DEEPL_AUTH_KEY='你的Key' ./generate-latest.sh
```

`generate.sh` 还可以指定安装位置或架构（`generate-latest.sh` 不需要参数）：

```bash
./generate.sh --app "/path/to/GitHub Desktop.app" --arch arm64
```

`--app` 可以指向 `GitHub Desktop.app`、`Contents/Resources/app` 或解压出来的 `app-x.y.z` 目录；不传 `--arch` 时会读取原生模块的 Mach-O 头自动判断。

首次运行如果提示 `Permission denied`，先执行 `chmod +x generate.sh scripts/mac/*.sh scripts/mac/*.command`，或者改用 `bash generate.sh`。

也可以直接调用生成器（只生成目录，不打包 ZIP）：

```bash
node scripts/generate.cjs --app "/Applications/GitHub Desktop.app" --arch arm64
```

成功后产物位于：

```text
dist/
├── app-版本号-架构/          # 解压后的汉化包
└── GitHubDesktop-版本号-zh-CN-macos-架构.zip
```

`app-版本号-架构/` 解包目录会随工作流同步提交到仓库，ZIP 不入库；同版本重复构建会覆盖同名产物，`dist` 最多保留最新两个版本，更旧的目录会被自动删除。生成器会输出匹配的文案数、替换处数和待审核候选数，详细结果见包内的 `translation-report.json` 和 `auto-translation-report.json`。

修改脚本后可以运行 `npm test` 验证候选筛选、菜单补标签、统计更新等逻辑；工作流也会在生成前跑一遍测试和 `bash -n` 语法检查。

下载脚本默认从 GitHub 官方 release 下载最新 macOS 包；如果本机已有官方 zip，放到 `work/upstream/GitHub.Desktop-arm64.zip` 和 `GitHub.Desktop-x64.zip`，脚本会直接复用，想强制重新下载可执行 `node scripts/download-latest.cjs --force`。需要代理时自行配置 `HTTPS_PROXY`，脚本不做额外处理。

## 审核和补充翻译

包内的 `pending-ui-strings.json` 是待审核候选清单。macOS 版使用独立维护的词典 `locales/zh-CN.json`，不与 Windows 版共用；两个平台的菜单、右键菜单和部分对话框文案不同，mac 上会有一批平台特有的候选，例如：

- 菜单：`Settings…`、`About GitHub Desktop`、`Install Command Line Tool…`
- 右键菜单：`Reveal in Finder`、`Open in Shell`、`Copy Repo Name`

确认是用户界面文案后，在词典的 `entries` 数组中添加词条：

```json
{
  "text": "Reveal in Finder",
  "translation": "在访达中显示",
  "sources": ["app/src/ui/lib/context-menu.ts"]
}
```

`text` 和 `sources` 必须与候选清单中的原文和源码位置一致。若同一原文在不同位置需要不同译法，可加可选的 `sourceTranslations`。

日志、断言、产品名、文件名和快捷键一般不需要翻译。

## 来源与许可

生成器和词典改编自 [kakbga/desktop-tool](https://github.com/kakbga/desktop-tool)（Windows 版），其基础词库和生成器又源自 [Johnserf-Seed](https://github.com/Johnserf-Seed/GitHub-Desktop-Chinese-Language-Pack)。

本项目使用 MIT 许可证。GitHub Desktop 及第三方组件保留各自的许可证。
