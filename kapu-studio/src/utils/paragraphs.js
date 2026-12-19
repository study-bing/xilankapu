/**
 * 把一段正文拆成段落。
 * 后台文案框里用换行（空行或单换行）分段，前台按段渲染，避免把多段内容挤成一坨。
 * 没有换行时返回单段，行为与改造前一致。
 */
export function toParagraphs(text) {
  return String(text || '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
}
