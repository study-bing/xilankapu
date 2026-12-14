<script setup>
import { computed, ref, watch } from 'vue'
import AssetImage from '../../components/AssetImage.vue'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'

const exhibition = useExhibitionStore()
const craft = computed(() => exhibition.publicExhibition.craft || {})
const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'craft'))
const topicIndex = ref(0)
const stepIndex = ref(0)
const spot = ref(null)
const videoUrl = ref('')
const posterUrl = ref('')

const topic = computed(() => craft.value.topics?.[topicIndex.value])
watch(
  () => [craft.value.video?.src, craft.value.video?.poster],
  async ([src, poster]) => {
    videoUrl.value = src ? await resolveAssetUrl(src) : ''
    posterUrl.value = poster ? await resolveAssetUrl(poster) : ''
  },
  { immediate: true }
)
watch(topicIndex, () => {
  stepIndex.value = 0
})
</script>

<template>
  <article class="exhibit">
    <h1 class="exhibit-title">{{ section?.title || '织造技艺' }}</h1>
    <p class="lead">{{ craft.intro }}</p>
    <div class="weave-rule" />
    <div class="tool-row">
      <button
        v-for="(item, index) in craft.topics || []"
        :key="item.id"
        class="p-btn"
        :class="index === topicIndex ? 'p-btn-primary' : 'p-btn-ghost'"
        type="button"
        @click="topicIndex = index"
      >
        {{ item.title }}
      </button>
    </div>
    <p v-if="topic" class="lead">{{ topic.intro }}</p>
    <div v-if="topic" class="steps">
      <button
        v-for="(item, index) in topic.steps"
        :key="item.title"
        class="step"
        :style="index === stepIndex ? 'border-color:#8F3049' : ''"
        type="button"
        @click="stepIndex = index"
      >
        <b>{{ item.title }}</b>
        {{ item.body }}
      </button>
    </div>

    <h2 class="panel-title" style="margin-top: 36px">织机上的位置</h2>
    <div class="weave-rule" />
    <div v-if="craft.loom" class="loom">
      <AssetImage :src="craft.loom.image" alt="织机" />
      <button
        v-for="(item, index) in craft.loom.hotspots || []"
        :key="item.id"
        class="hotspot"
        type="button"
        :style="{ left: item.x + '%', top: item.y + '%' }"
        @click="spot = item"
      >
        {{ index + 1 }}
      </button>
    </div>
    <div v-if="spot" class="hot-card">
      <strong>{{ spot.title }}</strong>
      <p>{{ spot.body }}</p>
    </div>

    <h2 class="panel-title" style="margin-top: 36px">手工与机织</h2>
    <div class="weave-rule" />
    <div v-if="craft.compare" class="compare">
      <article class="mat-card">
        <AssetImage :src="craft.compare.handImage" :alt="craft.compare.handTitle" />
        <div class="mat-body"><h3>{{ craft.compare.handTitle }}</h3><p>{{ craft.compare.handBody }}</p></div>
      </article>
      <article class="mat-card">
        <AssetImage :src="craft.compare.machineImage" :alt="craft.compare.machineTitle" />
        <div class="mat-body"><h3>{{ craft.compare.machineTitle }}</h3><p>{{ craft.compare.machineBody }}</p></div>
      </article>
    </div>

    <h2 class="panel-title" style="margin-top: 36px">看一段接续</h2>
    <div class="weave-rule" />
    <div v-if="craft.video?.enabled && videoUrl" class="video-box">
      <video :src="videoUrl" :poster="posterUrl" controls playsinline />
    </div>
    <p v-else class="lead">视频暂未开放，可先顺着上面的步骤看挑织如何完成。</p>
    <p v-if="craft.video?.caption" class="lead">{{ craft.video.caption }}</p>
  </article>
</template>
