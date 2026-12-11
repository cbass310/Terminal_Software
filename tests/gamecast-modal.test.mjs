import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sportsSrc = fs.readFileSync('assets/js/sports.js', 'utf8');
const liveBridgeSrc = fs.readFileSync('assets/js/live-bridge.js', 'utf8');
const dashboardHtml = fs.readFileSync('dashboard.html', 'utf8');

function loadGamecastHelpers() {
    const startIdx = sportsSrc.indexOf('const GamecastModalHelpers = {');
    const endIdx = sportsSrc.indexOf('window.GamecastModalHelpers = GamecastModalHelpers;');
    assert.ok(startIdx !== -1 && endIdx !== -1, 'GamecastModalHelpers block should exist in assets/js/sports.js');
    const block = sportsSrc.slice(startIdx, endIdx + 'window.GamecastModalHelpers = GamecastModalHelpers;'.length);
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(block, sandbox);
    return sandbox.window.GamecastModalHelpers;
}

const Helpers = loadGamecastHelpers();

test('Top Performers: renders exact 2-line overlap-free layout for long NFL stat lines', () => {
    const summaryData = {
        leaders: [
            {
                team: { abbreviation: 'KC' },
                leaders: [
                    {
                        shortDisplayName: 'PASS',
                        leaders: [
                            {
                                displayValue: '3,648 YDS, 30 TD, 7 INT',
                                athlete: {
                                    displayName: 'Patrick Mahomes',
                                    headshot: { href: 'https://example.com/mahomes.png' }
                                }
                            }
                        ]
                    },
                    {
                        shortDisplayName: 'REC',
                        leaders: [
                            {
                                displayValue: '108 REC, 1,416 YDS, 11 TD',
                                athlete: {
                                    displayName: 'Travis <script>alert(1)</script> Kelce',
                                    headshot: { href: '' }
                                }
                            }
                        ]
                    }
                ]
            }
        ]
    };

    const performers = Helpers.extractTopPerformers(summaryData);
    assert.equal(performers.length, 2);
    assert.equal(performers[0].statDisplay, '3,648 YDS, 30 TD, 7 INT');

    const html = Helpers.renderTopPerformersSection(performers);
    assert.ok(html.includes('grid grid-cols-1 gap-2'), 'Should preserve 1-column list');
    assert.ok(html.includes('flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10'), 'Should use exact player card container classes');
    assert.ok(html.includes('w-9 h-9 rounded-full object-cover shrink-0 bg-white/10'), 'Should use exact headshot classes');
    assert.ok(html.includes('flex-1 min-w-0'), 'Should wrap right side in flex-1 min-w-0');
    assert.ok(html.includes('text-xs font-bold text-white leading-tight break-words'), 'Should render player name cleanly on line 1');
    assert.ok(html.includes('text-[9px] font-black px-1.5 py-0.5 rounded bg-cyanAccent/20 text-cyanAccent shrink-0'), 'Should render compact team badge on line 1');
    assert.ok(html.includes('text-[11px] font-mono font-bold text-neon leading-snug break-words'), 'Should render full stat line on line 2');
    assert.ok(html.includes('3,648 YDS, 30 TD, 7 INT'), 'Should include full NFL stat string without truncation');
    assert.ok(!html.includes('<script>alert(1)</script>'), 'Should escape HTML/XSS in player names');
    assert.ok(!/ESPN/i.test(html), 'Should never display the word ESPN');
});

test('Play-by-Play: pre-game state returns exact waiting notice', () => {
    const html = Helpers.renderPlayByPlaySection({}, 'football', 'pre');
    assert.ok(
        html.includes('Game has not started yet — live play-by-play will activate automatically at tipoff/kickoff.'),
        'Pre-game Play-by-Play should render exact scheduled message'
    );
});

test('Play-by-Play: NFL/NCAAF extracts current and previous drives newest-first and highlights scoring plays', () => {
    const nflSummary = {
        drives: {
            previous: [
                {
                    plays: [
                        { id: '1', period: { number: 1 }, clock: { displayValue: '12:15' }, awayScore: 0, homeScore: 0, text: 'Run up the middle for 4 yards.', scoringPlay: false },
                        { id: '2', period: { number: 1 }, clock: { displayValue: '08:40' }, awayScore: 7, homeScore: 0, text: 'Mahomes 22 yd pass to Kelce for TOUCHDOWN.', scoringPlay: true }
                    ]
                }
            ],
            current: {
                plays: [
                    { id: '3', period: { number: 2 }, clock: { displayValue: '04:12' }, awayScore: 7, homeScore: 7, text: 'Josh Allen 14 yd scramble for TOUCHDOWN.', scoringPlay: true },
                    { id: '4', period: { number: 2 }, clock: { displayValue: '03:55' }, awayScore: 7, homeScore: 7, text: 'Kickoff touchback to KC 30.', scoringPlay: false }
                ]
            }
        }
    };

    const extracted = Helpers.extractPlayByPlay(nflSummary, 'football', 'in');
    assert.equal(extracted.isPreGame, false);
    assert.equal(extracted.plays.length, 4);
    assert.equal(extracted.plays[0].id, '4', 'Most recent play from current drive should appear first');
    assert.equal(extracted.plays[1].id, '3');
    assert.equal(extracted.plays[1].isScoring, true);
    assert.equal(extracted.plays[2].id, '2', 'Previous drive newest play should follow current drive');
    assert.equal(extracted.plays[2].scoreDisplay, '7 - 0');

    const html = Helpers.renderPlayByPlaySection(nflSummary, 'football', 'in');
    assert.ok(html.includes('max-h-[300px] overflow-y-auto custom-scrollbar space-y-2'), 'Should render scrollable PBP feed');
    assert.ok(html.includes('border-l-2'), 'Should highlight scoring plays with neon left border');
    assert.ok(html.includes('Q2 • 04:12'), 'Should format quarter and clock');
    assert.ok(html.includes('7 - 7'), 'Should display live score on play card');
});

test('Play-by-Play: NBA/NHL/MLB extracts data.plays reversed with newest play at top', () => {
    const nbaSummary = {
        plays: [
            { id: '10', period: { number: 3 }, clock: { displayValue: '05:10' }, awayScore: 55, homeScore: 59, text: 'Jayson Tatum defensive rebound', scoringPlay: false },
            { id: '11', period: { number: 3 }, clock: { displayValue: '04:48' }, awayScore: 57, homeScore: 61, text: 'Jaylen Brown driving dunk', scoringPlay: true }
        ]
    };

    const extracted = Helpers.extractPlayByPlay(nbaSummary, 'basketball', 'in');
    assert.equal(extracted.plays.length, 2);
    assert.equal(extracted.plays[0].id, '11', 'Newest NBA play should be at top');
    assert.equal(extracted.plays[0].scoreDisplay, '57 - 61');
    assert.equal(extracted.plays[0].isScoring, true);
});

test('Win Probability: parses winprobability array (0..1 and 0..100) and falls back to predictor', () => {
    const wp1 = Helpers.extractWinProbability({
        winprobability: [
            { homeWinPercentage: 0.51 },
            { homeWinPercentage: 0.642 }
        ]
    }, 'KC', 'BUF');
    assert.deepEqual({ ...wp1 }, {
        awayAbbr: 'KC',
        homeAbbr: 'BUF',
        awayPct: 35.8,
        homePct: 64.2,
        sourceLabel: 'Live Win Probability'
    });

    const wp2 = Helpers.extractWinProbability({
        predictor: {
            homeTeam: { gameProjection: '58.5' },
            awayTeam: { gameProjection: '41.5' }
        }
    }, 'LAL', 'BOS');
    assert.equal(wp2.homePct, 58.5);
    assert.equal(wp2.awayPct, 41.5);
    assert.equal(wp2.sourceLabel, 'Matchup Win Projection');
});

test('Injuries: extracts both teams into 2-column report with color-coded statuses', () => {
    const summaryData = {
        winprobability: [{ homeWinPercentage: 0.61 }],
        injuries: [
            {
                team: { abbreviation: 'KC', displayName: 'Kansas City Chiefs' },
                injuries: [
                    {
                        athlete: { displayName: 'Isiah Pacheco', position: { abbreviation: 'RB' } },
                        status: 'Out',
                        details: { side: 'Right', type: 'Ankle', detail: 'Did not participate' }
                    }
                ]
            },
            {
                team: { abbreviation: 'BUF', displayName: 'Buffalo Bills' },
                injuries: [
                    {
                        athlete: { displayName: 'Dalton Kincaid', position: { abbreviation: 'TE' } },
                        status: 'Questionable',
                        shortComment: 'Limited in Friday practice with knee soreness.'
                    },
                    {
                        athlete: { displayName: 'Matt Milano', position: { abbreviation: 'LB' } },
                        status: 'Day-To-Day',
                        shortComment: 'Expected to test hamstring pre-game.'
                    }
                ]
            }
        ]
    };

    const html = Helpers.renderWinProbAndInjuriesSection(summaryData, 'KC', 'BUF', 'Kansas City Chiefs', 'Buffalo Bills');
    assert.ok(html.includes('KC 39%'), 'Should show Away win %');
    assert.ok(html.includes('61% BUF'), 'Should show Home win %');
    assert.ok(html.includes('grid-cols-1 sm:grid-cols-2'), 'Should render 2-column injury layout');
    assert.ok(html.includes('text-redAccent'), 'Out status should be red-coded');
    assert.ok(html.includes('text-brand'), 'Questionable status should be amber-coded');
    assert.ok(html.includes('text-cyanAccent'), 'Day-To-Day status should be cyan-coded');
    assert.ok(html.includes('Isiah Pacheco') && html.includes('Dalton Kincaid'), 'Should render players for both teams');
    assert.ok(!/ESPN/i.test(html), 'Should never display the word ESPN');
});

test('Tabs switcher & 15s live auto-refresh lifecycle wired across dashboard.html, sports.js, and live-bridge.js', () => {
    const tabsHtml = Helpers.renderTabsSwitcherBar('overview');
    assert.ok(tabsHtml.includes('OVERVIEW'));
    assert.ok(tabsHtml.includes('PLAY-BY-PLAY'));
    assert.ok(tabsHtml.includes('WIN PROB & INJURIES'));

    assert.ok(dashboardHtml.includes('.gamecast-tab-btn'), 'dashboard.html should define active Gamecast tab styling');
    assert.ok(dashboardHtml.includes('id="espn-game-modal"') && dashboardHtml.includes('pointer-events-none'), 'Hidden modal should include pointer-events-none');
    assert.ok(sportsSrc.includes('window.gameModalInterval = setInterval(applySilentLiveRefresh, 15000)'), 'sports.js should start 15s interval for live games');
    assert.ok(sportsSrc.includes('clearInterval(window.gameModalInterval)'), 'sports.js should clear gameModalInterval on close/switch');
    assert.ok(liveBridgeSrc.includes('window.gameModalInterval = setInterval(applySilentBridgeRefresh, 15000)'), 'live-bridge.js should start 15s interval for live games');
    assert.ok(liveBridgeSrc.includes("modal.classList.remove('hidden', 'pointer-events-none')"), 'live-bridge.js should remove pointer-events-none when opening modal');
    assert.ok(liveBridgeSrc.includes('helpers.renderTabsSwitcherBar'), 'live-bridge.js should render 3-tab switcher below matchup header & odds strip');
});
