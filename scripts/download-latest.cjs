#!/usr/bin/env node
// 下载 GitHub Desktop 官方 macOS 安装包（arm64/x64），只解出 Contents/Resources/app，供生成器使用。
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const projectRoot = path.resolve(__dirname, '..')
const latest = 'https://github.com/desktop/desktop/releases/latest/download'
const assets = { arm64: 'GitHub.Desktop-arm64.zip', x64: 'GitHub.Desktop-x64.zip' }

function download(url, target, force) {
  if (!force && fs.existsSync(target) && fs.statSync(target).size > 0) {
    console.log(`已存在，跳过下载：${target}`)
    return
  }
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const temporary = target + '.part'
  try {
    execFileSync('curl', ['--fail', '--location', '--retry', '3', '--output', temporary, url], { stdio: 'inherit' })
    fs.renameSync(temporary, target)
  } finally {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true })
  }
  console.log(`已下载：${target}（${Math.round(fs.statSync(target).size / 1024 / 1024)} MB）`)
}

function extract(zip, destination) {
  fs.mkdirSync(destination, { recursive: true })
  const member = 'GitHub Desktop.app/Contents/Resources/app'
  if (process.platform === 'darwin') {
    execFileSync('unzip', ['-q', '-o', zip, `${member}/*`, '-d', destination], { stdio: 'inherit' })
  } else {
    execFileSync('tar', ['-xf', zip, '-C', destination, `${member}/*`], { stdio: 'inherit' })
  }
  const app = path.join(destination, 'GitHub Desktop.app', 'Contents', 'Resources', 'app')
  if (!fs.existsSync(path.join(app, 'renderer.js'))) throw new Error(`解包后找不到 renderer.js：${app}`)
  return app
}

function main() {
  const args = process.argv.slice(2)
  const outputIndex = args.indexOf('--output')
  const output = path.resolve(outputIndex >= 0 ? args[outputIndex + 1] : path.join(projectRoot, 'work', 'upstream'))
  const force = args.includes('--force')
  fs.mkdirSync(output, { recursive: true })

  const result = {}
  for (const [arch, name] of Object.entries(assets)) {
    const zip = path.join(output, name)
    console.log(`下载 ${name}…`)
    download(`${latest}/${name}`, zip, force)
    result[arch] = extract(zip, path.join(output, arch))
  }

  const metadata = JSON.parse(fs.readFileSync(path.join(result.arm64, 'package.json'), 'utf8'))
  if (!/^\d+\.\d+\.\d+$/.test(metadata.version || '')) throw new Error('无法从 package.json 识别版本')
  const source = { version: metadata.version, arm64: result.arm64, x64: result.x64 }
  const sourceFile = path.join(output, 'source.json')
  fs.writeFileSync(sourceFile, JSON.stringify(source, null, 2) + '\n')
  console.log(`已准备 GitHub Desktop ${source.version}：${sourceFile}`)
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(`下载失败：${error.message}`)
    process.exitCode = 1
  }
}

module.exports = { download, extract }
