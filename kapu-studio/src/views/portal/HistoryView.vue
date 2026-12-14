<script setup>
import { computed, ref } from 'vue'
import AssetImage from '../../components/AssetImage.vue'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'

const exhibition = useExhibitionStore()
const active = ref(null)
const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'history'))
const items = computed(() =>
  (exhibition.publicExhibition.historyItems || [])
    .filter((item) => item.enabled !== false)
    .slice()
    .sort((a, b) => a.sort - b.sort)
)
</script>

<template>
  <article class="exhibit">
    <h1 class="exhibit-title">{{ section?.title || '历史文化' }}</h1>
    <p class="lead">{{ section?.intro }}</p>
    <div class="weave-rule" />
    <div class="timeline">
      <article v-for="item in items" :key="item.id" class="tl-item" :class="{ milestone: item.milestone }">
        <button type="button" style="padding: 0; border: 0; background: none" @click="active = item">
          <AssetImage :src="item.image" :alt="item.title" />
        </button>
        <div>
          <p v-if="item.year" class="price">{{ item.year }}</p>
          <h3>{{ item.title }}</h3>
          <p>{{ item.body }}</p>
        </div>
      </article>
    </div>
    <div v-if="active" class="detail-mask" @click.self="active = null">
      <div class="lightbox">
        <AssetImage :src="active.image" :alt="active.title" />
        <div class="soft-card" style="padding: 16px; margin-top: 10px">
          <h3 class="panel-title">{{ active.title }}</h3>
          <p>{{ active.body }}</p>
          <p style="color: var(--p-text-3)">{{ active.source }}</p>
          <button class="p-btn p-btn-ghost" type="button" @click="active = null">关闭</button>
        </div>
      </div>
    </div>
  </article>
</template>
