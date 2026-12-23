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

test('formatStudioTime, getActiveSpeakerAtTime, and getBroadcastDirectorState behave deterministically', () => {
    assert.equal(studio.formatStudioTime(0), '00:00');
    assert.equal(studio.formatStudioTime(12.8), '00:12');
    assert.equal(studio.formatStudioTime(75), '01:15');

    const turns = [{ speaker: 'TONY', text: 'A' }, { speaker: 'MARCUS', text: 'B' }];
    assert.equal(studio.getActiveSpeakerAtTime(5, 48, turns), 'TONY');
    assert.equal(studio.getActiveSpeakerAtTime(30, 48, turns), 'MARCUS');

    // Always stays at crisp scale(1) with zero abrupt telemetry cutaway flash
    const fourTurns = [
        { speaker: 'TONY', text: 'Intro' },
        { speaker: 'TONY', text: 'Side lean' },
        { speaker: 'MARCUS', text: 'Quant metrics' },
        { speaker: 'MARCUS', text: 'Outro' }
    ];
    for (const t of [2, 10, 18, 29]) {
        const st = studio.getBroadcastDirectorState(t, 32, fourTurns);
        assert.equal(st.shot, 'WIDE');
        assert.equal(st.isCutaway, false);
    }
});

test('dashboard.html and live-bridge.js wire Broadcast Studio and strict 3-col action row properly', () => {
    const dashHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    assert.match(dashHtml, /<script src="assets\/js\/broadcast-studio\.js\?v=5"><\/script>/);
    assert.match(dashHtml, /<script src="assets\/js\/live-bridge\.js\?v=5"><\/script>/);

    const bridgeJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'live-bridge.js'), 'utf8');
    assert.match(bridgeJs, /window\.triggerBridgeStudio/);
    assert.match(bridgeJs, /window\.openBroadcastStudio/);
    assert.match(bridgeJs, /grid grid-cols-3 gap-1\.5 w-full mt-3/);
    assert.match(bridgeJs, /\[ \+ LOG \]/);
    assert.match(bridgeJs, /\[ &#127897;&#65039; STUDIO \]/);
    assert.match(bridgeJs, /\[ ASK AI \]/);
});

test('broadcast-studio.js uses direct MP3 audio, crisp scale(1), closeup->speaking fallback, and v4 SW cache', () => {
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

    // No CSS zoom transform or abrupt telemetry cutaway
    assert.doesNotMatch(studioJs, /scale\(1\.38\)/);
    assert.doesNotMatch(studioJs, /bs-telemetry-cutaway/);
    assert.doesNotMatch(studioJs, /LIVE TELEMETRY GRAPHIC/);

    // Compact ON MIC / SPEAKING pills without doubled lower-third host plates
    assert.match(studioJs, /id="bs-pill-marcus"/);
    assert.match(studioJs, /id="bs-pill-tony"/);
    assert.doesNotMatch(studioJs, /id="bs-chyron-marcus"/);
    assert.doesNotMatch(studioJs, /id="bs-chyron-tony"/);

    // Closeup MP4 paths with speaking.mp4 fallback
    assert.match(studioJs, /assets\/video\/marcus_closeup\.mp4/);
    assert.match(studioJs, /assets\/video\/tony_closeup\.mp4/);
    assert.match(studioJs, /assets\/video\/marcus_speaking\.mp4/);
    assert.match(studioJs, /assets\/video\/tony_speaking\.mp4/);

    // Real speaking & closeup MP4 clips present in assets/video/
    for (const vidName of ['marcus_speaking.mp4', 'tony_speaking.mp4', 'marcus_closeup.mp4', 'tony_closeup.mp4']) {
        const vidPath = path.join(ROOT, 'assets', 'video', vidName);
        assert.equal(fs.existsSync(vidPath), true, `${vidName} should exist`);
        assert.ok(fs.statSync(vidPath).size > 100000, `${vidName} should be non-empty`);
    }

    // SW cache version & media bypass
    const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert.match(swJs, /terminal-arcade-cache-v4/);
    assert.match(swJs, /\.mp4/);
    assert.match(swJs, /\.mp3/);
});
