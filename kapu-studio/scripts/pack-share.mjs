import { build } from 'vite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, '.share-build')

await build({
  configFile: path.join(root, 'vite.config.js'),
  plugins: [
    {
      name: 'pack-single-file',
      // 离线包要把所有 JS 内联进一个 html，必须关掉配置里的分包
      // （vite.config.js 的 manualChunks 与 inlineDynamicImports 互斥）
      configResolved(config) {
        const output = config.build.rollupOptions.output
        for (const item of Array.isArray(output) ? output : [output]) {
          delete item?.manualChunks
        }
      }
    }
  ],
  build: {
    outDir,
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    rollupOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  }
})

const htmlPath = path.join(outDir, 'index.html')
let html = fs.readFileSync(htmlPath, 'utf8')

const cssHref = html.match(/href="(\.\/assets\/[^"]+\.css)"/)?.[1]
const jsSrc = html.match(/src="(\.\/assets\/[^"]+\.js)"/)?.[1]
if (!cssHref || !jsSrc) {
  throw new Error('打包结果里没有找到 css/js，无法合并成单文件')
}

const css = fs.readFileSync(path.join(outDir, cssHref), 'utf8')
const js = fs.readFileSync(path.join(outDir, jsSrc), 'utf8')

html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}\n</style>`)
html = html.replace(
  /<script type="module"[^>]*><\/script>/,
  () => `<script type="module">\n${js}\n</script>`
)

const legacyDir = path.resolve(root, '..', '西兰卡普-演示包')
const shareDir = path.resolve(root, '..', '西兰卡普-离线包')
fs.rmSync(legacyDir, { recursive: true, force: true })
fs.rmSync(shareDir, { recursive: true, force: true })
fs.mkdirSync(shareDir, { recursive: true })
fs.writeFileSync(path.join(shareDir, '打开我.html'), html)

const bot = path.join(outDir, 'bot.png')
if (fs.existsSync(bot)) fs.copyFileSync(bot, path.join(shareDir, 'bot.png'))

const publicAssets = path.join(root, 'public', 'assets')
if (fs.existsSync(publicAssets)) {
  fs.cpSync(publicAssets, path.join(shareDir, 'assets'), { recursive: true })
}

fs.writeFileSync(
  path.join(shareDir, '使用说明.txt'),
  `西兰卡普 · 土家织锦

Mac：双击「打开我.html」
Windows：双击「打开我.html」

用 Chrome、Edge 或 Safari 打开即可。离线包已经内置完整的展厅、商品、纹样与 AI 讲解员配置，打开就能直接演示，不需要再逐项配置。页面数据存在本机浏览器里，关掉再开还在。

如果双击后是空白页，不要直接用文件打开，改用旁边的启动脚本：
- Mac：双击「启动.command」（若被系统拦截，右键 → 打开）
- Windows：双击「启动.bat」

脚本会在本机打开 http://127.0.0.1:4173
关掉黑色窗口，页面就停了。

小提示：请固定使用同一种打开方式（一直双击「打开我.html」，或一直用启动脚本），两种方式的本地数据互不相通。想改文字或删内容，请看《西兰卡普数字化平台_学生零基础功能说明与搭建指南.md》里的改稿教程。
`
)

fs.writeFileSync(
  path.join(shareDir, '启动.command'),
  `#!/bin/bash
cd "$(dirname "$0")"
PORT=4173
URL="http://127.0.0.1:$PORT"
if command -v python3 >/dev/null 2>&1; then
  python3 -m http.server "$PORT" >/dev/null 2>&1 &
elif command -v python >/dev/null 2>&1; then
  python -m http.server "$PORT" >/dev/null 2>&1 &
else
  echo "这台电脑没有 Python，请直接双击「打开我.html」"
  read -r -p "按回车关闭"
  exit 1
fi
sleep 0.4
open "$URL"
echo "已打开 $URL"
echo "看完后关闭这个窗口即可停止。"
wait
`
)

fs.writeFileSync(
  path.join(shareDir, '启动.bat'),
  `@echo off
cd /d "%~dp0"
set PORT=4173
start http://127.0.0.1:%PORT%
python -m http.server %PORT%
if errorlevel 1 py -m http.server %PORT%
`
)

fs.chmodSync(path.join(shareDir, '启动.command'), 0o755)
fs.rmSync(outDir, { recursive: true, force: true })

const htmlSize = fs.statSync(path.join(shareDir, '打开我.html')).size
console.log(`离线包已生成：${shareDir}`)
console.log(`打开我.html ${(htmlSize / 1024).toFixed(0)} KB`)
