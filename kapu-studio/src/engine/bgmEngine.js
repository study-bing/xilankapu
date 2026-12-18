/**
 * 展厅氛围背景音乐引擎（本地高质感离线音频为主 + D 宫五声温暖合成器兜底，零外网依赖）。
 *
 * 曲目：《锦韵武陵》（D 宫五声大调，72 BPM，约 106.7s 无缝循环）
 * 特点：
 *  - 主通路走 HTMLAudioElement 加载本地 `/assets/audio/hall-bgm.mp3`，
 *    不接入 Web Audio MediaElementSource，确保离线包 `file://` 双击打开也绝不因 CORS 静音；
 *  - 自带平滑淡入淡出，支持「讲解员说话时自动柔和避让（setDucked）」；
 *  - 若本地 MP3 被误删或加载失败，自动切换内置 D 宫五声大调温暖拨弦合成器兜底；
 *  - 共享同一个 AudioContext 给 soundEngine.js（手势前绝不创建上下文，避免浏览器自动播放警告）。
 */
import { publicPath } from '../utils/assetUrl.js'

const BGM_SRC = '/assets/audio/hall-bgm.mp3'
const BASE_VOLUME = 0.42
const DUCK_VOLUME = 0.12
const FALLBACK_GAIN = 0.52

/** 兜底合成器：D 宫五声大调（D4 E4 F#4 A4 B4 D5 E5 F#5 A5）温暖拨弦句 */
const BEAT_MS = 1250
const PHRASE = [293.66, 369.99, 440.0, 587.33, 493.88, 440.0, 369.99, 0, 329.63, 369.99, 440.0, 587.33, 659.25, 587.33, 440.0, 0]
const ROOTS = [73.42, 61.74, 98.0, 110.0]

let ctx = null
let audio = null
let audioBroken = false
let enabled = false
let ducked = false
let gestured = false

// HTMLAudio 音量平滑过渡状态
let fadeRaf = 0
let fadeStart = 0
let fadeFrom = 0
let fadeTo = 0
let fadeMs = 450
let pauseAfterFade = false

// 兜底 Web Audio 合成器节点与状态
let fallbackMaster = null
let fallbackPadGain = null
let seqTimer = 0
let fallbackStarted = false
let step = 0
let lastBeatAt = -1

function targetVolume() {
  if (!enabled) return 0
  return ducked ? DUCK_VOLUME : BASE_VOLUME
}

function ensureContext() {
  if (ctx) return ctx
  if (!gestured) return null
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  return ctx
}

function ensureFallbackNodes() {
  const c = ensureContext()
  if (!c) return null
  if (fallbackMaster && fallbackMaster.context === c) return c
  fallbackMaster = c.createGain()
  fallbackMaster.gain.value = 0
  const lowpass = c.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.frequency.value = 2100
  lowpass.Q.value = 0.25
  const delay = c.createDelay(1)
  delay.delayTime.value = 0.36
  const feedback = c.createGain()
  feedback.gain.value = 0.22
  const wet = c.createGain()
  wet.gain.value = 0.24
  fallbackMaster.connect(lowpass)
  lowpass.connect(c.destination)
  lowpass.connect(delay)
  delay.connect(feedback)
  feedback.connect(delay)
  delay.connect(wet)
  wet.connect(c.destination)
  fallbackPadGain = c.createGain()
  fallbackPadGain.gain.value = 0.14
  fallbackPadGain.connect(fallbackMaster)
  return c
}

function playFallbackPad(root) {
  if (!ctx || !fallbackPadGain) return
  const t = ctx.currentTime
  ;[1, 1.5, 2].forEach((mult, i) => {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = root * mult
    osc.detune.value = [-4, 3, 5][i]
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.08 - i * 0.02, t + 2.4)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 6.4)
    osc.connect(g)
    g.connect(fallbackPadGain)
    osc.start(t)
    osc.stop(t + 6.6)
  })
}

function playFallbackPluck(freq, at = 0, peak = 0.06) {
  if (!ctx || !fallbackMaster) return
  const t = ctx.currentTime + at
  ;[
    { mult: 1, level: 1, decay: 2.2 },
    { mult: 2, level: 0.32, decay: 1.3 },
    { mult: 3, level: 0.12, decay: 0.7 }
  ].forEach((part) => {
    const osc = ctx.createOscillator()
    osc.type = part.mult === 1 ? 'triangle' : 'sine'
    osc.frequency.value = freq * part.mult
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak * part.level, t + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t + part.decay)
    osc.connect(g)
    g.connect(fallbackMaster)
    osc.start(t)
    osc.stop(t + part.decay + 0.05)
  })
}

function scheduleFallbackLoop() {
  if (!audioBroken || !ctx || ctx.state !== 'running' || !enabled) return
  if (ctx.currentTime - lastBeatAt < 0.35) return
  lastBeatAt = ctx.currentTime
  const beat = step % PHRASE.length
  if (beat % 4 === 0) playFallbackPad(ROOTS[(beat / 4) % ROOTS.length])
  const freq = PHRASE[beat]
  if (freq) playFallbackPluck(freq, 0, 0.06)
  step = (step + 1) % PHRASE.length
}

function startFallbackLoop() {
  if (!audioBroken || !gestured) return
  const c = ensureFallbackNodes()
  if (!c) return
  if (c.state === 'suspended') {
    c.resume().then(() => { if (enabled) scheduleFallbackLoop() }, () => {})
  } else {
    scheduleFallbackLoop()
  }
  if (!fallbackStarted) {
    fallbackStarted = true
    seqTimer = window.setInterval(scheduleFallbackLoop, BEAT_MS)
  }
  const gain = enabled ? FALLBACK_GAIN * (ducked ? 0.32 : 1) : 0
  fallbackMaster?.gain.setTargetAtTime(gain, c.currentTime, 0.35)
}

function stopFade() {
  if (fadeRaf) {
    window.cancelAnimationFrame(fadeRaf)
    fadeRaf = 0
  }
}

function fadeAudioTo(target, durationMs, stopWhenDone = false) {
  if (!audio) return
  stopFade()
  fadeFrom = audio.volume
  fadeTo = Math.max(0, Math.min(1, target))
  fadeMs = Math.max(60, durationMs)
  pauseAfterFade = stopWhenDone
  if (Math.abs(fadeTo - fadeFrom) < 0.002) {
    audio.volume = fadeTo
    if (pauseAfterFade && fadeTo <= 0.002) audio.pause()
    return
  }
  fadeStart = performance.now()
  const tick = (now) => {
    const p = Math.min(1, (now - fadeStart) / fadeMs)
    const eased = p * (2 - p)
    if (!audio) return
    audio.volume = Math.max(0, Math.min(1, fadeFrom + (fadeTo - fadeFrom) * eased))
    if (p < 1) {
      fadeRaf = window.requestAnimationFrame(tick)
    } else {
      fadeRaf = 0
      if (pauseAfterFade && fadeTo <= 0.002) audio.pause()
    }
  }
  fadeRaf = window.requestAnimationFrame(tick)
}

function ensureAudio() {
  if (audio || audioBroken || typeof Audio === 'undefined') return audio
  const el = new Audio(publicPath(BGM_SRC))
  el.loop = true
  el.preload = 'auto'
  el.volume = 0
  el.addEventListener('error', () => {
    if (audioBroken) return
    audioBroken = true
    stopFade()
    audio = null
    if (enabled && gestured) startFallbackLoop()
  })
  audio = el
  return audio
}

function syncPlayback(durationMs) {
  if (!gestured) return
  if (audioBroken) {
    startFallbackLoop()
    return
  }
  const el = ensureAudio()
  if (!el) {
    audioBroken = true
    startFallbackLoop()
    return
  }
  if (enabled) {
    if (el.paused) {
      el.play().then(
        () => fadeAudioTo(targetVolume(), durationMs, false),
        () => {}
      )
    } else {
      fadeAudioTo(targetVolume(), durationMs, false)
    }
  } else {
    if (!el.paused) fadeAudioTo(0, durationMs, true)
    else el.volume = 0
  }
}

export const bgm = {
  /** 用户首次点击/按键手势后调用：解锁 AudioContext 并按 enabled 柔和淡入播放。 */
  unlock() {
    gestured = true
    const c = ensureContext()
    if (c && c.state === 'suspended') c.resume().catch(() => {})
    if (enabled) syncPlayback(1200)
  },
  /** 设置播放/暂停，与顶栏 settings.music 对齐。 */
  setEnabled(value) {
    enabled = !!value
    if (!gestured) return
    syncPlayback(450)
  },
  /** 讲解员说话时自动柔和压低背景音乐，结束后缓慢恢复。 */
  setDucked(value) {
    const next = !!value
    if (ducked === next) return
    ducked = next
    if (!gestured || !enabled) return
    if (audioBroken) {
      if (ctx && fallbackMaster) {
        fallbackMaster.gain.setTargetAtTime(FALLBACK_GAIN * (ducked ? 0.32 : 1), ctx.currentTime, 0.28)
      }
      return
    }
    fadeAudioTo(targetVolume(), ducked ? 350 : 750, false)
  },
  isEnabled() {
    return enabled
  },
  /** 共享音频上下文：声景引擎复用同一个 AudioContext，手势前返回 null。 */
  getContext() {
    return ensureContext()
  },
  dispose() {
    stopFade()
    window.clearInterval(seqTimer)
    fallbackStarted = false
    enabled = false
    ducked = false
    lastBeatAt = -1
    step = 0
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      audio = null
    }
    if (ctx) {
      ctx.close()
      ctx = null
      fallbackMaster = null
      fallbackPadGain = null
    }
  }
}
