<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import WeaveBurst from '../../components/hall/WeaveBurst.vue'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useProductStore } from '../../stores/productStore.js'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { yuan } from '../../utils/format.js'

const router = useRouter()
const exhibition = useExhibitionStore()
const products = useProductStore()
const session = useWorkSessionStore()
const games = computed(() => exhibition.publicExhibition.games || {})
const coupon = computed(() => exhibition.publicExhibition.coupon || {})
const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'interactive'))
const pattern = computed(() =>
  (products.publicProduct.patterns || []).find((item) => item.id === games.value.puzzle?.patternId)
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
const shifts = ref({})
const burst = ref(0)
const stamping = ref(false)
let shiftTimer = 0

const grid = computed(() => (Number(games.value.puzzle?.grid) === 4 ? 4 : 3))
const solved = computed(() => tiles.value.length > 0 && tiles.value.every((value, index) => value === index))
const question = computed(() => games.value.quiz?.questions?.[quizStep.value])
const quizDone = computed(() => quizStep.value >= (games.value.quiz?.questions?.length || 0))
const passed = computed(
  () => solved.value || (quizDone.value && correct.value >= Number(games.value.quiz?.passCount || 1))
)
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
})

async function swap(from, to) {
  if (from < 0 || from === to || !puzzleEl.value) return
  const buttons = [...puzzleEl.value.querySelectorAll('.tile')]
  const first = new Map(buttons.map((el) => [Number(el.dataset.tile), el.getBoundingClientRect()]))
  const next = tiles.value.slice()
  const hold = next[from]
  next[from] = next[to]
  next[to] = hold
  tiles.value = next
  await nextTick()
  const moved = {}
  puzzleEl.value.querySelectorAll('.tile').forEach((el) => {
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
  puzzleEl.value?.querySelector('.tile')?.getBoundingClientRect()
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
}

function nextQuestion() {
  quizStep.value += 1
  picked.value = -1
  revealed.value = false
  if (quizDone.value) {
    session.markQuiz(correct.value, true)
    if (correct.value >= Number(games.value.quiz?.passCount || 1)) burst.value += 1
  }
}

function claim() {
  if (!passed.value || !coupon.value.id || claimed.value) return
  session.claimCoupon(coupon.value.id)
  stamping.value = true
  burst.value += 1
}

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
  <article class="exhibit burst-host">
    <WeaveBurst v-if="burst" :key="burst" />
    <h1 class="exhibit-title">{{ section?.title || '互动礼遇' }}</h1>
    <p class="lead">{{ section?.intro }}</p>
    <div class="weave-rule" />
    <h2 class="panel-title">{{ games.puzzle?.title || '纹样拼图' }}</h2>
    <p>{{ pattern?.name }} · {{ grid }} × {{ grid }}</p>
    <div ref="puzzleEl" class="puzzle" :style="{ gridTemplateColumns: `repeat(${grid}, 1fr)` }">
      <button
        v-for="(tile, index) in tiles"
        :key="tile"
        class="tile"
        :class="{ drag: dragFrom === index || armed === index }"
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
    <p v-if="solved" style="margin-top: 12px">{{ games.puzzle?.rewardCopy }}</p>
    <button class="p-btn p-btn-ghost" type="button" style="margin-top: 12px" @click="shuffle">重新打乱</button>

    <h2 class="panel-title" style="margin-top: 36px">{{ games.quiz?.title || '织造问答' }}</h2>
    <div v-if="question" class="soft-card" style="padding: 16px">
      <p>{{ question.question }}</p>
      <button
        v-for="(option, index) in question.options"
        :key="option"
        class="quiz-opt"
        :class="{ on: revealed && index === question.answer, bad: revealed && picked === index && index !== question.answer }"
        type="button"
        @click="answer(index)"
      >
        {{ option }}
      </button>
      <p v-if="revealed">{{ question.explanation }}</p>
      <button v-if="revealed" class="p-btn p-btn-primary" type="button" @click="nextQuestion">下一题</button>
    </div>
    <p v-else-if="quizDone">答对 {{ correct }} 题。</p>

    <div class="coupon" :class="{ 'is-sealed': claimed }" style="margin-top: 28px">
      <i v-if="claimed" class="cinnabar-seal" :class="{ stamping }">已领</i>
      <strong>{{ coupon.name }}</strong>
      <p>满 {{ coupon.threshold }} 减 {{ yuan(coupon.amount) }}</p>
      <p>{{ coupon.notice }}</p>
      <p>{{ coupon.validFrom }} 至 {{ coupon.validTo }}</p>
      <button class="p-btn p-btn-accent" type="button" :disabled="!passed || claimed" @click="claim">
        {{ claimed ? '这场已经领取' : '领取礼遇券' }}
      </button>
    </div>
    <button class="p-btn p-btn-ghost" type="button" style="margin-top: 18px" @click="router.push('/portal/rebirth')">进入重生挑战</button>
  </article>
</template>
