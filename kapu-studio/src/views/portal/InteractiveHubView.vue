<script setup>
/**
 * 伍厅 · 互动礼遇：三联海报门（重生挑战 / 纹样拼图 / 织造问答）+ 浮雕拼图板 + 大字幕问答 + 礼遇券。
 * 玩法逻辑沿用原有实现（拼图交换带位移动画、答题计分、领券防重复），这里只换暗金展陈。
 * 数据只读 exhibitionStore.publicExhibition.games / coupon / rebirth 与 productStore.publicProduct.patterns，
 * puzzle、quiz 关闭（enabled === false）时整块不出现。
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import WeaveBurst from '../../components/hall/WeaveBurst.vue'
import { sound } from '../../engine/soundEngine.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useProductStore } from '../../stores/productStore.js'
import { toParagraphs } from '../../utils/paragraphs.js'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { yuan } from '../../utils/format.js'

const router = useRouter()
const exhibition = useExhibitionStore()
const products = useProductStore()
const session = useWorkSessionStore()

/** 展厅热区点进来时带上的热区 id：HZ-I1 纹样拼图、HZ-I2 礼遇兑换，用来一进来就滚到对应位置 */
const props = defineProps({ focusSpot: { type: String, default: '' } })

const games = computed(() => exhibition.publicExhibition.games || {})
const coupon = computed(() => exhibition.publicExhibition.coupon || {})
const opening = computed(() => exhibition.publicExhibition.rebirth?.opening || {})
const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'interactive'))
const introParagraphs = computed(() => toParagraphs(section.value?.intro))
const puzzle = computed(() => (games.value.puzzle?.enabled !== false ? games.value.puzzle : null))
const quiz = computed(() =>
  games.value.quiz?.enabled !== false && (games.value.quiz?.questions || []).length ? games.value.quiz : null
)
const pattern = computed(() =>
  (products.publicProduct.patterns || []).find((item) => item.id === puzzle.value?.patternId)
)

const imageUrl = ref('')
const tiles = ref([])
const dragFrom = ref(-1)
const armed = ref(-1)
const quizStep = ref(0)
const picked = ref(-1)
const revealed = ref(false)
const correct = ref(0)
const puzzleEl = ref(null)
const puzzleSection = ref(null)
const quizSection = ref(null)
const ticketSection = ref(null)
const shifts = ref({})
const burst = ref(0)
const stamping = ref(false)
let shiftTimer = 0

const grid = computed(() => (Number(puzzle.value?.grid) === 4 ? 4 : 3))
const solved = computed(() => tiles.value.length > 0 && tiles.value.every((value, index) => value === index))
const question = computed(() => quiz.value?.questions?.[quizStep.value])
const quizDone = computed(() => quizStep.value >= (quiz.value?.questions?.length || 0))
const passCount = computed(() => Number(quiz.value?.passCount || 1))
const passed = computed(() => solved.value || (quizDone.value && correct.value >= passCount.value))
const claimed = computed(() => session.session.claimed.includes(coupon.value.id))

watch(
  () => pattern.value?.image,
  async (src) => {
    imageUrl.value = src ? await resolveAssetUrl(src) : ''
  },
  { immediate: true }
)

function shuffle() {
  const size = grid.value * grid.value
  let next = [...Array(size).keys()]
  do {
    next = next
      .map((value) => ({ value, sort: Math.random() }))
      .sort((a, b) => a.sort - b.sort)
      .map((item) => item.value)
  } while (next.every((value, index) => value === index))
  tiles.value = next
}
watch(grid, shuffle, { immediate: true })
watch(solved, (value) => {
  if (!value) return
  session.markPuzzleWon()
  burst.value += 1
  sound.playSuccess()
})

async function swap(from, to) {
  if (from < 0 || from === to || !puzzleEl.value) return
  sound.playStitch()
  const buttons = [...puzzleEl.value.querySelectorAll('.ex-tile')]
  const first = new Map(buttons.map((el) => [Number(el.dataset.tile), el.getBoundingClientRect()]))
  const next = tiles.value.slice()
  const hold = next[from]
  next[from] = next[to]
  next[to] = hold
  tiles.value = next
  await nextTick()
  const moved = {}
  puzzleEl.value.querySelectorAll('.ex-tile').forEach((el) => {
    const id = Number(el.dataset.tile)
    const prev = first.get(id)
    if (!prev) return
    const now = el.getBoundingClientRect()
    const dx = prev.left - now.left
    const dy = prev.top - now.top
    if (dx || dy) moved[id] = { dx, dy, on: false }
  })
  shifts.value = moved
  await nextTick()
  puzzleEl.value?.querySelector('.ex-tile')?.getBoundingClientRect()
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      const live = {}
      for (const [id, item] of Object.entries(moved)) live[id] = { ...item, on: true }
      shifts.value = live
    })
  })
  window.clearTimeout(shiftTimer)
  shiftTimer = window.setTimeout(() => {
    shifts.value = {}
  }, 420)
}

function tileMotion(tile) {
  const item = shifts.value[tile]
  if (!item) return {}
  if (!item.on) return { transform: `translate(${item.dx}px, ${item.dy}px)` }
  return { transform: 'translate(0, 0)', transition: 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)' }
}

function onDrop(index) {
  swap(dragFrom.value, index)
  dragFrom.value = -1
  armed.value = -1
}

function tapTile(index) {
  if (armed.value < 0) {
    armed.value = index
    return
  }
  swap(armed.value, index)
  armed.value = -1
}

function answer(index) {
  if (revealed.value || !question.value) return
  picked.value = index
  revealed.value = true
  if (index === question.value.answer) correct.value += 1
  sound.playHover()
}

function nextQuestion() {
  quizStep.value += 1
  picked.value = -1
  revealed.value = false
  if (quizDone.value) {
    session.markQuiz(correct.value, true)
    if (correct.value >= passCount.value) {
      burst.value += 1
      sound.playSuccess()
    }
  }
}

function restartQuiz() {
  quizStep.value = 0
  picked.value = -1
  revealed.value = false
  correct.value = 0
}

function claim() {
  if (!passed.value || !coupon.value.id || claimed.value) return
  session.claimCoupon(coupon.value.id)
  stamping.value = true
  burst.value += 1
  sound.playSuccess()
}

function scrollToSection(el) {
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/** 从热区进入：点「纹样拼图」直接停在拼图棋盘，点「礼遇兑换」直接停在礼券区 */
async function applyFocus() {
  if (!props.focusSpot) return
  await nextTick()
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      const target = props.focusSpot === 'HZ-I2' ? ticketSection.value : puzzleSection.value
      target?.scrollIntoView({ block: 'start' })
    })
  })
}
onMounted(applyFocus)
watch(() => props.focusSpot, applyFocus)

function tileStyle(tile) {
  const n = grid.value
  const col = tile % n
  const row = Math.floor(tile / n)
  return {
    backgroundImage: `url("${imageUrl.value}")`,
    backgroundSize: `${n * 100}% ${n * 100}%`,
    backgroundPosition: `${(col / (n - 1)) * 100}% ${(row / (n - 1)) * 100}%`
  }
}
</script>

<template>
  <article class="ex burst-host">
    <WeaveBurst v-if="burst" :key="burst" />
    <header class="ex-head">
      <p class="ex-kicker">{{ section?.plaque || '互动' }}</p>
      <h1 class="ex-title">{{ section?.title || '互动礼遇' }}</h1>
      <p v-for="(line, index) in introParagraphs" :key="index" class="ex-intro">{{ line }}</p>
    </header>
    <div class="ex-rule" />

    <section class="ex-gates">
      <button type="button" class="ex-gate is-main" @click="router.push('/portal/rebirth')">
        <span class="ex-gate-title">{{ opening.title || '重生挑战' }}</span>
        <span v-if="opening.body" class="ex-gate-body">{{ opening.body }}</span>
        <span class="ex-gate-go">进入重生挑战 →</span>
      </button>
      <button v-if="puzzle && pattern" type="button" class="ex-gate" @click="scrollToSection(puzzleSection)">
        <span class="ex-gate-title">{{ puzzle.title || '纹样拼图' }}</span>
        <span class="ex-gate-body">{{ pattern.name }} · {{ grid }} × {{ grid }}</span>
        <span class="ex-gate-go">开始拼图 →</span>
      </button>
      <button v-if="quiz" type="button" class="ex-gate" @click="scrollToSection(quizSection)">
        <span class="ex-gate-title">{{ quiz.title || '织造问答' }}</span>
        <span class="ex-gate-body">答对 {{ passCount }} 题通关</span>
        <span class="ex-gate-go">开始答题 →</span>
      </button>
    </section>

    <!-- 拼图与问答并排：宽屏一屏能同时看到两个玩法，窄屏自动回落成上下排列 -->
    <div class="ex-duo">
    <section v-if="puzzle && pattern" ref="puzzleSection" class="ex-play">
      <div
        ref="puzzleEl"
        class="ex-puzzle"
        :class="{ 'is-solved': solved }"
        :style="{ gridTemplateColumns: `repeat(${grid}, 1fr)` }"
      >
        <button
          v-for="(tile, index) in tiles"
          :key="tile"
          class="ex-tile"
          :class="{ 'is-armed': armed === index, 'is-lift': dragFrom === index }"
          :data-tile="tile"
          :style="{ ...tileStyle(tile), ...tileMotion(tile) }"
          type="button"
          draggable="true"
          @dragstart="dragFrom = index"
          @dragover.prevent
          @drop="onDrop(index)"
          @click="tapTile(index)"
        />
      </div>
      <div class="ex-thread">
        <h2 class="ex-h">{{ puzzle.title || '纹样拼图' }}<small>{{ pattern.name }} · {{ grid }} × {{ grid }}</small></h2>
        <p class="ex-intro">拖动，或依次点两块交换位置，把纹样拼回原样。</p>
        <p v-if="solved" class="ex-note">{{ puzzle.rewardCopy }}</p>
        <div>
          <button class="m-btn m-btn-ghost" type="button" @click="shuffle">重新打乱</button>
        </div>
      </div>
    </section>

    <section v-if="quiz" ref="quizSection" class="ex-thread">
      <h2 class="ex-h">{{ quiz.title || '织造问答' }}<small>答对 {{ passCount }} 题通关</small></h2>
      <div v-if="question" :key="question.id" class="ex-quiz">
        <p class="ex-q-meta">第 {{ quizStep + 1 }} / {{ quiz.questions.length }} 题 · 已答对 {{ correct }}</p>
        <p class="ex-q">{{ question.question }}</p>
        <div class="ex-opts">
          <button
            v-for="(option, index) in question.options"
            :key="option"
            class="ex-opt"
            :class="{
              'is-right': revealed && index === question.answer,
              'is-wrong': revealed && picked === index && index !== question.answer
            }"
            :style="{ '--i': index }"
            type="button"
            :disabled="revealed"
            @click="answer(index)"
          >
            {{ option }}
          </button>
        </div>
        <p v-if="revealed" class="ex-explain">{{ question.explanation }}</p>
        <div v-if="revealed">
          <button class="m-btn m-btn-gold gold-sheen" type="button" @click="nextQuestion">
            {{ quizStep + 1 >= quiz.questions.length ? '看结果' : '下一题' }}
          </button>
        </div>
      </div>
      <div v-else-if="quizDone" class="ex-quiz">
        <p class="ex-q">答对 {{ correct }} 题</p>
        <p class="ex-q-meta">{{ passed ? '已达通关题数' : `还差 ${passCount - correct} 题通关` }}</p>
        <div>
          <button class="m-btn m-btn-ghost" type="button" @click="restartQuiz">再来一轮</button>
        </div>
      </div>
    </section>
    </div>

    <section ref="ticketSection" class="ex-ticket" :class="{ 'is-sealed': claimed }">
      <i v-if="claimed" class="ex-seal" :class="{ 'is-stamping': stamping }">已领</i>
      <h3>{{ coupon.name }}</h3>
      <p class="ex-ticket-amount">满 {{ coupon.threshold }} 减 {{ yuan(coupon.amount) }}</p>
      <p v-if="coupon.claimCondition">领取条件：{{ coupon.claimCondition }}</p>
      <p v-if="coupon.notice">{{ coupon.notice }}</p>
      <p>{{ coupon.validFrom }} 至 {{ coupon.validTo }}</p>
      <div>
        <button class="m-btn m-btn-gold gold-sheen" type="button" :disabled="!passed || claimed" @click="claim">
          {{ claimed ? '这场已经领取' : passed ? '领取礼遇券' : '完成拼图或问答达标后可领' }}
        </button>
      </div>
    </section>
  </article>
</template>
