import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const gamesHtml = fs.readFileSync(path.join(ROOT, 'games.html'), 'utf8');

test('EVA Terminal RTS catalog entry includes required title, badges, description, feature tags, phosphor/amber theme, and embed URL', () => {
    const startIdx = gamesHtml.indexOf('const ARCADE_CATALOG =');
    const catalogBlock = gamesHtml.slice(startIdx, gamesHtml.indexOf('const ARCADE_CATEGORIES ='));
    const themesBlock = gamesHtml.slice(gamesHtml.indexOf('const ACCENT_THEMES ='), gamesHtml.indexOf('let activeArcadeCategory ='));

    const sandbox = {};
    vm.createContext(sandbox);
    vm.runInContext(`${catalogBlock}\n${themesBlock}\nthis.ARCADE_CATALOG = ARCADE_CATALOG; this.ACCENT_THEMES = ACCENT_THEMES;`, sandbox);

    const eva = sandbox.ARCADE_CATALOG.find(g => g.id === 'eva-terminal-rts');
    assert.ok(eva, 'eva-terminal-rts entry missing from ARCADE_CATALOG');
    assert.equal(eva.title, 'EVA TERMINAL RTS');
    assert.equal(eva.status, 'live');
    assert.equal(eva.embedUrl, 'https://cbass310.github.io/eva-terminal-rts/');
    assert.equal(eva.href, 'https://cbass310.github.io/eva-terminal-rts/');
    assert.equal(eva.ctaLabel, '[ PLAY NOW ]');
    assert.equal(eva.secondaryLabel, '[ OPEN IN NEW TAB ]');
    assert.equal(
        eva.description,
        'Command a 5-to-9 sector war room in this real-time-with-pause tactical bunker sim. Manage power grids, build Laser Obelisks, call Orbital Ion Cannons, and conquer a 3-mission roguelike theater campaign.'
    );

    assert.deepEqual(
        Array.from(eva.badges, b => b.label),
        ['NEW', 'STRATEGY / RTS', 'MOBILE READY']
    );
    assert.deepEqual(Array.from(eva.featureTags), [
        '3-Mission Campaign',
        'Quick Skirmish',
        'Global Leaderboard',
        'Zero Microtransactions'
    ]);

    const theme = sandbox.ACCENT_THEMES[eva.accent];
    assert.ok(theme, 'evaPhosphor theme missing from ACCENT_THEMES');
    assert.ok(theme.ctaBtn.includes('#33FF66'), 'Primary CTA must use phosphor green #33FF66');
    assert.ok(theme.pill.includes('#FFB000'), 'Secondary badge/accent must use amber #FFB000');
});

test('Seamless PWA embedded fullscreen overlay includes 40px top bar, safe-area insets, #0A0A0A backdrop, fullscreen/autoplay allow, and scroll lock', () => {
    assert.ok(gamesHtml.includes('id="arcade-embed-overlay"'));
    assert.ok(gamesHtml.includes('id="arcade-embed-bar"'));
    assert.ok(gamesHtml.includes('id="arcade-embed-iframe"'));
    assert.ok(gamesHtml.includes('height: 100dvh;'));
    assert.ok(gamesHtml.includes('height: 40px;'));
    assert.ok(gamesHtml.includes('env(safe-area-inset-top, 0px)'));
    assert.ok(gamesHtml.includes('env(safe-area-inset-bottom, 0px)'));
    assert.ok(gamesHtml.includes('background-color: #0A0A0A;'));
    assert.ok(gamesHtml.includes('allow="fullscreen; autoplay"'));
    assert.ok(gamesHtml.includes('[ ← BACK TO ARCADE ]'));
    assert.ok(gamesHtml.includes('EVA TERMINAL RTS'));
    assert.ok(gamesHtml.includes('// LIVE UPLINK'));
    assert.ok(gamesHtml.includes('[ FULLSCREEN ]'));
    assert.ok(gamesHtml.includes('id="btn-embed-external"'));
    assert.ok(gamesHtml.includes('function openArcadeEmbedPlayer('));
    assert.ok(gamesHtml.includes('function closeArcadeEmbedPlayer('));
    assert.ok(gamesHtml.includes('function toggleArcadeEmbedFullscreen('));
    assert.ok(gamesHtml.includes("document.body.style.overflow = 'hidden'"));
});
