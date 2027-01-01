// Permite jugar sin conexión. Las páginas se piden primero a la red; los recursos con huella, a la caché.
// La compilación sustituye esta marca: cada versión publicada estrena caché y borra la anterior.
const CACHE = 'hierro-y-ceniza-__VERSION__'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  const guardar = (r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(e.request, c))) } return r }
  if (e.request.mode === 'navigate' || !/\/(assets|arte|descodifica)\//.test(u.pathname)) e.respondWith(fetch(e.request).then(guardar).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./'))))
  else e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then(guardar)))
})
