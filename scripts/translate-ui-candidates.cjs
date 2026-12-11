#!/usr/bin/env node
// Translate only candidates that the source map identifies as rendered UI text.
const fs = require('node:fs')

const projectRoot = require('node:path').resolve(__dirname, '..')
const dictionaryPath = `${projectRoot}/locales/zh-CN.json`

function parseArgs(args) {
  const options = {}
  for (let i = 0; i < args.length; i += 2) {
    if (!args[i]?.startsWith('--') || !args[i + 1]) throw new Error(`参数无效：${args[i]}`)
    options[args[i].slice(2)] = args[i + 1]
  }
  return options
}

const knownNames = /^(?:GitHub(?: Desktop|\.com| Enterprise)?|GitHub Copilot|Copilot|Git Credential Manager|Git LFS|Git|Azure|Anthropic|OpenAI|Microsoft|Apple|Windows|macOS|Linux|Electron|Node\.js|Atom|Visual Studio Code|VS Code|README(?:\.md)?|LICENSE|\.gitignore|\.gitattributes|main|master|gpt-[\w.-]+|llama\w*)$/i
const shortcutOrCode = /^(?:Ctrl|Control|Shift|Alt|Option|Command|Cmd|Enter|Escape|Esc|Tab|Space|Backspace|Delete|Arrow(?:Up|Down|Left|Right)|[A-Z]+|(?:\.?[\w-]+\/)+[\w.-]+|[\w.-]+\.(?:app|md|json|ts|tsx|js|yml|yaml|gitignore|git|txt|html|css))$/i
const oneWordUi = new Set(['Add', 'Back', 'Cancel', 'Close', 'Continue', 'Copy', 'Custom', 'Delete', 'Done', 'Edit', 'Email', 'Finish', 'Filter', 'Help', 'Loading', 'Name', 'Next', 'None', 'Open', 'Path', 'Remove', 'Retry', 'Save', 'Search', 'Select', 'Settings', 'Sign in', 'Unknown', 'Upload'])

function eligible(candidate) {
  if (!candidate || !candidate.source?.startsWith('app/src/ui/')) return false
  if (!candidate.displayFragment && !candidate.displayField) return false
  const { text } = candidate
  if (typeof text !== 'string' || !text || text.trim() !== text || text.length > 1200) return false
  if (/https?:\/\/|\b(?:console\.(?:log|warn|error)|ResizeObserver|TODO|FIXME)\b|[{};]/i.test(text)) return false
  if (knownNames.test(text) || shortcutOrCode.test(text)) return false
  if (!/\s/.test(text) && !oneWordUi.has(text)) return false
  // Incomplete fragments lose context when sent to a translation service.
  if (/^(?:['"`.,:;!?)]|\s)|(?:['"`(])$/.test(text)) return false
  return /[A-Za-z]/.test(text)
}

async function translateBatch(texts, apiKey) {
  const response = await fetch('https://api-free.deepl.com/v2/translate', {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: texts,
      source_lang: 'EN',
      target_lang: 'ZH',
      context: 'GitHub Desktop user interface. Translate into concise Simplified Chinese. Preserve placeholders, product names, keyboard shortcuts, and code identifiers.',
      split_sentences: '0',
    }),
  })
  if (!response.ok) throw new Error(`DeepL 翻译失败（HTTP ${response.status}）：${await response.text()}`)
  const result = await response.json()
  if (!Array.isArray(result.translations) || result.translations.length !== texts.length) throw new Error('DeepL 返回的翻译数量与请求不匹配。')
  return result.translations.map(item => item.text)
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const pendingPath = options.pending
  if (!pendingPath) throw new Error('需要 --pending 指定待审核候选 JSON。')
  const apiKey = process.env.DEEPL_AUTH_KEY
  if (!apiKey) {
    console.log('未配置 DEEPL_AUTH_KEY，跳过自动翻译。')
    return
  }

  const pending = JSON.parse(fs.readFileSync(pendingPath, 'utf8'))
  const dictionary = JSON.parse(fs.readFileSync(dictionaryPath, 'utf8'))
  const byText = new Map(dictionary.entries.map(entry => [entry.text, entry]))
  const selected = new Map()
  for (const candidate of pending) {
    if (!eligible(candidate)) continue
    const existing = byText.get(candidate.text)
    if (existing?.sources.includes(candidate.source)) continue
    selected.set(`${candidate.source}\0${candidate.text}`, candidate)
  }

  const candidates = [...selected.values()]
  if (!candidates.length) {
    console.log('没有符合条件且尚未收录的界面文案候选。')
    return
  }

  const translations = []
  for (let i = 0; i < candidates.length; i += 40) {
    translations.push(...await translateBatch(candidates.slice(i, i + 40).map(item => item.text), apiKey))
  }

  let added = 0
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]
    const existing = byText.get(candidate.text)
    if (existing) {
      existing.sources.push(candidate.source)
      existing.sourceTranslations ??= {}
      existing.sourceTranslations[candidate.source] = translations[i]
    } else {
      const entry = { text: candidate.text, translation: translations[i], sources: [candidate.source] }
      dictionary.entries.push(entry)
      byText.set(candidate.text, entry)
      added++
    }
  }

  fs.writeFileSync(dictionaryPath, JSON.stringify(dictionary, null, 2) + '\n', 'utf8')
  console.log(`DeepL 已翻译 ${candidates.length} 条界面文案候选，新增词条 ${added} 条；未入选候选仍保留待审核。`)
}

if (require.main === module) {
  main().catch(error => {
    console.error(`自动翻译失败：${error.message}`)
    process.exitCode = 1
  })
}

module.exports = { eligible }
