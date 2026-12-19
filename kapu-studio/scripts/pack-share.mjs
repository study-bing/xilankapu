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

/** 启动脚本打开的是 http://127.0.0.1:4173/，根目录必须有 index.html 才不会落到目录列表。 */
fs.writeFileSync(
  path.join(shareDir, 'index.html'),
  `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <title>西兰卡普 · 土家织锦</title>
    <script>location.replace('打开我.html' + (location.hash || '#/portal'))</script>
  </head>
  <body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0a09;color:#ecdcbe;font-family:'KaiTi','楷体',serif">
    <p>正在进入展厅… <a href="打开我.html#/portal" style="color:#d9b26f">没自动跳转就点这里</a></p>
  </body>
</html>
`
)

const bot = path.join(outDir, 'bot.png')
if (fs.existsSync(bot)) fs.copyFileSync(bot, path.join(shareDir, 'bot.png'))

const publicAssets = path.join(root, 'public', 'assets')
if (fs.existsSync(publicAssets)) {
  fs.cpSync(publicAssets, path.join(shareDir, 'assets'), { recursive: true })
}

/**
 * 交付给学生的六个入口。每个入口先探测 127.0.0.1:4173：
 *  - 启动脚本已经在跑 → 直接进 HTTP 版（3D 完整，和开发环境一致）
 *  - 没在跑 → 落到 file:// 的 打开我.html，由页面里的引导层提示先双击启动脚本
 *  - ① 前台展厅.html              → #/portal              演示用
 *  - ② 后台-展厅制作.html          → #/admin/exhibition/base  服务项1：线上数字展厅制作
 *  - ③ 后台-智能客服.html          → #/studio               服务项2：智能客服（智能体工坊）
 *  - ④ 后台-纹样与配件数据库.html  → #/admin/patterns       服务项3：盲盒纹样与配件数据库
 *  - ⑤ 后台-DIY组合与成本.html     → #/admin/combos         服务项4：DIY 组合方案与成本联动
 *  - ⑥ 一键复原.html               → #/restore              改乱了 / 删错了，一键回到交付时的样子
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
  const fileTarget = `打开我.html${entry.hash}`
  const httpTarget = `http://127.0.0.1:4173/${entry.hash}`
  fs.writeFileSync(
    path.join(shareDir, entry.file),
    `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${entry.title} · 西兰卡普</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b0a09; color: #ecdcbe;
        font-family: 'KaiTi', '楷体', 'STKaiti', 'Kaiti SC', serif; letter-spacing: 0.08em; }
      a { color: #d9b26f; }
    </style>
  </head>
  <body>
    <p>正在进入${entry.title}… <a href="${fileTarget}">没自动跳转就点这里</a></p>
    <script>
      /* 启动脚本已经在跑（127.0.0.1:4173 通）就直接进 HTTP 版，3D 才是完整的；
         没在跑就落到 file:// 页面，由页面里的引导层告诉学生先去双击启动脚本。 */
      ;(function () {
        var done = false
        var go = function (url) {
          if (done) return
          done = true
          location.replace(url)
        }
        setTimeout(function () { go(${JSON.stringify(fileTarget)}) }, 1500)
        try {
          fetch('http://127.0.0.1:4173/favicon.ico', { mode: 'no-cors', cache: 'no-store' })
            .then(function () { go(${JSON.stringify(httpTarget)}) })
            .catch(function () {})
        } catch (e) {}
      })()
    </script>
  </body>
</html>
`
  )
}

const MAC_LAUNCHER = '双击启动（Mac）.command'
const WIN_LAUNCHER = '双击启动（Windows）.bat'

fs.writeFileSync(
  path.join(shareDir, '使用说明.txt'),
  `西兰卡普 · 土家织锦

【第一步：先双击启动脚本，不要先双击 html】
- Mac：双击「${MAC_LAUNCHER}」（首次被系统拦，右键 → 打开）
- Windows：双击「${WIN_LAUNCHER}」
脚本会在本机起一个服务，并自动打开 http://127.0.0.1:4173

不用装 Python、Node 或任何软件：Mac 用系统自带的 python3 / ruby，Windows 用系统自带的 PowerShell。

为什么要先启动：直接双击 html 时，浏览器只允许网页读到图片显示，不允许把图片交给 3D 渲染，
纹样 3D 检视、DIY 3D 预览会自动退回静态图，看着就像「3D 没了」；而且两种打开方式的本地数据不互通。

【启动后，六个入口】
① 前台展厅.html —— 演示用，进展厅
② 后台-展厅制作.html —— 改展厅基础、展区内容、媒体素材、展陈、互动（对应服务项1）
③ 后台-智能客服.html —— 搭智能体客服与配套逐字稿（对应服务项2）
④ 后台-纹样与配件数据库.html —— 纹样、残片、配件、底板规则（对应服务项3）
⑤ 后台-DIY组合与成本.html —— 组合方案与成本联动、商品展示（对应服务项4）
⑥ 一键复原.html —— 改乱了、删错了，点它一键恢复到交付时的样子

启动脚本跑起来后，也可以直接输地址：
① http://127.0.0.1:4173/#/portal
② http://127.0.0.1:4173/#/admin/exhibition/base
③ http://127.0.0.1:4173/#/studio
④ http://127.0.0.1:4173/#/admin/patterns
⑤ http://127.0.0.1:4173/#/admin/combos
⑥ http://127.0.0.1:4173/#/restore

（四个后台入口进的是同一套后台，只是打开的模块不同）
（关掉那个黑色窗口，页面就停了；下次再双击脚本即可）

【只想先看一眼图文】
双击「打开我.html」也能打开，但页面会先弹出提示层，说明 3D 不可用；
点里面的「先不用 3D，继续浏览」可以继续看文字和图片。
不要在这种双击模式里改内容——改了也不会带到启动脚本那边。

【启动不起来：30 秒自查】
Windows（第一次用一定按顺序看一遍）
1. 双击后如果出现蓝色窗口「Windows 已保护你的电脑」：点「更多信息」→「仍要运行」。
2. 会弹出一个黑色窗口，里面写「正在启动展厅服务」。这个窗口要一直开着，关掉页面就停了。
3. 浏览器没自动打开：自己开浏览器，在地址栏输入 http://127.0.0.1:4173 回车。
4. 提示「端口 4173 已被占用」：说明上一次的黑窗口还开着，直接打开 http://127.0.0.1:4173 用就行；
   要重开就先把旧黑窗口关掉，再双击脚本。
5. 黑窗口一闪就没了、页面打不开：右键「双击启动（Windows）.bat」→「以管理员身份运行」再试一次；
   还不行就把黑窗口截图发给老师，同时先双击「打开我.html」看图文版应急。
6. 不要解压到 C:\Program Files 这类需要管理员权限的目录，放桌面或 D 盘普通文件夹最稳。

Mac
1. 第一次双击提示「无法打开，因为来自身份不明的开发者」：右键点脚本 →「打开」→ 再点「打开」。
2. 双击后没反应或被提示没有权限：打开「终端」，输入 cd 空格，把脚本所在的文件夹拖进终端窗口，回车；
   再输入 chmod +x "双击启动（Mac）.command" 回车，然后重新双击。
3. 浏览器没自动打开：手动输入 http://127.0.0.1:4173。
4. 提示「端口 4173 已被占用」：同 Windows，旧窗口还开着，直接用浏览器访问即可。

共同现象
- 页面一直停在「正在进入展厅…」：黑窗口被关掉了，重新双击启动脚本。
- 页面能看但 3D 转不动、只有静态图：说明是从 html 双击进来的，关掉，改用启动脚本进。
- 素材裂开（图片位置是空白或裂图）：离线包没解压完就打开了，等解压完成、或重新解压一次覆盖。

【一键复原】
把展厅、商品、纹样、互动和 AI 讲解员全部恢复到交付时的样子，不用进后台。
- 会被覆盖：你在后台新增、修改或删掉的所有内容
- 不会动：顶栏「音乐 / 音效 / 讲解 / 降级」四个开关；你自己上传的图片原件（保留，只是不再被引用）
- 想留一份当前内容：先到后台右上角「数据备份与迁移」导出配置，复原后还能导入回来
- 复原完页面会自动检查图片文件有没有被误删，缺了会列出来；磁盘上被删掉的文件要把交付包重新解压覆盖才能补回来
- 已经打开的其他页面要刷新一下（Mac 按 Cmd+R，Windows 按 F5），才会用上复原后的内容

改文字或删内容，请看《西兰卡普数字化平台_学生零基础功能说明与搭建指南.md》里的改稿教程。
`
)

fs.writeFileSync(
  path.join(shareDir, MAC_LAUNCHER),
  `#!/bin/bash
# 学生电脑不一定装 Python：macOS 自带 Ruby 也能起静态服务，按 python3 → python → ruby 依次尝试。
cd "$(dirname "$0")" || exit 1
PORT=4173
URL="http://127.0.0.1:$PORT"

if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "端口 $PORT 已被占用，可能上一次的窗口还没关。"
  echo "先直接打开 $URL 试试；不行就关掉旧窗口再双击本脚本。"
  open "$URL"
  read -r -p "按回车关闭"
  exit 0
fi

echo "正在启动展厅服务：$URL"
( sleep 1; open "$URL" ) &

if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "$PORT" --bind 127.0.0.1
elif command -v python >/dev/null 2>&1; then
  exec python -m http.server "$PORT" --bind 127.0.0.1
elif [ -x /usr/bin/ruby ]; then
  exec /usr/bin/ruby -run -e httpd . -p "$PORT" -b 127.0.0.1
else
  echo "这台电脑没有可用的本地服务（python3 / python / ruby 都没找到）。"
  echo "可以先用浏览器打开「打开我.html」看图文版，3D 需要另找一台电脑演示。"
  read -r -p "按回车关闭"
  exit 1
fi
`
)

/** Windows：用系统自带的 PowerShell 起 HttpListener，不需要装 Python / Node。 */
// PowerShell 5.1 默认按 ANSI 读脚本，带 BOM 才能正确显示中文提示
fs.writeFileSync(
  path.join(shareDir, 'serve.ps1'),
  `\ufeff# 静态文件服务：给「双击启动（Windows）.bat」调用，只监听本机 127.0.0.1。
$ErrorActionPreference = 'Stop'
$port = 4173
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$prefix = "http://127.0.0.1:$port/"
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
try {
  $listener.Start()
} catch {
  Write-Host "端口 $port 已被占用，可能上一次的窗口还没关。"
  Write-Host "先直接打开 http://127.0.0.1:$port 试试；不行就关掉旧窗口再双击启动脚本。"
  try { Start-Process "http://127.0.0.1:$port/" } catch {}
  exit 1
}

$types = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.txt'  = 'text/plain; charset=utf-8'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.gif'  = 'image/gif'
  '.webp' = 'image/webp'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.mp3'  = 'audio/mpeg'
  '.mp4'  = 'video/mp4'
  '.woff' = 'font/woff'
  '.woff2' = 'font/woff2'
  '.ttf'  = 'font/ttf'
}

Write-Host "正在启动展厅服务：http://127.0.0.1:$port"
Write-Host "看的时候不要关掉这个窗口，看完再关。"
Start-Process "http://127.0.0.1:$port/"

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $req = $ctx.Request
  $res = $ctx.Response
  try {
    $rel = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')
    if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }
    $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
    $rootFull = [System.IO.Path]::GetFullPath($root)
    if (-not $full.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
      $res.StatusCode = 403
      $res.Close()
      continue
    }
    if (Test-Path $full -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
      $type = $types[$ext]
      if (-not $type) { $type = 'application/octet-stream' }
      $bytes = [System.IO.File]::ReadAllBytes($full)
      $res.ContentType = $type
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $res.StatusCode = 404
      $msg = [System.Text.Encoding]::UTF8.GetBytes('404 not found')
      $res.ContentType = 'text/plain; charset=utf-8'
      $res.ContentLength64 = $msg.Length
      $res.OutputStream.Write($msg, 0, $msg.Length)
    }
  } catch {
    try { $res.StatusCode = 500 } catch {}
  } finally {
    try { $res.Close() } catch {}
  }
}
`
)

/**
 * Windows 启动脚本必须保持「纯 ASCII + CRLF」。
 * 原因：cmd 按系统代码页（中文 Windows 是 936）逐行解析 .bat，文件里一旦有 UTF-8 的中文，
 * 行尾多字节字符会被切错，最后一行 powershell 可能被并进上一行 echo 的字符串里，
 * 于是报「'…看完再关。powershell' 不是内部或外部命令」，服务根本没起来。
 * 所以中文提示全部交给 serve.ps1（UTF-8 BOM，PowerShell 能正确解析）去打印。
 */
const WIN_BAT = [
  '@echo off',
  'rem ASCII-only on purpose: cmd parses .bat in the system code page (936 on zh-CN),',
  'rem non-ASCII bytes here can corrupt the last line. Chinese hints live in serve.ps1.',
  'setlocal',
  'cd /d "%~dp0"',
  'set "PS=%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"',
  'if not exist "%PS%" set "PS=powershell.exe"',
  '"%PS%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"',
  'if errorlevel 1 (',
  '  echo.',
  '  echo Startup failed. Screenshot this window and send it to your teacher.',
  '  echo Fallback: double-click any html file in this folder to browse text and images.',
  '  pause',
  ')',
  ''
].join('\r\n')

fs.writeFileSync(path.join(shareDir, WIN_LAUNCHER), WIN_BAT)

/** 兜底断言：任何非 ASCII 字节都会让 cmd 在 936 代码页下解析出错，宁可打包失败也不要交付坏脚本。 */
const batBytes = fs.readFileSync(path.join(shareDir, WIN_LAUNCHER))
if (batBytes.some((byte) => byte > 0x7f)) {
  throw new Error('双击启动（Windows）.bat 出现了非 ASCII 字符，中文 Windows 会解析错行')
}
if (!batBytes.includes('\r\n')) {
  throw new Error('双击启动（Windows）.bat 必须是 CRLF 换行')
}

/** 一键复原/后台/展厅都走启动脚本；这里只保留启动脚本的执行权限。 */
fs.chmodSync(path.join(shareDir, MAC_LAUNCHER), 0o755)
fs.rmSync(outDir, { recursive: true, force: true })

const htmlSize = fs.statSync(path.join(shareDir, '打开我.html')).size
console.log(`离线包已生成：${shareDir}`)
console.log(`打开我.html ${(htmlSize / 1024).toFixed(0)} KB`)
