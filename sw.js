const CACHE_NAME = 'astro-suite-v192';
const ASSETS = ['./', './index.html', './boletin.html', './aviones.html', './rayos.html', './ocultaciones.html', './satelites.html', './astro-fix.js', './manifest.json', './icon.svg'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

async function injectAstroFix(response) {
  const ct = response.headers.get('content-type') || '';
  if (!ct.includes('text/html')) return response;
  const html = await response.text();
  const tag = '<script src="./astro-fix.js"></script>';
  if (html.includes('astro-fix.js')) {
    return new Response(html, { status: response.status, statusText: response.statusText, headers: response.headers });
  }
  const patched = html.includes('</head>') ? html.replace('</head>', tag + '</head>') : (tag + html);
  return new Response(patched, { status: response.status, statusText: response.statusText, headers: response.headers });
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(async (res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
        return injectAstroFix(res);
      })
      .catch(async () => {
        const cached = await caches.match(e.request);
        return cached ? injectAstroFix(cached) : cached;
      })
  );
});
