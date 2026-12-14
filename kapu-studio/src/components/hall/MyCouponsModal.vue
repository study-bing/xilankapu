<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { yuan } from '../../utils/format.js'

const emit = defineEmits(['close', 'open-interactive'])
const exhibition = useExhibitionStore()
const session = useWorkSessionStore()

const coupon = computed(() => exhibition.publicExhibition.coupon || {})
const owned = computed(() => session.session.claimed.includes(coupon.value.id))

function onKey(event) {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="hall-modal-mask" @click.self="emit('close')">
    <section class="hall-coupons" role="dialog" aria-label="我的礼遇券">
      <header>
        <h2>我的礼遇券</h2>
        <button type="button" @click="emit('close')">关闭</button>
      </header>
      <article v-if="owned" class="coupon">
        <strong>{{ coupon.name }}</strong>
        <p>满 {{ coupon.threshold }} 减 {{ yuan(coupon.amount) }}</p>
        <p>{{ coupon.notice }}</p>
        <p>{{ coupon.validFrom }} 至 {{ coupon.validTo }}</p>
      </article>
      <p v-else class="lead">完成伍厅的纹样拼图，或答过织造问答，礼遇券会留在这里。</p>
      <button class="p-btn p-btn-primary" type="button" @click="emit('open-interactive')">去伍厅领取</button>
    </section>
  </div>
</template>
