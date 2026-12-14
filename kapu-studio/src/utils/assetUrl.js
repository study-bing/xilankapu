import { objectUrlFor } from '../engine/mediaStore.js'

export function publicPath(ref) {
  if (!ref) return ''
  if (/^(blob:|data:|https?:|asset:)/.test(ref)) return ref
  const base = import.meta.env?.BASE_URL || './'
  return `${base}${String(ref).replace(/^\//, '')}`
}

export async function resolveAssetUrl(ref) {
  if (!ref) return ''
  if (String(ref).startsWith('asset://')) return objectUrlFor(ref)
  return publicPath(ref)
}
