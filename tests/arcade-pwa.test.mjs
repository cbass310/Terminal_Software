import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();

test('arcade-manifest.json defines complete Terminal Arcade PWA manifest, valid icons, and 4 quick-launch shortcuts while preserving manifest.json', () => {
    const mainManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    assert.equal(mainManifest.id, '/');
    assert.equal(mainManifest.name, 'Terminal Software');

    const arcadeManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'arcade-manifest.json'), 'utf8'));
    assert.equal(arcadeManifest.id, '/games.html');
    assert.equal(arcadeManifest.name, 'Terminal Arcade');
    assert.equal(arcadeManifest.short_name, 'Terminal Arcade');
    assert.equal(
        arcadeManifest.description,
        'Play Gridiron 17-0, Hardwood 82-0, Diamond 162-0, Rink 82-0, Apex 36-0, Offshore Tycoon, and track your unified Operator Legacy XP.'
    );
    assert.equal(arcadeManifest.start_url, '/games.html?source=pwa');
    assert.equal(arcadeManifest.scope, '/');
    assert.equal(arcadeManifest.display, 'standalone');
    assert.equal(arcadeManifest.orientation, 'portrait-primary');
    assert.equal(arcadeManifest.background_color, '#020617');
    assert.equal(arcadeManifest.theme_color, '#020617');

    assert.ok(Array.isArray(arcadeManifest.icons) && arcadeManifest.icons.length >= 2);
    for (const icon of arcadeManifest.icons) {
        assert.ok(fs.existsSync(path.join(ROOT, icon.src.replace(/^\//, ''))), `Icon missing on disk: ${icon.src}`);
        assert.ok(icon.purpose === 'any' || icon.purpose === 'maskable', 'Icon purposes must be separated');
    }

    assert.ok(Array.isArray(arcadeManifest.shortcuts) && arcadeManifest.shortcuts.length === 4);
    const expectedShortcuts = [
        { name: 'Gridiron 17-0', url: '/gridiron/index.html' },
        { name: 'Hardwood 82-0', url: '/hardwood/index.html' },
        { name: 'Diamond 162-0', url: '/baseball/index.html' },
        { name: 'Offshore Tycoon', url: '/sportsbook/index.html' }
    ];
    for (let i = 0; i < expectedShortcuts.length; i++) {
        assert.equal(arcadeManifest.shortcuts[i].name, expectedShortcuts[i].name);
        assert.equal(arcadeManifest.shortcuts[i].url, expectedShortcuts[i].url);
        assert.ok(
            fs.existsSync(path.join(ROOT, expectedShortcuts[i].url.replace(/^\//, ''))),
            `Shortcut target missing on disk: ${expectedShortcuts[i].url}`
        );
    }
});

test('games.html links arcade-manifest.json, mounts Install App button + iOS mini-modal, keeps game links same-window, and has zero version numbers', () => {
    const html = fs.readFileSync(path.join(ROOT, 'games.html'), 'utf8');

    assert.ok(html.includes('<link rel="manifest" href="/arcade-manifest.json">'));
    assert.ok(html.includes('<meta name="apple-mobile-web-app-title" content="Terminal Arcade">'));
    assert.ok(html.includes('<meta name="apple-mobile-web-app-capable" content="yes">'));
    assert.ok(html.includes('<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'));
    assert.ok(html.includes('<meta name="theme-color" content="#020617">'));

    assert.ok(html.includes('id="btn-arcade-install-app"'));
    assert.ok(html.includes('📲 INSTALL APP'));
    assert.ok(html.includes('id="arcade-ios-install-modal"'));
    assert.ok(html.includes('Tap the <strong class="text-cyanAccent">Share</strong> button in Safari'));
    assert.ok(html.includes('Tap <strong class="text-neon">"Add to Home Screen"</strong>'));
    assert.ok(html.includes('beforeinstallprompt'));
    assert.ok(html.includes('appinstalled'));
    assert.ok(html.includes("navigator.serviceWorker.register('/sw.js'"));

    // Preserve core Terminal Arcade scripts & structure
    assert.ok(html.includes('assets/js/auth.js'));
    assert.ok(html.includes('assets/js/components.js'));
    assert.ok(html.includes('assets/js/legacy-profile.js'));
    assert.ok(html.includes('assets/js/global-xp-leaderboard.js'));
    assert.ok(html.includes('<nav id="global-nav"'));
    assert.ok(html.includes('<footer id="global-footer"'));

    // Ensure no version numbers appear in visible UI
    const visibleText = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ');
    assert.ok(!/\bv\d+\.\d+/i.test(visibleText), 'games.html UI must not display version numbers');

    // Ensure zero target="_blank" inside catalog/spotlight/HOF rendering scripts
    const scriptBlock = html.slice(html.indexOf('const ARCADE_CATALOG ='));
    assert.ok(!scriptBlock.includes('target="_blank"'), 'Arcade game links must open in the same window inside standalone PWA');
});

test('sw.js routes Network-Only for Supabase/Stripe/API, Network-First for HTML/JS/CSS, and Instant Cache for simulator JSONs and icons', () => {
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const listeners = {};
    const sandbox = {
        URL,
        Response,
        self: {
            location: { origin: 'https://terminalsoftware.online' },
            addEventListener: (name, fn) => { listeners[name] = fn; },
            skipWaiting: () => Promise.resolve(),
            clients: { claim: () => Promise.resolve() }
        },
        caches: {
            open: async () => ({ addAll: async () => {}, put: async () => {} }),
            keys: async () => [],
            delete: async () => true,
            match: async () => undefined
        },
        fetch: async () => new Response('ok', { status: 200 })
    };
    vm.createContext(sandbox);
    vm.runInContext(swSrc, sandbox);

    const { shouldBypassCache, isAppCodeAsset, isInstantCacheAsset } = sandbox;
    assert.equal(typeof shouldBypassCache, 'function');
    assert.equal(typeof isAppCodeAsset, 'function');
    assert.equal(typeof isInstantCacheAsset, 'function');

    // 1. Network-Only (NEVER cache)
    assert.equal(shouldBypassCache(new URL('https://pkyvpckvpnfksykhuqew.supabase.co/rest/v1/operator_xp_leaderboard'), { method: 'GET' }), true);
    assert.equal(shouldBypassCache(new URL('https://buy.stripe.com/eVqbJ21EV5wj29qajg7kc02'), { method: 'GET' }), true);
    assert.equal(shouldBypassCache(new URL('https://api.terminalsoftware.online/quota'), { method: 'GET' }), true);
    assert.equal(shouldBypassCache(new URL('https://terminalsoftware.online/games.html'), { method: 'POST' }), true);
    assert.equal(shouldBypassCache(new URL('https://terminalsoftware.online/api/live'), { method: 'GET' }), true);
    assert.equal(shouldBypassCache(new URL('https://terminalsoftware.online/games.html'), { method: 'GET' }), false);

    // 2. Instant Cache (Icons & Simulator Historical JSON datasets)
    const instantUrls = [
        'https://terminalsoftware.online/gridiron/football_data.json',
        'https://terminalsoftware.online/hardwood/basketball_data.json',
        'https://terminalsoftware.online/baseball/baseball_data.json',
        'https://terminalsoftware.online/hockey/hockey_data.json',
        'https://terminalsoftware.online/nascar/nascar_data.json',
        'https://terminalsoftware.online/assets/icons/icon-192.png',
        'https://terminalsoftware.online/assets/icons/icon-512.png',
        'https://terminalsoftware.online/favicon.svg'
    ];
    for (const u of instantUrls) {
        const parsed = new URL(u);
        assert.equal(isInstantCacheAsset(parsed), true, `Expected instant cache for ${u}`);
        assert.equal(isAppCodeAsset(parsed, { method: 'GET', mode: 'cors' }), false, `Simulator JSON/icon must not be Network-First: ${u}`);
    }

    // 3. Network-First (HTML, JS, CSS, Manifests, Navigations)
    const networkFirstUrls = [
        'https://terminalsoftware.online/games.html',
        'https://terminalsoftware.online/gridiron/index.html',
        'https://terminalsoftware.online/assets/js/components.js',
        'https://terminalsoftware.online/assets/js/legacy-profile.js',
        'https://terminalsoftware.online/assets/css/dashboard.css',
        'https://terminalsoftware.online/arcade-manifest.json'
    ];
    for (const u of networkFirstUrls) {
        const parsed = new URL(u);
        assert.equal(isAppCodeAsset(parsed, { method: 'GET', mode: 'same-origin' }), true, `Expected Network-First for ${u}`);
        assert.equal(isInstantCacheAsset(parsed), false, `App code must not be instant-cached: ${u}`);
    }
});
