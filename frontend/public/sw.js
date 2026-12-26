// Installable shell, network only. No account data, API responses or photos in Cache Storage.
self.addEventListener('install', () => {
  // Nothing is cached, so a new worker (e.g. new push handling) takes over at once.
  // Pages are not reloaded: unfinished forms stay as they are.
  self.skipWaiting()
})
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
})
self.addEventListener('fetch', () => {
  // Browser handles requests normally. Offline support is a separate feature.
})

// Web Push (2026-12-26): the server sends { title, body, url, tag }; nothing is stored here.
self.addEventListener('push', event => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { body: event.data?.text() } }
  event.waitUntil(self.registration.showNotification(data.title || 'Aftertaste', {
    body: data.body || 'Новое уведомление',
    tag: data.tag,
    icon: '/pwa/icon-192.png',
    badge: '/pwa/icon-192.png',
    lang: 'ru',
    data: { url: data.url || '/notifications' },
  }))
})

// A click opens the app on the notifications page: an open window is focused and told where
// to go (no reload, so an unfinished form survives); otherwise a new window is opened.
self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/notifications', self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = windows.find(client => new URL(client.url).origin === self.location.origin)
    if (open) {
      await open.focus()
      open.postMessage({ type: 'aftertaste:navigate', path: url.pathname })
      return
    }
    await self.clients.openWindow(url.href)
  })())
})
