// Minimal Service Worker to satisfy PWA install requirements
const CACHE_NAME = 'terminal-cache-v1';

self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(clients.claim());
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    try {
        const url = new URL(req.url);
        if (url.origin !== self.location.origin) return;
    } catch (_e) {
        return;
    }
    event.respondWith(fetch(req));
});
