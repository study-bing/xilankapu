#!/usr/bin/env node
/* 样式防回潮检查。
   规则（全部只读，<script>/<template> 里的 Canvas 色值不在检查范围）：
   1. `.vue` 的 <style> 块里出现裸十六进制色值（var(--x, #hex) 的兜底位除外）→ 违规；
      行尾带 style-ok 注释的行跳过，用于语义色等确实需要写死的场景。
   2. 单文件 <style> 超过 MAX_STYLE_LINES 行 → 提示。
   3. src/styles 之外出现 .css 文件 → 违规。
   默认只告警不阻断；加 --strict 才以非零码退出（存量清完后再接进 prebuild）。 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SRC = join(ROOT, 'src')
const MAX_STYLE_LINES = 400
const strict = process.argv.includes('--strict')

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git'])

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(dir, name)
    const stat = statSync(full)
    if (stat.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

function styleBlock(source) {
  const start = source.indexOf('<style')
  if (start < 0) return { css: '', offset: 0 }
  const open = source.indexOf('>', start)
  const end = source.indexOf('</style>', open)
  if (open < 0 || end < 0) return { css: '', offset: 0 }
  const lineOffset = source.slice(0, open + 1).split('\n').length - 1
  return { css: source.slice(open + 1, end), offset: lineOffset }
}

const files = walk(SRC)
const problems = []
const notes = []

for (const file of files) {
  const rel = relative(ROOT, file)

  if (file.endsWith('.css') && !rel.startsWith('src/styles/')) {
    problems.push(`${rel}：样式文件必须放在 src/styles/ 下`)
  }

  if (!file.endsWith('.vue')) continue

  const source = readFileSync(file, 'utf8')
  const { css, offset } = styleBlock(source)
  if (!css) continue

  const lineCount = css.split('\n').length
  if (lineCount > MAX_STYLE_LINES) {
    notes.push(`${rel}：<style> ${lineCount} 行（阈值 ${MAX_STYLE_LINES}）`)
  }

  css.split('\n').forEach((line, i) => {
    if (line.includes('style-ok')) return
    const stripped = line.replace(/var\(--[a-z0-9-]+,\s*#[0-9a-fA-F]{3,8}\)/gi, '')
    const hits = stripped.match(/#[0-9a-fA-F]{3,8}\b/g)
    if (hits) problems.push(`${rel}:${offset + i + 1} 裸色值 ${hits.join(' ')}`)
  })
}

if (notes.length) {
  console.log(`· 提示（${notes.length}）`)
  notes.forEach((n) => console.log(`  - ${n}`))
}

if (problems.length) {
  console.log(`· 违规（${problems.length}）`)
  problems.forEach((p) => console.log(`  - ${p}`))
  if (strict) {
    console.error('\ncheck-style: 存在违规，已阻断。')
    process.exit(1)
  }
  console.log('\ncheck-style: 告警模式，未阻断构建。清完后用 --strict 收口。')
} else {
  console.log('check-style: 通过，无裸色值、无越界样式文件。')
}