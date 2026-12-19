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

/**
 * 交付给用户的六个入口，双击即用，都不经过彼此：
 *  - ① 前台展厅.html              → 打开我.html#/portal              演示用
 *  - ② 后台-展厅制作.html          → 打开我.html#/admin/exhibition/base  投标项1：线上数字展厅制作
 *  - ③ 后台-智能客服.html          → 打开我.html#/studio               投标项2：智能客服（智能体工坊）
 *  - ④ 后台-纹样与配件数据库.html  → 打开我.html#/admin/patterns       投标项3：盲盒纹样与配件数据库
 *  - ⑤ 后台-DIY组合与成本.html     → 打开我.html#/admin/combos         投标项4：DIY 组合方案与成本联动
 *  - ⑥ 一键复原.html               → 打开我.html#/restore              改乱了 / 删错了，一键回到交付时的样子
 * 双击即可（file:// 下 hash 路由可用）；用启动脚本时把地址换成 http://127.0.0.1:4173/#/admin 形式。
 * 注意：四个后台入口只是落地页不同，侧边导航仍是同一套（同一个单文件应用），
 * 所以从任一后台入口进去后，仍可点到其他模块。
 */
const ENTRIES = [
  { file: '① 前台展厅.html', hash: '#/portal', title: '前台展厅' },
  { file: '② 后台-展厅制作.html', hash: '#/admin/exhibition/base', title: '后台 · 展厅制作' },
  { file: '③ 后台-智能客服.html', hash: '#/studio', title: '后台 · 智能客服' },
  { file: '④ 后台-纹样与配件数据库.html', hash: '#/admin/patterns', title: '后台 · 纹样与配件数据库' },
  { file: '⑤ 后台-DIY组合与成本.html', hash: '#/admin/combos', title: '后台 · DIY 组合与成本' },
  { file: '⑥ 一键复原.html', hash: '#/restore', title: '一键复原' }
]

for (const entry of ENTRIES) {
  const target = `打开我.html${entry.hash}`
  fs.writeFileSync(
    path.join(shareDir, entry.file),
    `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="refresh" content="0; url=${target}" />
    <title>${entry.title} · 西兰卡普</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b0a09; color: #ecdcbe;
        font-family: 'KaiTi', '楷体', 'STKaiti', 'Kaiti SC', serif; letter-spacing: 0.08em; }
      a { color: #d9b26f; }
    </style>
  </head>
  <body>
    <p>正在进入${entry.title}… <a href="${target}">没自动跳转就点这里</a></p>
    <script>location.replace(${JSON.stringify(target)})</script>
  </body>
</html>
`
  )
}

fs.writeFileSync(
  path.join(shareDir, '使用说明.txt'),
  `西兰卡普 · 土家织锦

【六个入口，双击就能用】
① 前台展厅.html —— 演示用，进展厅
② 后台-展厅制作.html —— 改展厅基础、展区内容、媒体素材、展陈、互动（对应服务项1）
③ 后台-智能客服.html —— 搭智能体客服与配套逐字稿（对应服务项2）
④ 后台-纹样与配件数据库.html —— 纹样、残片、配件、底板规则（对应服务项3）
⑤ 后台-DIY组合与成本.html —— 组合方案与成本联动、商品展示（对应服务项4）
⑥ 一键复原.html —— 改乱了、删错了，点它一键恢复到交付时的样子

（直接双击「打开我.html」效果同 ①；四个后台入口进的是同一套后台，只是打开的模块不同）

用 Chrome、Edge 或 Safari 打开即可。离线包已经内置完整的展厅、商品、纹样与 AI 讲解员配置，打开就能直接演示，不需要再逐项配置。页面数据存在本机浏览器里，关掉再开还在。

如果双击后是空白页，不要直接用文件打开，改用旁边的启动脚本：
- Mac：双击「启动.command」（若被系统拦截，右键 → 打开）
- Windows：双击「启动.bat」

脚本会在本机打开 http://127.0.0.1:4173
关掉黑色窗口，页面就停了。这种方式下六个入口照样能用，地址分别是：
① http://127.0.0.1:4173/#/portal
② http://127.0.0.1:4173/#/admin/exhibition/base
③ http://127.0.0.1:4173/#/studio
④ http://127.0.0.1:4173/#/admin/patterns
⑤ http://127.0.0.1:4173/#/admin/combos
⑥ http://127.0.0.1:4173/#/restore

【一键复原】
把展厅、商品、纹样、互动和 AI 讲解员全部恢复到交付时的样子，不用进后台。
- 会被覆盖：你在后台新增、修改或删掉的所有内容
- 不会动：顶栏「音乐 / 音效 / 讲解 / 降级」四个开关；你自己上传的图片原件（保留，只是不再被引用）
- 想留一份当前内容：先到后台右上角「数据备份与迁移」导出配置，复原后还能导入回来
- 复原完页面会自动检查图片文件有没有被误删，缺了会列出来；磁盘上被删掉的文件要把交付包重新解压覆盖才能补回来
- 已经打开的其他页面要刷新一下（Mac 按 Cmd+R，Windows 按 F5），才会用上复原后的内容

小提示：请固定使用同一种打开方式（一直双击，或一直用启动脚本），两种方式的本地数据互不相通。想改文字或删内容，请看《西兰卡普数字化平台_学生零基础功能说明与搭建指南.md》里的改稿教程。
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

/** 后台与复原在双击模式下直接进对应页面；用启动脚本时把地址里的 #/portal 换掉即可，不再单独发脚本。 */
fs.chmodSync(path.join(shareDir, '启动.command'), 0o755)
fs.rmSync(outDir, { recursive: true, force: true })

const htmlSize = fs.statSync(path.join(shareDir, '打开我.html')).size
console.log(`离线包已生成：${shareDir}`)
console.log(`打开我.html ${(htmlSize / 1024).toFixed(0)} KB`)
