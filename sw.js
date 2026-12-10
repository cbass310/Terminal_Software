// Terminal Software PWA Service Worker — Network-First for App Shell (HTML/JS/CSS)
const CACHE_NAME = 'terminal-software-v2026-04-scrollfix';

const CORE_SHELL_ASSETS = [
    '/favicon.svg',
    '/manifest.json',
    '/assets/icons/apple-touch-icon.png',
    '/assets/icons/icon-192.png',
    '/assets/icons/icon-512.png',
    '/assets/icons/icon-192-maskable.png',
    '/assets/icons/icon-512-maskable.png'
];

function isAppCodeAsset(url, request) {
    if (request.mode === 'navigate') return true;
    const pathname = url.pathname.toLowerCase();
    return (
        pathname === '/' ||
        pathname.endsWith('/') ||
        pathname.endsWith('.html') ||
        pathname.endsWith('.js') ||
        pathname.endsWith('.mjs') ||
        pathname.endsWith('.css') ||
        pathname.endsWith('.json')
    );
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(CORE_SHELL_ASSETS).catch(() => {}))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== CACHE_NAME)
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

    // Only manage same-origin requests; never cache live API endpoints
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/api/')) return;

    // Network-First (with cache fallback) for HTML, JS, CSS, JSON & navigations
    if (isAppCodeAsset(url, req)) {
        event.respondWith(
            fetch(req, { cache: 'no-cache' })
                .then((networkRes) => {
                    if (networkRes && networkRes.ok && networkRes.type === 'basic') {
                        const resClone = networkRes.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone)).catch(() => {});
                    }
                    return networkRes;
                })
                .catch(async () => {
                    const cached = await caches.match(req, { ignoreSearch: true });
                    if (cached) return cached;
                    if (req.mode === 'navigate') {
                        const fallback = await caches.match('/index.html');
                        if (fallback) return fallback;
                    }
                    return new Response('Offline — please reconnect to load Terminal Software.', {
                        status: 503,
                        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                    });
                })
        );
        return;
    }

    // Stale-While-Revalidate for static icons, images, and fonts
    event.respondWith(
        caches.match(req).then((cached) => {
            const networkFetch = fetch(req)
                .then((networkRes) => {
                    if (networkRes && networkRes.ok && networkRes.type === 'basic') {
                        const resClone = networkRes.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone)).catch(() => {});
                    }
                    return networkRes;
                })
                .catch(() => cached);

            return cached || networkFetch;
        })
    );
});
