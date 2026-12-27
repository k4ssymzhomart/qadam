// public/sw.js — served at /sw.js, scope '/'. Bump VERSION whenever precached files change.
const VERSION = 'qdm-v4', SHELL = `${VERSION}-shell`, STATIC = `${VERSION}-static`
const OFFLINE = '/offline.html'
const PRECACHE = [OFFLINE, '/icons/icon-192.png', '/icons/icon-512.png', '/brand/qadam-mark.svg',
  '/brand/qadam-reps-tile.svg', '/art/cloud.webp',   // + docs/02 §3.1: the offline page's tile and art
  '/art/document.webp', '/art/envelope.webp', '/art/hourglass.webp', '/art/trash.webp']   // + of the questions (P4-S5)

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!k.startsWith(VERSION)) await caches.delete(k)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return                       // Supabase, Google, Telegram: untouched
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return
  if (req.headers.has('RSC') || url.searchParams.has('_rsc')) return    // per-user RSC payloads: never cache
  if (req.mode === 'navigate') {                                        // network only, offline fallback
    e.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE)) || Response.error()))
    return
  }
  if (/^\/(_next\/static|icons|art|brand|vendor)\//.test(url.pathname)) { // immutable or versioned: cache first
    e.respondWith((async () => {                                        // every cache: SHELL holds the offline art
      const hit = await caches.match(req); if (hit) return hit
      const res = await fetch(req); if (res.ok) (await caches.open(STATIC)).put(req, res.clone()); return res
    })())
  }
})
