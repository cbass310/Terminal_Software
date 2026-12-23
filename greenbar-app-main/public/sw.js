// GreenBar Scoped Service Worker — Network-First Strategy (/greenbar/)
const CACHE_NAME = 'greenbar-v1.2.3b';

const CORE_ASSETS = [
    '/greenbar/',
    '/greenbar/index.html',
    '/greenbar/manifest.json',
    '/greenbar/manifest.webmanifest',
    '/greenbar/pwa-install.js',
    '/greenbar/icons/apple-touch-icon.png',
    '/greenbar/icons/icon-192.png',
    '/greenbar/icons/icon-512.png',
    '/greenbar/icons/icon-192-maskable.png',
    '/greenbar/icons/icon-512-maskable.png'
];

const SENSITIVE_QUERY_RE = /[?&](code|access_token|refresh_token|token_hash|type|session_id|checkout|payment_intent)=/i;

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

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
    // Never intercept non-GET requests (Supabase auth mutations, Stripe checkouts, API posts)
    if (req.method !== 'GET') return;

    let url;
    try {
        url = new URL(req.url);
    } catch (_e) {
        return;
    }

    // Bypass all cross-origin requests (Supabase, Stripe, Cloud Run API, third-party auth)
    if (url.origin !== self.location.origin) return;
    // Stay strictly scoped to /greenbar/ and never intercept API routes
    if (!url.pathname.startsWith('/greenbar/')) return;
    if (url.pathname.startsWith('/api/') || url.pathname.includes('/api/')) return;

    const isNavigation = req.mode === 'navigate' || req.destination === 'document';
    const hasSensitiveParams = SENSITIVE_QUERY_RE.test(url.search);

    // Network-First for HTML navigations & all Greenbar assets so live updates,
    // Supabase auth callbacks, and Stripe redirects never get stuck on stale cache.
    event.respondWith(
        fetch(req, { cache: 'no-cache' })
            .then((networkRes) => {
                if (
                    networkRes &&
                    networkRes.ok &&
                    networkRes.type === 'basic' &&
                    !hasSensitiveParams
                ) {
                    const clone = networkRes.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
                }
                return networkRes;
            })
            .catch(async () => {
                const cached = await caches.match(req, { ignoreSearch: !hasSensitiveParams });
                if (cached) return cached;
                if (isNavigation) {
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
