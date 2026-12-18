<script setup>
import { computed } from 'vue'

const props = defineProps({
  avatar: { type: Object, default: () => ({ type: 'emoji', value: '🤖', bgColor: '#8F3049' }) },
  size: { type: Number, default: 40 },
  radius: { type: Number, default: 0 }
})

// 旧默认配色（靛蓝 / 冷紫 / 冷蓝）在展示层统一收拢到胭脂与鎏金体系；
// 用户自定义的其它头像颜色保持不变。
const LEGACY_COLOR_MAP = {
  '#4E46E5': '#8F3049',
  '#7C5CF5': '#9A7638',
  '#2F80ED': '#285A58'
}
const bg = computed(() => {
  const raw = String(props.avatar?.bgColor || '#8F3049')
  return LEGACY_COLOR_MAP[raw.toUpperCase()] || raw
})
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
  color: #f7ecd8; /* style-ok 背景色来自 avatar 数据，无法用主题令牌 */
  line-height: 1;
  font-weight: 500;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 1px 2px rgba(20, 17, 14, 0.1);
  user-select: none;
}
.agent-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
