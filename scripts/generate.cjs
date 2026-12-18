#!/usr/bin/env node
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { candidates, parse, visit, acornVersion } = require('./javascript.cjs')

const projectRoot = path.resolve(__dirname, '..')
const hash = data => crypto.createHash('sha256').update(data).digest('hex')
const json = value => JSON.stringify(value, null, 2) + '\n'
const astJSON = ast => JSON.stringify(ast, (key, value) => ['start', 'end', 'loc', 'raw'].includes(key) ? undefined : value)
const files = ['main.js', 'renderer.js']
const architectures = ['arm64', 'x64']

// Electron 的 role 菜单项没有 label 时用内置英文，只能补 label 才能本地化。
const menuRoleLabels = [
  ['{role:"services",submenu:[]}', '{role:"services",label:"服务",submenu:[]}'],
  ['{role:"hide"}', '{role:"hide",label:"隐藏 GitHub Desktop"}'],
  ['{role:"hideOthers"}', '{role:"hideOthers",label:"隐藏其他"}'],
  ['{role:"unhide"}', '{role:"unhide",label:"全部显示"}'],
  ['{role:"quit"}', '{role:"quit",label:"退出 GitHub Desktop"}'],
  ['{role:"window",submenu:', '{role:"window",label:"窗口",submenu:'],
  ['{role:"minimize"}', '{role:"minimize",label:"最小化"}'],
  ['{role:"zoom"}', '{role:"zoom",label:"缩放"}'],
  ['{role:"close"}', '{role:"close",label:"关闭窗口"}'],
  ['{role:"front"}', '{role:"front",label:"全部置于顶层"}'],
  ['{role:"help",submenu:', '{role:"help",label:"帮助",submenu:'],
]

function localizeMenuRoles(source) {
  let result = source
  for (const [from, to] of menuRoleLabels) {
    const count = result.split(from).length - 1
    if (count !== 1) {
      console.warn(`警告：菜单结构出现 ${count} 次，预期 1 次，已跳过：${from}`)
      continue
    }
    result = result.replace(from, to)
  }
  parse(result)
  return result
}

function versionParts(value) { return value.split('.').map(Number) }
function compareVersions(left, right) {
  const a = versionParts(left), b = versionParts(right)
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

function resolveApp(input) {
  const root = path.resolve(input)
  for (const candidate of [root, path.join(root, 'resources', 'app'), path.join(root, 'Contents', 'Resources', 'app')]) {
    if (fs.existsSync(path.join(candidate, 'package.json')) && fs.existsSync(path.join(candidate, 'renderer.js'))) return candidate
  }
  const versions = fs.readdirSync(root, { withFileTypes: true }).filter(x => x.isDirectory() && /^app-\d+\.\d+\.\d+$/.test(x.name)).sort((a,b) => compareVersions(b.name.slice(4), a.name.slice(4)))
  if (!versions.length) throw new Error('未找到 GitHub Desktop。请使用 --app 指定 GitHub Desktop.app 或 Contents/Resources/app 目录。')
  return resolveApp(path.join(root, versions[0].name))
}

const cpuTypes = { 0x0100000c: 'arm64', 0x01000007: 'x64' }

// 读取 Mach-O 头判断原生模块的架构；普通 PE 文件或不认识的头返回 null。
function readMachOArch(file) {
  let fd
  try {
    fd = fs.openSync(file, 'r')
    const header = Buffer.alloc(32)
    if (fs.readSync(fd, header, 0, 32, 0) < 8) return null
    const magicLE = header.readUInt32LE(0)
    if (magicLE === 0xfeedfacf || magicLE === 0xfeedface) return cpuTypes[header.readUInt32LE(4)] || null
    const magicBE = header.readUInt32BE(0)
    if (magicBE === 0xcafebabe || magicBE === 0xcafebabf) {
      const count = Math.min(header.readUInt32BE(4), 4)
      for (let i = 0; i < count; i++) {
        const offset = 8 + i * 20
        if (offset + 4 > 32) break
        const arch = cpuTypes[header.readUInt32BE(offset)]
        if (arch) return arch
      }
    }
    return null
  } catch {
    return null
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd) } catch {} }
  }
}

function detectArch(input) {
  let entries = []
  try { entries = fs.readdirSync(input) } catch {}
  const preferred = ['desktop-notifications.node', 'keytar.node', 'registry.node', 'koffi.node', 'fs_admin.node'].filter(name => entries.includes(name))
  for (const name of new Set([...preferred, ...entries.filter(name => name.endsWith('.node'))])) {
    const arch = readMachOArch(path.join(input, name))
    if (arch) return arch
  }
  const renderer = fs.readFileSync(path.join(input, 'renderer.js'), 'utf8')
  const matches = (renderer.match(/\/desktop\/desktop\/arm64\/latest/g) || []).length
  return matches >= 2 ? 'arm64' : 'x64'
}

function loadDictionary(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (data.locale !== 'zh-CN' || !Array.isArray(data.entries)) throw new Error('翻译词典格式无效。')
  const entries = new Map()
  for (const entry of data.entries) {
    if (typeof entry.text !== 'string' || !entry.text || typeof entry.translation !== 'string' || !Array.isArray(entry.sources) || !entry.sources.length || entry.sources.some(x => typeof x !== 'string' || !x.startsWith('app/src/'))) throw new Error(`翻译条目无效：${entry.text}`)
    if (entry.sourceTranslations !== undefined && (
      typeof entry.sourceTranslations !== 'object' ||
      entry.sourceTranslations === null ||
      Array.isArray(entry.sourceTranslations) ||
      Object.entries(entry.sourceTranslations).some(([source, translation]) => !entry.sources.includes(source) || typeof translation !== 'string')
    )) throw new Error(`词条按来源设置的翻译无效：${entry.text}`)
    if (entries.has(entry.text)) throw new Error(`翻译词典重复：${entry.text}`)
    entries.set(entry.text, entry)
  }
  return entries
}

function taggedTemplate(ancestors) {
  return ancestors.some((node, index) => node.type === 'TaggedTemplateExpression' && ancestors[index+1] === node.quasi)
}

function pendingCandidate(value, origin, displayFragment) {
  if (!/^app\/src\/(?:ui|main-process\/menu)\//.test(origin.source)) return false
  if (/(?:dispatcher|stores|build-test-menu|\/test-|dds-converter|syntax-highlighting)/.test(origin.source)) return false
  if (displayFragment && value.length <= 1200 && /[A-Za-z]/.test(value) && !/https?:|[{};]/.test(value)) return true
  if (value.length < 4 || value.length > 1200 || /https?:|[{};]|^\[|^--|^[a-z]+-\w+|^(?:Failed|Unknown|Unexpected|Unsupported|Error loading|Tried to|Expecting|Invalid .*type)/.test(value)) return false
  return /[a-z][a-z] (?:[A-Za-z]|$)|^[A-Z][a-z]+(?: [A-Z][a-z]+)*[.!?…]?$/.test(value)
}

function patch(source, mapFile, dictionary) {
  const { ast, list } = candidates(source, mapFile)
  const edits = [], pending = new Map(), applied = new Map()
  for (const { node, value, origin, ancestors, displayFragment, displayField } of list) {
    const entry = dictionary.get(value)
    if (!entry || !entry.sources.includes(origin.source)) {
      if (pendingCandidate(value, origin, displayFragment)) {
        const key = `${origin.source}\0${value}`
        if (!pending.has(key)) pending.set(key, { text: value, source: origin.source, line: origin.line, displayFragment, displayField: displayField ?? null })
      }
      continue
    }
    // Tagged templates can interpret their raw strings as code, selectors, etc.
    if (node.type === 'TemplateElement' && taggedTemplate(ancestors)) continue
    const translation = entry.sourceTranslations?.[origin.source] ?? entry.translation
    const replacement = node.type === 'TemplateElement'
      ? translation.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/\r/g, '\\r').replace(/\n/g, '\\n')
      : JSON.stringify(translation)
    edits.push({ start: node.start, end: node.end, replacement })
    if (node.type === 'TemplateElement') node.value.cooked = translation
    else node.value = translation
    const key = `${value}\0${origin.source}`
    const previous = applied.get(key)
    if (previous) previous.occurrences++
    else applied.set(key, { text: value, translation, source: origin.source, occurrences: 1 })
  }
  const occurrences = edits.length
  let result = source
  edits.sort((a,b) => b.start - a.start)
  for (let i = 0; i < edits.length; i++) {
    const edit = edits[i]
    if (i && edit.end > edits[i-1].start) throw new Error('检测到重叠的翻译范围。')
    result = result.slice(0, edit.start) + edit.replacement + result.slice(edit.end)
  }
  if (astJSON(ast) !== astJSON(parse(result))) throw new Error('翻译后的程序结构校验失败，已停止生成。')
  return { result, occurrences, applied: [...applied.values()], pending: [...pending.values()] }
}

// 安装脚本不依赖 jq，直接 source 这个文件读取版本和哈希。
function packageInfo(manifest) {
  const quote = value => `'${value}'`
  const lines = [
    '# 由 scripts/generate.cjs 生成，请勿手动修改。',
    `PACKAGE_VERSION=${quote(manifest.version)}`,
    `PACKAGE_ARCH=${quote(manifest.arch)}`,
    `PATCH_FILES=${quote(files.join(' '))}`,
    '',
    'original_sha() {',
    '  case "$1" in',
  ]
  for (const file of files) lines.push(`    ${file}) printf '%s' ${quote(manifest.files[file].originalSha256)} ;;`)
  lines.push('  esac', '}', '', 'translated_sha() {', '  case "$1" in')
  for (const file of files) lines.push(`    ${file}) printf '%s' ${quote(manifest.files[file].translatedSha256)} ;;`)
  lines.push('  esac', '}')
  return lines.join('\n') + '\n'
}

function packageReadme({ manifest, unique, occurrences }) {
  const chip = manifest.arch === 'arm64' ? 'Apple 芯片' : 'Intel'
  return [
    `GitHub Desktop ${manifest.version}（macOS ${chip}）简体中文汉化包`,
    '',
    `本包包含 ${unique} 条不同文案，共替换 ${occurrences} 处。`,
    '仍有未翻译的文案；pending-ui-strings.json 是待审核候选清单。',
    '',
    '安装：',
    '1. 完全退出 GitHub Desktop。',
    '2. 双击 install.command。',
    '   如果提示“Apple 无法验证 install.command”，打开“系统设置 → 隐私与安全性”，',
    '   在下方找到被拦截的 install.command，点“仍要打开”，然后重新双击。',
    '3. 安装完成后重新打开 GitHub Desktop。',
    '',
    '更换或更新同一版本的汉化：先运行旧包的 restore.command，再运行新包的 install.command。',
    '恢复英文界面：双击 restore.command；被拦截时同样在“隐私与安全性”里允许运行。',
    '只支持版本、架构和原文件校验值均匹配的安装，不可混用其他版本。',
    '',
    '注意：',
    '- 汉化会修改 GitHub Desktop.app 内的文件，可能破坏其代码签名；安装脚本会尝试 ad-hoc 重新签名。',
    '- GitHub Desktop 自动更新会覆盖汉化，更新后需要用对应版本的包重新安装。',
    '',
  ].join('\n')
}

// dist 只保留最新两个版本，更旧的解包目录和压缩包一起清理。
function pruneOldVersions(output, currentVersion) {
  const outputDir = path.resolve(output)
  if (!fs.existsSync(outputDir)) return
  const versionOf = name => {
    const match = /^app-(\d+\.\d+\.\d+)(?:-.*)?$/.exec(name)
    return match ? match[1] : null
  }
  const versions = new Set()
  for (const name of fs.readdirSync(outputDir)) {
    const version = versionOf(name)
    if (version) versions.add(version)
  }
  const ordered = [...new Set([currentVersion, ...[...versions].sort(compareVersions).reverse()])]
  const keep = new Set(ordered.slice(0, 2))
  for (const name of fs.readdirSync(outputDir)) {
    const version = versionOf(name)
    if (version && !keep.has(version)) {
      fs.rmSync(path.join(outputDir, name), { recursive: true, force: true })
      continue
    }
    const zip = /^GitHubDesktop-(\d+\.\d+\.\d+)-.*\.zip$/.exec(name)
    if (zip && !keep.has(zip[1])) fs.rmSync(path.join(outputDir, name), { force: true })
  }
}

function generate({ app, output, arch, dictionaryPath = path.join(projectRoot, 'locales', 'zh-CN.json') }) {
  const input = resolveApp(app)
  const metadata = JSON.parse(fs.readFileSync(path.join(input, 'package.json'), 'utf8'))
  if (metadata.name !== 'desktop' || metadata.productName !== 'GitHub Desktop' || !/^\d+\.\d+\.\d+$/.test(metadata.version)) throw new Error('输入目录不是支持的 GitHub Desktop 正式版。')
  const detectedArch = detectArch(input)
  const resolvedArch = arch || detectedArch
  if (!architectures.includes(resolvedArch)) throw new Error(`架构无效：${resolvedArch}（可选 ${architectures.join('、')}）`)
  if (arch && arch !== detectedArch) console.warn(`警告：指定架构 ${arch} 与包内识别结果 ${detectedArch} 不一致，请确认。`)
  const backup = path.join(input, '.zh-cn-backup', 'backup-manifest.json')
  if (fs.existsSync(backup)) {
    const saved = JSON.parse(fs.readFileSync(backup, 'utf8').replace(/^\uFEFF/, ''))
    if (saved.version !== metadata.version || files.some(file => hash(fs.readFileSync(path.join(input,file))) !== saved.files?.[file]?.originalSha256)) throw new Error('输入目录已安装过汉化。请先恢复原版，或使用官方原始安装包生成。')
  }
  const destination = path.join(path.resolve(output), `app-${metadata.version}-${resolvedArch}`)
  if (destination === input || destination.startsWith(input + path.sep) || input.startsWith(destination + path.sep)) throw new Error('输出目录不能覆盖输入目录。')
  const dictionaryData = fs.readFileSync(dictionaryPath)
  const dictionary = loadDictionary(dictionaryPath)
  const report = { version: metadata.version, platform: 'macos', arch: resolvedArch, locale: 'zh-CN', dictionaryEntries: dictionary.size, parserVersion: acornVersion, files: {}, applied: [], pendingCandidates: [] }
  const artifacts = new Map()
  for (const file of files) {
    const original = fs.readFileSync(path.join(input, file))
    const result = patch(original.toString('utf8'), path.join(input, file + '.map'), dictionary)
    if (!result.occurrences) throw new Error(`${file} 未匹配到翻译。请检查版本和词典，已停止生成。`)
    // Electron 的 role 菜单项没有 label，需要在翻译后补上。
    const translated = file === 'main.js' ? localizeMenuRoles(result.result) : result.result
    report.files[file] = { originalSha256: hash(original), translatedSha256: hash(translated), occurrences: result.occurrences }
    report.applied.push(...result.applied.map(x=>({file,...x})))
    report.pendingCandidates.push(...result.pending.map(x=>({file,...x})))
    artifacts.set(path.join('resources', 'app', file), translated)
    const license = file + '.LICENSE.txt'
    if (fs.existsSync(path.join(input, license))) artifacts.set(path.join('resources', 'app', license), fs.readFileSync(path.join(input, license)))
  }
  const manifest = { schemaVersion: 1, product: 'GitHub Desktop', platform: 'macos', arch: resolvedArch, version: metadata.version, locale: 'zh-CN', dictionarySha256: hash(dictionaryData), files: report.files }
  const occurrences = Object.values(report.files).reduce((n,x)=>n+x.occurrences,0)
  const unique = new Set(report.applied.map(x=>x.text)).size
  artifacts.set('manifest.json', json(manifest))
  artifacts.set('package-info.sh', packageInfo(manifest))
  artifacts.set('translation-report.json', json(report))
  artifacts.set('pending-ui-strings.json', json(report.pendingCandidates))
  artifacts.set('README.txt', packageReadme({ manifest, unique, occurrences }))
  for (const file of ['install.sh', 'restore.sh', 'common.sh', 'install.command', 'restore.command']) artifacts.set(file, fs.readFileSync(path.join(projectRoot, 'scripts', 'mac', file)))
  artifacts.set('LICENSE', fs.readFileSync(path.join(projectRoot, 'LICENSE')))
  // Generate and validate everything before creating any output file.
  for (const [relative, content] of artifacts) {
    const target = path.join(destination, relative)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, content)
    // 安装脚本需要在 macOS 上可直接执行。
    if (relative.endsWith('.sh') || relative.endsWith('.command')) fs.chmodSync(target, 0o755)
  }
  console.log(`已生成 ${destination}`)
  console.log(`架构 ${resolvedArch}；匹配 ${unique} 条文案，替换 ${occurrences} 处；待审核候选 ${report.pendingCandidates.length} 条。`)
  pruneOldVersions(output, metadata.version)
  return { destination, manifest, report }
}

function defaultAppPath() {
  if (process.platform === 'darwin') return '/Applications/GitHub Desktop.app'
  return path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop')
}

function main() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('需要 Node.js 22 或更高版本。')
  const options = {}
  const args = process.argv.slice(2)
  if (args.includes('--help')) { console.log('node scripts/generate.cjs [--app GitHub Desktop.app] [--arch arm64|x64] [--output 输出目录] [--dictionary 词典文件]'); return }
  for (let i=0;i<args.length;i+=2) {
    if (!['--app','--output','--dictionary','--arch'].includes(args[i]) || !args[i+1]) throw new Error('参数无效，请使用 --help 查看用法。')
    options[args[i].slice(2)] = args[i+1]
  }
  generate({ app: options.app || defaultAppPath(), output: options.output || path.join(projectRoot,'dist'), dictionaryPath: options.dictionary, arch: options.arch })
}
if (require.main === module) { try { main() } catch (error) { console.error(`生成失败：${error.message}`); process.exitCode = 1 } }
module.exports = { generate, patch, resolveApp, loadDictionary, compareVersions, detectArch, localizeMenuRoles, packageReadme, pruneOldVersions }
