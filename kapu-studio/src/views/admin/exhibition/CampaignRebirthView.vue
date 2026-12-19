<script setup>
import { ref, watch } from 'vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminSection from '../../../components/admin/AdminSection.vue'
import AdminStickyBar from '../../../components/admin/AdminStickyBar.vue'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'

const exhibition = useExhibitionStore()
const toast = useToast()
const form = ref(null)
const saved = ref('')

watch(
  () => exhibition.exhibition.rebirth,
  () => {
    form.value = JSON.parse(JSON.stringify({ popup: exhibition.exhibition.popup, rebirth: exhibition.exhibition.rebirth }))
  },
  { immediate: true }
)

function save() {
  exhibition.patch((draft) => {
    draft.popup = form.value.popup
    draft.rebirth = form.value.rebirth
  })
  saved.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  toast.success('弹窗与重生配置已保存')
}
</script>

<template>
  <div v-if="form" class="a-form-page">
    <div class="a-stack">
      <AdminSection title="活动弹窗" description="进厅后延时弹出的通知">
        <UiSwitch v-model="form.popup.enabled" label="启用弹窗" hint="关闭后不再主动弹出" />
        <UiField label="标题"><UiInput v-model="form.popup.title" /></UiField>
        <UiField label="正文"><UiInput kind="textarea" v-model="form.popup.body" /></UiField>
        <div class="grid-3">
          <UiField label="延迟秒数" hint="进厅后多久弹出"><UiInput v-model.number="form.popup.delaySeconds" type="number" /></UiField>
          <UiField label="按钮文字"><UiInput v-model="form.popup.actionLabel" /></UiField>
          <UiField label="按钮去向" hint="站内路由或外链"><UiInput v-model="form.popup.actionTo" /></UiField>
        </div>
      </AdminSection>

      <AdminSection title="重生开场" description="旧物重生玩法的第一屏">
        <UiField label="开场标题"><UiInput v-model="form.rebirth.opening.title" /></UiField>
        <UiField label="开场正文"><UiInput kind="textarea" v-model="form.rebirth.opening.body" /></UiField>
        <div class="grid-2">
          <UiField label="开始按钮文字"><UiInput v-model="form.rebirth.opening.button" /></UiField>
          <AssetUploader v-model="form.rebirth.opening.background" label="开场背景" />
        </div>
      </AdminSection>

      <AdminSection title="残片池" description="抽取残片时展示的文案">
        <div v-for="item in form.rebirth.draw.fragments" :key="item.id" class="frag-row">
          <span class="frag-id num">{{ item.id }}</span>
          <UiInput v-model="item.line" />
        </div>
      </AdminSection>

      <AdminSection title="旧物底板" description="每件旧物原件的图与可拼贴区域">
        <div v-for="item in form.rebirth.bases" :key="item.id" class="a-card is-inner">
          <UiField label="原件名称"><UiInput v-model="item.name" /></UiField>
          <AssetUploader v-model="item.image" label="原件" />
          <div class="grid-4">
            <UiField label="X%"><UiInput v-model.number="item.region.x" type="number" /></UiField>
            <UiField label="Y%"><UiInput v-model.number="item.region.y" type="number" /></UiField>
            <UiField label="宽%"><UiInput v-model.number="item.region.width" type="number" /></UiField>
            <UiField label="高%"><UiInput v-model.number="item.region.height" type="number" /></UiField>
          </div>
        </div>
      </AdminSection>

      <AdminSection title="纪念海报" description="体验结束生成的分享图">
        <UiField label="海报文案"><UiInput kind="textarea" v-model="form.rebirth.poster.slogan" /></UiField>
        <AssetUploader v-model="form.rebirth.poster.frame" label="条框" />
        <UiField label="海报链接" hint="留空则使用当前页面地址"><UiInput v-model="form.rebirth.poster.link" placeholder="https://" /></UiField>
      </AdminSection>

      <AdminStickyBar :hint="saved ? `上次保存：${saved}` : '弹窗、重生与海报一并保存'">
        <UiButton variant="primary" @click="save">保存活动配置</UiButton>
      </AdminStickyBar>
    </div>
  </div>
</template>

<style scoped>
.frag-row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}
.frag-id { font-size: 13.5px; color: var(--ui-text-3); }
</style>
