const CACHE = 'mj-v20261222-yellow3';
const SHELL = ['./', 'index.html', 'favicon.png', 'lab/lab.css?v=20261220-ux', 'lab/works.js?v=20261222g', 'pulse-tiles.html', 'aurora.html', 'manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(SHELL.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 不快取跨網域（API、字型、CDN）
  const relativePath = url.pathname.slice(new URL('./', self.registration.scope).pathname.length);
  // 音訊播放器會分段請求，讓瀏覽器直接處理 Range 與 206 部分內容。
  if (relativePath.startsWith('lab/audio/yellow-street.')) return;
  // Terrain has its own bounded loader and versioned datasets. A second,
  // unbounded SW cache can retain old shaders or bypass loader fault handling.
  // Let these requests use the browser's normal HTTP cache instead.
  if (/^(?:data\/(?:taiwan|taroko)\/|lab\/flyover\/)/.test(relativePath)) return;
  const isHTML = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isHTML || url.pathname === new URL('lab/works.js', self.registration.scope).pathname) {
    // network-first：線上永遠拿最新，離線才用快取
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match(req)) || (isHTML && await cache.match('index.html')) || Response.error();
      })
    );
    return;
  }
  // stale-while-revalidate
  e.respondWith(
    caches.open(CACHE).then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok) c.put(req, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    }))
  );
});
