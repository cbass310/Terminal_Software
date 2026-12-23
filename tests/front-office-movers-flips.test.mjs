import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const frontOffice = require('../assets/js/nba-front-office.js');

const ROOT = path.resolve(import.meta.dirname, '..');

test('normalizeTeamRow preserves prev_verdict_tag, prev_seed, and verdict_changed_at across NBA, NFL, and NHL', () => {
    const ts = '2026-12-23T12:00:00.000Z';

    const nba = frontOffice.normalizeTeamRow({
        team_abbr: 'BOS',
        team_name: 'Boston Celtics',
        conference: 'EAST',
        seed: 1,
        prev_seed: 3,
        verdict_tag: 'CONTENDER',
        prev_verdict_tag: 'VALUE BUY',
        verdict_changed_at: ts
    }, 'nba');
    assert.equal(nba.prev_seed, 3);
    assert.equal(nba.prev_verdict_tag, 'VALUE BUY');
    assert.equal(nba.verdict_changed_at, ts);

    const nfl = frontOffice.normalizeTeamRow({
        team_abbr: 'DET',
        team_name: 'Detroit Lions',
        conference: 'NFC',
        seed: 2,
        prev_seed: 1,
        verdict_tag: 'FRAUD WATCH',
        prev_verdict_tag: 'CONTENDER',
        verdict_changed_at: ts
    }, 'nfl');
    assert.equal(nfl.prev_seed, 1);
    assert.equal(nfl.prev_verdict_tag, 'CONTENDER');
    assert.equal(nfl.verdict_changed_at, ts);

    const nhl = frontOffice.normalizeTeamRow({
        team_abbr: 'WPG',
        team_name: 'Winnipeg Jets',
        conference: 'Western',
        seed: 4,
        prev_seed: null,
        verdict_tag: 'VALUE BUY',
        prev_verdict_tag: null,
        verdict_changed_at: null
    }, 'nhl');
    assert.equal(nhl.prev_seed, null);
    assert.equal(nhl.prev_verdict_tag, null);
    assert.equal(nhl.verdict_changed_at, null);
});

test('getSeedDelta and getSeedDeltaPillHtml render positive emerald and negative rose seed shifts accurately', () => {
    const climbed = { seed: 2, prev_seed: 4 };
    assert.equal(frontOffice.getSeedDelta(climbed), 2);
    const climbedHtml = frontOffice.getSeedDeltaPillHtml(climbed);
    assert.match(climbedHtml, /▲ \+2/);
    assert.match(climbedHtml, /emerald/);

    const dropped = { seed: 5, prev_seed: 4 };
    assert.equal(frontOffice.getSeedDelta(dropped), -1);
    const droppedHtml = frontOffice.getSeedDeltaPillHtml(dropped);
    assert.match(droppedHtml, /▼ -1/);
    assert.match(droppedHtml, /rose/);

    assert.equal(frontOffice.getSeedDelta({ seed: 3, prev_seed: 3 }), 0);
    assert.equal(frontOffice.getSeedDeltaPillHtml({ seed: 3, prev_seed: 3 }), '');
    assert.equal(frontOffice.getSeedDeltaPillHtml({ seed: 3, prev_seed: null }), '');
});

test('isRecentFlip enforces the 72-hour window and requires a real verdict change', () => {
    const nowMs = Date.parse('2026-12-23T18:00:00.000Z');
    const within71h = new Date(nowMs - 71 * 3600 * 1000).toISOString();
    const expired73h = new Date(nowMs - 73 * 3600 * 1000).toISOString();

    assert.equal(frontOffice.isRecentFlip({
        verdict_tag: 'CONTENDER',
        prev_verdict_tag: 'VALUE BUY',
        verdict_changed_at: within71h
    }, nowMs), true);

    assert.equal(frontOffice.isRecentFlip({
        verdict_tag: 'CONTENDER',
        prev_verdict_tag: 'VALUE BUY',
        verdict_changed_at: expired73h
    }, nowMs), false);

    assert.equal(frontOffice.isRecentFlip({
        verdict_tag: 'CONTENDER',
        prev_verdict_tag: 'CONTENDER',
        verdict_changed_at: within71h
    }, nowMs), false);

    assert.equal(frontOffice.isRecentFlip({
        verdict_tag: 'CONTENDER',
        prev_verdict_tag: 'VALUE BUY',
        verdict_changed_at: null
    }, nowMs), false);
});

test('getVerdictFlipBadgeHtml, getVerdictFlipDossierStripHtml, and isTeamMoverOrFlip cover all 4 verdicts', () => {
    const nowMs = Date.parse('2026-12-23T18:00:00.000Z');
    const sixHoursAgo = new Date(nowMs - 6 * 3600 * 1000).toISOString();

    const cases = [
        { verdict_tag: 'CONTENDER', prev_verdict_tag: 'VALUE BUY', expected: /⚡ UPGRADED → CONTENDER/ },
        { verdict_tag: 'FRAUD WATCH', prev_verdict_tag: 'CONTENDER', expected: /⚡ NEW FRAUD WATCH/ },
        { verdict_tag: 'VALUE BUY', prev_verdict_tag: 'REBUILDING', expected: /⚡ NEW VALUE BUY/ },
        { verdict_tag: 'REBUILDING', prev_verdict_tag: 'FRAUD WATCH', expected: /⚡ SHIFTED → REBUILDING/ }
    ];

    for (const c of cases) {
        const team = {
            verdict_tag: c.verdict_tag,
            prev_verdict_tag: c.prev_verdict_tag,
            verdict_changed_at: sixHoursAgo,
            seed: 4,
            prev_seed: 4
        };
        const badge = frontOffice.getVerdictFlipBadgeHtml(team, nowMs);
        assert.match(badge, c.expected);
        assert.match(badge, /animate-pulse/);

        const strip = frontOffice.getVerdictFlipDossierStripHtml(team, nowMs);
        assert.match(strip, new RegExp(`⚡ VERDICT FLIP: ${c.prev_verdict_tag} → ${c.verdict_tag}`));
        assert.match(strip, /Updated 6h ago/);

        assert.equal(frontOffice.isTeamMoverOrFlip(team, nowMs), true);
    }

    // Seed mover without flip also qualifies for Flips & Movers
    assert.equal(frontOffice.isTeamMoverOrFlip({
        verdict_tag: 'CONTENDER',
        prev_verdict_tag: 'CONTENDER',
        verdict_changed_at: null,
        seed: 2,
        prev_seed: 5
    }, nowMs), true);

    // Unchanged team is excluded
    assert.equal(frontOffice.isTeamMoverOrFlip({
        verdict_tag: 'CONTENDER',
        prev_verdict_tag: 'CONTENDER',
        verdict_changed_at: null,
        seed: 2,
        prev_seed: 2
    }, nowMs), false);
});

test('dashboard.html, nba/index.html, and nba-front-office.js wire Flips & Movers filter, dossier headers, and empty-state note', () => {
    const dashboardHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    const nbaHtml = fs.readFileSync(path.join(ROOT, 'nba', 'index.html'), 'utf8');
    const foJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'nba-front-office.js'), 'utf8');

    for (const html of [dashboardHtml, nbaHtml]) {
        assert.match(html, /id="btn-movers-flips-filter"/);
        assert.match(html, /id="movers-flips-count"/);
        assert.match(html, /id="dossier-seed-delta-pill"/);
        assert.match(html, /id="dossier-verdict-flip-strip"/);
        assert.match(html, /id="nba-empty-filter-title"/);
        assert.match(html, /id="nba-empty-filter-desc"/);
    }

    assert.match(foJs, /No verdict flips or seed shifts in the last 72h — updates daily at 8:30 AM EST/);
    assert.match(foJs, /moversFlipsOnly/);
});
