// Network first, so updates arrive; falls back to the saved copy offline.
const N = 'upbeat-1', FILES = ['./','style.css','app.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(N).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(N).then(x => x.put(e.request, c))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch:true }))); });
