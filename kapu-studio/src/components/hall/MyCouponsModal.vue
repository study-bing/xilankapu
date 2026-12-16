<script setup>
/**
 * 暗金礼遇券匣：已领取的券做成烫金黑卡票面（半圆撕口、演示标识、门槛与有效期），
 * 未领取时用朱砂锦笺引导去互动区。券数据仍读后台配置，不在这里伪造。
 */
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { X } from 'lucide-vue-next'
import MuseumFrame from './MuseumFrame.vue'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { yuan } from '../../utils/format.js'
import { sound } from '../../engine/soundEngine.js'

const emit = defineEmits(['close', 'open-interactive'])
const exhibition = useExhibitionStore()
const session = useWorkSessionStore()

const coupon = computed(() => exhibition.publicExhibition.coupon || {})
const owned = computed(() => session.session.claimed.includes(coupon.value.id))

function close() {
  sound.playClose()
  emit('close')
}

function onKey(event) {
  if (event.key === 'Escape') close()
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  sound.playOpen()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="hall-modal-mask" data-museum="1" @click.self="close">
    <MuseumFrame as="section" class="hall-coupons" role="dialog" aria-label="我的礼遇券">
      <header>
        <p>礼遇券匣</p>
        <button class="hall-modal-close" type="button" aria-label="关闭" @click="close"><X :size="16" /></button>
      </header>
      <h2>我的礼遇券</h2>
      <div class="hall-coupons-body">
        <article v-if="owned" class="coupon-ticket">
          <div class="coupon-main">
            <span class="coupon-chip">演示礼遇券</span>
            <strong>{{ coupon.name }}</strong>
            <p class="coupon-rule">满 {{ coupon.threshold }} 减 {{ yuan(coupon.amount) }}</p>
            <p class="coupon-note">{{ coupon.notice }}</p>
          </div>
          <div class="coupon-stub">
            <b>{{ yuan(coupon.amount) }}</b>
            <span>到店抵扣</span>
          </div>
          <footer class="coupon-foot">有效期 {{ coupon.validFrom }} 至 {{ coupon.validTo }}</footer>
        </article>

        <div v-else class="coupon-slip">
          <span class="coupon-chip is-crimson">尚未领取</span>
          <p>{{ coupon.claimCondition || '完成伍厅的纹样拼图，或答过织造问答，礼遇券会留在这里。' }}</p>
          <button class="m-btn m-btn-primary gold-sheen" type="button" @click="emit('open-interactive')">去伍厅领取</button>
        </div>
      </div>
    </MuseumFrame>
  </div>
</template>
