import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { lookupQuote } from '../engine/costEngine.js'
import {
  ensureDb,
  findReferences,
  getDb,
  nextSerial,
  subscribePlatform,
  toPublicSnapshot,
  updateDb
} from '../engine/platformRepository.js'

function upsert(list, item) {
  const index = list.findIndex((row) => row.id === item.id)
  if (index >= 0) list.splice(index, 1, item)
  else list.push(item)
}

export const useProductStore = defineStore('product', () => {
  const db = ref(null)

  function sync() {
    db.value = getDb()
  }

  function init() {
    ensureDb()
    sync()
    subscribePlatform(sync)
  }

  const product = computed(() => db.value?.product || {})
  const publicSnapshot = computed(() => (db.value ? toPublicSnapshot(db.value) : null))
  const publicProduct = computed(() => publicSnapshot.value?.product || {})

  function save(kind, item) {
    updateDb((draft) => {
      if (!item.id) item.id = nextSerial(draft.product[kind], prefixOf(kind))
      upsert(draft.product[kind], item)
    })
  }

  function remove(kind, id) {
    const refs = findReferences(getDb(), singular(kind), id)
    if (refs.length) return { ok: false, refs }
    updateDb((draft) => {
      draft.product[kind] = draft.product[kind].filter((item) => item.id !== id)
    })
    return { ok: true, refs: [] }
  }

  function setGradeRules(gradeRules) {
    updateDb((draft) => {
      draft.product.gradeRules = gradeRules
    })
  }

  function quoteFor(comboId, quantities) {
    const combo = publicProduct.value.combos?.find((item) => item.id === comboId)
    if (!combo) return null
    return lookupQuote(publicProduct.value.quotes || [], combo, quantities)
  }

  return {
    db,
    product,
    publicSnapshot,
    publicProduct,
    init,
    sync,
    save,
    remove,
    setGradeRules,
    quoteFor
  }
})

function prefixOf(kind) {
  return {
    patterns: 'PAT',
    scraps: 'SCR',
    accessories: 'ACC',
    templates: 'TPL',
    combos: 'BOM',
    skus: 'SKU'
  }[kind]
}

function singular(kind) {
  return {
    patterns: 'pattern',
    scraps: 'scrap',
    accessories: 'accessory',
    templates: 'template',
    combos: 'combo',
    skus: 'sku'
  }[kind]
}
