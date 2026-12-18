/**
 * 展厅氛围背景音乐（Web Audio 实时合成，零素材、可循环、断网可响）。
 *
 * 新编曲（2026-12-18 换曲）：D 羽调式的「编钟 + 弦垫」，比旧版更沉、更像博物馆的黄昏。
 *  - 弦垫：根音 + 五度 + 八度三路失谐振荡，每 4 拍换一次根音（D → G → A → D），慢起慢落；
 *  - 编钟句：12 拍固定动机（不是随机漫步，听得出是同一支曲子），磬音色（非整数泛音）长衰减，句内留休止；
 *  - 泛音点缀：每 4 拍一次高八度轻音，像远处的一声铃；
 *  - 回声：延迟 0.42s + 反馈 0.28，让钟声在厅里留尾音；总线低通 + 缓入，开场不炸耳。
 * 播放/暂停由 enabled 标志驱动，和 settings.music 对齐；离线 U 盘、无外网都能播。
 */

const BEAT_MS = 1900
/** D 羽调式（D F G A C）12 拍动机，0 是休止 */
const PHRASE = [293.66, 440.0, 392.0, 349.23, 293.66, 0, 440.0, 523.25, 587.33, 523.25, 440.0, 0]
/** 每 4 拍换一次弦垫根音：D2 → G2 → A2 → D2 */
const ROOTS = [73.42, 98.0, 110.0, 73.42]
/** 磬/编钟的非整数泛音倍数与各自音量、衰减 */
const BELL_PARTIALS = [
  { mult: 1, level: 1, decay: 3.4 },
  { mult: 2.76, level: 0.28, decay: 2.3 },
  { mult: 5.4, level: 0.1, decay: 1.2 }
]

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
  lowpass.frequency.value = 1500
  lowpass.Q.value = 0.25
  // 回声支路：延迟 + 反馈 + 湿声量，钟声在厅里留 1 秒多的尾音
  const delay = ctx.createDelay(1)
  delay.delayTime.value = 0.42
  const feedback = ctx.createGain()
  feedback.gain.value = 0.28
  const wet = ctx.createGain()
  wet.gain.value = 0.34
  master.connect(lowpass)
  lowpass.connect(ctx.destination)
  lowpass.connect(delay)
  delay.connect(feedback)
  feedback.connect(delay)
  delay.connect(wet)
  wet.connect(ctx.destination)
  padGain = ctx.createGain()
  padGain.gain.value = 0.11
  padGain.connect(master)
  return ctx
}

/** 弦垫：三路失谐振荡，4.2 秒起、6.5 秒落，相邻两次的尾巴叠在一起，听不到接缝。 */
function playPad(root) {
  if (!ctx) return
  const t = ctx.currentTime
  ;[1, 1.5, 2].forEach((mult, i) => {
    const osc = ctx.createOscillator()
    osc.type = i === 0 ? 'sine' : 'triangle'
    osc.frequency.value = root * mult
    osc.detune.value = [-6, 4, 7][i]
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.1 - i * 0.028, t + 4.2)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 10.7)
    osc.connect(g)
    g.connect(padGain)
    osc.start(t)
    osc.stop(t + 10.9)
  })
}

/** 磬/编钟：基音 + 两个非整数泛音，泛音衰减更快，听感从「电子音」变成「金石」。 */
function playBell(freq, at = 0, peak = 0.07) {
  if (!ctx) return
  const t = ctx.currentTime + at
  for (const part of BELL_PARTIALS) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq * part.mult
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak * part.level, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + part.decay)
    osc.connect(g)
    g.connect(master)
    osc.start(t)
    osc.stop(t + part.decay + 0.05)
  }
}

function scheduleLoop() {
  // 上下文还没被用户手势解锁时 currentTime 是冻结的，此时排的音符会在解锁那一刻一起炸响。
  // 所以没在运行、或音乐本来就没开，就直接跳过这一拍。
  if (!ctx || ctx.state !== 'running' || !enabled) return
  // 同一拍可能被 unlock() 和 setEnabled() 各触发一次，0.4 秒内只排一次
  if (ctx.currentTime - lastBeatAt < 0.4) return
  lastBeatAt = ctx.currentTime
  const beat = step % PHRASE.length
  if (beat % 4 === 0) playPad(ROOTS[(beat / 4) % ROOTS.length])
  const freq = PHRASE[beat]
  if (freq) playBell(freq, 0, 0.075)
  // 泛音点缀：落在每句第 3 拍的后半拍，高八度、很轻
  if (beat % 4 === 2) playBell(1174.66, BEAT_MS / 1000 / 2, 0.016)
  step = (step + 1) % PHRASE.length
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
    step = 0
    if (ctx) {
      ctx.close()
      ctx = null
      master = null
      padGain = null
    }
  }
}
