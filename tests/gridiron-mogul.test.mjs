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

    const ok = await gm.submitWaitlistSignup('Owner@Gridiron.io', 'Apple / iOS', fakeStorage);
    assert.equal(ok.ok, true);
    assert.equal(ok.payload.email, 'owner@gridiron.io');
    assert.equal(ok.payload.platform, 'Apple / iOS');
    assert.equal(ok.payload.product, 'gridiron-mogul');

    assert.equal(gm.normalizePlatform('PC / Mac (Steam)'), 'PC / Mac (Steam)');
    assert.equal(gm.normalizePlatform('PC / Mac (itch.io)'), 'PC / Mac (itch.io)');
    assert.equal(gm.normalizePlatform('Android'), 'Android');
    assert.equal(gm.normalizePlatform('Web / PWA'), 'Web / PWA');
    assert.equal(gm.normalizePlatform('unknown'), 'PC / Mac (Steam)');

    const saved = gm.readSavedWaitlist(fakeStorage);
    assert.equal(saved.email, 'owner@gridiron.io');
    assert.equal(saved.platform, 'Apple / iOS');
});

test('getNextSlideIndex wraps circularly across all 4 showcase slides', () => {
    assert.equal(gm.SHOWCASE_SLIDES.length, 4);
    assert.equal(gm.getNextSlideIndex(0, -1, 4), 3);
    assert.equal(gm.getNextSlideIndex(3, 1, 4), 0);
    assert.equal(gm.getNextSlideIndex(1, 1, 4), 2);
    for (const slide of gm.SHOWCASE_SLIDES) {
        assert.ok(!/v7\.|Super Bowl|Lombardi/i.test(slide.eyebrow + ' ' + slide.description + ' ' + slide.metrics.join(' ')));
    }
});

test('GRIDIRON_DEV_DIARIES and resolveInitialDiaryQuarter support 4 Quarters, Q1 banner, full essay, and deep-linking', () => {
    assert.equal(gm.GRIDIRON_DEV_DIARIES.length, 4);
    assert.equal(gm.GRIDIRON_DEV_DIARIES[0].id, 'q1');
    assert.equal(gm.GRIDIRON_DEV_DIARIES[0].locked, false);
    assert.equal(gm.GRIDIRON_DEV_DIARIES[0].bannerImage, 'assets/img/dev-diary-q1.jpg');
    assert.ok(fs.existsSync(path.join(ROOT, 'assets/img/dev-diary-q1.jpg')));
    assert.equal(gm.GRIDIRON_DEV_DIARIES[0].articleBlocks.length, 7);
    assert.equal(gm.GRIDIRON_DEV_DIARIES[0].ctaPrimaryLabel, '★ WISHLIST & JOIN PLAYTEST ON STEAM');
    assert.equal(gm.GRIDIRON_DEV_DIARIES[0].ctaSecondaryLabel, 'JOIN DISCUSSION ON STEAM HUB ↗');
    assert.equal(gm.GRIDIRON_DEV_DIARIES[1].locked, true);
    assert.equal(gm.GRIDIRON_DEV_DIARIES[2].locked, true);
    assert.equal(gm.GRIDIRON_DEV_DIARIES[3].locked, true);

    assert.deepEqual(gm.resolveInitialDiaryQuarter('?diary=q1', ''), { id: 'q1', shouldScroll: true, autoExpand: true });
    assert.deepEqual(gm.resolveInitialDiaryQuarter('?diary=Q3', ''), { id: 'q3', shouldScroll: true, autoExpand: false });
    assert.deepEqual(gm.resolveInitialDiaryQuarter('', '#dev-diary'), { id: 'q1', shouldScroll: true, autoExpand: false });
    assert.deepEqual(gm.resolveInitialDiaryQuarter('', ''), { id: 'q1', shouldScroll: false, autoExpand: false });
});

test('gridiron-mogul.html, store.html, index.html, games.html, and og-gridiron-mogul.png wire Steam, Dev Diaries, and Jan 22 copy cleanly', () => {
    const gmHtml = fs.readFileSync(path.join(ROOT, 'gridiron-mogul.html'), 'utf8');
    assert.ok(gmHtml.includes('assets/gridiron-mogul/hero-skybox.webp'));
    assert.ok(gmHtml.includes('assets/gridiron-mogul/war-room.webp'));
    assert.ok(gmHtml.includes('assets/gridiron-mogul/logo.png'));
    assert.ok(gmHtml.includes('assets/img/dev-diary-q1.jpg'));
    assert.ok(gmHtml.includes('LAUNCHING JANUARY 22, 2027 • $9.99'));
    assert.ok(gmHtml.includes('OWN THE FRANCHISE.'));
    assert.ok(gmHtml.includes('RULE THE LEAGUE.'));
    assert.ok(gmHtml.includes('★ Wishlist on Steam'));
    assert.ok(gmHtml.includes('FREE STEAM PLAYTEST LIVE NOW'));
    assert.ok(gmHtml.includes('https://store.steampowered.com/app/5873880/Gridiron_Mogul/?utm_source=terminalsoftware&amp;utm_medium=website&amp;utm_campaign=gridiron_page'));
    assert.ok(gmHtml.includes('https://store.steampowered.com/widget/5873880/?utm_source=terminalsoftware&amp;utm_medium=steamwidget&amp;utm_campaign=gridiron_page'));
    assert.ok(gmHtml.includes('id="dev-diary"'));
    assert.ok(gmHtml.includes('FOUR QUARTERS'));
    assert.ok(gmHtml.includes('Join the Launch Waitlist'));
    assert.ok(gmHtml.includes('Dev Diaries'));
    assert.ok(gmHtml.includes('PC &amp; Mac (Steam &amp; itch.io)'));
    assert.ok(gmHtml.includes('Web PWA'));
    assert.ok(gmHtml.includes('Apple / iOS'));
    assert.ok(gmHtml.includes('6-Book'));
    assert.ok(gmHtml.includes('14-Team'));
    assert.ok(gmHtml.includes('Gridiron Bowl'));
    assert.ok(gmHtml.includes('zero microtransactions'));
    assert.ok(gmHtml.includes('Launching Jan 22, 2027 • $9.99'));
    assert.ok(gmHtml.includes('50-Season Dynasties &amp; Cross-Platform Saves'));
    assert.ok(!gmHtml.includes('20+ Year Dynasties'));
    assert.ok(gmHtml.includes('og-gridiron-mogul.png?v=2'));
    assert.ok(gmHtml.includes('Get Day-1 Early Access &amp; Launch Alert'));
    assert.ok(gmHtml.includes('id="global-nav"'));
    assert.ok(gmHtml.includes('id="global-footer"'));
    assert.ok(!/v7\.|Super Bowl|Lombardi|COMING SOON/i.test(gmHtml));

    const storeHtml = fs.readFileSync(path.join(ROOT, 'store.html'), 'utf8');
    assert.ok(storeHtml.includes('assets/gridiron-mogul/logo.png'));
    assert.ok(storeHtml.includes('LAUNCHING JAN 22, 2027 • STEAM PLAYTEST LIVE'));
    assert.ok(storeHtml.includes('Standalone • 50-Season Dynasty • Zero Microtransactions'));
    assert.ok(storeHtml.includes('PC &amp; Mac (Steam &amp; itch.io) • Web PWA • Android • Apple / iOS'));
    assert.ok(storeHtml.includes('Boardroom Ownership + 6-Book Master Ledger'));
    assert.ok(storeHtml.includes('320-Prospect Fog-of-War Scouting &amp; Weekly 3-Round Mock Drafts'));
    assert.ok(storeHtml.includes('★ WISHLIST ON STEAM'));
    assert.ok(storeHtml.includes('EXPLORE &amp; READ DEV DIARY'));
    assert.ok(storeHtml.includes('href="gridiron-mogul.html?diary=q1#dev-diary"'));

    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.ok(indexHtml.includes('id="home-gridiron-launch-ribbon"'));
    assert.ok(indexHtml.includes('JAN 22 • PLAYTEST LIVE'));
    assert.ok(indexHtml.includes('50-Season Pro Football Ownership &amp; GM Sim ($9.99, Zero MTX)'));
    assert.ok(indexHtml.includes('id="index-gridiron-mogul-card"'));
    assert.ok(indexHtml.includes('LAUNCHING JAN 22, 2027 • $9.99'));
    assert.ok(indexHtml.includes('href="gridiron-mogul.html"'));
    assert.ok(indexHtml.includes('https://store.steampowered.com/app/5873880/Gridiron_Mogul/'));
    assert.ok(indexHtml.includes('PC &amp; Mac (Steam &amp; itch.io) • Web PWA • Android • Apple / iOS'));

    const aiHtml = fs.readFileSync(path.join(ROOT, 'terminal-ai.html'), 'utf8');
    assert.ok(aiHtml.includes('7 LIVE DIVISIONS'));
    assert.ok(aiHtml.includes('id="ai-matrix-gridiron-mogul"'));
    assert.ok(aiHtml.includes('xl:col-start-2'));
    assert.ok(aiHtml.includes('JAN 22 • PLAYTEST LIVE'));
    assert.ok(aiHtml.includes('Pro Football Owner &amp; GM Sim • $9.99'));
    assert.ok(aiHtml.includes('href="gridiron-mogul.html"'));
    assert.ok(aiHtml.includes('utm_medium=terminal_ai'));

    const gamesHtml = fs.readFileSync(path.join(ROOT, 'games.html'), 'utf8');
    assert.ok(gamesHtml.includes('id="btn-arcade-gridiron-mogul"'));
    assert.ok(gamesHtml.includes('href="gridiron-mogul.html"'));
    assert.ok(gamesHtml.includes('Gridiron Mogul'));
    assert.ok(gamesHtml.includes('id="arcade-flagship-gridiron-mogul"'));
    assert.ok(gamesHtml.includes('JAN 22 • STEAM PLAYTEST LIVE'));
    assert.ok(gamesHtml.includes('★ WISHLIST &amp; PLAYTEST'));
    assert.ok(gamesHtml.includes('READ DEV DIARY →'));
    assert.ok(gamesHtml.includes('href="gridiron-mogul.html?diary=q1#dev-diary"'));
    assert.ok(gamesHtml.includes('utm_medium=terminal_arcade'));

    const ogPath = path.join(ROOT, 'assets/img/og-gridiron-mogul.png');
    const ogBuf = fs.readFileSync(ogPath);
    assert.equal(ogBuf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(ogBuf.readUInt32BE(16), 1200);
    assert.equal(ogBuf.readUInt32BE(20), 630);
    assert.ok(ogBuf.length < 409600, `og-gridiron-mogul.png size (${ogBuf.length}) should be < 400KB`);
});


