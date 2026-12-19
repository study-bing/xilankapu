<script setup>
/**
 * 贰厅 · 织造技艺：三张展台。
 *  1. 斜织机互动解构：织机图 + 后台热点坐标，点编号聚光看部位；
 *  2. 通经断纬 · 反面挑织：后台配置的图文步骤轴 + 可播放/暂停/静音的视频（默认静音、不自动播放）
 *     + 一张按步骤切换的经纬穿线示意（纯图解，不含业务文案）；
 *  3. 手工织造 vs 现代机织对比镜：可拖拽的鎏金竖轴卷帘 + 两侧说明。
 * 文案全部来自 exhibitionStore.publicExhibition.craft，这里不补内容。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { MoveHorizontal, Pause, Play, Volume2, VolumeX } from 'lucide-vue-next'
import AssetImage from '../../components/AssetImage.vue'
import { sound } from '../../engine/soundEngine.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { toParagraphs } from '../../utils/paragraphs.js'

/** 展厅热区点进来时带上的热区 id：斜织机→织机解构、彩丝经纬→通经断纬/反面挑织、技法灯箱→手工 vs 机织 */
const props = defineProps({ focusSpot: { type: String, default: '' } })
const FOCUS_TAB = { 'HZ-C1': 'loom', 'HZ-C2': 'thread', 'HZ-C3': 'compare' }

const exhibition = useExhibitionStore()
const craft = computed(() => exhibition.publicExhibition.craft || {})
const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'craft'))

const tab = ref(FOCUS_TAB[props.focusSpot] || 'loom')
const spotIndex = ref(0)
const topicIndex = ref(0)
const stepIndex = ref(0)
const split = ref(50)
const videoUrl = ref('')
const posterUrl = ref('')
const videoEl = ref(null)
const playing = ref(false)
const muted = ref(true)

const topics = computed(() => craft.value.topics || [])
const topic = computed(() => topics.value[topicIndex.value] || null)
const steps = computed(() => topic.value?.steps || [])
const hotspots = computed(() => craft.value.loom?.hotspots || [])
const spot = computed(() => hotspots.value[spotIndex.value] || null)
const compare = computed(() => craft.value.compare || null)
// 正文按段拆开渲染：后台文案框里的换行就是段落分隔
const spotParagraphs = computed(() => toParagraphs(spot.value?.body))
const spotPoints = computed(() => (Array.isArray(spot.value?.points) ? spot.value.points.filter(Boolean) : []))
const topicParagraphs = computed(() => toParagraphs(topic.value?.intro))
const handParagraphs = computed(() => toParagraphs(compare.value?.handBody))
const machineParagraphs = computed(() => toParagraphs(compare.value?.machineBody))
const introParagraphs = computed(() => toParagraphs(craft.value.intro))
const hasVideo = computed(() => Boolean(craft.value.video?.enabled && videoUrl.value))
const threadLabel = computed(() => topics.value.map((item) => item.title).join(' · ') || '通经断纬')
const stepVisual = computed(() => Math.min(3, stepIndex.value))

// 经纬示意：21 根经线、花部范围内 8 段往返色纬
const WARP = Array.from({ length: 21 }, (_, index) => 20 + index * 18)
const COUNT = WARP.filter((x) => x >= 110 && x <= 290)
const ROWS = Array.from({ length: 8 }, (_, index) => 44 + index * 22)

watch(
  () => [craft.value.video?.src, craft.value.video?.poster],
  async ([src, poster]) => {
    videoUrl.value = src ? await resolveAssetUrl(src) : ''
    posterUrl.value = poster ? await resolveAssetUrl(poster) : ''
  },
  { immediate: true }
)

watch(tab, (next) => {
  if (next !== 'thread') videoEl.value?.pause()
  sound.playShuttle()
})
watch(
  () => props.focusSpot,
  (spot) => {
    if (FOCUS_TAB[spot]) tab.value = FOCUS_TAB[spot]
  }
)
watch(topicIndex, () => {
  stepIndex.value = 0
})

function pickTab(next) {
  if (tab.value === next) return
  tab.value = next
}
function pickSpot(index) {
  spotIndex.value = index
  sound.playHover()
}
function pickTopic(index) {
  if (topicIndex.value === index) return
  topicIndex.value = index
  sound.playShuttle()
}
function pickStep(index) {
  stepIndex.value = index
  sound.playStitch()
}
function togglePlay() {
  const el = videoEl.value
  if (!el) return
  if (el.paused) el.play()
  else el.pause()
}
function toggleMute() {
  muted.value = !muted.value
  if (videoEl.value) videoEl.value.muted = muted.value
}

onBeforeUnmount(() => videoEl.value?.pause())
</script>

<template>
  <article class="ex">
    <header class="ex-head">
      <p class="ex-kicker">{{ section?.plaque || '技艺' }}</p>
      <h1 class="ex-title">{{ section?.title || '织造技艺' }}</h1>
      <p v-for="(line, index) in introParagraphs" :key="index" class="ex-intro">{{ line }}</p>
    </header>
    <div class="ex-rule" />

    <div class="ex-tabs" role="tablist">
      <button class="ex-tab" :class="{ 'is-on': tab === 'loom' }" type="button" role="tab" :aria-selected="tab === 'loom'" @click="pickTab('loom')">
        斜织机解构
      </button>
      <button class="ex-tab" :class="{ 'is-on': tab === 'thread' }" type="button" role="tab" :aria-selected="tab === 'thread'" @click="pickTab('thread')">
        {{ threadLabel }}
      </button>
      <button class="ex-tab" :class="{ 'is-on': tab === 'compare' }" type="button" role="tab" :aria-selected="tab === 'compare'" @click="pickTab('compare')">
        手工 vs 机织
      </button>
    </div>

    <!-- 一、斜织机互动解构 -->
    <section v-if="tab === 'loom'" class="ex-stage">
      <div
        v-if="craft.loom"
        class="ex-loom"
        :style="spot ? { '--sx': `${spot.x}%`, '--sy': `${spot.y}%` } : {}"
      >
        <AssetImage :src="craft.loom.image" alt="斜织机" />
        <button
          v-for="(item, index) in hotspots"
          :key="item.id"
          type="button"
          class="ex-pin"
          :class="{ 'is-on': index === spotIndex }"
          :style="{ left: `${item.x}%`, top: `${item.y}%` }"
          :aria-label="item.title"
          @click="pickSpot(index)"
        >
          {{ index + 1 }}
        </button>
      </div>
      <div class="ex-blueprint">
        <p class="ex-kicker">点击机上的编号</p>
        <div v-if="hotspots.length" class="ex-chips">
          <button
            v-for="(item, index) in hotspots"
            :key="item.id"
            type="button"
            class="ex-chip"
            :class="{ 'is-on': index === spotIndex }"
            @click="pickSpot(index)"
          >
            {{ index + 1 }} · {{ item.title }}
          </button>
        </div>
        <template v-if="spot">
          <h3>{{ spot.title }}</h3>
          <p v-for="(line, index) in spotParagraphs" :key="index">{{ line }}</p>
          <ul v-if="spotPoints.length" class="ex-points">
            <li v-for="point in spotPoints" :key="point">{{ point }}</li>
          </ul>
        </template>
        <p v-else>这一台织机还没有标注可点部位。</p>
      </div>
    </section>

    <!-- 二、通经断纬 · 反面挑织 -->
    <section v-else-if="tab === 'thread'" class="ex-stage">
      <div class="ex-thread">
        <div v-if="hasVideo" class="ex-video">
          <video
            ref="videoEl"
            :src="videoUrl"
            :poster="posterUrl"
            playsinline
            preload="metadata"
            :muted="muted"
            @play="playing = true"
            @pause="playing = false"
            @ended="playing = false"
          />
          <div class="ex-video-bar">
            <button class="ex-icon-btn" type="button" :aria-label="playing ? '暂停' : '播放'" @click="togglePlay">
              <Pause v-if="playing" :size="16" />
              <Play v-else :size="16" />
            </button>
            <button class="ex-icon-btn" type="button" :aria-label="muted ? '开声' : '静音'" @click="toggleMute">
              <VolumeX v-if="muted" :size="16" />
              <Volume2 v-else :size="16" />
            </button>
            <span>{{ craft.video?.caption || '' }}</span>
          </div>
        </div>
        <div class="ex-thread-foot">
        <svg
          class="ex-weave"
          :data-step="stepVisual"
          viewBox="0 0 400 260"
          role="img"
          :aria-label="`${topic?.title || '挑织'}步骤示意`"
        >
          <line v-for="x in WARP" :key="`warp-${x}`" class="warp" :x1="x" y1="16" :x2="x" y2="244" />
          <line v-for="x in COUNT" :key="`count-${x}`" class="count" :x1="x" y1="20" :x2="x" y2="30" />
          <rect class="frame" x="104" y="36" width="192" height="176" rx="4" />
          <path
            v-for="(y, index) in ROWS"
            :key="`weft-${y}`"
            class="weft"
            :style="{ '--i': index }"
            :d="index % 2 === 0 ? `M110 ${y} H290` : `M290 ${y} H110`"
          />
        </svg>
        <div v-if="topic" class="ex-step-head">
          <h3>{{ topic.title }}</h3>
          <p v-for="(line, index) in topicParagraphs" :key="index">{{ line }}</p>
        </div>
        </div>
        <p v-if="!hasVideo" class="ex-note">视频暂未开放，先顺着右侧步骤看挑织如何完成。</p>
      </div>
      <div class="ex-axis">
        <div v-if="topics.length > 1" class="ex-chips">
          <button
            v-for="(item, index) in topics"
            :key="item.id"
            type="button"
            class="ex-chip"
            :class="{ 'is-on': index === topicIndex }"
            @click="pickTopic(index)"
          >
            {{ item.title }}
          </button>
        </div>
        <button
          v-for="(item, index) in steps"
          :key="item.title"
          type="button"
          class="ex-step"
          :class="{ 'is-on': index === stepIndex }"
          @click="pickStep(index)"
        >
          <b>{{ index + 1 }}</b>
          <span class="ex-step-text">
            <span class="ex-step-title">{{ item.title }}</span>
            <span v-for="(line, lineIndex) in toParagraphs(item.body)" :key="lineIndex" class="ex-step-body">{{ line }}</span>
          </span>
        </button>
      </div>
    </section>

    <!-- 三、手工织造 vs 现代机织对比镜 -->
    <section v-else-if="compare" class="ex-thread">
      <div class="ex-compare" :style="{ '--pos': `${split}%` }">
        <AssetImage :src="compare.handImage" :alt="compare.handTitle" />
        <div class="is-after">
          <AssetImage :src="compare.machineImage" :alt="compare.machineTitle" />
        </div>
        <span class="ex-compare-tag is-left">{{ compare.handTitle }}</span>
        <span class="ex-compare-tag is-right">{{ compare.machineTitle }}</span>
        <span class="ex-compare-axis" aria-hidden="true">
          <span class="ex-compare-knob"><MoveHorizontal :size="18" /></span>
        </span>
        <input
          v-model.number="split"
          class="ex-compare-range"
          type="range"
          min="0"
          max="100"
          step="1"
          aria-label="拖动对比手工与机织"
        />
      </div>
      <div class="ex-versus">
        <article>
          <h4>{{ compare.handTitle }}</h4>
          <p v-for="(line, index) in handParagraphs" :key="index">{{ line }}</p>
        </article>
        <article>
          <h4>{{ compare.machineTitle }}</h4>
          <p v-for="(line, index) in machineParagraphs" :key="index">{{ line }}</p>
        </article>
      </div>
    </section>
    <p v-else class="ex-empty">这一台对比镜还没有内容。</p>
  </article>
</template>
