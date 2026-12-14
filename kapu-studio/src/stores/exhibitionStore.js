import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  ensureDb,
  findValueUsage,
  getDb,
  nextSerial,
  subscribePlatform,
  toPublicSnapshot,
  updateDb
} from '../engine/platformRepository.js'

export const useExhibitionStore = defineStore('exhibition', () => {
  const db = ref(null)

  function sync() {
    db.value = getDb()
  }

  function init() {
    ensureDb()
    sync()
    subscribePlatform(sync)
  }

  const exhibition = computed(() => db.value?.exhibition || {})
  const publicExhibition = computed(() => (db.value ? toPublicSnapshot(db.value).exhibition : {}))

  function patch(mutator) {
    updateDb((draft) => mutator(draft.exhibition, draft))
  }

  function saveUpload(record) {
    patch((exhibition) => {
      if (!record.id) record.id = nextSerial(exhibition.uploads, 'UPL')
      const index = exhibition.uploads.findIndex((item) => item.id === record.id)
      if (index >= 0) exhibition.uploads.splice(index, 1, record)
      else exhibition.uploads.unshift(record)
    })
  }

  function removeUpload(id) {
    const current = getDb()
    const record = current.exhibition.uploads.find((item) => item.id === id)
    if (!record) return { ok: false, refs: [] }
    const refs = findValueUsage(current, record.ref)
    if (refs.length) return { ok: false, refs }
    patch((exhibition) => {
      exhibition.uploads = exhibition.uploads.filter((item) => item.id !== id)
    })
    return { ok: true, refs: [], ref: record.ref }
  }

  return { db, exhibition, publicExhibition, init, sync, patch, saveUpload, removeUpload }
})
