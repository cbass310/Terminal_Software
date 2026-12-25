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
    assert.match(bridgeSrc, /script\.src = '\.\/assets\/js\/gamecast-3d\.js\?v=5'/);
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

