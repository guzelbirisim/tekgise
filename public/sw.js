// tekgişe service worker. It shows the notifications the server pushes, opens the right page when one is
// tapped, and keeps the pages and data you have already seen so the app still opens without a connection.

const VERSION = 'v2'
const STATIC = `static-${VERSION}` // build files and fonts: their addresses change when their content does
const PAGES = `pages-${VERSION}` // pages and API answers, always fetched fresh and kept only as a fallback
const PAGE_LIMIT = 120
const STATIC_LIMIT = 400 // old builds' files pile up otherwise
// Kept for the offline page and the tab; changing one of them needs a new VERSION to reach installed apps.
const ICONS = ['/favicon.svg', '/favicon.ico', '/icon-192.png']

self.addEventListener('install', event => event.waitUntil((async () => {
  // The start page is kept from the first visit, so the app opens offline even before anything else was seen.
  const cache = await caches.open(PAGES)
  await cache.add(new Request('/', { cache: 'reload' })).catch(() => {})
  await (await caches.open(STATIC)).addAll(ICONS).catch(() => {})
  await self.skipWaiting()
})()))

self.addEventListener('activate', event => event.waitUntil((async () => {
  const keep = [STATIC, PAGES]
  for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key)
  await self.clients.claim()
})()))

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') return event.respondWith(cacheFirst(request, STATIC))
  if (url.origin !== self.location.origin) return
  // Calendar files and the notification key are never worth showing stale.
  if (url.pathname.startsWith('/takvim/') || url.pathname.startsWith('/api/push')) return
  // latest.json tells the app a new version is out, so it has to come from the network like a page.
  if (url.pathname === '/_nuxt/builds/latest.json') return event.respondWith(networkFirst(request, false))
  if (ICONS.includes(url.pathname) || url.pathname.startsWith('/_nuxt/') || url.pathname.startsWith('/api/_nuxt_icon/')) return event.respondWith(cacheFirst(request, STATIC))
  if (request.mode === 'navigate') return event.respondWith(networkFirst(request, true))
  if (url.pathname.startsWith('/api/')) return event.respondWith(networkFirst(request, false))
})

async function cacheFirst(request, name) {
  const cache = await caches.open(name)
  const hit = await cache.match(request)
  if (hit) return hit
  const response = await fetch(request)
  if (response.ok || response.type === 'opaque') { await cache.put(request, response.clone()); trim(cache, STATIC_LIMIT) }
  return response
}

async function networkFirst(request, page) {
  const cache = await caches.open(PAGES)
  try {
    const response = await fetch(request)
    if (response.ok) { await cache.put(request, response.clone()); trim(cache, PAGE_LIMIT) }
    return response
  }
  catch {
    const hit = await cache.match(request, { ignoreVary: true })
    if (hit) return hit
    if (!page) return Response.json({ message: 'Çevrimdışı' }, { status: 503 })
    return offlinePage()
  }
}

// Oldest entries go first once a cache holds more than its limit.
async function trim(cache, limit) {
  const keys = await cache.keys()
  for (const key of keys.slice(0, Math.max(0, keys.length - limit))) await cache.delete(key)
}

// Shown for a page that was never opened before while there is no connection.
function offlinePage() {
  return new Response(`<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#17132b">
<title>Çevrimdışı · tekgişe</title>
<style>
html{color-scheme:dark;background:#17132b;color:#f4ead2;font:16px/1.45 'Instrument Sans',system-ui,sans-serif}
body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;box-sizing:border-box;text-align:center}
img{width:72px;height:72px;margin:0 auto 18px}h1{font-size:1.5rem;margin:0 0 8px}p{margin:0 auto;color:#a9a2c9;max-width:34ch}
.row{display:flex;gap:10px;justify-content:center;margin-top:22px}
a,button{font:inherit;min-height:44px;padding:0 18px;border-radius:999px;border:1px solid #332b5c;background:#211b3f;color:#f4ead2;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none}
button{background:#f4ead2;border-color:#f4ead2;color:#1b1633;font-weight:600}
</style></head><body><main>
<img src="/favicon.svg" alt=""><h1>Bağlantı yok</h1>
<p>Bu sayfa daha önce açılmadığı için çevrimdışı gösterilemiyor. Daha önce gezdiğin sayfalar açılabilir.</p>
<div class="row"><button onclick="location.reload()">Tekrar dene</button><a href="/">Ana sayfa</a></div>
</main><script>addEventListener('online',()=>location.reload())</script></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

self.addEventListener('push', (event) => {
  let message = { title: 'tekgişe', body: '', url: '/alarmlar' }
  try { message = { ...message, ...event.data.json() } }
  catch { /* a push without a readable body still gets a generic notification */ }
  event.waitUntil(Promise.all([
    self.registration.showNotification(message.title, {
      body: message.body,
      icon: '/icon-192.png',
      badge: '/icon-badge.png',
      tag: message.tag,
      data: { url: message.url },
    }),
    // A dot on the home-screen icon until the app is opened; the app then sets the real count.
    self.navigator.setAppBadge?.().catch(() => {}),
  ]))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil((async () => {
    // Reuse a tab that already has the site open instead of piling up new ones.
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = tabs.find(tab => new URL(tab.url).origin === self.location.origin)
    if (open) { await open.navigate(url).catch(() => {}); return open.focus() }
    return self.clients.openWindow(url)
  })())
})
