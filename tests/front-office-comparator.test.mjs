import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const bridge = require('../assets/js/live-bridge.js');
const frontOffice = require('../assets/js/nba-front-office.js');

const ROOT = path.resolve(import.meta.dirname, '..');

test('normalizeSlateTeamAbbr normalizes ESPN NBA/NFL/NHL quirks to Supabase canonical abbreviations', () => {
    // NBA quirks
    assert.equal(bridge.normalizeSlateTeamAbbr('nba', 'GS'), 'GSW');
    assert.equal(bridge.normalizeSlateTeamAbbr('nba', 'no'), 'NOP');
    assert.equal(bridge.normalizeSlateTeamAbbr('nba', 'NY'), 'NYK');
    assert.equal(bridge.normalizeSlateTeamAbbr('nba', 'SA'), 'SAS');
    assert.equal(bridge.normalizeSlateTeamAbbr('nba', 'PHO'), 'PHX');
    assert.equal(bridge.normalizeSlateTeamAbbr('nba', 'BRK'), 'BKN');
    assert.equal(bridge.normalizeSlateTeamAbbr('nba', 'WSH'), 'WAS');
    assert.equal(bridge.normalizeSlateTeamAbbr('nba', 'UTAH'), 'UTA');
    assert.equal(bridge.normalizeSlateTeamAbbr('nba', 'BOS'), 'BOS');

    // NFL quirks
    assert.equal(bridge.normalizeSlateTeamAbbr('nfl', 'WAS'), 'WSH');
    assert.equal(bridge.normalizeSlateTeamAbbr('nfl', 'LA'), 'LAR');
    assert.equal(bridge.normalizeSlateTeamAbbr('nfl', 'JAC'), 'JAX');
    assert.equal(bridge.normalizeSlateTeamAbbr('nfl', 'OAK'), 'LV');
    assert.equal(bridge.normalizeSlateTeamAbbr('nfl', 'SD'), 'LAC');
    assert.equal(bridge.normalizeSlateTeamAbbr('nfl', 'DET'), 'DET');

    // NHL quirks
    assert.equal(bridge.normalizeSlateTeamAbbr('nhl', 'LA'), 'LAK');
    assert.equal(bridge.normalizeSlateTeamAbbr('nhl', 'NJ'), 'NJD');
    assert.equal(bridge.normalizeSlateTeamAbbr('nhl', 'SJ'), 'SJS');
    assert.equal(bridge.normalizeSlateTeamAbbr('nhl', 'TB'), 'TBL');
    assert.equal(bridge.normalizeSlateTeamAbbr('nhl', 'MON'), 'MTL');
    assert.equal(bridge.normalizeSlateTeamAbbr('nhl', 'WAS'), 'WSH');
    assert.equal(bridge.normalizeSlateTeamAbbr('nhl', 'UTAH'), 'UTA');
});

test('buildTerminalLiveSlate populates NBA/NFL/NHL keys for pre/in games and excludes post games & unsupported leagues', () => {
    const games = [
        {
            id: '401800001',
            leagueId: 'nba',
            state: 'in',
            isLive: true,
            statusShort: 'Q3 04:12',
            away: { abbr: 'GS', displayName: 'Golden State Warriors', moneyline: '+145' },
            home: { abbr: 'NO', displayName: 'New Orleans Pelicans', moneyline: '-170' },
            odds: { details: 'NO -4.5', overUnder: 228.5, awayML: '+145', homeML: '-170' }
        },
        {
            id: '401800002',
            leagueId: 'nfl',
            state: 'pre',
            isLive: false,
            statusShort: '8:15 PM ET',
            away: { abbr: 'WAS', displayName: 'Washington Commanders', moneyline: '+120' },
            home: { abbr: 'LA', displayName: 'Los Angeles Rams', moneyline: '-142' },
            odds: { details: 'LAR -2.5', overUnder: 48.5, awayML: '+120', homeML: '-142' }
        },
        {
            id: '401800003',
            leagueId: 'nhl',
            state: 'pre',
            isLive: false,
            statusShort: '7:00 PM ET',
            away: { abbr: 'TB', displayName: 'Tampa Bay Lightning', moneyline: '-130' },
            home: { abbr: 'NJ', displayName: 'New Jersey Devils', moneyline: '+110' },
            odds: { details: 'TBL -1.5', overUnder: 6.5, awayML: '-130', homeML: '+110' }
        },
        {
            id: '401800004',
            leagueId: 'nba',
            state: 'post',
            isLive: false,
            statusShort: 'Final',
            away: { abbr: 'BOS', displayName: 'Boston Celtics' },
            home: { abbr: 'NY', displayName: 'New York Knicks' },
            odds: { details: 'BOS -5.5', overUnder: 218.5 }
        },
        {
            id: '401800005',
            leagueId: 'ncaab',
            state: 'in',
            isLive: true,
            statusShort: '2H 10:00',
            away: { abbr: 'DUKE', displayName: 'Duke Blue Devils' },
            home: { abbr: 'UNC', displayName: 'North Carolina Tar Heels' },
            odds: { details: 'DUKE -3.5', overUnder: 151.5 }
        }
    ];

    const slate = bridge.buildTerminalLiveSlate(games);

    // NBA live game under both canonical abbrs
    assert.ok(slate.nba.GSW);
    assert.ok(slate.nba.NOP);
    assert.equal(slate.nba.GSW.opponentAbbr, 'NOP');
    assert.equal(slate.nba.GSW.opponentName, 'New Orleans Pelicans');
    assert.equal(slate.nba.GSW.isHome, false);
    assert.equal(slate.nba.GSW.isLive, true);
    assert.equal(slate.nba.GSW.statusText, 'Q3 04:12');
    assert.equal(slate.nba.GSW.spread, 'NO -4.5');
    assert.equal(slate.nba.GSW.total, 228.5);
    assert.equal(slate.nba.GSW.moneyline, '+145');
    assert.equal(slate.nba.GSW.gameTime, 'LIVE');

    assert.equal(slate.nba.NOP.opponentAbbr, 'GSW');
    assert.equal(slate.nba.NOP.isHome, true);
    assert.equal(slate.nba.NOP.moneyline, '-170');

    // NFL pre-game under WSH and LAR
    assert.ok(slate.nfl.WSH);
    assert.ok(slate.nfl.LAR);
    assert.equal(slate.nfl.WSH.opponentAbbr, 'LAR');
    assert.equal(slate.nfl.LAR.isHome, true);
    assert.equal(slate.nfl.LAR.gameTime, '8:15 PM ET');

    // NHL pre-game under TBL and NJD
    assert.ok(slate.nhl.TBL);
    assert.ok(slate.nhl.NJD);
    assert.equal(slate.nhl.TBL.opponentAbbr, 'NJD');
    assert.equal(slate.nhl.NJD.opponentAbbr, 'TBL');

    // Post-game NBA excluded
    assert.equal(slate.nba.BOS, undefined);
    assert.equal(slate.nba.NYK, undefined);

    // Unsupported league not in slate
    assert.equal(slate.ncaab, undefined);
});

test('buildComparatorStatRows highlights lower-is-better defensive edges and higher-is-better offensive edges across NBA, NFL, and NHL', () => {
    const nbaA = {
        league: 'nba',
        team_abbr: 'OKC',
        off_rating: 118.4,
        def_rating: 105.2,
        net_rating: 13.2,
        l10: '9-1',
        key_metrics: { splits: { ppg: '119.5', opp_ppg: '104.8' } }
    };
    const nbaB = {
        league: 'nba',
        team_abbr: 'BOS',
        off_rating: 120.1,
        def_rating: 109.6,
        net_rating: 10.5,
        l10: '7-3',
        key_metrics: { splits: { ppg: '121.0', opp_ppg: '108.9' } }
    };
    const nbaRows = frontOffice.buildComparatorStatRows(nbaA, nbaB);
    assert.deepEqual(
        nbaRows.map((r) => [r.label, r.winner]),
        [
            ['OFF RTG', 'B'],
            ['DEF RTG', 'A'],
            ['NET RTG', 'A'],
            ['PPG', 'B'],
            ['OPP PPG', 'A'],
            ['L10', 'A']
        ]
    );

    const nflA = {
        league: 'nfl',
        team_abbr: 'DET',
        ppg: 31.8,
        opp_ppg: 20.1,
        point_diff: 140,
        division_record: '5-0',
        streak: 'W4'
    };
    const nflB = {
        league: 'nfl',
        team_abbr: 'KC',
        ppg: 25.4,
        opp_ppg: 18.2,
        point_diff: 95,
        division_record: '4-1',
        streak: 'W6'
    };
    const nflRows = frontOffice.buildComparatorStatRows(nflA, nflB);
    assert.deepEqual(
        nflRows.map((r) => [r.label, r.winner]),
        [
            ['PPG', 'A'],
            ['OPP PPG', 'B'],
            ['PT DIFF', 'A'],
            ['DIV REC', 'A'],
            ['STREAK', 'B']
        ]
    );

    const nhlA = {
        league: 'nhl',
        team_abbr: 'WPG',
        points: 62,
        gf_per_game: 3.55,
        ga_per_game: 2.38,
        goal_diff: 45,
        last_10: '8-2-0'
    };
    const nhlB = {
        league: 'nhl',
        team_abbr: 'EDM',
        points: 58,
        gf_per_game: 3.68,
        ga_per_game: 2.74,
        goal_diff: 34,
        last_10: '7-2-1'
    };
    const nhlRows = frontOffice.buildComparatorStatRows(nhlA, nhlB);
    assert.deepEqual(
        nhlRows.map((r) => [r.label, r.winner]),
        [
            ['POINTS', 'A'],
            ['GF/G', 'B'],
            ['GA/G', 'A'],
            ['GOAL DIFF', 'A'],
            ['L10', 'A']
        ]
    );
});

test('findLiveMatchupForPair & buildMatchupContextPrompt inject live odds and dossier details', () => {
    globalThis.window = globalThis.window || {};
    globalThis.window.terminalLiveSlate = {
        nba: {
            LAL: {
                opponentAbbr: 'BOS',
                opponentName: 'Boston Celtics',
                isHome: false,
                isLive: true,
                statusText: 'Q2 06:30',
                spread: 'BOS -5.5',
                total: 229.5,
                moneyline: '+185',
                opponentMoneyline: '-220',
                gameTime: 'LIVE'
            }
        },
        nfl: {},
        nhl: {}
    };

    const lal = frontOffice.SAMPLE_FALLBACK_TEAMS.find((t) => t.team_abbr === 'LAL');
    const bos = frontOffice.SAMPLE_FALLBACK_TEAMS.find((t) => t.team_abbr === 'BOS');
    assert.ok(lal && bos);

    const matchup = frontOffice.findLiveMatchupForPair({ ...lal, league: 'nba' }, { ...bos, league: 'nba' });
    assert.ok(matchup);
    assert.equal(matchup.isLive, true);
    assert.equal(matchup.statusText, 'Q2 06:30');
    assert.equal(matchup.isTeamAHome, false);
    assert.equal(matchup.spread, 'BOS -5.5');
    assert.equal(matchup.total, 229.5);
    assert.equal(matchup.moneylineA, '+185');
    assert.equal(matchup.moneylineB, '-220');

    const prompt = frontOffice.buildMatchupContextPrompt(
        { ...lal, league: 'nba' },
        { ...bos, league: 'nba' },
        matchup,
        'Who covers the spread?'
    );
    assert.match(prompt, /\[NBA HEAD-TO-HEAD FRONT OFFICE MATCHUP CONTEXT\]/);
    assert.match(prompt, /\[TEAM A\] Los Angeles Lakers \(LAL\)/);
    assert.match(prompt, /\[TEAM B\] Boston Celtics \(BOS\)/);
    assert.match(prompt, /\[LIVE MARKET ODDS\] Status: Q2 06:30 \| Matchup: LAL @ BOS \| Spread: BOS -5\.5 \| Total O\/U: 229\.5/);
    assert.match(prompt, /User Question: Who covers the spread\?/);

    delete globalThis.window.terminalLiveSlate;
});

test('dashboard.html, nba/index.html, live-bridge.js, and nba-front-office.js wire bidirectional cross-linking cleanly', () => {
    const dashHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    const nbaHtml = fs.readFileSync(path.join(ROOT, 'nba', 'index.html'), 'utf8');
    const liveBridgeJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'live-bridge.js'), 'utf8');
    const foJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'nba-front-office.js'), 'utf8');

    for (const html of [dashHtml, nbaHtml]) {
        assert.match(html, /id="btn-front-office-compare"/);
        assert.match(html, /COMPARE TEAMS/);
        assert.match(html, /id="btn-playing-tonight-filter"/);
        assert.match(html, /PLAYING TONIGHT/);
    }

    assert.match(liveBridgeJs, /window\.terminalLiveSlate\s*=\s*buildTerminalLiveSlate/);
    assert.match(liveBridgeJs, /new CustomEvent\('terminal:slate-updated'/);
    assert.match(liveBridgeJs, /data-fo-crosslink-bar="true"/);
    assert.match(liveBridgeJs, /game\.leagueId === 'nba' \|\| game\.leagueId === 'nfl' \|\| game\.leagueId === 'nhl'/);
    assert.match(liveBridgeJs, /window\.openFrontOfficeCompare/);
    assert.match(liveBridgeJs, /window\.openFrontOfficeDossier/);

    assert.match(foJs, /window\.openFrontOfficeDossier\s*=\s*openFrontOfficeDossier/);
    assert.match(foJs, /window\.openFrontOfficeCompare\s*=\s*openFrontOfficeCompare/);
    assert.match(foJs, /front-office-compare-modal/);
    assert.match(foJs, /data-tonight-compare="true"/);
    assert.match(foJs, /terminal:slate-updated/);
    assert.match(foJs, /https:\/\/api\.terminalsoftware\.online\/query/);
});
