const CACHE_NAME = 'capital-cache-v2';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.svg',
  './icons/icon-512.svg'
];

// Install — cache static assets and activate immediately
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activate — clean old caches and take control immediately
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Fetch — Network First for HTML & core scripts; Network-only for Supabase & local proxy
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = req.url;

  if (req.method !== 'GET') return;

  // Network-only for local stock proxy & Supabase auth/rest
  if (url.includes('/api/stock') || url.includes('supabase.co')) {
    event.respondWith(fetch(req));
    return;
  }

  // Network-first for price & chart APIs
  if (
    url.includes('api.coingecko.com') ||
    url.includes('api.binance.com') ||
    url.includes('api.gold-api.com') ||
    url.includes('finnhub.io') ||
    url.includes('finance.yahoo.com') ||
    url.includes('api.allorigins.win')
  ) {
    event.respondWith(
      fetch(req)
        .then(response => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
          }
          return response;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Network-first for index.html, navigation, and main scripts
  const isHtmlOrScript =
    req.mode === 'navigate' ||
    url.endsWith('.html') ||
    url.endsWith('/') ||
    url.endsWith('.js') ||
    url.includes('cdn.jsdelivr.net');

  if (isHtmlOrScript) {
    event.respondWith(
      fetch(req)
        .then(response => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
          }
          return response;
        })
        .catch(() => caches.match(req).then(cached => cached || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
    );
    return;
  }

  // Cache-first for static assets (icons, manifest)
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(response => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
        }
        return response;
      }).catch(() => {
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
      });
    })
  );
});
