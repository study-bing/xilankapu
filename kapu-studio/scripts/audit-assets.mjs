#!/usr/bin/env node
/**
 * 页面图片配置审计（成型配置的准备步骤）。
 *
 * 回答三个问题：
 *  1. 素材目录（assetCatalog）里登记的每个文件，public/assets 下是否真的有；
 *  2. 预置配置（platformSeed，也就是离线包首次打开写进本机的数据）引用的每张图，是否都能找到；
 *  3. 预置配置里哪些「本该有图」的位置还是空的——这些就是现场演示前要补的缺口。
 *
 * 用法：node scripts/audit-assets.mjs [--json]
 * 退出码：0 = 无缺失；1 = 有缺失文件（空字段只提示，不算失败）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { allAssets } from '../src/data/assetCatalog.js'
import { buildSeedDb } from '../src/data/platformSeed.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = path.join(ROOT, 'public')
const asJson = process.argv.includes('--json')

const decode = (p) => decodeURIComponent(p.split('?')[0])
const exists = (p) => fs.existsSync(path.join(PUBLIC, decode(p).replace(/^\//, '')))

/** 递归收集对象里所有以 /assets/ 开头的字符串，以及「看起来是图片字段但为空」的键 */
function walk(node, trail, refs, blanks) {
  if (typeof node === 'string') {
    if (node.startsWith('/assets/')) refs.push({ trail, path: node })
    return
  }
  if (Array.isArray(node)) {
    node.forEach((item, i) => walk(item, `${trail}[${i}]`, refs, blanks))
    return
  }
  if (!node || typeof node !== 'object') return
  for (const [key, value] of Object.entries(node)) {
    const next = trail ? `${trail}.${key}` : key
    const looksLikeImage = /(image|img|src|poster|cover|photo|picture|media|qr)$/i.test(key)
    if (looksLikeImage && (value === '' || value === null)) blanks.push(next)
    walk(value, next, refs, blanks)
  }
}

const catalog = allAssets()
const catalogMissing = catalog.filter((item) => !exists(item.path))

const refs = []
const blanks = []
walk(buildSeedDb(), '', refs, blanks)
const uniqueRefs = [...new Set(refs.map((r) => r.path))]
const refMissing = uniqueRefs.filter((p) => !exists(p))
const refMissingDetail = refs.filter((r) => refMissing.includes(r.path))

/** public/assets 下存在、但素材目录没登记的文件（孤儿文件，只提示） */
const catalogFiles = new Set(catalog.map((item) => decode(item.path)))
const onDisk = []
function scan(dir, base = '') {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) scan(path.join(dir, entry.name), rel)
    else onDisk.push(`/assets/${rel}`)
  }
}
scan(path.join(PUBLIC, 'assets'))
const orphans = onDisk.filter((p) => !catalogFiles.has(decode(p)))

const report = {
  catalogTotal: catalog.length,
  catalogMissing,
  seedRefTotal: uniqueRefs.length,
  seedRefMissing: refMissingDetail,
  emptyImageFields: blanks,
  orphanFiles: orphans
}

if (asJson) {
  console.log(JSON.stringify(report, null, 2))
} else {
  console.log(`素材目录登记 ${catalog.length} 个文件，缺失 ${catalogMissing.length} 个`)
  catalogMissing.forEach((item) => console.log(`  ✗ ${item.id} ${item.name} → ${item.path}`))
  console.log(`预置配置引用 ${uniqueRefs.length} 张图，缺失 ${refMissing.length} 个`)
  refMissingDetail.forEach((item) => console.log(`  ✗ ${item.trail} → ${item.path}`))
  console.log(`预置配置里空着的图片字段 ${blanks.length} 个`)
  blanks.forEach((key) => console.log(`  · ${key}`))
  console.log(`public/assets 下未登记进素材目录的文件 ${orphans.length} 个`)
  orphans.forEach((p) => console.log(`  · ${p}`))
}

process.exit(catalogMissing.length || refMissing.length ? 1 : 0)
