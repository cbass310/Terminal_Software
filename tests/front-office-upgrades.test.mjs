import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

const propLab = require('../assets/js/player-prop-lab.js');
const frontOffice = require('../assets/js/nba-front-office.js');

function buildMockLog(count, valuesFn) {
    const out = [];
    for (let i = 0; i < count; i++) {
        const day = String(count - i).padStart(2, '0');
        out.push({
            date: `2026-12-${day}`,
            opp: i % 2 === 0 ? 'BOS' : 'NYK',
            ...valuesFn(i)
        });
    }
    return out;
}

test('computeHitRates computes L5/L10/L20 splits, percentages, and chronological 20-dot arrays across NBA, NFL, and NHL', () => {
    // 22 games newest-first: first 4 hit, game 5 misses, games 6-15 hit (8/10, 15/20 = 75%)
    const nbaLog = buildMockLog(22, (i) => ({
        pts: (i === 4 || i === 5 || i === 12 || i === 15 || i === 18) ? 22 : 30
    }));
    const nbaHr = propLab.computeHitRates(nbaLog, 25.5, 'nba');
    assert.equal(nbaHr.valid, true);
    assert.equal(nbaHr.l5Hits, 4);
    assert.equal(nbaHr.l5Total, 5);
    assert.equal(nbaHr.l5Pct, 80);
    assert.equal(nbaHr.l10Hits, 8);
    assert.equal(nbaHr.l10Total, 10);
    assert.equal(nbaHr.l10Pct, 80);
    assert.equal(nbaHr.l20Hits, 15);
    assert.equal(nbaHr.l20Total, 20);
    assert.equal(nbaHr.l20Pct, 75);
    assert.equal(nbaHr.dots.length, 20);
    // Chronological: oldest (index 0 = game index 19 -> 30 > 25.5 = true), newest (index 19 = game index 0 -> 30 = true)
    assert.equal(nbaHr.dots[0], true);
    assert.equal(nbaHr.dots[1], false); // i === 18 -> 22
    assert.equal(nbaHr.dots[15], false); // i === 4 -> 22
    assert.equal(nbaHr.dots[19], true); // i === 0 -> 30

    // NFL uses game.primary
    const nflLog = buildMockLog(12, (i) => ({
        primary: i < 8 ? 275 : 210
    }));
    const nflHr = propLab.computeHitRates(nflLog, 249.5, 'nfl');
    assert.equal(nflHr.valid, true);
    assert.equal(nflHr.l5Hits, 5);
    assert.equal(nflHr.l10Hits, 8);
    assert.equal(nflHr.l20Hits, 8);
    assert.equal(nflHr.l20Total, 12);
    assert.equal(nflHr.dots.length, 12);
    assert.equal(nflHr.dots[0], false); // oldest game i=11 -> 210
    assert.equal(nflHr.dots[11], true); // newest game i=0 -> 275

    // NHL uses game.sog
    const nhlLog = buildMockLog(10, (i) => ({
        sog: i % 2 === 0 ? 4 : 2
    }));
    const nhlHr = propLab.computeHitRates(nhlLog, 2.5, 'nhl');
    assert.equal(nhlHr.l5Hits, 3);
    assert.equal(nhlHr.l10Hits, 5);
    assert.equal(nhlHr.l10Pct, 50);

    // Invalid benchmark line or empty log returns valid:false cleanly
    assert.equal(propLab.computeHitRates([], 20.5, 'nba').valid, false);
    assert.equal(propLab.computeHitRates(nbaLog, 0, 'nba').valid, false);
});

test('Watchlist helpers store, toggle, deduplicate, and remove teams & players across leagues', () => {
    propLab.writeWatchlist({ teams: [], players: [] });
    assert.deepEqual(propLab.readWatchlist(), { teams: [], players: [] });

    assert.equal(propLab.toggleTeamWatchlist('nba', 'bos'), true);
    assert.equal(propLab.toggleTeamWatchlist('nfl', 'kc'), true);
    assert.equal(propLab.togglePlayerWatchlist('nhl', '8478402'), true);

    assert.equal(propLab.isTeamWatched('nba', 'BOS'), true);
    assert.equal(propLab.isTeamWatched('nfl', 'KC'), true);
    assert.equal(propLab.isPlayerWatched('nhl', '8478402'), true);

    propLab.removeWatchlistItem('team', 'nfl:KC');
    assert.equal(propLab.isTeamWatched('nfl', 'KC'), false);
    assert.equal(propLab.toggleTeamWatchlist('nba', 'BOS'), false);
    assert.equal(propLab.isTeamWatched('nba', 'BOS'), false);
    assert.deepEqual(propLab.readWatchlist(), { teams: [], players: ['nhl:8478402'] });
});

test('buildMatchupCheatSheetRows filters to matchup teams, sorts by over_prob & hit rate, flags >=70% rows, and skips NCAAB', () => {
    const teamA = { team_abbr: 'BOS', team_name: 'Boston Celtics', league: 'nba' };
    const teamB = { team_abbr: 'NYK', team_name: 'New York Knicks', league: 'nba' };

    const hotLog = buildMockLog(10, (i) => ({ pts: i < 8 ? 30 : 20 })); // 80% L10
    const coldLog = buildMockLog(10, () => ({ pts: 15 })); // 0% L10

    const props = [
        { athlete_id: '1', player_name: 'Jayson Tatum', team_abbr: 'BOS', position: 'PF', benchmark_line: 26.5, expected_pts: 29.1, over_prob: 64, form_score: 88, gamelog_json: hotLog },
        { athlete_id: '2', player_name: 'Jalen Brunson', team_abbr: 'NYK', position: 'PG', benchmark_line: 25.5, expected_pts: 24.0, over_prob: 48, form_score: 60, gamelog_json: coldLog },
        { athlete_id: '3', player_name: 'Nikola Jokic', team_abbr: 'DEN', position: 'C', benchmark_line: 27.5, expected_pts: 30.0, over_prob: 78, form_score: 95, gamelog_json: hotLog }
    ];

    const rows = frontOffice.buildMatchupCheatSheetRows(teamA, teamB, props, 'nba');
    assert.equal(rows.length, 2);
    assert.equal(rows[0].player_name, 'Jayson Tatum');
    assert.equal(rows[0].isHotHit, true);
    assert.equal(rows[0].hitRates.l10Pct, 80);
    assert.equal(rows[1].player_name, 'Jalen Brunson');
    assert.equal(rows[1].isHotHit, false);

    assert.deepEqual(frontOffice.buildMatchupCheatSheetRows(
        { team_abbr: 'DUKE', league: 'ncaab' },
        { team_abbr: 'KU', league: 'ncaab' },
        props,
        'ncaab'
    ), []);
});

test('dashboard.html, nba/index.html, player-prop-lab.js, and nba-front-office.js wire all 3 upgrades cleanly', () => {
    const dashboardHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    const nbaHtml = fs.readFileSync(path.join(ROOT, 'nba', 'index.html'), 'utf8');
    const propJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'player-prop-lab.js'), 'utf8');
    const foJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'nba-front-office.js'), 'utf8');

    for (const html of [dashboardHtml, nbaHtml]) {
        assert.match(html, /id="fo-watchlist-container"/);
        assert.match(html, /id="dossier-watchlist-btn"/);
        assert.match(html, /player-prop-lab\.js\?v=4/);
        assert.match(html, /nba-front-office\.js\?v=6/);
    }

    assert.match(propJs, /prop-hitrate-row/);
    assert.match(propJs, /id="prop-modal-hitrate-bar"/);
    assert.match(propJs, /data-watchlist-toggle="player"/);
    assert.match(propJs, /terminal_front_office_watchlist/);

    assert.match(foJs, /id="compare-cheat-sheet-slot"/);
    assert.match(foJs, /id="btn-save-cheat-sheet"/);
    assert.match(foJs, /exportMatchupCheatSheetPng/);
    assert.match(foJs, /data-watchlist-toggle="team"/);
    assert.match(foJs, /renderWatchlistStrip/);
});
