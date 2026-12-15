import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function readPngIhdr(filePath) {
    const buf = fs.readFileSync(filePath);
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${filePath} must have valid PNG signature`);
    assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', `${filePath} must begin with IHDR chunk`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const colorType = buf[25]; // 2 = Truecolor RGB (opaque), 6 = RGBA
    return { width, height, colorType, bytes: buf.length };
}

test('Brand favicon.svg and all required opaque PNG icons exist with exact dimensions', () => {
    const svgPath = path.join(ROOT, 'favicon.svg');
    assert.ok(fs.existsSync(svgPath), 'favicon.svg must exist at root');
    const svg = fs.readFileSync(svgPath, 'utf8');
    assert.match(svg, /<svg\b/i);
    assert.match(svg, /#020617/i);
    assert.match(svg, /#f59e0b/i);

    const expectedPngs = [
        { rel: 'assets/icons/apple-touch-icon.png', w: 180, h: 180, opaque: true },
        { rel: 'apple-touch-icon.png', w: 180, h: 180, opaque: true },
        { rel: 'assets/icons/icon-192.png', w: 192, h: 192, opaque: true },
        { rel: 'assets/icons/icon-512.png', w: 512, h: 512, opaque: true },
        { rel: 'assets/icons/icon-192-maskable.png', w: 192, h: 192, opaque: true },
        { rel: 'assets/icons/icon-512-maskable.png', w: 512, h: 512, opaque: true }
    ];

    for (const spec of expectedPngs) {
        const full = path.join(ROOT, spec.rel);
        assert.ok(fs.existsSync(full), `${spec.rel} must exist`);
        const ihdr = readPngIhdr(full);
        assert.equal(ihdr.width, spec.w, `${spec.rel} width must be ${spec.w}`);
        assert.equal(ihdr.height, spec.h, `${spec.rel} height must be ${spec.h}`);
        if (spec.opaque) {
            assert.equal(ihdr.colorType, 2, `${spec.rel} must be opaque RGB (colorType 2, no alpha channel)`);
        }
        assert.ok(ihdr.bytes > 5000, `${spec.rel} should contain rendered artwork (${ihdr.bytes} bytes)`);
    }
});

test('manifest.json defines complete Android/Chrome standalone PWA config with separated any & maskable icons', () => {
    const manifestPath = path.join(ROOT, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    assert.equal(manifest.name, 'Terminal Software');
    assert.equal(manifest.short_name, 'Terminal');
    assert.ok(manifest.short_name.length <= 12, 'short_name must be <= 12 chars');
    assert.equal(manifest.start_url, '/index.html');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.orientation, 'portrait-primary');
    assert.equal(manifest.background_color, '#020617');
    assert.equal(manifest.theme_color, '#020617');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length === 4, 'manifest must define 4 icons');

    const byKey = new Map(manifest.icons.map((i) => [`${i.src}|${i.sizes}|${i.purpose}`, i]));
    const requiredIcons = [
        '/assets/icons/icon-192.png|192x192|any',
        '/assets/icons/icon-512.png|512x512|any',
        '/assets/icons/icon-192-maskable.png|192x192|maskable',
        '/assets/icons/icon-512-maskable.png|512x512|maskable'
    ];
    for (const key of requiredIcons) {
        assert.ok(byKey.has(key), `manifest missing icon entry: ${key}`);
        const src = key.split('|')[0];
        assert.ok(fs.existsSync(path.join(ROOT, src.replace(/^\//, ''))), `manifest icon missing on disk: ${src}`);
    }
});

test('All root, game, and tutorial HTML pages include raw PWA head meta and icon tags with zero legacy tags', () => {
    const subdirs = [
        'gridiron', 'hardwood', 'baseball', 'hockey', 'nascar', 'sportsbook',
        'poker', 'blackjack', 'solitaire', 'freecell', 'lastcard', 'sudoku',
        'Terminal_Tetris', 'chess', 'checkers', 'tutorials'
    ];
    const skip = new Set(['google92fb6e053c3e37e0.html']);
    const pages = [];

    for (const file of fs.readdirSync(ROOT)) {
        if (file.endsWith('.html') && !skip.has(file)) {
            pages.push({ rel: file, prefix: '/' });
        }
    }
    for (const dir of subdirs) {
        const dirPath = path.join(ROOT, dir);
        if (!fs.existsSync(dirPath)) continue;
        for (const file of fs.readdirSync(dirPath)) {
            if (file.endsWith('.html')) {
                pages.push({ rel: path.join(dir, file), prefix: '../' });
            }
        }
    }

    assert.ok(pages.length >= 55, `expected at least 55 HTML pages, found ${pages.length}`);

    for (const { rel, prefix } of pages) {
        const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] || '';
        assert.ok(head.length > 0, `${rel} must contain <head>`);
        assert.ok(head.includes('viewport-fit=cover'), `${rel} missing viewport-fit=cover`);
        assert.ok(head.includes('<meta name="theme-color" content="#020617">'), `${rel} missing theme-color`);
        assert.ok(head.includes('<meta name="apple-mobile-web-app-capable" content="yes">'), `${rel} missing apple-mobile-web-app-capable`);
        assert.ok(head.includes('<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'), `${rel} missing black-translucent status bar`);
        if (rel === 'games.html' || rel === 'freecell/index.html') {
            assert.ok(head.includes('<meta name="apple-mobile-web-app-title" content="Terminal Arcade">'), `${rel} missing Terminal Arcade apple-mobile-web-app-title`);
            assert.ok(head.includes('<link rel="manifest" href="/arcade-manifest.json">'), `${rel} missing /arcade-manifest.json link`);
        } else {
            assert.ok(head.includes('<meta name="apple-mobile-web-app-title" content="Terminal">'), `${rel} missing apple-mobile-web-app-title`);
            assert.ok(head.includes(`<link rel="manifest" href="${prefix}manifest.json">`), `${rel} missing manifest link`);
        }
        const arcadeIconPages = new Set([
            'games.html',
            'freecell/index.html',
            'gridiron/index.html',
            'hardwood/index.html',
            'baseball/index.html',
            'hockey/index.html',
            'nascar/index.html',
            'sportsbook/index.html'
        ]);
        if (arcadeIconPages.has(rel)) {
            assert.ok(head.includes('<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,'), `${rel} missing inline arcade SVG favicon`);
            assert.ok(head.includes('<link rel="icon" type="image/png" href="/assets/icons/arcade-icon.png">'), `${rel} missing arcade PNG icon`);
            assert.ok(head.includes('<link rel="apple-touch-icon" href="/assets/icons/arcade-icon.png">'), `${rel} missing arcade apple-touch-icon`);
        } else {
            assert.ok(head.includes(`<link rel="icon" type="image/svg+xml" href="${prefix}favicon.svg">`), `${rel} missing SVG favicon`);
            assert.ok(head.includes(`<link rel="apple-touch-icon" sizes="180x180" href="${prefix}assets/icons/apple-touch-icon.png">`), `${rel} missing 180x180 apple-touch-icon`);
        }
        assert.ok(!/msapplication-/i.test(head), `${rel} should not contain outdated msapplication tags`);
        assert.ok(!/assets\/images\/favicon\.png/i.test(head), `${rel} should not reference legacy favicon.png in head`);
    }
});

test('Service worker bumps cache version and enforces Network-First for HTML, JS, and CSS', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert.ok(!sw.includes("'terminal-cache-v1'"), 'sw.js cache version must be bumped from v1');
    assert.match(sw, /const\s+CACHE_NAME\s*=\s*['"]terminal-arcade-cache-v1['"]/);
    assert.match(sw, /caches\.keys\(\)/);
    assert.match(sw, /caches\.delete/);
    assert.match(sw, /\.endsWith\(['"]\.html['"]\)/);
    assert.match(sw, /\.endsWith\(['"]\.js['"]\)/);
    assert.match(sw, /\.endsWith\(['"]\.css['"]\)/);
    assert.match(sw, /fetch\(req,\s*\{\s*cache:\s*['"]no-cache['"]\s*\}\)/);
});

test('components.js injects mobile PWA safe-area polish, 16px input zoom guard, dark fade-in, SW registration, and install UI', () => {
    const js = fs.readFileSync(path.join(ROOT, 'assets/js/components.js'), 'utf8');
    assert.ok(js.includes('terminal-pwa-polish'));
    assert.ok(js.includes('overscroll-behavior-y: none'));
    assert.ok(js.includes('-webkit-tap-highlight-color: transparent'));
    assert.ok(js.includes('env(safe-area-inset-top'));
    assert.ok(js.includes('env(safe-area-inset-bottom'));
    assert.ok(js.includes('font-size: max(16px, 1rem) !important'));
    assert.ok(js.includes('terminalPwaFadeIn'));
    assert.ok(js.includes('beforeinstallprompt'));
    assert.ok(js.includes('window._deferredInstallPrompt'));
    assert.ok(js.includes('terminal_pwa_dismissed'));
    assert.ok(js.includes('INSTALL TERMINAL SOFTWARE'));
    assert.ok(js.includes('Instant access to Terminal AI, Live Ledger &amp; 15 Arcade Games'));
    assert.ok(js.includes('Add to Home Screen'));
    assert.ok(js.includes('INSTALL APP'));
    assert.ok(js.includes('appinstalled'));
    assert.ok(js.includes("navigator.serviceWorker.register('/sw.js'"));
});

test('PWA install banner pure helpers enforce 7-day dismissal TTL, standalone detection, and iOS Safari detection', async () => {
    const vm = await import('node:vm');
    const js = fs.readFileSync(path.join(ROOT, 'assets/js/components.js'), 'utf8');
    const sandbox = {
        window: { location: { pathname: '/' }, addEventListener: () => {} },
        document: { addEventListener: () => {} },
        localStorage: { length: 0, getItem: () => null, setItem: () => {} },
        navigator: { userAgent: 'Mozilla/5.0' },
        console,
        setTimeout,
        clearTimeout,
    };
    vm.runInNewContext(js, sandbox);

    const { isTerminalStandaloneMode, isTerminalIOSSafari, isPwaBannerDismissedRecently, markPwaBannerDismissed } = sandbox.window;

    // 7-day dismissal logic
    const storeMap = new Map();
    const mockStorage = {
        getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
        setItem: (k, v) => storeMap.set(k, String(v)),
    };
    const t0 = 1_700_000_000_000;
    assert.equal(isPwaBannerDismissedRecently(mockStorage, t0), false);
    markPwaBannerDismissed(mockStorage, t0);
    assert.equal(storeMap.get('terminal_pwa_dismissed'), String(t0));
    assert.equal(isPwaBannerDismissedRecently(mockStorage, t0 + 6 * 24 * 60 * 60 * 1000), true);
    assert.equal(isPwaBannerDismissedRecently(mockStorage, t0 + 7 * 24 * 60 * 60 * 1000 + 1), false);

    // Standalone detection
    assert.equal(isTerminalStandaloneMode({ matchMedia: () => ({ matches: true }), navigator: {} }), true);
    assert.equal(isTerminalStandaloneMode({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } }), true);
    assert.equal(isTerminalStandaloneMode({ matchMedia: () => ({ matches: false }), navigator: { standalone: false } }), false);

    // iOS Safari detection
    assert.equal(isTerminalIOSSafari({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', standalone: false }), true);
    assert.equal(isTerminalIOSSafari({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', standalone: true }), false);
    assert.equal(isTerminalIOSSafari({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', standalone: false }), false);

    // Third-party browser extension error guard (e.g., MetaMask inpage.js)
    const { isThirdPartyExtensionError } = sandbox.window;
    assert.equal(typeof isThirdPartyExtensionError, 'function');
    assert.equal(
        isThirdPartyExtensionError({
            reason: {
                message: 'i: Failed to connect to MetaMask',
                stack: 'Error: Failed to connect to MetaMask\n    at Object.connect (chrome-extension://nkbihfbeogaeaoehlefnkodbefgpgknn/scripts/inpage.js:9:5362)'
            }
        }),
        true
    );
    assert.equal(
        isThirdPartyExtensionError({
            filename: 'chrome-extension://nkbihfbeogaeaoehlefnkodbefgpgknn/scripts/inpage.js',
            message: 'Script error.'
        }),
        true
    );
    assert.equal(
        isThirdPartyExtensionError({
            reason: new TypeError('Cannot read properties of undefined'),
            filename: 'http://localhost:3000/freecell/freecell-engine.js'
        }),
        false
    );
});

test('Greenbar scoped manifest.json, opaque emerald shield PNG icons, sw.js, and index.html are properly configured', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'greenbar/manifest.json'), 'utf8'));
    const webmanifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'greenbar/manifest.webmanifest'), 'utf8'));
    const srcManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'greenbar-app-main/public/manifest.json'), 'utf8'));
    const srcWebmanifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'greenbar-app-main/public/manifest.webmanifest'), 'utf8'));
    assert.deepEqual(manifest, srcManifest, 'greenbar/manifest.json must match greenbar-app-main/public/manifest.json');
    assert.deepEqual(manifest, webmanifest, 'greenbar/manifest.webmanifest must match greenbar/manifest.json');
    assert.deepEqual(manifest, srcWebmanifest, 'greenbar-app-main/public/manifest.webmanifest must match manifest.json');
    assert.equal(manifest.id, '/greenbar/');
    assert.equal(manifest.name, 'GreenBar: Personal Finance');
    assert.equal(manifest.short_name, 'GreenBar');
    assert.equal(
        manifest.description,
        'Personal finance, rollover budgets, and net worth tracking with CSV/PDF imports or optional bank sync.'
    );
    assert.equal(manifest.start_url, '/greenbar/');
    assert.equal(manifest.scope, '/greenbar/');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.orientation, 'any');
    assert.deepEqual(manifest.categories, ['finance', 'productivity']);
    assert.equal(manifest.lang, 'en-US');
    assert.equal(manifest.dir, 'ltr');
    assert.equal(manifest.prefer_related_applications, false);
    assert.equal(manifest.background_color, '#f8fafc');
    assert.equal(manifest.theme_color, '#059669');
    assert.equal(manifest.icons.length, 4);

    for (const icon of manifest.icons) {
        assert.ok(icon.src.startsWith('/greenbar/'), `Icon src must be scoped under /greenbar/: ${icon.src}`);
        const outPath = path.join(ROOT, icon.src.replace(/^\//, ''));
        const pubPath = path.join(ROOT, 'greenbar-app-main/public', icon.src.replace(/^\/greenbar\//, ''));
        assert.ok(fs.existsSync(outPath), `Build output icon missing: ${outPath}`);
        assert.ok(fs.existsSync(pubPath), `Public source icon missing: ${pubPath}`);
    }

    const iconSpecs = [
        { rel: 'greenbar/icons/apple-touch-icon.png', w: 180, h: 180 },
        { rel: 'greenbar/icons/icon-192.png', w: 192, h: 192 },
        { rel: 'greenbar/icons/icon-512.png', w: 512, h: 512 },
        { rel: 'greenbar/icons/icon-192-maskable.png', w: 192, h: 192 },
        { rel: 'greenbar/icons/icon-512-maskable.png', w: 512, h: 512 },
    ];
    for (const spec of iconSpecs) {
        const full = path.join(ROOT, spec.rel);
        assert.ok(fs.existsSync(full), `${spec.rel} must exist`);
        const ihdr = readPngIhdr(full);
        assert.equal(ihdr.width, spec.w);
        assert.equal(ihdr.height, spec.h);
        assert.equal(ihdr.colorType, 2, `${spec.rel} must be opaque RGB`);
    }

    const gbHtml = fs.readFileSync(path.join(ROOT, 'greenbar/index.html'), 'utf8');
    const gbSrcHtml = fs.readFileSync(path.join(ROOT, 'greenbar-app-main/index.html'), 'utf8');
    const gb404Html = fs.readFileSync(path.join(ROOT, 'greenbar/404.html'), 'utf8');
    assert.equal(gb404Html, gbHtml, 'greenbar/404.html must match greenbar/index.html');
    for (const html of [gbHtml, gbSrcHtml]) {
        assert.ok(html.includes('<link rel="manifest" href="/greenbar/manifest.json" />'));
        assert.ok(html.includes('<link rel="canonical" href="https://terminalsoftware.online/greenbar/" />'));
        assert.ok(html.includes('<meta name="theme-color" content="#059669" />'));
        assert.ok(html.includes('<meta name="apple-mobile-web-app-title" content="GreenBar" />'));
        assert.ok(html.includes('<link rel="apple-touch-icon" sizes="180x180" href="/greenbar/icons/apple-touch-icon.png" />'));
        assert.ok(html.includes('<script src="/greenbar/pwa-install.js"></script>'));
        assert.ok(html.includes("register('/greenbar/sw.js', { scope: '/greenbar/'"));
    }

    const gbSw = fs.readFileSync(path.join(ROOT, 'greenbar/sw.js'), 'utf8');
    const gbSrcSw = fs.readFileSync(path.join(ROOT, 'greenbar-app-main/public/sw.js'), 'utf8');
    assert.equal(gbSw, gbSrcSw, 'greenbar/sw.js must match greenbar-app-main/public/sw.js');
    assert.ok(gbSw.includes("/greenbar/"));
    assert.ok(gbSw.includes("fetch(req, { cache: 'no-cache' })"));
    assert.ok(gbSw.includes('url.origin !== self.location.origin'));
    assert.ok(gbSw.includes('session_id'));
});

test('Greenbar pwa-install.js pure helpers enforce 7-day dismissal TTL, standalone mode, iOS Safari detection, and exact UI copy', async () => {
    const vm = await import('node:vm');
    const js = fs.readFileSync(path.join(ROOT, 'greenbar/pwa-install.js'), 'utf8');
    assert.ok(js.includes('window._greenbarInstallPrompt'));
    assert.ok(js.includes('greenbar_pwa_dismissed'));
    assert.ok(js.includes('Install Greenbar'));
    assert.ok(js.includes('Track your net worth, budgets &amp; cashflow in one tap'));
    assert.ok(js.includes('Add to Home Screen'));
    assert.ok(js.includes("register('/greenbar/sw.js', { scope: '/greenbar/'"));
    assert.ok(js.includes('appinstalled'));

    const sandbox = {
        window: { location: { pathname: '/greenbar/' } },
        document: {},
        localStorage: { getItem: () => null, setItem: () => {} },
        navigator: { userAgent: 'Mozilla/5.0' },
        console,
        setTimeout,
        clearTimeout,
    };
    vm.runInNewContext(js, sandbox);

    const { isGreenbarStandalone, isGreenbarIOSSafari, isGreenbarDismissedRecently, markGreenbarDismissed } = sandbox.window;
    const map = new Map();
    const store = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
    const t0 = 1_700_000_000_000;
    assert.equal(isGreenbarDismissedRecently(store, t0), false);
    markGreenbarDismissed(store, t0);
    assert.equal(map.get('greenbar_pwa_dismissed'), String(t0));
    assert.equal(isGreenbarDismissedRecently(store, t0 + 6 * 24 * 60 * 60 * 1000), true);
    assert.equal(isGreenbarDismissedRecently(store, t0 + 7 * 24 * 60 * 60 * 1000 + 1), false);

    assert.equal(isGreenbarStandalone({ matchMedia: () => ({ matches: true }), navigator: {} }), true);
    assert.equal(isGreenbarStandalone({ matchMedia: () => ({ matches: false }), navigator: { standalone: false } }), false);
    assert.equal(isGreenbarIOSSafari({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)', standalone: false }), true);
    assert.equal(isGreenbarIOSSafari({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)', standalone: true }), false);
});

test('Site-wide html/body rules use overflow-x: clip (never overflow-x: hidden) and inactive overlays use pointer-events-none', () => {
    const componentsJs = fs.readFileSync(path.join(ROOT, 'assets/js/components.js'), 'utf8');
    const pwaStyleBlock = componentsJs.match(/styleEl\.id\s*=\s*'terminal-pwa-polish'[\s\S]*?`;/)?.[0] || '';
    assert.ok(pwaStyleBlock.length > 0, 'terminal-pwa-polish style block must exist');
    assert.ok(!/overflow-x:\s*hidden/i.test(pwaStyleBlock), 'terminal-pwa-polish must NOT set overflow-x: hidden');
    assert.match(pwaStyleBlock, /html\s*\{[^}]*overflow-x:\s*clip/i);
    assert.match(pwaStyleBlock, /html\s*\{[^}]*overflow-y:\s*auto/i);
    assert.match(pwaStyleBlock, /html\s*\{[^}]*height:\s*auto/i);
    assert.match(pwaStyleBlock, /body\s*\{[^}]*overflow-x:\s*clip/i);
    assert.match(pwaStyleBlock, /body\s*\{[^}]*overflow-y:\s*visible/i);
    assert.match(pwaStyleBlock, /body\s*\{[^}]*min-height:\s*100svh/i);
    assert.ok(componentsJs.includes('id="terminal-ai-modal" class="hidden pointer-events-none'));
    assert.ok(componentsJs.includes('id="terminal-auth-modal" class="hidden pointer-events-none'));
    assert.ok(componentsJs.includes('opacity-0 invisible pointer-events-none group-hover:opacity-100 group-hover:visible group-hover:pointer-events-auto'));

    const dashCss = fs.readFileSync(path.join(ROOT, 'assets/css/dashboard.css'), 'utf8');
    assert.match(dashCss, /html\s*\{[^}]*overflow-x:\s*clip/i);
    assert.match(dashCss, /body\s*\{[^}]*overflow-x:\s*clip/i);

    const dirs = [
        '.', 'gridiron', 'hardwood', 'baseball', 'hockey', 'nascar', 'sportsbook',
        'poker', 'blackjack', 'solitaire', 'freecell', 'lastcard', 'sudoku',
        'Terminal_Tetris', 'chess', 'checkers', 'tutorials'
    ];
    for (const d of dirs) {
        const dirPath = path.join(ROOT, d);
        if (!fs.existsSync(dirPath)) continue;
        for (const f of fs.readdirSync(dirPath)) {
            if (!f.endsWith('.html')) continue;
            const rel = d === '.' ? f : path.join(d, f);
            const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
            assert.ok(!/<body\b[^>]*\boverflow-x-hidden\b/i.test(html), `${rel} <body> must not use overflow-x-hidden`);
            assert.ok(!/overflow-x:\s*hidden/i.test(html), `${rel} must not use inline overflow-x: hidden`);
        }
    }
});

test('server.js injects early head third-party extension guard idempotently and skips /greenbar/', async () => {
    const { createRequire } = await import('node:module');
    const req = createRequire(import.meta.url);
    const { injectEarlyExtensionGuard, resolveServedHtmlFile } = req(path.join(ROOT, 'server.js'));

    const sample = '<!DOCTYPE html><html><head>\n<meta charset="UTF-8"></head><body></body></html>';
    const injected = injectEarlyExtensionGuard(sample);
    assert.ok(injected.includes('data-terminal-ext-guard="1"'));
    assert.ok(injected.indexOf('data-terminal-ext-guard="1"') < injected.indexOf('<meta charset="UTF-8">'));

    // Idempotent — must not inject twice
    const injectedTwice = injectEarlyExtensionGuard(injected);
    assert.equal(injectedTwice, injected);

    // Resolves site HTML pages while skipping /greenbar/
    assert.ok(resolveServedHtmlFile('/index.html')?.endsWith('index.html'));
    assert.ok(resolveServedHtmlFile('/solitaire/')?.endsWith(path.join('solitaire', 'index.html')));
    assert.equal(resolveServedHtmlFile('/greenbar/'), null);
    assert.equal(resolveServedHtmlFile('/greenbar/index.html'), null);
});




