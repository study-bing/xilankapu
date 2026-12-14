<script setup>
import { ref, watch } from 'vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'

const exhibition = useExhibitionStore()
const products = useProductStore()
const toast = useToast()
const form = ref(null)

watch(
  () => exhibition.exhibition.productDisplay,
  (value) => {
    if (value) form.value = JSON.parse(JSON.stringify(value))
  },
  { immediate: true }
)

function toggleSku(id) {
  const set = new Set(form.value.skuIds)
  if (set.has(id)) set.delete(id)
  else set.add(id)
  form.value.skuIds = [...set]
}

function save() {
  exhibition.patch((draft) => {
    draft.productDisplay = form.value
  })
  toast.success('展厅产品已保存')
}
</script>

<template>
  <div v-if="form" style="display: grid; gap: 12px">
    <section class="a-card is-form">
      <h3>关联商品</h3>
      <label v-for="item in products.product.skus" :key="item.id" class="chip" style="margin: 4px">
        <input type="checkbox" :checked="form.skuIds.includes(item.id)" @change="toggleSku(item.id)" />
        {{ item.name }}
      </label>
    </section>
    <section class="a-card is-form" style="display: grid; gap: 10px">
      <h3>成品作品</h3>
      <div v-for="work in form.works" :key="work.id" class="a-card is-inner" style="display: grid; gap: 8px">
        <AssetUploader v-model="work.image" label="作品图" />
        <UiInput v-model="work.title" />
        <UiInput kind="textarea" v-model="work.caption" />
        <UiInput kind="select" v-model="work.skuId">
          <option value="">不跳转定制</option>
          <option v-for="item in products.product.skus" :key="item.id" :value="item.id">{{ item.name }}</option>
        </UiInput>
        <label class="chip"><input v-model="work.enabled" type="checkbox" /> 展出</label>
      </div>
    </section>
    <UiButton size="sm" variant="primary" @click="save">保存</UiButton>
  </div>
</template>
