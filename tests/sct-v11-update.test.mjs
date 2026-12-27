import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ITCH_URL = 'https://terminal-software.itch.io/squared-circle-tycoon';
const STEAM_URL = 'https://store.steampowered.com/app/4517250/Squared_Circle_Tycoon/';
const APP_STORE_URL = 'https://apps.apple.com/us/app/squared-circle-tycoon-gm/id6761127127';

test('Global v1.2 banner exists above navbar on index.html, squared-circle-tycoon.html, and store.html with zero Lemon Squeezy or crypto checkout references', () => {
    for (const file of ['index.html', 'squared-circle-tycoon.html', 'store.html']) {
        const html = fs.readFileSync(file, 'utf8');
        assert.ok(!/lemon.?squeezy/i.test(html), `${file} must not contain any Lemon Squeezy references`);
        assert.ok(!/\busdc\b/i.test(html), `${file} must not contain USDC crypto checkout buttons`);
        assert.ok(!/v1\.1(\.0)?/i.test(html), `${file} must not contain leftover SCT v1.1 references`);

        const bannerMatch = html.match(/<div id="winter-sale-banner"[\s\S]*?<\/div>\s*<\/div>/);
        assert.ok(bannerMatch, `${file} must contain #winter-sale-banner`);
        const bannerText = bannerMatch[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        assert.ok(
            bannerText.includes('v1.2 LIVE: SQUARED CIRCLE TYCOON v1.2 IS OUT NOW') && bannerText.includes('$4.99'),
            `${file} banner must display v1.2 LIVE and $4.99 pricing (got: ${bannerText})`
        );
        assert.ok(bannerMatch[0].includes('store.html'), `${file} banner must link to store.html`);
        assert.ok(bannerMatch[0].includes('GET IT NOW'), `${file} banner must include GET IT NOW CTA`);

        const bannerIdx = html.indexOf('id="winter-sale-banner"');
        const navIdx = html.indexOf('<nav id="global-nav"');
        assert.ok(bannerIdx > -1 && navIdx > bannerIdx, `${file} #winter-sale-banner must sit cleanly above #global-nav`);
    }
});

test('index.html announces Squared Circle Tycoon v1.2 update with flagship pillars and CTAs', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    const calloutMatch = html.match(/<section id="sct-v12-announcement"[\s\S]*?<\/section>/);
    assert.ok(calloutMatch, 'index.html must contain #sct-v12-announcement');
    const callout = calloutMatch[0];

    assert.ok(callout.includes('v1.2 LIVE'), 'Callout must display v1.2 LIVE');
    assert.ok(callout.includes('$4.99'), 'Callout must display $4.99 pricing');
    assert.ok(callout.includes('10 Comic-Noir Backstage Plays'), 'Callout must highlight 10 Comic-Noir Backstage Plays');
    assert.ok(callout.includes('Post-Show Rating Breakdown'), 'Callout must highlight Post-Show Rating Breakdown');
    assert.ok(callout.includes('Economy &amp; Morale Overhaul'), 'Callout must highlight Economy & Morale Overhaul');
    assert.ok(callout.includes('/demo/'), 'Callout must link to Free 4-Week Browser Demo');
    assert.ok(callout.includes('href="squared-circle-tycoon.html"'), 'Primary CTA must link to squared-circle-tycoon.html');
    assert.ok(callout.includes('href="store.html"'), 'Secondary button must link to store.html');
});

test('squared-circle-tycoon.html displays v1.2 SEO metadata, v1.2 LIVE badges, flagship patch notes, and platform links', () => {
    const html = fs.readFileSync('squared-circle-tycoon.html', 'utf8');

    assert.ok(/<meta name="description" content="[^"]*v1\.2/i.test(html), 'Meta description must reference v1.2');
    assert.ok(/<meta property="og:title" content="[^"]*v1\.2/i.test(html), 'og:title must reference v1.2');
    assert.ok(/<meta property="og:description" content="[^"]*v1\.2|Backstage Plays/i.test(html), 'og:description must reference v1.2 features');
    assert.ok(/<meta name="twitter:title" content="[^"]*v1\.2/i.test(html), 'twitter:title must reference v1.2');
    assert.ok(/<meta name="twitter:description" content="[^"]*Backstage Plays/i.test(html), 'twitter:description must reference v1.2 features');

    assert.ok(html.includes('id="sct-v12-live-badge"') && html.includes('v1.2 LIVE'), 'Hero must display v1.2 LIVE badge');
    assert.ok(html.includes('$4.99 STANDALONE'), 'Hero must display $4.99 STANDALONE badge');
    assert.ok(html.includes(ITCH_URL), 'Android links must point to itch.io');
    assert.ok(html.includes(STEAM_URL), 'Steam link preserved');
    assert.ok(html.includes(APP_STORE_URL), 'App Store link preserved');

    const patchMatch = html.match(/<section id="whats-new-v12"[\s\S]*?<\/section>/);
    assert.ok(patchMatch, 'Page must include #whats-new-v12 section');
    const patchSection = patchMatch[0];

    assert.ok(patchSection.includes("WHAT'S NEW IN") && patchSection.includes('v1.2'));
    assert.ok(patchSection.includes('10 Comic-Noir Backstage Plays'));
    assert.ok(patchSection.includes('Rival AI Counter-Plays'));
    assert.ok(patchSection.includes('Post-Show Rating Breakdown'));
    assert.ok(patchSection.includes('Economy, Morale &amp; Balance Overhaul'));
    assert.ok(patchSection.includes('Updated 4-Week Demo'));

    const featuresMatch = html.match(/<section id="features"[\s\S]*?<\/section>/);
    assert.ok(featuresMatch, 'Existing #features section must remain intact');
    assert.ok(featuresMatch[0].includes('Live Booking Engine'));
    assert.ok(featuresMatch[0].includes('Dynamic Economy'));
    assert.ok(featuresMatch[0].includes('Roster Management'));
});

test('store.html shows v1.2 LIVE and $4.99 across PC, Android (itch.io), and iOS cards with Pay Once note', () => {
    const html = fs.readFileSync('store.html', 'utf8');
    const sctMatch = html.match(/<section id="squared-circle-tycoon-section"[\s\S]*?<\/section>/);
    assert.ok(sctMatch, 'store.html must include #squared-circle-tycoon-section');
    const sct = sctMatch[0];

    const v12Matches = sct.match(/v1\.2/g) || [];
    assert.ok(v12Matches.length >= 6, `Expected v1.2 across header, PC, Android, and iOS cards (found ${v12Matches.length})`);
    assert.ok(sct.includes('v1.2 LIVE'), 'store.html must display v1.2 LIVE badge');
    assert.ok(sct.includes('$4.99'), 'store.html must preserve $4.99 pricing');
    assert.ok(sct.includes('Backstage Plays'), 'store.html must highlight Backstage Plays');
    assert.ok(sct.includes('Post-Show Rating Breakdown'), 'store.html must highlight Post-Show Rating Breakdown');
    assert.ok(sct.includes('/demo/'), 'store.html must link to updated 4-week browser demo');

    const itchMatches = sct.match(new RegExp(ITCH_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || [];
    assert.ok(itchMatches.length >= 2, `Expected itch.io checkout links on both PC and Android cards (found ${itchMatches.length})`);

    assert.ok(sct.includes(STEAM_URL), 'PC Steam link preserved');
    assert.ok(sct.includes(APP_STORE_URL), 'iOS App Store link preserved');
    assert.ok(sct.includes('Pay Once, Play Forever'), 'Must confirm Pay Once, Play Forever');
    assert.ok(sct.includes('zero pay-to-win microtransactions'), 'Must confirm zero pay-to-win microtransactions');
});

test('games.html Squared Circle Tycoon catalog card highlights v1.2 features and demo', () => {
    const html = fs.readFileSync('games.html', 'utf8');
    const entryMatch = html.match(/id:\s*'squared-circle-tycoon'[\s\S]*?\}/);
    assert.ok(entryMatch, 'games.html must contain squared-circle-tycoon catalog entry');
    const entry = entryMatch[0];
    assert.ok(entry.includes('v1.2'), 'Catalog entry must mention v1.2');
    assert.ok(entry.includes('Backstage Plays'), 'Catalog entry must mention Backstage Plays');
    assert.ok(!/v1\.1/i.test(entry), 'Catalog entry must not contain v1.1');
});
