import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SBE = require('../shut-the-box/shut-the-box-engine.js');

test('Bitmask utilities: maskToTiles, tilesToMask, sumMask, classicDigitsMask', () => {
    assert.equal(SBE.ALL_OPEN_MASK, 511);
    assert.equal(SBE.sumMask(511), 45);
    assert.equal(SBE.classicDigitsMask(511), 123456789);
    assert.equal(SBE.sumMask(0), 0);
    assert.equal(SBE.classicDigitsMask(0), 0);

    const sampleMask = SBE.tilesToMask([1, 4, 7, 8, 9]);
    assert.deepEqual(SBE.maskToTiles(sampleMask), [1, 4, 7, 8, 9]);
    assert.equal(SBE.sumMask(sampleMask), 29);
    assert.equal(SBE.classicDigitsMask(sampleMask), 14789);
    assert.equal(SBE.getScoreForMask(sampleMask, 'sum'), 29);
    assert.equal(SBE.getScoreForMask(sampleMask, 'classic'), 14789);
    assert.equal(SBE.countOpenTiles(sampleMask), 5);
    assert.equal(SBE.countShutTiles(sampleMask), 4);
});

test('1-Die Endgame automatic rule when remaining sum <= 6', () => {
    assert.equal(SBE.getDiceCountForMask(SBE.ALL_OPEN_MASK), 2);
    assert.equal(SBE.getDiceCountForMask(SBE.tilesToMask([1, 2, 4])), 2); // sum = 7 -> 2 dice
    assert.equal(SBE.getDiceCountForMask(SBE.tilesToMask([1, 2, 3])), 1); // sum = 6 -> 1 die
    assert.equal(SBE.getDiceCountForMask(SBE.tilesToMask([6])), 1);       // sum = 6 -> 1 die
    assert.equal(SBE.getDiceCountForMask(SBE.tilesToMask([2, 3])), 1);    // sum = 5 -> 1 die
    assert.equal(SBE.getDiceCountForMask(SBE.tilesToMask([1])), 1);       // sum = 1 -> 1 die
});

test('getValidCombinations enumerates all exact tile subsets summing to roll', () => {
    const combos9 = SBE.getValidCombinations(SBE.ALL_OPEN_MASK, 9);
    // For full board, subsets summing to 9:
    // [9], [1,8], [2,7], [3,6], [4,5], [1,2,6], [1,3,5], [2,3,4] -> 8 combos
    assert.equal(combos9.length, 8);
    assert.deepEqual(combos9[0], [9]);
    for (const c of combos9) {
        assert.equal(c.reduce((a, b) => a + b, 0), 9);
    }

    // No valid combinations when only [7, 8, 9] open and roll is 6
    const maskHigh = SBE.tilesToMask([7, 8, 9]);
    assert.deepEqual(SBE.getValidCombinations(maskHigh, 6), []);
});

test('Exact 512-state DP solver runs cleanly and satisfies mathematical invariants', () => {
    const t0 = performance.now();
    const dpSum = SBE.solveExactEV('sum');
    const dpClassic = SBE.solveExactEV('classic');
    const elapsed = performance.now() - t0;

    assert.equal(dpSum.expectedScore.length, 512);
    assert.equal(dpSum.shutProb.length, 512);
    assert.equal(dpSum.expectedScore[0], 0);
    assert.equal(dpSum.shutProb[0], 1);
    assert.equal(dpClassic.expectedScore[0], 0);
    assert.equal(dpClassic.shutProb[0], 1);

    // Single tile [1] open: 1-die endgame -> 1/6 chance to roll 1 (score 0, shut), 5/6 chance stuck at 1
    const mask1 = SBE.tilesToMask([1]);
    assert.ok(Math.abs(dpSum.expectedScore[mask1] - (5 / 6)) < 1e-9);
    assert.ok(Math.abs(dpSum.shutProb[mask1] - (1 / 6)) < 1e-9);

    // Full board (511) exact optimal expected sum score under the strict sum <= 6 1-die endgame rule is ~11.0211
    assert.ok(dpSum.expectedScore[511] > 10.5 && dpSum.expectedScore[511] < 11.5,
        `Expected initial EV around 11.02, got ${dpSum.expectedScore[511]}`);
    assert.ok(dpSum.shutProb[511] > 0.04 && dpSum.shutProb[511] < 0.12,
        `Expected initial shut prob between 4% and 12%, got ${dpSum.shutProb[511]}`);

    // On full board rolling 9, shutting [9] has strictly better EV than shutting [1,2,6]
    const eval9 = SBE.evaluateMove(SBE.ALL_OPEN_MASK, 9, [9], 'sum');
    const eval126 = SBE.evaluateMove(SBE.ALL_OPEN_MASK, 9, [1, 2, 6], 'sum');
    assert.equal(eval9.valid, true);
    assert.equal(eval9.isOptimal, true);
    assert.equal(eval126.valid, true);
    assert.equal(eval126.isOptimal, false);
    assert.ok(eval126.evDelta > 0);
    assert.match(eval126.feedback, /SUBOPTIMAL.*\[9\].*EV/i);

    assert.ok(elapsed < 100, `DP solve took ${elapsed}ms, expected < 100ms`);
});

test('Game state flow: roll, select, commit, EV accuracy, BOX SHUT win, and NO VALID MOVES termination', () => {
    const state = SBE.createGameState({ mode: 'classic', scoringMode: 'sum', seed: 42 });
    assert.equal(state.phase, 'ready');
    assert.equal(state.openMask, 511);

    // Forced roll of [4, 5] = 9
    const r1 = SBE.rollDiceForState(state, [4, 5]);
    assert.equal(r1.ok, true);
    assert.equal(r1.rollTarget, 9);
    assert.equal(state.phase, 'selecting');

    // Toggle 9
    const sel = SBE.toggleSelectTile(state, 9);
    assert.equal(sel.ok, true);
    assert.equal(sel.isExactMatch, true);

    // Commit [9] (optimal move)
    const c1 = SBE.commitSelectedTiles(state);
    assert.equal(c1.ok, true);
    assert.equal(c1.evalResult.isOptimal, true);
    assert.equal(state.evAccuracy, 100);
    assert.equal(SBE.countShutTiles(state.openMask), 1);
    assert.equal(state.phase, 'ready');

    // Simulate 1-die endgame state: only tile [4] open
    state.openMask = SBE.tilesToMask([4]);
    assert.equal(SBE.getDiceCountForMask(state.openMask), 1);
    const rWin = SBE.rollDiceForState(state, [4]);
    assert.equal(rWin.diceCount, 1);
    assert.equal(rWin.rollTarget, 4);
    SBE.toggleSelectTile(state, 4);
    const cWin = SBE.commitSelectedTiles(state);
    assert.equal(cWin.boxShut, true);
    assert.equal(state.phase, 'finished');
    assert.equal(state.finalSumScore, 0);
    assert.equal(state.finalClassicScore, 0);

    // Test NO VALID MOVES immediate termination
    const stuck = SBE.createGameState({ mode: 'classic', scoringMode: 'classic', seed: 99 });
    stuck.openMask = SBE.tilesToMask([1, 4, 7, 8, 9]); // sum = 29, classic = 14789
    const rStuck = SBE.rollDiceForState(stuck, [1, 2]); // roll = 3 -> no combo from [1,4,7,8,9]
    assert.equal(rStuck.noValidMoves, true);
    assert.equal(stuck.phase, 'finished');
    assert.equal(stuck.finalSumScore, 29);
    assert.equal(stuck.finalClassicScore, 14789);
    assert.equal(stuck.finalActiveScore, 14789);
});

test('Deterministic Daily Seed produces identical dice sequences', () => {
    const s1 = SBE.createGameState({ mode: 'daily', seed: 20261219, dateStr: '2026-12-19' });
    const s2 = SBE.createGameState({ mode: 'daily', seed: 20261219, dateStr: '2026-12-19' });

    const r1 = SBE.rollDiceForState(s1);
    const r2 = SBE.rollDiceForState(s2);
    assert.deepEqual(r1.dice, r2.dice);
    assert.equal(r1.rollTarget, r2.rollTarget);
});

test('VS. QUANT BOT executes full optimal turn and computes lowest-score match outcome', () => {
    const state = SBE.createGameState({ mode: 'bot', scoringMode: 'sum', seed: 1337 });
    // Force player to end immediately with score 15
    state.openMask = SBE.tilesToMask([7, 8]);
    const r = SBE.rollDiceForState(state, [2, 2]); // roll 4 -> no valid moves
    assert.equal(r.noValidMoves, true);
    assert.equal(state.phase, 'bot_turn');

    const steps = SBE.runBotTurnToCompletion(state);
    assert.ok(steps.length >= 1);
    assert.equal(state.phase, 'finished');
    assert.equal(state.botState.finished, true);
    assert.ok(['player', 'bot', 'tie'].includes(state.matchOutcome));

    const summary = SBE.buildShareSummary(state);
    assert.match(summary, /TERMINAL SHUT THE BOX/);
    assert.match(summary, /VS\. QUANT BOT/);
    assert.match(summary, /EV Accuracy:/);
});

test('Wiring checks: shut-the-box/index.html, games.html, and assets/js/components.js', () => {
    const root = path.resolve(process.cwd());
    const stbHtml = fs.readFileSync(path.join(root, 'shut-the-box/index.html'), 'utf8');
    const gamesHtml = fs.readFileSync(path.join(root, 'games.html'), 'utf8');
    const compJs = fs.readFileSync(path.join(root, 'assets/js/components.js'), 'utf8');

    // shut-the-box/index.html essentials
    assert.ok(stbHtml.includes('id="global-nav"'));
    assert.ok(stbHtml.includes('id="global-footer"'));
    assert.ok(stbHtml.includes('../assets/js/auth.js'));
    assert.ok(stbHtml.includes('../assets/js/components.js'));
    assert.ok(stbHtml.includes('../assets/js/card-engine.js'));
    assert.ok(stbHtml.includes('/arcade-manifest.json'));
    assert.ok(stbHtml.includes('/assets/icons/arcade-icon.png'));
    assert.ok(stbHtml.includes('data-tce-table-surface'));
    assert.ok(stbHtml.includes('terminal-card-theme-change'));
    assert.ok(stbHtml.includes('terminal_best_shut_the_box'));
    assert.ok(stbHtml.includes('shut_the_box_leaderboard'));
    assert.ok(stbHtml.includes('window.getShutTheBoxState'));
    // Zero version numbers in visible UI
    assert.doesNotMatch(stbHtml, /\bv\d+\.\d+/i);

    // games.html wiring
    assert.ok(gamesHtml.includes("id: 'terminal-shut-the-box'"));
    assert.ok(gamesHtml.includes("href: 'shut-the-box/index.html'"));
    assert.ok(gamesHtml.includes("bestStorageKey: 'terminal_best_shut_the_box'"));
    assert.ok(gamesHtml.includes("table: 'shut_the_box_leaderboard'"));
    assert.ok(gamesHtml.includes('orderAsc: true'));
    assert.ok(gamesHtml.includes("0 (SHUT)"));
    assert.ok(gamesHtml.includes('19 ONLINE'));

    // components.js wiring (all 5 occurrences)
    const matches = compJs.match(/\/shut-the-box\//g) || [];
    assert.equal(matches.length, 5, `Expected 5 /shut-the-box/ references in components.js, got ${matches.length}`);
});
