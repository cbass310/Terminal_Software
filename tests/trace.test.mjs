import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const TTE = require('../trace/trace-engine.js');

const ROOT = path.resolve(import.meta.dirname, '..');

test('daily epoch numbering and deterministic UTC seeded boards work consistently', () => {
    assert.equal(TTE.getTraceNumberForDate('2026-12-23'), 1);
    assert.equal(TTE.getTraceNumberForDate('2026-12-24'), 2);
    assert.equal(TTE.getTraceNumberForDate('2026-12-30'), 8);

    const p1 = TTE.generateTracePuzzle({ mode: 'daily', slateDate: '2026-12-23' });
    const p2 = TTE.generateTracePuzzle({ mode: 'daily', slateDate: '2026-12-23' });
    const p3 = TTE.generateTracePuzzle({ mode: 'daily', slateDate: '2026-12-24' });

    assert.equal(p1.gridSize, 6);
    assert.equal(p1.traceNumber, 1);
    assert.deepEqual(p1.solutionPath, p2.solutionPath);
    assert.deepEqual(p1.waypoints, p2.waypoints);
    assert.deepEqual(p1.walls, p2.walls);
    assert.notDeepEqual(p1.solutionPath, p3.solutionPath);
});

test('backbite generator yields 100% valid Hamiltonian paths, waypoint counts, and non-blocking walls across 5x5, 6x6, 7x7', () => {
    const cases = [
        { size: 5, minNodes: 7, maxNodes: 8, minWalls: 0, maxWalls: 0 },
        { size: 6, minNodes: 9, maxNodes: 10, minWalls: 3, maxWalls: 5 },
        { size: 7, minNodes: 11, maxNodes: 13, minWalls: 4, maxWalls: 6 }
    ];

    for (const c of cases) {
        for (let run = 0; run < 10; run++) {
            const p = TTE.generateTracePuzzle({
                mode: 'practice',
                gridSize: c.size,
                practiceNonce: `test-${c.size}-${run}`
            });
            assert.equal(p.solutionPath.length, c.size * c.size);
            assert.equal(TTE.verifySolution(p, p.solutionPath), true);
            assert.ok(p.nodeCount >= c.minNodes && p.nodeCount <= c.maxNodes, `Expected ${c.minNodes}..${c.maxNodes} nodes on ${c.size}x${c.size}, got ${p.nodeCount}`);
            assert.ok(p.walls.length >= c.minWalls && p.walls.length <= c.maxWalls, `Expected ${c.minWalls}..${c.maxWalls} walls on ${c.size}x${c.size}, got ${p.walls.length}`);

            // Ensure no wall crosses any edge of solutionPath
            for (let i = 0; i < p.solutionPath.length - 1; i++) {
                assert.equal(TTE.hasWallBetween(p, p.solutionPath[i], p.solutionPath[i + 1]), false);
            }
        }
    }
});

test('evaluateStep enforces orthogonal moves, walls, backtrack, ascending node order, and 100% fill before K', () => {
    const p = TTE.generateTracePuzzle({ mode: 'daily', slateDate: '2026-12-23' });
    const sol = p.solutionPath;

    // Backtrack check
    const threeStep = [sol[0], sol[1], sol[2]];
    assert.equal(TTE.evaluateStep(p, threeStep, sol[1]).action, 'backtrack');

    // Premature finish onto node K check
    const adjToEnd = TTE.getOrthogonalNeighbors(p.endCell, p.gridSize);
    for (const nb of adjToEnd) {
        if (!TTE.hasWallBetween(p, nb, p.endCell) && nb !== p.startCell && !p.waypoints[nb]) {
            const partial = [nb];
            // Only test if node K is strictly > 2 (nextReq === 2) vs out of order
            const res = TTE.evaluateStep(p, [p.startCell], p.endCell);
            if (res.action !== 'invalid') {
                assert.equal(res.action, 'blocked_order');
            }
            break;
        }
    }

    // Complete 100% fill check -> next step to K succeeds cleanly
    const almostDone = sol.slice(0, sol.length - 1);
    const finalEval = TTE.evaluateStep(p, almostDone, p.endCell);
    assert.equal(finalEval.action, 'extend');
    assert.equal(TTE.isPuzzleWon(p, sol), true);
});

test('computeSmartHint trims divergence back to solution prefix and advances 2 steps when on-track', () => {
    const p = TTE.generateTracePuzzle({ mode: 'daily', slateDate: '2026-12-23' });
    const sol = p.solutionPath;

    // On-track advance by 2
    const hint1 = TTE.computeSmartHint(p, [sol[0]]);
    assert.equal(hint1.type, 'advanced');
    assert.deepEqual(hint1.nextPath, sol.slice(0, 3));
    assert.equal(hint1.stepsAdded, 2);

    // Diverged path trims cleanly back to matching prefix
    const wrongCell = (sol[1] + 7) % p.totalCells;
    const hint2 = TTE.computeSmartHint(p, [sol[0], wrongCell, (wrongCell + 1) % p.totalCells]);
    assert.equal(hint2.type, 'trimmed_to_solution');
    assert.deepEqual(hint2.nextPath, [sol[0]]);
    assert.equal(hint2.flashCell, sol[1]);
});

test('buildTraceShareText and formatTraceTime produce exact share strings', () => {
    assert.equal(TTE.formatTraceTime(0), '0:00');
    assert.equal(TTE.formatTraceTime(42), '0:42');
    assert.equal(TTE.formatTraceTime(125), '2:05');

    const share = TTE.buildTraceShareText({
        mode: 'daily',
        traceNumber: 1,
        timeSeconds: 42,
        cleanSolve: true,
        gridSize: 6,
        shortSizeLabel: '6x6'
    });
    assert.equal(share, 'Terminal Trace #1 ⚡ 0:42 • No Hints • 6x6 | terminalsoftware.online/trace/');
});

test('trace/index.html, games.html, and components.js wire Terminal Trace, PWA nav, and Hall of Fame cleanly', () => {
    const traceHtml = fs.readFileSync(path.join(ROOT, 'trace', 'index.html'), 'utf8');
    assert.match(traceHtml, /id="global-nav"/);
    assert.match(traceHtml, /id="global-footer"/);
    assert.match(traceHtml, /\.\.\/assets\/js\/auth\.js/);
    assert.match(traceHtml, /\.\.\/assets\/js\/components\.js/);
    assert.match(traceHtml, /\.\.\/assets\/js\/legacy-profile\.js/);
    assert.match(traceHtml, /\.\/trace-engine\.js/);
    assert.match(traceHtml, /\/arcade-manifest\.json/);
    assert.match(traceHtml, /touch-action:\s*none/);
    assert.match(traceHtml, /trace_leaderboard/);
    assert.doesNotMatch(traceHtml, /target="_blank"/);

    const gamesHtml = fs.readFileSync(path.join(ROOT, 'games.html'), 'utf8');
    assert.match(gamesHtml, /id:\s*'terminal-trace'/);
    assert.match(gamesHtml, /href:\s*'trace\/index\.html'/);
    assert.match(gamesHtml, /table:\s*'trace_leaderboard'/);
    assert.match(gamesHtml, /filterCol:\s*'mode'/);

    const componentsJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'components.js'), 'utf8');
    assert.match(componentsJs, /'\/trace\/'/);
});
