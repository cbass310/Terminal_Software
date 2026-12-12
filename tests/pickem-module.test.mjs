import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'pickem.html'), 'utf8');

function loadPickemHelpers() {
    const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
    assert.ok(scripts.length >= 1, 'pickem.html must include an inline script block');
    const code = scripts[scripts.length - 1][1];

    const sandbox = {
        window: {},
        document: {
            addEventListener: () => {},
            getElementById: () => null
        },
        console,
        Date,
        Map,
        Number,
        String,
        Array,
        Boolean,
        Promise
    };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    assert.ok(sandbox.window.TerminalPickem, 'window.TerminalPickem helpers must be registered');
    return sandbox.window.TerminalPickem;
}

test('pickem.html loads Supabase v2 via jsDelivr CDN and includes required CTA, store links, and disclaimer', () => {
    assert.match(html, /https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2/);
    assert.match(html, /\.from\(['"]pickem_events['"]\)/);
    assert.match(html, /\.from\(['"]pickem_matches['"]\)/);
    assert.match(html, /THINK YOU CAN BEAT TERMINAL AI\?/);
    assert.match(html, /Lock in your picks inside[\s\S]*Squared Circle Tycoon/);
    assert.match(html, /App Store/);
    assert.match(html, /Google Play/);
    assert.match(html, /Steam/);
    assert.match(html, /Independent fan prediction tracker\. Not affiliated with any wrestling promotion\./);
    assert.match(html, /\.dot-red/);
    assert.match(html, /\.dot-gold/);
    assert.match(html, /\.dot-silver/);
});

test('TerminalPickem pure helpers resolve statuses, colors, sorting, and competitor matching accurately', () => {
    const api = loadPickemHelpers();

    assert.equal(api.normalizePromotionColor('red'), 'red');
    assert.equal(api.normalizePromotionColor('GOLD'), 'gold');
    assert.equal(api.normalizePromotionColor('Silver'), 'silver');
    assert.equal(api.normalizePromotionColor('unknown'), 'silver');

    assert.deepEqual({ ...api.resolveEventStatus({ status: 'OPEN', is_graded: false }) }, {
        code: 'OPEN',
        cssClass: 'status-open',
        isFinal: false
    });
    assert.deepEqual({ ...api.resolveEventStatus({ status: 'LOCKED', is_graded: false }) }, {
        code: 'LOCKED',
        cssClass: 'status-locked',
        isFinal: false
    });
    assert.deepEqual({ ...api.resolveEventStatus({ status: 'LOCKED', is_graded: true }) }, {
        code: 'RESULTS FINAL',
        cssClass: 'status-final',
        isFinal: true
    });
    assert.deepEqual({ ...api.resolveEventStatus({ status: 'RESULTS FINAL', is_graded: false }) }, {
        code: 'RESULTS FINAL',
        cssClass: 'status-final',
        isFinal: true
    });

    const sorted = api.sortEvents([
        { id: 4, status: 'LOCKED', is_graded: true, event_date: '2026-04-18T15:00:00Z' },
        { id: 6, status: 'LOCKED', is_graded: false, event_date: '2026-05-31T00:00:00Z' },
        { id: 10, status: 'OPEN', is_graded: false, event_date: '2026-12-19T00:00:00Z' }
    ]);
    assert.deepEqual([...sorted.map((e) => e.id)], [10, 6, 4]);

    assert.equal(api.resolveCompetitorSide('MJF', 'Kyle Fletcher', 'MJF'), 'b');
    assert.equal(api.resolveCompetitorSide('young bucks', 'Young Bucks', 'MCMG'), 'a');
    assert.equal(api.resolveCompetitorSide('wrestler_a', 'Alpha', 'Beta'), 'a');
    assert.equal(api.resolveCompetitorSide(null, 'Alpha', 'Beta'), null);
});

test('renderMatchCardHtml highlights [TERMINAL AI PICK], final winners, AI hits/misses, and escapes XSS', () => {
    const api = loadPickemHelpers();

    const openHtml = api.renderMatchCardHtml(
        {
            id: 2,
            match_title: 'World Title <script>alert(1)</script>',
            wrestler_a: 'Kyle Fletcher',
            wrestler_b: 'MJF',
            points: 150,
            ai_pick: 'MJF',
            winner: null
        },
        0,
        false
    );
    assert.ok(!openHtml.includes('<script>alert(1)</script>'), 'raw script tag must be escaped');
    assert.match(openHtml, /150 PTS/);
    assert.match(openHtml, /data-side="b" data-ai-pick="true" data-winner="false"/);
    assert.match(openHtml, /\[TERMINAL AI PICK\]/);

    const finalHitHtml = api.renderMatchCardHtml(
        {
            id: 9,
            match_title: 'Main Event',
            wrestler_a: 'Cody Rhodes',
            wrestler_b: 'Roman Reigns',
            points: 200,
            ai_pick: 'Cody Rhodes',
            winner: 'Cody Rhodes'
        },
        1,
        true
    );
    assert.match(finalHitHtml, /is-winner/);
    assert.match(finalHitHtml, /is-loser/);
    assert.match(finalHitHtml, /WINNER/);
    assert.match(finalHitHtml, /TERMINAL AI: HIT/);

    const finalMissHtml = api.renderMatchCardHtml(
        {
            id: 10,
            match_title: 'Co-Main Event',
            wrestler_a: 'CM Punk',
            wrestler_b: 'Seth Rollins',
            points: 100,
            ai_pick: 'CM Punk',
            winner: 'Seth Rollins'
        },
        2,
        true
    );
    assert.match(finalMissHtml, /TERMINAL AI: MISS/);

    const summary = api.summarizeEventMatches(
        [
            { wrestler_a: 'A', wrestler_b: 'B', points: 200, ai_pick: 'A', winner: 'A' },
            { wrestler_a: 'C', wrestler_b: 'D', points: 100, ai_pick: 'C', winner: 'D' }
        ],
        true
    );
    assert.equal(summary.totalPoints, 300);
    assert.equal(summary.aiHits, 1);
    assert.equal(summary.gradedCount, 2);
    assert.equal(summary.aiSummaryText, '1/2 HIT');
});
