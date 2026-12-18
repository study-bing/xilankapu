<script setup>
import { ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-vue-next'
import AssetImage from '../../../components/AssetImage.vue'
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
const tab = ref('intro')
const form = ref(null)
const saved = ref('')

const tabs = [
  ['intro', '导语'],
  ['history', '历史'],
  ['craft', '技艺步骤'],
  ['loom', '织机热点'],
  ['compare', '手工与机织'],
  ['video', '视频'],
  ['space', '空间与热区']
]

function load() {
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
    for (const spot of section.hotspots) {
      spot.body = spot.body || ''
      spot.image = spot.image || ''
    }
  }
  form.value = next
}

watch(() => exhibition.exhibition.craft, load, { immediate: true })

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
    body: '',
    image: '',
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
  saved.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  toast.success('展区内容已保存')
}

function reset() {
  load()
  toast.success('已恢复为上次保存的内容')
}
</script>

<template>
  <div v-if="form" class="a-form-page">
    <div class="a-seg" role="tablist">
      <button
        v-for="[key, label] in tabs"
        :key="key"
        type="button"
        role="tab"
        :aria-selected="tab === key"
        :class="{ on: tab === key }"
        @click="tab = key"
      >
        {{ label }}
      </button>
    </div>

    <div class="a-stack">
      <AdminSection v-if="tab === 'intro'" title="展区导语" description="五区开场文案与技艺总述">
        <UiField v-for="item in form.sections" :key="item.id" :label="item.title">
          <UiInput kind="textarea" v-model="item.intro" />
        </UiField>
        <UiField label="技艺总述" hint="技艺档案页顶部的一段总结">
          <UiInput kind="textarea" v-model="form.craft.intro" />
        </UiField>
      </AdminSection>

      <AdminSection v-else-if="tab === 'history'" title="历史时间轴" description="上下移动即调整前台时间顺序">
        <div v-for="(item, index) in form.historyItems" :key="item.id" class="a-card is-inner">
          <div class="item-head">
            <strong class="num">{{ item.id }}</strong>
            <div class="item-ops">
              <button type="button" class="a-icon-btn" title="上移" aria-label="上移" :disabled="index === 0" @click="moveHistory(index, -1)">
                <ArrowUp :size="15" aria-hidden="true" />
              </button>
              <button type="button" class="a-icon-btn" title="下移" aria-label="下移" :disabled="index === form.historyItems.length - 1" @click="moveHistory(index, 1)">
                <ArrowDown :size="15" aria-hidden="true" />
              </button>
            </div>
            <UiSwitch v-model="item.milestone" label="2006 非遗节点" />
            <UiSwitch v-model="item.enabled" label="启用" />
          </div>
          <AssetUploader v-model="item.image" label="配图" />
          <div class="grid-2">
            <UiField label="标题"><UiInput v-model="item.title" /></UiField>
            <UiField label="年份" hint="可留空"><UiInput v-model="item.year" /></UiField>
          </div>
          <UiField label="正文"><UiInput kind="textarea" v-model="item.body" /></UiField>
        </div>
      </AdminSection>

      <AdminSection v-else-if="tab === 'craft'" title="技艺步骤" description="每个主题下按顺序排步骤">
        <div v-for="topic in form.craft.topics" :key="topic.id" class="a-card is-inner">
          <UiField :label="topic.title"><UiInput kind="textarea" v-model="topic.intro" /></UiField>
          <div v-for="(step, index) in topic.steps" :key="index" class="grid-2">
            <UiField :label="`步骤 ${index + 1} 标题`"><UiInput v-model="step.title" /></UiField>
            <UiField label="步骤说明"><UiInput v-model="step.body" /></UiField>
          </div>
          <div>
            <UiButton size="sm" @click="topic.steps.push({ title: '新步骤', body: '' })">添加步骤</UiButton>
          </div>
        </div>
      </AdminSection>

      <AdminSection v-else-if="tab === 'loom'" title="织机热点" description="点击织机图添加可点部位">
        <AssetUploader v-model="form.craft.loom.image" label="织机图" />
        <div class="region-stage" @click="addHotspot">
          <AssetImage :src="form.craft.loom.image" alt="" />
          <button
            v-for="spot in form.craft.loom.hotspots"
            :key="spot.id"
            class="hotspot"
            type="button"
            :style="{ left: spot.x + '%', top: spot.y + '%' }"
            @click.stop
          />
        </div>
        <div v-for="(spot, index) in form.craft.loom.hotspots" :key="spot.id" class="a-card is-inner">
          <div class="item-head">
            <strong>热点 {{ index + 1 }}</strong>
            <button type="button" class="a-icon-btn is-danger" title="删除热点" aria-label="删除热点" @click="form.craft.loom.hotspots.splice(index, 1)">
              <Trash2 :size="14" aria-hidden="true" />
            </button>
          </div>
          <div class="grid-2">
            <UiField label="部位名称"><UiInput v-model="spot.title" /></UiField>
            <UiField label="说明"><UiInput v-model="spot.body" /></UiField>
          </div>
        </div>
      </AdminSection>

      <AdminSection v-else-if="tab === 'compare'" title="手工与机织" description="左右两栏对比内容">
        <div class="grid-2 compare-grid">
          <div class="a-card is-inner">
            <AssetUploader v-model="form.craft.compare.handImage" label="手工图" />
            <UiField label="手工标题"><UiInput v-model="form.craft.compare.handTitle" /></UiField>
            <UiField label="手工说明"><UiInput kind="textarea" v-model="form.craft.compare.handBody" /></UiField>
          </div>
          <div class="a-card is-inner">
            <AssetUploader v-model="form.craft.compare.machineImage" label="机织图" />
            <UiField label="机织标题"><UiInput v-model="form.craft.compare.machineTitle" /></UiField>
            <UiField label="机织说明"><UiInput kind="textarea" v-model="form.craft.compare.machineBody" /></UiField>
          </div>
        </div>
      </AdminSection>

      <AdminSection v-else-if="tab === 'video'" title="视频" description="技艺纪录片或循环短片">
        <UiSwitch v-model="form.craft.video.enabled" label="启用视频" hint="关闭后前台不出现视频位" />
        <div class="grid-2">
          <AssetUploader v-model="form.craft.video.src" accept="video/*,image/*" label="视频文件" />
          <AssetUploader v-model="form.craft.video.poster" label="封面" />
        </div>
        <UiField label="视频说明"><UiInput v-model="form.craft.video.caption" /></UiField>
      </AdminSection>

      <AdminSection v-else-if="tab === 'space'" title="空间与热区" description="鸟瞰图与各展区热区坐标">
        <AssetUploader v-model="form.map.image" label="鸟瞰总览图" />
        <div v-for="section in form.sections" :key="section.id" class="a-card is-inner">
          <strong class="section-title">{{ section.numeral }} · {{ section.plaque || section.title }}</strong>
          <div class="grid-2">
            <UiField label="导航短名"><UiInput v-model="section.navLabel" /></UiField>
            <UiField label="牌匾"><UiInput v-model="section.plaque" /></UiField>
          </div>
          <AssetUploader v-model="section.scene.image" label="空间背景" />
          <p class="tip">点击画面放置热区，坐标相对整张空间图</p>
          <div class="region-stage scene-fit" @click="addSceneSpot(section, $event)">
            <AssetImage :src="section.scene.image" alt="" />
            <span
              v-for="spot in section.hotspots"
              :key="spot.id"
              class="zone"
              :style="{ left: spot.x + '%', top: spot.y + '%', width: spot.w + '%', height: spot.h + '%' }"
            />
          </div>
          <div v-for="(spot, index) in section.hotspots" :key="spot.id" class="a-card is-inner spot-card">
            <div class="item-head">
              <strong>热区 {{ index + 1 }}</strong>
              <button type="button" class="a-icon-btn is-danger" title="删除热区" aria-label="删除热区" @click="section.hotspots.splice(index, 1)">
                <Trash2 :size="14" aria-hidden="true" />
              </button>
            </div>
            <div class="grid-2">
              <UiField label="铭牌"><UiInput v-model="spot.label" /></UiField>
              <UiField label="打开面板">
                <UiInput kind="select" v-model="spot.panel">
                  <option value="history">历史档案</option>
                  <option value="craft">技艺档案</option>
                  <option value="patterns">纹样档案</option>
                  <option value="products">商品展柜</option>
                  <option value="interactive">互动礼遇</option>
                </UiInput>
              </UiField>
            </div>
            <UiField label="直达路径" hint="留空则打开上面选择的面板"><UiInput v-model="spot.to" placeholder="/hall/..." /></UiField>
            <AssetUploader v-model="spot.image" label="配图" />
            <UiField
              label="正文"
              hint="热区挂了「打开面板」时，前台点开显示整个展项面板（历史图廊、技艺步骤、纹样、商品、拼图问答），这里的配图和正文只是没有面板时的兜底，平时不显示；要改弹窗内容请去对应的历史/技艺/纹样/商品/互动配置"
            >
              <UiInput kind="textarea" v-model="spot.body" />
            </UiField>
            <div class="grid-4">
              <UiField label="X%"><UiInput v-model.number="spot.x" type="number" /></UiField>
              <UiField label="Y%"><UiInput v-model.number="spot.y" type="number" /></UiField>
              <UiField label="宽%"><UiInput v-model.number="spot.w" type="number" /></UiField>
              <UiField label="高%"><UiInput v-model.number="spot.h" type="number" /></UiField>
            </div>
          </div>
        </div>
      </AdminSection>

      <AdminStickyBar :hint="saved ? `上次保存：${saved}，切换标签不会丢失未保存修改` : '当前标签的修改会一并保存'">
        <UiButton @click="reset">重置</UiButton>
        <UiButton variant="primary" @click="save">保存展区内容</UiButton>
      </AdminStickyBar>
    </div>
  </div>
</template>

<style scoped>
.hotspot {
  position: absolute;
  width: 14px;
  height: 14px;
  margin: -7px 0 0 -7px;
  border-radius: 50%;
  border: 2px solid var(--a-gold);
  background: var(--ui-primary);
  box-shadow:
    inset 0 0 0 1px var(--ui-primary),
    0 0 0 1px var(--ui-surface),
    0 0 0 3px color-mix(in srgb, var(--a-gold) 55%, transparent),
    0 2px 8px color-mix(in srgb, var(--a-side-bg) 45%, transparent);
  cursor: pointer;
}
.tip { margin: 0; font-size: 12px; color: var(--ui-text-3); }
.section-title { font-size: 13.5px; color: var(--ui-text); }
.spot-card { background: var(--ui-surface); }
.compare-grid { align-items: start; }
</style>
