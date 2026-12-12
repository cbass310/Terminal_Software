import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const legacy = require('../assets/js/legacy-profile.js');
const dynasty = require('../assets/js/dynasty-engine.js');

const ROOT = process.cwd();

test('LEGACY_SPORTS defines all 5 simulators with exact tables, score columns, units, maxWins, and accents', () => {
    assert.deepEqual(legacy.LEGACY_SPORTS.gridiron, {
        key: 'gridiron',
        label: 'GRIDIRON',
        fullName: 'Gridiron 17-0',
        table: 'gridiron_leaderboard',
        scoreCol: 'total_av',
        unit: 'AV',
        maxWins: 17,
        accent: '#39FF14'
    });
    assert.equal(legacy.LEGACY_SPORTS.hardwood.table, 'hardwood_leaderboard');
    assert.equal(legacy.LEGACY_SPORTS.hardwood.scoreCol, 'total_ws');
    assert.equal(legacy.LEGACY_SPORTS.hardwood.unit, 'WS');
    assert.equal(legacy.LEGACY_SPORTS.hardwood.maxWins, 82);
    assert.equal(legacy.LEGACY_SPORTS.hardwood.accent, '#f59e0b');

    assert.equal(legacy.LEGACY_SPORTS.baseball.table, 'baseball_leaderboard');
    assert.equal(legacy.LEGACY_SPORTS.baseball.scoreCol, 'total_war');
    assert.equal(legacy.LEGACY_SPORTS.baseball.unit, 'WAR');
    assert.equal(legacy.LEGACY_SPORTS.baseball.maxWins, 162);
    assert.equal(legacy.LEGACY_SPORTS.baseball.accent, '#06b6d4');

    assert.equal(legacy.LEGACY_SPORTS.hockey.table, 'hockey_leaderboard');
    assert.equal(legacy.LEGACY_SPORTS.hockey.scoreCol, 'total_ps');
    assert.equal(legacy.LEGACY_SPORTS.hockey.unit, 'PS');
    assert.equal(legacy.LEGACY_SPORTS.hockey.maxWins, 82);
    assert.equal(legacy.LEGACY_SPORTS.hockey.accent, '#38bdf8');

    assert.equal(legacy.LEGACY_SPORTS.nascar.table, 'nascar_leaderboard');
    assert.equal(legacy.LEGACY_SPORTS.nascar.scoreCol, 'total_rating');
    assert.equal(legacy.LEGACY_SPORTS.nascar.unit, 'RTG');
    assert.equal(legacy.LEGACY_SPORTS.nascar.maxWins, 36);
    assert.equal(legacy.LEGACY_SPORTS.nascar.accent, '#ef4444');
});

test('computeRunXP applies exact winPct, mode multiplier (IQ 1.25, 1v1 1.15), and 500 perfect bonus', () => {
    // 17-0 classic: (150 + 1.0 * 350) * 1.0 + 500 = 1000
    assert.equal(legacy.computeRunXP({ wins: 17, losses: 0, mode: 'classic' }), 1000);

    // 17-0 gridironiq: round((150 + 350) * 1.25) + 500 = 625 + 500 = 1125
    assert.equal(legacy.computeRunXP({ wins: 17, losses: 0, mode: 'gridironiq' }), 1125);

    // 41-41 classic (0.5 winPct): round((150 + 175) * 1.0) + 0 = 325
    assert.equal(legacy.computeRunXP({ wins: 41, losses: 41, mode: 'classic' }), 325);

    // 1v1 mode multiplier 1.15: 8-9 (winPct = 8/17) -> round((150 + 8/17*350) * 1.15)
    const expected1v1 = Math.round((150 + (8 / 17) * 350) * 1.15);
    assert.equal(legacy.computeRunXP({ wins: 8, losses: 9, mode: '1v1' }), expected1v1);
    assert.equal(legacy.computeRunXP({ wins: 8, losses: 9, mode: 'duel' }), expected1v1);

    // Zero games safely produces base 150 without perfect bonus
    assert.equal(legacy.computeRunXP({ wins: 0, losses: 0, mode: 'classic' }), 150);
});

test('xpForLevel and computeLevelProgress follow 500 + (L - 1) * 250 progression accurately', () => {
    assert.equal(legacy.xpForLevel(1), 500);
    assert.equal(legacy.xpForLevel(2), 750);
    assert.equal(legacy.xpForLevel(3), 1000);
    assert.equal(legacy.xpForLevel(4), 1250);

    // 0 XP -> Level 1, 0 / 500
    const lvl1 = legacy.computeLevelProgress(0);
    assert.equal(lvl1.level, 1);
    assert.equal(lvl1.nextLevel, 2);
    assert.equal(lvl1.currentLevelXP, 0);
    assert.equal(lvl1.nextLevelXP, 500);

    // 500 XP -> Level 2, 0 / 750
    const lvl2 = legacy.computeLevelProgress(500);
    assert.equal(lvl2.level, 2);
    assert.equal(lvl2.currentLevelXP, 0);
    assert.equal(lvl2.nextLevelXP, 750);

    // 1450 XP -> 500 (L1) + 750 (L2) = 1250 spent -> Level 3 with 200 / 1000 (20%)
    const lvl3 = legacy.computeLevelProgress(1450);
    assert.equal(lvl3.level, 3);
    assert.equal(lvl3.nextLevel, 4);
    assert.equal(lvl3.currentLevelXP, 200);
    assert.equal(lvl3.nextLevelXP, 1000);
    assert.equal(lvl3.progressPct, 20);
});

test('computeRunGrade maps all 7 grade tiers cleanly', () => {
    assert.equal(legacy.computeRunGrade({ wins: 17, losses: 0 }).label, 'S+ PERFECT');
    assert.equal(legacy.computeRunGrade({ wins: 15, losses: 2 }).label, 'S LEGENDARY');
    assert.equal(legacy.computeRunGrade({ wins: 13, losses: 4 }).label, 'A+ DYNASTY');
    assert.equal(legacy.computeRunGrade({ wins: 12, losses: 5 }).label, 'A CONTENDER');
    assert.equal(legacy.computeRunGrade({ wins: 10, losses: 7 }).label, 'B+ PLAYOFF');
    assert.equal(legacy.computeRunGrade({ wins: 9, losses: 8 }).label, 'B WINNING');
    assert.equal(legacy.computeRunGrade({ wins: 6, losses: 11 }).label, 'C REBUILD');
});

test('computeCareerStats computes dynamic stats for ALL SPORTS vs specific sport tabs', () => {
    const runs = [
        legacy.normalizeRunRecord({ id: 1, wins: 17, losses: 0, total_av: 94.2, mode: 'gridironiq', created_at: '2026-05-01T12:00:00Z' }, 'gridiron'),
        legacy.normalizeRunRecord({ id: 2, wins: 13, losses: 4, total_av: 81.5, mode: 'classic', created_at: '2026-05-02T12:00:00Z' }, 'gridiron'),
        legacy.normalizeRunRecord({ id: 3, wins: 82, losses: 0, total_ws: 62.4, mode: 'hoopiq', created_at: '2026-05-03T12:00:00Z' }, 'hardwood')
    ];

    const allStats = legacy.computeCareerStats(runs, 'all');
    assert.equal(allStats.gamesPlayed, 3);
    assert.equal(allStats.bestScoreLabel, 'PERFECT SEASONS');
    assert.equal(allStats.bestScoreValue, '2');
    assert.equal(allStats.bestRecordValue, '82-0');

    const gridStats = legacy.computeCareerStats(runs, 'gridiron');
    assert.equal(gridStats.gamesPlayed, 2);
    assert.equal(gridStats.bestScoreLabel, 'BEST SCORE');
    assert.equal(gridStats.bestScoreValue, '94.2 AV');
    assert.equal(gridStats.bestRecordValue, '17-0');

    const hockeyStats = legacy.computeCareerStats(runs, 'hockey');
    assert.equal(hockeyStats.gamesPlayed, 0);
    assert.equal(hockeyStats.bestScoreValue, '--');
    assert.equal(hockeyStats.bestRecordValue, '--');
});

test('utilities handle initials, MM/DD/YYYY dates, roster_json snapshots, and XSS escaping', () => {
    assert.equal(legacy.getInitials('C_BASS'), 'CB');
    assert.equal(legacy.getInitials('QuantKing'), 'QU');
    assert.equal(legacy.formatRunDate('2026-07-04T18:30:00Z'), '07/04/2026');
    assert.equal(legacy.escapeHtml('<script>"alert"</script>'), '&lt;script&gt;&quot;alert&quot;&lt;/script&gt;');
    assert.equal(legacy.normalizeRosterSnapshot(null), null);
    assert.equal(legacy.normalizeRosterSnapshot([]), null);

    const parsed = legacy.normalizeRosterSnapshot(JSON.stringify([
        { pos: 'QB', name: 'Tom Brady', era: '2007 New England', score: 21 }
    ]));
    assert.deepEqual(parsed, [{ pos: 'QB', name: 'Tom Brady', era: '2007 New England', score: 21 }]);
});

test('dynasty-engine buildRosterSnapshot and buildLeaderboardPayload include roster_json', () => {
    const config = {
        sportId: 'gridiron',
        slots: ['QB', 'RB'],
        statKey: 'av_score',
        dbStatColumn: 'total_av',
        statPrecision: 1
    };
    const roster = {
        QB: { name: 'Patrick Mahomes', av_score: 22, teamKey: '2019 Kansas City Chiefs' },
        RB: { name: 'Barry Sanders', av_score: 18, teamKey: '1997 Detroit Lions' }
    };
    const user = { email: 'op@terminalsoftware.online', user_metadata: { operator_handle: 'C_BASS' } };

    const snapshot = dynasty.buildRosterSnapshot(roster, config);
    assert.deepEqual(snapshot, [
        { pos: 'QB', name: 'Patrick Mahomes', era: '2019 Kansas City', score: 22 },
        { pos: 'RB', name: 'Barry Sanders', era: '1997 Detroit', score: 18 }
    ]);

    const payload = dynasty.buildLeaderboardPayload(user, 'classic', 17, 0, 94.2, config, roster);
    assert.equal(payload.total_av, 94.2);
    assert.deepEqual(payload.roster_json, snapshot);
});

test('all 5 simulators plus games.html and account.html are wired to legacy-profile.js', () => {
    const simulators = [
        ['gridiron/index.html', 'gridiron'],
        ['hardwood/index.html', 'hardwood'],
        ['baseball/index.html', 'baseball'],
        ['hockey/index.html', 'hockey'],
        ['nascar/index.html', 'nascar']
    ];

    for (const [relPath, sportKey] of simulators) {
        const html = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
        assert.ok(html.includes('../assets/js/legacy-profile.js'), `${relPath} should load legacy-profile.js`);
        assert.ok(html.includes(`openOperatorLegacy('${sportKey}')`), `${relPath} should open legacy modal for ${sportKey}`);
        assert.ok(html.includes('id="btn-lobby-legacy"'), `${relPath} should include lobby MY LEGACY button`);
        assert.ok(html.includes('id="btn-results-legacy"'), `${relPath} should include results MY LEGACY button`);
    }

    for (const page of ['games.html', 'account.html']) {
        const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
        assert.ok(html.includes('assets/js/legacy-profile.js'), `${page} should load legacy-profile.js`);
        assert.ok(html.includes("openOperatorLegacy('all')"), `${page} should open legacy modal defaulted to all`);
        assert.ok(html.includes('VIEW MY OPERATOR LEGACY'), `${page} should display VIEW MY OPERATOR LEGACY button`);
    }
});
