import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const studio = require('../assets/js/broadcast-studio.js');
const frontOffice = require('../assets/js/nba-front-office.js');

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
    assert.equal(nfl.vertical, 'sports');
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

test('normalizeStudioPayload & buildCenterMonitorHtml render multi-vertical overlays for front_office, crypto, and predictions', () => {
    // 1. Front Office
    const bosTeam = frontOffice.SAMPLE_FALLBACK_TEAMS.find((t) => t.team_abbr === 'BOS');
    const foRaw = frontOffice.buildFrontOfficeStudioPayload({ ...bosTeam, league: 'nba' });
    assert.equal(foRaw.vertical, 'front_office');
    assert.equal(foRaw.event_id, 'fo_nba_bos');
    assert.equal(foRaw.context.record, bosTeam.record);
    assert.equal(foRaw.context.verdict, bosTeam.verdict_tag);

    const foNorm = studio.normalizeStudioPayload(foRaw);
    assert.equal(foNorm.vertical, 'front_office');
    const foMonitor = studio.buildCenterMonitorHtml(foNorm);
    assert.match(foMonitor, /data-bs-monitor-vertical="front_office"/);
    assert.match(foMonitor, /Boston Celtics/);
    assert.match(foMonitor, /CONTENDER/);
    assert.match(foMonitor, /NET RTG/);
    assert.match(foMonitor, /id="bs-monitor-play-btn"/);

    // 2. Crypto
    const cryptoNorm = studio.normalizeStudioPayload({
        vertical: 'crypto',
        event_id: 'crypto_btc',
        title: 'Bitcoin (BTC)',
        league: 'CRYPTO',
        context: {
            symbol: 'BTC',
            price: '98420.00',
            change_24h: -2.45,
            adx: 34.8,
            volume_24h: 42500000000
        }
    });
    assert.equal(cryptoNorm.vertical, 'crypto');
    const cryptoMonitor = studio.buildCenterMonitorHtml(cryptoNorm);
    assert.match(cryptoMonitor, /data-bs-monitor-vertical="crypto"/);
    assert.match(cryptoMonitor, /Bitcoin \(BTC\)/);
    assert.match(cryptoMonitor, /\$98420\.00/);
    assert.match(cryptoMonitor, /-2\.45%/);
    assert.match(cryptoMonitor, /text-rose-300/);
    assert.match(cryptoMonitor, /ADX TREND 34\.8/);

    // 3. Predictions (Polymarket)
    const predNorm = studio.normalizeStudioPayload({
        vertical: 'predictions',
        event_id: 'pred_98765',
        title: 'Will the Fed cut rates in Q1 2027?',
        league: 'POLYMARKET',
        context: {
            question: 'Will the Fed cut rates in Q1 2027?',
            yes_prob: 64,
            no_prob: 36,
            volume_24h: 1850000,
            whale_flow: 'HEAVY WHALE FLOW'
        }
    });
    assert.equal(predNorm.vertical, 'predictions');
    const predMonitor = studio.buildCenterMonitorHtml(predNorm);
    assert.match(predMonitor, /data-bs-monitor-vertical="predictions"/);
    assert.match(predMonitor, /line-clamp-2/);
    assert.match(predMonitor, /YES 64%/);
    assert.match(predMonitor, /NO 36%/);
    assert.match(predMonitor, /HEAVY WHALE FLOW/);
    assert.match(predMonitor, /24H VOL \$1\.85M/);
});

test('isStudioBriefingStale enforces 6h TTL only for volatile verticals (crypto & predictions)', () => {
    const now = Date.UTC(2026, 11, 23, 18, 0, 0);
    const fiveHoursAgo = new Date(now - 5 * 60 * 60 * 1000).toISOString();
    const sevenHoursAgo = new Date(now - 7 * 60 * 60 * 1000).toISOString();

    assert.equal(studio.isStudioBriefingStale({ created_at: fiveHoursAgo }, 'crypto', now), false);
    assert.equal(studio.isStudioBriefingStale({ created_at: sevenHoursAgo }, 'crypto', now), true);
    assert.equal(studio.isStudioBriefingStale({ updated_at: sevenHoursAgo }, 'predictions', now), true);

    // Sports & Front Office do not expire on the 6h volatile clock
    assert.equal(studio.isStudioBriefingStale({ created_at: sevenHoursAgo }, 'sports', now), false);
    assert.equal(studio.isStudioBriefingStale({ created_at: sevenHoursAgo }, 'front_office', now), false);
});

test('formatStudioTime, getActiveSpeakerAtTime, and getBroadcastDirectorState behave deterministically', () => {
    assert.equal(studio.formatStudioTime(0), '00:00');
    assert.equal(studio.formatStudioTime(12.8), '00:12');
    assert.equal(studio.formatStudioTime(75), '01:15');

    const turns = [{ speaker: 'TONY', text: 'A' }, { speaker: 'MARCUS', text: 'B' }];
    assert.equal(studio.getActiveSpeakerAtTime(5, 48, turns), 'TONY');
    assert.equal(studio.getActiveSpeakerAtTime(30, 48, turns), 'MARCUS');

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

test('dashboard.html, nba/index.html, crypto-dashboard.html, and predictions-dashboard.html wire broadcast-studio.js?v=9 and Studio triggers', () => {
    const dashHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    const nbaHtml = fs.readFileSync(path.join(ROOT, 'nba', 'index.html'), 'utf8');
    const cryptoHtml = fs.readFileSync(path.join(ROOT, 'crypto-dashboard.html'), 'utf8');
    const predHtml = fs.readFileSync(path.join(ROOT, 'predictions-dashboard.html'), 'utf8');

    assert.match(dashHtml, /<script src="assets\/js\/broadcast-studio\.js\?v=9"><\/script>/);
    assert.match(dashHtml, /<script src="assets\/js\/live-bridge\.js\?v=deeplink-1"><\/script>/);
    assert.match(dashHtml, /<script src="assets\/js\/sports\.js\?v=deeplink-1"><\/script>/);
    assert.match(dashHtml, /id="dossier-studio-btn"/);

    assert.match(nbaHtml, /<script src="\.\.\/assets\/js\/broadcast-studio\.js\?v=9"><\/script>/);
    assert.match(nbaHtml, /id="dossier-studio-btn"/);

    assert.match(cryptoHtml, /<script src="assets\/js\/broadcast-studio\.js\?v=9"><\/script>/);
    assert.match(predHtml, /<script src="assets\/js\/broadcast-studio\.js\?v=9"><\/script>/);

    const bridgeJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'live-bridge.js'), 'utf8');
    assert.match(bridgeJs, /window\.triggerBridgeStudio/);
    assert.match(bridgeJs, /window\.openBroadcastStudio/);
    assert.match(bridgeJs, /grid grid-cols-3 gap-1\.5 w-full mt-3/);
    assert.match(bridgeJs, /grid grid-cols-3 gap-1\.5 w-full mt-1\.5 pt-2 border-t border-white\/10/);
    assert.match(bridgeJs, /&#9876; COMPARE/);
    assert.match(bridgeJs, /\[ \+ LOG \]/);
    assert.match(bridgeJs, /\[ &#127897;&#65039; STUDIO \]/);
    assert.match(bridgeJs, /\[ ASK AI \]/);

    const foJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'nba-front-office.js'), 'utf8');
    assert.match(foJs, /getElementById\('dossier-studio-btn'\)/);
    assert.match(foJs, /window\.openBroadcastStudio/);

    const cryptoJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'crypto.js'), 'utf8');
    assert.match(cryptoJs, /triggerCryptoStudio/);
    assert.match(cryptoJs, /window\.openBroadcastStudio/);
    assert.match(cryptoJs, /grid-cols-2 gap-1\.5/);

    const predJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'predictions.js'), 'utf8');
    assert.match(predJs, /triggerPredictionStudio/);
    assert.match(predJs, /window\.openBroadcastStudio/);
    assert.match(predJs, /grid-cols-2 gap-1\.5/);
});

test('broadcast-studio.js fetches Supabase/API briefings, binds direct MP3 audio, runs staged loader & Live Photo motion, and bumps SW cache', () => {
    assert.deepEqual(
        studio.STUDIO_GENERATION_STAGES.map((s) => [s.delayMs, s.text]),
        [
            [0, 'Pulling Front Office Dossiers & Live Lines...'],
            [2500, 'Drafting Marcus & Tony Broadcast Script...'],
            [6000, 'Mastering Multi-Speaker Studio Audio...'],
            [10500, 'Finalizing Broadcast Stream...']
        ]
    );

    const studioJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'broadcast-studio.js'), 'utf8');

    assert.match(studioJs, /clearStudioLoaderTimers/);
    assert.match(studioJs, /startStagedStudioLoader/);
    assert.match(studioJs, /bsLivePhotoSettle/);
    assert.match(studioJs, /bsVignetteLivePulse/);
    assert.match(studioJs, /scale\(1\.03\)/);
    assert.match(studioJs, /2\.5s/);
    assert.match(studioJs, /from\('studio_briefings'\)/);
    assert.match(studioJs, /https:\/\/api\.terminalsoftware\.online\/studio-briefing/);
    assert.match(studioJs, /dialogue_json/);
    assert.match(studioJs, /bullets_json/);
    assert.match(studioJs, /API Error:/);

    assert.doesNotMatch(studioJs, /createMediaElementSource/);
    assert.doesNotMatch(studioJs, /createObjectURL/);
    assert.doesNotMatch(studioJs, /createSyntheticStudioAudioUrl/);
    assert.doesNotMatch(studioJs, /<audio[^>]*crossorigin/i);
    assert.match(studioJs, /audio\.removeAttribute\('crossorigin'\)/);
    assert.match(studioJs, /audio\.volume\s*=\s*1\.0/);
    assert.match(studioJs, /Direct MP3 URL:/);

    assert.doesNotMatch(studioJs, /scale\(1\.38\)/);
    assert.doesNotMatch(studioJs, /bs-telemetry-cutaway/);
    assert.doesNotMatch(studioJs, /<video/);
    assert.match(studioJs, /id="bs-studio-desk-img"/);
    assert.match(studioJs, /id="bs-pill-marcus"/);
    assert.match(studioJs, /id="bs-pill-tony"/);
    assert.doesNotMatch(studioJs, /id="bs-chyron-marcus"/);
    assert.doesNotMatch(studioJs, /id="bs-chyron-tony"/);

    const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert.match(swJs, /terminal-arcade-cache-v(?:1[89]|[2-9]\d+)/);
    assert.match(swJs, /api\.terminalsoftware\.online/);
    assert.match(swJs, /\.mp3/);
});
