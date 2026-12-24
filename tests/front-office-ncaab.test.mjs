import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const fo = require('../assets/js/nba-front-office.js');
const sim = require('../assets/js/matchup-simulator.js');

test('normalizeTeamRow parses ncaab_team_outlooks rows with espn_id, logo_url, AP/Bubble bucket, and BUBBLE WATCH verdict', () => {
    const duke = fo.normalizeTeamRow({
        team_abbr: 'DUKE',
        espn_id: '150',
        team_name: 'Duke Blue Devils',
        conference: 'ACC',
        division: 'AP TOP 25',
        seed: 1,
        wins: 11,
        losses: 1,
        off_rating: 83.4,
        def_rating: 62.8,
        net_rating: 20.6,
        verdict_tag: 'CONTENDER',
        prev_verdict_tag: 'VALUE BUY',
        prev_seed: 3,
        verdict_changed_at: new Date().toISOString()
    }, 'ncaab');

    assert.equal(duke.league, 'ncaab');
    assert.equal(duke.espn_id, '150');
    assert.equal(duke.logo_url, 'https://a.espncdn.com/i/teamlogos/ncaa/500/150.png');
    assert.equal(duke.tier_bucket, 'AP TOP 25');
    assert.equal(duke.conference, 'ACC');
    assert.equal(fo.getSeedDelta(duke), 2);
    assert.equal(fo.isRecentFlip(duke), true);

    const bubbleTeam = fo.normalizeTeamRow({
        team_abbr: 'CONN',
        espn_id: '41',
        team_name: 'UConn Huskies',
        conference: 'Big East',
        seed: 27,
        wins: 8,
        losses: 4,
        off_rating: 78.2,
        def_rating: 71.0,
        verdict_tag: 'BUBBLE WATCH'
    }, 'ncaab');

    assert.equal(bubbleTeam.team_abbr, 'UCONN');
    assert.equal(bubbleTeam.tier_bucket, 'BUBBLE / RV');
    assert.equal(bubbleTeam.verdict_tag, 'BUBBLE WATCH');
    assert.ok(Math.abs(bubbleTeam.net_rating - 7.2) < 0.01);
});

test('parseNcaabScoreboardEvents indexes live/upcoming NCAAB matchups by espn_id and normalized abbr', () => {
    const parsed = fo.parseNcaabScoreboardEvents([
        {
            id: '401711001',
            competitions: [{
                status: { type: { state: 'pre', shortDetail: '7:00 PM ET' } },
                competitors: [
                    { homeAway: 'away', team: { id: '150', abbreviation: 'DUKE', displayName: 'Duke Blue Devils' } },
                    { homeAway: 'home', team: { id: '153', abbreviation: 'UNC', displayName: 'North Carolina Tar Heels' } }
                ],
                odds: [{
                    details: 'DUKE -4.5',
                    overUnder: 151.5,
                    awayTeamOdds: { moneyLine: -195 },
                    homeTeamOdds: { moneyLine: 162 }
                }]
            }]
        },
        {
            id: '401711002',
            competitions: [{
                status: { type: { state: 'post', shortDetail: 'Final' } },
                competitors: [
                    { homeAway: 'away', team: { id: '248', abbreviation: 'HOU', displayName: 'Houston Cougars' } },
                    { homeAway: 'home', team: { id: '2', abbreviation: 'AUB', displayName: 'Auburn Tigers' } }
                ]
            }]
        }
    ]);

    assert.equal(parsed.byId['150'].opponentAbbr, 'UNC');
    assert.equal(parsed.byId['150'].opponentEspnId, '153');
    assert.equal(parsed.byId['150'].spread, 'DUKE -4.5');
    assert.equal(parsed.byId['150'].total, 151.5);
    assert.equal(parsed.byAbbr['UNC'].isHome, true);
    assert.equal(parsed.byId['248'], undefined);
});

test('NCAAB Dossier prompt, Comparator stat rows, and Monte Carlo H1/H2 simulator work end-to-end', () => {
    const duke = fo.normalizeTeamRow(fo.SAMPLE_NCAAB_FALLBACK_TEAMS[0], 'ncaab');
    const hou = fo.normalizeTeamRow(fo.SAMPLE_NCAAB_FALLBACK_TEAMS[2], 'ncaab');

    const statRows = fo.buildComparatorStatRows(duke, hou);
    assert.equal(statRows.length, 5);
    assert.equal(statRows[0].label, 'PPG');
    assert.equal(statRows[1].label, 'OPP PPG');
    assert.equal(statRows[2].label, 'MARGIN');

    const prompt = fo.buildTeamContextPrompt(duke, 'Final Four ceiling?');
    assert.match(prompt, /\[NCAAB QUANT FRONT OFFICE CONTEXT\]/);
    assert.match(prompt, /#1 AP • ACC/);

    const simRes = sim.runMonteCarloSimulation('ncaab', duke, hou, {
        isTeamAHome: false,
        spread: 'DUKE -2.5',
        total: 141.5
    });
    assert.equal(simRes.league, 'ncaab');
    assert.equal(simRes.runs, 1000);
    assert.ok(simRes.avgScoreA >= 55 && simRes.avgScoreA <= 90);
    assert.ok(simRes.avgScoreB >= 55 && simRes.avgScoreB <= 90);
    assert.ok(simRes.coverProbA !== null && simRes.overProb !== null);

    const timeline = sim.buildPlayByPlayTimeline('ncaab', duke, hou, null);
    assert.equal(timeline.frames[0].period, 'H1');
    assert.equal(timeline.frames[1].period, 'H2');
    assert.equal(timeline.frames[timeline.frames.length - 1].period, 'FINAL');
});

test('dashboard.html and nba/index.html include NCAAB tab pill and 4 LEAGUES sidebar badge', () => {
    const dashHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    const nbaHtml = fs.readFileSync(path.join(ROOT, 'nba', 'index.html'), 'utf8');

    assert.match(dashHtml, /id="league-tab-ncaab"/);
    assert.match(dashHtml, />4 LEAGUES<\/span>/);
    assert.match(dashHtml, /id="verdict-filter-btn-4"/);

    assert.match(nbaHtml, /id="league-tab-ncaab"/);
    assert.match(nbaHtml, />4 LEAGUES<\/span>/);
    assert.match(nbaHtml, /id="verdict-filter-btn-4"/);
});
