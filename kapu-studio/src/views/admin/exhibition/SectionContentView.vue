<script setup>
import { ref, watch } from 'vue'
import AssetImage from '../../../components/AssetImage.vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'

const exhibition = useExhibitionStore()
const toast = useToast()
const tab = ref('intro')
const form = ref(null)

watch(
  () => exhibition.exhibition.craft,
  () => {
    const next = JSON.parse(
      JSON.stringify({
        sections: exhibition.exhibition.sections,
        historyItems: exhibition.exhibition.historyItems,
        craft: exhibition.exhibition.craft,
        map: exhibition.exhibition.map || { image: '', width: 1920, height: 1080, spots: [] }
      })
    )
    for (const section of next.sections || []) {
      section.scene = section.scene || { image: '', width: 1920, height: 1080 }
      section.hotspots = section.hotspots || []
    }
    form.value = next
  },
  { immediate: true }
)

function moveHistory(index, delta) {
  const list = form.value.historyItems
  const next = index + delta
  if (next < 0 || next >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(next, 0, item)
  list.forEach((row, order) => {
    row.sort = order + 1
  })
}

function addSceneSpot(section, event) {
  const rect = event.currentTarget.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / rect.width) * 100
  const y = ((event.clientY - rect.top) / rect.height) * 100
  section.hotspots.push({
    id: `HZ-${Date.now().toString(36)}`,
    label: '展项',
    panel: section.id,
    to: '',
    x: Math.max(0, Math.round((x - 8) * 10) / 10),
    y: Math.max(0, Math.round((y - 10) * 10) / 10),
    w: 16,
    h: 20
  })
}

function addHotspot(event) {
  const rect = event.currentTarget.getBoundingClientRect()
  form.value.craft.loom.hotspots.push({
    id: `HS-${Date.now().toString(36)}`,
    x: ((event.clientX - rect.left) / rect.width) * 100,
    y: ((event.clientY - rect.top) / rect.height) * 100,
    title: '部位',
    body: ''
  })
}

function save() {
  exhibition.patch((draft) => {
    draft.sections = form.value.sections
    draft.historyItems = form.value.historyItems
    draft.craft = form.value.craft
    draft.map = form.value.map
  })
  toast.success('展区内容已保存')
}
</script>

<template>
  <div v-if="form">
    <div class="tabs">
      <UiButton size="sm" :class="{ on: tab === 'intro' }" @click="tab = 'intro'">导语</UiButton>
      <UiButton size="sm" :class="{ on: tab === 'history' }" @click="tab = 'history'">历史</UiButton>
      <UiButton size="sm" :class="{ on: tab === 'craft' }" @click="tab = 'craft'">技艺步骤</UiButton>
      <UiButton size="sm" :class="{ on: tab === 'loom' }" @click="tab = 'loom'">织机热点</UiButton>
      <UiButton size="sm" :class="{ on: tab === 'compare' }" @click="tab = 'compare'">手工与机织</UiButton>
      <UiButton size="sm" :class="{ on: tab === 'video' }" @click="tab = 'video'">视频</UiButton>
      <UiButton size="sm" :class="{ on: tab === 'space' }" @click="tab = 'space'">空间与热区</UiButton>
    </div>
    <div class="a-card is-form" style="display: grid; gap: 12px">
      <template v-if="tab === 'intro'">
        <div v-for="item in form.sections" :key="item.id" class="field">
          <label>{{ item.title }}</label>
          <UiInput kind="textarea" v-model="item.intro" />
        </div>
        <div class="field"><label>技艺总述</label><UiInput kind="textarea" v-model="form.craft.intro" /></div>
      </template>
      <template v-else-if="tab === 'history'">
        <div v-for="(item, index) in form.historyItems" :key="item.id" class="a-card is-inner" style="display: grid; gap: 8px">
          <div class="pagerow">
            <strong>{{ item.id }}</strong>
            <UiButton size="sm" @click="moveHistory(index, -1)">上移</UiButton>
            <UiButton size="sm" @click="moveHistory(index, 1)">下移</UiButton>
            <label class="chip"><input v-model="item.milestone" type="checkbox" /> 2006 非遗节点</label>
            <label class="chip"><input v-model="item.enabled" type="checkbox" /> 启用</label>
          </div>
          <AssetUploader v-model="item.image" label="图片" />
          <UiInput v-model="item.title" placeholder="标题" />
          <UiInput v-model="item.year" placeholder="年份，可留空" />
          <UiInput kind="textarea" v-model="item.body" />
        </div>
      </template>
      <template v-else-if="tab === 'craft'">
        <div v-for="topic in form.craft.topics" :key="topic.id" class="field">
          <label>{{ topic.title }}</label>
          <UiInput kind="textarea" v-model="topic.intro" />
          <div v-for="(step, index) in topic.steps" :key="index" class="grid-2">
            <UiInput v-model="step.title" />
            <UiInput v-model="step.body" />
          </div>
          <UiButton size="sm" @click="topic.steps.push({ title: '新步骤', body: '' })">添加步骤</UiButton>
        </div>
      </template>
      <template v-else-if="tab === 'loom'">
        <AssetUploader v-model="form.craft.loom.image" label="织机图" />
        <p>点击图片添加热点</p>
        <div class="region-stage" @click="addHotspot">
          <AssetImage :src="form.craft.loom.image" alt="" style="width: 100%; height: auto" />
          <button
            v-for="spot in form.craft.loom.hotspots"
            :key="spot.id"
            class="hotspot"
            type="button"
            :style="{ left: spot.x + '%', top: spot.y + '%' }"
            @click.stop
          />
        </div>
        <div v-for="(spot, index) in form.craft.loom.hotspots" :key="spot.id" class="grid-2">
          <UiInput v-model="spot.title" />
          <UiInput v-model="spot.body" />
          <UiButton size="sm" @click="form.craft.loom.hotspots.splice(index, 1)">删除热点</UiButton>
        </div>
      </template>
      <template v-else-if="tab === 'compare'">
        <AssetUploader v-model="form.craft.compare.handImage" label="手工图" />
        <UiInput v-model="form.craft.compare.handTitle" />
        <UiInput kind="textarea" v-model="form.craft.compare.handBody" />
        <AssetUploader v-model="form.craft.compare.machineImage" label="机织图" />
        <UiInput v-model="form.craft.compare.machineTitle" />
        <UiInput kind="textarea" v-model="form.craft.compare.machineBody" />
      </template>
      <template v-else-if="tab === 'video'">
        <label class="chip"><input v-model="form.craft.video.enabled" type="checkbox" /> 启用视频</label>
        <AssetUploader v-model="form.craft.video.src" accept="video/*,image/*" label="视频" />
        <AssetUploader v-model="form.craft.video.poster" label="封面" />
        <UiInput v-model="form.craft.video.caption" placeholder="说明" />
      </template>
      <template v-else-if="tab === 'space'">
        <AssetUploader v-model="form.map.image" label="鸟瞰总览图" />
        <div v-for="section in form.sections" :key="section.id" class="a-card is-inner" style="display: grid; gap: 8px">
          <strong>{{ section.numeral }} · {{ section.plaque || section.title }}</strong>
          <div class="grid-2">
            <UiInput v-model="section.navLabel" placeholder="导航短名" />
            <UiInput v-model="section.plaque" placeholder="牌匾" />
          </div>
          <AssetUploader v-model="section.scene.image" label="空间背景" />
          <p>点击画面放置热区。热区位置相对整张空间图。</p>
          <div class="region-stage scene-fit" @click="addSceneSpot(section, $event)">
            <AssetImage :src="section.scene.image" alt="" />
            <span
              v-for="spot in section.hotspots"
              :key="spot.id"
              class="zone"
              :style="{ left: spot.x + '%', top: spot.y + '%', width: spot.w + '%', height: spot.h + '%' }"
            />
          </div>
          <div v-for="(spot, index) in section.hotspots" :key="spot.id" class="grid-2">
            <UiInput v-model="spot.label" placeholder="铭牌" />
            <UiInput kind="select" v-model="spot.panel">
              <option value="history">历史档案</option>
              <option value="craft">技艺档案</option>
              <option value="patterns">纹样档案</option>
              <option value="products">商品展柜</option>
              <option value="interactive">互动礼遇</option>
            </UiInput>
            <UiInput v-model="spot.to" placeholder="直达路径，留空则打开档案" />
            <UiInput v-model.number="spot.x" type="number" />
            <UiInput v-model.number="spot.y" type="number" />
            <UiInput v-model.number="spot.w" type="number" />
            <UiInput v-model.number="spot.h" type="number" />
            <UiButton size="sm" @click="section.hotspots.splice(index, 1)">删除热区</UiButton>
          </div>
        </div>
      </template>
      <UiButton size="sm" variant="primary" @click="save">保存</UiButton>
    </div>
  </div>
</template>
