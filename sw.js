const CACHE = 'kitchen-v6';
const SHELL = ['./', './index.html', './kitchen-rules.mjs', './kitchen-access.mjs', './kitchen-account.mjs', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable.png', './apple-touch-icon.png'];
const shellURLs = new Set(SHELL.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => /^kitchen-v\d+$/.test(key) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || (!shellURLs.has(url.origin + url.pathname) && url.hostname !== 'esm.sh')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE).catch(() => null);
    let response;
    try {
      response = await fetch(request);
      if (response.ok || response.type === 'opaque') {
        if (cache && (url.origin !== location.origin || !url.search)) await cache.put(request, response.clone()).catch(() => {});
        return response;
      }
      if (response.status < 500 && response.status !== 429) return response;
    } catch {}
    const cached = cache && (await cache.match(request) ||
      (request.mode === 'navigate' && await cache.match('./index.html')));
    return cached || response || Response.error();
  })());
});
