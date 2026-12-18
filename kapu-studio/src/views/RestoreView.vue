<script setup>
/**
 * 一键复原：交付给用户后自己就能救回来的入口（#/restore）。
 *
 * 做的事只有一件——把本机浏览器里的平台配置清掉，页面重载后由种子数据重建，
 * 于是展厅、商品、纹样、互动、智能体全部回到交付时的样子，图片引用也一并回到预置。
 * 不进后台、不需要任何技术操作。
 *
 * 不动的东西：
 *  - 顶栏「音乐 / 音效 / 讲解 / 降级」四个开关（个人偏好，复原不该改）；
 *  - 用户自己上传到浏览器的图片文件（IndexedDB 里的原件不删，只是不再被引用）。
 *
 * 复原后顺手做一次素材自检：把种子配置和内置素材目录里引用的图片/视频/音频逐个探一遍，
 * 缺文件就列出来——配置能复原，磁盘上被误删的文件只能靠重新解压交付包补回来。
 */
import { computed, onMounted, ref } from 'vue'
import { getDb } from '../engine/platformRepository.js'
import { allAssets } from '../data/assetCatalog.js'
import { publicPath } from '../utils/assetUrl.js'

/** 清掉这些键，页面重载后各 store 会用预置内容重新播种。 */
const STORAGE_KEYS = [
  'xilan_platform_db',
  'xilan_platform_db_tmp',
  'coze_demo_agents',
  'coze_demo_sessions',
  'coze_demo_meta'
]
const FLAG = 'xilan_restored'
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|svg|avif)$/i
const MEDIA_EXT = /\.(mp4|webm|mp3|wav|m4a|ogg)$/i

const stage = ref('ready') // ready | confirm | working | done
const message = ref('')
const check = ref({ state: 'idle', total: 0, missing: [] })

const checkText = computed(() => {
  if (check.value.state === 'running') return '正在检查素材文件…'
  if (check.value.state === 'clean') return `素材自检通过：${check.value.total} 个文件全部在位。`
  if (check.value.state === 'missing') return `有 ${check.value.missing.length} 个素材文件不在了（配置已复原，但这些图会裂）：`
  return ''
})

/** 种子配置 + 内置素材目录里出现的所有本地文件引用，去重后逐个探。 */
function collectRefs() {
  const refs = new Set()
  const walk = (node) => {
    if (typeof node === 'string') {
      if (/^\/?assets\//.test(node) || /^assets\//.test(node)) refs.add(node)
      return
    }
    if (Array.isArray(node)) {
      node.forEach(walk)
      return
    }
    if (node && typeof node === 'object') Object.values(node).forEach(walk)
  }
  try {
    walk(getDb())
  } catch {
    /* 读不到配置就只查素材目录 */
  }
  allAssets().forEach((item) => refs.add(item.path))
  return [...refs]
}

/** 探一个文件在不在：图片用 Image，音视频用带 metadata 预载的媒体元素，超时算通过（避免误报）。 */
function probe(ref) {
  const url = publicPath(ref)
  if (!url || /^(blob:|data:|asset:|https?:)/.test(url)) return Promise.resolve(true)
  return new Promise((resolve) => {
    let done = false
    const finish = (ok) => {
      if (done) return
      done = true
      resolve(ok)
    }
    const timer = window.setTimeout(() => finish(true), 8000)
    if (IMAGE_EXT.test(ref)) {
      const img = new Image()
      img.onload = () => {
        window.clearTimeout(timer)
        finish(true)
      }
      img.onerror = () => {
        window.clearTimeout(timer)
        finish(false)
      }
      img.src = url
      return
    }
    if (MEDIA_EXT.test(ref)) {
      const el = document.createElement(/\.(mp4|webm)$/i.test(ref) ? 'video' : 'audio')
      el.preload = 'metadata'
      el.onloadedmetadata = () => {
        window.clearTimeout(timer)
        finish(true)
      }
      el.onerror = () => {
        window.clearTimeout(timer)
        finish(false)
      }
      el.src = url
      return
    }
    window.clearTimeout(timer)
    finish(true)
  })
}

async function runSelfCheck() {
  const refs = collectRefs()
  check.value = { state: 'running', total: refs.length, missing: [] }
  const results = await Promise.all(refs.map((ref) => probe(ref).then((ok) => ({ ref, ok }))))
  const missing = results.filter((item) => !item.ok).map((item) => decodeURIComponent(item.ref))
  check.value = { state: missing.length ? 'missing' : 'clean', total: refs.length, missing }
}

function startRestore() {
  message.value = ''
  stage.value = 'confirm'
}

function restore() {
  stage.value = 'working'
  try {
    STORAGE_KEYS.forEach((key) => localStorage.removeItem(key))
    sessionStorage.setItem(FLAG, '1')
    window.location.reload()
  } catch (error) {
    message.value = `复原没有成功：${error?.message || error}`
    stage.value = 'confirm'
  }
}

onMounted(() => {
  if (sessionStorage.getItem(FLAG)) {
    sessionStorage.removeItem(FLAG)
    stage.value = 'done'
    runSelfCheck()
  }
})
</script>

<template>
  <!-- data-theme="portal"：暗金博物馆的 --m-* 令牌挂在这个属性下，不带它整页会没有颜色变量 -->
  <main class="restore" data-theme="portal">
    <section class="restore-card">
      <p class="restore-kicker">西兰卡普 · 演示保障</p>
      <h1>一键复原</h1>

      <template v-if="stage === 'done'">
        <p class="restore-lead">已经恢复到交付时的样子：展厅、商品、纹样、互动和 AI 讲解员都是预置内容，图片也全部接回预置。</p>
        <p class="restore-check" :class="{ 'is-bad': check.state === 'missing' }">{{ checkText }}</p>
        <ul v-if="check.state === 'missing'" class="restore-missing">
          <li v-for="item in check.missing.slice(0, 8)" :key="item">{{ item }}</li>
          <li v-if="check.missing.length > 8">…另外 {{ check.missing.length - 8 }} 个</li>
        </ul>
        <p v-if="check.state === 'missing'" class="restore-note">
          这些是磁盘上被误删的文件，浏览器里复原不了。请把交付给你的压缩包重新解压一遍，覆盖这个文件夹，再刷新本页。
        </p>
        <p class="restore-note">已经打开的其他页面请刷新一下（Mac 按 Cmd+R，Windows 按 F5），才会用上复原后的内容。</p>
      </template>

      <template v-else>
        <p class="restore-lead">把展厅、商品、纹样、互动和 AI 讲解员全部恢复到交付时的样子，不用进后台。</p>
        <ul class="restore-list">
          <li><b>会被覆盖：</b>你在后台新增、修改或删掉的所有内容。</li>
          <li><b>不会动：</b>顶栏「音乐 / 音效 / 讲解 / 降级」四个开关；你自己上传的图片原件（保留，只是不再被引用）。</li>
          <li><b>想留底：</b>先到后台右上角「数据备份与迁移」里导出配置，复原后还能导入回来。</li>
        </ul>

        <p v-if="stage === 'confirm'" class="restore-warn">确认后本机保存的当前配置会被清掉，这一步不能撤销。</p>
        <p v-if="message" class="restore-warn">{{ message }}</p>

        <div class="restore-actions">
          <button v-if="stage === 'ready'" class="restore-btn primary" type="button" @click="startRestore">开始复原</button>
          <button v-if="stage === 'confirm'" class="restore-btn danger" type="button" @click="restore">确认复原</button>
          <button v-if="stage === 'confirm'" class="restore-btn" type="button" @click="stage = 'ready'">再想想</button>
          <span v-if="stage === 'working'" class="restore-busy">正在复原…</span>
        </div>
      </template>

      <nav class="restore-links">
        <a class="restore-btn" href="#/portal">去前台展厅</a>
        <a class="restore-btn" href="#/admin">去后台管理</a>
      </nav>
    </section>
  </main>
</template>

<style scoped>
.restore {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 32px 20px;
  background: var(--m-bg);
  color: var(--m-ink-1);
  font-family: var(--m-serif);
  letter-spacing: 0.04em;
}
.restore-card {
  width: min(720px, 100%);
  padding: 34px 36px 30px;
  border-radius: var(--m-radius);
  border: 1px solid var(--m-gold-line);
  background: var(--m-surface);
  box-shadow: 0 40px 90px -50px rgba(0, 0, 0, 0.9);
}
.restore-kicker {
  margin: 0 0 10px;
  font-size: 13px;
  letter-spacing: 0.24em;
  color: var(--m-gold);
}
.restore-card h1 {
  margin: 0 0 14px;
  font-size: 32px;
  font-weight: 500;
  letter-spacing: 0.14em;
  color: var(--m-ink-1);
}
.restore-lead {
  margin: 0 0 16px;
  font-size: 16px;
  line-height: 1.9;
  color: var(--m-ink-1);
}
.restore-list {
  margin: 0 0 18px;
  padding-left: 20px;
  font-size: 14.5px;
  line-height: 2;
  color: var(--m-ink-2);
}
.restore-list b {
  font-weight: 500;
  color: var(--m-gold-light);
}
.restore-warn {
  margin: 0 0 14px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid var(--m-crimson-soft);
  background: var(--m-crimson-soft);
  font-size: 14px;
  line-height: 1.8;
  color: var(--m-ink-1);
}
.restore-check {
  margin: 0 0 12px;
  font-size: 14.5px;
  line-height: 1.9;
  color: var(--m-gold-light);
}
.restore-check.is-bad {
  color: var(--m-crimson-bright);
}
.restore-missing {
  margin: 0 0 12px;
  padding-left: 20px;
  font-size: 13px;
  line-height: 1.9;
  color: var(--m-ink-2);
  word-break: break-all;
}
.restore-note {
  margin: 0 0 12px;
  font-size: 13.5px;
  line-height: 1.9;
  color: var(--m-ink-3);
}
.restore-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 22px;
}
.restore-busy {
  font-size: 14px;
  color: var(--m-ink-2);
}
.restore-links {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding-top: 18px;
  border-top: 1px solid var(--m-gold-line);
}
.restore-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 132px;
  padding: 10px 20px;
  border-radius: 999px;
  border: 1px solid var(--m-gold-line);
  background: transparent;
  color: var(--m-ink-1);
  font-family: var(--m-serif);
  font-size: 15px;
  letter-spacing: 0.12em;
  text-decoration: none;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
}
.restore-btn:hover {
  border-color: var(--m-gold);
  color: var(--m-gold-light);
}
.restore-btn.primary {
  border-color: var(--m-gold);
  background: var(--m-gold-soft);
  color: var(--m-gold-light);
}
.restore-btn.danger {
  border-color: var(--m-crimson);
  background: var(--m-crimson);
  color: var(--m-ink-1);
}
</style>
