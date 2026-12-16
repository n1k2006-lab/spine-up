const CACHE_NAME = 'spineup-v7';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/exercises.js',
  './js/storage.js',
  './js/progression.js',
  './js/chart.js',
  './js/audio.js',
  './js/timer.js',
  './js/native.js',
  './js/notifications.js',
  './js/workout.js',
  './js/app.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/img/dead-hang.jpg',
  './assets/img/cobra.jpg',
  './assets/img/childs-pose.jpg',
  './assets/img/superman.jpg',
  './assets/img/wall-angels.jpg',
  './assets/img/plank.jpg',
  './assets/img/chin-tucks.svg',
  './assets/img/jaw-relax.svg',
  './assets/img/custom-exercise.svg',
  './assets/img/dead-hang.gif',
  './assets/img/cobra.gif',
  './assets/img/childs-pose.gif',
  './assets/img/superman.gif',
  './assets/img/wall-angels.gif',
  './assets/img/plank.gif',
  './assets/img/chin-tucks.gif',
  './assets/img/jaw-relax.gif'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(STATIC_ASSETS.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
