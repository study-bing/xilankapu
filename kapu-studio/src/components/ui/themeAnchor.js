import { onMounted, ref } from 'vue'

export function useThemeAnchor() {
  const anchor = ref(null)
  const theme = ref('studio')

  function syncTheme() {
    const node = anchor.value?.parentElement
    theme.value = node?.closest('[data-theme]')?.getAttribute('data-theme') || 'studio'
  }

  onMounted(syncTheme)
  return { anchor, theme, syncTheme }
}
