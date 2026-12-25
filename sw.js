// Terminal Software & Terminal Arcade PWA Service Worker
// Strategy: Network-Only for live APIs/auth, Network-First for HTML/JS/CSS, Instant Stale-While-Revalidate for Icons & Simulator JSON Data
const CACHE_NAME = 'terminal-arcade-cache-v16';

const CORE_SHELL_ASSETS = [
    '/favicon.svg',
    '/manifest.json',
    '/arcade-manifest.json',
    '/assets/icons/apple-touch-icon.png',
    '/assets/icons/icon-192.png',
    '/assets/icons/icon-512.png',
    '/assets/icons/icon-192-maskable.png',
    '/assets/icons/icon-512-maskable.png'
];

const SIMULATOR_DATA_JSON_FILES = [
    'football_data.json',
    'basketball_data.json',
    'baseball_data.json',
    'hockey_data.json',
    'nascar_data.json'
];

function shouldBypassCache(url, request) {
    if (!request || request.method !== 'GET') return true;
    const host = (url.hostname || '').toLowerCase();
    if (
        host === 'supabase.co' ||
        host.endsWith('.supabase.co') ||
        host === 'stripe.com' ||
        host.endsWith('.stripe.com') ||
        host === 'api.terminalsoftware.online'
    ) {
        return true;
    }
    if (typeof self !== 'undefined' && self.location && url.origin !== self.location.origin) {
        return true;
    }
    const pathname = (url.pathname || '').toLowerCase();
    if (
        pathname.startsWith('/api/') ||
        pathname.startsWith('/assets/video/') ||
        pathname.endsWith('.mp4') ||
        pathname.endsWith('.mp3')
    ) {
        return true;
    }
    return false;
}

function isSimulatorDataJson(url) {
    const pathname = (url.pathname || '').toLowerCase();
    return SIMULATOR_DATA_JSON_FILES.some((filename) => pathname.endsWith('/' + filename) || pathname === filename);
}

function isStaticIconAsset(url) {
    const pathname = (url.pathname || '').toLowerCase();
    return (
        pathname.startsWith('/assets/icons/') ||
        pathname === '/favicon.svg' ||
        pathname === '/apple-touch-icon.png'
    );
}

function isInstantCacheAsset(url) {
    return isSimulatorDataJson(url) || isStaticIconAsset(url);
}

function isAppCodeAsset(url, request) {
    if (request && request.mode === 'navigate') return true;
    const pathname = (url.pathname || '').toLowerCase();
    if (isSimulatorDataJson(url)) return false;
    return (
        pathname === '/' ||
        pathname.endsWith('/') ||
        pathname.endsWith('.html') ||
        pathname.endsWith('.js') ||
        pathname.endsWith('.mjs') ||
        pathname.endsWith('.css') ||
        pathname.endsWith('manifest.json')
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
    if (!req || req.method !== 'GET') return;

    let url;
    try {
        url = new URL(req.url);
    } catch (_e) {
        return;
    }

    // 1. Network-Only (NEVER cache live Supabase, Stripe, API telemetry, or cross-origin requests)
    if (shouldBypassCache(url, req)) {
        return;
    }

    // 2. Instant Cache (Stale-While-Revalidate) for Static App Icons & Historical Simulator JSON Datasets
    if (isInstantCacheAsset(url)) {
        event.respondWith(
            caches.match(req, { ignoreSearch: true }).then((cached) => {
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
        return;
    }

    // 3. Network-First (with cache fallback) for HTML, JS, CSS, Manifests & Page Navigations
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
                        const arcadeFallback = await caches.match('/games.html', { ignoreSearch: true });
                        if (arcadeFallback) return arcadeFallback;
                        const indexFallback = await caches.match('/index.html', { ignoreSearch: true });
                        if (indexFallback) return indexFallback;
                    }
                    return new Response('Offline — please reconnect to load Terminal Arcade.', {
                        status: 503,
                        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                    });
                })
        );
        return;
    }

    // 4. Stale-While-Revalidate for remaining same-origin static images & fonts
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
