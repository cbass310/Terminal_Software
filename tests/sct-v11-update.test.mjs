import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ITCH_URL = 'https://terminal-software.itch.io/squared-circle-tycoon';
const STEAM_URL = 'https://store.steampowered.com/app/4517250/Squared_Circle_Tycoon/';
const APP_STORE_URL = 'https://apps.apple.com/us/app/squared-circle-tycoon-gm/id6761127127';

test('Global Winter Sale banner exists above navbar on index.html, squared-circle-tycoon.html, and store.html with zero Lemon Squeezy references', () => {
    for (const file of ['index.html', 'squared-circle-tycoon.html', 'store.html']) {
        const html = fs.readFileSync(file, 'utf8');
        assert.ok(!/lemon.?squeezy/i.test(html), `${file} must not contain any Lemon Squeezy references`);

        const bannerMatch = html.match(/<div id="winter-sale-banner"[\s\S]*?<\/div>\s*<\/div>/);
        assert.ok(bannerMatch, `${file} must contain #winter-sale-banner`);
        const bannerText = bannerMatch[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        assert.ok(
            bannerText.includes('WINTER SALE: SQUARED CIRCLE TYCOON v1.1.0 IS 10% OFF ACROSS ALL STORES THROUGH JANUARY 7TH!'),
            `${file} banner must display exact Winter Sale message (got: ${bannerText})`
        );
        assert.ok(bannerMatch[0].includes('store.html'), `${file} banner must link to store.html`);
        assert.ok(bannerMatch[0].includes('GET IT NOW'), `${file} banner must include GET IT NOW CTA`);

        const bannerIdx = html.indexOf('id="winter-sale-banner"');
        const navIdx = html.indexOf('<nav id="global-nav"');
        assert.ok(bannerIdx > -1 && navIdx > bannerIdx, `${file} #winter-sale-banner must sit cleanly above #global-nav`);
    }
});

test('index.html announces Squared Circle Tycoon v1.1.0 update with CTAs and itch.io Android copy', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    const calloutMatch = html.match(/<section id="sct-v11-announcement"[\s\S]*?<\/section>/);
    assert.ok(calloutMatch, 'index.html must contain #sct-v11-announcement');
    const callout = calloutMatch[0];

    assert.ok(callout.includes('v1.1.0 UPDATE OUT NOW'), 'Callout must display v1.1.0 UPDATE OUT NOW');
    assert.ok(callout.includes('PC (Steam &amp; itch.io)'), 'Callout must highlight PC (Steam & itch.io)');
    assert.ok(callout.includes('Android (itch.io)'), 'Callout must highlight Android (itch.io)');
    assert.ok(callout.includes('Apple App Store'), 'Callout must highlight Apple App Store rollout');
    assert.ok(callout.includes('href="squared-circle-tycoon.html"'), 'Primary CTA must link to squared-circle-tycoon.html');
    assert.ok(callout.includes('href="store.html"'), 'Secondary button must link to store.html');
});

test('squared-circle-tycoon.html displays v1.1.0 LIVE + 10% OFF badges, patch notes, and itch.io Android links', () => {
    const html = fs.readFileSync('squared-circle-tycoon.html', 'utf8');

    assert.ok(html.includes('id="sct-v11-live-badge"') && html.includes('v1.1.0 LIVE'), 'Hero must display v1.1.0 LIVE badge');
    assert.ok(html.includes('id="sct-sale-badge"') && html.includes('10% OFF UNTIL JAN 7'), 'Hero must display 10% OFF UNTIL JAN 7 badge');
    assert.ok(html.includes(ITCH_URL), 'Android links must point to itch.io');
    assert.ok(html.includes(STEAM_URL), 'Steam link preserved');
    assert.ok(html.includes(APP_STORE_URL), 'App Store link preserved');

    const patchMatch = html.match(/<section id="whats-new-v11"[\s\S]*?<\/section>/);
    assert.ok(patchMatch, 'Page must include #whats-new-v11 section');
    const patchSection = patchMatch[0];

    assert.ok(patchSection.includes("WHAT'S NEW IN") && patchSection.includes('v1.1'));
    assert.ok(patchSection.includes('Refined Gameplay &amp; Booking Flow'));
    assert.ok(patchSection.includes('Post-Show Weekly GM Recap pacing'));
    assert.ok(patchSection.includes('Upgraded Global Network &amp; Account Sync'));
    assert.ok(patchSection.includes('Google and Apple Sign-In via Supabase'));
    assert.ok(patchSection.includes('Executive UI &amp; Mobile Polish'));
    assert.ok(patchSection.includes('Executive Ledger &amp; Social Feed'));
    assert.ok(patchSection.includes('Expanded Platform Availability'));
    assert.ok(patchSection.includes('Available now on Steam (Windows), itch.io (Windows &amp; Android APK), and Apple App Store (iOS).'));

    const featuresMatch = html.match(/<section id="features"[\s\S]*?<\/section>/);
    assert.ok(featuresMatch, 'Existing #features section must remain intact');
    assert.ok(featuresMatch[0].includes('Live Booking Engine'));
    assert.ok(featuresMatch[0].includes('Dynamic Economy'));
    assert.ok(featuresMatch[0].includes('Roster Management'));
});

test('store.html shows v1.1.0 and 10% OFF UNTIL JAN 7 badges across PC, Android (itch.io), and iOS cards with Pay Once note', () => {
    const html = fs.readFileSync('store.html', 'utf8');
    const sctMatch = html.match(/<section id="squared-circle-tycoon-section"[\s\S]*?<\/section>/);
    assert.ok(sctMatch, 'store.html must include #squared-circle-tycoon-section');
    const sct = sctMatch[0];

    const v11Matches = sct.match(/v1\.1\.0/g) || [];
    assert.ok(v11Matches.length >= 6, `Expected v1.1.0 across header, PC, Android, and iOS cards (found ${v11Matches.length})`);

    const saleMatches = sct.match(/10% OFF UNTIL JAN 7/g) || [];
    assert.ok(saleMatches.length >= 5, `Expected 10% OFF UNTIL JAN 7 across section header, PC, Android, and iOS cards (found ${saleMatches.length})`);

    const itchMatches = sct.match(new RegExp(ITCH_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || [];
    assert.ok(itchMatches.length >= 2, `Expected itch.io checkout links on both PC and Android cards (found ${itchMatches.length})`);

    assert.ok(sct.includes(STEAM_URL), 'PC Steam link preserved');
    assert.ok(sct.includes(APP_STORE_URL), 'iOS App Store link preserved');
    assert.ok(sct.includes('Pay Once, Play Forever'), 'Must confirm Pay Once, Play Forever');
    assert.ok(sct.includes('zero pay-to-win microtransactions'), 'Must confirm zero pay-to-win microtransactions');
});
