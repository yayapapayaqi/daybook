// The build fills in VERSION and FILES (see vite.config.ts).
const VERSION = '__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    // Newest page when online, saved page when not.
    e.respondWith(fetch(e.request).catch(() => caches.match('/')))
    return
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit ?? fetch(e.request)))
})
self.addEventListener('push', (e) => {
  e.waitUntil(self.registration.showNotification('Tonight’s sleeve is empty', {
    body: 'One song, one feeling, one line. About a minute.', tag: 'daily', icon: '/icon-192.png',
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (open) => {
    if (!open[0]) return self.clients.openWindow('/')
    await open[0].focus()
    return open[0].navigate('/#/day').catch(() => {})
  }))
})
