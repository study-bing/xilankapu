<script setup>
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  width: { type: [Number, String], default: 520 },
  closeOnMask: { type: Boolean, default: true },
  showHead: { type: Boolean, default: true }
})
const emit = defineEmits(['update:modelValue', 'close'])

function close() {
  emit('update:modelValue', false)
  emit('close')
}

function onKeydown(e) {
  if (e.key === 'Escape' && props.modelValue) close()
}

function onMask(e) {
  if (e.target === e.currentTarget && props.closeOnMask) close()
}

watch(
  () => props.modelValue,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
  }
)

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <div v-if="modelValue" class="mask" @click="onMask">
      <div
        class="modal-card"
        :style="{ maxWidth: typeof width === 'number' ? width + 'px' : width }"
        role="dialog"
        aria-modal="true"
      >
        <div v-if="showHead" class="modal-head">
          <div class="min-w-0">
            <div class="modal-title">{{ title }}</div>
            <div v-if="subtitle" class="modal-sub">{{ subtitle }}</div>
          </div>
          <button class="icon-btn -mr-1 -mt-1" aria-label="关闭" @click="close">
            <X :size="17" />
          </button>
        </div>
        <div class="modal-body scroll-thin">
          <slot />
        </div>
        <div v-if="$slots.footer" class="modal-foot">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
