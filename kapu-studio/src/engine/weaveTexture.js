/**
 * 程序化织锦贴图：离屏 canvas 现算，零外部图片，秒开。
 *
 * 给任意一张 2D 纹样贴图配上「经纬交织」的凹凸与粗糙度，它就有了布料的厚度和丝线反光：
 *   const { normalMap, roughnessMap } = createWeaveTextures({ repeat: [8, 8] })
 *   material.normalMap = normalMap
 *   material.roughnessMap = roughnessMap
 *
 * 为什么是两张图：
 *  - 法线图：让聚光灯扫过时，经线压着纬线的高低差产生真实的明暗；
 *  - 粗糙度图：线脊（露在上面的那根线）更光滑，带丝绸光泽；线缝更粗糙，吃光。
 * 两张图都按平纹（通经断纬的最简形态）建模，threads 取偶数才能首尾无缝平铺。
 */
import { CanvasTexture, RepeatWrapping } from 'three'

const DEFAULTS = {
  /** 贴图边长（像素），2 的幂最省显存 */
  size: 256,
  /** 一个平铺单元里的线数，必须是偶数，否则首尾经纬对不上 */
  threads: 16,
  /** 凹凸强度：越大线越「鼓」，过大会在掠射角下发黑 */
  strength: 2.2,
  /** 在模型 UV 上重复多少次 */
  repeat: [6, 6]
}

/**
 * 平纹高度场：返回 0~1。
 * 经线竖着走、纬线横着走，同一格里谁在上由 (列 + 行) 的奇偶决定，
 * 所以一根线沿着自己的方向是「一上一下」起伏的。
 */
function weaveHeight(x, y, cell) {
  const u = x / cell
  const v = y / cell
  const iu = Math.floor(u)
  const iv = Math.floor(v)
  const fu = u - iu
  const fv = v - iv
  const warpProfile = Math.sin(Math.PI * fu) // 经线的横截面：中间鼓、两侧落到缝里
  const weftProfile = Math.sin(Math.PI * fv) // 纬线的横截面
  const warp = warpProfile * (0.5 + 0.5 * (iu % 2 === 0 ? 1 : -1) * Math.sin(Math.PI * v))
  const weft = weftProfile * (0.5 - 0.5 * (iv % 2 === 0 ? 1 : -1) * Math.sin(Math.PI * u))
  return Math.max(warp, weft)
}

function heightField(size, threads) {
  const cell = size / threads
  const field = new Float32Array(size * size)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      field[y * size + x] = weaveHeight(x + 0.5, y + 0.5, cell)
    }
  }
  return field
}

/** 取样时首尾相接，保证平铺无缝。 */
function sample(field, size, x, y) {
  const xi = (x + size) % size
  const yi = (y + size) % size
  return field[yi * size + xi]
}

function resolve(options = {}) {
  const { size, threads, strength, repeat } = { ...DEFAULTS, ...options }
  return {
    size: Math.max(32, Math.round(size)),
    threads: Math.max(2, Math.round(threads) + (Math.round(threads) % 2)),
    strength,
    repeat
  }
}

function finish(canvas, repeat) {
  const texture = new CanvasTexture(canvas)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.repeat.set(repeat[0], repeat[1])
  // 法线/粗糙度是数据不是颜色，保持默认的 NoColorSpace，不做 sRGB 解码
  return texture
}

/** 经纬凹凸法线图（切线空间，OpenGL 约定：绿通道朝上）。 */
export function createWeaveNormalTexture(options = {}) {
  const { size, threads, strength, repeat } = resolve(options)
  const field = heightField(size, threads)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      // canvas 的 y 轴朝下，而贴图 flipY 后 v 轴朝上，所以 y 方向取反
      const nx = (sample(field, size, x - 1, y) - sample(field, size, x + 1, y)) * strength
      const ny = (sample(field, size, x, y + 1) - sample(field, size, x, y - 1)) * strength
      const len = Math.hypot(nx, ny, 1)
      const i = (y * size + x) * 4
      image.data[i] = Math.round((nx / len) * 127.5 + 127.5)
      image.data[i + 1] = Math.round((ny / len) * 127.5 + 127.5)
      image.data[i + 2] = Math.round((1 / len) * 127.5 + 127.5)
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return finish(canvas, repeat)
}

/** 粗糙度图：线脊光滑（约 0.5，带丝光），线缝粗糙（约 0.92）。three 读绿通道。 */
export function createWeaveRoughnessTexture(options = {}) {
  const { size, threads, repeat } = resolve(options)
  const field = heightField(size, threads)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  for (let i = 0; i < field.length; i += 1) {
    const rough = 0.92 - 0.42 * Math.pow(field[i], 1.5)
    const value = Math.round(rough * 255)
    image.data[i * 4] = value
    image.data[i * 4 + 1] = value
    image.data[i * 4 + 2] = value
    image.data[i * 4 + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  return finish(canvas, repeat)
}

/** 一次拿到两张贴图。 */
export function createWeaveTextures(options = {}) {
  return {
    normalMap: createWeaveNormalTexture(options),
    roughnessMap: createWeaveRoughnessTexture(options)
  }
}

/** 弹窗/检视器关闭时调用，别让显存一直涨。 */
export function disposeWeaveTextures(textures = {}) {
  Object.values(textures).forEach((texture) => texture?.dispose?.())
}
