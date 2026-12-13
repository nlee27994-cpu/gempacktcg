// Vendor card scans (front and back photos), kept in the browser's IndexedDB because they are
// too big for localStorage. Photos are shrunk to a 900px tall JPEG before saving.
import { useEffect, useState } from 'react'

const DB = 'gempack-scans'
const STORE = 'scans'

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run(mode, fn) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(req?.result)
    tx.onerror = () => reject(tx.error)
  })
}

const listeners = new Set()
export const getScan = (key) => run('readonly', (s) => s.get(key)).catch(() => undefined)
export const putScan = async (key, dataUrl) => {
  await run('readwrite', (s) => s.put(dataUrl, key))
  listeners.forEach((l) => l(key))
}
export const deleteScan = async (key) => {
  await run('readwrite', (s) => s.delete(key)).catch(() => {})
  listeners.forEach((l) => l(key))
}

// The saved image for a key (or null), kept up to date when it changes
export function useScan(key) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!key) return setUrl(null)
    let live = true
    const load = () => getScan(key).then((v) => live && setUrl(v ?? null))
    load()
    const onChange = (k) => k === key && load()
    listeners.add(onChange)
    return () => {
      live = false
      listeners.delete(onChange)
    }
  }, [key])
  return url
}

// Reads an image file and returns a smaller JPEG data URL, cropped to card shape (5:7)
export function fileToScan(file, height = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const src = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(src)
      const w = Math.round((height * 5) / 7)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = height
      // Centre-crop to 5:7 so every scan fits the card shape
      const ratio = w / height
      let sw = img.width
      let sh = img.height
      if (sw / sh > ratio) sw = sh * ratio
      else sh = sw / ratio
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, height)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => {
      URL.revokeObjectURL(src)
      reject(new Error('That file is not an image we can read.'))
    }
    img.src = src
  })
}
