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
  // gh release list 不支持 assets 字段，只能走 API 取完整 release 信息。
  const output = execFileSync('gh', ['api', `repos/${repository}/releases?per_page=100`], { encoding: 'utf8' })
  return JSON.parse(output).map(release => ({
    tagName: release.tag_name,
    isDraft: release.draft,
    isPrerelease: release.prerelease,
    assets: Array.isArray(release.assets) ? release.assets.map(asset => ({ name: asset.name })) : [],
  }))
}

function packageName(version, arch) {
  return `GitHubDesktop-${version}-zh-CN-macos-${arch}.zip`
}

// 只把两个架构的压缩包都上传成功的版本算进历史，避免死链。
function hasPackages(version, release) {
  const assets = Array.isArray(release.assets) ? release.assets : null
  if (assets === null) return true
  const names = new Set(assets.map(asset => asset.name))
  return names.has(packageName(version, 'arm64')) && names.has(packageName(version, 'x64'))
}

function versionsFrom(releases) {
  const versions = []
  for (const release of releases) {
    if (release.isDraft || release.isPrerelease) continue
    const match = /^desktop-(\d+\.\d+\.\d+)-zh-CN$/.exec(release.tagName || '')
    if (!match || !hasPackages(match[1], release)) continue
    versions.push(match[1])
  }
  return [...new Set(versions)]
}

function compareVersions(left, right) {
  const a = left.split('.').map(Number), b = right.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

function downloadUrl(repository, version, arch) {
  return `https://github.com/${repository}/releases/download/desktop-${version}-zh-CN/${packageName(version, arch)}`
}

function statsBlock(report, version, autoCount = 0) {
  const uniqueCount = new Set(report.applied.map(x => x.text)).size
  const replacementCount = Object.values(report.files).reduce((sum, file) => sum + file.occurrences, 0)
  const pendingCount = report.pendingCandidates.length
  return [
    '<!-- localization-stats:start -->',
    '| 项目 | 数量 |',
    '| --- | ---: |',
    `| 匹配的不同文案 | ${uniqueCount} 条 |`,
    `| 实际文本替换 | ${replacementCount} 处 |`,
    `| 待审核候选 | ${pendingCount} 条 |`,
    `| 自动翻译词条 | ${autoCount} 条 |`,
    `| 目标版本 | ${version} |`,
    '| 支持架构 | arm64 / x64 |',
    '<!-- localization-stats:end -->',
  ].join('\n')
}

function countAutoEntries(dictionaryPath) {
  const dictionary = JSON.parse(fs.readFileSync(dictionaryPath, 'utf8'))
  return dictionary.entries.filter(entry => entry.auto === true).length
}

function historyBlock(repository, version, older) {
  const rows = [`| ${version}（最新） | [arm64](${downloadUrl(repository, version, 'arm64')}) / [x64](${downloadUrl(repository, version, 'x64')}) |`]
  for (const item of older) {
    rows.push(`| ${item} | [arm64](${downloadUrl(repository, item, 'arm64')}) / [x64](${downloadUrl(repository, item, 'x64')}) |`)
  }
  return [
    '<!-- localization-history:start -->',
    '| GitHub Desktop 版本 | 下载 |',
    '| --- | --- |',
    ...rows,
    '<!-- localization-history:end -->',
  ].join('\n')
}

function replaceBlock(readme, name, block) {
  const pattern = new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`)
  if ((readme.match(new RegExp(pattern.source, 'g')) || []).length !== 1) throw new Error(`README.md 中的 ${name} 标记缺失或重复`)
  return readme.replace(pattern, block)
}

function run({ reportPath, version, repository, readmePath = 'README.md', releases, dictionaryPath = path.join(__dirname, '..', 'locales', 'zh-CN.json') }) {
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'))
  const autoCount = countAutoEntries(dictionaryPath)
  const releaseList = releases || listReleases(repository)
  const versions = versionsFrom(releaseList)
  if (!versions.includes(version)) versions.push(version)
  const older = versions.filter(item => compareVersions(item, version) < 0).sort((a, b) => compareVersions(b, a)).slice(0, 4)

  let readme = fs.readFileSync(readmePath, 'utf8')
  const badge = `[![GitHub Desktop ${version}](https://img.shields.io/badge/GitHub_Desktop-${version}-blue)](https://github.com/${repository}/releases/tag/desktop-${version}-zh-CN)`
  const badgePattern = /^\[!\[GitHub Desktop [^\]]+\]\([^)]*\)\]\([^)]*\)\r?$/m
  if ((readme.match(badgePattern) || []).length !== 1) throw new Error('README.md 中的版本徽章缺失或重复')
  readme = readme.replace(badgePattern, badge)
  readme = replaceBlock(readme, 'localization-stats', statsBlock(report, version, autoCount))
  readme = replaceBlock(readme, 'localization-history', historyBlock(repository, version, older))
  fs.writeFileSync(readmePath, readme)

  const uniqueCount = new Set(report.applied.map(x => x.text)).size
  const replacementCount = Object.values(report.files).reduce((sum, file) => sum + file.occurrences, 0)
  return { uniqueCount, replacementCount, pendingCount: report.pendingCandidates.length, autoCount, versions: older }
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  if (!options.report || !options.version || !options.repo) throw new Error('需要 --report、--version 和 --repo')
  const releases = options.releases ? JSON.parse(fs.readFileSync(options.releases, 'utf8')) : undefined
  const result = run({
    reportPath: options.report,
    version: options.version,
    repository: options.repo,
    readmePath: path.resolve(options.readme || 'README.md'),
    releases,
  })
  console.log(`README 已更新：${result.uniqueCount} 条文案 / ${result.replacementCount} 处替换 / ${result.pendingCount} 条候选 / ${result.autoCount} 条自动翻译词条`)
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(`更新统计失败：${error.message}`)
    process.exitCode = 1
  }
}

module.exports = { versionsFrom, compareVersions, downloadUrl, hasPackages, packageName, run, statsBlock, historyBlock, countAutoEntries }
