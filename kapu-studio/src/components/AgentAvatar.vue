<script setup>
import { computed } from 'vue'

const props = defineProps({
  avatar: { type: Object, default: () => ({ type: 'emoji', value: '🤖', bgColor: '#4E46E5' }) },
  size: { type: Number, default: 40 },
  radius: { type: Number, default: 0 }
})

const bg = computed(() => props.avatar?.bgColor || '#4E46E5')
const radiusValue = computed(() => (props.radius ? `${props.radius}px` : `${Math.round(props.size * 0.3)}px`))

const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  borderRadius: radiusValue.value,
  background: `linear-gradient(145deg, ${bg.value} 0%, ${bg.value}d9 100%)`,
  fontSize: `${Math.round(props.size * (props.avatar?.type === 'image' ? 1 : 0.48))}px`
}))

const isImage = computed(() => props.avatar?.type === 'image' && props.avatar?.value)
const glyph = computed(() => {
  const v = props.avatar?.value || '🤖'
  if (props.avatar?.type === 'icon') return v.slice(0, 2)
  return v
})
</script>

<template>
  <div class="agent-avatar" :style="style">
    <img v-if="isImage" :src="avatar.value" alt="" />
    <span v-else>{{ glyph }}</span>
  </div>
</template>

<style scoped>
.agent-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  overflow: hidden;
  color: #fff; /* style-ok 背景色来自 avatar 数据，无法用主题令牌 */
  line-height: 1;
  font-weight: 500;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 1px 2px rgba(16, 24, 40, 0.08);
  user-select: none;
}
.agent-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
