<script setup>
import { computed, ref, watch } from 'vue'
import { Check, ImagePlus, Sparkles, Upload } from 'lucide-vue-next'
import BaseModal from './BaseModal.vue'
import UiButton from './ui/UiButton.vue'
import AgentAvatar from './AgentAvatar.vue'
import {
  AVATAR_EMOJIS,
  CATEGORIES,
  buildPresetAgents
} from '../data/presets.js'
import { useAgentStore } from '../stores/agentStore.js'
import { useToast } from '../utils/toast.js'

const props = defineProps({ modelValue: { type: Boolean, default: false } })
const emit = defineEmits(['update:modelValue', 'created'])

const store = useAgentStore()
const toast = useToast()

const avatarColors = [
  '#8F3049', '#A62C3B', '#B4462F', '#C99B4F',
  '#9A7638', '#7A5A28', '#285A58', '#3F6B5E',
  '#6B4A3A', '#7D5A50', '#5A5349', '#4B4238'
]
const LEGACY_COLOR_MAP = {
  '#4E46E5': '#8F3049',
  '#7C5CF5': '#9A7638',
  '#2F80ED': '#285A58'
}
function warmColor(color) {
  return LEGACY_COLOR_MAP[String(color || '').toUpperCase()] || color
}

const presets = buildPresetAgents()
const templates = [
  { key: 'blank', name: '空白创建', desc: '从零配置人设与知识库', emoji: '✏️', color: '#5A5349', config: null },
  {
    key: 'service',
    name: '客服助手',
    desc: '预置 15 条售后 QA',
    emoji: presets[0].avatar.value,
    color: warmColor(presets[0].avatar.bgColor),
    config: presets[0].draftConfig,
    category: '客服助手',
    sampleName: '客服助手',
    sampleDesc: '解答商品、订单与售后政策的常见咨询。'
  },
  {
    key: 'culture',
    name: '知识讲解',
    desc: '预置文化科普 QA',
    emoji: presets[1].avatar.value,
    color: warmColor(presets[1].avatar.bgColor),
    config: presets[1].draftConfig,
    category: '知识问答',
    sampleName: '知识讲解员',
    sampleDesc: '把专业知识讲得通俗易懂。'
  },
  {
    key: 'workflow',
    name: '流程问答',
    desc: '预置制度流程 QA',
    emoji: presets[2].avatar.value,
    color: warmColor(presets[2].avatar.bgColor),
    config: presets[2].draftConfig,
    category: '效率工具',
    sampleName: '流程小助手',
    sampleDesc: '报销、请假、会议室等内部流程速查。'
  }
]

const form = ref(initialForm())
const error = ref('')
const fileInput = ref(null)

function initialForm() {
  return {
    name: '',
    description: '',
    emoji: '🤖',
    bgColor: '#8F3049',
    image: '',
    category: '通用助手',
    template: 'blank'
  }
}

const activeTemplate = computed(() => templates.find((t) => t.key === form.value.template) || templates[0])
const avatar = computed(() =>
  form.value.image
    ? { type: 'image', value: form.value.image, bgColor: form.value.bgColor }
    : { type: 'emoji', value: form.value.emoji, bgColor: form.value.bgColor }
)

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      form.value = initialForm()
      error.value = ''
    }
  }
)

function pickTemplate(t) {
  form.value.template = t.key
  if (t.config) {
    if (!form.value.name.trim()) form.value.name = t.sampleName
    if (!form.value.description.trim()) form.value.description = t.sampleDesc
    form.value.emoji = t.emoji
    form.value.bgColor = t.color
    form.value.category = t.category
    form.value.image = ''
  }
}

function pickEmoji(e) {
  form.value.emoji = e
  form.value.image = ''
}

function onUpload(e) {
  const file = e.target.files?.[0]
  if (!file) return
  if (!file.type.startsWith('image/')) {
    toast.error('请选择图片文件')
    return
  }
  if (file.size > 400 * 1024) {
    toast.error('图片请控制在 400KB 以内')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    form.value.image = String(reader.result)
  }
  reader.readAsDataURL(file)
  e.target.value = ''
}

function submit() {
  const name = form.value.name.trim()
  if (!name) {
    error.value = '请填写智能体名称'
    return
  }
  if (name.length > 30) {
    error.value = '名称不超过 30 个字'
    return
  }
  if (form.value.description.length > 120) {
    error.value = '简介不超过 120 个字'
    return
  }
  const agent = store.createAgent({
    name,
    description: form.value.description.trim(),
    avatar: avatar.value,
    category: form.value.category,
    templateConfig: activeTemplate.value.config
  })
  emit('created', agent)
  emit('update:modelValue', false)
  toast.success('智能体已创建，开始配置吧')
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="创建智能体"
    subtitle="填写基本信息，稍后可在编排页配置人设与知识库"
    :width="600"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4">
      <div class="flex items-start gap-4">
        <div class="shrink-0">
          <AgentAvatar :avatar="avatar" :size="58" />
          <button class="upload-btn" @click="fileInput?.click()">
            <ImagePlus :size="12" />
            上传
          </button>
          <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="onUpload" />
        </div>
        <div class="flex-1 space-y-3 min-w-0">
          <div>
            <label class="field-label">智能体名称 <span class="req">*</span></label>
            <input
              v-model="form.name"
              class="input"
              maxlength="30"
              placeholder="例如：西兰卡普客服助手"
              @keydown.enter="submit"
            />
          </div>
          <div>
            <label class="field-label">
              简介
              <span class="counter">{{ form.description.length }}/120</span>
            </label>
            <textarea
              v-model="form.description"
              class="textarea"
              rows="2"
              maxlength="120"
              placeholder="一句话说明它能帮用户做什么"
              style="min-height: 58px"
            />
          </div>
        </div>
      </div>

      <div>
        <label class="field-label">图标与配色</label>
        <div class="picker-box">
          <div class="emoji-grid">
            <button
              v-for="e in AVATAR_EMOJIS"
              :key="e"
              class="emoji-cell"
              :class="{ active: !form.image && form.emoji === e }"
              @click="pickEmoji(e)"
            >
              {{ e }}
            </button>
          </div>
          <div class="color-row">
            <button
              v-for="c in avatarColors"
              :key="c"
              class="color-dot"
              :class="{ active: form.bgColor === c }"
              :style="{ background: c }"
              @click="form.bgColor = c"
            >
              <Check v-if="form.bgColor === c" :size="11" />
            </button>
            <span v-if="form.image" class="badge badge-soft ml-1">
              <Upload :size="10" /> 已使用上传图片
            </span>
          </div>
        </div>
      </div>

      <div>
        <label class="field-label">分类标签</label>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="c in CATEGORIES"
            :key="c"
            class="chip"
            :class="{ 'chip-active': form.category === c }"
            @click="form.category = c"
          >
            {{ c }}
          </button>
        </div>
      </div>

      <div>
        <label class="field-label">
          快捷模板
          <span class="field-hint ml-1">选择模板会自动带入人设与预置问答</span>
        </label>
        <div class="template-grid">
          <button
            v-for="t in templates"
            :key="t.key"
            class="template-card"
            :class="{ active: form.template === t.key }"
            @click="pickTemplate(t)"
          >
            <span class="template-emoji" :style="{ background: t.color + '14', color: t.color }">
              {{ t.emoji }}
            </span>
            <span class="min-w-0">
              <span class="template-name">{{ t.name }}</span>
              <span class="template-desc">{{ t.desc }}</span>
            </span>
            <span v-if="form.template === t.key" class="template-check"><Check :size="11" /></span>
          </button>
        </div>
      </div>

      <p v-if="error" class="error-text">{{ error }}</p>
      <p v-else class="flex items-center gap-1.5 text-[11.5px] text-[var(--text-3)]">
        <Sparkles :size="12" />
        创建后为草稿状态，发布后才会出现在前台站点
      </p>
    </div>

    <template #footer>
      <UiButton variant="ghost" @click="emit('update:modelValue', false)">取消</UiButton>
      <UiButton variant="primary" @click="submit">创建智能体</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.req {
  color: var(--danger);
}
.counter {
  margin-left: auto;
  font-weight: 400;
  font-size: 11px;
  color: var(--text-3);
}
.upload-btn {
  margin-top: 6px;
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid var(--border);
  font-size: 11px;
  color: var(--text-3);
  background: var(--ui-surface);
}
.upload-btn:hover {
  color: var(--ui-primary);
  border-color: var(--chat-line);
}
.picker-box {
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 10px;
  background: var(--surface-2);
}
.emoji-grid {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  gap: 3px;
}
.emoji-cell {
  aspect-ratio: 1;
  border-radius: 6px;
  font-size: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  transition: all 0.14s ease;
}
.emoji-cell:hover {
  background: var(--ui-surface);
  border-color: var(--border);
}
.emoji-cell.active {
  background: var(--ui-surface);
  border-color: var(--ui-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-primary) 14%, transparent);
}
.color-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--border);
  flex-wrap: wrap;
}
.color-dot {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  color: var(--ui-on-primary, #fff);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s ease;
}
.color-dot:hover {
  transform: scale(1.1);
}
.color-dot.active {
  box-shadow: 0 0 0 2px var(--ui-surface), 0 0 0 3.5px var(--ui-text-3);
}
.chip {
  height: 28px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--ui-surface);
  font-size: 12.5px;
  color: var(--text-2);
  transition: all 0.15s ease;
}
.chip:hover {
  border-color: var(--chat-line);
  color: var(--ui-primary);
}
.chip-active {
  background: var(--primary-soft);
  border-color: var(--chat-line-strong);
  color: var(--ui-primary);
  font-weight: 500;
}
.template-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.template-card {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 10px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--ui-surface);
  text-align: left;
  transition: all 0.15s ease;
  position: relative;
}
.template-card:hover {
  border-color: var(--chat-line);
}
.template-card.active {
  border-color: var(--ui-primary);
  background: var(--ui-primary-soft);
}
.template-emoji {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  flex: 0 0 auto;
}
.template-name {
  display: block;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text);
}
.template-desc {
  display: block;
  font-size: 10.5px;
  color: var(--text-3);
  line-height: 1.5;
}
.template-check {
  position: absolute;
  top: 7px;
  right: 7px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: var(--ui-primary);
  color: var(--ui-on-primary, #fff);
  display: flex;
  align-items: center;
  justify-content: center;
}
.error-text {
  font-size: 12px;
  color: var(--danger);
}
</style>
