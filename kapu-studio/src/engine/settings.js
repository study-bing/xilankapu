import { reactive } from 'vue'

/**
 * 展厅偏好设置（讲解、音乐），localStorage 持久化，reactive 供组件联动。
 * 默认讲解开、音乐开；评委或管理员可在顶栏关闭。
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
  guide: read('xilan_guide', true),
  music: read('xilan_music', true),
  setGuide(value) {
    this.guide = !!value
    write('xilan_guide', this.guide)
  },
  setMusic(value) {
    this.music = !!value
    write('xilan_music', this.music)
  },
  toggleGuide() {
    this.setGuide(!this.guide)
  },
  toggleMusic() {
    this.setMusic(!this.music)
  }
})
