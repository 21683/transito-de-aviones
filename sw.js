const CACHE_NAME = 'astro-suite-v146';
const ASSETS = ['./', './index.html', './aviones.html', './rayos.html', './ocultaciones.html', './satelites.html', './ios-sensors.js', './manifest.json', './icon.svg'];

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

async function injectIOSSensors(response) {
  const ct = response.headers.get('content-type') || '';
  if (!ct.includes('text/html')) return response;
  const html = await response.text();
  const tag = '<script src="./ios-sensors.js"></script>';
  if (html.includes('ios-sensors.js')) {
    return new Response(html, { status: response.status, statusText: response.statusText, headers: response.headers });
  }
  const patched = html.includes('</body>') ? html.replace('</body>', tag + '</body>') : (html + tag);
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
        return injectIOSSensors(res);
      })
      .catch(async () => {
        const cached = await caches.match(e.request);
        return cached ? injectIOSSensors(cached) : cached;
      })
  );
});
