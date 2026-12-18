/**
 * 西兰卡普声景引擎（纯 Web Audio 实时合成，零外部音频文件，断网可响）。
 *
 * 双轨：
 *  - 氛围 BGM：直接复用 bgmEngine（《锦韵武陵》D 宫五声丝竹背景音乐），这里只做转发，
 *    避免两个引擎各放各的；
 *  - 微交互 SFX：本文件合成，走独立的 sfx 总线直连扬声器，不经过 BGM 那条 1500Hz 低通，
 *    所以不会被闷掉。
 *
 * 约定：
 *  - SFX 开关读 settings.sfx，调用方只管调 playXxx()；
 *  - 浏览器要求用户手势后才能出声：main.js 里 installAutoUnlock() 会在第一次点击/按键时解锁；
 *  - 手势前连 AudioContext 都不创建（浏览器会打 "was not allowed to start" 告警），所以这里也不去碰它；
 *  - 上下文没在运行（未解锁、被系统挂起）时直接跳过，绝不把声音攒到解锁那一刻一起炸出来；
 *  - 音量刻意压得很低：展厅里声音是「摸到材质」的反馈，不是提示音。
 */
import { bgm } from './bgmEngine.js'
import { settings } from './settings.js'

/** C 调五声音阶（宫商角徵羽），高八度用于轻音 */
const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]

let sfxBus = null
let noiseBuffer = null
let lastHoverAt = 0
/** 首次手势前不碰音频上下文（见文件头约定），sound.unlock() 里置 true。 */
let unlocked = false

/** 拿到可用的上下文，并保证 sfx 总线挂在当前上下文上（bgm.dispose() 后上下文会换新）。 */
function context() {
  if (!unlocked) return null
  const ctx = bgm.getContext()
  if (!ctx) return null
  if (!sfxBus || sfxBus.context !== ctx) {
    sfxBus = ctx.createGain()
    sfxBus.gain.value = 0.9
    sfxBus.connect(ctx.destination)
    noiseBuffer = null
  }
  return ctx
}

function ready() {
  if (!settings.sfx) return null
  const ctx = context()
  if (!ctx || ctx.state !== 'running') return null
  return ctx
}

/** 半秒白噪声，丝绸摩擦、木梭、针线这些「气声」都从它滤出来。 */
function noise(ctx) {
  if (noiseBuffer) return noiseBuffer
  const len = Math.floor(ctx.sampleRate * 0.5)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1
  noiseBuffer = buf
  return buf
}

/** 一个带包络的振荡器音：partial 给出非整数倍泛音，听感从「电子音」变成「玉磬/编钟」。 */
function tone(ctx, { freq, to, type = 'sine', at = 0, attack = 0.006, decay = 0.3, peak = 0.08, partial = 0 }) {
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + attack + decay)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(peak, t + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  osc.connect(gain)
  gain.connect(sfxBus)
  osc.start(t)
  osc.stop(t + attack + decay + 0.02)
  if (partial) tone(ctx, { freq: freq * partial, at, attack, decay: decay * 0.6, peak: peak * 0.22 })
}

/** 一段滤波噪声：to 让滤波器扫频，模拟「滑过」的移动感。 */
function hiss(ctx, { at = 0, attack = 0.004, decay = 0.08, peak = 0.06, type = 'bandpass', freq = 2000, to, q = 1.2 }) {
  const t = ctx.currentTime + at
  const src = ctx.createBufferSource()
  src.buffer = noise(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.frequency.setValueAtTime(freq, t)
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + attack + decay)
  filter.Q.value = q
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(peak, t + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(sfxBus)
  src.start(t, Math.random() * 0.2) // 随机起点：连续触发时每次听到的噪声段不同
  src.stop(t + attack + decay + 0.02)
}

/** 极轻的丝弦拨动气音：热点、珍品卡悬停。鼠标扫过一排卡片时靠节流避免连成一片。 */
function playHover() {
  const ctx = ready()
  if (!ctx) return
  const now = performance.now()
  if (now - lastHoverAt < 70) return
  lastHoverAt = now
  const freq = PENTA[Math.floor(Math.random() * PENTA.length)] * 2
  tone(ctx, { freq, attack: 0.004, decay: 0.16, peak: 0.02 })
  hiss(ctx, { type: 'highpass', freq: 5200, decay: 0.05, peak: 0.01, q: 0.7 })
}

/** 温润的展柜滑开声 + 玉磬轻音：打开展陈弹窗。 */
function playOpen() {
  const ctx = ready()
  if (!ctx) return
  hiss(ctx, { type: 'lowpass', freq: 500, to: 1800, attack: 0.05, decay: 0.22, peak: 0.028, q: 0.6 })
  tone(ctx, { freq: 783.99, decay: 0.55, peak: 0.065, partial: 2.76 })
  tone(ctx, { freq: 1174.66, at: 0.05, decay: 0.6, peak: 0.04 })
}

/** 柔和的收合气音：关闭弹窗。 */
function playClose() {
  const ctx = ready()
  if (!ctx) return
  tone(ctx, { freq: 587.33, to: 392, decay: 0.24, peak: 0.045 })
  hiss(ctx, { type: 'lowpass', freq: 1600, to: 500, attack: 0.01, decay: 0.16, peak: 0.022, q: 0.6 })
}

/** 木质织机梭子滑过：切换展厅、技艺步骤、织机热点。 */
function playShuttle() {
  const ctx = ready()
  if (!ctx) return
  hiss(ctx, { freq: 1300, to: 2800, attack: 0.015, decay: 0.16, peak: 0.065, q: 1.6 })
  tone(ctx, { freq: 196, to: 150, type: 'triangle', decay: 0.07, peak: 0.055 })
}

/** 锦匣开启 + 金光泛音和弦：重生挑战抽盲盒。 */
function playUnbox() {
  const ctx = ready()
  if (!ctx) return
  tone(ctx, { freq: 110, to: 68, decay: 0.16, peak: 0.11 })
  hiss(ctx, { freq: 900, to: 3200, attack: 0.02, decay: 0.28, peak: 0.032, q: 0.9 })
  ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    tone(ctx, { freq, at: 0.1 + i * 0.07, decay: 1.1, peak: 0.045, partial: 2.76 })
  })
}

/** 一针穿布的短促轻响：缝合动画每落一针调一次，由调用方控制节奏。 */
function playStitch() {
  const ctx = ready()
  if (!ctx) return
  hiss(ctx, { type: 'highpass', freq: 2600, attack: 0.002, decay: 0.045, peak: 0.055, q: 0.8 })
  tone(ctx, { freq: 1320, to: 990, type: 'triangle', attack: 0.002, decay: 0.035, peak: 0.03 })
}

/**
 * 入场「由暗到亮」：门开之后先是一口低频铺底，泛音一层层往上亮开，
 * 亮到顶时敲一声磬——和「灯把展厅照开」的画面同步。D 宫五声音域，与《锦韵武陵》同调不打架。
 */
function playDawn() {
  const ctx = ready()
  if (!ctx) return
  tone(ctx, { freq: 73.42, attack: 0.3, decay: 2.0, peak: 0.075 })
  hiss(ctx, { type: 'bandpass', freq: 420, to: 5200, attack: 0.55, decay: 1.35, peak: 0.028, q: 0.7 })
  ;[146.83, 220.0, 293.66, 440.0, 587.33, 880.0].forEach((freq, i) => {
    tone(ctx, { freq, at: 0.1 + i * 0.12, attack: 0.14, decay: 2.3, peak: 0.042, partial: 2.76 })
  })
  tone(ctx, { freq: 1174.66, at: 0.92, attack: 0.008, decay: 1.7, peak: 0.05, partial: 2.76 })
}

/** 清越的编钟/古筝琶音：拼图完成、答题通关、作品生成。 */
function playSuccess() {
  const ctx = ready()
  if (!ctx) return
  ;[659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
    tone(ctx, { freq, at: i * 0.09, decay: 1.3, peak: 0.055, partial: 2.76 })
  })
  tone(ctx, { freq: 196, decay: 0.9, peak: 0.045 })
}

export const sound = {
  /** 第一次用户手势里调用：解锁音频上下文，BGM 按 settings.music 柔和淡入。 */
  unlock() {
    unlocked = true
    bgm.unlock()
  },
  /** BGM 开关，与顶栏的 settings.music 对齐。 */
  setMusic(value) {
    bgm.setEnabled(value)
  },
  get musicOn() {
    return bgm.isEnabled()
  },
  /** 微交互音效开关（持久化在 settings.sfx）。 */
  setSfx(value) {
    settings.setSfx(value)
  },
  get sfxOn() {
    return settings.sfx
  },
  playHover,
  playOpen,
  playClose,
  playShuttle,
  playUnbox,
  playStitch,
  playDawn,
  playSuccess
}

let autoUnlockInstalled = false

/** 在 main.js 调一次：第一次点击/按键时解锁音频，之后自动摘掉监听。 */
export function installAutoUnlock() {
  if (autoUnlockInstalled || typeof window === 'undefined') return
  autoUnlockInstalled = true
  const unlockOnce = () => {
    window.removeEventListener('pointerdown', unlockOnce, true)
    window.removeEventListener('keydown', unlockOnce, true)
    sound.unlock()
  }
  window.addEventListener('pointerdown', unlockOnce, true)
  window.addEventListener('keydown', unlockOnce, true)
}
