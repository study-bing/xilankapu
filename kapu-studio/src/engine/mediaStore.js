/**
 * 上传文件进 IndexedDB。图片先压到最长边 1280、WebP 0.85。
 * 引用形式：asset://<id>
 */

const DB_NAME = 'xilan_media'
const STORE = 'files'
const urlCache = new Map()

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function withStore(mode, run) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode)
        const store = tx.objectStore(STORE)
        let value
        const request = run(store)
        request.onsuccess = () => {
          value = request.result
        }
        request.onerror = () => reject(request.error)
        tx.oncomplete = () => {
          db.close()
          resolve(value)
        }
        tx.onerror = () => {
          db.close()
          reject(tx.error)
        }
        tx.onabort = () => {
          db.close()
          reject(tx.error || new Error('indexedDB abort'))
        }
      })
  )
}

export function createMediaId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `m_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

export async function compressImage(file, maxEdge = 1280, quality = 0.85) {
  if (!file || !String(file.type || '').startsWith('image/')) return file
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()
  const blob = await new Promise((resolve) => {
    canvas.toBlob((value) => resolve(value), 'image/webp', quality)
  })
  if (blob) return blob
  return new Promise((resolve) => {
    canvas.toBlob((value) => resolve(value || file), 'image/jpeg', quality)
  })
}

export async function saveMediaBlob(blob, id = createMediaId()) {
  await withStore('readwrite', (store) => store.put(blob, id))
  return `asset://${id}`
}

export async function saveMediaFile(file) {
  const blob = await compressImage(file)
  const typed = blob.type ? blob : new Blob([blob], { type: file.type || 'application/octet-stream' })
  return saveMediaBlob(typed)
}

export async function readMediaBlob(ref) {
  const id = String(ref || '').replace(/^asset:\/\//, '')
  if (!id) return null
  return withStore('readonly', (store) => store.get(id))
}

export async function deleteMediaBlob(ref) {
  const id = String(ref || '').replace(/^asset:\/\//, '')
  const cached = urlCache.get(id)
  if (cached) {
    URL.revokeObjectURL(cached)
    urlCache.delete(id)
  }
  if (!id) return
  await withStore('readwrite', (store) => store.delete(id))
}

export async function objectUrlFor(ref) {
  const id = String(ref || '').replace(/^asset:\/\//, '')
  if (!id) return ''
  if (urlCache.has(id)) return urlCache.get(id)
  const blob = await readMediaBlob(id)
  if (!blob) return ''
  const url = URL.createObjectURL(blob)
  urlCache.set(id, url)
  return url
}

export function releaseObjectUrl(ref) {
  const id = String(ref || '').replace(/^asset:\/\//, '')
  const cached = urlCache.get(id)
  if (!cached) return
  URL.revokeObjectURL(cached)
  urlCache.delete(id)
}
