import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

const gamecast3d = require('../assets/js/gamecast-3d.js');
const bridge = require('../assets/js/live-bridge.js');

test('Lazy-load guardrail: Three.js and gamecast-3d.js are never eagerly loaded on page load', () => {
    const dashHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    const gamecast3dSrc = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'gamecast-3d.js'), 'utf8');

    assert.doesNotMatch(dashHtml, /gamecast-3d\.js/);
    assert.doesNotMatch(dashHtml, /three\.module\.js|three\.min\.js/);
    assert.match(gamecast3dSrc, /https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.188\.0\/build\/three\.module\.js/);
    assert.match(gamecast3dSrc, /async function mount\(/);
    assert.match(gamecast3dSrc, /function unmount\(/);
    assert.match(gamecast3dSrc, /cancelAnimationFrame/);
    assert.match(gamecast3dSrc, /\.dispose\(\)/);
});

test('buildGamecast3DState extracts normalized home/away, yard lines, and lastPlay telemetry without ESPN branding', () => {
    const nflGame = {
        id: '401671999',
        leagueId: 'nfl',
        sportSlug: 'football',
        away: { abbr: 'GB', score: '0' },
        home: { abbr: 'CHI', score: '6' }
    };
    const summaryData = {
        header: {
            competitions: [{
                status: { period: 1, displayClock: '3:27', type: { state: 'in', detail: 'Q1 3:27' } },
                competitors: [
                    { homeAway: 'away', score: '0', team: { id: '9', abbreviation: 'GB', color: '203731', alternateColor: 'ffb612' } },
                    { homeAway: 'home', score: '6', team: { id: '3', abbreviation: 'CHI', color: '0b162a', alternateColor: 'c83803' } }
                ]
            }]
        },
        drives: {
            current: {
                team: { id: '3', abbreviation: 'CHI', color: '0b162a' },
                description: '7 plays, 64 yards, 3:40',
                plays: [
                    {
                        id: '9001',
                        period: { number: 1 },
                        clock: { displayValue: '3:27' },
                        type: { text: 'Passing Touchdown' },
                        text: 'C. Williams pass deep left to DJ Moore for 28 yards, TOUCHDOWN.',
                        statYardage: 28,
                        scoringPlay: true,
                        start: { yardLine: 28, possessionText: 'GB 28', downDistanceText: '2nd & 6', distance: 6 },
                        end: { yardLine: 0, possessionText: 'GB 0', downDistanceText: '1st & Goal', distance: 0 }
                    }
                ]
            }
        }
    };

    const st = bridge.buildGamecast3DState(summaryData, nflGame, 'in');
    assert.ok(st);
    assert.equal(st.away.abbr, 'GB');
    assert.equal(st.away.color, '#203731');
    assert.equal(st.away.altColor, '#ffb612');
    assert.equal(st.away.score, 0);
    assert.equal(st.home.abbr, 'CHI');
    assert.equal(st.home.color, '#0b162a');
    assert.equal(st.home.altColor, '#c83803');
    assert.equal(st.home.score, 6);
    assert.equal(st.clock, '3:27');
    assert.equal(st.period, 1);
    assert.equal(st.possessionAbbr, 'CHI');
    assert.equal(st.attackDir, -1);
    assert.equal(st.startYardLine, 28);
    assert.equal(st.endYardLine, 0);
    assert.equal(st.lastPlay.yards, 28);
    assert.equal(st.lastPlay.isTouchdown, true);
    assert.equal(st.lastPlay.isScoring, true);

    assert.equal(gamecast3d.formatScoreBugText(st), 'GB 0 - 6 CHI • Q1 3:27');
    assert.equal(gamecast3d.yardToWorldX(0), -50);
    assert.equal(gamecast3d.yardToWorldX(50), 0);
    assert.equal(gamecast3d.yardToWorldX(100), 50);

    // 2D default SVG markup retains all guardrails & adds segmented 2D | 3D STADIUM toggle
    const html = bridge.renderFootballGamecastVisualizer(summaryData, nflGame, 'in');
    assert.match(html, /id="gamecast-2d-container"/);
    assert.match(html, /id="gamecast-field-svg"/);
    assert.match(html, /id="gamecast-3d-wrapper" class="hidden"/);
    assert.match(html, /id="gamecast-3d-container" class="aspect-video w-full rounded-lg overflow-hidden relative bg-\[#020617\] border border-white\/10"/);
    assert.match(html, /data-gamecast-mode-btn="2d" aria-pressed="true"/);
    assert.match(html, /data-gamecast-mode-btn="3d" aria-pressed="false"/);
    assert.match(html, /3D STADIUM/);
    assert.doesNotMatch(html, /espn/i);
});

test('Play parser, 11v11 formation builder, and camera presets compute valid 3D coordinates', () => {
    const passDeepLeft = gamecast3d.parsePlayDirectionAndType(
        { text: 'J. Love pass deep left to C. Watson for 36 yards, TOUCHDOWN.', type: 'Passing Touchdown', isTouchdown: true },
        1
    );
    assert.equal(passDeepLeft.badge, 'TOUCHDOWN');
    assert.equal(passDeepLeft.category, 'pass');
    assert.equal(passDeepLeft.isTouchdown, true);
    assert.ok(passDeepLeft.targetZ < -10);

    const rushRight = gamecast3d.parsePlayDirectionAndType(
        { text: 'J. Jacobs rush right end for 11 yards.', type: 'Rush' },
        -1
    );
    assert.equal(rushRight.badge, 'RUSH');
    assert.equal(rushRight.category, 'rush');
    assert.ok(rushRight.targetZ < -10); // Home drives -X, so offense right is -Z

    const penaltyPlay = gamecast3d.parsePlayDirectionAndType(
        { text: 'PENALTY on CHI-D. Wright, False Start, 5 yards.', type: 'Penalty' },
        -1
    );
    assert.equal(penaltyPlay.badge, 'PENALTY');

    const squad = gamecast3d.buildOffenseDefenseFormations(35, 1, passDeepLeft);
    assert.equal(squad.offense.length, 11);
    assert.equal(squad.defense.length, 11);
    assert.equal(squad.offense.filter((p) => p.isTarget).length, 1);

    const broadcast = gamecast3d.getCameraPresetPose('Broadcast', -15, 5, 1);
    const all22 = gamecast3d.getCameraPresetPose('All-22 Overhead', -15, 5, 1);
    const endzone = gamecast3d.getCameraPresetPose('Endzone', -15, 5, 1);
    assert.ok(all22.position.y > broadcast.position.y);
    assert.ok(endzone.position.x < -15);
    assert.equal(endzone.position.z, 0);

    const contrast = gamecast3d.ensureSafeJerseyContrast('000000', '050505');
    assert.notEqual(contrast.primary, contrast.alt);
    assert.equal(passDeepLeft.targetLabel, 'C. Watson (TOUCHDOWN)');
    assert.equal(rushRight.targetLabel, 'J. Jacobs (+11 YDS)');
});

test('live-bridge.js and sports.js preserve 3D canvas across 15s refresh and unmount cleanly on 2D/tab switch/close', () => {
    const bridgeSrc = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'live-bridge.js'), 'utf8');
    const sportsSrc = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'sports.js'), 'utf8');

    assert.match(bridgeSrc, /window\.TerminalGamecast3D\.update\(refreshed\.football3dState\)/);
    assert.match(bridgeSrc, /window\.onGamecastLeavePlayByPlay/);
    assert.match(bridgeSrc, /script\.src = '\.\/assets\/js\/gamecast-3d\.js\?v=9'/);
    assert.match(sportsSrc, /onGamecastLeavePlayByPlay/);
});

test('Phase 1 Upgrade: tackler parsing, Shotgun vs Under-Center alignment, articulated choreography & Broadcast tracking', () => {
    assert.equal(
        gamecast3d.extractTacklerName('(Shotgun) K. Monangai right end pushed ob at CHI 39 for 12 yards (A. Booker).'),
        'A. Booker'
    );
    assert.equal(
        gamecast3d.extractTacklerName('K. Monangai right end to CHI 27 for 6 yards (T. Hopper; J. Bullard).'),
        'T. Hopper'
    );
    assert.equal(
        gamecast3d.extractTacklerName('(Shotgun) J. Love pass incomplete short left.'),
        ''
    );

    const shotgunPass = gamecast3d.parsePlayDirectionAndType(
        { text: '(Shotgun) C. Williams pass deep right to R. Odunze for 28 yards, TOUCHDOWN.', type: 'Passing Touchdown', isTouchdown: true },
        1
    );
    assert.equal(shotgunPass.isShotgun, true);
    assert.equal(shotgunPass.targetLabel, 'R. Odunze (TOUCHDOWN)');

    const underCenterRush = gamecast3d.parsePlayDirectionAndType(
        { text: 'J. Jacobs left guard to CHI 42 for 5 yards (T. Edwards).', type: 'Rush' },
        1
    );
    assert.equal(underCenterRush.isShotgun, false);
    assert.equal(underCenterRush.tacklerName, 'T. Edwards');

    const sgFormation = gamecast3d.buildOffenseDefenseFormations(30, 1, shotgunPass);
    const ucFormation = gamecast3d.buildOffenseDefenseFormations(30, 1, underCenterRush);
    // Shotgun QB lines up noticeably deeper behind LOS (-20 - 4.8) than Under-Center (-20 - 1.85)
    assert.ok(sgFormation.offense[6].x < ucFormation.offense[6].x - 2);

    // Evaluate Pass Touchdown Choreography: pre-snap 3-point -> throw/flight -> TD celebration
    const tdAnimParams = {
        playInfo: shotgunPass,
        formation: sgFormation,
        attackDir: 1,
        startX: sgFormation.offense[6].x,
        startZ: 0,
        catchX: 36,
        catchZ: shotgunPass.targetZ,
        endX: 50,
        endZ: shotgunPass.targetZ,
        runnerStartX: sgFormation.offense[sgFormation.highlightedOffIdx].x,
        runnerStartZ: sgFormation.offense[sgFormation.highlightedOffIdx].z,
        arcPeak: 11
    };
    const preSnap = gamecast3d.evaluatePlayChoreography(tdAnimParams, 0.05);
    assert.equal(preSnap.phase, 'pre_snap');
    assert.equal(preSnap.offStates[0].pose, 'threePoint');

    const midThrow = gamecast3d.evaluatePlayChoreography(tdAnimParams, 0.42);
    assert.equal(midThrow.offStates[0].pose, 'trenchBlock');
    assert.equal(midThrow.offStates[6].pose, 'qbThrow');

    const endTd = gamecast3d.evaluatePlayChoreography(tdAnimParams, 0.96);
    assert.equal(endTd.celebrating, true);
    assert.equal(endTd.offStates[sgFormation.highlightedOffIdx].pose, 'tdCelebrate');

    // Evaluate Rush Tackle Choreography: RB handoff -> sprint -> defender tackleLunge & impact
    const rushAnimParams = {
        playInfo: underCenterRush,
        formation: ucFormation,
        attackDir: 1,
        startX: ucFormation.offense[9].x,
        startZ: ucFormation.offense[9].z,
        catchX: -15,
        catchZ: underCenterRush.targetZ,
        endX: -15,
        endZ: underCenterRush.targetZ,
        runnerStartX: ucFormation.offense[9].x,
        runnerStartZ: ucFormation.offense[9].z,
        arcPeak: 0
    };
    const rushContact = gamecast3d.evaluatePlayChoreography(rushAnimParams, 0.95);
    assert.ok(rushContact.tackleImpact > 0);
    assert.equal(rushContact.defStates[ucFormation.tacklerDefIdx].pose, 'tackleLunge');

    // Dynamic Broadcast camera tracking shifts focus from pre-snap LOS toward live ball spot
    const camPre = gamecast3d.getCameraPresetPose('Broadcast', -20, 30, 1, { x: -20, z: 0 }, 0.05);
    const camMid = gamecast3d.getCameraPresetPose('Broadcast', -20, 30, 1, { x: 20, z: 12 }, 0.65);
    assert.ok(camMid.lookAt.x > camPre.lookAt.x + 10);
    assert.ok(camMid.position.y < camPre.position.y);
});

test('Phase 2 Upgrade: X\'s & O\'s Playbook parser, SVG diagrammer, and Dark/Light card markup', () => {
    const sweepLoss = gamecast3d.parsePlaybookCall({
        attackDir: 1,
        lastPlay: {
            text: '(No Huddle, Shotgun) J.Jacobs left end to GB 20 for -4 yards (A.Booker).',
            type: 'Rush',
            yards: -4
        }
    });
    assert.equal(sweepLoss.formation, 'SHOTGUN');
    assert.equal(sweepLoss.concept, 'OUTSIDE SWEEP');
    assert.equal(sweepLoss.resultTag, '-4 YDS');
    assert.equal(sweepLoss.resultTone, 'red');
    assert.equal(sweepLoss.footerLabel, 'SHOTGUN • OUTSIDE SWEEP');

    const postTd = gamecast3d.parsePlaybookCall({
        attackDir: -1,
        lastPlay: {
            text: '(Pistol) C. Williams pass deep middle to R. Odunze for 34 yards, TOUCHDOWN.',
            type: 'Passing Touchdown',
            yards: 34,
            isTouchdown: true
        }
    });
    assert.equal(postTd.formation, 'PISTOL');
    assert.equal(postTd.concept, 'POST / SEAM');
    assert.equal(postTd.resultTag, 'TD');
    assert.equal(postTd.resultTone, 'gold');

    const singlebackInc = gamecast3d.parsePlaybookCall({
        attackDir: 1,
        lastPlay: {
            text: 'J. Love pass incomplete short right to C. Watson.',
            type: 'Pass Incompletion',
            yards: 0
        }
    });
    assert.equal(singlebackInc.formation, 'SINGLEBACK');
    assert.equal(singlebackInc.concept, 'OUT / FLAT');
    assert.equal(singlebackInc.resultTag, 'INC');

    const expandedDark = gamecast3d.renderPlaybookCardHtml({
        attackDir: 1,
        lastPlay: { text: '(Shotgun) J.Jacobs left end to GB 20 for -4 yards (A.Booker).', yards: -4 }
    }, true, false);
    assert.match(expandedDark, /id="gamecast-3d-playbook-card"/);
    assert.match(expandedDark, /viewBox="0 0 180 95"/);
    assert.match(expandedDark, /LAST PLAY/);
    assert.match(expandedDark, /SHOTGUN • OUTSIDE SWEEP/);
    assert.match(expandedDark, /-4 YDS/);
    assert.doesNotMatch(expandedDark, /espn/i);

    const expandedLight = gamecast3d.renderPlaybookCardHtml({
        attackDir: 1,
        lastPlay: { text: '(Shotgun) C. Williams pass short middle to R. Odunze for 14 yards.', yards: 14 }
    }, true, true);
    assert.match(expandedLight, /background:rgba\(255,255,255,0\.92\)/);
    assert.match(expandedLight, /SLANT \/ DRAG/);

    const collapsedPill = gamecast3d.renderPlaybookCardHtml({
        attackDir: 1,
        lastPlay: { text: 'Live snap', yards: 0 }
    }, false, false);
    assert.match(collapsedPill, /id="gamecast-3d-playbook-toggle-btn"/);
    assert.match(collapsedPill, /PLAYBOOK/);
});

test('Phase 2 Upgrade: Web Speech broadcast formatter, natural voice picker, and strict speech cleanup', () => {
    const script = gamecast3d.formatPlayForSpeech({
        away: { abbr: 'GB', location: 'Green Bay', name: 'Packers' },
        home: { abbr: 'CHI', location: 'Chicago', name: 'Bears' },
        downDistance: '3RD & 15',
        lastPlay: {
            text: '(Shotgun) J.Jacobs left end pushed ob at GB 24 for -4 yards (A.Booker).',
            type: 'Rush',
            yards: -4
        }
    });
    assert.match(script, /^Third and 15\./);
    assert.match(script, /Out of the shotgun,/);
    assert.match(script, /Jacobs/);
    assert.doesNotMatch(script, /J\.Jacobs/);
    assert.match(script, /pushed out of bounds at Green Bay 24/);
    assert.match(script, /for a loss of 4 yards/);
    assert.match(script, /tackled by Booker\./);

    const tdScript = gamecast3d.formatPlayForSpeech({
        away: { abbr: 'GB', location: 'Green Bay' },
        home: { abbr: 'CHI', location: 'Chicago' },
        downDistance: '1ST & GOAL',
        lastPlay: {
            text: 'C. Williams pass short right to R.Odunze for 1 yd, TOUCHDOWN.',
            type: 'Passing Touchdown',
            yards: 1,
            isTouchdown: true
        }
    });
    assert.match(tdScript, /^First and goal\./);
    assert.match(tdScript, /Touchdown!/);

    const picked = gamecast3d.pickPreferredBroadcastVoice([
        { name: 'espeak French', lang: 'fr-FR', default: false },
        { name: 'Default Robotic', lang: 'en-US', default: true },
        { name: 'Google US English', lang: 'en-US', default: false },
        { name: 'Microsoft Andrew Online (Natural) - English (United States)', lang: 'en-US', default: false }
    ]);
    assert.equal(picked.name, 'Microsoft Andrew Online (Natural) - English (United States)');

    const gamecast3dSrc = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'gamecast-3d.js'), 'utf8');
    assert.match(gamecast3dSrc, /speechSynthesis\.cancel\(\)/);
    assert.match(gamecast3dSrc, /lastSpokenPlayKey/);
    assert.match(gamecast3dSrc, /isSpeechSupported/);
});

test('Polish Pass: limb-free tactical pawns, slim broadcast score bug, and non-scrimmage filter', () => {
    const gamecast3dSrc = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'gamecast-3d.js'), 'utf8');

    // 1. Limb pivots completely removed; sleek tactical pawn & subtle tilt/hop/ring pulse present
    assert.doesNotMatch(gamecast3dSrc, /leftLegPivot|rightLegPivot|leftArmPivot|rightArmPivot/);
    assert.match(gamecast3dSrc, /createTacticalPlayerFactory/);
    assert.match(gamecast3dSrc, /applyTacticalPlayerPose/);
    assert.match(gamecast3dSrc, /stepPawnRotationSmoothly/);
    assert.match(gamecast3dSrc, /pawn\.bodyGroup\.rotation\.x = tiltX/);
    assert.match(gamecast3dSrc, /baseRing/);

    // 2. Slim Broadcast Score Bug pill renders team-color accents, possession dot, divider & clock/down
    const bugDark = gamecast3d.renderScoreBugHtml({
        away: { abbr: 'GB', score: 10, color: '#203731' },
        home: { abbr: 'CHI', score: 14, color: '#0b162a' },
        possessionSide: 'home',
        period: 4,
        clock: '15:00',
        downDistance: '1ST & 10'
    }, false);
    assert.match(bugDark, /id="gamecast-3d-scorebug"/);
    assert.match(bugDark, /data-team-accent="away"/);
    assert.match(bugDark, /data-team-accent="home"/);
    assert.match(bugDark, /data-poss-dot="true"/);
    assert.match(bugDark, /data-scorebug-divider="true"/);
    assert.match(bugDark, /GB 10/);
    assert.match(bugDark, /14 CHI/);
    assert.match(bugDark, /Q4 15:00 &bull; 1ST &amp; 10/);

    const bugLight = gamecast3d.renderScoreBugHtml({
        away: { abbr: 'GB', score: 10, color: '#203731' },
        home: { abbr: 'CHI', score: 14, color: '#0b162a' },
        possessionSide: 'away',
        period: 3,
        clock: '1:17',
        downDistance: '2ND & 5'
    }, true);
    assert.match(bugLight, /background:rgba\(255,255,255,0\.92\)/);

    // 3. Non-scrimmage administrative entries are skipped in live-bridge and gamecast-3d
    assert.equal(bridge.isNonScrimmagePlay({ type: { text: 'Official Timeout' }, text: 'Official Timeout at 01:17.' }), true);
    assert.equal(bridge.isNonScrimmagePlay({ type: { text: 'End Period' }, text: 'End of 3rd Quarter' }), true);
    assert.equal(bridge.isNonScrimmagePlay({ type: { text: 'Two-Minute Warning' }, text: 'Two-Minute Warning.' }), true);
    assert.equal(bridge.isNonScrimmagePlay({ type: { text: 'End of Half' }, text: 'End of Half' }), true);
    assert.equal(bridge.isNonScrimmagePlay({ type: { text: 'Timeout' }, text: 'Timeout #1 by GB at 01:55.' }), true);
    assert.equal(bridge.isNonScrimmagePlay({ type: { text: 'Pass Reception' }, text: '(Shotgun) C. Watson pass short right to J. Jacobs for 9 yards (T. Edwards).' }), false);

    assert.equal(gamecast3d.isNonScrimmagePlay({ type: 'Official Timeout', text: 'Official Timeout at 01:17.' }), true);
    assert.equal(gamecast3d.isNonScrimmagePlay({ type: 'Rush', text: 'J. Jacobs rush up the middle for 6 yards.' }), false);

    const nflGame = {
        id: '401672001',
        leagueId: 'nfl',
        sportSlug: 'football',
        away: { abbr: 'GB', score: '10' },
        home: { abbr: 'CHI', score: '14' }
    };
    const stoppageSummary = {
        header: {
            competitions: [{
                status: { period: 3, displayClock: '1:17', type: { state: 'in', detail: 'Q3 1:17' } },
                competitors: [
                    { homeAway: 'away', score: '10', team: { id: '9', abbreviation: 'GB', color: '203731', alternateColor: 'ffb612' } },
                    { homeAway: 'home', score: '14', team: { id: '3', abbreviation: 'CHI', color: '0b162a', alternateColor: 'c83803' } }
                ]
            }]
        },
        drives: {
            previous: [
                {
                    team: { id: '9', abbreviation: 'GB', color: '203731' },
                    plays: [
                        {
                            id: '880',
                            period: { number: 3 },
                            clock: { displayValue: '1:27' },
                            type: { text: 'Punt' },
                            text: 'D.Whelan punts 45 yards to CHI 17, Center-M.Orzech. K.Raymond to CHI 25 for 8 yards (B.Melton).',
                            statYardage: 45,
                            start: { yardLine: 38, possessionText: 'GB 38' },
                            end: { yardLine: 75, possessionText: 'CHI 25' }
                        }
                    ]
                }
            ],
            current: {
                team: { id: '3', abbreviation: 'CHI', color: '0b162a' },
                description: 'Official Timeout',
                plays: [
                    {
                        id: '881',
                        period: { number: 3 },
                        clock: { displayValue: '1:17' },
                        type: { text: 'Official Timeout' },
                        text: 'Official Timeout at 01:17.',
                        statYardage: 0,
                        start: { yardLine: 75, possessionText: 'CHI 25', downDistanceText: '1st & 10', distance: 10 },
                        end: { yardLine: 75, possessionText: 'CHI 25', downDistanceText: '1st & 10', distance: 10 }
                    }
                ]
            }
        }
    };

    const stStoppage = bridge.buildGamecast3DState(stoppageSummary, nflGame, 'in');
    assert.ok(stStoppage);
    assert.match(stStoppage.lastPlay.text, /D\.Whelan punts 45 yards/);
    assert.equal(stStoppage.lastPlay.yards, 45);
    assert.equal(stStoppage.possessionAbbr, 'CHI');
    assert.equal(stStoppage.downDistance, '1ST & 10');

    // Same-drive stoppage falls back to prior scrimmage play in current drive
    const midDriveStoppage = {
        ...stoppageSummary,
        drives: {
            current: {
                team: { id: '3', abbreviation: 'CHI', color: '0b162a' },
                description: '3 plays, 18 yards',
                plays: [
                    {
                        id: '890',
                        period: { number: 4 },
                        clock: { displayValue: '2:05' },
                        type: { text: 'Pass Reception' },
                        text: '(Shotgun) C. Williams pass short right to R. Odunze for 14 yards (J. Alexander).',
                        statYardage: 14,
                        start: { yardLine: 30, possessionText: 'CHI 30', downDistanceText: '2nd & 6', distance: 6 },
                        end: { yardLine: 44, possessionText: 'CHI 44', downDistanceText: '1st & 10', distance: 10 }
                    },
                    {
                        id: '891',
                        period: { number: 4 },
                        clock: { displayValue: '2:00' },
                        type: { text: 'Two-Minute Warning' },
                        text: 'Two-Minute Warning.',
                        statYardage: 0,
                        start: { yardLine: 44, possessionText: 'CHI 44', downDistanceText: '1st & 10', distance: 10 },
                        end: { yardLine: 44, possessionText: 'CHI 44', downDistanceText: '1st & 10', distance: 10 }
                    }
                ]
            }
        }
    };
    const stMid = bridge.buildGamecast3DState(midDriveStoppage, nflGame, 'in');
    assert.ok(stMid);
    assert.match(stMid.lastPlay.text, /C\. Williams pass short right to R\. Odunze for 14 yards/);
    assert.equal(stMid.lastPlay.yards, 14);
    assert.equal(stMid.startYardLine, 70);
    assert.equal(stMid.endYardLine, 56);
    const pb = gamecast3d.parsePlaybookCall(stMid);
    assert.equal(pb.resultTag, '+14 YDS');
    assert.equal(pb.footerLabel, 'SHOTGUN • OUT / FLAT');
});

test('NCAAF football verification: passes ncaaf leagueKey, widens hash marks, and renders 2D | 3D STADIUM toggle', () => {
    const bridgeJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'live-bridge.js'), 'utf8');
    const gamecast3dSrc = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'gamecast-3d.js'), 'utf8');
    assert.match(bridgeJs, /gamecast-3d\.js\?v=9/);
    assert.match(gamecast3dSrc, /isNcaafField \? 0\.30 : 0\.39/);
    assert.match(gamecast3dSrc, /isNcaafField \? 0\.70 : 0\.61/);

    const ncaafGame = {
        id: '401628999',
        leagueId: 'ncaaf',
        sportSlug: 'football',
        away: { abbr: 'OSU', score: '21' },
        home: { abbr: 'MICH', score: '24' }
    };
    const summaryData = {
        header: {
            competitions: [{
                status: { period: 4, displayClock: '1:52', type: { state: 'in', detail: 'Q4 1:52' } },
                competitors: [
                    { homeAway: 'away', score: '21', team: { id: '194', abbreviation: 'OSU', color: 'bb0000', alternateColor: '666666' } },
                    { homeAway: 'home', score: '24', team: { id: '130', abbreviation: 'MICH', color: '00274c', alternateColor: 'ffcb05' } }
                ]
            }]
        },
        drives: {
            current: {
                team: { id: '194', abbreviation: 'OSU', color: 'bb0000' },
                description: '4 plays, 32 yards, 1:10',
                plays: [
                    {
                        id: '401',
                        period: { number: 4 },
                        clock: { displayValue: '1:52' },
                        type: { text: 'Rush' },
                        text: '(Shotgun) T. Henderson rush up the middle for 11 yards.',
                        statYardage: 11,
                        start: { yardLine: 65, possessionText: 'OSU 35', downDistanceText: '2nd & 5', distance: 5 },
                        end: { yardLine: 54, possessionText: 'OSU 46', downDistanceText: '1st & 10', distance: 10 }
                    }
                ]
            }
        }
    };

    const st = bridge.buildGamecast3DState(summaryData, ncaafGame, 'in');
    assert.ok(st);
    assert.equal(st.sportType, 'football');
    assert.equal(st.leagueKey, 'ncaaf');

    const html = bridge.renderFootballGamecastVisualizer(summaryData, ncaafGame, 'in');
    assert.match(html, /data-gamecast-mode-btn="2d" aria-pressed="true"/);
    assert.match(html, /data-gamecast-mode-btn="3d" aria-pressed="false"/);
    assert.match(html, /3D STADIUM/);
    assert.doesNotMatch(html, /espn/i);
});

test('Basketball bridge builds normalized NBA/NCAAB/WNBA state, skips stoppages, and defaults to 2D with 3D ARENA toggle', () => {
    assert.equal(bridge.isNonScrimmageBasketballPlay({ type: 'Official TV Timeout', text: 'Official TV Timeout.' }), true);
    assert.equal(bridge.isNonScrimmageBasketballPlay({ type: 'Full Timeout', text: 'Boston Full Timeout.' }), true);
    assert.equal(bridge.isNonScrimmageBasketballPlay({ type: 'Short Timeout', text: 'Lakers 20 Sec. Timeout.' }), true);
    assert.equal(bridge.isNonScrimmageBasketballPlay({ type: 'Substitution', text: 'D. White enters the game.' }), true);
    assert.equal(bridge.isNonScrimmageBasketballPlay({ type: 'End Period', text: 'End of the 3rd Quarter.' }), true);
    assert.equal(bridge.isNonScrimmageBasketballPlay({ type: 'Made Shot', text: 'J. Tatum makes 26-foot three point jumper.' }), false);

    const nbaGame = {
        id: '401705111',
        leagueId: 'nba',
        sportSlug: 'basketball',
        away: { abbr: 'LAL', score: '88' },
        home: { abbr: 'BOS', score: '92' }
    };
    const nbaSummary = {
        header: {
            competitions: [{
                status: { period: 3, displayClock: '4:12', type: { state: 'in', detail: '4:12 - 3rd' } },
                competitors: [
                    { homeAway: 'away', score: '88', team: { id: '13', abbreviation: 'LAL', color: '552583', alternateColor: 'fdb927' } },
                    { homeAway: 'home', score: '92', team: { id: '2', abbreviation: 'BOS', color: '007a33', alternateColor: 'ba9653' } }
                ]
            }]
        },
        plays: [
            {
                id: 'b100',
                period: { number: 3 },
                clock: { displayValue: '4:40' },
                team: { id: '13', abbreviation: 'LAL' },
                type: { text: 'Missed Three Point Jumper' },
                text: 'L. James misses 25-foot three point jumper.',
                shootingPlay: true,
                scoringPlay: false,
                coordinate: { x: 42, y: 18 }
            },
            {
                id: 'b101',
                period: { number: 3 },
                clock: { displayValue: '4:18' },
                team: { id: '2', abbreviation: 'BOS' },
                type: { text: 'Made Three Point Pullup Jump Shot' },
                text: 'J. Tatum makes 26-ft three point pullup jump shot (D. White assists).',
                shootingPlay: true,
                scoringPlay: true,
                scoreValue: 3,
                coordinate: { x: 10, y: 27 }
            },
            {
                id: 'b102',
                period: { number: 3 },
                clock: { displayValue: '4:12' },
                team: { id: '13', abbreviation: 'LAL' },
                type: { text: 'Official TV Timeout' },
                text: 'Official TV Timeout.'
            }
        ]
    };

    const stNba = bridge.buildGamecast3DState(nbaSummary, nbaGame, 'in');
    assert.ok(stNba);
    assert.equal(stNba.sportType, 'basketball');
    assert.equal(stNba.leagueKey, 'nba');
    assert.equal(stNba.periodDisplay, 'Q3 4:12');
    assert.equal(stNba.possessionAbbr, 'BOS');
    assert.equal(stNba.possessionSide, 'home');
    assert.match(stNba.lastPlay.text, /J\. Tatum makes 26-ft three point pullup jump shot/);
    assert.equal(stNba.lastPlay.isMake, true);
    assert.equal(stNba.lastPlay.isThreePointer, true);
    assert.equal(stNba.lastPlay.points, 3);
    assert.equal(stNba.recentShots.length, 2);

    const htmlNba = bridge.renderBasketballGamecastVisualizer(nbaSummary, nbaGame, 'in');
    assert.match(htmlNba, /id="gamecast-bball-badge"/);
    assert.match(htmlNba, /id="gamecast-2d-container"/);
    assert.match(htmlNba, /id="gamecast-3d-wrapper" class="hidden"/);
    assert.match(htmlNba, /id="gamecast-3d-container"/);
    assert.match(htmlNba, /data-gamecast-mode-btn="2d" aria-pressed="true"/);
    assert.match(htmlNba, /data-gamecast-mode-btn="3d" aria-pressed="false"/);
    assert.match(htmlNba, /3D ARENA/);
    assert.doesNotMatch(htmlNba, /espn/i);

    // NCAAB uses 1ST / 2ND halves and momentum_fallback when coordinates are absent
    const ncaabGame = {
        id: '401712222',
        leagueId: 'ncaab',
        sportSlug: 'basketball',
        away: { abbr: 'DUKE', score: '64' },
        home: { abbr: 'UNC', score: '61' }
    };
    const ncaabSummary = {
        header: {
            competitions: [{
                status: { period: 2, displayClock: '8:22', type: { state: 'in', detail: '8:22 - 2nd Half' } },
                competitors: [
                    { homeAway: 'away', score: '64', team: { id: '150', abbreviation: 'DUKE', color: '003087', alternateColor: 'ffffff' } },
                    { homeAway: 'home', score: '61', team: { id: '153', abbreviation: 'UNC', color: '7bafd4', alternateColor: '13294b' } }
                ]
            }]
        },
        plays: [
            {
                id: 'n1',
                period: { number: 2 },
                clock: { displayValue: '8:22' },
                team: { id: '150', abbreviation: 'DUKE' },
                type: { text: 'Made Layup' },
                text: 'C. Flagg makes driving layup.',
                shootingPlay: true,
                scoringPlay: true,
                scoreValue: 2
            }
        ]
    };
    const stNcaab = bridge.buildGamecast3DState(ncaabSummary, ncaabGame, 'in');
    assert.equal(stNcaab.sportType, 'basketball');
    assert.equal(stNcaab.leagueKey, 'ncaab');
    assert.equal(stNcaab.periodDisplay, '2ND 8:22');
    const htmlNcaab = bridge.renderBasketballGamecastVisualizer(ncaabSummary, ncaabGame, 'in');
    assert.match(htmlNcaab, /3D ARENA/);
    assert.match(htmlNcaab, /id="gamecast-2d-container"/);
    assert.match(htmlNcaab, /id="gamecast-3d-wrapper" class="hidden"/);
});

test('3D Basketball Arena helpers: score bug, camera presets, NCAAB spot fallback, 5v5 choreography, Shot Chart & speech', () => {
    assert.deepEqual(gamecast3d.BASKETBALL_CAMERA_PRESETS, ['BROADCAST', 'OVERHEAD', 'BASELINE']);

    const threeMakeState = gamecast3d.normalizeGameState({
        sportType: 'basketball',
        leagueKey: 'nba',
        period: 3,
        clock: '4:12',
        periodDisplay: 'Q3 4:12',
        possessionAbbr: 'BOS',
        possessionSide: 'home',
        away: { abbr: 'LAL', color: '#552583', altColor: '#fdb927', score: 88 },
        home: { abbr: 'BOS', color: '#007a33', altColor: '#ba9653', score: 92 },
        lastPlay: {
            id: 'b101',
            teamAbbr: 'BOS',
            side: 'home',
            text: 'J. Tatum makes 26-ft three point pullup jump shot (D. White assists).',
            type: 'Made Three Point Pullup Jump Shot',
            isMake: true,
            isThreePointer: true,
            points: 3,
            distance: 26,
            coordinate: { x: 10, y: 27 }
        },
        recentShots: [
            { id: 'b100', side: 'away', text: 'L. James misses jumper.', isMiss: true, coordinate: { x: 42, y: 18 } },
            { id: 'b101', side: 'home', text: 'J. Tatum makes three.', isMake: true, isThreePointer: true, coordinate: { x: 10, y: 27 } }
        ]
    });

    const bugHtml = gamecast3d.renderScoreBugHtml(threeMakeState, false);
    assert.match(bugHtml, /LAL 88/);
    assert.match(bugHtml, /92 BOS/);
    assert.match(bugHtml, /Q3 4:12/);
    assert.doesNotMatch(bugHtml, /LIVE SNAP/);

    const info = gamecast3d.parseBasketballPlay(threeMakeState);
    assert.equal(info.badge, 'MADE 3PT');
    assert.equal(info.resultTag, '+3 PTS');
    assert.equal(info.isThree, true);
    assert.equal(info.isMake, true);
    assert.equal(info.points, 3);
    assert.equal(info.playerName, 'J. Tatum');

    // NCAAB fallback placement when coordinates are missing
    const cornerFallback = gamecast3d.resolveBasketballCourtSpot({ text: 'R. Davis makes corner three point jumper.' }, 'away');
    assert.equal(cornerFallback.resolvedFromFallback, true);
    assert.ok(Math.abs(cornerFallback.z) > 19, 'Corner 3 should map near sideline');
    assert.equal(gamecast3d.resolveBasketballCourtSpot({ text: 'C. Flagg makes driving dunk.' }, 'home').resolvedFromFallback, true);
    assert.equal(gamecast3d.resolveBasketballCourtSpot({ text: 'K. Murray makes free throw 1 of 2.' }, 'away').x, 28);

    // Coordinate mapping keeps [0..50, 0..94] inside court dimensions
    const exactSpot = gamecast3d.resolveBasketballCourtSpot(threeMakeState.lastPlay, 'home');
    assert.equal(exactSpot.resolvedFromFallback, false);
    assert.ok(exactSpot.x < 0 && exactSpot.x >= -45, 'Home attacks left (-X) hoop');

    // 5v5 formations & shot choreography
    const formation = gamecast3d.buildBasketballFormations(-1, exactSpot, info);
    assert.equal(formation.offense.length, 5);
    assert.equal(formation.defense.length, 5);
    const makeChoreo = gamecast3d.evaluateBasketballChoreography({
        courtDir: -1,
        bballInfo: info,
        formation,
        targetX: exactSpot.x,
        targetZ: exactSpot.z,
        arcPeak: 7.5
    }, 0.88);
    assert.equal(makeChoreo.phase, 'make');
    assert.equal(makeChoreo.celebrating, true);
    assert.ok(makeChoreo.netSwish > 0);

    // Block / Steal defender parsing & choreography
    const blockParsed = gamecast3d.extractBasketballDefenderName("V. Wembanyama blocks S. Curry's 4-ft driving layup.");
    assert.deepEqual(blockParsed, { kind: 'BLOCK', name: 'V. Wembanyama' });
    const stealParsed = gamecast3d.extractBasketballDefenderName('A. Caruso steals bad pass from L. Doncic.');
    assert.deepEqual(stealParsed, { kind: 'STEAL', name: 'A. Caruso' });

    // Distinct camera presets
    const camBroadcast = gamecast3d.getBasketballCameraPresetPose('BROADCAST', -1, exactSpot, makeChoreo.ball, 0.7);
    const camOverhead = gamecast3d.getBasketballCameraPresetPose('OVERHEAD', -1, exactSpot, makeChoreo.ball, 0.7);
    const camBaseline = gamecast3d.getBasketballCameraPresetPose('BASELINE', -1, exactSpot, makeChoreo.ball, 0.7);
    assert.ok(camOverhead.position.y > camBroadcast.position.y);
    assert.ok(Math.abs(camBaseline.position.x) > 50);

    // Shot Chart mini-card & Web Speech formatting
    const shotCardExpanded = gamecast3d.renderBasketballShotChartCardHtml(threeMakeState, true, false);
    assert.match(shotCardExpanded, /<svg viewBox="0 0 180 110"/);
    assert.match(shotCardExpanded, /3PT PULLUP/);
    assert.match(shotCardExpanded, /\+3 PTS/);
    const shotCardCollapsed = gamecast3d.renderBasketballShotChartCardHtml(threeMakeState, false, true);
    assert.match(shotCardCollapsed, /id="gamecast-3d-playbook-toggle-btn"/);
    assert.match(shotCardCollapsed, /SHOT CHART/);

    const spoken = gamecast3d.formatBasketballPlayForSpeech(threeMakeState);
    assert.match(spoken, /Tatum makes 26-ft three point pullup jump shot, assisted by White!/);
    assert.equal(gamecast3d.formatBasketballPlayForSpeech({
        ...threeMakeState,
        lastPlay: { type: 'Official TV Timeout', text: 'Official TV Timeout.' }
    }), '');
});

test('NHL Hockey bridge builds normalized 3D state, skips stoppages, filters bounds, and renders 2D | 3D ICE toggle', () => {
    assert.equal(bridge.isNonScrimmageHockeyPlay({ type: { text: 'End Period' }, text: 'End of the 2nd Period.' }), true);
    assert.equal(bridge.isNonScrimmageHockeyPlay({ type: { text: 'TV Timeout' }, text: 'TV Timeout.' }), true);
    assert.equal(bridge.isNonScrimmageHockeyPlay({ type: { text: 'Official Timeout' }, text: 'Official Timeout.' }), true);
    assert.equal(bridge.isNonScrimmageHockeyPlay({ type: { text: 'Commercial Timeout' }, text: 'Commercial Timeout.' }), true);
    assert.equal(bridge.isNonScrimmageHockeyPlay({ type: { text: 'Stoppage' }, text: 'Stoppage in play.' }), true);
    assert.equal(bridge.isNonScrimmageHockeyPlay({ type: { text: 'Shot' }, text: 'D. Pastrnak Wrist Shot saved by J. Woll.' }), false);

    const nhlGame = {
        id: '401688999',
        leagueId: 'nhl',
        sportSlug: 'hockey',
        leagueSlug: 'nhl',
        away: { abbr: 'BOS', score: '2' },
        home: { abbr: 'TOR', score: '3' }
    };
    const nhlSummary = {
        header: {
            competitions: [{
                status: { period: 2, displayClock: '11:42', type: { state: 'in', detail: '11:42 - 2nd' } },
                competitors: [
                    { homeAway: 'away', score: '2', team: { id: '1', abbreviation: 'BOS', color: 'ffb81c', alternateColor: '000000' } },
                    { homeAway: 'home', score: '3', team: { id: '21', abbreviation: 'TOR', color: '00205b', alternateColor: 'ffffff' } }
                ]
            }]
        },
        boxscore: {
            teams: [
                { team: { id: '1', abbreviation: 'BOS' }, statistics: [{ name: 'shotsTotal', displayValue: '18' }] },
                { team: { id: '21', abbreviation: 'TOR' }, statistics: [{ name: 'shotsTotal', displayValue: '21' }] }
            ]
        },
        plays: [
            {
                id: 'h100',
                period: { number: 2 },
                clock: { displayValue: '12:15' },
                team: { id: '1', abbreviation: 'BOS' },
                type: { text: 'Shot' },
                text: 'D. Pastrnak Wrist Shot 24 ft saved by A. Stolarz.',
                shootingPlay: true,
                coordinate: { x: 74, y: 14 }
            },
            {
                id: 'h_bad',
                period: { number: 2 },
                clock: { displayValue: '12:02' },
                team: { id: '21', abbreviation: 'TOR' },
                type: { text: 'Shot' },
                text: 'Out of bounds shot',
                shootingPlay: true,
                coordinate: { x: 150, y: 80 }
            },
            {
                id: 'h101',
                period: { number: 2 },
                clock: { displayValue: '11:50' },
                team: { id: '21', abbreviation: 'TOR' },
                type: { text: 'Goal' },
                text: 'C. McDavid scores wrist shot 24 ft (Assists: L. Draisaitl, E. Bouchard).',
                scoringPlay: true,
                shootingPlay: true,
                coordinate: { x: -78, y: -6 }
            },
            {
                id: 'h102',
                period: { number: 2 },
                clock: { displayValue: '11:42' },
                team: { id: '21', abbreviation: 'TOR' },
                type: { text: 'Official Timeout' },
                text: 'Official Timeout.'
            }
        ]
    };

    const stNhl = bridge.buildGamecast3DState(nhlSummary, nhlGame, 'in');
    assert.ok(stNhl);
    assert.equal(stNhl.sportType, 'hockey');
    assert.equal(stNhl.leagueKey, 'nhl');
    assert.equal(stNhl.periodDisplay, '2ND 11:42');
    assert.equal(stNhl.away.sog, 18);
    assert.equal(stNhl.home.sog, 21);
    assert.equal(stNhl.possessionAbbr, 'TOR');
    assert.match(stNhl.lastPlay.text, /C\. McDavid scores wrist shot/);
    assert.equal(stNhl.lastPlay.isGoal, true);
    assert.equal(stNhl.recentShots.length, 2, 'Should exclude invalid coordinate [150,80]');

    const htmlNhl = bridge.renderHockeyGamecastVisualizer(nhlSummary, nhlGame, 'in');
    assert.match(htmlNhl, /id="live-hockey-gamecast"/);
    assert.match(htmlNhl, /id="gamecast-hockey-sog-pill"/);
    assert.match(htmlNhl, /id="gamecast-2d-container"/);
    assert.match(htmlNhl, /id="gamecast-3d-wrapper" class="hidden"/);
    assert.match(htmlNhl, /id="gamecast-3d-container"/);
    assert.match(htmlNhl, /data-gamecast-mode-btn="2d" aria-pressed="true"/);
    assert.match(htmlNhl, /data-gamecast-mode-btn="3d" aria-pressed="false"/);
    assert.match(htmlNhl, /3D ICE/);
    assert.doesNotMatch(htmlNhl, /espn/i);
});

test('3D Hockey Ice Rink helpers: score bug, camera presets, 6v6 goalie formations, choreography, Shot Chart & speech', () => {
    assert.deepEqual(gamecast3d.HOCKEY_CAMERA_PRESETS, ['BROADCAST', 'OVERHEAD', 'GOAL CAM']);

    const goalState = gamecast3d.normalizeGameState({
        sportType: 'hockey',
        leagueKey: 'nhl',
        period: 2,
        clock: '11:42',
        periodDisplay: '2ND 11:42',
        possessionAbbr: 'TOR',
        possessionSide: 'home',
        away: { abbr: 'BOS', color: '#ffb81c', altColor: '#000000', score: 2, sog: 18 },
        home: { abbr: 'TOR', color: '#00205b', altColor: '#ffffff', score: 3, sog: 21 },
        lastPlay: {
            id: 'h101',
            teamAbbr: 'TOR',
            side: 'home',
            text: 'C. McDavid Wrist Shot Goal 24 ft (Assists: L. Draisaitl).',
            type: 'Goal',
            isGoal: true,
            isShotOnGoal: true,
            distance: 24,
            coordinate: { x: -78, y: -6 }
        },
        recentShots: [
            { id: 'h100', side: 'away', text: 'D. Pastrnak Wrist Shot', isShotOnGoal: true, coordinate: { x: 74, y: 14 } },
            { id: 'h101', side: 'home', text: 'C. McDavid Goal', isGoal: true, isShotOnGoal: true, coordinate: { x: -78, y: -6 } }
        ]
    });

    assert.equal(gamecast3d.formatScoreBugText(goalState), 'BOS 2 - 3 TOR • 2ND 11:42 • SOG 18-21');
    const bugHtml = gamecast3d.renderScoreBugHtml(goalState, false);
    assert.match(bugHtml, /BOS 2/);
    assert.match(bugHtml, /3 TOR/);
    assert.match(bugHtml, /2ND 11:42/);
    assert.match(bugHtml, /SOG 18-21/);

    const goalInfo = gamecast3d.parseHockeyPlay(goalState);
    assert.equal(goalInfo.badge, 'GOAL');
    assert.equal(goalInfo.resultTag, 'GOAL');
    assert.equal(goalInfo.isGoal, true);
    assert.equal(goalInfo.playerName, 'C. McDavid');
    assert.deepEqual(goalInfo.assistNames, ['L. Draisaitl']);
    assert.equal(goalInfo.conceptLabel, 'WRIST SHOT • 24 FT');

    const saveState = gamecast3d.normalizeGameState({
        ...goalState,
        lastPlay: { text: 'D. Pastrnak Slap Shot 42 ft saved by J. Swayman.', type: 'Shot', isShotOnGoal: true }
    });
    const saveInfo = gamecast3d.parseHockeyPlay(saveState);
    assert.equal(saveInfo.badge, 'SAVE');
    assert.equal(saveInfo.defenderLabel, 'SAVE: J. Swayman');

    const blockInfo = gamecast3d.parseHockeyPlay({
        ...goalState,
        lastPlay: { text: 'A. Matthews Slap Shot blocked by C. Makar.' }
    });
    assert.equal(blockInfo.badge, 'BLOCK');
    assert.equal(blockInfo.defenderLabel, 'BLOCK: C. Makar');

    // Direct coordinate & text fallback ice spot mapping
    const exactIce = gamecast3d.resolveHockeyIceSpot(goalState.lastPlay, 'home');
    assert.equal(exactIce.resolvedFromFallback, false);
    assert.ok(exactIce.x < -40 && exactIce.rinkDir === -1);

    const wrapFallback = gamecast3d.resolveHockeyIceSpot({ text: 'M. Marner wrap-around attempt' }, 'away');
    assert.equal(wrapFallback.resolvedFromFallback, true);
    assert.ok(wrapFallback.x > 48 && wrapFallback.rinkDir === 1);

    // 6v6 formations (5 skaters + 1 goalie per team)
    const formation = gamecast3d.buildHockeyFormations(-1, exactIce, goalInfo);
    assert.equal(formation.offense.length, 6);
    assert.equal(formation.defense.length, 6);
    assert.equal(formation.offense[5].isGoalie, true);
    assert.equal(formation.defense[5].isGoalie, true);

    const goalChoreo = gamecast3d.evaluateHockeyChoreography({
        rinkDir: -1,
        hockeyInfo: goalInfo,
        formation,
        targetX: exactIce.x,
        targetZ: exactIce.z
    }, 0.85);
    assert.equal(goalChoreo.phase, 'goal');
    assert.equal(goalChoreo.celebrating, true);
    assert.ok(goalChoreo.goalLightPulse > 0);

    // Camera presets
    const camBc = gamecast3d.getHockeyCameraPresetPose('BROADCAST', -1, exactIce, goalChoreo.puck, 0.7);
    const camOv = gamecast3d.getHockeyCameraPresetPose('OVERHEAD', -1, exactIce, goalChoreo.puck, 0.7);
    const camGc = gamecast3d.getHockeyCameraPresetPose('GOAL CAM', -1, exactIce, goalChoreo.puck, 0.7);
    assert.ok(camOv.position.y > camBc.position.y);
    assert.ok(Math.abs(camGc.position.x) > 60 && camGc.position.y < camBc.position.y);

    // Rink Shot Chart mini-card & Web Speech
    const chartExpanded = gamecast3d.renderHockeyShotChartCardHtml(goalState, true, false);
    assert.match(chartExpanded, /<svg viewBox="0 0 180 95"/);
    assert.match(chartExpanded, /WRIST SHOT/);
    assert.match(chartExpanded, /GOAL/);
    const chartCollapsed = gamecast3d.renderHockeyShotChartCardHtml(goalState, false, true);
    assert.match(chartCollapsed, /id="gamecast-3d-playbook-toggle-btn"/);
    assert.match(chartCollapsed, /SHOT CHART/);

    const spokenGoal = gamecast3d.formatHockeyPlayForSpeech(goalState);
    assert.match(spokenGoal, /McDavid scores on a wrist shot from 24 feet, assisted by Draisaitl!/);
    const spokenSave = gamecast3d.formatHockeyPlayForSpeech(saveState);
    assert.match(spokenSave, /Big save by Swayman/);
    assert.equal(gamecast3d.formatHockeyPlayForSpeech({
        ...goalState,
        lastPlay: { type: 'Commercial Timeout', text: 'Commercial Timeout.' }
    }), '');
});

test('Postgame Recap Video Export: codec probing order, FINAL score bug, and 1280x720 broadcast overlay composite', () => {
    // Codec preference order: MP4 H.264/AAC -> MP4 -> WebM VP9 -> WebM VP8
    const mp4First = gamecast3d.selectRecorderMimeType((m) => m.startsWith('video/mp4'));
    assert.equal(mp4First.mimeType, 'video/mp4;codecs=avc1,mp4a.40.2');
    assert.equal(mp4First.ext, 'mp4');

    const vp9Second = gamecast3d.selectRecorderMimeType((m) => m === 'video/webm;codecs=vp9,opus' || m === 'video/webm;codecs=vp8,opus');
    assert.equal(vp9Second.mimeType, 'video/webm;codecs=vp9,opus');
    assert.equal(vp9Second.ext, 'webm');

    const vp8Third = gamecast3d.selectRecorderMimeType((m) => m === 'video/webm;codecs=vp8,opus');
    assert.equal(vp8Third.mimeType, 'video/webm;codecs=vp8,opus');
    assert.equal(vp8Third.ext, 'webm');

    // Score bug renders FINAL pill for recap states + chyronText override
    const recapState = gamecast3d.normalizeGameState({
        sportType: 'football',
        leagueKey: 'nfl',
        away: { abbr: 'WAS', color: '#5a1414', score: 27 },
        home: { abbr: 'DET', color: '#0076b6', score: 24 },
        period: 4,
        clock: '6:32',
        isRecap: true,
        recapStatusLabel: 'FINAL',
        chyronText: 'WAS 3rd & 11 • Daniels to Williams 22yd TD',
        lastPlay: { id: 'r1', text: 'Daniels pass to Williams for 22 yds TOUCHDOWN', yards: 22, isScoring: true, isTouchdown: true }
    });
    assert.equal(recapState.isRecap, true);
    const bugHtml = gamecast3d.renderScoreBugHtml(recapState, false);
    assert.match(bugHtml, /FINAL/);
    assert.match(bugHtml, /WAS 27/);

    // Mock 2D canvas context draws all overlays cleanly without throwing
    const drawnTexts = [];
    const mockCtx = {
        save() {},
        restore() {},
        fillRect() {},
        fill() {},
        stroke() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        closePath() {},
        arc() {},
        drawImage() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        measureText: (txt) => ({ width: String(txt || '').length * 10 }),
        fillText(txt) { drawnTexts.push(String(txt)); }
    };
    gamecast3d.drawBroadcastExportFrame(mockCtx, {}, {
        awayAbbr: 'WAS',
        homeAbbr: 'DET',
        awayScore: 27,
        homeScore: 24,
        speaker: 'TONY',
        playBadge: '22YD TD',
        chyronText: 'WAS 3rd & 11 • Daniels to Williams 22yd TD'
    }, 1280, 720);

    assert.ok(drawnTexts.some(t => t.includes('WAS 27') && t.includes('24 DET')));
    assert.ok(drawnTexts.includes('FINAL'));
    assert.ok(drawnTexts.includes('TERMINALSOFTWARE.ONLINE'));
    assert.ok(drawnTexts.includes('TONY • ON MIC'));
    assert.ok(drawnTexts.includes('22YD TD'));
    assert.ok(drawnTexts.some(t => t.includes('Daniels to Williams 22yd TD')));
});

test('Studio Diorama 3D: luminance guard for dark teams, dual theme palettes, and pure procedural canvas guardrails', () => {
    const gamecast3dSrc = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'gamecast-3d.js'), 'utf8');

    // 1. Smart luminance guard protects dark-primary franchises (Raiders, Nets, Penguins, Kings)
    const penguinsGlow = gamecast3d.getStudioGlowColor('#000000', '#fcb514', '#38bdf8');
    assert.equal(penguinsGlow, '#fcb514'); // Picks vivid gold alternate color

    const netsGlow = gamecast3d.getStudioGlowColor('#000000', '#ffffff', '#38bdf8');
    assert.equal(netsGlow, '#38bdf8'); // Achromatic black/white uses crisp fallback accent instead of dull gray/invisible black

    const raidersGlow = gamecast3d.getStudioGlowColor('#000000', '#a5acaf', '#38bdf8');
    assert.equal(raidersGlow, '#a5acaf'); // Picks crisp Raider silver alternate color

    const darkGreenBoosted = gamecast3d.getStudioGlowColor('#06120c', '', '#38bdf8');
    assert.notEqual(darkGreenBoosted, '#06120c'); // Ultra-dark chromatic green gets lifted

    const vividBlue = gamecast3d.getStudioGlowColor('#0076b6', '#b0b7bc', '#38bdf8');
    assert.equal(vividBlue, '#0076b6'); // Already vivid chromatic primary stays intact

    const surfacePaint = gamecast3d.getStudioSurfacePaintColor('#000000', '#fcb514', '#16a34a');
    assert.equal(surfacePaint, '#fcb514');

    // 2. Dual-theme scene sky/fog and studio lighting palette
    const prevDoc = globalThis.document;
    try {
        globalThis.document = { documentElement: { getAttribute: () => 'dark' } };
        const darkPalette = gamecast3d.getThemeColors();
        globalThis.document = { documentElement: { getAttribute: () => 'light' } };
        const lightPalette = gamecast3d.getThemeColors();
        assert.equal(darkPalette.isLight, false);
        assert.equal(darkPalette.skyHex, 0x020617);
        assert.equal(lightPalette.isLight, true);
        assert.equal(lightPalette.skyHex, 0xdbe4ef);
        assert.ok(lightPalette.ambientIntensity > darkPalette.ambientIntensity);
    } finally {
        if (prevDoc === undefined) delete globalThis.document;
        else globalThis.document = prevDoc;
    }

    // 3. Stage builder & high-res procedural canvas helpers exist with zero external image tainting
    assert.equal(typeof gamecast3d.buildStudioDioramaStage, 'function');
    assert.match(gamecast3dSrc, /createVolumetricBeamTexture/);
    assert.match(gamecast3dSrc, /createUnderSlabGlowTexture/);
    assert.match(gamecast3dSrc, /createStudioFloorTexture/);
    assert.match(gamecast3dSrc, /drawProceduralCrestEmblem/);
    assert.match(gamecast3dSrc, /canvas\.width\s*=\s*2048/);
    assert.match(gamecast3dSrc, /canvas\.height\s*=\s*1024/);
    assert.doesNotMatch(gamecast3dSrc, /new Image\(/);
    const sanitizedBug = gamecast3d.renderScoreBugHtml(
        gamecast3d.normalizeGameState({
            sportType: 'football',
            leagueKey: 'nfl',
            away: { abbr: 'KC', score: 21 },
            home: { abbr: 'BUF', score: 24 },
            chyronText: 'ESPN Live Update'
        }),
        false
    );
    assert.doesNotMatch(sanitizedBug, /espn/i);
});

test('2D Team-Branded Polish: Football, Basketball, Hockey, Baseball & Soccer render studio accents without external branding', () => {
    const nflGame = {
        id: '401671777',
        leagueId: 'nfl',
        sportSlug: 'football',
        away: { abbr: 'KC', score: '17' },
        home: { abbr: 'PHI', score: '20' }
    };
    const nflSummary = {
        header: {
            competitions: [{
                status: { period: 2, displayClock: '1:18', type: { state: 'in', detail: 'Q2 1:18' } },
                competitors: [
                    { homeAway: 'away', score: '17', team: { id: '12', abbreviation: 'KC', color: 'e31837', alternateColor: 'ffb81c' } },
                    { homeAway: 'home', score: '20', team: { id: '21', abbreviation: 'PHI', color: '004c54', alternateColor: 'a5acaf' } }
                ]
            }]
        },
        drives: {
            current: {
                team: { id: '21', abbreviation: 'PHI', color: '004c54' },
                description: '5 plays, 41 yards',
                plays: [{
                    id: '101',
                    period: { number: 2 },
                    clock: { displayValue: '1:18' },
                    type: { text: 'Pass' },
                    text: 'J. Hurts pass to A. Brown for 14 yds.',
                    statYardage: 14,
                    start: { yardLine: 60, possessionText: 'PHI 40', downDistanceText: '1st & 10', distance: 10 },
                    end: { yardLine: 46, possessionText: 'KC 46', downDistanceText: '1st & 10', distance: 10 }
                }]
            }
        }
    };
    const fbHtml = bridge.renderFootballGamecastVisualizer(nflSummary, nflGame, 'in');
    assert.match(fbHtml, /data-studio-accent-bar="true"/);
    assert.match(fbHtml, /data-field-midfield-crest="true"/);
    assert.match(fbHtml, />PHI<\/text>/);
    assert.doesNotMatch(fbHtml, /espn/i);

    const nbaGame = {
        id: '401705888',
        leagueId: 'nba',
        sportSlug: 'basketball',
        away: { abbr: 'NYK', score: '80' },
        home: { abbr: 'BOS', score: '85' }
    };
    const nbaSummary = {
        header: {
            competitions: [{
                status: { period: 3, displayClock: '3:10', type: { state: 'in', detail: '3:10 - 3rd' } },
                competitors: [
                    { homeAway: 'away', score: '80', team: { id: '18', abbreviation: 'NYK', color: '006bb6', alternateColor: 'f58426' } },
                    { homeAway: 'home', score: '85', team: { id: '2', abbreviation: 'BOS', color: '007a33', alternateColor: 'ba9653' } }
                ]
            }]
        },
        plays: [
            {
                id: 'b200',
                period: { number: 3 },
                clock: { displayValue: '3:32' },
                team: { id: '18', abbreviation: 'NYK' },
                type: { text: 'Missed Shot' },
                text: 'J. Brunson misses 14-ft pullup.',
                shootingPlay: true,
                scoringPlay: false,
                coordinate: { x: 25, y: 12 }
            },
            {
                id: 'b201',
                period: { number: 3 },
                clock: { displayValue: '3:10' },
                team: { id: '2', abbreviation: 'BOS' },
                type: { text: 'Made Shot' },
                text: 'J. Brown makes 18-ft jumper.',
                shootingPlay: true,
                scoringPlay: true,
                coordinate: { x: 14, y: 20 }
            }
        ]
    };
    const bbHtml = bridge.renderBasketballGamecastVisualizer(nbaSummary, nbaGame, 'in');
    assert.match(bbHtml, /data-studio-accent-bar="true"/);
    assert.match(bbHtml, /data-bball-center-crest="true"/);
    assert.match(bbHtml, />BOS<\/text>/);
    assert.doesNotMatch(bbHtml, /espn/i);

    const nhlGame = {
        id: '401688777',
        leagueId: 'nhl',
        sportSlug: 'hockey',
        leagueSlug: 'nhl',
        away: { abbr: 'PIT', score: '2' },
        home: { abbr: 'EDM', score: '4' }
    };
    const nhlSummary = {
        header: {
            competitions: [{
                status: { period: 2, displayClock: '7:45', type: { state: 'in', detail: '7:45 - 2nd' } },
                competitors: [
                    { homeAway: 'away', score: '2', team: { id: '16', abbreviation: 'PIT', color: '000000', alternateColor: 'fcb514' } },
                    { homeAway: 'home', score: '4', team: { id: '6', abbreviation: 'EDM', color: '041e42', alternateColor: 'ff4c00' } }
                ]
            }]
        },
        plays: [{
            id: 'h201',
            period: { number: 2 },
            clock: { displayValue: '7:45' },
            team: { id: '6', abbreviation: 'EDM' },
            type: { text: 'Goal' },
            text: 'C. McDavid scores snap shot.',
            scoringPlay: true,
            shootingPlay: true,
            coordinate: { x: 75, y: 5 }
        }]
    };
    const hkHtml = bridge.renderHockeyGamecastVisualizer(nhlSummary, nhlGame, 'in');
    assert.match(hkHtml, /data-studio-accent-bar="true"/);
    assert.match(hkHtml, /data-hockey-center-crest="true"/);
    assert.match(hkHtml, />EDM<\/text>/);
    assert.doesNotMatch(hkHtml, /espn/i);

    const bridgeJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'live-bridge.js'), 'utf8');
    assert.match(bridgeJs, /id="live-baseball-gamecast"[^>]*style="\$\{studioAccent\.cardStyle\}"/);
    assert.match(bridgeJs, /id="live-soccer-gamecast"[^>]*style="\$\{studioAccent\.cardStyle\}"/);
});
