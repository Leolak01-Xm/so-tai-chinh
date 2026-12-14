const CACHE_NAME = 'qlct-app-cache-v1.0.0';

const APP_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './vendor/chart.umd.min.js',
  './vendor/xlsx.full.min.js',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './css/print.css',
  './js/app.js',
  './js/constants.js',
  './js/utils.js',
  './js/icons.js',
  './js/db.js',
  './js/financeEngine.js',
  './js/analytics.js',
  './js/store.js',
  './js/security.js',
  './js/exportImport.js',
  './js/components/toast.js',
  './js/components/modal.js',
  './js/components/charts.js',
  './js/components/quickAddModal.js',
  './js/components/fundModal.js',
  './js/components/dayDetailModal.js',
  './js/components/calendarWidget.js',
  './js/views/dashboardView.js',
  './js/views/fundsView.js',
  './js/views/calendarView.js',
  './js/views/transactionsView.js',
  './js/views/budgetsView.js',
  './js/views/reportsView.js',
  './js/views/categoriesView.js',
  './js/views/settingsView.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('qlct-app-cache-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
