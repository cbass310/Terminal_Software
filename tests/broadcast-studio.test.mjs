import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const studio = require('../assets/js/broadcast-studio.js');

const ROOT = path.resolve(import.meta.dirname, '..');

test('studio-desk.png asset exists in assets/img/', () => {
    const assetPath = path.join(ROOT, 'assets', 'img', 'studio-desk.png');
    assert.equal(fs.existsSync(assetPath), true);
    assert.ok(fs.statSync(assetPath).size > 10000);
});

test('normalizeStudioPayload handles NFL/NBA/NHL Front Office routing and hides college/other sports', () => {
    const nfl = studio.normalizeStudioPayload({
        event_id: '401671700',
        leagueId: 'nfl',
        away: { abbr: 'BAL', displayName: 'Baltimore Ravens', score: '17', moneyline: '+119' },
        home: { abbr: 'PIT', displayName: 'Pittsburgh Steelers', score: '20', moneyline: '-141' },
        odds: { details: 'PIT -2.5', overUnder: 40.5 },
        isLive: true
    });
    assert.equal(nfl.frontOfficeSupported, true);
    assert.equal(nfl.frontOfficeRoute, '/nfl/');
    assert.equal(nfl.bullets.length, 4);
    assert.equal(nfl.dialogue.length, 2);
    assert.ok(nfl.bullets[0].text.includes('PIT'));
    assert.ok(nfl.bullets[0].text.includes('BAL'));

    const nba = studio.normalizeStudioPayload({ league: 'nba', awayAbbr: 'OKC', homeAbbr: 'BOS' });
    assert.equal(nba.frontOfficeSupported, true);
    assert.equal(nba.frontOfficeRoute, '/nba/');

    const nhl = studio.normalizeStudioPayload({ league: 'nhl', awayAbbr: 'EDM', homeAbbr: 'FLA' });
    assert.equal(nhl.frontOfficeSupported, true);
    assert.equal(nhl.frontOfficeRoute, '/nhl/');

    const ncaaf = studio.normalizeStudioPayload({ leagueId: 'ncaaf', awayAbbr: 'UGA', homeAbbr: 'TEX' });
    assert.equal(ncaaf.frontOfficeSupported, false);
    assert.equal(ncaaf.frontOfficeRoute, null);
});

test('formatStudioTime and getActiveSpeakerAtTime behave deterministically', () => {
    assert.equal(studio.formatStudioTime(0), '00:00');
    assert.equal(studio.formatStudioTime(12.8), '00:12');
    assert.equal(studio.formatStudioTime(75), '01:15');

    const turns = [{ speaker: 'TONY', text: 'A' }, { speaker: 'MARCUS', text: 'B' }];
    assert.equal(studio.getActiveSpeakerAtTime(5, 48, turns), 'TONY');
    assert.equal(studio.getActiveSpeakerAtTime(30, 48, turns), 'MARCUS');
});

test('dashboard.html and live-bridge.js wire Broadcast Studio properly', () => {
    const dashHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    assert.match(dashHtml, /<script src="assets\/js\/broadcast-studio\.js\?v=3"><\/script>/);

    const bridgeJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'live-bridge.js'), 'utf8');
    assert.match(bridgeJs, /window\.triggerBridgeStudio/);
    assert.match(bridgeJs, /window\.openBroadcastStudio/);
    assert.match(bridgeJs, /\[ &#127897;&#65039; STUDIO \]/);
});

test('broadcast-studio.js uses direct MP3 audio, zero blob fallback, mic pills, and z-indexed video loops', () => {
    const studioJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'broadcast-studio.js'), 'utf8');

    // Zero blob: / createObjectURL / createMediaElementSource
    assert.doesNotMatch(studioJs, /createMediaElementSource/);
    assert.doesNotMatch(studioJs, /createObjectURL/);
    assert.doesNotMatch(studioJs, /createSyntheticStudioAudioUrl/);
    assert.doesNotMatch(studioJs, /<audio[^>]*crossorigin/i);
    assert.match(studioJs, /audio\.removeAttribute\('crossorigin'\)/);
    assert.match(studioJs, /audio\.volume\s*=\s*1\.0/);
    assert.match(studioJs, /Direct MP3 URL:/);
    assert.match(studioJs, /Audio briefing unavailable/);

    // Compact ON MIC / SPEAKING pills without doubled lower-third host plates
    assert.match(studioJs, /id="bs-pill-marcus"/);
    assert.match(studioJs, /id="bs-pill-tony"/);
    assert.doesNotMatch(studioJs, /id="bs-chyron-marcus"/);
    assert.doesNotMatch(studioJs, /id="bs-chyron-tony"/);

    // Video loops & z-index stack
    assert.match(studioJs, /assets\/video\/marcus_speaking\.mp4/);
    assert.match(studioJs, /assets\/video\/tony_speaking\.mp4/);
    assert.match(studioJs, /bs-camera-marcus/);
    assert.match(studioJs, /bs-camera-tony/);

    // SW cache version & media bypass
    const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert.match(swJs, /terminal-arcade-cache-v2/);
    assert.match(swJs, /\.mp4/);
    assert.match(swJs, /\.mp3/);
});
