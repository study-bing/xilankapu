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

function ensureContext() {
  if (ctx) return ctx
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

export const bgm = {
  /** 用户手势后调用：解锁上下文并按当前 enabled 播放。 */
  unlock() {
    const c = ensureContext()
    if (!c) return
    if (c.state === 'suspended') c.resume()
    startLoop()
    if (enabled) master.gain.setTargetAtTime(0.55, c.currentTime, 1.1)
  },
  /** 设置播放/暂停，与 settings.music 对齐。 */
  setEnabled(value) {
    enabled = !!value
    const c = ensureContext()
    if (!c) return
    if (c.state === 'suspended') c.resume()
    startLoop()
    master.gain.setTargetAtTime(enabled ? 0.55 : 0, c.currentTime, 0.3)
  },
  isEnabled() {
    return enabled
  },
  dispose() {
    window.clearInterval(seqTimer)
    started = false
    enabled = false
    if (ctx) {
      ctx.close()
      ctx = null
      master = null
      padGain = null
    }
  }
}
