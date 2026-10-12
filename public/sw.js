// tekgişe service worker. Its only job is notifications: show the ones the server pushes, and open the
// right page when one is tapped. It does not cache anything.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let message = { title: 'tekgişe', body: '', url: '/alarmlar' }
  try { message = { ...message, ...event.data.json() } }
  catch { /* a push without a readable body still gets a generic notification */ }
  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: message.tag,
    data: { url: message.url },
  }))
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
