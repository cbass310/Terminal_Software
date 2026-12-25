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
    assert.match(bridgeSrc, /script\.src = '\.\/assets\/js\/gamecast-3d\.js\?v=2'/);
    assert.match(sportsSrc, /onGamecastLeavePlayByPlay/);
});
