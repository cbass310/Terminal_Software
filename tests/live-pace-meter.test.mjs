import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const bridge = require('../assets/js/live-bridge.js');

test('computeLiveTotalProjection returns null for non-live, unsupported sports, or missing O/U line', () => {
    assert.equal(bridge.computeLiveTotalProjection({
        leagueId: 'nba',
        state: 'pre',
        isLive: false,
        period: 1,
        displayClock: '12:00',
        away: { score: '0' },
        home: { score: '0' },
        odds: { overUnder: 224.5 }
    }), null);

    assert.equal(bridge.computeLiveTotalProjection({
        leagueId: 'nba',
        state: 'post',
        isLive: false,
        period: 4,
        displayClock: '0:00',
        away: { score: '115' },
        home: { score: '112' },
        odds: { overUnder: 224.5 }
    }), null);

    assert.equal(bridge.computeLiveTotalProjection({
        leagueId: 'mlb',
        state: 'in',
        isLive: true,
        period: 5,
        away: { score: '4' },
        home: { score: '3' },
        odds: { overUnder: 8.5 }
    }), null);

    assert.equal(bridge.computeLiveTotalProjection({
        leagueId: 'nba',
        state: 'in',
        isLive: true,
        period: 2,
        displayClock: '6:00',
        away: { score: '58' },
        home: { score: '56' },
        odds: { overUnder: null }
    }), null);
});

test('computeLiveTotalProjection applies regulation clocks and pace-blended projection across NBA, NFL, NHL, and NCAAB', () => {
    // NBA: Halftime (50% elapsed), 65 + 63 = 128 total vs O/U 220.5 -> raw 256, weight 0.5 -> 238.3 => STRONG OVER
    const nbaProj = bridge.computeLiveTotalProjection({
        leagueId: 'nba',
        state: 'in',
        isLive: true,
        statusShort: 'Halftime',
        period: 2,
        displayClock: '0:00',
        away: { score: '65' },
        home: { score: '63' },
        odds: { overUnder: 220.5 }
    });
    assert.equal(nbaProj.elapsedPct, 0.5);
    assert.equal(nbaProj.currentTotal, 128);
    assert.equal(nbaProj.projectedTotal, 238.3);
    assert.equal(nbaProj.verdict, 'STRONG OVER');
    assert.equal(nbaProj.verdictLabel, '▲ STRONG OVER');
    assert.equal(nbaProj.strengthPct, 99);

    // NFL: Q3 with 0:00 left = 75% elapsed (45/60m), 10 + 7 = 17 total vs O/U 47.5 -> raw 22.67, weight 0.75 -> 28.9 => STRONG UNDER
    const nflProj = bridge.computeLiveTotalProjection({
        leagueId: 'nfl',
        state: 'in',
        isLive: true,
        period: 3,
        displayClock: '0:00',
        away: { score: '10' },
        home: { score: '7' },
        odds: { overUnder: 47.5 }
    });
    assert.equal(nflProj.elapsedPct, 0.75);
    assert.equal(nflProj.projectedTotal, 28.9);
    assert.equal(nflProj.verdict, 'STRONG UNDER');
    assert.equal(nflProj.verdictLabel, '▼ STRONG UNDER');

    // NHL: End of 2nd period (40/60 = 0.6667 elapsed), 3 + 2 = 5 goals vs O/U 5.5 -> raw 7.5, proj 6.8 => STRONG OVER (>= +0.6)
    const nhlProj = bridge.computeLiveTotalProjection({
        leagueId: 'nhl',
        state: 'in',
        isLive: true,
        period: 2,
        statusShort: 'End of 2nd',
        away: { score: '3' },
        home: { score: '2' },
        odds: { overUnder: 5.5 }
    });
    assert.equal(nhlProj.verdict, 'STRONG OVER');
    assert.ok(nhlProj.delta >= 0.6);

    // NCAAB: 2nd half 10:00 left -> 30/40 = 0.75 elapsed, 55 + 52 = 107 vs O/U 140.5 -> proj ~142.0 -> LEAN OVER (+1.5 to +3.4)
    const ncaabProj = bridge.computeLiveTotalProjection({
        leagueId: 'ncaab',
        state: 'in',
        isLive: true,
        period: 2,
        displayClock: '10:00',
        away: { score: '55' },
        home: { score: '52' },
        odds: { overUnder: 140.5 }
    });
    assert.equal(ncaabProj.elapsedPct, 0.75);
    assert.equal(ncaabProj.projectedTotal, 142.1);
    assert.equal(ncaabProj.verdict, 'LEAN OVER');
});

test('renderLivePaceCardPillHtml only emits pills for STRONG OVER / STRONG UNDER and modal card renders SVG & strength bar', () => {
    const strongOverGame = {
        leagueId: 'nba',
        state: 'in',
        isLive: true,
        period: 2,
        statusShort: 'Halftime',
        away: { score: '64', abbr: 'BOS', linescores: [{ value: 33 }, { value: 31 }] },
        home: { score: '62', abbr: 'NYK', linescores: [{ value: 31 }, { value: 31 }] },
        odds: { overUnder: 220.5 }
    };
    const pill = bridge.renderLivePaceCardPillHtml(strongOverGame);
    assert.match(pill, /PROJ 236\.3 • ▲ OVER/);

    const onPaceGame = {
        leagueId: 'nba',
        state: 'in',
        isLive: true,
        period: 2,
        statusShort: 'Halftime',
        away: { score: '55' },
        home: { score: '55' },
        odds: { overUnder: 220.5 }
    };
    assert.equal(bridge.renderLivePaceCardPillHtml(onPaceGame), '');

    const modalCard = bridge.renderLiveTotalProjectionCardHtml(
        strongOverGame,
        strongOverGame.away.linescores,
        strongOverGame.home.linescores
    );
    assert.match(modalCard, /LIVE TOTAL PROJECTION/);
    assert.match(modalCard, /▲ STRONG OVER/);
    assert.match(modalCard, /Strength \+\d+%/);
    assert.match(modalCard, /<svg[^>]+Live Period Pace Chart/);
    assert.match(modalCard, /stroke-dasharray="4 3"/);

    // Pre-game & final games render no modal pace panel
    assert.equal(bridge.renderLiveTotalProjectionCardHtml({ ...strongOverGame, state: 'pre', isLive: false }, [], []), '');
    assert.equal(bridge.renderLiveTotalProjectionCardHtml({ ...strongOverGame, state: 'post', isLive: false }, [], []), '');

    const dashHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    assert.match(dashHtml, /live-bridge\.js\?v=diorama-1/);
});
