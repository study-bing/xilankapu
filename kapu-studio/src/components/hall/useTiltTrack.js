import { onBeforeUnmount, onMounted, ref } from 'vue'
import { sound } from '../../engine/soundEngine.js'

/**
 * 3D 倾斜图廊：按每张图离轨道中心的距离算 --d（0 居中、2 最远），由 CSS 决定倾角、亮度与缩放。
 * 历史图廊与寓意长卷共用。items 传 computed，轨道内第 n 个子元素对应 items[n]。
 */
export function useTiltTrack(items) {
  const track = ref(null)
  const activeIndex = ref(0)
  const tilt = ref([])
  let raf = 0

  function measure() {
    const el = track.value
    if (!el) return
    const center = el.scrollLeft + el.clientWidth / 2
    let nearest = 0
    let best = Number.POSITIVE_INFINITY
    tilt.value = items.value.map((_, index) => {
      const node = el.children[index]
      if (!node) return 2
      const distance = Math.abs(node.offsetLeft + node.offsetWidth / 2 - center)
      if (distance < best) {
        best = distance
        nearest = index
      }
      return Math.min(2, distance / (node.offsetWidth + 18))
    })
    activeIndex.value = nearest
  }

  function onScroll() {
    window.cancelAnimationFrame(raf)
    raf = window.requestAnimationFrame(measure)
  }

  function scrollTo(index) {
    const el = track.value
    const node = el?.children[index]
    if (!el || !node) return
    el.scrollTo({ left: node.offsetLeft - el.clientWidth / 2 + node.offsetWidth / 2, behavior: 'smooth' })
    sound.playHover()
  }

  function go(delta) {
    const total = items.value.length
    if (!total) return
    scrollTo((activeIndex.value + delta + total) % total)
  }

  onMounted(() => {
    measure()
    track.value?.addEventListener('scroll', onScroll, { passive: true })
  })
  onBeforeUnmount(() => {
    window.cancelAnimationFrame(raf)
    track.value?.removeEventListener('scroll', onScroll)
  })

  return { track, tilt, activeIndex, measure, scrollTo, go }
}
