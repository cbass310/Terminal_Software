import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const bridge = require('../assets/js/live-bridge.js');

test('TEMP_BRIDGE_DEFAULT is enabled for the $0 temporary bridge', () => {
    assert.equal(bridge.TEMP_BRIDGE_DEFAULT, true);
    assert.equal(Array.isArray(bridge.BRIDGE_LEAGUES), true);
    assert.equal(bridge.BRIDGE_LEAGUES.length, 8);
});

test('americanToImpliedProbability converts favorites, underdogs, EVEN, and invalid odds', () => {
    assert.equal(bridge.americanToImpliedProbability(-145), '59.2%');
    assert.equal(bridge.americanToImpliedProbability('-110'), '52.4%');
    assert.equal(bridge.americanToImpliedProbability('+125'), '44.4%');
    assert.equal(bridge.americanToImpliedProbability(200), '33.3%');
    assert.equal(bridge.americanToImpliedProbability('EVEN'), '50.0%');
    assert.equal(bridge.americanToImpliedProbability(null), null);
    assert.equal(bridge.americanToImpliedProbability('--'), null);
});

test('formatMoneylineDisplay toggles between American odds and Implied %', () => {
    assert.equal(bridge.formatMoneylineDisplay(-145, 'american'), '-145');
    assert.equal(bridge.formatMoneylineDisplay(125, 'american'), '+125');
    assert.equal(bridge.formatMoneylineDisplay(-145, 'implied'), '59.2%');
    assert.equal(bridge.formatMoneylineDisplay('+125', 'implied'), '44.4%');
    assert.equal(bridge.formatMoneylineDisplay(null, 'american'), '—');
});

test('sanitizeOddsProvider strictly white-labels ESPN branding while keeping real books', () => {
    assert.equal(bridge.sanitizeOddsProvider('ESPN BET'), 'Consensus');
    assert.equal(bridge.sanitizeOddsProvider('espn'), 'Consensus');
    assert.equal(bridge.sanitizeOddsProvider('DraftKings'), 'DraftKings');
    assert.equal(bridge.sanitizeOddsProvider('FanDuel'), 'FanDuel');
    assert.equal(bridge.sanitizeOddsProvider(''), 'Consensus');
});

test('parseSpreadPair maps spread details to away and home values', () => {
    const pair = bridge.parseSpreadPair('LAL -4.5', 'BOS', 'LAL');
    assert.equal(pair.awaySpread, 'BOS +4.5');
    assert.equal(pair.homeSpread, 'LAL -4.5');

    const awayFav = bridge.parseSpreadPair('BOS -3.5', 'BOS', 'LAL');
    assert.equal(awayFav.awaySpread, 'BOS -3.5');
    assert.equal(awayFav.homeSpread, 'LAL +3.5');

    const pk = bridge.parseSpreadPair('EVEN', 'BOS', 'LAL');
    assert.equal(pk.awaySpread, 'BOS PK');
    assert.equal(pk.homeSpread, 'LAL PK');
});

test('parseScoreboardEvent extracts teams, scores, records, and white-labeled odds', () => {
    const league = { id: 'nba', label: 'NBA', sport: 'basketball', league: 'nba' };
    const nowMs = new Date('2026-12-09T23:00Z').getTime();
    const mockEvent = {
        id: '401705001',
        date: '2026-12-09T23:30Z',
        competitions: [{
            status: { type: { state: 'in', shortDetail: 'Q3 04:12', detail: '3rd Quarter - 4:12' } },
            broadcasts: [{ names: ['TNT'] }],
            venue: { fullName: 'Crypto.com Arena' },
            competitors: [
                {
                    homeAway: 'away',
                    score: '78',
                    records: [{ summary: '18-5' }],
                    team: { displayName: 'Boston Celtics', shortDisplayName: 'Celtics', abbreviation: 'BOS', logo: 'https://example.com/bos.png' }
                },
                {
                    homeAway: 'home',
                    score: '82',
                    records: [{ summary: '16-7' }],
                    team: { displayName: 'Los Angeles Lakers', shortDisplayName: 'Lakers', abbreviation: 'LAL', logo: 'https://example.com/lal.png' }
                }
            ],
            odds: [{
                provider: { name: 'ESPN BET' },
                details: 'LAL -4.5',
                overUnder: 224.5,
                awayTeamOdds: { moneyLine: 155, spreadOdds: -110 },
                homeTeamOdds: { moneyLine: -185, spreadOdds: -110 }
            }]
        }]
    };

    const parsed = bridge.parseScoreboardEvent(mockEvent, league, nowMs);
    assert.equal(parsed.id, '401705001');
    assert.equal(parsed.state, 'in');
    assert.equal(parsed.isLive, true);
    assert.equal(parsed.away.abbr, 'BOS');
    assert.equal(parsed.home.abbr, 'LAL');
    assert.equal(parsed.away.score, '78');
    assert.equal(parsed.home.score, '82');
    assert.equal(parsed.odds.provider, 'Consensus');
    assert.equal(parsed.odds.awayML, '+155');
    assert.equal(parsed.odds.homeML, '-185');
    assert.equal(parsed.odds.overUnder, 224.5);
});

test('sortBridgeGames pins LIVE -> UPCOMING -> FINAL and filterBridgeGames applies filters', () => {
    const games = [
        { id: '1', leagueId: 'nba', leagueLabel: 'NBA', state: 'post', priority: 3, isLive: false, startTimeMs: 100, matchName: 'MIA @ NYK', away: { displayName: 'Miami Heat', shortName: 'Heat', abbr: 'MIA' }, home: { displayName: 'New York Knicks', shortName: 'Knicks', abbr: 'NYK' } },
        { id: '2', leagueId: 'nfl', leagueLabel: 'NFL', state: 'pre', priority: 2, isLive: false, startTimeMs: 300, matchName: 'BUF @ KC', away: { displayName: 'Buffalo Bills', shortName: 'Bills', abbr: 'BUF' }, home: { displayName: 'Kansas City Chiefs', shortName: 'Chiefs', abbr: 'KC' } },
        { id: '3', leagueId: 'nba', leagueLabel: 'NBA', state: 'in', priority: 1, isLive: true, startTimeMs: 200, matchName: 'BOS @ LAL', away: { displayName: 'Boston Celtics', shortName: 'Celtics', abbr: 'BOS' }, home: { displayName: 'Los Angeles Lakers', shortName: 'Lakers', abbr: 'LAL' } }
    ];

    const sorted = bridge.sortBridgeGames(games);
    assert.deepEqual(sorted.map(g => g.id), ['3', '2', '1']);

    const liveOnly = bridge.filterBridgeGames(sorted, { league: 'all', liveOnly: true, search: '' });
    assert.deepEqual(liveOnly.map(g => g.id), ['3']);

    const searchRes = bridge.filterBridgeGames(sorted, { league: 'all', liveOnly: false, search: 'chiefs' });
    assert.deepEqual(searchRes.map(g => g.id), ['2']);

    const leagueRes = bridge.filterBridgeGames(sorted, { league: 'nba', liveOnly: false, search: '' });
    assert.deepEqual(leagueRes.map(g => g.id), ['3', '1']);
});

test('buildBetSidesForGame builds selectable Moneyline, Spread, and Over/Under sides', () => {
    const game = {
        away: { abbr: 'BOS' },
        home: { abbr: 'LAL' },
        odds: {
            awayML: '+155',
            homeML: '-185',
            details: 'LAL -4.5',
            awaySpreadOdds: '-110',
            homeSpreadOdds: '-110',
            overUnder: 224.5,
            overOdds: '-110',
            underOdds: '-110'
        }
    };

    const sides = bridge.buildBetSidesForGame(game);
    assert.equal(sides.length, 6);
    assert.equal(sides[0].target, 'BOS ML');
    assert.equal(sides[0].odds, '+155');
    assert.equal(sides[1].target, 'LAL ML');
    assert.equal(sides[1].odds, '-185');
    assert.equal(sides[2].target, 'BOS +4.5');
    assert.equal(sides[3].target, 'LAL -4.5');
    assert.equal(sides[4].target, 'OVER 224.5');
    assert.equal(sides[5].target, 'UNDER 224.5');
});

test('hasBridgeOddsData returns false when spread, total, and moneylines are empty or dashes', () => {
    assert.equal(bridge.hasBridgeOddsData({
        away: { moneyline: null },
        home: { moneyline: null },
        odds: { details: '', overUnder: null, awayML: null, homeML: null }
    }), false);

    assert.equal(bridge.hasBridgeOddsData({
        away: { moneyline: '-' },
        home: { moneyline: '—' },
        odds: { details: '—', overUnder: null, awayML: null, homeML: null }
    }), false);

    assert.equal(bridge.hasBridgeOddsData({
        away: { moneyline: '+140' },
        home: { moneyline: '-165' },
        odds: { details: '', overUnder: null, awayML: '+140', homeML: '-165' }
    }), true);

    assert.equal(bridge.hasBridgeOddsData({
        away: { moneyline: null },
        home: { moneyline: null },
        odds: { details: 'DET -1.5', overUnder: 6.5 }
    }), true);
});

const authGuards = require('../assets/js/auth.js');

test('shouldRedirectToHubOnAuth only redirects on SIGNED_IN while on login.html', () => {
    assert.equal(authGuards.isLoginPagePath('/login.html'), true);
    assert.equal(authGuards.isLoginPagePath('login.html'), true);
    assert.equal(authGuards.isLoginPagePath('/dashboard.html'), false);
    assert.equal(authGuards.isLoginPagePath('/greenbar.html'), false);

    assert.equal(authGuards.shouldRedirectToHubOnAuth('SIGNED_IN', '/login.html'), true);
    assert.equal(authGuards.shouldRedirectToHubOnAuth('TOKEN_REFRESHED', '/login.html'), false);
    assert.equal(authGuards.shouldRedirectToHubOnAuth('INITIAL_SESSION', '/login.html'), false);
    assert.equal(authGuards.shouldRedirectToHubOnAuth('SIGNED_IN', '/dashboard.html'), false);
    assert.equal(authGuards.shouldRedirectToHubOnAuth('TOKEN_REFRESHED', '/dashboard.html'), false);
    assert.equal(authGuards.shouldRedirectToHubOnAuth('SIGNED_IN', '/games.html'), false);
});

test('computeTelemetryBadgeState switches dynamically between live, scheduled, and final states', () => {
    const liveBadge = bridge.computeTelemetryBadgeState([
        { state: 'in', isLive: true },
        { state: 'in', isLive: true },
        { state: 'pre', isLive: false }
    ], false);
    assert.equal(liveBadge.mode, 'live');
    assert.equal(liveBadge.text, '2 GAMES LIVE');
    assert.match(liveBadge.dotClass, /animate-pulse/);

    const scheduledBadge = bridge.computeTelemetryBadgeState([
        { state: 'pre', isLive: false },
        { state: 'pre', isLive: false },
        { state: 'post', isLive: false }
    ], false);
    assert.equal(scheduledBadge.mode, 'scheduled');
    assert.equal(scheduledBadge.text, '3 GAMES SCHEDULED');

    const finalBadge = bridge.computeTelemetryBadgeState([
        { state: 'post', isLive: false },
        { state: 'post', isLive: false }
    ], false);
    assert.equal(finalBadge.mode, 'final');
    assert.equal(finalBadge.text, 'FINAL SCORES UPDATED');
});

test('renderOddsProviderLogoPill renders SVG logo pill for DraftKings/FanDuel/BetMGM and fallback for Consensus', () => {
    const dkHtml = bridge.renderOddsProviderLogoPill('DraftKings');
    assert.match(dkHtml, /assets\/images\/books\/draftkings\.svg/);
    assert.match(dkHtml, /brightness-125/);

    const fdHtml = bridge.renderOddsProviderLogoPill('FanDuel');
    assert.match(fdHtml, /assets\/images\/books\/fanduel\.svg/);

    const mgmHtml = bridge.renderOddsProviderLogoPill('BetMGM');
    assert.match(mgmHtml, /assets\/images\/books\/betmgm\.svg/);

    const consensusHtml = bridge.renderOddsProviderLogoPill('Consensus');
    assert.match(consensusHtml, /CONSENSUS/);
});

test('Football Gamecast Visualizer: conditional visibility strictly enforces live NFL/NCAAF with drives.current', () => {
    const ncaafGame = {
        id: '401677100',
        leagueId: 'ncaaf',
        leagueLabel: 'NCAAF',
        sportSlug: 'football',
        leagueSlug: 'college-football',
        away: { abbr: 'BOIS', logo: 'https://example.com/bois.png' },
        home: { abbr: 'TEX', logo: 'https://example.com/tex.png' }
    };
    const nbaGame = {
        id: '401705001',
        leagueId: 'nba',
        leagueLabel: 'NBA',
        sportSlug: 'basketball',
        leagueSlug: 'nba',
        away: { abbr: 'BOS' },
        home: { abbr: 'LAL' }
    };
    const liveSummary = {
        drives: {
            current: {
                team: { abbreviation: 'BOIS', color: '0033a0' },
                description: '5 plays, 17 yards, 1:47',
                plays: [{ start: { yardLine: 33, possessionText: 'BOIS 33' }, end: { yardLine: 50, possessionText: '50', downDistanceText: '4th & 7', distance: 7 } }]
            }
        }
    };

    assert.equal(bridge.renderFootballGamecastVisualizer(liveSummary, ncaafGame, 'pre'), '');
    assert.equal(bridge.renderFootballGamecastVisualizer(liveSummary, ncaafGame, 'post'), '');
    assert.equal(bridge.renderFootballGamecastVisualizer({}, ncaafGame, 'in'), '');
    assert.equal(bridge.renderFootballGamecastVisualizer(liveSummary, nbaGame, 'in'), '');

    const html = bridge.renderFootballGamecastVisualizer(liveSummary, ncaafGame, 'in');
    assert.ok(html.length > 0, 'Should render for live NCAAF with drives.current');
});

test('Football Gamecast Visualizer: yard-line normalization, attack direction, first-down line, and SVG rendering', () => {
    // parsePossessionYardLine maps Away -> 0..50 and Home -> 50..100
    assert.equal(bridge.parsePossessionYardLine('BOIS 26', 'BOIS', 'TEX'), 26);
    assert.equal(bridge.parsePossessionYardLine('50', 'BOIS', 'TEX'), 50);
    assert.equal(bridge.parsePossessionYardLine('TEX 35', 'BOIS', 'TEX'), 65);

    const ncaafGame = {
        id: '401677100',
        leagueId: 'ncaaf',
        sportSlug: 'football',
        away: { abbr: 'BOIS', logo: 'https://example.com/bois.png' },
        home: { abbr: 'TEX', logo: 'https://example.com/tex.png' }
    };
    const awayDrivingSummary = {
        header: {
            competitions: [{
                competitors: [
                    { homeAway: 'away', team: { id: '68', abbreviation: 'BOIS', color: '0033a0' } },
                    { homeAway: 'home', team: { id: '251', abbreviation: 'TEX', color: 'bf5700' } }
                ]
            }]
        },
        drives: {
            current: {
                team: { id: '68', abbreviation: 'BOIS', logo: 'https://example.com/bois.png', color: '0033a0' },
                description: '5 plays, 17 yards, 1:47',
                plays: [
                    {
                        start: { yardLine: 38, possessionText: 'BOIS 38', downDistanceText: '3rd & 12', distance: 12 },
                        end: { yardLine: 50, possessionText: '50', downDistanceText: '4th & 7', distance: 7 }
                    }
                ]
            }
        }
    };

    const telemetry = bridge.extractFootballDriveTelemetry(awayDrivingSummary, ncaafGame, 'in');
    assert.equal(telemetry.possessionSide, 'away');
    assert.equal(telemetry.attackDir, 1);
    assert.equal(telemetry.startYardLine, 38);
    assert.equal(telemetry.endYardLine, 50);
    assert.equal(telemetry.firstDownYardLine, 57);
    assert.equal(telemetry.downDistanceText, '4TH & 7');
    assert.equal(telemetry.ballOnText, '50');
    assert.equal(telemetry.awayColor, '#0033a0');
    assert.equal(telemetry.homeColor, '#bf5700');

    // Home team driving right-to-left (attackDir = -1) from TEX 35 (65) -> BOIS 45 (45), 1st & 10 -> 1st down at 35
    const homeDrivingSummary = {
        header: awayDrivingSummary.header,
        drives: {
            current: {
                team: { id: '251', abbreviation: 'TEX', color: 'bf5700' },
                description: '3 plays, 20 yards, 1:05',
                plays: [
                    {
                        start: { yardLine: 35, possessionText: 'TEX 35', downDistanceText: '2nd & 8', distance: 8 },
                        end: { yardLine: 55, possessionText: 'BOIS 45', downDistanceText: '1st & 10', distance: 10 }
                    }
                ]
            }
        }
    };
    const homeTelemetry = bridge.extractFootballDriveTelemetry(homeDrivingSummary, ncaafGame, 'in');
    assert.equal(homeTelemetry.possessionSide, 'home');
    assert.equal(homeTelemetry.attackDir, -1);
    assert.equal(homeTelemetry.startYardLine, 65);
    assert.equal(homeTelemetry.endYardLine, 45);
    assert.equal(homeTelemetry.firstDownYardLine, 35);

    // SVG markup & white-label guardrails
    const html = bridge.renderFootballGamecastVisualizer(awayDrivingSummary, ncaafGame, 'in');
    assert.match(html, /p-3 mb-3 rounded-xl bg-black\/50 border border-white\/10/);
    assert.match(html, /viewBox="0 0 1000 170"/);
    assert.match(html, /CURRENT DRIVE/);
    assert.match(html, /5 plays, 17 yards, 1:47/);
    assert.match(html, /4TH &amp; 7/);
    assert.match(html, /#06b6d4/); // Cyan Line of Scrimmage
    assert.match(html, /#eab308/); // Yellow/amber First Down line
    assert.match(html, /stroke-dasharray=/); // Dashed last play vector
    assert.match(html, />BOIS</);
    assert.match(html, />TEX</);
    assert.doesNotMatch(html, /espn/i);

    // Play-by-Play feed height compaction (300px -> 220px only when Gamecast is present)
    const mockFeed = '<div id="gamecast-pbp-scroll" class="max-h-[300px] overflow-y-auto"></div>';
    const combined = bridge.combinePlayByPlayWithGamecast(html, mockFeed);
    assert.match(combined, /max-h-\[220px\]/);
    assert.doesNotMatch(combined, /max-h-\[300px\]/);
    assert.equal(bridge.combinePlayByPlayWithGamecast('', mockFeed), mockFeed);
});

test('Basketball Gamecast Visualizer: NBA shot chart, sentinel filtering, scoring run, and NCAAB fallback', () => {
    const nbaGame = {
        id: '401705111',
        leagueId: 'nba',
        sportSlug: 'basketball',
        leagueSlug: 'nba',
        away: { id: '22', abbr: 'POR' },
        home: { id: '30', abbr: 'CHA' }
    };
    const nbaSummary = {
        header: {
            competitions: [{
                status: { period: 3, displayClock: '4:12', type: { shortDetail: 'Q3 4:12' } },
                competitors: [
                    { homeAway: 'away', score: '84', team: { id: '22', abbreviation: 'POR', color: 'e03a3e' } },
                    { homeAway: 'home', score: '79', team: { id: '30', abbreviation: 'CHA', color: '00788c' } }
                ]
            }]
        },
        plays: [
            { id: '1', team: { id: '22' }, shootingPlay: true, scoringPlay: true, scoreValue: 3, awayScore: 78, homeScore: 75, type: { text: 'Jump Shot' }, text: 'Anfernee Simons makes 26-foot three point jumper', coordinate: { x: 42, y: 24 } },
            { id: '2', team: { id: '30' }, shootingPlay: true, scoringPlay: false, scoreValue: 0, awayScore: 78, homeScore: 75, type: { text: 'Jump Shot' }, text: 'LaMelo Ball misses 25-foot three point jumper', coordinate: { x: 10, y: 26 } },
            // Sentinel coordinate should be ignored cleanly
            { id: '3', team: { id: '22' }, shootingPlay: true, scoringPlay: false, scoreValue: 0, awayScore: 78, homeScore: 75, type: { text: 'Layup' }, text: 'Missed tip shot', coordinate: { x: -2147483648, y: -2147483648 } },
            { id: '4', team: { id: '30' }, shootingPlay: true, scoringPlay: true, scoreValue: 2, awayScore: 78, homeScore: 77, type: { text: 'Layup' }, text: 'Miles Bridges makes driving layup', coordinate: { x: 25, y: 5 } },
            { id: '5', team: { id: '22' }, shootingPlay: true, scoringPlay: true, scoreValue: 3, awayScore: 81, homeScore: 77, type: { text: 'Three Point Jumper' }, text: 'Shaedon Sharpe makes 27-foot three point jumper', coordinate: { x: 8, y: 25 } }
        ]
    };

    assert.equal(bridge.isValidBasketballCoord({ x: -2147483648, y: -2147483648 }), false);
    assert.equal(bridge.isValidBasketballCoord({ x: 25, y: 12 }), true);

    const telemetry = bridge.extractBasketballGamecastTelemetry(nbaSummary, nbaGame, 'in');
    assert.equal(telemetry.mode, 'shot_chart');
    assert.equal(telemetry.shots.length, 4); // Sentinel filtered out
    assert.equal(telemetry.lastPlayBadge, 'MADE 3PT');
    assert.equal(telemetry.awayRun, 6);
    assert.equal(telemetry.homeRun, 2);
    assert.equal(telemetry.runLabel, 'POR 6 - 2 CHA RUN');

    const nbaHtml = bridge.renderLiveGamecastVisualizer(nbaSummary, nbaGame, 'in');
    assert.match(nbaHtml, /data-gamecast-mode="shot-chart"/);
    assert.match(nbaHtml, /viewBox="0 0 940 340"/);
    assert.match(nbaHtml, /LIVE COURT TELEMETRY/);
    assert.match(nbaHtml, /MADE 3PT/);
    assert.match(nbaHtml, /POR 6 - 2 CHA RUN/);
    assert.match(nbaHtml, /animate-ping/);
    assert.doesNotMatch(nbaHtml, /espn/i);

    // Pre/Post states must return empty string
    assert.equal(bridge.renderLiveGamecastVisualizer(nbaSummary, nbaGame, 'pre'), '');
    assert.equal(bridge.renderLiveGamecastVisualizer(nbaSummary, nbaGame, 'post'), '');

    // NCAAB Automatic Momentum Fallback when < 2 valid shot coordinates exist
    const ncaabGame = {
        id: '401712222',
        leagueId: 'ncaab',
        sportSlug: 'basketball',
        leagueSlug: 'mens-college-basketball',
        away: { id: '150', abbr: 'DUKE' },
        home: { id: '153', abbr: 'UNC' }
    };
    const ncaabSummary = {
        header: {
            competitions: [{
                competitors: [
                    { homeAway: 'away', score: '44', team: { id: '150', abbreviation: 'DUKE' } },
                    { homeAway: 'home', score: '39', team: { id: '153', abbreviation: 'UNC' } }
                ]
            }]
        },
        plays: [
            { id: '1', team: { id: '150' }, shootingPlay: true, scoringPlay: true, scoreValue: 3, text: 'Cooper Flagg makes three point jumper', coordinate: { x: -2147483648, y: -2147483648 } },
            { id: '2', team: { id: '153' }, shootingPlay: true, scoringPlay: true, scoreValue: 2, text: 'RJ Davis makes driving layup' },
            { id: '3', team: { id: '150' }, shootingPlay: true, scoringPlay: true, scoreValue: 2, text: 'Kon Knueppel makes jumper' }
        ]
    };
    const ncaabHtml = bridge.renderLiveGamecastVisualizer(ncaabSummary, ncaabGame, 'in');
    assert.match(ncaabHtml, /data-gamecast-mode="momentum-fallback"/);
    assert.match(ncaabHtml, /LAST 15 PLAYS MOMENTUM/);
    assert.match(ncaabHtml, /DUKE \+3/);
    assert.match(ncaabHtml, /UNC \+2/);
    assert.doesNotMatch(ncaabHtml, /viewBox="0 0 940 340"/);
    assert.doesNotMatch(ncaabHtml, /espn/i);
});

test('Hockey Gamecast Visualizer: NHL ice rink SVG, coordinate bounds, goals vs shots, and SOG pill', () => {
    const nhlGame = {
        id: '401688333',
        leagueId: 'nhl',
        sportSlug: 'hockey',
        leagueSlug: 'nhl',
        away: { id: '13', abbr: 'NYR' },
        home: { id: '1', abbr: 'BOS' }
    };
    const nhlSummary = {
        header: {
            competitions: [{
                status: { period: 2, displayClock: '08:41', type: { shortDetail: '2nd 08:41' } },
                competitors: [
                    { homeAway: 'away', score: '2', team: { id: '13', abbreviation: 'NYR' } },
                    { homeAway: 'home', score: '1', team: { id: '1', abbreviation: 'BOS' } }
                ]
            }]
        },
        boxscore: {
            teams: [
                { team: { id: '13', abbreviation: 'NYR' }, statistics: [{ name: 'shotsTotal', displayValue: '21' }] },
                { team: { id: '1', abbreviation: 'BOS' }, statistics: [{ name: 'shotsTotal', displayValue: '17' }] }
            ]
        },
        plays: [
            { id: '1', team: { id: '13' }, type: { text: 'Shot' }, text: 'Artemi Panarin Wrist Shot saved', coordinate: { x: 74, y: 14 } },
            { id: '2', team: { id: '1' }, type: { text: 'Goal' }, scoringPlay: true, text: 'David Pastrnak Slap Shot Goal', coordinate: { x: -82, y: -8 } },
            { id: '3', team: { id: '13' }, type: { text: 'Shot' }, text: 'Bad coord shot', coordinate: { x: 999, y: 999 } }
        ]
    };

    assert.equal(bridge.isValidHockeyCoord({ x: 74, y: 14 }), true);
    assert.equal(bridge.isValidHockeyCoord({ x: 120, y: 10 }), false);

    const telemetry = bridge.extractHockeyGamecastTelemetry(nhlSummary, nhlGame, 'in');
    assert.equal(telemetry.awaySog, 21);
    assert.equal(telemetry.homeSog, 17);
    assert.equal(telemetry.shots.length, 2);
    assert.equal(telemetry.periodBadge, 'P2 • 08:41');

    const html = bridge.renderLiveGamecastVisualizer(nhlSummary, nhlGame, 'in');
    assert.match(html, /LIVE ICE TELEMETRY/);
    assert.match(html, /SOG: NYR 21 - 17 BOS/);
    assert.match(html, /viewBox="0 0 1000 220"/);
    assert.match(html, /<polygon /); // Goal star marker
    assert.doesNotMatch(html, /espn/i);
});

test('Baseball Gamecast Visualizer: MLB diamond SVG, occupied bases, BSO count, and matchup header', () => {
    const mlbGame = {
        id: '401695444',
        leagueId: 'mlb',
        sportSlug: 'baseball',
        leagueSlug: 'mlb',
        away: { id: '10', abbr: 'NYY' },
        home: { id: '19', abbr: 'LAD' }
    };
    const mlbSummary = {
        header: {
            competitions: [{
                status: { period: 6, type: { shortDetail: 'Top 6th' } },
                competitors: [
                    { homeAway: 'away', score: '3', team: { id: '10', abbreviation: 'NYY' } },
                    { homeAway: 'home', score: '2', team: { id: '19', abbreviation: 'LAD' } }
                ]
            }]
        },
        situation: {
            balls: 3,
            strikes: 2,
            outs: 1,
            onFirst: true,
            onSecond: false,
            onThird: true,
            pitcher: { athlete: { shortName: 'T. Glasnow' } },
            batter: { athlete: { shortName: 'A. Judge' } },
            lastPlay: { text: 'Foul Ball — 97 mph 4-Seam Fastball' }
        }
    };

    const telemetry = bridge.extractBaseballGamecastTelemetry(mlbSummary, mlbGame, 'in');
    assert.equal(telemetry.balls, 3);
    assert.equal(telemetry.strikes, 2);
    assert.equal(telemetry.outs, 1);
    assert.equal(telemetry.onFirst, true);
    assert.equal(telemetry.onSecond, false);
    assert.equal(telemetry.onThird, true);
    assert.equal(telemetry.pitcherName, 'T. Glasnow');
    assert.equal(telemetry.batterName, 'A. Judge');

    const html = bridge.renderLiveGamecastVisualizer(mlbSummary, mlbGame, 'in');
    assert.match(html, /LIVE DIAMOND TELEMETRY/);
    assert.match(html, /TOP 6TH/);
    assert.match(html, /P: T\. Glasnow vs AB: A\. Judge/);
    assert.match(html, /viewBox="0 0 180 140"/);
    assert.match(html, /ON: 1B, 3B/);
    assert.match(html, /BALLS/);
    assert.match(html, /STRIKES/);
    assert.match(html, /OUTS/);
    assert.doesNotMatch(html, /espn/i);
});

test('Soccer Gamecast Visualizer: MLS pitch SVG, possession/shots telemetry, and key event markers', () => {
    const mlsGame = {
        id: '701234',
        leagueId: 'mls',
        sportSlug: 'soccer',
        leagueSlug: 'usa.1',
        away: { id: '20232', abbr: 'MIA' },
        home: { id: '18966', abbr: 'LAFC' }
    };
    const mlsSummary = {
        header: {
            competitions: [{
                status: { period: 2, displayClock: "64'", type: { shortDetail: "64'" } },
                competitors: [
                    { homeAway: 'away', score: '2', team: { id: '20232', abbreviation: 'MIA' } },
                    { homeAway: 'home', score: '1', team: { id: '18966', abbreviation: 'LAFC' } }
                ]
            }]
        },
        boxscore: {
            teams: [
                { team: { id: '20232', abbreviation: 'MIA' }, statistics: [{ name: 'possessionPct', displayValue: '56' }, { name: 'totalShots', displayValue: '9' }] },
                { team: { id: '18966', abbreviation: 'LAFC' }, statistics: [{ name: 'possessionPct', displayValue: '44' }, { name: 'totalShots', displayValue: '6' }] }
            ]
        },
        keyEvents: [
            { team: { id: '20232' }, clock: { displayValue: "28'" }, type: { text: 'Goal' }, scoringPlay: true, shortText: 'Goal! L. Messi (MIA)' },
            { team: { id: '18966' }, clock: { displayValue: "52'" }, type: { text: 'Yellow Card' }, shortText: 'Yellow Card — D. Bouanga' }
        ]
    };

    const telemetry = bridge.extractSoccerGamecastTelemetry(mlsSummary, mlsGame, 'in');
    assert.equal(telemetry.awayPoss, 56);
    assert.equal(telemetry.homePoss, 44);
    assert.equal(telemetry.awayShots, 9);
    assert.equal(telemetry.homeShots, 6);
    assert.equal(telemetry.events.length, 2);

    const html = bridge.renderLiveGamecastVisualizer(mlsSummary, mlsGame, 'in');
    assert.match(html, /LIVE PITCH TELEMETRY/);
    assert.match(html, /POSS: MIA 56% - 44% LAFC/);
    assert.match(html, /viewBox="0 0 1000 220"/);
    assert.match(html, /SHOTS 9-6/);
    assert.doesNotMatch(html, /espn/i);
});

test('Bottom Sports Ticker renders sport SVG icon inside league pill and away/home team logos with fallback', () => {
    const preGame = {
        id: '401700001',
        leagueId: 'nhl',
        leagueLabel: 'NHL',
        sportSlug: 'hockey',
        state: 'pre',
        isLive: false,
        startTimeMs: new Date('2026-12-24T22:00:00Z').getTime(),
        statusShort: '5:00 PM',
        away: { abbr: 'MTL', logo: 'https://a.espncdn.com/i/teamlogos/nhl/500/mtl.png', score: '' },
        home: { abbr: 'CBJ', logo: 'https://a.espncdn.com/i/teamlogos/nhl/500/cbj.png', score: '' },
        odds: { details: 'MTL -162', overUnder: 6.5 }
    };

    const html = bridge.buildBridgeTickerItemHtml(preGame);
    assert.match(html, /inline-flex items-center gap-2 px-6 font-mono text-xs uppercase tracking-widest whitespace-nowrap shrink-0/);
    assert.match(html, /<svg class="w-3\.5 h-3\.5 shrink-0"[^>]*stroke="currentColor"[^>]*>.*<span>NHL<\/span>/s);
    assert.match(html, /<img src="https:\/\/a\.espncdn\.com\/i\/teamlogos\/nhl\/500\/mtl\.png" alt="MTL" class="w-4 h-4 object-contain shrink-0" onerror="this\.style\.display='none'">/);
    assert.match(html, /<img src="https:\/\/a\.espncdn\.com\/i\/teamlogos\/nhl\/500\/cbj\.png" alt="CBJ" class="w-4 h-4 object-contain shrink-0" onerror="this\.style\.display='none'">/);
    assert.match(html, /<span>MTL<\/span><span class="text-slate-500 font-normal">@<\/span>/);
    assert.match(html, /MTL -162/);
    assert.match(html, /O\/U 6\.5/);

    const liveGame = {
        ...preGame,
        leagueId: 'nba',
        leagueLabel: 'NBA',
        sportSlug: 'basketball',
        state: 'in',
        isLive: true,
        away: { abbr: 'BOS', logo: 'https://a.espncdn.com/i/teamlogos/nba/500/bos.png', score: '98' },
        home: { abbr: 'LAL', logo: '', score: '94' }
    };
    const liveHtml = bridge.buildBridgeTickerItemHtml(liveGame);
    assert.match(liveHtml, /<svg class="w-3\.5 h-3\.5 shrink-0"[^>]*stroke="currentColor"/);
    assert.match(liveHtml, /<span>NBA<\/span>/);
    assert.match(liveHtml, /BOS 98/);
    assert.match(liveHtml, /LAL 94/);
    assert.match(liveHtml, /LIVE/);

    const fs = require('node:fs');
    const path = require('node:path');
    const sportsSrc = fs.readFileSync(path.resolve('assets/js/sports.js'), 'utf8');
    assert.match(sportsSrc, /window\.getSportIcon\s*=\s*getSportIcon;/);
    assert.match(sportsSrc, /getSportIcon\(detectedSport\s*!==\s*'unknown'\s*\?\s*detectedSport\s*:\s*safeLeague,\s*"w-3\.5 h-3\.5 shrink-0"\)/);
});

test('Scoreboard Deep-Linking: parseBridgeDeepLinkParams validates league, live, game, tab, view, date, and autoplay params', () => {
    const full = bridge.parseBridgeDeepLinkParams('?league=NFL&live=true&game=401705001&tab=pbp&view=3D');
    assert.deepEqual(full, {
        league: 'nfl',
        liveOnly: true,
        gameId: '401705001',
        tab: 'play-by-play',
        view: '3d',
        date: null,
        autoplay: null
    });

    const aliases = bridge.parseBridgeDeepLinkParams('?league=ncaab&live=1&game=99&tab=winprob&view=2d&date=YESTERDAY&autoplay=RECAP');
    assert.deepEqual(aliases, {
        league: 'ncaab',
        liveOnly: true,
        gameId: '99',
        tab: 'win-prob-injuries',
        view: '2d',
        date: 'yesterday',
        autoplay: 'recap'
    });

    const invalid = bridge.parseBridgeDeepLinkParams('?league=unknown&live=0&tab=bogus&view=vr&date=tomorrow&autoplay=other');
    assert.deepEqual(invalid, {
        league: null,
        liveOnly: false,
        gameId: null,
        tab: null,
        view: null,
        date: null,
        autoplay: null
    });
});

test('Scoreboard Deep-Linking: buildBridgeDeepLinkUrl updates and strips query params cleanly', () => {
    const base = 'https://terminalsoftware.online/dashboard.html';
    const leagueUrl = bridge.buildBridgeDeepLinkUrl(base, { league: 'nba', liveOnly: true });
    assert.equal(leagueUrl, 'https://terminalsoftware.online/dashboard.html?league=nba&live=1');

    const pbp3dUrl = bridge.buildBridgeDeepLinkUrl(leagueUrl, {
        league: 'nfl',
        liveOnly: false,
        gameId: '401671789',
        activeTab: 'play-by-play',
        viewMode: '3d'
    });
    assert.equal(pbp3dUrl, 'https://terminalsoftware.online/dashboard.html?league=nfl&game=401671789&tab=pbp&view=3d');

    const overviewUrl = bridge.buildBridgeDeepLinkUrl(pbp3dUrl, {
        league: 'nfl',
        liveOnly: false,
        gameId: '401671789',
        activeTab: 'overview',
        viewMode: '2d'
    });
    assert.equal(overviewUrl, 'https://terminalsoftware.online/dashboard.html?league=nfl&game=401671789&tab=overview');

    const closedUrl = bridge.buildBridgeDeepLinkUrl(pbp3dUrl, {
        league: 'nfl',
        liveOnly: true,
        gameId: null
    });
    assert.equal(closedUrl, 'https://terminalsoftware.online/dashboard.html?league=nfl&live=1');
});

test('Scoreboard Deep-Linking: buildSyntheticGameFromSummary normalizes off-slate summary?event responses and wiring exists', () => {
    const nflCfg = bridge.BRIDGE_LEAGUES.find(lg => lg.id === 'nfl');
    const summaryData = {
        header: {
            id: '401671789',
            competitions: [{
                date: '2026-12-20T20:00Z',
                status: { type: { state: 'post', shortDetail: 'Final', detail: 'Final' } },
                venue: { fullName: 'Highmark Stadium' },
                broadcasts: [{ media: { shortName: 'CBS' } }],
                competitors: [
                    {
                        homeAway: 'away',
                        score: '20',
                        winner: false,
                        records: [{ summary: '10-4' }],
                        team: { abbreviation: 'KC', shortDisplayName: 'Chiefs', displayName: 'Kansas City Chiefs', logo: 'https://example.com/kc.png' }
                    },
                    {
                        homeAway: 'home',
                        score: '24',
                        winner: true,
                        records: [{ summary: '11-3' }],
                        team: { abbreviation: 'BUF', shortDisplayName: 'Bills', displayName: 'Buffalo Bills', logo: 'https://example.com/buf.png' }
                    }
                ]
            }]
        },
        pickcenter: [{
            provider: { name: 'Consensus' },
            details: 'BUF -2.5',
            overUnder: 47.5,
            awayTeamOdds: { moneyLine: 120 },
            homeTeamOdds: { moneyLine: -145 }
        }]
    };

    const synthetic = bridge.buildSyntheticGameFromSummary(summaryData, '401671789', nflCfg);
    assert.ok(synthetic);
    assert.equal(synthetic.id, '401671789');
    assert.equal(synthetic.leagueId, 'nfl');
    assert.equal(synthetic.state, 'post');
    assert.equal(synthetic.away.abbr, 'KC');
    assert.equal(synthetic.home.abbr, 'BUF');
    assert.equal(synthetic.home.score, '24');
    assert.equal(synthetic.odds.details, 'BUF -2.5');
    assert.equal(synthetic.isSyntheticSummaryGame, true);

    const fs = require('node:fs');
    const path = require('node:path');
    const bridgeSrc = fs.readFileSync(path.resolve('assets/js/live-bridge.js'), 'utf8');
    const sportsSrc = fs.readFileSync(path.resolve('assets/js/sports.js'), 'utf8');
    assert.match(bridgeSrc, /id="bridge-share-game-btn"/);
    assert.match(bridgeSrc, /id="bridge-share-copied-tooltip"[^>]*>LINK COPIED</);
    assert.match(bridgeSrc, /window\.copyBridgeGameShareLink/);
    assert.match(bridgeSrc, /history\.replaceState/);
    assert.match(sportsSrc, /onBridgeGamecastTabChanged/);
    assert.match(sportsSrc, /onBridgeGamecastModalClosed/);
});

test('Postgame 3D Highlight Reel: extractTopHighlights curates chronological Football, Basketball & Hockey top plays and builds recap UI', () => {
    const fbGame = {
        id: '401671789',
        leagueId: 'nfl',
        leagueLabel: 'NFL',
        sportSlug: 'football',
        leagueSlug: 'nfl',
        away: { abbr: 'WAS', shortName: 'Commanders', displayName: 'Washington Commanders', score: '27' },
        home: { abbr: 'DET', shortName: 'Lions', displayName: 'Detroit Lions', score: '24' }
    };
    const fbSummary = {
        header: {
            competitions: [{
                competitors: [
                    { homeAway: 'away', score: '27', team: { abbreviation: 'WAS', color: '5a1414' } },
                    { homeAway: 'home', score: '24', team: { abbreviation: 'DET', color: '0076b6' } }
                ]
            }]
        },
        drives: {
            previous: [
                {
                    team: { abbreviation: 'WAS' },
                    plays: [
                        { id: 'f1', period: { number: 1 }, clock: { displayValue: '7:34' }, statYardage: 8, text: 'B. Robinson rushes up the middle for 8 yds TOUCHDOWN.', scoringPlay: true, start: { shortDownDistanceText: '2nd & Goal', yardLine: 92 }, end: { yardLine: 100 } },
                        { id: 'f_to', period: { number: 1 }, clock: { displayValue: '5:00' }, type: { text: 'Official Timeout' }, text: 'Official Timeout.' },
                        { id: 'f2', period: { number: 2 }, clock: { displayValue: '4:12' }, statYardage: 26, text: 'J. Daniels pass deep left to T. McLaurin for 26 yds.', start: { shortDownDistanceText: '1st & 10', yardLine: 40 }, end: { yardLine: 66 } }
                    ]
                },
                {
                    team: { abbreviation: 'DET' },
                    plays: [
                        { id: 'f3', period: { number: 2 }, clock: { displayValue: '1:05' }, statYardage: 0, text: 'J. Goff pass deep middle intercepted by M. Sainristil.', start: { shortDownDistanceText: '2nd & 8', yardLine: 55 }, end: { yardLine: 30 } },
                        { id: 'f4', period: { number: 3 }, clock: { displayValue: '9:18' }, statYardage: 42, text: 'J. Gibbs rushes left end for 42 yds TOUCHDOWN.', scoringPlay: true, start: { shortDownDistanceText: '1st & 10', yardLine: 42 }, end: { yardLine: 0 } }
                    ]
                },
                {
                    team: { abbreviation: 'WAS' },
                    plays: [
                        { id: 'f5', period: { number: 4 }, clock: { displayValue: '6:32' }, statYardage: 22, text: 'Daniels to Williams 22yd TD pass.', scoringPlay: true, start: { shortDownDistanceText: '3rd & 11', yardLine: 78 }, end: { yardLine: 100 } },
                        { id: 'f6', period: { number: 4 }, clock: { displayValue: '0:04' }, statYardage: 48, text: 'Z. Gonzalez 48 yd Field Goal is GOOD.', scoringPlay: true, start: { shortDownDistanceText: '4th & 5', yardLine: 70 }, end: { yardLine: 100 } }
                    ]
                }
            ]
        }
    };

    const fbHighlights = bridge.extractTopHighlights(fbSummary, 'football', fbGame);
    assert.equal(fbHighlights.length, 6);
    assert.equal(fbHighlights[0].id, 'f1');
    assert.equal(fbHighlights[5].id, 'f6', 'Highlights must remain in chronological order');
    assert.equal(fbHighlights[4].gameState.isRecap, true);
    assert.match(fbHighlights[4].chyronText, /WAS 3rd & 11/);

    const recapHtml = bridge.renderPostgameRecapSection(fbSummary, fbGame, 'post', fbHighlights);
    assert.match(recapHtml, /id="live-postgame-recap-card"/);
    assert.match(recapHtml, /data-gamecast-mode-btn="3d"[^>]*>3D RECAP</);
    assert.match(recapHtml, /id="postgame-highlight-playlist"/);
    assert.match(recapHtml, /id="postgame-recap-play-btn"/);
    assert.match(recapHtml, /id="recap-host-tony"/);
    assert.match(recapHtml, /id="recap-host-marcus"/);
    assert.match(recapHtml, /id="postgame-export-clip-btn"/);
    assert.doesNotMatch(recapHtml, /crossorigin=/i, 'Native recap audio must NOT include crossorigin');

    // NBA highlights preserve shot coordinates & prioritize clutch/dunk plays
    const nbaGame = { id: '401910194', leagueId: 'nba', sportSlug: 'basketball', away: { abbr: 'MEM', score: '108' }, home: { abbr: 'LAC', score: '112' } };
    const nbaSummary = {
        header: { competitions: [{ competitors: [{ homeAway: 'away', score: '108', team: { abbreviation: 'MEM' } }, { homeAway: 'home', score: '112', team: { abbreviation: 'LAC' } }] }] },
        plays: [
            { id: 'b1', period: { number: 1 }, clock: { displayValue: '8:10' }, team: { abbreviation: 'MEM' }, scoringPlay: true, shootingPlay: true, text: 'Ja Morant makes driving dunk', coordinate: { x: 25, y: 88 } },
            { id: 'b2', period: { number: 2 }, clock: { displayValue: '5:00' }, team: { abbreviation: 'LAC' }, text: 'Kawhi Leonard blocks James Harden layup' },
            { id: 'b3', period: { number: 4 }, clock: { displayValue: '0:42' }, team: { abbreviation: 'LAC' }, scoringPlay: true, shootingPlay: true, scoreValue: 3, text: 'Norman Powell makes 26-ft three point jumper', coordinate: { x: 42, y: 74 } }
        ]
    };
    const nbaHighlights = bridge.extractTopHighlights(nbaSummary, 'basketball', nbaGame);
    assert.equal(nbaHighlights.length, 3);
    assert.deepEqual(nbaHighlights[0].coordinate, { x: 25, y: 88 });
    assert.equal(nbaHighlights[2].tag, 'CLUTCH 3PT');

    // Hockey highlights preserve goals + coordinates
    const nhlGame = { id: '401999111', leagueId: 'nhl', sportSlug: 'hockey', away: { abbr: 'BOS', score: '2' }, home: { abbr: 'TOR', score: '3' } };
    const nhlSummary = {
        header: { competitions: [{ status: { type: { detail: 'Final/OT' } }, competitors: [{ homeAway: 'away', score: '2', team: { abbreviation: 'BOS' } }, { homeAway: 'home', score: '3', team: { abbreviation: 'TOR' } }] }] },
        plays: [
            { id: 'n1', period: { number: 1 }, clock: { displayValue: '10:00' }, team: { abbreviation: 'BOS' }, scoringPlay: true, shootingPlay: true, text: 'D. Pastrnak scores wrist shot.', coordinate: { x: 74, y: 12 } },
            { id: 'n2', period: { number: 2 }, clock: { displayValue: '4:00' }, team: { abbreviation: 'TOR' }, shootingPlay: true, text: 'A. Matthews slap shot saved by J. Swayman.', coordinate: { x: -72, y: -8 } },
            { id: 'n3', period: { number: 4 }, clock: { displayValue: '1:22' }, team: { abbreviation: 'TOR' }, scoringPlay: true, shootingPlay: true, text: 'W. Nylander scores OT winner.', coordinate: { x: -82, y: 4 } }
        ]
    };
    const nhlHighlights = bridge.extractTopHighlights(nhlSummary, 'hockey', nhlGame);
    assert.equal(nhlHighlights.length, 3);
    assert.deepEqual(nhlHighlights[2].coordinate, { x: -82, y: 4 });
    assert.equal(nhlHighlights[2].tag, 'OT GOAL');

    // Proportional cue timeline
    const cues = bridge.buildRecapCueTimeline([
        { speaker: 'TONY', text: 'One two three four', play_index: 0 },
        { speaker: 'MARCUS', text: 'One two three four five six', play_index: 2 }
    ], 10, 6);
    assert.equal(cues.length, 2);
    assert.equal(cues[0].startSec, 0);
    assert.equal(cues[0].endSec, 4);
    assert.equal(cues[1].startSec, 4);
    assert.equal(cues[1].endSec, 10);
    assert.equal(cues[1].play_index, 2);
});

test('UX Upgrade: Yesterday date param, 1-tap card 3D Recap CTA, autoplay deep-link & Game of the Day wiring', () => {
    const fs = require('fs');
    const path = require('path');

    // 1. Yesterday YYYYMMDD date calculation & URL building
    const sampleDate = new Date(2026, 11, 27, 12, 0, 0); // Dec 27, 2026
    assert.equal(bridge.getScoreboardDateParam('today', sampleDate), null);
    assert.equal(bridge.getScoreboardDateParam('yesterday', sampleDate), '20261226');

    const nbaCfg = bridge.BRIDGE_LEAGUES.find(lg => lg.id === 'nba');
    assert.equal(
        bridge.buildScoreboardFetchUrl(nbaCfg, 'yesterday', sampleDate),
        'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=20261226'
    );
    assert.equal(
        bridge.buildScoreboardFetchUrl(nbaCfg, 'today', sampleDate),
        'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard'
    );

    const yestBadge = bridge.computeTelemetryBadgeState([{ id: '1', state: 'post' }], false, 'yesterday');
    assert.equal(yestBadge.mode, 'yesterday');
    assert.match(yestBadge.text, /YESTERDAY FINALS/);

    // 2. 1-Tap Card ▶ 3D RECAP eligibility
    assert.equal(bridge.canCardLaunch3DRecap({ state: 'post', leagueId: 'nba' }), true);
    assert.equal(bridge.canCardLaunch3DRecap({ state: 'post', leagueId: 'nfl' }), true);
    assert.equal(bridge.canCardLaunch3DRecap({ state: 'post', leagueId: 'nhl' }), true);
    assert.equal(bridge.canCardLaunch3DRecap({ state: 'post', leagueId: 'ncaab' }), true);
    assert.equal(bridge.canCardLaunch3DRecap({ state: 'post', leagueId: 'ncaaf' }), true);
    assert.equal(bridge.canCardLaunch3DRecap({ state: 'in', leagueId: 'nba' }), false);
    assert.equal(bridge.canCardLaunch3DRecap({ state: 'pre', leagueId: 'nfl' }), false);
    assert.equal(bridge.canCardLaunch3DRecap({ state: 'post', leagueId: 'mlb' }), false);

    // 3. Autoplay & date URL building
    const recapUrl = bridge.buildBridgeDeepLinkUrl('https://terminalsoftware.online/dashboard.html', {
        league: 'nba',
        dateMode: 'yesterday',
        gameId: '401910194',
        activeTab: 'play-by-play',
        viewMode: '3d',
        autoplay: 'recap'
    });
    assert.equal(
        recapUrl,
        'https://terminalsoftware.online/dashboard.html?league=nba&date=yesterday&game=401910194&tab=pbp&view=3d&autoplay=recap'
    );

    // 4. Game of the Day normalizer
    const gotd = bridge.normalizeGameOfTheDayRow({
        event_id: 'gotd_nba_401910194',
        league: 'nba',
        title: 'MEM 122-100 LAC — Game of the Day',
        audio_url: 'https://cdn.example.com/gotd.mp3',
        context_json: {
            deep_link: 'dashboard.html?league=nba&game=401910194&tab=pbp&view=3d&autoplay=recap',
            compact_label: 'MEM 122-100 LAC'
        }
    });
    assert.equal(gotd.league, 'nba');
    assert.equal(gotd.gameId, '401910194');
    assert.equal(gotd.compactLabel, 'MEM 122-100 LAC');
    assert.equal(gotd.deepLink, 'dashboard.html?league=nba&game=401910194&tab=pbp&view=3d&autoplay=recap');

    // 5. HTML & JS wiring checks
    const dashHtml = fs.readFileSync(path.resolve('dashboard.html'), 'utf8');
    const bridgeSrc = fs.readFileSync(path.resolve('assets/js/live-bridge.js'), 'utf8');
    assert.match(dashHtml, /id="bridge-date-today"/);
    assert.match(dashHtml, /id="bridge-date-yesterday"/);
    assert.match(dashHtml, /id="bridge-gotd-btn"/);
    assert.match(dashHtml, /live-bridge\.js\?v=diorama-1/);
    assert.match(bridgeSrc, /data-card-3d-recap-btn="true"/);
    assert.match(bridgeSrc, /id="postgame-autoplay-overlay"/);
    assert.match(bridgeSrc, /\.eq\('vertical',\s*'game_of_the_day'\)/);
    assert.match(bridgeSrc, /stopBridgePolling\(\)/);
    assert.match(bridgeSrc, /startBridgePolling\(\)/);
});

test('Polish & Dev Portal: NHL SO per-play period labels, single chyron, Prediction Matrix header & 5-click Brand Portal', () => {
    const fs = require('fs');
    const path = require('path');

    // 1. NHL Final/SO game keeps 1ST / 2ND / 3RD / OT on regulation & OT plays, and SO only on Shootout plays
    const soNhlGame = { id: '401893005', leagueId: 'nhl', sportSlug: 'hockey', away: { abbr: 'VGK', score: '3' }, home: { abbr: 'SJS', score: '4' } };
    const soNhlSummary = {
        header: { competitions: [{ status: { type: { detail: 'Final/SO' } }, competitors: [{ homeAway: 'away', score: '3', team: { abbreviation: 'VGK' } }, { homeAway: 'home', score: '4', team: { abbreviation: 'SJS' } }] }] },
        plays: [
            { id: 'h1', period: { number: 1, displayValue: '1st' }, clock: { displayValue: '12:04' }, team: { abbreviation: 'VGK' }, scoringPlay: true, shootingPlay: true, text: 'J. Eichel scores wrist shot.', coordinate: { x: 75, y: 10 } },
            { id: 'h2', period: { number: 2 }, clock: { displayValue: '08:22' }, team: { abbreviation: 'SJS' }, scoringPlay: true, shootingPlay: true, text: 'M. Celebrini scores snap shot.', coordinate: { x: -80, y: -5 } },
            { id: 'h3', period: { number: 3, displayValue: '3rd' }, clock: { displayValue: '01:15' }, team: { abbreviation: 'VGK' }, scoringPlay: true, shootingPlay: true, text: 'M. Stone scores tip-in.', coordinate: { x: 84, y: 2 } },
            { id: 'h4', period: { number: 4, displayValue: 'OT' }, clock: { displayValue: '02:30' }, team: { abbreviation: 'SJS' }, shootingPlay: true, text: 'W. Eklund slap shot saved.', coordinate: { x: -70, y: 8 } },
            { id: 'h5', period: { number: 5, displayValue: 'SO' }, clock: { displayValue: '0:00' }, team: { abbreviation: 'SJS' }, scoringPlay: true, shootingPlay: true, text: 'M. Celebrini scores shootout winner.', coordinate: { x: -82, y: 0 } }
        ]
    };
    const highlights = bridge.extractTopHighlights(soNhlSummary, 'hockey', soNhlGame);
    assert.equal(highlights.length, 5);
    assert.equal(highlights[0].periodLabel, '1ST 12:04');
    assert.equal(highlights[1].periodLabel, '2ND 08:22');
    assert.equal(highlights[2].periodLabel, '3RD 01:15');
    assert.equal(highlights[3].periodLabel, 'OT 02:30');
    assert.equal(highlights[4].periodLabel, 'SO 0:00');
    assert.equal(highlights[4].tag, 'SO GOAL');

    // Also verify single chyron (duplicate #postgame-recap-chyron removed)
    const recapHtml = bridge.renderPostgameRecapSection(soNhlSummary, soNhlGame, 'post', highlights);
    assert.doesNotMatch(recapHtml, /id="postgame-recap-chyron"/);

    // 2. Prediction Matrix mobile/tablet sub-header clipping fix
    const predHtml = fs.readFileSync(path.resolve('predictions-dashboard.html'), 'utf8');
    assert.match(predHtml, /min-w-0 flex-1 overflow-hidden/);
    assert.match(predHtml, /PREDICTIONS/);
    assert.match(predHtml, /Prediction Matrix/);

    // 3. 5-Click footer trigger & standalone noindex Brand Portal
    const componentsJs = fs.readFileSync(path.resolve('assets/js/components.js'), 'utf8');
    const portalHtml = fs.readFileSync(path.resolve('brand-portal.html'), 'utf8');
    assert.match(componentsJs, /id="ts-footer-brand-trigger"/);
    assert.match(componentsJs, /cursor-default/);
    assert.match(componentsJs, /brand-portal\.html/);
    assert.match(componentsJs, /clickTimestamps\.length >= 5/);
    assert.match(portalHtml, /<meta name="robots" content="noindex, nofollow">/);
    assert.match(portalHtml, /1024×1024/);
    assert.match(portalHtml, /1600×400/);
    assert.match(portalHtml, /1500×500/);
    assert.match(portalHtml, /1640×624/);
    assert.match(portalHtml, /1920×384/);
    assert.match(portalHtml, /1600×480/);
    assert.match(portalHtml, /2560×1440/);
    assert.match(portalHtml, /1546×423/);
    assert.match(portalHtml, /yt-safe-zone-toggle/);
    assert.match(portalHtml, /1080×1920/);
    assert.match(portalHtml, /1500×261/);
    assert.match(portalHtml, /184×184/);
    assert.match(portalHtml, /616×353/);
    assert.match(portalHtml, /og-terminal-ai\.png/);
    assert.match(portalHtml, /og-terminal-arcade\.png/);
    assert.match(portalHtml, /og-gridiron-mogul\.png/);
    assert.match(portalHtml, /greenbar-og\.png/);
});
