<script setup>
import { ref } from 'vue'
import { exportBundle, importBundle, resetDb } from '../engine/platformRepository.js'
import { useToast } from '../utils/toast.js'
import UiButton from './ui/UiButton.vue'
import UiModal from './ui/UiModal.vue'

defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['close'])
const toast = useToast()
const confirmReset = ref(false)
const fileRef = ref(null)

function download() {
  const blob = new Blob([JSON.stringify(exportBundle(), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  link.href = url
  link.download = `西兰卡普配置_${day}.json`
  link.click()
  URL.revokeObjectURL(url)
  toast.success('配置已导出')
}

async function onFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  try {
    const bundle = JSON.parse(await file.text())
    importBundle(bundle)
    toast.success('配置已导入')
    emit('close')
    window.setTimeout(() => window.location.reload(), 400)
  } catch (error) {
    toast.error(error.message || '无法读取这个文件')
  }
}

function reset() {
  resetDb()
  confirmReset.value = false
  toast.success('已恢复初始配置')
  emit('close')
  window.setTimeout(() => window.location.reload(), 400)
}

function closeMain() {
  confirmReset.value = false
  emit('close')
}
</script>

<template>
  <UiModal
    :model-value="open"
    title="数据备份与迁移"
    :width="480"
    @close="closeMain"
    @update:model-value="(value) => !value && closeMain()"
  >
    <p class="m-0 text-[13px] text-ui-text-3">
      导出当前展厅、商品与智能体配置。在另一台电脑导入后即可继续使用。
    </p>
    <div class="mt-3 grid gap-2.5 sync-actions">
      <UiButton variant="primary" @click="download">导出配置</UiButton>
      <UiButton @click="fileRef?.click()">导入配置</UiButton>
      <input ref="fileRef" type="file" accept="application/json" hidden @change="onFile" />
      <UiButton variant="danger" @click="confirmReset = true">重置默认配置</UiButton>
    </div>
  </UiModal>
  <UiModal :model-value="confirmReset" title="确认重置" :width="420" @close="confirmReset = false" @update:model-value="(value) => (confirmReset = value)">
    <p class="m-0 text-[13px] text-ui-text-2">当前展厅与商品配置会被初始内容覆盖。</p>
    <template #footer>
      <UiButton @click="confirmReset = false">取消</UiButton>
      <UiButton variant="danger" @click="reset">确认重置</UiButton>
    </template>
  </UiModal>
</template>

<style scoped>
.sync-actions :deep(.ui-btn) {
  width: 100%;
  justify-self: stretch;
}
</style>
