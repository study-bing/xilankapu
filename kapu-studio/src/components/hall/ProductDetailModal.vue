<script setup>
/**
 * 珍品详情浮窗：鎏金轮播 + 右侧铭牌 + 销售入口。
 * 所有展示内容由父视图从公开快照算好后传入，这里不读任何业务数据。
 * 入口按配置显隐：diyLabel 为空就不渲染定制入口，buyUrl 为空就不渲染购买入口。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, Hammer, ShoppingBag, X } from 'lucide-vue-next'
import MuseumFrame from './MuseumFrame.vue'
import { sound } from '../../engine/soundEngine.js'
import { toParagraphs } from '../../utils/paragraphs.js'

const props = defineProps({
  kicker: { type: String, default: '' },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  images: { type: Array, default: () => [] },
  price: { type: String, default: '' },
  priceHint: { type: String, default: '' },
  sales: { type: String, default: '' },
  grades: { type: Array, default: () => [] },
  diyLabel: { type: String, default: '' },
  buyUrl: { type: String, default: '' }
})
const emit = defineEmits(['close', 'diy', 'buy'])

const target = typeof document !== 'undefined' ? document.querySelector('.portal-root') : null
const index = ref(0)
const current = computed(() => props.images[index.value] || null)
const descriptionParagraphs = computed(() => toParagraphs(props.description))
watch(
  () => props.images,
  () => {
    index.value = 0
  }
)

function step(delta) {
  const total = props.images.length
  if (total < 2) return
  index.value = (index.value + delta + total) % total
  sound.playHover()
}
function close() {
  sound.playClose()
  emit('close')
}
function onKey(event) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    close()
    return
  }
  if (event.key === 'ArrowLeft') step(-1)
  if (event.key === 'ArrowRight') step(1)
}

onMounted(() => {
  window.addEventListener('keydown', onKey, true)
  sound.playOpen()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Teleport to=".portal-root" :disabled="!target">
    <div class="ex-mask" data-museum="1" @click.self="close">
      <MuseumFrame as="section" class="ex-panel ex-detail" :inner="false">
        <button class="ex-icon-btn ex-close" type="button" aria-label="关闭" @click="close">
          <X :size="18" />
        </button>
        <div class="ex-carousel">
          <div class="ex-carousel-view">
            <img v-if="current" :src="current.url" :alt="current.alt || title" draggable="false" />
            <template v-if="images.length > 1">
              <button class="ex-icon-btn ex-carousel-arrow is-prev" type="button" aria-label="上一张" @click="step(-1)">
                <ChevronLeft :size="18" />
              </button>
              <button class="ex-icon-btn ex-carousel-arrow is-next" type="button" aria-label="下一张" @click="step(1)">
                <ChevronRight :size="18" />
              </button>
            </template>
          </div>
          <div v-if="images.length > 1" class="ex-carousel-thumbs">
            <button
              v-for="(image, i) in images"
              :key="`${image.url}-${i}`"
              type="button"
              :class="{ 'is-on': i === index }"
              :aria-label="`第 ${i + 1} 张`"
              @click="index = i"
            >
              <img :src="image.url" :alt="image.alt || title" draggable="false" />
            </button>
          </div>
        </div>
        <aside class="ex-side">
          <p v-if="kicker" class="ex-kicker">{{ kicker }}</p>
          <h2>{{ title }}</h2>
          <span v-if="sales" class="ex-sales">{{ sales }}</span>
          <dl class="ex-plaque">
            <div v-if="description">
              <dt>说明</dt>
              <dd class="is-lead">
                <p v-for="(line, index) in descriptionParagraphs" :key="index">{{ line }}</p>
              </dd>
            </div>
            <div v-if="grades.length">
              <dt>可选等级</dt>
              <dd>
                <span class="ex-card-grades">
                  <i v-for="grade in grades" :key="grade" class="ex-grade">{{ grade }}</i>
                </span>
              </dd>
            </div>
            <div>
              <dt>价格</dt>
              <dd class="ex-detail-price">
                {{ price || '询价' }}<small v-if="price && priceHint">{{ priceHint }}</small>
              </dd>
            </div>
          </dl>
          <div class="ex-side-foot">
            <button v-if="diyLabel" class="m-btn m-btn-gold gold-sheen" type="button" @click="emit('diy')">
              <Hammer :size="15" />
              {{ diyLabel }}
            </button>
            <button v-if="buyUrl" class="m-btn m-btn-ghost" type="button" @click="emit('buy')">
              <ShoppingBag :size="15" />
              前往购买
            </button>
          </div>
        </aside>
      </MuseumFrame>
    </div>
  </Teleport>
</template>
