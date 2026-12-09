/**
 * J.A.R.V.I.S. Stark HUD — Lightweight Offline-Capable Service Worker
 * Precaches static shell & assets to satisfy Chrome Android APK / WebAPK installability
 * while strictly bypassing live Gemini API, WebSocket, Mic/Camera, and real-time Search/Maps/News requests.
 */

const CACHE_NAME = 'jarvis-stark-hud-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg',
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key.startsWith('jarvis-stark-hud-'))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function shouldBypassCache(request) {
  if (request.method !== 'GET') return true;

  const url = new URL(request.url);

  // Never intercept WebSockets, server API routes, or media streams
  if (
    url.protocol === 'ws:' ||
    url.protocol === 'wss:' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/ws/') ||
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return true;
  }

  // Never block or cache live Gemini API, Google Maps, Search, Weather, or News feeds
  const liveHostPatterns = [
    'generativelanguage.googleapis.com',
    'aiplatform.googleapis.com',
    'maps.googleapis.com',
    'places.googleapis.com',
    'routes.googleapis.com',
    'open-meteo.com',
    'news.google.com',
    'wikipedia.org',
  ];
  if (liveHostPatterns.some((host) => url.hostname.includes(host))) {
    return true;
  }

  if (request.headers.get('range')) {
    return true;
  }

  return false;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (shouldBypassCache(request)) {
    return;
  }

  // Network-first with offline cache fallback so live updates and offline launch both work seamlessly
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (
          response &&
          response.status === 200 &&
          (response.type === 'basic' || response.type === 'cors')
        ) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseClone).catch(() => {});
          });
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const fallbackShell = await caches.match('/index.html');
          if (fallbackShell) return fallbackShell;
        }
        throw new Error('Network error and no cached asset available');
      })
  );
});
