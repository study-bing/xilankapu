/**
 * 展厅氛围背景音乐（Web Audio，离线零素材、可循环）。
 *
 * 设计取向：舒展、安静、像织锦旁的古筝泛音，不用节拍和织机噪声。
 *  - 低层持续 pad：两个失谐正弦 + 缓慢呼吸包络；
 *  - 五声音阶拨弦：三角波短衰减，随机漫步上下行，留长余韵；
 *  - 偶发回声：第二声部延迟重复，制造空间感；
 *  - 总线低通 + 缓入，避免开场炸耳。
 * 播放/暂停由 enabled 标志驱动，和 settings.music 对齐；断网、离线 U 盘均可播放。
 */

const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25]
const BEAT_MS = 1450

let ctx = null
let master = null
let padGain = null
let seqTimer = 0
let started = false
let enabled = false
let step = 0
let lastBeatAt = -1
/**
 * 浏览器只允许在用户手势之后创建 AudioContext，手势前建会在控制台打
 * "The AudioContext was not allowed to start"。所以手势前一律不建：
 * 开关照记（enabled），上下文等第一次 pointerdown/keydown 调 unlock() 时再创建。
 */
let gestured = false

function ensureContext() {
  if (ctx) return ctx
  if (!gestured) return null
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = 0
  const lowpass = ctx.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.frequency.value = 1100
  lowpass.Q.value = 0.3
  master.connect(lowpass)
  lowpass.connect(ctx.destination)
  padGain = ctx.createGain()
  padGain.gain.value = 0.13
  padGain.connect(master)
  return ctx
}

function envGain(attack, release, peak) {
  const g = ctx.createGain()
  const t = ctx.currentTime
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release)
  return g
}

function playPad() {
  if (!ctx) return
  ;[130.81, 196.0].forEach((freq, i) => {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq
    osc.detune.value = i === 0 ? -5 : 6
    const g = envGain(3.5, 4.6, 0.1 - i * 0.03)
    osc.connect(g)
    g.connect(padGain)
    osc.start()
    osc.stop(ctx.currentTime + 8.2)
  })
}

function playPluck(freq, when = 0, peak = 0.085) {
  if (!ctx) return
  const t = ctx.currentTime + when
  const osc = ctx.createOscillator()
  osc.type = 'triangle'
  osc.frequency.value = freq
  const osc2 = ctx.createOscillator()
  osc2.type = 'sine'
  osc2.frequency.value = freq * 2
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5)
  const g2 = ctx.createGain()
  g2.gain.value = 0.18
  osc.connect(g)
  osc2.connect(g2)
  g2.connect(g)
  g.connect(master)
  osc.start(t)
  osc2.start(t)
  osc.stop(t + 1.6)
  osc2.stop(t + 1.6)
}

function scheduleLoop() {
  // 上下文还没被用户手势解锁时 currentTime 是冻结的，此时排的音符会在解锁那一刻一起炸响。
  // 所以没在运行、或音乐本来就没开，就直接跳过这一拍。
  if (!ctx || ctx.state !== 'running' || !enabled) return
  // 同一拍可能被 unlock() 和 setEnabled() 各触发一次，0.4 秒内只排一次
  if (ctx.currentTime - lastBeatAt < 0.4) return
  lastBeatAt = ctx.currentTime
  playPad()
  step = Math.min(SCALE.length - 1, Math.max(0, step + Math.floor(Math.random() * 5) - 2))
  const freq = SCALE[step] * (Math.random() < 0.2 ? 2 : 1)
  playPluck(freq, 0, 0.09)
  if (Math.random() < 0.45) playPluck(freq / 2, BEAT_MS / 1000 / 2, 0.05)
  if (Math.random() < 0.25) playPluck(SCALE[step], BEAT_MS / 1000, 0.055)
}

function startLoop() {
  if (started) return
  started = true
  scheduleLoop()
  seqTimer = window.setInterval(scheduleLoop, BEAT_MS)
}

/** 恢复是异步的：等上下文真正跑起来再补第一拍，否则开场要白等一个节拍。 */
function resumeAndPlay() {
  if (!ctx) return
  if (ctx.state === 'running') {
    scheduleLoop()
    return
  }
  ctx.resume().then(() => { if (enabled) scheduleLoop() }, () => {})
}

export const bgm = {
  /** 用户手势后调用：解锁上下文并按当前 enabled 播放。 */
  unlock() {
    // 只有这里（第一次 pointerdown/keydown 里）才放行建上下文
    gestured = true
    const c = ensureContext()
    if (!c) return
    resumeAndPlay()
    startLoop()
    if (enabled) master.gain.setTargetAtTime(0.55, c.currentTime, 1.1)
  },
  /** 设置播放/暂停，与 settings.music 对齐。 */
  setEnabled(value) {
    enabled = !!value
    // 手势前只记开关、不建上下文；等 unlock() 时按 enabled 起播
    const c = ensureContext()
    if (!c) return
    if (enabled) resumeAndPlay()
    startLoop()
    master.gain.setTargetAtTime(enabled ? 0.55 : 0, c.currentTime, 0.3)
  },
  isEnabled() {
    return enabled
  },
  /** 共享音频上下文：声景引擎复用同一个 AudioContext，离线一体机不额外多开上下文。手势前返回 null。 */
  getContext() {
    return ensureContext()
  },
  dispose() {
    window.clearInterval(seqTimer)
    started = false
    enabled = false
    lastBeatAt = -1
    if (ctx) {
      ctx.close()
      ctx = null
      master = null
      padGain = null
    }
  }
}
