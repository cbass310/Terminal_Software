import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const od = require('../assets/js/opinion-desk.js');

const ROOT = path.resolve(import.meta.dirname, '..');

test('normalizeOpinionDeskRow handles real Supabase row schema and empty-row graceful null', () => {
    assert.equal(od.normalizeOpinionDeskRow(null), null);
    assert.equal(od.normalizeOpinionDeskRow({}), null);

    const sampleRow = {
        event_id: 'opinion_desk_20261223',
        vertical: 'opinion_desk',
        league: 'CRYPTO',
        title: 'EMIRATI ROYAL DUMPS MASSIVE STAKE IN TRUMP CRYPTO PROJECT',
        audio_url: 'https://pkyvpckvpnfksykhuqew.supabase.co/storage/v1/object/public/studio-briefings/opinion_desk_20261223.mp3',
        duration_sec: 38,
        dialogue_json: [
            { speaker: 'TONY', text: 'Turn 1' },
            { speaker: 'MARCUS', text: 'Turn 2' },
            { speaker: 'TONY', text: 'Turn 3' },
            { speaker: 'MARCUS', text: 'Turn 4' }
        ],
        bullets_json: [
            "Tony's Take: Divestment headline risk.",
            "Marcus's Counter: Liquidity stayed sticky.",
            'Market Signal: $366M on-chain.'
        ],
        context_json: {
            date: '2026-12-23',
            category: 'CRYPTO',
            story_selected: 'Emirati royal divests a 49% stake.'
        }
    };

    const normalized = od.normalizeOpinionDeskRow(sampleRow);
    assert.ok(normalized);
    assert.equal(normalized.event_id, 'opinion_desk_20261223');
    assert.equal(normalized.category, 'CRYPTO');
    assert.equal(normalized.dateLabel, 'DEC 23, 2026');
    assert.equal(normalized.durationSec, 38);
    assert.equal(normalized.dialogue.length, 4);
    assert.equal(normalized.bullets.length, 3);
    assert.equal(normalized.bullets[0].label, "TONY'S TAKE");
    assert.ok(normalized.askPrompt.includes('EMIRATI ROYAL DUMPS MASSIVE STAKE'));
});

test('getOpinionSpeakerAtTime and formatOpinionTime map playback position deterministically', () => {
    assert.equal(od.formatOpinionTime(0), '00:00');
    assert.equal(od.formatOpinionTime(38), '00:38');

    const turns = [
        { speaker: 'TONY', text: '1' },
        { speaker: 'MARCUS', text: '2' },
        { speaker: 'TONY', text: '3' },
        { speaker: 'MARCUS', text: '4' }
    ];
    assert.equal(od.getOpinionSpeakerAtTime(2, 38, turns).activeSpeaker, 'TONY');
    assert.equal(od.getOpinionSpeakerAtTime(12, 38, turns).activeSpeaker, 'MARCUS');
    assert.equal(od.getOpinionSpeakerAtTime(22, 38, turns).activeSpeaker, 'TONY');
    assert.equal(od.getOpinionSpeakerAtTime(34, 38, turns).activeSpeaker, 'MARCUS');
});

test('opinion-desk.js uses free native audio (no 12s gate, no blob/crossorigin/AudioContext) and wires HTML + SW', () => {
    const odJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'opinion-desk.js'), 'utf8');

    // Exact Supabase query shape
    assert.match(odJs, /from\('studio_briefings'\)/);
    assert.match(odJs, /\.eq\('vertical',\s*'opinion_desk'\)/);
    assert.match(odJs, /\.order\('created_at',\s*\{\s*ascending:\s*false\s*\}\)/);

    // 100% free full playback (no 12s preview limit) and clean native audio
    assert.doesNotMatch(odJs, /PREVIEW_LIMIT_SECONDS/);
    assert.doesNotMatch(odJs, /createMediaElementSource/);
    assert.doesNotMatch(odJs, /createObjectURL/);
    assert.doesNotMatch(odJs, /<audio[^>]*crossorigin/i);
    assert.match(odJs, /audio\.removeAttribute\('crossorigin'\)/);
    assert.match(odJs, /audio\.volume\s*=\s*1\.0/);
    assert.match(odJs, /DAILY OPINION DESK/);
    assert.match(odJs, /COPY LINK/);
    assert.match(odJs, /ASK TERMINAL AI/);
    assert.match(odJs, /window\.openOpinionDeskModal\s*=/);
    assert.match(odJs, /window\.closeOpinionDeskModal\s*=/);
    assert.match(odJs, /id\s*=\s*'opinion-desk-modal'/);
    assert.match(odJs, /odLivePhotoSettle/);
    assert.match(odJs, /odVignetteLivePulse/);
    assert.match(odJs, /scale\(1\.03\)/);
    assert.match(odJs, /2\.5s/);
    assert.doesNotMatch(odJs, /<video/);

    // terminal-ai.html compact hero pill trigger (no inline tall card), GOTD pill & v=4 script
    const aiHtml = fs.readFileSync(path.join(ROOT, 'terminal-ai.html'), 'utf8');
    assert.doesNotMatch(aiHtml, /id="daily-opinion-desk-container"/);
    assert.match(aiHtml, /id="open-opinion-desk-btn"/);
    assert.match(aiHtml, /id="open-gotd-recap-btn"/);
    assert.match(aiHtml, /window\.openOpinionDeskModal\(\)/);
    assert.match(aiHtml, /<script src="assets\/js\/opinion-desk\.js\?v=4"><\/script>/);

    // GOTD normalizer & Supabase query in opinion-desk.js
    assert.match(odJs, /\.eq\('vertical',\s*'game_of_the_day'\)/);
    const gotdRow = od.normalizeGameOfTheDayRow({
        event_id: 'gotd_nba_401910194',
        league: 'nba',
        title: 'MEM 122-100 LAC — Game of the Day',
        context_json: {
            deep_link: 'dashboard.html?league=nba&game=401910194&tab=pbp&view=3d&autoplay=recap',
            compact_label: 'MEM 122-100 LAC'
        }
    });
    assert.equal(gotdRow.league, 'nba');
    assert.equal(gotdRow.gameId, '401910194');
    assert.equal(gotdRow.compactLabel, 'MEM 122-100 LAC');
    assert.equal(gotdRow.deepLink, 'dashboard.html?league=nba&game=401910194&tab=pbp&view=3d&autoplay=recap');

    // index.html hero row button trigger (no inline tall card) & v=3 script
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.doesNotMatch(indexHtml, /id="daily-opinion-desk-container"/);
    assert.match(indexHtml, /id="open-opinion-desk-btn"/);
    assert.match(indexHtml, /window\.openOpinionDeskModal\(\)/);
    assert.match(indexHtml, /<script src="assets\/js\/opinion-desk\.js\?v=3"><\/script>/);

    // sw.js updated & bypasses supabase + .mp3
    const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert.match(swJs, /terminal-arcade-cache-v(?:1[7-9]|[2-9]\d+)/);
    assert.match(swJs, /supabase\.co/);
    assert.match(swJs, /\.mp3/);
});
