'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { versionsFrom, hasPackages, packageName, run } = require('../update-stats.cjs')

function release(version, { arm64 = true, x64 = true, draft = false } = {}) {
  const assets = []
  if (arm64) assets.push({ name: packageName(version, 'arm64') })
  if (x64) assets.push({ name: packageName(version, 'x64') })
  return { tagName: `desktop-${version}-zh-CN`, isDraft: draft, isPrerelease: false, assets }
}

test('只统计两个架构都上传成功的版本', () => {
  const versions = versionsFrom([
    release('4.0.0'),
    release('3.9.0', { x64: false }),
    release('3.8.0'),
    release('4.1.0', { draft: true }),
    { tagName: 'desktop-2.0.0-zh-CN', isDraft: false, isPrerelease: false },
    { tagName: 'random-tag', isDraft: false, isPrerelease: false },
  ])
  assert.deepEqual(versions.sort(), ['2.0.0', '3.8.0', '4.0.0'].sort())
})

test('没有 assets 字段时保留版本，避免误删历史', () => {
  assert.equal(hasPackages('4.0.0', { tagName: 'desktop-4.0.0-zh-CN' }), true)
  assert.equal(hasPackages('4.0.0', release('4.0.0', { x64: false })), false)
})

test('更新统计和历史时跳过缺包的版本', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mac-stats-'))
  const readmePath = path.join(directory, 'README.md')
  const reportPath = path.join(directory, 'report.json')
  fs.writeFileSync(
    readmePath,
    [
      '[![GitHub Desktop 3.9.0](https://img.shields.io/badge/GitHub_Desktop-3.9.0-blue)](https://github.com/o/r/releases/tag/desktop-3.9.0-zh-CN)',
      '<!-- localization-stats:start -->',
      'old',
      '<!-- localization-stats:end -->',
      '<!-- localization-history:start -->',
      'old',
      '<!-- localization-history:end -->',
      '',
    ].join('\n'),
  )
  fs.writeFileSync(
    reportPath,
    JSON.stringify({
      applied: [{ text: 'A' }, { text: 'B' }, { text: 'A' }],
      files: { 'main.js': { occurrences: 5 }, 'renderer.js': { occurrences: 7 } },
      pendingCandidates: [{}, {}, {}],
    }),
  )
  const dictionaryPath = path.join(directory, 'zh-CN.json')
  fs.writeFileSync(
    dictionaryPath,
    JSON.stringify({
      entries: [
        { text: 'A', translation: '甲', sources: [], auto: true },
        { text: 'B', translation: '乙', sources: [] },
        { text: 'C', translation: '丙', sources: [], auto: true },
      ],
    }),
  )

  const result = run({
    reportPath,
    version: '4.0.0',
    repository: 'o/r',
    readmePath,
    dictionaryPath,
    releases: [release('4.0.0'), release('3.9.0', { x64: false }), release('3.8.0'), release('3.7.0')],
  })
  assert.equal(result.uniqueCount, 2)
  assert.equal(result.replacementCount, 12)
  assert.equal(result.pendingCount, 3)
  assert.equal(result.autoCount, 2)

  const readme = fs.readFileSync(readmePath, 'utf8')
  assert.match(readme, /GitHub_Desktop-4\.0\.0-blue/)
  assert.match(readme, /\| 匹配的不同文案 \| 2 条 \|/)
  assert.match(readme, /\| 实际文本替换 \| 12 处 \|/)
  assert.match(readme, /\| 待审核候选 \| 3 条 \|/)
  assert.match(readme, /\| 自动翻译词条 \| 2 条 \|/)
  assert.match(readme, /4\.0\.0（最新）/)
  assert.match(readme, /3\.8\.0/)
  assert.match(readme, /3\.7\.0/)
  assert.equal(readme.includes('3.9.0'), false)
  fs.rmSync(directory, { recursive: true, force: true })
})
