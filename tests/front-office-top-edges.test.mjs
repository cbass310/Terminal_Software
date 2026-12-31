import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const fo = require('../assets/js/nba-front-office.js');

test('computeLeagueRankings ranks NBA offense, defense (lower is better), net rating, and skips NaN cleanly', () => {
    const sampleNba = [
        { team_abbr: 'DET', team_name: 'Detroit Pistons', off_rating: 118.8, def_rating: 113.5, net_rating: 5.3, win_pct: 0.625 },
        { team_abbr: 'OKC', team_name: 'Oklahoma City Thunder', off_rating: 117.4, def_rating: 105.2, net_rating: 12.2, win_pct: 0.810 },
        { team_abbr: 'CHI', team_name: 'Chicago Bulls', off_rating: 112.1, def_rating: 119.8, net_rating: -7.7, win_pct: 0.375 },
        { team_abbr: 'WAS', team_name: 'Washington Wizards', off_rating: 'NaN', def_rating: null, net_rating: -11.4, win_pct: 0.190 }
    ];

    const rankings = fo.computeLeagueRankings(sampleNba, 'nba');
    assert.equal(rankings.totalTeams, 4);
    assert.equal(rankings.byAbbr.DET.ranks.off, 1);
    assert.equal(rankings.byAbbr.OKC.ranks.def, 1);
    assert.equal(rankings.byAbbr.CHI.ranks.def, 3);
    assert.equal(rankings.byAbbr.WAS.ranks.off, undefined);
    assert.equal(rankings.byAbbr.WAS.ranks.def, undefined);
    assert.equal(rankings.byAbbr.WAS.ranks.net, 4);
});

test('computeTopMatchupEdges highlights >=15 strong mismatches and builds clean NFL & NHL ranks', () => {
    // 20 synthetic NBA teams so gap >= 15 is clear
    const teams = Array.from({ length: 20 }, (_, idx) => {
        const num = idx + 1;
        return {
            team_abbr: `T${String(num).padStart(2, '0')}`,
            team_name: `Team ${num}`,
            league: 'nba',
            off_rating: 120 - idx * 0.6,
            def_rating: 106 + idx * 0.8,
            net_rating: (120 - idx * 0.6) - (106 + idx * 0.8),
            win_pct: 0.80 - idx * 0.03
        };
    });

    // Compare T02 (#2 off, #2 def) vs T19 (#19 off, #19 def) -> Gap = 17
    const res = fo.computeTopMatchupEdges(teams[1], teams[18], teams, 'nba');
    assert.equal(res.isTightSlate, false);
    assert.ok(res.edges.length >= 3 && res.edges.length <= 4);
    assert.equal(res.edges[0].absGap, 17);
    assert.equal(res.edges[0].tier, 'strong');
    assert.match(res.edges[0].badgeText, /^▲ STRONG (OFFENSIVE|DEFENSIVE) EDGE$/);

    // NFL league check
    const nflTeams = fo.SAMPLE_NFL_FALLBACK_TEAMS.map((t) => fo.normalizeTeamRow(t, 'nfl'));
    const nflRes = fo.computeTopMatchupEdges(nflTeams[0], nflTeams[nflTeams.length - 1], nflTeams, 'nfl');
    assert.ok(nflRes.edges.length >= 2);
    for (const edge of nflRes.edges) {
        assert.ok(Number.isFinite(edge.leftRank));
        assert.ok(Number.isFinite(edge.rightRank));
        assert.ok(Number.isFinite(edge.absGap));
        assert.equal(String(edge.metricReadout).includes('NaN'), false);
        assert.equal(String(edge.metricReadout).includes('undefined'), false);
    }

    // NHL league check
    const car = fo.normalizeTeamRow(fo.SAMPLE_NHL_FALLBACK_TEAMS[0], 'nhl');
    const nhlTeams = [
        car,
        fo.normalizeTeamRow({ team_abbr: 'FLA', team_name: 'Florida Panthers', conference: 'Eastern', seed: 2, games_played: 35, wins: 22, losses: 10, ot_losses: 3, points: 47, point_pct: 0.671, goals_for: 118, goals_against: 95, goal_diff: 23, gf_per_game: 3.37, ga_per_game: 2.71 }, 'nhl'),
        fo.normalizeTeamRow({ team_abbr: 'SJS', team_name: 'San Jose Sharks', conference: 'Western', seed: 16, games_played: 35, wins: 11, losses: 20, ot_losses: 4, points: 26, point_pct: 0.371, goals_for: 84, goals_against: 132, goal_diff: -48, gf_per_game: 2.40, ga_per_game: 3.77 }, 'nhl')
    ];
    const nhlRes = fo.computeTopMatchupEdges(nhlTeams[0], nhlTeams[2], nhlTeams, 'nhl');
    assert.ok(nhlRes.edges.length >= 2);
});

test('computeTopMatchupEdges handles tightly matched teams and moderate 8-14 gaps cleanly', () => {
    const teams = Array.from({ length: 16 }, (_, idx) => ({
        team_abbr: `N${idx + 1}`,
        team_name: `Club ${idx + 1}`,
        league: 'nba',
        off_rating: 118 - idx * 0.5,
        def_rating: 108 + idx * 0.5,
        net_rating: (118 - idx * 0.5) - (108 + idx * 0.5),
        win_pct: 0.72 - idx * 0.02
    }));

    // Adjacent teams (#3 vs #4): no gap >= 10 -> tight slate with SLIGHT EDGE / EVEN MATCHUP
    const tightRes = fo.computeTopMatchupEdges(teams[2], teams[3], teams, 'nba');
    assert.equal(tightRes.isTightSlate, true);
    assert.ok(tightRes.edges.length >= 2 && tightRes.edges.length <= 3);
    assert.equal(tightRes.edges[0].badgeText, '• TIGHT MATCHUP');
    assert.ok(['SLIGHT EDGE', 'EVEN MATCHUP'].includes(tightRes.edges[0].tightNote));

    // Moderate gap (8-14): #2 off vs #12 def -> gap = 10
    const modRes = fo.computeTopMatchupEdges(teams[1], teams[11], teams, 'nba');
    assert.equal(modRes.isTightSlate, false);
    const modEdge = modRes.edges.find((e) => e.absGap >= 8 && e.absGap <= 14);
    assert.ok(modEdge, 'Expected a moderate gap edge in 8-14 range');
    assert.equal(modEdge.tier, 'moderate');
    assert.equal(modEdge.badgeText, '▲ MODERATE EDGE');
});

test('buildTopEdgesAiHref formats ?q= URL cleanly and DOM/HTML wiring places TOP MATCHUP EDGES above #compare-simulator-slot', () => {
    const teamA = { team_abbr: 'DET', team_name: 'Detroit Pistons', league: 'nba' };
    const teamB = { team_abbr: 'CHI', team_name: 'Chicago Bulls', league: 'nba' };
    const edgesRes = {
        edges: [{ headline: 'DET Offense vs. CHI Defense', leftRank: 3, rightRank: 27, absGap: 24 }]
    };

    const dashHref = fo.buildTopEdgesAiHref(teamA, teamB, edgesRes, 'nba', '/dashboard.html');
    assert.ok(dashHref.startsWith('terminal-ai.html?q='));
    const decoded = new URLSearchParams(dashHref.split('?')[1]).get('q');
    assert.match(decoded, /Break down the key NBA matchup edges between Detroit Pistons \(DET\) and Chicago Bulls \(CHI\)/);

    const nbaSubHref = fo.buildTopEdgesAiHref(teamA, teamB, edgesRes, 'nba', '/nba/index.html');
    assert.ok(nbaSubHref.startsWith('../terminal-ai.html?q='));

    const foJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'nba-front-office.js'), 'utf8');
    const opinionJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'opinion-desk.js'), 'utf8');
    const dashHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    const nbaHtml = fs.readFileSync(path.join(ROOT, 'nba', 'index.html'), 'utf8');
    const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

    const edgesSlotPos = foJs.indexOf('id="compare-matchup-edges-slot"');
    const simSlotPos = foJs.indexOf('id="compare-simulator-slot"');
    assert.ok(edgesSlotPos > 0 && simSlotPos > edgesSlotPos, '#compare-matchup-edges-slot must sit above #compare-simulator-slot');
    assert.match(foJs, /TOP MATCHUP EDGES/);
    assert.match(foJs, /Ask Terminal AI About This Matchup/);
    assert.match(opinionJs, /params\.get\(['"]q['"]\)/);
    assert.match(dashHtml, /nba-front-office\.js\?v=8/);
    assert.match(nbaHtml, /nba-front-office\.js\?v=8/);
    assert.match(swJs, /terminal-arcade-cache-v(?:3[4-9]|[4-9]\d)/);
});
