#!/usr/bin/env node
// 下载 GitHub Desktop 官方 macOS 安装包（arm64/x64），只解出 Contents/Resources/app，供生成器使用。
// 使用 curl 下载，自动使用 HTTPS_PROXY 或（Windows）系统代理。
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const projectRoot = path.resolve(__dirname, '..')
const releaseApi = 'https://api.github.com/repos/desktop/desktop/releases/latest'
const assets = { arm64: 'GitHub.Desktop-arm64.zip', x64: 'GitHub.Desktop-x64.zip' }
const userAgent = 'github-desktop-macos-language-pack'

function windowsProxy() {
  if (process.platform !== 'win32') return null
  try {
    const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
    const enabled = execFileSync('reg', ['query', key, '/v', 'ProxyEnable'], { encoding: 'utf8' })
    if (!/ProxyEnable\s+REG_DWORD\s+0x1/i.test(enabled)) return null
    const server = execFileSync('reg', ['query', key, '/v', 'ProxyServer'], { encoding: 'utf8' })
    const match = /ProxyServer\s+REG_SZ\s+(\S+)/.exec(server)
    if (!match) return null
    return /^https?:\/\//i.test(match[1]) ? match[1] : `http://${match[1]}`
  } catch {
    return null
  }
}

function curlArgs() {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || windowsProxy()
  return proxy ? ['--proxy', proxy] : []
}

function curl(args) {
  return execFileSync('curl', ['--silent', '--show-error', '--location', '--retry', '3', ...curlArgs(), ...args], { encoding: 'buffer' })
}

function download(url, target, expectedSize) {
  if (fs.existsSync(target) && (!expectedSize || fs.statSync(target).size === expectedSize)) {
    console.log(`已存在，跳过下载：${target}`)
    return
  }
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const temporary = target + '.part'
  curl(['--fail', '--output', temporary, url])
  fs.renameSync(temporary, target)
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
  const headers = ['--header', `User-Agent: ${userAgent}`]
  if (process.env.GH_TOKEN) headers.push('--header', `Authorization: Bearer ${process.env.GH_TOKEN}`)
  const release = JSON.parse(curl([...headers, releaseApi]).toString('utf8'))
  const match = /^(?:release-)?(\d+\.\d+\.\d+)$/.exec(release.tag_name || '')
  if (!match) throw new Error(`无法从 tag 识别版本：${release.tag_name}`)
  const version = match[1]
  const directory = path.join(output, version)
  fs.mkdirSync(directory, { recursive: true })

  const result = { version }
  for (const [arch, name] of Object.entries(assets)) {
    const asset = (release.assets || []).find(x => x.name === name)
    if (!asset) throw new Error(`官方 release 中找不到 ${name}`)
    const zip = path.join(directory, name)
    console.log(`下载 ${name}（${Math.round(asset.size / 1024 / 1024)} MB）…`)
    download(asset.browser_download_url, zip, asset.size)
    result[arch] = extract(zip, path.join(directory, arch))
  }

  const sourceFile = path.join(output, 'source.json')
  fs.writeFileSync(sourceFile, JSON.stringify(result, null, 2) + '\n')
  console.log(`已准备 GitHub Desktop ${version}：${sourceFile}`)
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(`下载失败：${error.message}`)
    process.exitCode = 1
  }
}

module.exports = { windowsProxy, curlArgs, download, extract }
