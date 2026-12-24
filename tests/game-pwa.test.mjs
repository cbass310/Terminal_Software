import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const gamePwa = require('../assets/js/game-pwa.js');

const ROOT = path.resolve(import.meta.dirname, '..');

const PLAYABLE_GAME_DIRS = [
    'gridiron',
    'hardwood',
    'baseball',
    'hockey',
    'nascar',
    'sportsbook',
    'poker',
    'blackjack',
    'solitaire',
    'freecell',
    'lastcard',
    'sudoku',
    'trace',
    'Terminal_Tetris',
    'chess',
    'checkers',
    'yatzy',
    'shut-the-box'
];

test('game-pwa.js detects standalone mode, resolves game title, and builds 2-step iOS install guide', () => {
    assert.equal(gamePwa.detectStandaloneMode({ matchMedia: () => ({ matches: true }), navigator: {} }), true);
    assert.equal(gamePwa.detectStandaloneMode({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } }), true);
    assert.equal(gamePwa.detectStandaloneMode({ matchMedia: () => ({ matches: false }), navigator: { standalone: false } }), false);

    const mockDoc = {
        querySelector: (sel) => (sel === 'meta[name="apple-mobile-web-app-title"]' ? { getAttribute: () => 'FreeCell' } : null),
        title: 'Terminal FreeCell | Terminal Software'
    };
    assert.equal(gamePwa.resolveGameTitle(mockDoc), 'FreeCell');

    const markup = gamePwa.buildInstallGuideMarkup('FreeCell');
    assert.match(markup, /INSTALL FREECELL/);
    assert.match(markup, /Tap the <strong>Share<\/strong> button/);
    assert.match(markup, /Add to Home Screen/);
    assert.match(markup, /Opens straight into <strong>FreeCell<\/strong>/);
});

test('all 18 playable game folders have valid scoped manifests, verified existing icon paths, and wired HTML tags', () => {
    for (const dir of PLAYABLE_GAME_DIRS) {
        const manifestPath = path.join(ROOT, dir, 'manifest.json');
        assert.equal(fs.existsSync(manifestPath), true, `Missing manifest.json in ${dir}`);

        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        assert.equal(manifest.id, `/${dir}/`);
        assert.equal(manifest.start_url, `/${dir}/index.html?source=pwa`);
        assert.equal(manifest.scope, `/${dir}/`);
        assert.equal(manifest.display, 'standalone');
        assert.equal(manifest.orientation, 'portrait-primary');
        assert.equal(manifest.background_color, '#020617');
        assert.equal(manifest.theme_color, '#020617');
        assert.ok(manifest.name && manifest.name.length > 0, `Empty name in ${dir}`);
        assert.ok(manifest.short_name && manifest.short_name.length <= 12, `short_name too long in ${dir}: ${manifest.short_name}`);
        assert.ok(manifest.description && manifest.description.length > 10, `Missing description in ${dir}`);

        assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, `Missing icons in ${dir}`);
        for (const icon of manifest.icons) {
            const relIcon = icon.src.replace(/^\//, '');
            assert.equal(fs.existsSync(path.join(ROOT, relIcon)), true, `Icon missing on disk for ${dir}: ${icon.src}`);
        }

        const htmlPath = path.join(ROOT, dir, 'index.html');
        const html = fs.readFileSync(htmlPath, 'utf8');
        assert.match(html, new RegExp(`<link\\s+rel="manifest"\\s+href="/${dir}/manifest\\.json">`), `${dir}/index.html missing scoped manifest link`);
        assert.match(html, /<meta\s+name="apple-mobile-web-app-capable"\s+content="yes">/);
        assert.match(html, /<meta\s+name="apple-mobile-web-app-status-bar-style"\s+content="black-translucent">/);
        assert.match(html, new RegExp(`<meta\\s+name="apple-mobile-web-app-title"\\s+content="${manifest.short_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}">`));
        assert.match(html, /<link\s+rel="apple-touch-icon"\s+sizes="180x180"\s+href="\/assets\/icons\/apple-touch-icon\.png">/);
        assert.equal(fs.existsSync(path.join(ROOT, 'assets', 'icons', 'apple-touch-icon.png')), true);
        assert.match(html, /<script\s+src="\.\.\/assets\/js\/game-pwa\.js"\s+defer><\/script>/);
    }
});

test('games.html stays wired to unified /arcade-manifest.json and sw.js keeps manifests network-first', () => {
    const gamesHtml = fs.readFileSync(path.join(ROOT, 'games.html'), 'utf8');
    const arcadeManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'arcade-manifest.json'), 'utf8'));
    const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

    assert.match(gamesHtml, /<link\s+rel="manifest"\s+href="\/arcade-manifest\.json">/);
    assert.match(gamesHtml, /id="btn-arcade-install-app"/);
    assert.equal(arcadeManifest.start_url, '/games.html?source=pwa');
    assert.match(swJs, /endsWith\('manifest\.json'\)/);
});
