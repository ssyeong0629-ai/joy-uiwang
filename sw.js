/* 놀러왕 | JOY UIWANG — GitHub Pages & offline PWA */
const CACHE_NAME = 'joy-uiwang-v0.8.1';
const FILES = [
  './',
  './index.html',
  './styles/main.css',
  './scripts/app.js','./scripts/character.js','./scripts/baegun-geo.js',
  './manifest.webmanifest',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './vendor/three.module.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys
      .filter(key => key.startsWith('joy-uiwang-') && key !== CACHE_NAME)
      .map(key => caches.delete(key))))
  );
  self.clients.claim();
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.match(event.request).then(response => response || fetch(event.request)));
});
