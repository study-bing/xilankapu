import { loadImage } from './spliceCanvas.js'

export async function renderPoster({ beforeSrc, afterSrc, slogan, frameSrc, link, brand = '西兰卡普' }) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1680
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#F6F2EB'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#1E1C1A'
  ctx.fillRect(48, 48, canvas.width - 96, 220)
  ctx.fillStyle = '#F6F2EB'
  ctx.font = '600 64px Songti SC, STSong, serif'
  ctx.fillText(brand, 88, 150)
  ctx.font = '28px Songti SC, STSong, serif'
  ctx.fillStyle = '#E6DEC8'
  ctx.fillText('重生纪念', 88, 210)

  const before = beforeSrc ? await loadImage(beforeSrc).catch(() => null) : null
  const after = afterSrc ? await loadImage(afterSrc).catch(() => null) : null
  const drawPhoto = (image, x, y, w, h) => {
    ctx.fillStyle = '#fff'
    ctx.fillRect(x, y, w, h)
    if (!image) return
    const scale = Math.min(w / image.width, h / image.height)
    const dw = image.width * scale
    const dh = image.height * scale
    ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  }
  drawPhoto(before, 84, 320, 430, 560)
  drawPhoto(after, 566, 320, 430, 560)
  ctx.fillStyle = '#8E887D'
  ctx.font = '24px PingFang SC, sans-serif'
  ctx.fillText('缝合之前', 84, 920)
  ctx.fillText('这一次的样子', 566, 920)

  ctx.fillStyle = '#252523'
  ctx.font = '600 42px Songti SC, STSong, serif'
  wrapText(ctx, slogan || '', 84, 1020, 900, 58)

  if (frameSrc) {
    const frame = await loadImage(frameSrc).catch(() => null)
    if (frame) ctx.drawImage(frame, 740, 1280, 250, 250)
  }
  ctx.fillStyle = '#285A58'
  ctx.font = '26px PingFang SC, sans-serif'
  ctx.fillText(link || brand, 84, 1480)
  ctx.strokeStyle = '#B98746'
  ctx.lineWidth = 2
  ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96)
  return canvas.toDataURL('image/png')
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  let line = ''
  let top = y
  for (const char of String(text)) {
    const next = line + char
    if (ctx.measureText(next).width > maxWidth) {
      ctx.fillText(line, x, top)
      line = char
      top += lineHeight
    } else {
      line = next
    }
  }
  if (line) ctx.fillText(line, x, top)
}
