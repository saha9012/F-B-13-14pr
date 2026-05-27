/**
 * Service Worker для учебного PWA-проекта.
 *
 * В текущей версии реализована базовая стратегия Cache First:
 * 1. На install кэшируются основные статические ресурсы.
 * 2. На activate удаляются старые версии кэша.
 * 3. На fetch сначала ищем ответ в кэше, затем в сети.
 *
 * Такой вариант подходит для учебного шаблона.
 * Более продвинутые стратегии специально оставлены студентам как TODO.
 */

const STATIC_CACHE_NAME = 'practice-13-14-static-v4';
const RUNTIME_CACHE_NAME = 'practice-13-14-runtime-v4';
const OFFLINE_URL = './offline.html';

/**
 * Набор ресурсов, которые кладём в кэш сразу при установке Service Worker.
 * Пути должны совпадать с фактической структурой проекта.
 */
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './offline.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './assets/hero.png',
  './assets/icons/favicon.ico',
  './assets/icons/favicon-16x16.png',
  './assets/icons/favicon-32x32.png',
  './assets/icons/favicon-48x48.png',
  './assets/icons/favicon-64x64.png',
  './assets/icons/favicon-128x128.png',
  './assets/icons/favicon-256x256.png',
  './assets/icons/favicon-512x512.png',
  './assets/icons/apple-touch-icon-57x57.png',
  './assets/icons/apple-touch-icon-114x114.png',
  './assets/icons/apple-touch-icon-120x120.png',
  './assets/icons/apple-touch-icon.png'
];

/**
 * install:
 * предварительное кэширование основных ресурсов.
 */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );

  self.skipWaiting();
});

/**
 * activate:
 * удаляем устаревшие версии кэша.
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheKeys) => {
      return Promise.all(
        cacheKeys
          .filter((key) => key !== STATIC_CACHE_NAME && key !== RUNTIME_CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      );
    })
  );

  self.clients.claim();
});

/**
 * fetch:
 * базовая стратегия Cache First.
 *
 * Логика:
 * 1. Если ресурс есть в кэше — сразу возвращаем его.
 * 2. Если ресурса в кэше нет — пробуем получить из сети.
 * 3. Если сеть недоступна и кэша нет — возвращаем простой текстовый fallback-ответ.
 */
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(event.request.url);
  const isSameOrigin = requestUrl.origin === self.location.origin;

  if (!isSameOrigin) {
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(networkFirst(event.request, STATIC_CACHE_NAME, OFFLINE_URL));
    return;
  }

  if (event.request.destination === 'image') {
    event.respondWith(staleWhileRevalidate(event.request, RUNTIME_CACHE_NAME));
    return;
  }

  if (
    event.request.destination === 'style' ||
    event.request.destination === 'script' ||
    event.request.destination === 'font' ||
    event.request.destination === 'manifest'
  ) {
    event.respondWith(cacheFirst(event.request, STATIC_CACHE_NAME));
    return;
  }

  event.respondWith(networkFirst(event.request, RUNTIME_CACHE_NAME, OFFLINE_URL));
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cachedResponse = await cache.match(request);

  if (cachedResponse) {
    return cachedResponse;
  }

  const networkResponse = await fetch(request);
  if (networkResponse.ok) {
    cache.put(request, networkResponse.clone());
  }

  return networkResponse;
}

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch (error) {
    const cachedResponse = await cache.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }

    if (request.mode === 'navigate') {
      const staticCache = await caches.open(STATIC_CACHE_NAME);
      const offlinePage = await staticCache.match(fallbackUrl);
      if (offlinePage) {
        return offlinePage;
      }
    }

    return new Response('Офлайн: ресурс временно недоступен.', {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cachedResponse = await cache.match(request);

  const networkPromise = fetch(request)
    .then((networkResponse) => {
      if (networkResponse.ok) {
        cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    })
    .catch(() => null);

  if (cachedResponse) {
    return cachedResponse;
  }

  const networkResponse = await networkPromise;
  if (networkResponse) {
    return networkResponse;
  }

  return new Response('Офлайн: изображение недоступно.', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
