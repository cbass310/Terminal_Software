import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const xpBoard = require('../assets/js/global-xp-leaderboard.js');

const ROOT = process.cwd();

test('normalizeActiveSports maps all 5 sports and aliases cleanly into ordered NFL/NBA/MLB/NHL/NAS tags', () => {
    const fromArray = xpBoard.normalizeActiveSports(['nascar', 'gridiron', 'diamond', 'rink', 'hardwood', 'NFL']);
    assert.deepEqual(fromArray.map((t) => t.code), ['NFL', 'NBA', 'MLB', 'NHL', 'NAS']);

    const fromPgArray = xpBoard.normalizeActiveSports('{hockey,baseball,apex}');
    assert.deepEqual(fromPgArray.map((t) => t.code), ['MLB', 'NHL', 'NAS']);

    const fromCsv = xpBoard.normalizeActiveSports('nba, nfl');
    assert.deepEqual(fromCsv.map((t) => t.code), ['NFL', 'NBA']);

    assert.deepEqual(xpBoard.normalizeActiveSports(null), []);
});

test('isCurrentOperatorMatch matches handle, email, or email prefix case-insensitively', () => {
    const row = xpBoard.normalizeOperatorRow({
        rank: 4,
        operator_handle: 'C_BASS',
        operator_level: 5,
        total_xp: 4850,
        total_games: 12,
        perfect_seasons: 2,
        sports_played: 3,
        active_sports: ['gridiron', 'hardwood', 'baseball']
    }, 3);

    assert.equal(xpBoard.isCurrentOperatorMatch(row, { handle: 'c_bass', email: 'other@example.com' }), true);
    assert.equal(xpBoard.isCurrentOperatorMatch(row, { handle: '', email: 'c_bass@terminalsoftware.online' }), true);
    assert.equal(xpBoard.isCurrentOperatorMatch(row, { handle: 'OTHER_OP', email: 'other@example.com' }), false);
});

test('renderLeaderboardContent renders graceful empty state when 0 rows returned', () => {
    const html = xpBoard.renderLeaderboardContent([], null);
    assert.ok(html.includes('NO OPERATORS RANKED YET — COMPLETE ANY SIMULATOR RUN TO CLAIM #1'));
    assert.ok(html.includes('gridiron/index.html'));
});

test('renderLeaderboardContent renders top 3 podium cards, ranks 4-25 scrollable table, YOU badge, and XSS-safe handles', () => {
    const sampleRows = [
        { rank: 1, operator_handle: 'QUANT_PRIME', operator_level: 8, total_xp: 12450, total_games: 24, perfect_seasons: 5, sports_played: 5, active_sports: ['gridiron', 'hardwood', 'baseball', 'hockey', 'nascar'] },
        { rank: 2, operator_handle: 'DYNASTY_KING', operator_level: 7, total_xp: 9820, total_games: 19, perfect_seasons: 3, sports_played: 4, active_sports: ['gridiron', 'hardwood', 'baseball', 'hockey'] },
        { rank: 3, operator_handle: 'SHARP_EDGE', operator_level: 6, total_xp: 7400, total_games: 15, perfect_seasons: 2, sports_played: 3, active_sports: ['gridiron', 'hardwood', 'nascar'] },
        { rank: 4, operator_handle: 'CBASS_310', operator_level: 5, total_xp: 5325, total_games: 11, perfect_seasons: 1, sports_played: 3, active_sports: ['gridiron', 'baseball', 'hockey'] },
        { rank: 5, operator_handle: '<script>xss</script>', operator_level: 3, total_xp: 1850, total_games: 4, perfect_seasons: 0, sports_played: 1, active_sports: ['nascar'] }
    ];

    const html = xpBoard.renderLeaderboardContent(sampleRows, { handle: 'cbass_310', email: 'cbass310@gmail.com' });

    // Top 3 podium cards
    assert.ok(html.includes('data-xp-rank="1"'));
    assert.ok(html.includes('data-xp-rank="2"'));
    assert.ok(html.includes('data-xp-rank="3"'));
    assert.ok(html.includes('12,450'));
    assert.ok(html.includes('24</strong> RUNS'));
    assert.ok(html.includes('5/5</strong> SPORTS'));

    // Ranks 4-25 table with scrollable container and YOU badge on rank 4
    assert.ok(html.includes('max-h-[420px]'));
    assert.ok(html.includes('custom-scrollbar'));
    assert.ok(html.includes('data-xp-rank="4"'));
    assert.ok(html.includes('data-xp-rank="5"'));
    assert.ok(html.includes('>YOU<'));
    assert.ok(html.includes('★ 1'));
    assert.ok(html.includes('NFL'));
    assert.ok(html.includes('MLB'));
    assert.ok(html.includes('NHL'));
    assert.ok(html.includes('NAS'));

    // XSS safety
    assert.ok(!html.includes('<script>xss</script>'));
    assert.ok(html.includes('&lt;script&gt;xss&lt;/script&gt;'));
});

test('games.html keeps top hero clean, places both triggers in Hall of Fame bar, and hosts #global-xp-leaderboard-modal', () => {
    const html = fs.readFileSync(path.join(ROOT, 'games.html'), 'utf8');

    // Clean top hero: no legacy button inside hero header
    assert.ok(!html.includes('id="btn-arcade-operator-legacy"'), 'Hero should not contain legacy button');
    assert.ok(html.includes('LIVE ENGINES:'));
    assert.ok(html.includes('CATALOG:'));

    // Hall of Fame header bar has both pop-up trigger pills and no static sync badge
    assert.ok(!html.includes('id="hof-sync-badge"'), 'Static sync badge should be replaced by action buttons');
    assert.ok(html.includes('id="btn-hof-xp-rankings"'));
    assert.ok(html.includes('🏆 TOP OPERATORS // CROSS-SPORT XP'));
    assert.ok(html.includes('openGlobalXpLeaderboard()'));
    assert.ok(html.includes('id="btn-hof-operator-legacy"'));
    assert.ok(html.includes('⚡ VIEW MY OPERATOR LEGACY'));
    assert.ok(html.includes("openOperatorLegacy('all')"));
    assert.ok(html.includes('flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full'));
    assert.ok(!/Blackjack \+EV Blitz/i.test(html), 'Stray Blackjack +EV Blitz label should be renamed to Blackjack Blitz');
    assert.ok(html.includes("title: 'Blackjack Blitz'"));
    assert.ok(html.includes("gameTitle: 'Blackjack Blitz'"));

    // No inline #global-xp-leaderboard section between Hall of Fame and catalog search
    assert.ok(!html.includes('id="global-xp-leaderboard"'), 'Inline #global-xp-leaderboard section should be removed');

    // Animated pop-up modal exists with header, legacy switch button, close button, and body
    assert.ok(html.includes('id="global-xp-leaderboard-modal"'));
    assert.ok(html.includes('GLOBAL TOP OPERATORS'));
    assert.ok(html.includes('Unified ranking across Gridiron, Hardwood, Diamond, Rink &amp; Apex'));
    assert.ok(html.includes('⚡ MY LEGACY'));
    assert.ok(html.includes('switchXpModalToLegacy'));
    assert.ok(html.includes('closeGlobalXpLeaderboard'));
    assert.ok(html.includes('assets/js/global-xp-leaderboard.js'));

    // Exported modal lifecycle helpers exist on module
    assert.equal(typeof xpBoard.openGlobalXpLeaderboard, 'function');
    assert.equal(typeof xpBoard.closeGlobalXpLeaderboard, 'function');
    assert.equal(typeof xpBoard.switchXpModalToLegacy, 'function');
});
