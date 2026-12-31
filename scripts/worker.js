// Leave new workers waiting until every tab using the old release closes.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('hansa-') && name !== cacheName) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const key = request.mode === 'navigate' ? 'index.html' : request
  // The cache only contains this release's static, same-origin files. A module
  // request can send a different Origin header from the install-time fetch.
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(key, { ignoreVary: true })) ?? fetch(request)))
})
