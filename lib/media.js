import { supabase, SUPABASE_URL, SUPABASE_KEY } from './supabase'
import { storage, onR2, r2Put } from './storage'

// Shared helpers for pictures and audio files
export async function toSquareJpeg(file, size = 600) {
  const bmp = await createImageBitmap(file)
  const s = Math.min(bmp.width, bmp.height)
  const c = document.createElement('canvas')
  c.width = c.height = size
  c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size)
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85))
}

export function checkAudio(file) {
  return new Promise((resolve, reject) => {
    const a = new Audio()
    const url = URL.createObjectURL(file)
    const fail = (m) => { clearTimeout(t); URL.revokeObjectURL(url); reject(new Error(m)) }
    const t = setTimeout(() => fail('This file could not be read as audio.'), 10000)
    a.onloadedmetadata = () => {
      clearTimeout(t); URL.revokeObjectURL(url)
      if (isFinite(a.duration) && a.duration >= 10) resolve()
      else reject(new Error('The audio is too short or damaged.'))
    }
    a.onerror = () => fail('This file could not be read as audio.')
    a.src = url
  })
}

const NETWORK = /failed to fetch|networkerror|network request failed|load failed|timeout|timed out|aborted|failed to upload|tus:|offline/i

// Turns technical network errors into something a person can act on
export function friendlyError(x) {
  const m = String((x && x.message) || x || '')
  if (NETWORK.test(m)) return 'Your connection dropped while the file was being sent. Please check your internet connection and try again. A stronger Wi-Fi or mobile signal helps, and a smaller MP3 uploads faster.'
  return m || 'Something went wrong. Please try again.'
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Sends a file to storage. Small files retry on a weak connection; larger files use
// resumable chunks (6 MB at a time) so a dropped connection continues instead of starting again.
export async function uploadFile(bucket, key, file, contentType, onProgress) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You are offline. Please connect to the internet and try again.')
  if (onProgress) onProgress(1)
  if (onR2(bucket)) {
    // Cloudflare R2: one direct upload (files are at most 20 MB), retried on a weak connection.
    for (let attempt = 0; attempt < 4; attempt++) {
      try { await r2Put(bucket, key, file, contentType, onProgress); return }
      catch (e) {
        if (!NETWORK.test(String(e.message || '')) || attempt === 3) throw e
        await sleep(1500 * (attempt + 1))
      }
    }
    return
  }
  if (file.size <= 5 * 1024 * 1024) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { error } = await storage.from(bucket).upload(key, file, { contentType })
      if (!error) { if (onProgress) onProgress(100); return }
      const m = String(error.message || '')
      if (attempt > 0 && /already exists|duplicate/i.test(m)) { if (onProgress) onProgress(100); return } // an earlier try did arrive
      if (!NETWORK.test(m) || attempt === 3) throw error
      await sleep(1500 * (attempt + 1))
    }
    return
  }
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again, then retry the upload.')
  const tus = await import('tus-js-client')
  await new Promise((resolve, reject) => {
    const up = new tus.Upload(file, {
      endpoint: SUPABASE_URL + '/storage/v1/upload/resumable',
      retryDelays: [0, 3000, 5000, 10000, 20000, 30000],
      headers: { authorization: 'Bearer ' + session.access_token, apikey: SUPABASE_KEY },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      storeFingerprintForResuming: false,
      chunkSize: 6 * 1024 * 1024,
      metadata: { bucketName: bucket, objectName: key, contentType, cacheControl: '3600' },
      onError: reject,
      onProgress: (sent, total) => { if (onProgress) onProgress(Math.max(1, Math.round((sent / total) * 100))) },
      onSuccess: () => resolve()
    })
    up.start()
  })
  if (onProgress) onProgress(100)
}
