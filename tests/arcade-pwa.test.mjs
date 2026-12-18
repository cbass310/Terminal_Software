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

    assert.ok(Array.isArray(arcadeManifest.icons) && arcadeManifest.icons.length === 2);
    const sizes = arcadeManifest.icons.map((i) => i.sizes);
    assert.deepEqual(sizes, ['192x192', '512x512']);
    for (const icon of arcadeManifest.icons) {
        assert.equal(icon.src, '/assets/icons/arcade-icon.png');
        assert.equal(icon.type, 'image/png');
        assert.equal(icon.purpose, 'any maskable');
        assert.ok(fs.existsSync(path.join(ROOT, icon.src.replace(/^\//, ''))), `Icon missing on disk: ${icon.src}`);
    }

    // Verify arcade-icon.png is a valid 512x512 PNG
    const iconBuf = fs.readFileSync(path.join(ROOT, 'assets/icons/arcade-icon.png'));
    assert.equal(iconBuf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(iconBuf.readUInt32BE(16), 512);
    assert.equal(iconBuf.readUInt32BE(20), 512);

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

    // Ensure primary game launch links never use target="_blank" inside standalone PWA (only explicit secondary data-external-link anchors may)
    const scriptBlock = html.slice(html.indexOf('const ARCADE_CATALOG ='));
    const blankMatches = scriptBlock.match(/<a\b[^>]*target="_blank"[^>]*>/g) || [];
    for (const tag of blankMatches) {
        assert.ok(tag.includes('data-external-link="true"'), `Primary arcade game links must stay in-window inside PWA, found: ${tag}`);
    }
});

test('Arcade hub and 6 simulator pages wire arcade-icon.png + inline neon joystick SVG favicon, and components.js upgrades Terminal Arcade nav links', () => {
    const arcadePages = [
        'games.html',
        'gridiron/index.html',
        'hardwood/index.html',
        'baseball/index.html',
        'hockey/index.html',
        'nascar/index.html',
        'sportsbook/index.html'
    ];
    for (const rel of arcadePages) {
        const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] || '';
        assert.ok(head.includes('<link rel="apple-touch-icon" href="/assets/icons/arcade-icon.png">'), `${rel} missing arcade apple-touch-icon`);
        assert.ok(head.includes('<link rel="icon" type="image/png" href="/assets/icons/arcade-icon.png">'), `${rel} missing arcade PNG icon`);
        assert.ok(head.includes('<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,'), `${rel} missing inline SVG joystick favicon`);
        assert.ok(head.includes('%2306b6d4') && head.includes('%2339FF14') && head.includes('%23f59e0b') && head.includes('%23020617'), `${rel} SVG favicon missing arcade gradient colors`);
    }

    const componentsJs = fs.readFileSync(path.join(ROOT, 'assets/js/components.js'), 'utf8');
    const gradientMatches = componentsJs.match(/from-cyan-400 via-\[#39FF14\] to-amber-400 bg-clip-text text-transparent font-black">ARCADE</g) || [];
    const amberDotMatches = componentsJs.match(/w-2 h-2 rounded-full bg-amber-400 shadow-\[0_0_8px_#f59e0b\]/g) || [];
    assert.equal(gradientMatches.length, 2, 'Both desktop Resources dropdown and mobile menu must render upgraded TERMINAL ARCADE gradient');
    assert.equal(amberDotMatches.length, 2, 'Both desktop Resources dropdown and mobile menu must render glowing amber status dot');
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

test('games.html daily featured slate rotation filters live playable games, seeds deterministically by YYYYMMDD, and prevents back-to-back #1 repeats', () => {
    const html = fs.readFileSync(path.join(ROOT, 'games.html'), 'utf8');
    const startIdx = html.indexOf('const ARCADE_CATALOG =');
    const endIdx = html.indexOf('window.ArcadeDailySlate =');
    assert.ok(startIdx > 0 && endIdx > startIdx, 'Could not locate ARCADE_CATALOG and daily slate rotation helpers in games.html');

    const helperBlock = html.slice(
        html.indexOf('function resolveDateObj('),
        html.indexOf('let dailySlateMidnightTimer =')
    );
    const catalogBlock = html.slice(startIdx, html.indexOf('const ARCADE_CATEGORIES ='));
    const themesBlock = html.slice(html.indexOf('const ACCENT_THEMES ='), html.indexOf('let activeArcadeCategory ='));

    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(`${catalogBlock}\n${themesBlock}\n${helperBlock}\nthis.ARCADE_CATALOG = ARCADE_CATALOG; this.ACCENT_THEMES = ACCENT_THEMES;`, sandbox);

    const { ARCADE_CATALOG, ACCENT_THEMES } = sandbox;
    const {
        getLocalDateSeed,
        mulberry32,
        shuffleWithSeed,
        getLivePlayableCatalog,
        getDailyFeaturedSlates
    } = sandbox.window.ArcadeDailySlate;

    assert.equal(typeof mulberry32, 'function');
    assert.equal(typeof shuffleWithSeed, 'function');
    assert.equal(getLocalDateSeed(new Date(2026, 11, 13)), 20261213);
    assert.equal(getLocalDateSeed(new Date(2027, 0, 1)), 20270101);

    // 1. Filter excludes locked, disabled, and COMING SOON titles
    const mixedCatalog = [
        ...ARCADE_CATALOG,
        { id: 'future-1', title: 'Future Title', status: 'coming_soon', href: 'future.html' },
        { id: 'locked-1', title: 'Locked Title', status: 'live', locked: true, href: 'locked.html' },
        { id: 'disabled-1', title: 'Disabled Title', status: 'live', disabled: true, href: 'disabled.html' },
        { id: 'no-link', title: 'Dead Link', status: 'live', href: '#' }
    ];
    const liveOnly = getLivePlayableCatalog(mixedCatalog);
    assert.equal(liveOnly.length, ARCADE_CATALOG.filter(g => g.status === 'live').length);
    assert.ok(liveOnly.every(g => g.status === 'live' && !g.locked && !g.disabled && g.href && g.href !== '#'));
    assert.ok(liveOnly.every(g => Boolean(ACCENT_THEMES[g.accent])), 'Every live game must have a valid ACCENT_THEMES entry');

    // 2. Deterministic for the same local date, and rotates across dates
    const dec13 = new Date(2026, 11, 13);
    const runA = getDailyFeaturedSlates(mixedCatalog, dec13, 3).map(g => g.id);
    const runB = getDailyFeaturedSlates(mixedCatalog, dec13, 3).map(g => g.id);
    assert.deepEqual(runA, runB, 'Same date must produce deterministic 3-game slate');
    assert.equal(new Set(runA).size, 3, 'Daily slate must contain 3 distinct games');

    // 3. Verify 365-day simulation: always 3 distinct live games, rotates across days, and never repeats yesterday's raw #1
    const distinctFirstGames = new Set();
    for (let offset = 0; offset < 365; offset++) {
        const d = new Date(2026, 0, 1 + offset);
        const y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
        const yesterdayFirstId = shuffleWithSeed(liveOnly, getLocalDateSeed(y))[0].id;
        const todaySlate = getDailyFeaturedSlates(mixedCatalog, d, 3);

        assert.equal(todaySlate.length, 3);
        assert.equal(new Set(todaySlate.map(g => g.id)).size, 3);
        assert.ok(
            !todaySlate.some(g => g.id === yesterdayFirstId),
            `Yesterday #1 (${yesterdayFirstId}) repeated on ${getLocalDateSeed(d)}`
        );
        distinctFirstGames.add(todaySlate[0].id);
    }
    assert.ok(distinctFirstGames.size >= 10, `Expected healthy rotation across catalog, got ${distinctFirstGames.size} distinct lead games`);
});
