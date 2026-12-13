#!/usr/bin/env node
// 只翻译 source map 判定为渲染文案的候选。词典由人工维护，机器译文会标 auto，
// 并在写入前校验空译文、未翻译、缺少中文和产品名被改动的情况。
const fs = require('node:fs')
const path = require('node:path')

const projectRoot = path.resolve(__dirname, '..')
const dictionaryPath = path.join(projectRoot, 'locales', 'zh-CN.json')
const BATCH_SIZE = 40
const MAX_RETRIES = 3
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/

function parseArgs(args) {
  const options = {}
  for (let i = 0; i < args.length; i += 2) {
    if (!args[i]?.startsWith('--') || !args[i + 1]) throw new Error(`参数无效：${args[i]}`)
    options[args[i].slice(2)] = args[i + 1]
  }
  return options
}

const knownNames = /^(?:GitHub(?: Desktop|\.com| Enterprise)?|GitHub Copilot|Copilot|Git Credential Manager|Git LFS|Git|Azure|Anthropic|OpenAI|Microsoft|Apple|Windows|macOS|Linux|Electron|Node\.js|Atom|Visual Studio Code|VS Code|README(?:\.md)?|LICENSE|\.gitignore|\.gitattributes|main|master|gpt-[\w.-]+|llama\w*)$/i
const shortcutOrCode = /^(?:Ctrl|Control|Shift|Alt|Option|Command|Cmd|Enter|Escape|Esc|Tab|Space|Backspace|Delete|Arrow(?:Up|Down|Left|Right)|(?:\.?[\w-]+\/)+[\w.-]+|[\w.-]+\.(?:app|md|json|ts|tsx|js|yml|yaml|gitignore|git|txt|html|css))$/i
const allCaps = /^[A-Z0-9+]+$/
const oneWordUi = new Set(['Add', 'Back', 'Cancel', 'Close', 'Continue', 'Copy', 'Custom', 'Delete', 'Done', 'Edit', 'Email', 'Finish', 'Filter', 'Help', 'Loading', 'Name', 'Next', 'None', 'Open', 'Path', 'Remove', 'Retry', 'Save', 'Search', 'Select', 'Settings', 'Sign in', 'Unknown', 'Upload'])
// 这些名字在译文里必须原样保留。
const protectedTerms = ['GitHub Desktop', 'GitHub Enterprise', 'GitHub Copilot', 'GitHub', 'Git LFS', 'Git Credential Manager', 'Copilot', 'Atom', 'Azure', 'Anthropic', 'OpenAI', 'Microsoft', 'macOS', 'Windows', 'Linux', 'Node.js']

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function eligible(candidate) {
  if (!candidate || !candidate.source?.startsWith('app/src/ui/')) return false
  if (/\/(?:test-[^/]*|__tests__)\//i.test(candidate.source)) return false
  if (!candidate.displayFragment && !candidate.displayField) return false
  const { text } = candidate
  if (typeof text !== 'string' || !text || text.trim() !== text || text.length > 1200) return false
  if (/https?:\/\/|\b(?:console\.(?:log|warn|error)|ResizeObserver|TODO|FIXME)\b|[{};]/i.test(text)) return false
  if (knownNames.test(text) || shortcutOrCode.test(text) || allCaps.test(text)) return false
  if (!/\s/.test(text) && !oneWordUi.has(text)) return false
  // Incomplete fragments lose context when sent to a translation service.
  if (/^(?:['"`.,:;!?)]|\s)|(?:['"`(])$/.test(text)) return false
  return /[A-Za-z]/.test(text)
}

// 返回 null 表示译文可用，否则返回拒绝原因。
function validateTranslation(source, translation) {
  if (typeof translation !== 'string' || !translation.trim()) return 'empty'
  if (translation.trim() === source.trim()) return 'unchanged'
  if (!CJK.test(translation)) return 'no-chinese'
  const placeholders = value => (value.match(/\{\{[^{}]+\}\}|\$\{[^{}]+\}|\{[A-Za-z_$][\w$.-]*\}|\$[A-Za-z_]\w*|%(?:\([^)]+\))?[#0 +\-]*\d*(?:\.\d+)?[diouxXeEfFgGcrsa]/g) || []).sort()
  if (JSON.stringify(placeholders(source)) !== JSON.stringify(placeholders(translation))) return 'placeholder-changed'
  for (const term of protectedTerms) {
    const pattern = new RegExp(`(?:^|[^A-Za-z0-9])${escapeRegExp(term)}(?:$|[^A-Za-z0-9])`)
    if (pattern.test(source) && !translation.toLowerCase().includes(term.toLowerCase())) return `term-changed:${term}`
  }
  return null
}

function endpointFor(apiKey) {
  if (process.env.DEEPL_API_URL) return process.env.DEEPL_API_URL
  return apiKey.endsWith(':fx')
    ? 'https://api-free.deepl.com/v2/translate'
    : 'https://api.deepl.com/v2/translate'
}

function delay(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds))
}

async function translateBatch(texts, apiKey, endpoint) {
  let lastError
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt) await delay(1000 * 2 ** (attempt - 1))
    let response
    try {
      response = await fetch(endpoint, {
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
    } catch (error) {
      lastError = error
      continue
    }
    if (response.ok) {
      const result = await response.json()
      if (!Array.isArray(result.translations) || result.translations.length !== texts.length) throw new Error('DeepL 返回的翻译数量与请求不匹配。')
      return result.translations.map(item => (typeof item.text === 'string' ? item.text : ''))
    }
    const detail = (await response.text()).slice(0, 200)
    lastError = new Error(`DeepL 翻译失败（HTTP ${response.status}）：${detail}`)
    if (response.status === 429 || response.status >= 500) continue
    const error = new Error(lastError.message)
    error.status = response.status
    throw error
  }
  throw lastError
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (!options.pending) throw new Error('需要 --pending 指定待审核候选 JSON。')
  const pending = JSON.parse(fs.readFileSync(options.pending, 'utf8'))
  const dictionary = JSON.parse(fs.readFileSync(dictionaryPath, 'utf8'))
  const byText = new Map(dictionary.entries.map(entry => [entry.text, entry]))
  const reportPath = path.join(path.dirname(options.pending), 'auto-translation-report.json')
  const warnings = []

  // 和 Windows 版一样，报告始终生成：本次翻译了什么、跳过了什么、词典里已有
  // 哪些 auto 词条，下载汉化包的人不看运行日志也能核对。
  const writeReport = (translated, rejected, added, sourcesAdded) => {
    const filtered = pending.filter(candidate => !eligible(candidate))
    const autoEntries = dictionary.entries
      .filter(entry => entry.auto === true)
      .map(entry => ({ text: entry.text, translation: entry.translation, sources: [...entry.sources] }))
    const report = {
      provider: 'deepl',
      targetLang: 'ZH',
      summary: {
        candidates: pending.length,
        uiCopy: groups.size,
        translated: translated.length,
        added,
        sourcesAdded,
        skipped: filtered.length + rejected.length,
        autoEntries: autoEntries.length,
        warnings: warnings.length,
      },
      translated,
      skipped: [
        ...filtered.map(candidate => ({ text: candidate.text, sources: [candidate.source], reason: 'not-ui-candidate' })),
        ...rejected,
      ],
      autoEntries,
    }
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8')
  }

  // 同一原文可能出现在多个 source，先按原文合并，只请求一次。
  const groups = new Map()
  for (const candidate of pending) {
    if (!eligible(candidate)) continue
    const existing = byText.get(candidate.text)
    if (existing?.sources.includes(candidate.source)) continue
    const group = groups.get(candidate.text) || { text: candidate.text, sources: [] }
    if (!group.sources.includes(candidate.source)) group.sources.push(candidate.source)
    groups.set(candidate.text, group)
  }

  const candidates = [...groups.values()]
  const apiKey = process.env.DEEPL_AUTH_KEY
  if (!apiKey) {
    const message = '未配置 DEEPL_AUTH_KEY，跳过自动翻译。'
    warnings.push(message)
    console.log(message)
    if (process.env.GITHUB_ACTIONS === 'true') console.log(`::warning::${message}在仓库 Settings → Secrets → Actions 中配置后才会自动翻译。`)
    writeReport([], [], 0, 0)
    return
  }
  if (!candidates.length) {
    console.log('没有符合条件且尚未收录的界面文案候选。')
    writeReport([], [], 0, 0)
    return
  }

  const endpoint = endpointFor(apiKey)
  const translations = new Map()
  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    const batch = candidates.slice(i, i + BATCH_SIZE)
    try {
      const results = await translateBatch(batch.map(item => item.text), apiKey, endpoint)
      batch.forEach((item, index) => translations.set(item.text, results[index]))
    } catch (error) {
      if (error.status === 401 || error.status === 403) throw error
      if (error.status === 456) {
        warnings.push('DeepL 本月字符额度已用完，剩余候选本次不翻译。')
        break
      }
      warnings.push(error.message)
      break
    }
  }
  for (const warning of warnings) {
    console.warn(warning)
    if (process.env.GITHUB_ACTIONS === 'true') console.log(`::warning::${warning}`)
  }

  const accepted = []
  const rejected = []
  for (const item of candidates) {
    const reason = validateTranslation(item.text, translations.get(item.text))
    if (reason) rejected.push({ text: item.text, sources: item.sources, reason })
    else accepted.push({ text: item.text, translation: translations.get(item.text), sources: item.sources })
  }

  let added = 0
  let sourcesAdded = 0
  for (const item of accepted) {
    const existing = byText.get(item.text)
    if (existing) {
      existing.sourceTranslations ??= {}
      for (const source of item.sources) {
        if (!existing.sources.includes(source)) {
          existing.sources.push(source)
          sourcesAdded++
        }
        if (!(source in existing.sourceTranslations)) existing.sourceTranslations[source] = item.translation
      }
    } else {
      const entry = { text: item.text, translation: item.translation, sources: [...item.sources], auto: true }
      dictionary.entries.push(entry)
      byText.set(item.text, entry)
      added++
    }
  }

  if (accepted.length) fs.writeFileSync(dictionaryPath, JSON.stringify(dictionary, null, 2) + '\n', 'utf8')
  writeReport(accepted, rejected, added, sourcesAdded)
  console.log(`DeepL 翻译 ${accepted.length} 条界面文案：新增词条 ${added} 条，补充来源 ${sourcesAdded} 处。`)
  if (rejected.length) {
    console.log(`拒绝 ${rejected.length} 条未通过校验的译文：`)
    for (const item of rejected) console.log(`  - ${JSON.stringify(item.text)}（${item.reason}）`)
  }
  if (warnings.length) console.log(`另有 ${warnings.length} 条警告，未完成的候选仍保留待审核。`)
}

if (require.main === module) {
  main().catch(error => {
    console.error(`自动翻译失败：${error.message}`)
    process.exitCode = 1
  })
}

module.exports = { eligible, validateTranslation, translateBatch, endpointFor }
