'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { localizeMenuRoles, loadDictionary, packageReadme, pruneOldVersions } = require('../generate.cjs')

test('菜单 role 会补上中文 label', () => {
  const source = 'const menu=[{role:"services",submenu:[]},{role:"hide"}];'
  const originalWarn = console.warn
  console.warn = () => {}
  let result
  try {
    result = localizeMenuRoles(source)
  } finally {
    console.warn = originalWarn
  }
  assert.match(result, /role:"services",label:"服务"/)
  assert.match(result, /role:"hide",label:"隐藏 GitHub Desktop"/)
})

test('菜单结构次数不符时保持原样', () => {
  const source = 'const menu=[{role:"hide"},{role:"hide"}];'
  const originalWarn = console.warn
  console.warn = () => {}
  try {
    assert.equal(localizeMenuRoles(source), source)
  } finally {
    console.warn = originalWarn
  }
})

test('词典可以正常加载', () => {
  const entries = loadDictionary(path.resolve(__dirname, '..', '..', 'locales', 'zh-CN.json'))
  assert.ok(entries.size > 1000)
})

test('包内 README 使用 LF 换行', () => {
  const text = packageReadme({ manifest: { version: '4.0.0', arch: 'arm64' }, unique: 1, occurrences: 2 })
  assert.equal(text.includes('\r'), false)
})

test('dist 只保留最新两个版本', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mac-prune-'))
  for (const name of ['app-4.0.0-arm64', 'app-4.0.0-x64', 'app-4.0.1-arm64', 'app-4.0.2-arm64']) {
    fs.mkdirSync(path.join(directory, name))
  }
  for (const name of ['GitHubDesktop-4.0.0-zh-CN-macos-arm64.zip', 'GitHubDesktop-4.0.1-zh-CN-macos-arm64.zip', 'GitHubDesktop-4.0.2-zh-CN-macos-arm64.zip']) {
    fs.writeFileSync(path.join(directory, name), '')
  }
  pruneOldVersions(directory, '4.0.2')
  assert.deepEqual(
    fs.readdirSync(directory).sort(),
    ['GitHubDesktop-4.0.1-zh-CN-macos-arm64.zip', 'GitHubDesktop-4.0.2-zh-CN-macos-arm64.zip', 'app-4.0.1-arm64', 'app-4.0.2-arm64'].sort(),
  )
  fs.rmSync(directory, { recursive: true, force: true })
})
