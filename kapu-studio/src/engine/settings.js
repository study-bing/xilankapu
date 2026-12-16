import { reactive } from 'vue'

/**
 * 展厅偏好设置（讲解、音乐、音效），localStorage 持久化，reactive 供组件联动。
 * 讲解语音默认关闭（调优期间避免自动出声），音乐、音效默认开；需要时在顶栏手动打开讲解。
 */
function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : raw === '1'
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value ? '1' : '0')
  } catch {
    /* 离线隐私模式下忽略写入失败 */
  }
}

export const settings = reactive({
  guide: read('xilan_guide', false),
  music: read('xilan_music', true),
  sfx: read('xilan_sfx', true),
  /** 性能降级：关掉重毛玻璃、扫光与 3D 粒子循环，供低配一体机使用 */
  liteFx: read('xilan_lite_fx', false),
  setGuide(value) {
    this.guide = !!value
    write('xilan_guide', this.guide)
  },
  setMusic(value) {
    this.music = !!value
    write('xilan_music', this.music)
  },
  setSfx(value) {
    this.sfx = !!value
    write('xilan_sfx', this.sfx)
  },
  setLiteFx(value) {
    this.liteFx = !!value
    write('xilan_lite_fx', this.liteFx)
  },
  toggleGuide() {
    this.setGuide(!this.guide)
  },
  toggleMusic() {
    this.setMusic(!this.music)
  },
  toggleSfx() {
    this.setSfx(!this.sfx)
  },
  toggleLiteFx() {
    this.setLiteFx(!this.liteFx)
  }
})
