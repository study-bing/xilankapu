<script setup>
import { computed, ref, watch } from 'vue'
import { AlertCircle, ArrowRight } from 'lucide-vue-next'
import UiButton from './ui/UiButton.vue'
import UiDrawer from './ui/UiDrawer.vue'
import TagInput from './TagInput.vue'
import { buildQaItem } from '../engine/qaImporter.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  qa: { type: Object, default: null },
  categories: { type: Array, default: () => [] },
  nextIndex: { type: Number, default: 1 }
})
const emit = defineEmits(['update:modelValue', 'saved'])

const form = ref(emptyForm())
const error = ref('')
const showAdvanced = ref(false)

function emptyForm() {
  return {
    category: '',
    question: '',
    keywords: [],
    synonyms: [],
    answer: '',
    followUpQuestions: [],
    transferHuman: false,
    enabled: true
  }
}

const isEdit = computed(() => !!props.qa)
const title = computed(() => (isEdit.value ? '编辑问答' : '新增问答'))

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    error.value = ''
    showAdvanced.value = false
    form.value = props.qa
      ? {
          category: props.qa.category || '',
          question: props.qa.question || '',
          keywords: [...(props.qa.keywords || [])],
          synonyms: [...(props.qa.synonyms || [])],
          answer: props.qa.answer || '',
          followUpQuestions: [...(props.qa.followUpQuestions || [])],
          transferHuman: !!props.qa.transferHuman,
          enabled: props.qa.enabled !== false
        }
      : emptyForm()
  }
)

function close() {
  emit('update:modelValue', false)
}

function save() {
  const question = form.value.question.trim()
  const answer = form.value.answer.trim()
  if (!question) {
    error.value = '标准问题不能为空'
    return
  }
  if (!answer) {
    error.value = '标准答案不能为空'
    return
  }
  const item = buildQaItem({
    id: props.qa?.id,
    category: form.value.category.trim() || '未分类',
    question,
    keywords: form.value.keywords,
    synonyms: form.value.synonyms,
    answer,
    followUpQuestions: form.value.followUpQuestions,
    transferHuman: form.value.transferHuman,
    enabled: form.value.enabled
  })
  emit('saved', item)
  close()
}
</script>

<template>
  <UiDrawer :open="modelValue" :width="480" @close="close">
    <template #header>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <h3 class="text-[15px] font-semibold">{{ title }}</h3>
          <span class="badge badge-neutral">Q{{ String(nextIndex).padStart(2, '0') }}</span>
        </div>
        <p class="mt-1 text-[11.5px] text-[var(--text-3)]">
          问题与关键词决定命中率，答案支持 Markdown
        </p>
      </div>
    </template>

    <div>
          <div class="space-y-4">
            <div>
              <label class="field-label">所属分类</label>
              <input
                v-model="form.category"
                class="input"
                list="qa-category-options"
                placeholder="例如：产品介绍 / 售后服务"
              />
              <datalist id="qa-category-options">
                <option v-for="c in categories" :key="c" :value="c" />
              </datalist>
            </div>

            <div>
              <label class="field-label">标准问题 <span class="req">*</span></label>
              <textarea
                v-model="form.question"
                class="textarea"
                rows="2"
                placeholder="用户最可能怎么问？建议用一句完整的口语化问句"
                style="min-height: 58px"
              />
            </div>

            <div>
              <label class="field-label">
                触发关键词
                <span class="field-hint ml-1">命中越长权重越高</span>
              </label>
              <TagInput v-model="form.keywords" placeholder="如：发货、物流、几天到" />
            </div>

            <div>
              <button class="advanced-toggle" @click="showAdvanced = !showAdvanced">
                <ArrowRight :size="12" :style="{ transform: showAdvanced ? 'rotate(90deg)' : 'none' }" />
                同义问法与追问（可选）
              </button>
              <div v-if="showAdvanced" class="space-y-4 mt-3">
                <div>
                  <label class="field-label">同义问法</label>
                  <TagInput v-model="form.synonyms" placeholder="如：什么时候发货" />
                  <p class="field-hint mt-1">同义问法会参与精确匹配，口语化改写建议放这里</p>
                </div>
                <div>
                  <label class="field-label">关联追问</label>
                  <TagInput v-model="form.followUpQuestions" placeholder="回复后展示的引导问题，最多 3 条" />
                </div>
              </div>
            </div>

            <div>
              <label class="field-label">
                标准答案 <span class="req">*</span>
                <span class="field-hint ml-1">支持 **加粗**、- 列表</span>
              </label>
              <textarea
                v-model="form.answer"
                class="textarea"
                rows="6"
                placeholder="用清晰、可直接对外的口径作答；涉及政策时注明以官方公示为准"
                style="min-height: 130px"
              />
            </div>

            <div class="switch-row">
              <div>
                <div class="switch-title">附带转人工卡片</div>
                <div class="switch-desc">回答下方展示「联系人工」操作，适合售后与订单类问题</div>
              </div>
              <button
                class="switch"
                :class="{ on: form.transferHuman }"
                @click="form.transferHuman = !form.transferHuman"
              />
            </div>

            <div class="switch-row">
              <div>
                <div class="switch-title">启用此条问答</div>
                <div class="switch-desc">关闭后调试区与前台均不再命中该条</div>
              </div>
              <button class="switch" :class="{ on: form.enabled }" @click="form.enabled = !form.enabled" />
            </div>

            <p v-if="error" class="error-text flex items-center gap-1.5">
              <AlertCircle :size="13" />{{ error }}
            </p>
          </div>
    </div>

    <template #footer>
      <UiButton variant="ghost" @click="close">取消</UiButton>
      <UiButton variant="primary" @click="save">{{ isEdit ? '保存修改' : '添加到知识库' }}</UiButton>
    </template>
  </UiDrawer>
</template>

<style scoped>
.req {
  color: var(--danger);
}
.advanced-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13.5px;
  color: var(--text-2);
  padding: 2px 0;
}
.advanced-toggle:hover {
  color: var(--ui-primary);
}
.advanced-toggle svg {
  transition: transform 0.16s ease;
}
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: color-mix(in srgb, var(--ui-surface-2) 82%, var(--ui-primary-soft));
}
.switch-title {
  font-size: 15px;
  font-weight: 500;
}
.switch-desc {
  font-size: 12.5px;
  color: var(--text-3);
  margin-top: 1px;
  line-height: 1.5;
}
.error-text {
  font-size: 13.5px;
  color: var(--danger);
}
</style>
