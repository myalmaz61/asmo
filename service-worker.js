/* ============================================================
   service-worker.js — V47
   CACHE_NAME = 'moqt-otchet-v47'

   V47 промяна:
   - Stale-while-revalidate (SWR) стратегия
     * Връща от кеша ВЕДНАГА (бързо, офлайн)
     * Във фон тегли нова версия и обновява кеша
     * Резултат: нов файл се вижда след 1 отваряне (не 1–2)
   ============================================================ */

const CACHE_NAME = 'moqt-otchet-v47';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app-charts.js',
  './app-export.js',
  './app.js',
  './manifest.json',
  './icon.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* V47: Stale-while-revalidate
   - Връща от кеша веднага (ако има)
   - Паралелно тегли от мрежата и обновява кеша
   - waitUntil държи SW жив докато фоновият fetch завърши */
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  // 1) Мрежов fetch + обновяване на кеша (фонова задача)
  const networkFetch = fetch(event.request)
    .then(resp => {
      if (resp && resp.status === 200 && resp.type === 'basic') {
        const copy = resp.clone();
        return caches.open(CACHE_NAME)
          .then(cache => cache.put(event.request, copy))
          .then(() => resp);
      }
      return resp;
    })
    .catch(() => null);

  // 2) Дръж SW жив докато фоновият fetch завърши
  event.waitUntil(networkFetch);

  // 3) Отговори: кеш веднага, иначе изчакай мрежата
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return networkFetch.then(resp => resp || caches.match('./index.html'));
    })
  );
});
