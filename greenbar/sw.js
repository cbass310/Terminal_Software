// Greenbar Financial Scoped Service Worker — Network-First Strategy (/greenbar/)
const CACHE_NAME = 'greenbar-financial-v2026-04-pwa';

const CORE_ASSETS = [
    '/greenbar/',
    '/greenbar/index.html',
    '/greenbar/manifest.json',
    '/greenbar/pwa-install.js',
    '/greenbar/icons/apple-touch-icon.png',
    '/greenbar/icons/icon-192.png',
    '/greenbar/icons/icon-512.png',
    '/greenbar/icons/icon-192-maskable.png',
    '/greenbar/icons/icon-512-maskable.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key.startsWith('greenbar-') && key !== CACHE_NAME)
                        .map((staleKey) => caches.delete(staleKey))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    let url;
    try {
        url = new URL(req.url);
    } catch (_e) {
        return;
    }

    // Strictly stay inside same-origin /greenbar/ scope; never cache API requests
    if (url.origin !== self.location.origin) return;
    if (!url.pathname.startsWith('/greenbar/')) return;
    if (url.pathname.startsWith('/api/')) return;

    // Network-First (with cache fallback) across Greenbar app shell & assets
    event.respondWith(
        fetch(req, { cache: 'no-cache' })
            .then((networkRes) => {
                if (networkRes && networkRes.ok && networkRes.type === 'basic') {
                    const clone = networkRes.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
                }
                return networkRes;
            })
            .catch(async () => {
                const cached = await caches.match(req, { ignoreSearch: true });
                if (cached) return cached;
                if (req.mode === 'navigate') {
                    const fallback = await caches.match('/greenbar/index.html');
                    if (fallback) return fallback;
                }
                return new Response('Offline — reconnect to sync Greenbar Financial.', {
                    status: 503,
                    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                });
            })
    );
});
