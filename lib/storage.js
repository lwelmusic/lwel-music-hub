import { supabase } from './supabase'

// One place that decides where each bucket lives.
// Buckets listed in NEXT_PUBLIC_R2_BUCKETS (for example "covers,avatars,audio") are stored on Cloudflare R2.
// Every other bucket stays on Supabase Storage, exactly as before. Leave the setting empty to change nothing.
const R2_BUCKETS = (process.env.NEXT_PUBLIC_R2_BUCKETS || '').split(',').map((s) => s.trim()).filter(Boolean)
// Public addresses of the two public R2 buckets (covers and avatars), e.g. https://covers.lwelmusic.com
const PUBLIC_URL = {
  covers: (process.env.NEXT_PUBLIC_R2_COVERS_URL || '').replace(/\/+$/, ''),
  avatars: (process.env.NEXT_PUBLIC_R2_AVATARS_URL || '').replace(/\/+$/, '')
}

export const onR2 = (bucket) => R2_BUCKETS.includes(bucket)

async function authHeaders() {
  const { data: { session } } = await supabase.auth.getSession()
  const h = { 'Content-Type': 'application/json' }
  if (session?.access_token) h.Authorization = 'Bearer ' + session.access_token
  return h
}

async function call(body) {
  const res = await fetch('/api/storage', { method: 'POST', headers: await authHeaders(), body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'Storage request failed (' + res.status + ')')
  return json
}

// Sends a file straight to R2 using a short-lived link from our own server (with progress and retries).
export async function r2Put(bucket, key, file, contentType, onProgress) {
  const { url } = await call({ action: 'put', bucket, key, contentType, size: file.size })
  await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('PUT', url)
    x.setRequestHeader('Content-Type', contentType)
    x.upload.onprogress = (e) => { if (onProgress && e.lengthComputable) onProgress(Math.max(1, Math.round((e.loaded / e.total) * 100))) }
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error('Upload failed (' + x.status + ')')))
    x.onerror = () => reject(new Error('Failed to upload: network error'))
    x.ontimeout = () => reject(new Error('Failed to upload: timeout'))
    x.send(file)
  })
  if (onProgress) onProgress(100)
}

// Same shape as supabase.storage.from(bucket), so the rest of the site does not need to change.
export const storage = {
  from(bucket) {
    const sb = supabase.storage.from(bucket)
    if (!onR2(bucket)) return sb
    return {
      getPublicUrl(key) {
        return { data: { publicUrl: PUBLIC_URL[bucket] + '/' + key.split('/').map(encodeURIComponent).join('/') } }
      },
      async upload(key, file, opts = {}) {
        try { await r2Put(bucket, key, file, opts.contentType || file.type || 'application/octet-stream'); return { data: { path: key }, error: null } }
        catch (error) { return { data: null, error } }
      },
      async createSignedUrl(key, seconds, opts = {}) {
        try {
          const { url } = await call({ action: 'get', bucket, key, seconds, download: opts.download || null })
          return { data: { signedUrl: url }, error: null }
        } catch (error) { return { data: null, error } }
      },
      async remove(keys) {
        try { await call({ action: 'delete', bucket, keys }); return { data: keys, error: null } }
        catch (error) { return { data: null, error } }
      },
      async list(prefix) {
        try { const { files } = await call({ action: 'list', bucket, prefix }); return { data: files, error: null } }
        catch (error) { return { data: null, error } }
      }
    }
  }
}
