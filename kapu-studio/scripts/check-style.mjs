#!/usr/bin/env node
/* 样式防回潮检查（已接入 prebuild，--strict 下存在违规即阻断构建）。
   规则（全部只读，<script>/<template> 里的 Canvas/JS 色值不在检查范围）：
   1. 扫描每个 .vue 文件内的全部 <style> 块（不再只取第一块），出现裸十六进制色值
      （var(--x, #hex) 的兜底位除外）→ 违规；行尾带 style-ok 注释的行跳过，用于语义色等
      确实需要写死的场景。
   2. 扫描 src/styles/admin.css 的裸十六进制色值 → 违规；
      src/styles/tokens.css 只白名单放行令牌声明行（`--x: ...;`）。
   3. 后台样式（src/views/admin/*、src/components/admin/*、AdminShell、admin.css 等）
      禁止使用 var(--p-*) / var(--m-*)，统一消费后台 --a-* / --ui-* 令牌。
   4. 单个 .vue 文件全部 <style> 合计超过 MAX_STYLE_LINES 行 → 提示。
   5. src/styles 之外出现 .css 文件 → 违规。
   默认只告警不阻断；加 --strict 以非零码退出。 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SRC = join(ROOT, 'src')
const MAX_STYLE_LINES = 400
const strict = process.argv.includes('--strict')

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git'])
const STYLE_FILES = new Set(['src/styles/admin.css', 'src/styles/tokens.css'])
const TOKEN_FILE = 'src/styles/tokens.css'
const FORBIDDEN_TOKEN = /\bvar\(\s*--(?:p|m)-[a-z0-9-]+/gi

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

function styleBlocks(source) {
  const blocks = []
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi
  let match
  while ((match = re.exec(source))) {
    const openEnd = match.index + match[0].indexOf('>') + 1
    const lineOffset = source.slice(0, openEnd).split('\n').length - 1
    blocks.push({ css: match[1], offset: lineOffset })
  }
  return blocks
}

function isAdminSource(rel) {
  return (
    rel.startsWith('src/views/admin/') ||
    rel.startsWith('src/components/admin/') ||
    rel === 'src/layouts/AdminShell.vue' ||
    rel === 'src/styles/admin.css' ||
    rel === 'src/components/AssetUploader.vue' ||
    rel === 'src/components/DataSyncModal.vue' ||
    rel === 'src/components/ToastHost.vue'
  )
}

function checkCss(rel, css, offset, problems, { tokenFile = false } = {}) {
  css.split('\n').forEach((line, i) => {
    const lineNo = offset + i + 1
    if (line.includes('style-ok')) return
    // tokens.css 只白名单放行令牌声明行（--x: ...;）
    if (tokenFile && /^\s*--[a-z0-9-]+\s*:/i.test(line)) return
    const stripped = line.replace(/var\(--[a-z0-9-]+,\s*#[0-9a-fA-F]{3,8}\)/gi, '')
    const hits = stripped.match(/#[0-9a-fA-F]{3,8}\b/g)
    if (hits) problems.push(`${rel}:${lineNo} 裸色值 ${hits.join(' ')}`)
  })
}

function checkForbiddenTokens(rel, css, offset, problems) {
  if (!isAdminSource(rel)) return
  css.split('\n').forEach((line, i) => {
    const hits = line.match(FORBIDDEN_TOKEN)
    if (hits) problems.push(`${rel}:${offset + i + 1} 后台禁止引用前台令牌 ${hits.join(' ')}`)
  })
}

const files = walk(SRC)
const problems = []
const notes = []

for (const file of files) {
  const rel = relative(ROOT, file)

  if (file.endsWith('.css') && !rel.startsWith('src/styles/')) {
    problems.push(`${rel}：样式文件必须放在 src/styles/ 下`)
  }

  if (file.endsWith('.css') && STYLE_FILES.has(rel)) {
    const css = readFileSync(file, 'utf8')
    checkCss(rel, css, 0, problems, { tokenFile: rel === TOKEN_FILE })
    checkForbiddenTokens(rel, css, 0, problems)
    continue
  }

  if (!file.endsWith('.vue')) continue

  const source = readFileSync(file, 'utf8')
  const blocks = styleBlocks(source)
  if (!blocks.length) continue

  const lineCount = blocks.reduce((sum, block) => sum + block.css.split('\n').length, 0)
  if (lineCount > MAX_STYLE_LINES) {
    notes.push(`${rel}：<style> 合计 ${lineCount} 行（阈值 ${MAX_STYLE_LINES}）`)
  }

  for (const { css, offset } of blocks) {
    checkCss(rel, css, offset, problems)
    checkForbiddenTokens(rel, css, offset, problems)
  }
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
  console.log('check-style: 通过，无裸色值、无后台前台令牌混用、无越界样式文件。')
}
