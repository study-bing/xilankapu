<script setup>
/**
 * 暗金展柜框：双层鎏金细框 + 四角西兰卡普回纹角标 + 顶部聚光灯晕。
 * 后续所有弹窗、3D 展台、珍品卡都套这一层，保证「走近玻璃展柜」的质感统一。
 * 只负责外框与光，不带内边距和布局，尺寸交给使用方。
 */
defineProps({
  /** 根节点标签：需要语义化或参与网格布局时改 */
  as: { type: String, default: 'div' },
  /** 黑曜石毛玻璃底（弹窗、浮卡用；纯展台底座可关） */
  glass: { type: Boolean, default: true },
  /** 顶部聚光灯锥 */
  spot: { type: Boolean, default: true },
  /** 四角回纹角标 */
  corners: { type: Boolean, default: true },
  /** 内层细金线；内容贴边铺满时关掉，避免压住图 */
  inner: { type: Boolean, default: true }
})

const CORNERS = ['tl', 'tr', 'bl', 'br']
</script>

<template>
  <component
    :is="as"
    class="museum-frame"
    :class="{ 'museum-glass': glass, 'has-inner': inner }"
  >
    <span v-if="spot" class="museum-frame-spot" aria-hidden="true" />
    <template v-if="corners">
      <span
        v-for="pos in CORNERS"
        :key="pos"
        class="museum-corner"
        :class="`is-${pos}`"
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="square">
          <path d="M1 39V1H39" />
          <path d="M7 33V7H33" opacity="0.55" />
          <path d="M13 27V13H27V21H19" />
          <path d="M4 2.4 5.6 4 4 5.6 2.4 4Z" fill="currentColor" stroke="none" />
        </svg>
      </span>
    </template>
    <slot />
  </component>
</template>

<style scoped>
.museum-frame {
  position: relative;
  border-radius: var(--m-radius, 14px);
  border: 1px solid var(--m-gold-line);
}
.museum-frame.has-inner::before {
  content: "";
  position: absolute;
  inset: 6px;
  border: 1px solid rgba(217, 178, 111, 0.14);
  border-radius: calc(var(--m-radius, 14px) - 6px);
  pointer-events: none;
}
.museum-frame-spot {
  position: absolute;
  inset: 0 0 auto;
  height: 46%;
  border-radius: inherit;
  background: var(--m-spot);
  pointer-events: none;
}
.museum-corner {
  position: absolute;
  width: 34px;
  height: 34px;
  color: var(--m-gold);
  opacity: 0.85;
  pointer-events: none;
}
.museum-corner svg {
  display: block;
  width: 100%;
  height: 100%;
}
.museum-corner.is-tl { top: 8px; left: 8px; }
.museum-corner.is-tr { top: 8px; right: 8px; transform: scaleX(-1); }
.museum-corner.is-bl { bottom: 8px; left: 8px; transform: scaleY(-1); }
.museum-corner.is-br { bottom: 8px; right: 8px; transform: scale(-1, -1); }
</style>
