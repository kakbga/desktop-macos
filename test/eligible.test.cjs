'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { eligible, validateTranslation, endpointFor } = require('../scripts/translate-ui-candidates.cjs')

function candidate(overrides = {}) {
  return { text: 'Clone this repository to your computer.', source: 'app/src/ui/clone-repository/clone-repository.tsx', displayFragment: true, displayField: null, ...overrides }
}

test('可翻译的界面文案会被选中', () => {
  assert.equal(eligible(candidate()), true)
  assert.equal(eligible(candidate({ text: 'Settings' })), true)
  assert.equal(eligible(candidate({ text: 'OK' })), false)
})

test('技术文本和边缘候选会被过滤', () => {
  const rejected = [
    candidate({ text: 'Name: ' }), // 首尾空格
    candidate({ text: 'GitHub Desktop' }), // 产品名
    candidate({ text: 'Ctrl+Shift+P' }), // 快捷键
    candidate({ text: 'Unable to resolve repository creation destination', displayFragment: false }), // 报错不在渲染位置
    candidate({ text: 'https://example.com' }), // URL
    candidate({ text: 'console.warn("x")' }), // 代码
    candidate({ text: 'Clone this repository.', source: 'app/src/lib/foo.ts' }), // 源码范围外
    candidate({ text: 'Clone this repository.', source: 'app/src/ui/lib/test-ui-components/test-ui-components.ts' }), // 测试专用 UI
    candidate({ text: 'Clone this repository.', displayFragment: false, displayField: null }), // 不渲染
  ]
  for (const item of rejected) assert.equal(eligible(item), false, item.text)
})

test('译文校验会拒绝空、未翻译、无中文和产品名被改动的结果', () => {
  assert.equal(validateTranslation('Open', '打开'), null)
  assert.equal(validateTranslation('Open', ''), 'empty')
  assert.equal(validateTranslation('Open', 'Open'), 'unchanged')
  assert.equal(validateTranslation('Open', 'Apri'), 'no-chinese')
  assert.equal(validateTranslation('Open {name}', '打开 {name}'), null)
  assert.equal(validateTranslation('Open {name}', '打开 {user}'), 'placeholder-changed')
  assert.match(validateTranslation('Open GitHub Desktop.', '打开 GitHub 桌面版。'), /^term-changed:/)
  assert.equal(validateTranslation('Open GitHub Desktop.', '打开 GitHub Desktop。'), null)
})

test('按 Key 类型选择 DeepL 端点', () => {
  const original = process.env.DEEPL_API_URL
  delete process.env.DEEPL_API_URL
  try {
    assert.equal(endpointFor('abc:fx'), 'https://api-free.deepl.com/v2/translate')
    assert.equal(endpointFor('abc'), 'https://api.deepl.com/v2/translate')
    process.env.DEEPL_API_URL = 'http://127.0.0.1:1/v2/translate'
    assert.equal(endpointFor('abc:fx'), 'http://127.0.0.1:1/v2/translate')
  } finally {
    if (original === undefined) delete process.env.DEEPL_API_URL
    else process.env.DEEPL_API_URL = original
  }
})
