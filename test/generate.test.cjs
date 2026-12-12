'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { localizeMenuRoles, loadDictionary, packageReadme } = require('../scripts/generate.cjs')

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
  const entries = loadDictionary(path.resolve(__dirname, '..', 'locales', 'zh-CN.json'))
  assert.ok(entries.size > 1000)
})

test('包内 README 使用 LF 换行', () => {
  const text = packageReadme({ manifest: { version: '4.0.0', arch: 'arm64' }, unique: 1, occurrences: 2 })
  assert.equal(text.includes('\r'), false)
})
