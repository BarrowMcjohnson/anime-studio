/* Service worker: makes the studio installable and usable offline once loaded.
   - App shell (HTML/JS/CSS/vendor/icons): cached on install, network-first so updates arrive.
   - 3D models + thumbnails: cached the first time they are used (cache-first), they never change.
   - /api/*: never cached. */
const VERSION = 'v1';
const SHELL = `shell-${VERSION}`, ASSETS = `assets-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    const list = await (await fetch('shell-files.json', { cache: 'no-store' })).json().catch(() => ['./', 'index.html']);
    await Promise.all(list.map((u) => c.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== ASSETS) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const isAsset = /\/models\//.test(url.pathname);
  if (isAsset) {
    e.respondWith((async () => {
      const c = await caches.open(ASSETS); const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res;
    })());
  } else {
    e.respondWith((async () => {
      const c = await caches.open(SHELL);
      try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }
      catch { return (await c.match(req)) || (req.mode === 'navigate' ? await c.match('index.html') : Response.error()); }
    })());
  }
});
