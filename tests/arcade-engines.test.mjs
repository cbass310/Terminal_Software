import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const NeonBlocksEngine = require('../assets/js/neon-blocks-engine.js');
const QuantChessEngine = require('../assets/js/quant-chess-engine.js');
const NeonCheckersEngine = require('../assets/js/neon-checkers-engine.js');

// ============================================================================
// 1. NEON BLOCKS ENGINE TESTS
// ============================================================================
test('NeonBlocks: deterministic daily seed produces identical 7-bag sequences with all 7 pieces per bag', () => {
    const bagA = NeonBlocksEngine.createSevenBag('NEON_BLOCKS_DAILY::2026-12-10');
    const bagB = NeonBlocksEngine.createSevenBag('NEON_BLOCKS_DAILY::2026-12-10');
    const seqA = Array.from({ length: 14 }, () => bagA.next());
    const seqB = Array.from({ length: 14 }, () => bagB.next());
    assert.deepEqual(seqA, seqB);
    assert.equal(new Set(seqA.slice(0, 7)).size, 7);
    assert.equal(new Set(seqA.slice(7, 14)).size, 7);
});

test('NeonBlocks: hold swap works once per lock and resets after hard drop', () => {
    const state = NeonBlocksEngine.createGameState({ mode: 'daily', dateStr: '2026-12-10' });
    const firstType = state.active.type;
    assert.equal(NeonBlocksEngine.holdActivePiece(state), true);
    assert.equal(state.hold, firstType);
    // Cannot hold twice before locking
    assert.equal(NeonBlocksEngine.holdActivePiece(state), false);
    const dropRes = NeonBlocksEngine.hardDrop(state);
    assert.equal(dropRes.locked, true);
    assert.equal(state.canHold, true);
});

test('NeonBlocks: SRS wall kick allows rotating I/T pieces against the right wall', () => {
    const state = NeonBlocksEngine.createGameState({ mode: 'daily', dateStr: '2026-12-10' });
    state.active = { type: 'T', rotation: 1, x: 7, y: 5 };
    // Push right until colliding
    while (NeonBlocksEngine.movePiece(state, 1, 0)) {}
    const rotated = NeonBlocksEngine.rotatePiece(state, 1);
    assert.equal(rotated, true);
    assert.equal(state.active.rotation, 2);
});

test('NeonBlocks: Single/Double/Triple/Quad scoring, Back-to-Back 1.5x, Combo, and Level progression', () => {
    const state = NeonBlocksEngine.createGameState({ mode: 'marathon', startLevel: 1 });
    // Fill bottom 4 rows leaving col 0 empty for a vertical I-piece Quad
    for (let r = 16; r < 20; r++) {
        for (let c = 1; c < 10; c++) state.board[r][c] = 'T';
    }
    // Vertical I-piece (rotation 3 puts column at x+1)
    state.active = { type: 'I', rotation: 3, x: -1, y: 16 };
    const quad1 = NeonBlocksEngine.lockActivePiece(state);
    assert.equal(quad1.linesCleared, 4);
    assert.equal(quad1.isQuad, true);
    assert.equal(quad1.isBackToBack, false);
    assert.equal(quad1.pointsEarned, 800);
    assert.equal(state.backToBack, true);

    // Trigger immediate Back-to-Back Quad + Combo 1
    for (let r = 16; r < 20; r++) {
        for (let c = 1; c < 10; c++) state.board[r][c] = 'J';
    }
    state.active = { type: 'I', rotation: 3, x: -1, y: 16 };
    const quad2 = NeonBlocksEngine.lockActivePiece(state);
    assert.equal(quad2.linesCleared, 4);
    assert.equal(quad2.isBackToBack, true);
    assert.equal(quad2.combo, 1);
    // 800 * 1.5 * 1 + 50 * 1 * 1 = 1250
    assert.equal(quad2.pointsEarned, 1250);

    // Clear 2 more rows -> total 10 lines -> level 2
    for (let r = 18; r < 20; r++) {
        for (let c = 2; c < 10; c++) state.board[r][c] = 'S';
    }
    state.active = { type: 'O', rotation: 0, x: -1, y: 18 };
    const dbl = NeonBlocksEngine.lockActivePiece(state);
    assert.equal(dbl.linesCleared, 2);
    assert.equal(state.lines, 10);
    assert.equal(state.level, 2);
    assert.equal(dbl.levelUp, true);
});

// ============================================================================
// 2. QUANT CHESS ENGINE TESTS
// ============================================================================
test('QuantChess: initial position has exactly 20 legal moves for White', () => {
    const state = QuantChessEngine.createInitialState();
    const moves = QuantChessEngine.getLegalMoves(state);
    assert.equal(moves.length, 20);
});

test('QuantChess: Fool\'s Mate results in checkmate for Black', () => {
    let state = QuantChessEngine.createInitialState();
    const play = (fromAlg, toAlg) => {
        const from = QuantChessEngine.algebraicToSq(fromAlg);
        const to = QuantChessEngine.algebraicToSq(toAlg);
        const move = QuantChessEngine.getLegalMoves(state, from).find(m => m.to === to);
        assert.ok(move, `Expected legal move ${fromAlg}-${toAlg}`);
        state = QuantChessEngine.applyMove(state, move);
    };
    play('f2', 'f3');
    play('e7', 'e5');
    play('g2', 'g4');
    play('d8', 'h4');

    const status = QuantChessEngine.getGameStatus(state);
    assert.equal(status.status, 'checkmate');
    assert.equal(status.winner, 'b');
    assert.equal(state.moveLog[state.moveLog.length - 1].san, 'Qh4#');
});

test('QuantChess: Kingside Castling and En Passant work accurately', () => {
    // Test En Passant
    let state = QuantChessEngine.createInitialState();
    const play = (f, t) => {
        const m = QuantChessEngine.getLegalMoves(state, QuantChessEngine.algebraicToSq(f))
            .find(mv => mv.to === QuantChessEngine.algebraicToSq(t));
        assert.ok(m, `Expected move ${f}-${t}`);
        state = QuantChessEngine.applyMove(state, m);
    };
    play('e2', 'e4');
    play('a7', 'a6');
    play('e4', 'e5');
    play('d7', 'd5');
    const epMoves = QuantChessEngine.getLegalMoves(state, QuantChessEngine.algebraicToSq('e5'));
    const ep = epMoves.find(m => m.special === 'en_passant' && m.to === QuantChessEngine.algebraicToSq('d6'));
    assert.ok(ep, 'En passant capture e5xd6 must be legal');
    state = QuantChessEngine.applyMove(state, ep);
    assert.equal(state.board[QuantChessEngine.algebraicToSq('d5')], null);
    assert.equal(state.board[QuantChessEngine.algebraicToSq('d6')], 'wP');

    // Test Kingside Castling
    const castleState = QuantChessEngine.createInitialState();
    castleState.board[QuantChessEngine.algebraicToSq('f1')] = null;
    castleState.board[QuantChessEngine.algebraicToSq('g1')] = null;
    const castleMove = QuantChessEngine.getLegalMoves(castleState, QuantChessEngine.algebraicToSq('e1'))
        .find(m => m.special === 'castle_k');
    assert.ok(castleMove, 'Kingside castling must be available when f1/g1 clear');
    const afterCastle = QuantChessEngine.applyMove(castleState, castleMove);
    assert.equal(afterCastle.board[QuantChessEngine.algebraicToSq('g1')], 'wK');
    assert.equal(afterCastle.board[QuantChessEngine.algebraicToSq('f1')], 'wR');
});

test('QuantChess: Alpha-Beta AI selects valid legal moves at casual, tactical, and quant depths', () => {
    let state = QuantChessEngine.createInitialState();
    const e4 = QuantChessEngine.getLegalMoves(state, QuantChessEngine.algebraicToSq('e2'))
        .find(m => m.to === QuantChessEngine.algebraicToSq('e4'));
    state = QuantChessEngine.applyMove(state, e4);

    for (const diff of ['casual', 'tactical', 'quant']) {
        const aiMove = QuantChessEngine.chooseBestAIMove(state, diff);
        assert.ok(aiMove, `AI must return move at ${diff}`);
        const legal = QuantChessEngine.getLegalMoves(state);
        assert.ok(legal.some(m => m.from === aiMove.from && m.to === aiMove.to));
    }
});

// ============================================================================
// 3. NEON CHECKERS ENGINE TESTS
// ============================================================================
test('NeonCheckers: initial board has 12 player pieces, 12 AI pieces, and 7 opening moves', () => {
    const state = NeonCheckersEngine.createInitialState();
    const counts = NeonCheckersEngine.countPieces(state.board);
    assert.equal(counts.playerTotal, 12);
    assert.equal(counts.aiTotal, 12);
    const info = NeonCheckersEngine.getLegalMovesInfo(state);
    assert.equal(info.mustCapture, false);
    assert.equal(info.moves.length, 7);
});

test('NeonCheckers: enforces mandatory captures and locks multi-jump chains to the active piece', () => {
    const state = NeonCheckersEngine.createInitialState();
    state.board.fill(null);
    // Player man at (5,2), AI men at (4,3) and (2,5), plus another unrelated player man at (5,0)
    const startSq = NeonCheckersEngine.coordToSq(5, 2);
    const enemy1 = NeonCheckersEngine.coordToSq(4, 3);
    const land1 = NeonCheckersEngine.coordToSq(3, 4);
    const enemy2 = NeonCheckersEngine.coordToSq(2, 5);
    const land2 = NeonCheckersEngine.coordToSq(1, 6);
    state.board[startSq] = 'p';
    state.board[enemy1] = 'a';
    state.board[enemy2] = 'a';
    state.board[NeonCheckersEngine.coordToSq(5, 0)] = 'p';

    const info1 = NeonCheckersEngine.getLegalMovesInfo(state);
    assert.equal(info1.mustCapture, true);
    assert.equal(info1.moves.length, 1);
    assert.equal(info1.moves[0].from, startSq);
    assert.equal(info1.moves[0].to, land1);

    // Execute first jump -> must stay on player's turn with chainSq locked to land1
    const after1 = NeonCheckersEngine.applyMove(state, info1.moves[0]);
    assert.equal(after1.turn, 'p');
    assert.equal(after1.chainSq, land1);
    assert.equal(after1.playerCaptures, 1);

    // Second jump completes chain and hands turn to AI (or wins since AI has 0 pieces)
    const info2 = NeonCheckersEngine.getLegalMovesInfo(after1);
    assert.equal(info2.moves.length, 1);
    assert.equal(info2.moves[0].to, land2);
    const after2 = NeonCheckersEngine.applyMove(after1, info2.moves[0]);
    assert.equal(after2.chainSq, null);
    assert.equal(after2.playerCaptures, 2);
    assert.equal(NeonCheckersEngine.getGameStatus(after2).status, 'win');
});

test('NeonCheckers: crowning promotes man to King and AI chooses valid move across all difficulties', () => {
    const state = NeonCheckersEngine.createInitialState();
    state.board.fill(null);
    const from = NeonCheckersEngine.coordToSq(1, 2);
    const to = NeonCheckersEngine.coordToSq(0, 3);
    state.board[from] = 'p';
    state.board[NeonCheckersEngine.coordToSq(2, 5)] = 'a';

    const move = NeonCheckersEngine.getLegalMovesInfo(state).moves.find(m => m.to === to);
    const crowned = NeonCheckersEngine.applyMove(state, move);
    assert.equal(crowned.board[to], 'P');
    assert.equal(crowned.playerKingsCrowned, 1);
    assert.equal(crowned.turn, 'a');

    for (const diff of ['casual', 'sharp', 'brutal']) {
        const aiMove = NeonCheckersEngine.chooseBestAIMove(crowned, diff);
        assert.ok(aiMove, `Checkers AI must return legal move at ${diff}`);
    }
});
