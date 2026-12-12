import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const gm = require('../assets/js/gridiron-mogul.js');

const ROOT = process.cwd();

test('Gridiron Mogul artwork assets exist on disk at exact requested paths', () => {
    const requiredAssets = [
        'assets/gridiron-mogul/hero-skybox.webp',
        'assets/gridiron-mogul/war-room.webp',
        'assets/gridiron-mogul/logo.png',
        'assets/gridiron-mogul/capsule-main.webp',
        'assets/gridiron-mogul/capsule-header.webp'
    ];
    for (const rel of requiredAssets) {
        const full = path.join(ROOT, rel);
        assert.ok(fs.existsSync(full), `missing required asset: ${rel}`);
        assert.ok(fs.statSync(full).size > 10000, `asset looks unexpectedly small: ${rel}`);
    }
});

test('validateWaitlistEmail accepts valid emails and rejects empty or malformed addresses', () => {
    assert.equal(gm.validateWaitlistEmail('owner@franchise.com').valid, true);
    assert.equal(gm.validateWaitlistEmail('  CBASS310@GMAIL.COM  ').email, 'cbass310@gmail.com');
    assert.equal(gm.validateWaitlistEmail('').valid, false);
    assert.equal(gm.validateWaitlistEmail('not-an-email').valid, false);
    assert.equal(gm.validateWaitlistEmail('bad@domain').valid, false);
});

test('submitWaitlistSignup persists valid entry and rejects invalid input cleanly', async () => {
    const mem = new Map();
    const fakeStorage = {
        getItem: (k) => (mem.has(k) ? mem.get(k) : null),
        setItem: (k, v) => mem.set(k, v)
    };

    const bad = await gm.submitWaitlistSignup('invalid', 'iOS', fakeStorage);
    assert.equal(bad.ok, false);
    assert.ok(bad.error.length > 0);
    assert.equal(gm.readSavedWaitlist(fakeStorage), null);

    const ok = await gm.submitWaitlistSignup('Owner@Gridiron.io', 'iOS', fakeStorage);
    assert.equal(ok.ok, true);
    assert.equal(ok.payload.email, 'owner@gridiron.io');
    assert.equal(ok.payload.platform, 'iOS');
    assert.equal(ok.payload.product, 'gridiron-mogul');

    const saved = gm.readSavedWaitlist(fakeStorage);
    assert.equal(saved.email, 'owner@gridiron.io');
    assert.equal(saved.platform, 'iOS');
});

test('getNextSlideIndex wraps circularly across all 4 showcase slides', () => {
    assert.equal(gm.SHOWCASE_SLIDES.length, 4);
    assert.equal(gm.getNextSlideIndex(0, -1, 4), 3);
    assert.equal(gm.getNextSlideIndex(3, 1, 4), 0);
    assert.equal(gm.getNextSlideIndex(1, 1, 4), 2);
});

test('gridiron-mogul.html, store.html, and games.html wire all required copy, assets, and relative links', () => {
    const gmHtml = fs.readFileSync(path.join(ROOT, 'gridiron-mogul.html'), 'utf8');
    assert.ok(gmHtml.includes('assets/gridiron-mogul/hero-skybox.webp'));
    assert.ok(gmHtml.includes('assets/gridiron-mogul/war-room.webp'));
    assert.ok(gmHtml.includes('assets/gridiron-mogul/logo.png'));
    assert.ok(gmHtml.includes('IN FINAL POLISH • COMING SOON'));
    assert.ok(gmHtml.includes('OWN THE FRANCHISE.'));
    assert.ok(gmHtml.includes('RULE THE LEAGUE.'));
    assert.ok(gmHtml.includes('Join the Launch Waitlist'));
    assert.ok(gmHtml.includes('Explore Features'));
    assert.ok(gmHtml.includes('Web / PWA'));
    assert.ok(gmHtml.includes('6-Book'));
    assert.ok(gmHtml.includes('14-Team'));
    assert.ok(gmHtml.includes("Owner's Suite &amp; Boardroom Politics"));
    assert.ok(gmHtml.includes('Isometric Stadium &amp; Practice HQ'));
    assert.ok(gmHtml.includes('Deep Roster &amp; Draft War Room'));
    assert.ok(gmHtml.includes('Living League &amp; Expansion'));
    assert.ok(gmHtml.includes('Cloud Dynasty Saves'));
    assert.ok(gmHtml.includes('Get Day-1 Early Access &amp; Launch Alert'));
    assert.ok(gmHtml.includes('id="global-nav"'));
    assert.ok(gmHtml.includes('id="global-footer"'));

    const storeHtml = fs.readFileSync(path.join(ROOT, 'store.html'), 'utf8');
    assert.ok(storeHtml.includes('assets/gridiron-mogul/logo.png'));
    assert.ok(storeHtml.includes('Pro Football Owner RPG &amp; Front-Office Simulator. Build a dynasty from the luxury box.'));
    assert.ok(storeHtml.includes('href="gridiron-mogul.html"'));
    assert.ok(storeHtml.includes('COMING SOON →'));

    const gamesHtml = fs.readFileSync(path.join(ROOT, 'games.html'), 'utf8');
    assert.ok(gamesHtml.includes('id="btn-arcade-gridiron-mogul"'));
    assert.ok(gamesHtml.includes('href="gridiron-mogul.html"'));
    assert.ok(gamesHtml.includes('Gridiron Mogul'));
});
