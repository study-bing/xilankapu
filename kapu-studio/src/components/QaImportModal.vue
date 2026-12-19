<script setup>
import { computed, ref, watch } from 'vue'
import { AlertCircle, Download, FileJson, FileSpreadsheet, FileText, Upload } from 'lucide-vue-next'
import BaseModal from './BaseModal.vue'
import UiButton from './ui/UiButton.vue'
import {
  CSV_TEMPLATE,
  JSON_TEMPLATE,
  TEXT_TEMPLATE,
  parseQaPayload,
  validateQaItems
} from '../engine/qaImporter.js'
import { useToast } from '../utils/toast.js'

const props = defineProps({ modelValue: { type: Boolean, default: false } })
const emit = defineEmits(['update:modelValue', 'import'])

const toast = useToast()
const format = ref('text')
const content = ref('')
const mode = ref('append')
const fileName = ref('')

const tabs = [
  { key: 'text', label: '快捷文本', icon: FileText, placeholder: TEXT_TEMPLATE },
  { key: 'csv', label: 'CSV 表格', icon: FileSpreadsheet, placeholder: CSV_TEMPLATE },
  { key: 'json', label: 'JSON', icon: FileJson, placeholder: JSON_TEMPLATE }
]

const currentTab = computed(() => tabs.find((t) => t.key === format.value) || tabs[0])

const parsed = computed(() => {
  if (!content.value.trim()) return { items: [], invalid: [], error: '' }
  try {
    const items = parseQaPayload(content.value, format.value)
    const { valid, invalid } = validateQaItems(items)
    return { items: valid, invalid, error: '' }
  } catch (e) {
    return { items: [], invalid: [], error: e.message || '解析失败' }
  }
})

const canImport = computed(() => !parsed.value.error && parsed.value.items.length > 0)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    format.value = 'text'
    content.value = ''
    mode.value = 'append'
    fileName.value = ''
  }
)

function switchTab(key) {
  if (key === format.value) return
  format.value = key
  content.value = ''
  fileName.value = ''
}

function download(name, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function downloadTemplate() {
  if (format.value === 'json') download('QA导入模板.json', JSON_TEMPLATE)
  else if (format.value === 'csv') download('QA导入模板.csv', `\ufeff${CSV_TEMPLATE}`)
  else download('QA导入模板.txt', TEXT_TEMPLATE)
  toast.success('模板已下载')
}

function onFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.json')) format.value = 'json'
  else if (lower.endsWith('.csv')) format.value = 'csv'
  else format.value = 'text'
  const reader = new FileReader()
  reader.onload = () => {
    content.value = String(reader.result || '')
    fileName.value = file.name
  }
  reader.readAsText(file, 'utf-8')
  e.target.value = ''
}

function confirm() {
  if (!canImport.value) return
  emit('import', { items: parsed.value.items, mode: mode.value })
  emit('update:modelValue', false)
  toast.success(`已导入 ${parsed.value.items.length} 条问答`)
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="批量导入 QA"
    subtitle="支持快捷文本、CSV 表格与 JSON，导入前可预览校验"
    :width="760"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <div class="segmented">
          <button
            v-for="t in tabs"
            :key="t.key"
            :class="{ active: format === t.key }"
            @click="switchTab(t.key)"
          >
            {{ t.label }}
          </button>
        </div>
        <div class="flex items-center gap-2">
          <UiButton size="sm" variant="ghost" @click="downloadTemplate">
            <Download :size="13" />下载模板
          </UiButton>
          <UiButton as="label" size="sm">
            <Upload :size="13" />上传文件
            <input type="file" accept=".json,.csv,.txt,text/plain" class="hidden" @change="onFile" />
          </UiButton>
        </div>
      </div>

      <div v-if="fileName" class="file-chip">
        <FileText :size="12" />{{ fileName }}
      </div>

      <textarea
        v-model="content"
        class="textarea import-area scroll-thin"
        :placeholder="currentTab.placeholder"
        spellcheck="false"
      />

      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-3 text-[11.5px] text-[var(--text-3)]">
          <span>
            解析结果：<b class="text-[var(--text)]">{{ parsed.items.length }}</b> 条有效
          </span>
          <span v-if="parsed.invalid.length" class="text-[var(--warn-ink)]">
            {{ parsed.invalid.length }} 条缺少问题或答案已跳过
          </span>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[11.5px] text-[var(--text-3)]">导入方式</span>
          <div class="segmented">
            <button :class="{ active: mode === 'append' }" @click="mode = 'append'">追加</button>
            <button :class="{ active: mode === 'replace' }" @click="mode = 'replace'">覆盖</button>
          </div>
        </div>
      </div>

      <div v-if="parsed.error" class="parse-error">
        <AlertCircle :size="13" />{{ parsed.error }}
      </div>

      <div v-if="parsed.items.length" class="preview">
        <table>
          <thead>
            <tr>
              <th style="width: 40px">#</th>
              <th style="width: 90px">分类</th>
              <th>标准问题</th>
              <th>关键词</th>
              <th style="width: 60px">转人工</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, i) in parsed.items.slice(0, 60)" :key="item.id">
              <td class="num">{{ i + 1 }}</td>
              <td class="cat">{{ item.category }}</td>
              <td class="q">{{ item.question }}</td>
              <td class="kw">{{ item.keywords.join('、') || '—' }}</td>
              <td>
                <span v-if="item.transferHuman" class="badge badge-pending">是</span>
                <span v-else class="text-[var(--text-3)]">—</span>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="parsed.items.length > 60" class="preview-more">
          仅预览前 60 条，共 {{ parsed.items.length }} 条
        </div>
      </div>
    </div>

    <template #footer>
      <UiButton variant="ghost" @click="emit('update:modelValue', false)">取消</UiButton>
      <UiButton variant="primary" :disabled="!canImport" @click="confirm">
        确认导入{{ parsed.items.length ? ` ${parsed.items.length} 条` : '' }}
      </UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.import-area {
  min-height: 170px;
  max-height: 260px;
  font-family: var(--mono);
  font-size: 13.5px;
  line-height: 1.7;
  background: var(--ui-canvas);
}
.file-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  color: var(--text-2);
  background: var(--ui-surface-2);
  border: 1px solid var(--ui-border);
  border-radius: 6px;
  padding: 3px 8px;
}
.parse-error {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  color: var(--danger);
  background: var(--danger-soft);
  border-radius: 7px;
  padding: 7px 10px;
}
.preview {
  border: 1px solid var(--border);
  border-radius: 9px;
  overflow: hidden;
  max-height: 240px;
  overflow-y: auto;
}
.preview table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
}
.preview thead th {
  position: sticky;
  top: 0;
  background: color-mix(in srgb, var(--a-gold-soft) 55%, var(--ui-surface-2));
  text-align: left;
  font-weight: 500;
  color: var(--text-3);
  padding: 7px 9px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
  white-space: nowrap;
}
.preview td {
  padding: 7px 9px;
  border-bottom: 1px solid var(--ui-line-soft);
  vertical-align: top;
  color: var(--text-2);
}
.preview tr:last-child td {
  border-bottom: none;
}
.num {
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.cat {
  white-space: nowrap;
  color: var(--text-3);
}
.q {
  color: var(--text);
  line-height: 1.5;
}
.kw {
  color: var(--a-gold-ink);
  font-size: 13px;
}
.preview-more {
  padding: 6px 10px;
  font-size: 12.5px;
  color: var(--text-3);
  background: var(--ui-surface-2);
  border-top: 1px solid var(--border);
}
</style>
