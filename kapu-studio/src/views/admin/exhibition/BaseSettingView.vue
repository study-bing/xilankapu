<script setup>
import { ref, watch } from 'vue'
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminSection from '../../../components/admin/AdminSection.vue'
import AdminStickyBar from '../../../components/admin/AdminStickyBar.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiChipGroup from '../../../components/ui/UiChipGroup.vue'
import UiColorInput from '../../../components/ui/UiColorInput.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'

const exhibition = useExhibitionStore()
const products = useProductStore()
const toast = useToast()
const form = ref(null)
const saved = ref('')

function load() {
  if (!exhibition.exhibition.base) return
  const next = JSON.parse(JSON.stringify({ base: exhibition.exhibition.base, sections: exhibition.exhibition.sections }))
  next.base.welcome = next.base.welcome || { kicker: '土家织锦', title: '西兰卡普', verse: '', button: '启门入厅', hint: '' }
  form.value = next
}

watch(() => exhibition.exhibition.base, load, { immediate: true })

function move(index, delta) {
  const next = index + delta
  const list = form.value.sections
  if (next < 0 || next >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(next, 0, item)
  list.forEach((row, order) => {
    row.sort = order + 1
  })
}

function save() {
  exhibition.patch((draft) => {
    draft.base = form.value.base
    draft.sections = form.value.sections
  })
  saved.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  toast.success('展厅基础已保存')
}

function reset() {
  load()
  toast.success('已恢复为上次保存的内容')
}
</script>

<template>
  <div v-if="form" class="a-form-page">
    <div class="a-stack">
      <AdminSection title="品牌与主视觉" description="展厅名称、标志与首屏画面">
        <div class="grid-2">
          <UiField label="品牌名" required><UiInput v-model="form.base.brand" /></UiField>
          <UiField label="副标题"><UiInput v-model="form.base.subtitle" /></UiField>
        </div>
        <div class="grid-2">
          <AssetUploader v-model="form.base.logo" label="品牌标志" />
          <AssetUploader v-model="form.base.hero" label="主视觉" />
        </div>
        <UiField label="主视觉说明" hint="显示在主视觉下方的小字"><UiInput v-model="form.base.heroCaption" /></UiField>
      </AdminSection>

      <AdminSection title="主题配色" description="保存并刷新前台后即时生效">
        <div class="grid-4">
          <UiField label="背景色"><UiColorInput v-model="form.base.theme.background" /></UiField>
          <UiField label="主色"><UiColorInput v-model="form.base.theme.primary" /></UiField>
          <UiField label="辅色"><UiColorInput v-model="form.base.theme.secondary" /></UiField>
          <UiField label="点缀色"><UiColorInput v-model="form.base.theme.accent" /></UiField>
        </div>
      </AdminSection>

      <AdminSection title="按钮与页脚" description="首屏两个入口按钮的去向与页脚署名">
        <div class="grid-2">
          <UiField label="主按钮文字"><UiInput v-model="form.base.primaryAction.label" /></UiField>
          <UiField label="主按钮去向" hint="站内路由或外链"><UiInput v-model="form.base.primaryAction.to" /></UiField>
          <UiField label="次按钮文字"><UiInput v-model="form.base.secondaryAction.label" /></UiField>
          <UiField label="次按钮去向"><UiInput v-model="form.base.secondaryAction.to" /></UiField>
        </div>
        <UiField label="页脚文案"><UiInput v-model="form.base.footer" /></UiField>
      </AdminSection>

      <AdminSection title="迎宾幕" description="入厅前那一屏的文字">
        <div class="grid-2">
          <UiField label="眉题"><UiInput v-model="form.base.welcome.kicker" /></UiField>
          <UiField label="主标题"><UiInput v-model="form.base.welcome.title" /></UiField>
        </div>
        <UiField label="入厅诗句"><UiInput v-model="form.base.welcome.verse" kind="textarea" /></UiField>
        <div class="grid-2">
          <UiField label="按钮文字"><UiInput v-model="form.base.welcome.button" /></UiField>
          <UiField label="补充说明"><UiInput v-model="form.base.welcome.hint" /></UiField>
        </div>
      </AdminSection>

      <AdminSection title="五区导航" description="调整顺序与显隐，数字顺序即前台顺序">
        <div class="nav-list">
          <div v-for="(item, index) in form.sections" :key="item.id" class="nav-row">
            <span class="nav-index num">{{ index + 1 }}</span>
            <UiInput v-model="item.title" />
            <UiSwitch v-model="item.enabled" label="启用" />
            <div class="nav-ops">
              <button type="button" class="icon-btn" title="上移" :disabled="index === 0" @click="move(index, -1)">
                <ArrowUp :size="15" />
              </button>
              <button type="button" class="icon-btn" title="下移" :disabled="index === form.sections.length - 1" @click="move(index, 1)">
                <ArrowDown :size="15" />
              </button>
            </div>
          </div>
        </div>
        <UiField label="首页精选纹样" hint="选中的纹样会出现在首页长卷">
          <UiChipGroup
            v-model="form.base.featuredPatternIds"
            :options="(products.product.patterns || []).map((item) => ({ value: item.id, label: item.name }))"
          />
        </UiField>
        <UiField label="首页精选商品" hint="选中的商品会出现在首页展柜">
          <UiChipGroup
            v-model="form.base.featuredSkuIds"
            :options="(products.product.skus || []).map((item) => ({ value: item.id, label: item.name }))"
          />
        </UiField>
      </AdminSection>

      <AdminStickyBar :hint="saved ? `上次保存：${saved}，修改后需再次保存` : '修改后需点击保存才会同步到前台'">
        <UiButton @click="reset">重置</UiButton>
        <UiButton variant="primary" @click="save">保存展厅基础</UiButton>
      </AdminStickyBar>
    </div>
  </div>
</template>

<style scoped>
.nav-list { display: grid; gap: 8px; }
.nav-row {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--ui-surface-2);
}
.nav-index { font-size: 12px; color: var(--ui-text-3); text-align: center; }
.nav-ops { display: inline-flex; gap: 4px; }
.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  color: var(--ui-text-3);
}
.icon-btn:hover:not(:disabled) { background: var(--ui-surface); color: var(--ui-text); }
.icon-btn:disabled { opacity: 0.35; cursor: not-allowed; }
@media (max-width: 720px) {
  .nav-row { grid-template-columns: 24px minmax(0, 1fr) auto; }
}
</style>
