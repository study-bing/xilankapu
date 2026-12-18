#!/usr/bin/env node
/**
 * 页面图片实测审计（成型配置用）：用真实浏览器把前台、后台每条路由都跑一遍，
 * 逐页统计 <img> 数量，找出裂图（naturalWidth = 0）和 4xx 请求。
 * 展厅页会逐个点开热区，把面板里的图也算进去。
 *
 * 依赖：先起开发服务，再起一个带调试端口的 Chrome。
 *   npm run dev                                   # 默认 http://127.0.0.1:5273
 *   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
 *     --headless=new --no-sandbox --remote-debugging-port=9222 --user-data-dir=/tmp/audit-chrome about:blank
 *   BASE=http://127.0.0.1:5273 node scripts/audit-pages.mjs
 *
 * 退出码：0 = 全部页面无裂图、无 4xx；1 = 有问题。
 */
import { writeFileSync } from 'node:fs'

const PORT = 9222
const BASE = process.env.BASE || 'http://127.0.0.1:5273'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const ROUTES = [
  '/portal/hall/history',
  '/portal/hall/craft',
  '/portal/hall/patterns',
  '/portal/hall/products',
  '/portal/hall/interactive',
  '/portal/diy',
  '/portal/diy/SKU-001',
  '/portal/rebirth',
  '/admin/patterns',
  '/admin/scraps',
  '/admin/accessories',
  '/admin/templates',
  '/admin/combos',
  '/admin/skus',
  '/admin/asset-map',
  '/admin/exhibition/base',
  '/admin/exhibition/sections',
  '/admin/exhibition/media',
  '/admin/exhibition/patterns',
  '/admin/exhibition/products',
  '/admin/exhibition/games',
  '/admin/exhibition/campaign',
  '/studio'
]

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let id = 0
  const pending = new Map()
  const bad = []
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg.result || msg.error)
      pending.delete(msg.id)
    } else if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
      bad.push({ url: msg.params.response.url, status: msg.params.response.status })
    }
  })
  await new Promise((r) => ws.addEventListener('open', r))
  const send = (method, params = {}) => new Promise((resolve) => {
    id += 1
    pending.set(id, resolve)
    ws.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    return res?.result?.value
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })

  await send('Page.navigate', { url: `${BASE}/#/portal` })
  await sleep(2500)
  await evaluate(`sessionStorage.setItem('xilan_gate_passed','1'); sessionStorage.setItem('xilan_popup_seen','1')`)

  const report = []
  for (const route of ROUTES) {
    bad.length = 0
    await send('Page.navigate', { url: `${BASE}/#${route}` })
    await sleep(1200)
    await send('Page.reload', {})
    await sleep(2600)
    // 展厅页：逐个点开热区，把面板里的图也扫到
    const panelBroken = []
    let panelImages = 0
    if (route.startsWith('/portal/hall/')) {
      const spots = await evaluate(`document.querySelectorAll('.hall-hotspot').length`)
      for (let i = 0; i < spots; i += 1) {
        await evaluate(`(() => { const el = document.querySelectorAll('.hall-hotspot')[${i}]; if (el) el.click() })()`)
        await sleep(1800)
        const scan = await evaluate(`(() => {
          const list = [...document.querySelectorAll('img')]
          return {
            total: list.length,
            broken: list.filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.getAttribute('src') || img.currentSrc)
          }
        })()`)
        panelImages = Math.max(panelImages, scan.total)
        panelBroken.push(...scan.broken)
        await evaluate(`(() => { const close = document.querySelector('.hall-modal-mask button, .ex-mask button'); if (close) close.click() })()`)
        await sleep(400)
      }
    }
    const imgs = await evaluate(`(() => {
      const list = [...document.querySelectorAll('img')]
      return {
        total: list.length,
        broken: list.filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.getAttribute('src') || img.currentSrc)
      }
    })()`)
    report.push({
      route,
      imgs: Math.max(imgs.total, panelImages),
      broken: [...new Set([...imgs.broken, ...panelBroken])],
      http4xx: [...bad]
    })
  }

  writeFileSync('page-audit.json', JSON.stringify(report, null, 2))
  let issues = 0
  for (const row of report) {
    const problems = row.broken.length + row.http4xx.length
    issues += problems
    console.log(`${problems ? '✗' : '✓'} ${row.route}  图片 ${row.imgs} 张${problems ? `  裂图 ${row.broken.length} / 4xx ${row.http4xx.length}` : ''}`)
    row.broken.forEach((src) => console.log(`    裂图 ${src}`))
    row.http4xx.forEach((r) => console.log(`    ${r.status} ${r.url}`))
  }
  console.log(`\n合计问题 ${issues} 处`)
  ws.close()
  process.exit(issues ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(1) })
