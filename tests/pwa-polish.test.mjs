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
        'poker', 'blackjack', 'solitaire', 'lastcard', 'sudoku',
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
        assert.ok(head.includes('<meta name="apple-mobile-web-app-title" content="Terminal">'), `${rel} missing apple-mobile-web-app-title`);
        assert.ok(head.includes(`<link rel="icon" type="image/svg+xml" href="${prefix}favicon.svg">`), `${rel} missing SVG favicon`);
        assert.ok(head.includes(`<link rel="apple-touch-icon" sizes="180x180" href="${prefix}assets/icons/apple-touch-icon.png">`), `${rel} missing 180x180 apple-touch-icon`);
        assert.ok(head.includes(`<link rel="manifest" href="${prefix}manifest.json">`), `${rel} missing manifest link`);
        assert.ok(!/msapplication-/i.test(head), `${rel} should not contain outdated msapplication tags`);
        assert.ok(!/assets\/images\/favicon\.png/i.test(head), `${rel} should not reference legacy favicon.png in head`);
    }
});

test('Service worker bumps cache version and enforces Network-First for HTML, JS, and CSS', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert.ok(!sw.includes("'terminal-cache-v1'"), 'sw.js cache version must be bumped from v1');
    assert.match(sw, /const\s+CACHE_NAME\s*=\s*['"]terminal-software-v[^'"]+['"]/);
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
});

