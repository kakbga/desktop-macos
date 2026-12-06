#!/usr/bin/env node
// 下载 GitHub Desktop 官方 macOS 安装包（arm64/x64），只解出 Contents/Resources/app，供生成器使用。
const fs = require('node:fs')
const path = require('node:path')
const https = require('node:https')
const { execFileSync } = require('node:child_process')

const projectRoot = path.resolve(__dirname, '..')
const releaseApi = 'https://api.github.com/repos/desktop/desktop/releases/latest'
const assets = { arm64: 'GitHub.Desktop-arm64.zip', x64: 'GitHub.Desktop-x64.zip' }

function request(url, useAuth = true) {
  return new Promise((resolve, reject) => {
    const headers = { 'User-Agent': 'github-desktop-macos-language-pack' }
    if (useAuth && process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`
    const req = https.get(url, { headers }, response => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume()
        resolve(request(response.headers.location, false))
        return
      }
      if (response.statusCode !== 200) {
        response.resume()
        reject(new Error(`请求 ${url} 失败：HTTP ${response.statusCode}`))
        return
      }
      resolve(response)
    })
    req.on('error', reject)
    req.setTimeout(120000, () => req.destroy(new Error('请求超时')))
  })
}

async function download(url, target, expectedSize) {
  if (fs.existsSync(target) && (!expectedSize || fs.statSync(target).size === expectedSize)) {
    console.log(`已存在，跳过下载：${target}`)
    return
  }
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const temporary = target + '.part'
  const response = await request(url)
  await new Promise((resolve, reject) => {
    const file = fs.createWriteStream(temporary)
    response.pipe(file)
    file.on('finish', () => file.close(resolve))
    file.on('error', reject)
    response.on('error', reject)
  })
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

async function main() {
  const args = process.argv.slice(2)
  const outputIndex = args.indexOf('--output')
  const output = path.resolve(outputIndex >= 0 ? args[outputIndex + 1] : path.join(projectRoot, 'work', 'upstream'))
  const release = JSON.parse((await readAll(releaseApi)).toString('utf8'))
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
    await download(asset.browser_download_url, zip, asset.size)
    result[arch] = extract(zip, path.join(directory, arch))
  }

  const sourceFile = path.join(output, 'source.json')
  fs.writeFileSync(sourceFile, JSON.stringify(result, null, 2) + '\n')
  console.log(`已准备 GitHub Desktop ${version}：${sourceFile}`)
}

function readAll(url) {
  return request(url).then(response => new Promise((resolve, reject) => {
    const chunks = []
    response.on('data', chunk => chunks.push(chunk))
    response.on('end', () => resolve(Buffer.concat(chunks)))
    response.on('error', reject)
  }))
}

main().catch(error => {
  console.error(`下载失败：${error.message}`)
  process.exitCode = 1
})
