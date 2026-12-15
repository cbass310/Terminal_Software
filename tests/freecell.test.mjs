import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

const FreeCell = require(path.join(ROOT, 'freecell/freecell-engine.js'));
const CardEngine = require(path.join(ROOT, 'assets/js/card-engine.js'));

function c(rank, suit) {
    return { rank, suit, id: `${rank}${suit}` };
}

test('FreeCell deal distributes all 52 unique cards in 7,7,7,7,6,6,6,6 columns and daily seed is deterministic', () => {
    const seed = CardEngine.getDailySeed('freecell-test-2026-12-14');
    const deckA = CardEngine.createDeck('standard52', { seed });
    const deckB = CardEngine.createDeck('standard52', { seed });

    const stateA = FreeCell.createGameStateFromDeck(deckA, { mode: 'daily', seedLabel: '2026-12-14' });
    const stateB = FreeCell.createGameStateFromDeck(deckB, { mode: 'daily', seedLabel: '2026-12-14' });

    assert.deepEqual(
        stateA.tableau.map((col) => col.length),
        [7, 7, 7, 7, 6, 6, 6, 6],
        'Cols 1-4 must have 7 cards and Cols 5-8 must have 6 cards'
    );
    assert.deepEqual(stateA.freeCells, [null, null, null, null]);
    assert.deepEqual(stateA.foundations, [[], [], [], []]);

    const allIdsA = stateA.tableau.flat().map((card) => `${card.rank}${card.suit}`);
    const allIdsB = stateB.tableau.flat().map((card) => `${card.rank}${card.suit}`);
    assert.equal(allIdsA.length, 52);
    assert.equal(new Set(allIdsA).size, 52);
    assert.deepEqual(allIdsA, allIdsB, 'Daily seeded deal must be 100% deterministic');
});

test('getRankValue normalizes Aces to 1 (overriding Poker value 14) and getMaxSupermoveSize follows exact FreeCell formula', () => {
    const deck = CardEngine.createDeck('standard52', { seed: 42 });
    const ace = deck.find((card) => card.rank === 'A');
    assert.equal(ace.value, 14, 'CardEngine standard52 uses Poker Ace=14');
    assert.equal(FreeCell.getRankValue(ace), 1, 'FreeCellEngine must normalize Ace to 1');
    assert.equal(FreeCell.getRankValue(c('K', 'S')), 13);

    // Helper to build a minimal state with given empty free cells and empty tableau columns
    const makeCapState = (emptyFC, emptyTab) => ({
        freeCells: Array.from({ length: 4 }, (_, i) => (i < emptyFC ? null : c('K', 'S'))),
        tableau: Array.from({ length: 8 }, (_, i) => (i < emptyTab ? [] : [c('Q', 'H')]))
    });

    // 4 empty free cells, 0 empty tableau cols -> (1 + 4) * 2^0 = 5
    assert.equal(FreeCell.getMaxSupermoveSize(makeCapState(4, 0), false), 5);
    // 4 empty free cells, 2 empty tableau cols, moving to occupied col -> 5 * 2^2 = 20
    assert.equal(FreeCell.getMaxSupermoveSize(makeCapState(4, 2), false), 20);
    // 4 empty free cells, 2 empty tableau cols, moving INTO an empty col -> 5 * 2^(2-1) = 10
    assert.equal(FreeCell.getMaxSupermoveSize(makeCapState(4, 2), true), 10);
    // 0 empty free cells, 1 empty tableau col, moving INTO that empty col -> 1 * 2^0 = 1
    assert.equal(FreeCell.getMaxSupermoveSize(makeCapState(0, 1), true), 1);
    // 0 empty free cells, 0 empty tableau cols -> 1
    assert.equal(FreeCell.getMaxSupermoveSize(makeCapState(0, 0), false), 1);
});

test('Smart 1-Tap auto-move prioritizes Foundation > Matching Tableau > Empty Tableau > Open Free Cell and supports multi-card supermoves', () => {
    // 1. Foundation wins over matching tableau
    const state1 = {
        foundations: [[c('A', 'H')], [], [], []],
        freeCells: [null, null, null, null],
        tableau: [
            [c('2', 'H')],
            [c('3', 'S')],
            [], [], [], [], [], []
        ],
        score: 0,
        moves: 0,
        undoStack: []
    };
    const dest1 = FreeCell.findSmartDestination(state1, { zone: 'tableau', col: 0, cardIndex: 0 });
    assert.deepEqual(dest1, { zone: 'foundation', index: 0 });

    // 2. Multi-card valid sequence supermoves onto matching opposite-color card
    const state2 = {
        foundations: [[], [], [], []],
        freeCells: [null, null, null, null], // max supermove = 5
        tableau: [
            [c('K', 'S'), c('7', 'H'), c('6', 'C'), c('5', 'D')],
            [c('8', 'S')],
            [c('9', 'C')],
            [c('Q', 'H')],
            [c('J', 'C')],
            [c('10', 'D')],
            [c('4', 'S')],
            [c('3', 'H')]
        ],
        score: 0,
        moves: 0,
        undoStack: []
    };
    const dest2 = FreeCell.findSmartDestination(state2, { zone: 'tableau', col: 0, cardIndex: 1 });
    assert.deepEqual(dest2, { zone: 'tableau', col: 1 });

    // 3. When no foundation or matching tableau, prefers Empty Tableau over Free Cell
    const state3 = {
        foundations: [[], [], [], []],
        freeCells: [null, null, null, null],
        tableau: [
            [c('K', 'S'), c('9', 'H')],
            [],
            [c('2', 'C')],
            [c('3', 'C')],
            [c('4', 'C')],
            [c('5', 'C')],
            [c('6', 'C')],
            [c('7', 'C')]
        ],
        score: 0,
        moves: 0,
        undoStack: []
    };
    const dest3 = FreeCell.findSmartDestination(state3, { zone: 'tableau', col: 0, cardIndex: 1 });
    assert.deepEqual(dest3, { zone: 'tableau', col: 1 });

    // 4. When all tableau columns are occupied and none match, sends single top card to Open Free Cell
    const state4 = {
        foundations: [[], [], [], []],
        freeCells: [c('A', 'C'), null, null, null],
        tableau: [
            [c('K', 'S'), c('9', 'H')],
            [c('Q', 'D')],
            [c('2', 'C')],
            [c('3', 'C')],
            [c('4', 'C')],
            [c('5', 'C')],
            [c('6', 'C')],
            [c('7', 'C')]
        ],
        score: 0,
        moves: 0,
        undoStack: []
    };
    const dest4 = FreeCell.findSmartDestination(state4, { zone: 'tableau', col: 0, cardIndex: 1 });
    assert.deepEqual(dest4, { zone: 'freecell', index: 1 });
});

test('Safe Auto-Foundation, Auto-Complete detection, scoring (+15 / +5 / -1 Undo), Hint, and Rank Tiers work accurately', () => {
    const state = {
        foundations: [
            [c('A', 'S'), c('2', 'S')],
            [c('A', 'C'), c('2', 'C')],
            [c('A', 'H'), c('2', 'H')],
            [c('A', 'D')]
        ],
        freeCells: [c('3', 'H'), null, null, null],
        tableau: [
            [c('3', 'S')],
            [c('4', 'D'), c('3', 'C')],
            [], [], [], [], [], []
        ],
        score: 0,
        moves: 0,
        completed: false,
        undoStack: []
    };

    // 3H is red; black foundations (S & C) are both at 2 (>= 3 - 1) -> SAFE!
    assert.equal(FreeCell.isSafeForAutoFoundation(c('3', 'H'), state.foundations), true);
    // 3S is black; red foundations are H=2, D=1 (min=1 < 2) -> NOT safe yet!
    assert.equal(FreeCell.isSafeForAutoFoundation(c('3', 'S'), state.foundations), false);

    // Every tableau column is descending (col0: [3], col1: [4, 3]) -> auto-complete ready!
    assert.equal(FreeCell.canAutoComplete(state), true);

    // Best hint should prioritize a legal foundation move
    const hint = FreeCell.findBestHint(state);
    assert.ok(hint && hint.dest && hint.dest.zone === 'foundation');

    // Apply foundation move -> +15 points
    const moved = FreeCell.applyMove(
        state,
        { zone: 'freecell', index: 0 },
        { zone: 'foundation', index: 2 }
    );
    assert.equal(moved.ok, true);
    assert.equal(moved.scoreDelta, 15);
    assert.equal(state.score, 15);
    assert.equal(state.moves, 1);
    assert.equal(state.freeCells[0], null);
    assert.equal(state.foundations[2].length, 3);

    // Undo the foundation move -> restores state & clamps score >= 0
    const undone = FreeCell.undoMove(state);
    assert.equal(undone, true);
    assert.equal(state.freeCells[0].rank, '3');
    assert.equal(state.foundations[2].length, 2);
    assert.equal(state.score, 0);

    // Verify -1 undo penalty when previous score > 0
    state.score = 30;
    const moved2 = FreeCell.applyMove(state, { zone: 'freecell', index: 0 }, { zone: 'foundation', index: 2 });
    assert.equal(moved2.ok, true);
    assert.equal(state.score, 45);
    FreeCell.undoMove(state);
    assert.equal(state.score, 29, 'Undo must apply -1 score penalty to restored score');

    // Verify +5 helpful tableau move (freecell -> tableau)
    const tabMove = FreeCell.applyMove(state, { zone: 'freecell', index: 0 }, { zone: 'tableau', col: 2 });
    assert.equal(tabMove.ok, true);
    assert.equal(tabMove.scoreDelta, 5);
    assert.equal(state.score, 34);

    // Verify rank tiers & speed bonus
    assert.ok(FreeCell.calculateSpeedBonus(60) > FreeCell.calculateSpeedBonus(300));
    assert.equal(FreeCell.calculateSpeedBonus(999), 0);
    assert.equal(FreeCell.getFreeCellRankTier(1150).label, '[S] GRANDMASTER');
    assert.equal(FreeCell.getFreeCellRankTier(950).label, '[A] SHARK');
    assert.equal(FreeCell.getFreeCellRankTier(780).label, '[B] OPERATOR');
    assert.equal(FreeCell.getFreeCellRankTier(500).label, '[C] SOLVED');
    assert.equal(FreeCell.formatTimeMMSS(125), '02:05');
});

test('freecell/index.html, games.html, and components.js wire Terminal FreeCell cleanly with zero version numbers', () => {
    const fcHtml = fs.readFileSync(path.join(ROOT, 'freecell/index.html'), 'utf8');
    assert.ok(fcHtml.includes('id="global-nav"'));
    assert.ok(fcHtml.includes('id="global-footer"'));
    assert.ok(fcHtml.includes('../assets/js/card-engine.js'));
    assert.ok(fcHtml.includes('freecell-engine.js'));
    assert.ok(fcHtml.includes('../assets/js/auth.js'));
    assert.ok(fcHtml.includes('../assets/js/components.js'));
    assert.ok(fcHtml.includes('href="../games.html"'));
    assert.ok(fcHtml.includes('terminal_best_freecell'));
    assert.ok(fcHtml.includes('freecell_leaderboard'));
    assert.ok(fcHtml.includes('AUTO-COMPLETE'));
    assert.ok(fcHtml.includes('CLASSIC CRISP'));
    assert.ok(fcHtml.includes('EMERALD FELT'));
    assert.ok(fcHtml.includes('WINTER PINE'));
    assert.ok(fcHtml.includes('<link rel="manifest" href="/arcade-manifest.json">'));
    assert.ok(fcHtml.includes('/assets/icons/arcade-icon.png'));

    const visibleFcText = fcHtml
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ');
    assert.ok(!/\bv\d+\.\d+/i.test(visibleFcText), 'freecell/index.html must not contain version numbers');

    const gamesHtml = fs.readFileSync(path.join(ROOT, 'games.html'), 'utf8');
    assert.ok(gamesHtml.includes("id: 'terminal-freecell'"));
    assert.ok(gamesHtml.includes("href: 'freecell/index.html'"));
    assert.ok(gamesHtml.includes("bestStorageKey: 'terminal_best_freecell'"));
    assert.ok(gamesHtml.includes("table: 'freecell_leaderboard'"));
    assert.ok(gamesHtml.includes('id="arcade-live-engines-count"'));

    const componentsJs = fs.readFileSync(path.join(ROOT, 'assets/js/components.js'), 'utf8');
    const fcMatches = componentsJs.match(/\/freecell\//g) || [];
    assert.equal(fcMatches.length, 5, 'components.js must include /freecell/ in TERMINAL_GAME_SUBDIRS and all 4 path resolver arrays');
});
