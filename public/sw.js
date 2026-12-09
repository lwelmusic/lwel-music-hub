// LWEL Music Hub service worker
// Keeps a copy of the app's pages and files after a first successful visit, so the app can still open
// when a network cannot look up the website's address. It never stores songs, accounts or other data.
const VERSION = 'lwel-v2'
const SHELL = ['/', '/logo.jpg', '/icon-192.png', '/icon-512.png']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  )
})

async function networkFirst(req) {
  const cache = await caches.open(VERSION)
  try {
    const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 7000))])
    if (res && res.ok && res.type === 'basic') cache.put(req, res.clone())
    return res
  } catch (err) {
    const hit = await cache.match(req)
    if (hit) return hit
    if (req.mode === 'navigate') {
      const home = await cache.match('/')
      if (home) return home
    }
    throw err
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(VERSION)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res && res.ok && res.type === 'basic') cache.put(req, res.clone())
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return          // songs, accounts and storage are never cached
  if (url.pathname.startsWith('/api/')) return
  if (url.searchParams.has('_rsc')) return                  // Next.js navigation data
  if (req.mode === 'navigate') return e.respondWith(networkFirst(req))
  if (url.pathname.startsWith('/_next/static/') || /\.(png|jpe?g|svg|ico|woff2?)$/.test(url.pathname)) return e.respondWith(cacheFirst(req))
  e.respondWith(networkFirst(req))
})
