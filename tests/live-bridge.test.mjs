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



