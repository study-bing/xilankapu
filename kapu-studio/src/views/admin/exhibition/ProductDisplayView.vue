<script setup>
import { ref, watch } from 'vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminSection from '../../../components/admin/AdminSection.vue'
import AdminStickyBar from '../../../components/admin/AdminStickyBar.vue'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiChipGroup from '../../../components/ui/UiChipGroup.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'

const exhibition = useExhibitionStore()
const products = useProductStore()
const toast = useToast()
const form = ref(null)
const saved = ref('')

watch(
  () => exhibition.exhibition.productDisplay,
  (value) => {
    if (value) form.value = JSON.parse(JSON.stringify(value))
  },
  { immediate: true }
)

function save() {
  exhibition.patch((draft) => {
    draft.productDisplay = form.value
  })
  saved.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  toast.success('展厅产品已保存')
}
</script>

<template>
  <div v-if="form" class="a-form-page">
    <div class="a-stack">
      <AdminSection title="关联商品" description="选中后会出现在展厅商品柜">
        <UiChipGroup
          v-model="form.skuIds"
          :options="(products.product.skus || []).map((item) => ({ value: item.id, label: item.name }))"
        />
      </AdminSection>

      <AdminSection title="成品作品" description="每张作品卡对应前台一件实物">
        <div v-for="(work, index) in form.works" :key="work.id" class="a-card is-inner">
          <div class="work-head">
            <strong>作品 {{ index + 1 }}</strong>
            <UiSwitch v-model="work.enabled" label="展出" />
          </div>
          <AssetUploader v-model="work.image" label="作品图" />
          <div class="grid-2">
            <UiField label="作品标题"><UiInput v-model="work.title" /></UiField>
            <UiField label="关联定制商品" hint="选填，点作品可跳转定制">
              <UiInput kind="select" v-model="work.skuId">
                <option value="">不跳转定制</option>
                <option v-for="item in products.product.skus" :key="item.id" :value="item.id">{{ item.name }}</option>
              </UiInput>
            </UiField>
          </div>
          <UiField label="作品说明"><UiInput kind="textarea" v-model="work.caption" /></UiField>
        </div>
        <p v-if="!(form.works || []).length" class="a-empty">暂无作品卡</p>
      </AdminSection>

      <AdminStickyBar :hint="saved ? `上次保存：${saved}` : '作品卡与关联商品一起保存'">
        <UiButton variant="primary" @click="save">保存展厅产品</UiButton>
      </AdminStickyBar>
    </div>
  </div>
</template>

<style scoped>
.work-head { display: flex; align-items: center; gap: 16px; }
.work-head strong { font-size: 13.5px; color: var(--ui-text); margin-right: auto; }
</style>
