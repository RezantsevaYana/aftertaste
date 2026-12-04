// Installable shell, network only. No account data, API responses or photos in Cache Storage.
self.addEventListener('install', () => {
  // Updates activate after existing application windows close; no forced reload of forms.
})
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
})
self.addEventListener('fetch', () => {
  // Browser handles requests normally. Offline support is a separate feature.
})
