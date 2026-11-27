// Service worker: lets Pulse open without a connection.
// Network first (so updates arrive straight away), falling back to the saved copy offline.
// Your data lives in IndexedDB on the device, not here.
const CACHE = 'pulse-v2-6';
const ASSETS = ['/', '/index.html', '/styles.css', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png',
  '/js/app.js', '/js/calc.js', '/js/charts.js', '/js/data.js', '/js/dates.js', '/js/db.js', '/js/demo.js', '/js/fmt.js', '/js/health.js', '/js/insights.js', '/js/io.js', '/js/migrate.js', '/js/points.js', '/js/queries.js', '/js/seed.js', '/js/store.js', '/js/ui.js', '/js/views/cardio.js', '/js/views/data-io.js', '/js/views/exercise.js', '/js/views/fuel.js', '/js/views/health-sync.js', '/js/views/history.js', '/js/views/log.js', '/js/views/recover.js', '/js/views/settings.js', '/js/views/sleep.js', '/js/views/strava.js', '/js/views/summary.js', '/js/views/templates.js', '/js/views/today.js', '/js/views/train.js', ];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/.netlify/')) return;
  e.respondWith((async () => {
    try {
      // Always check the server for a newer file (skips the browser's own cache).
      const res = await fetch(e.request, { cache: 'no-cache' });
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request.mode === 'navigate' ? '/index.html' : e.request, copy));
      }
      return res;
    } catch {
      const cached = await caches.match(e.request.mode === 'navigate' ? '/index.html' : e.request, { ignoreSearch: true });
      return cached || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
  })());
});
