import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const propLab = require('../assets/js/player-prop-lab.js');

const ROOT = path.resolve(import.meta.dirname, '..');

test('normalizePlayerRow and normalizePositionBucket parse Supabase numeric strings cleanly', () => {
    const p = propLab.normalizePlayerRow({
        athlete_id: '3945274',
        player_name: 'Luka Doncic',
        team_abbr: 'LAL',
        position: 'PG',
        headshot_url: 'https://a.espncdn.com/i/headshots/nba/players/full/3945274.png',
        games_played: 24,
        mpg: '36.4',
        season_ppg: '36.5',
        season_rpg: '6.7',
        season_apg: '7.8',
        fg_pct: '45.7',
        l5_ppg: '39.0',
        l5_rpg: '8.0',
        l5_apg: '8.2',
        pts_trend_delta: '2.5',
        form_score: 62,
        opponent_abbr: 'DEN',
        expected_pts: '38.2',
        expected_reb: '7.3',
        expected_ast: '8.0',
        benchmark_pts_line: '36.5',
        over_pts_prob: 57,
        under_pts_prob: 43,
        gamelog_json: [
            { date: '2026-12-22', opp: 'IND', pts: 39, reb: 6, ast: 7, stl: 0, blk: 1, tov: 2, fg_pct: 45.2, tp_pct: 29.4, ft_pct: 75, min: 36 },
            { date: '2026-12-18', opp: 'DEN', pts: 34, reb: 8, ast: 10, stl: 2, blk: 0, tov: 3, fg_pct: 50.0, tp_pct: 40.0, ft_pct: 80, min: 38 }
        ]
    });

    assert.equal(p.athlete_id, '3945274');
    assert.equal(p.pos_bucket, 'G');
    assert.equal(p.season_ppg, 36.5);
    assert.equal(p.expected_pts, 38.2);
    assert.equal(p.benchmark_pts_line, 36.5);
    assert.equal(p.over_pts_prob, 57);
    assert.equal(p.under_pts_prob, 43);
    assert.equal(p.gamelog_json.length, 2);
});

test('filterAndSortPlayers, computeLeadersStrip, and findPlayerByIdentifier handle filters and abbreviated Team Leader names', () => {
    const players = [
        propLab.normalizePlayerRow({
            athlete_id: '1', player_name: 'Jayson Tatum', team_abbr: 'BOS', position: 'SF',
            season_ppg: 28.4, season_rpg: 8.7, season_apg: 5.8, form_score: 74,
            opponent_abbr: 'NYK', expected_pts: 30.1, benchmark_pts_line: 28.5, over_pts_prob: 63, under_pts_prob: 37
        }),
        propLab.normalizePlayerRow({
            athlete_id: '2', player_name: 'Shai Gilgeous-Alexander', team_abbr: 'OKC', position: 'PG',
            season_ppg: 31.2, season_rpg: 5.5, season_apg: 6.4, form_score: 78,
            opponent_abbr: null, expected_pts: 31.0, benchmark_pts_line: 30.5, over_pts_prob: 54, under_pts_prob: 46
        }),
        propLab.normalizePlayerRow({
            athlete_id: '3', player_name: 'Domantas Sabonis', team_abbr: 'SAC', position: 'C',
            season_ppg: 20.8, season_rpg: 13.5, season_apg: 6.9, form_score: 68,
            opponent_abbr: 'LAL', expected_pts: 19.5, benchmark_pts_line: 21.5, over_pts_prob: 38, under_pts_prob: 62
        })
    ];

    const leaders = propLab.computeLeadersStrip(players);
    assert.equal(leaders.ppg.athlete_id, '2');
    assert.equal(leaders.apg.athlete_id, '3');
    assert.equal(leaders.rpg.athlete_id, '3');

    const tonight = propLab.filterAndSortPlayers(players, { tonightOnly: true, position: 'ALL', sortBy: 'edge' });
    assert.equal(tonight.length, 2);
    assert.equal(tonight[0].athlete_id, '1'); // 63% edge > 62% edge

    const hotOnly = propLab.filterAndSortPlayers(players, { hotFormOnly: true, position: 'ALL', sortBy: 'form' });
    assert.equal(hotOnly.length, 2);
    assert.equal(hotOnly[0].athlete_id, '2');

    // Team Leader abbreviated match "J. Tatum" + team "BOS"
    const tatum = propLab.findPlayerByIdentifier(players, 'J. Tatum', 'BOS');
    assert.equal(tatum.athlete_id, '1');

    // Team Leader abbreviated match "S. Gilgeous-Alexander"
    const sga = propLab.findPlayerByIdentifier(players, 'S. Gilgeous-Alexander', 'OKC');
    assert.equal(sga.athlete_id, '2');
});

test('computeOpponentSplits, SVG trend charts, and buildPropContextPrompt build accurate analytics & prompts', () => {
    const p = propLab.normalizePlayerRow({
        athlete_id: '3945274',
        player_name: 'Luka Doncic',
        team_abbr: 'LAL',
        position: 'G',
        season_ppg: 36.5,
        season_rpg: 6.7,
        season_apg: 7.8,
        fg_pct: 45.7,
        l5_ppg: 39.0,
        l5_rpg: 8.0,
        l5_apg: 8.2,
        pts_trend_delta: 2.5,
        form_score: 62,
        opponent_abbr: 'DEN',
        expected_pts: 38.2,
        expected_reb: 7.3,
        expected_ast: 8.0,
        benchmark_pts_line: 36.5,
        over_pts_prob: 57,
        under_pts_prob: 43,
        gamelog_json: [
            { date: '2026-12-22', opp: 'IND', pts: 39, reb: 6, ast: 7, fg_pct: 45.2, tp_pct: 29.4, min: 36 },
            { date: '2026-12-18', opp: 'DEN', pts: 34, reb: 8, ast: 10, fg_pct: 50.0, tp_pct: 40.0, min: 38 },
            { date: '2026-12-10', opp: 'DEN', pts: 42, reb: 10, ast: 8, fg_pct: 52.0, tp_pct: 42.0, min: 39 }
        ]
    });

    const chron = propLab.sortGameLogChronological(p.gamelog_json);
    assert.equal(chron[0].date, '2026-12-10');
    assert.equal(chron[2].date, '2026-12-22');

    const denSplits = propLab.computeOpponentSplits(p.gamelog_json, 'DEN');
    assert.equal(denSplits.gp, 2);
    assert.equal(denSplits.ppg, 38.0);
    assert.equal(denSplits.rpg, 9.0);
    assert.equal(denSplits.apg, 9.0);
    assert.equal(denSplits.fgPct, 51.0);

    const ptsSvg = propLab.buildPointsChartSvg(chron, p.benchmark_pts_line);
    assert.match(ptsSvg, /LINE 36\.5/);
    assert.match(ptsSvg, /data-chart-tip="12\/22 • vs IND • 39 PTS"/);

    const raSvg = propLab.buildRebAstChartSvg(chron);
    assert.match(raSvg, /data-chart-tip="12\/18 • vs DEN • 8 REB • 10 AST"/);

    const prompt = propLab.buildPropContextPrompt(p, 'Take Over or Under tonight?');
    assert.match(prompt, /Luka Doncic \(LAL • G\)/);
    assert.match(prompt, /Benchmark PTS Line: 36\.5 \| Over Prob: 57% \| Under Prob: 43%/);
    assert.match(prompt, /Take Over or Under tonight\?/);
});

test('classifyTransaction, normalizeTransaction, and filterTransactions classify ESPN NBA wire items cleanly', () => {
    const rawItems = [
        { date: '2026-12-20T08:00Z', description: 'Signed G Blake Wesley to a rest-of-season contract.', team: { abbreviation: 'IND', displayName: 'Indiana Pacers' } },
        { date: '2026-12-19T12:00Z', description: 'Acquired F Cameron Johnson in a trade with Brooklyn.', team: { abbreviation: 'NY', displayName: 'New York Knicks' } },
        { date: '2026-12-18T15:00Z', description: 'Waived G Shake Milton.', team: { abbreviation: 'GS', displayName: 'Golden State Warriors' } }
    ];

    const normalized = rawItems.map((item) => propLab.normalizeTransaction(item, 'nba'));
    assert.equal(normalized[0].category, 'SIGNING');
    assert.equal(normalized[1].category, 'TRADE');
    assert.equal(normalized[1].team_abbr, 'NYK');
    assert.equal(normalized[2].category, 'WAIVER');
    assert.equal(normalized[2].team_abbr, 'GSW');

    const nflTx = propLab.normalizeTransaction({
        date: '2026-12-22T08:00Z',
        description: 'Signed OL Jacob Rizy to the practice squad.',
        team: { abbreviation: 'WAS', displayName: 'Washington Commanders' }
    }, 'nfl');
    assert.equal(nflTx.league, 'nfl');
    assert.equal(nflTx.team_abbr, 'WSH');
    assert.equal(nflTx.category, 'SIGNING');

    const nhlTx = propLab.normalizeTransaction({
        date: '2026-12-22T08:00Z',
        description: 'Acquired F in trade from Tampa Bay.',
        team: { abbreviation: 'LA', displayName: 'Los Angeles Kings' }
    }, 'nhl');
    assert.equal(nhlTx.league, 'nhl');
    assert.equal(nhlTx.team_abbr, 'LAK');
    assert.equal(nhlTx.category, 'TRADE');

    assert.equal(propLab.filterTransactions(normalized, { category: 'TRADES', team: 'ALL' }).length, 1);
    assert.equal(propLab.filterTransactions(normalized, { category: 'SIGNINGS', team: 'IND' }).length, 1);
    assert.equal(propLab.filterTransactions(normalized, { category: 'WAIVERS', team: 'GSW' }).length, 1);
});

test('dashboard.html, nba/index.html, and nba-front-office.js wire single-line league logo header, sub-views, and prop lab', () => {
    const dashboardHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    const nbaHtml = fs.readFileSync(path.join(ROOT, 'nba', 'index.html'), 'utf8');
    const foJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'nba-front-office.js'), 'utf8');

    for (const html of [dashboardHtml, nbaHtml]) {
        assert.match(html, /id="front-office-league-logo"/);
        assert.match(html, /id="nba-subview-switcher"/);
        assert.match(html, /id="fo-subview-btn-teams"/);
        assert.match(html, /id="fo-subview-btn-props"/);
        assert.match(html, /id="fo-subview-btn-transactions"/);
        assert.match(html, /id="fo-subview-teams"/);
        assert.match(html, /id="fo-subview-props"/);
        assert.match(html, /id="fo-subview-transactions"/);
        assert.match(html, /id="nba-subview-switcher"[\s\S]*id="btn-front-office-compare"/);
        assert.match(html, /player-prop-lab\.js\?v=3/);
        assert.match(html, /nba-front-office\.js\?v=4/);
    }

    assert.match(foJs, /setFrontOfficeSubView/);
    assert.match(foJs, /openPlayerPropModal/);
    assert.match(foJs, /leagues\/500\/nba\.png/);
    assert.match(foJs, /leagues\/500\/nfl\.png/);
    assert.match(foJs, /leagues\/500\/nhl\.png/);
});

test('NFL and NHL player props normalize, rank leaders, compute splits, and render SVG charts cleanly', () => {
    const burrow = propLab.normalizePlayerRow({
        athlete_id: '3915511',
        player_name: 'Joe Burrow',
        team_abbr: 'CIN',
        position: 'QB',
        primary_stat_label: 'PASS YDS',
        season_primary: '286.9',
        l5_primary: '244.2',
        trend_delta: '-42.7',
        season_tds: 32,
        secondary_line: '32 PASS TD • 244.2 L5 YDS/G',
        form_score: 53,
        opponent_abbr: 'IND',
        expected_primary: '290.7',
        benchmark_line: '286.5',
        over_prob: 48,
        under_prob: 52,
        gamelog_json: [
            { date: '2026-12-20', opp: 'CAR', primary: 257, td: 2, secondary: '22/37', extra: -1 },
            { date: '2026-12-13', opp: 'IND', primary: 312, td: 3, secondary: '28/39', extra: 0 }
        ]
    }, 'nfl');
    const henry = propLab.normalizePlayerRow({
        athlete_id: '3043078',
        player_name: 'Derrick Henry',
        team_abbr: 'BAL',
        position: 'RB',
        primary_stat_label: 'RUSH YDS',
        season_primary: '112.4',
        l5_primary: '126.0',
        trend_delta: '13.6',
        season_tds: 16,
        form_score: 82,
        opponent_abbr: 'PIT',
        expected_primary: '118.5',
        benchmark_line: '99.5',
        over_prob: 67,
        under_prob: 33,
        gamelog_json: [{ date: '2026-12-21', opp: 'PIT', primary: 133, td: 2, secondary: '26', extra: 19 }]
    }, 'nfl');
    const chase = propLab.normalizePlayerRow({
        athlete_id: '4362628',
        player_name: "Ja'Marr Chase",
        team_abbr: 'CIN',
        position: 'WR',
        primary_stat_label: 'REC YDS',
        season_primary: '104.2',
        l5_primary: '118.0',
        trend_delta: '13.8',
        season_tds: 14,
        form_score: 86,
        expected_primary: '110.2',
        benchmark_line: '96.5',
        over_prob: 64,
        under_prob: 36,
        gamelog_json: []
    }, 'nfl');

    assert.equal(burrow.league, 'nfl');
    assert.equal(burrow.pos_bucket, 'QB');
    assert.equal(burrow.benchmark_line, 286.5);

    const nflLeaders = propLab.computeLeadersStrip([burrow, henry, chase], 'nfl');
    assert.equal(nflLeaders.pass.athlete_id, '3915511');
    assert.equal(nflLeaders.rush.athlete_id, '3043078');
    assert.equal(nflLeaders.rec.athlete_id, '4362628');

    const indSplit = propLab.computeOpponentSplits(burrow.gamelog_json, 'IND', 'nfl');
    assert.equal(indSplit.gp, 1);
    assert.equal(indSplit.primaryAvg, 312);
    assert.equal(indSplit.tdsTotal, 3);

    const nflPrimarySvg = propLab.buildPointsChartSvg(propLab.sortGameLogChronological(burrow.gamelog_json), burrow.benchmark_line, 'nfl', 'YDS');
    assert.match(nflPrimarySvg, /LINE 286\.5/);
    assert.match(nflPrimarySvg, /312 YDS/);
    const nflTdSvg = propLab.buildSecondaryChartSvg(propLab.sortGameLogChronological(burrow.gamelog_json), 'nfl');
    assert.match(nflTdSvg, /TOUCHDOWNS/);
    assert.match(nflTdSvg, /3 TD/);

    const mcdavid = propLab.normalizePlayerRow({
        athlete_id: '8478402',
        player_name: 'Connor McDavid',
        team_abbr: 'EDM',
        position: 'C',
        primary_stat_label: 'SHOTS ON GOAL',
        season_sog: '2.9',
        season_pts: '1.80',
        season_goals: 18,
        season_assists: 27,
        l5_sog: '2.8',
        l5_pts: '1.80',
        trend_delta: '-0.1',
        form_score: 54,
        opponent_abbr: 'LA',
        expected_sog: '3.1',
        expected_pts: '1.85',
        benchmark_line: '2.5',
        over_prob: 62,
        under_prob: 38,
        gamelog_json: [
            { date: '2026-12-20', opp: 'ANA', sog: 4, g: 1, a: 1, pts: 2, toi: '25:17', plus_minus: 2 },
            { date: '2026-12-18', opp: 'LA', sog: 5, g: 2, a: 1, pts: 3, toi: '23:10', plus_minus: 3 }
        ]
    }, 'nhl');

    assert.equal(mcdavid.league, 'nhl');
    assert.equal(mcdavid.opponent_abbr, 'LAK');
    assert.equal(mcdavid.expected_primary, 3.1);

    const nhlLeaders = propLab.computeLeadersStrip([mcdavid], 'nhl');
    assert.equal(nhlLeaders.sog.athlete_id, '8478402');
    assert.equal(nhlLeaders.goals.athlete_id, '8478402');
    assert.equal(nhlLeaders.pts.athlete_id, '8478402');

    const lakSplit = propLab.computeOpponentSplits(mcdavid.gamelog_json, 'LAK', 'nhl');
    assert.equal(lakSplit.gp, 1);
    assert.equal(lakSplit.sogAvg, 5);
    assert.equal(lakSplit.goalsTotal, 2);

    const nhlSvg = propLab.buildPointsChartSvg(propLab.sortGameLogChronological(mcdavid.gamelog_json), mcdavid.benchmark_line, 'nhl', 'SOG');
    assert.match(nhlSvg, /LINE 2\.5/);
    assert.match(nhlSvg, /5 SOG/);
    const nhlGaSvg = propLab.buildSecondaryChartSvg(propLab.sortGameLogChronological(mcdavid.gamelog_json), 'nhl');
    assert.match(nhlGaSvg, /GOALS \/ ASSISTS/);
    assert.match(nhlGaSvg, /2G • 1A/);

    const nhlPrompt = propLab.buildPropContextPrompt(mcdavid, 'Take Over or Under SOG tonight?');
    assert.match(nhlPrompt, /\[NHL PLAYER PROP & TREND LAB CONTEXT\]/);
    assert.match(nhlPrompt, /Shots on Goal: 2\.9 SOG\/G/);
});
