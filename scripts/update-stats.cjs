#!/usr/bin/env node
// 根据翻译报告和 Release 列表更新 README 里的徽章、统计和历史版本。
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

function parseArgs(argv) {
  const options = {}
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined) throw new Error(`参数无效：${argv[i]}`)
    options[argv[i].slice(2)] = argv[i + 1]
  }
  return options
}

function listReleases(repository) {
  const output = execFileSync('gh', ['release', 'list', '--repo', repository, '--limit', '100', '--json', 'tagName,isDraft,isPrerelease'], { encoding: 'utf8' })
  return JSON.parse(output)
}

function versionsFrom(releases) {
  const versions = []
  for (const release of releases) {
    if (release.isDraft || release.isPrerelease) continue
    const match = /^desktop-(\d+\.\d+\.\d+)-zh-CN$/.exec(release.tagName || '')
    if (match) versions.push(match[1])
  }
  return [...new Set(versions)]
}

function compareVersions(left, right) {
  const a = left.split('.').map(Number), b = right.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

function downloadUrl(repository, version, arch) {
  return `https://github.com/${repository}/releases/download/desktop-${version}-zh-CN/GitHubDesktop-${version}-zh-CN-macos-${arch}.zip`
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  if (!options.report || !options.version || !options.repo) throw new Error('需要 --report、--version 和 --repo')
  const report = JSON.parse(fs.readFileSync(options.report, 'utf8'))
  const uniqueCount = new Set(report.applied.map(x => x.text)).size
  const replacementCount = Object.values(report.files).reduce((sum, file) => sum + file.occurrences, 0)
  const pendingCount = report.pendingCandidates.length
  const version = options.version
  const repository = options.repo
  const readmePath = path.resolve(options.readme || 'README.md')

  const releases = options.releases ? JSON.parse(fs.readFileSync(options.releases, 'utf8')) : listReleases(repository)
  const versions = versionsFrom(releases)
  if (!versions.includes(version)) versions.push(version)
  const older = versions.filter(x => compareVersions(x, version) < 0).sort((a, b) => compareVersions(b, a)).slice(0, 4)

  const statsBlock = [
    '<!-- localization-stats:start -->',
    '| 项目 | 数量 |',
    '| --- | ---: |',
    `| 匹配的不同文案 | ${uniqueCount} 条 |`,
    `| 实际文本替换 | ${replacementCount} 处 |`,
    `| 待审核候选 | ${pendingCount} 条 |`,
    `| 目标版本 | ${version} |`,
    '| 支持架构 | arm64 / x64 |',
    '<!-- localization-stats:end -->',
  ].join('\n')

  const rows = [`| ${version}（最新） | [arm64](${downloadUrl(repository, version, 'arm64')}) / [x64](${downloadUrl(repository, version, 'x64')}) |`]
  for (const item of older) {
    rows.push(`| ${item} | [arm64](${downloadUrl(repository, item, 'arm64')}) / [x64](${downloadUrl(repository, item, 'x64')}) |`)
  }
  const historyBlock = [
    '<!-- localization-history:start -->',
    '| GitHub Desktop 版本 | 下载 |',
    '| --- | --- |',
    ...rows,
    '<!-- localization-history:end -->',
  ].join('\n')

  let readme = fs.readFileSync(readmePath, 'utf8')
  const badge = `[![GitHub Desktop ${version}](https://img.shields.io/badge/GitHub_Desktop-${version}-blue)](https://github.com/${repository}/releases/tag/desktop-${version}-zh-CN)`
  const badgePattern = /^\[!\[GitHub Desktop [^\]]+\]\([^)]*\)\]\([^)]*\)\r?$/m
  if ((readme.match(badgePattern) || []).length !== 1) throw new Error('README.md 中的版本徽章缺失或重复')
  readme = readme.replace(badgePattern, badge)

  const replaceBlock = (name, block) => {
    const pattern = new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`)
    const matches = readme.match(new RegExp(pattern.source, 'g')) || []
    if (matches.length !== 1) throw new Error(`README.md 中的 ${name} 标记缺失或重复`)
    return readme.replace(pattern, block)
  }
  readme = replaceBlock('localization-stats', statsBlock)
  readme = replaceBlock('localization-history', historyBlock)

  fs.writeFileSync(readmePath, readme)
  console.log(`README 已更新：${uniqueCount} 条文案 / ${replacementCount} 处替换 / ${pendingCount} 条候选`)
}

try {
  main()
} catch (error) {
  console.error(`更新统计失败：${error.message}`)
  process.exitCode = 1
}
