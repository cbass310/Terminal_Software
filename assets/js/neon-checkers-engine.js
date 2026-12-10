/**
 * Neon Checkers — Pure 8x8 American Checkers & Alpha-Beta Minimax AI Engine
 * Zero-dependency Vanilla JS (Browser Global + Node CommonJS compatible)
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.NeonCheckersEngine = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // Board: 64 squares (r = sq >> 3, c = sq & 7). Dark playable squares: (r + c) % 2 === 1
    // Player ('p' man, 'P' king): starts rows 5..7, moves UP (dr = -1)
    // AI ('a' man, 'A' king): starts rows 0..2, moves DOWN (dr = +1)

    function isPlayableSquare(r, c) {
        return r >= 0 && r < 8 && c >= 0 && c < 8 && ((r + c) & 1) === 1;
    }

    function coordToSq(r, c) {
        return (r << 3) | c;
    }

    function sqToCoord(sq) {
        return { r: sq >> 3, c: sq & 7 };
    }

    function getOwner(piece) {
        if (!piece) return null;
        return piece === 'p' || piece === 'P' ? 'p' : 'a';
    }

    function isKing(piece) {
        return piece === 'P' || piece === 'A';
    }

    function createInitialBoard() {
        const board = new Array(64).fill(null);
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (!isPlayableSquare(r, c)) continue;
                if (r <= 2) board[coordToSq(r, c)] = 'a';
                else if (r >= 5) board[coordToSq(r, c)] = 'p';
            }
        }
        return board;
    }

    function createInitialState() {
        return {
            board: createInitialBoard(),
            turn: 'p',          // 'p' = Player (Cyan), 'a' = AI (Rose)
            chainSq: null,      // Locked square during active multi-jump chain
            playerCaptures: 0,
            aiCaptures: 0,
            playerKingsCrowned: 0,
            aiKingsCrowned: 0,
            movesPlayed: 0,
            quietMoves: 0,
            lastMove: null
        };
    }

    function cloneState(state) {
        return {
            board: state.board.slice(),
            turn: state.turn,
            chainSq: state.chainSq,
            playerCaptures: state.playerCaptures,
            aiCaptures: state.aiCaptures,
            playerKingsCrowned: state.playerKingsCrowned,
            aiKingsCrowned: state.aiKingsCrowned,
            movesPlayed: state.movesPlayed,
            quietMoves: state.quietMoves,
            lastMove: state.lastMove ? { ...state.lastMove } : null
        };
    }

    function getMoveDirs(piece) {
        if (piece === 'p') return [[-1, -1], [-1, 1]];
        if (piece === 'a') return [[1, -1], [1, 1]];
        // Kings move all 4 diagonals
        return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    }

    function getPieceCaptures(board, sq) {
        const piece = board[sq];
        if (!piece) return [];
        const owner = getOwner(piece);
        const enemy = owner === 'p' ? 'a' : 'p';
        const r = sq >> 3;
        const c = sq & 7;
        const dirs = getMoveDirs(piece);
        const captures = [];

        for (let i = 0; i < dirs.length; i++) {
            const mr = r + dirs[i][0];
            const mc = c + dirs[i][1];
            const lr = r + dirs[i][0] * 2;
            const lc = c + dirs[i][1] * 2;
            if (lr < 0 || lr > 7 || lc < 0 || lc > 7) continue;
            const midSq = coordToSq(mr, mc);
            const landSq = coordToSq(lr, lc);
            const midPiece = board[midSq];
            if (midPiece && getOwner(midPiece) === enemy && board[landSq] === null) {
                captures.push({
                    from: sq,
                    to: landSq,
                    capturedSq: midSq,
                    capturedPiece: midPiece,
                    isCapture: true
                });
            }
        }
        return captures;
    }

    function getPieceSimpleMoves(board, sq) {
        const piece = board[sq];
        if (!piece) return [];
        const r = sq >> 3;
        const c = sq & 7;
        const dirs = getMoveDirs(piece);
        const moves = [];

        for (let i = 0; i < dirs.length; i++) {
            const nr = r + dirs[i][0];
            const nc = c + dirs[i][1];
            if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
            const toSq = coordToSq(nr, nc);
            if (board[toSq] === null) {
                moves.push({
                    from: sq,
                    to: toSq,
                    capturedSq: null,
                    capturedPiece: null,
                    isCapture: false
                });
            }
        }
        return moves;
    }

    function getLegalMovesInfo(state) {
        const board = state.board;
        const side = state.turn;

        // If mid multi-jump chain, only jumps from chainSq are legal
        if (state.chainSq !== null) {
            const chainCaps = getPieceCaptures(board, state.chainSq);
            return {
                moves: chainCaps,
                mustCapture: chainCaps.length > 0,
                captureSources: chainCaps.length > 0 ? [state.chainSq] : []
            };
        }

        const allCaptures = [];
        const captureSourceSet = new Set();

        for (let sq = 0; sq < 64; sq++) {
            const piece = board[sq];
            if (!piece || getOwner(piece) !== side) continue;
            const caps = getPieceCaptures(board, sq);
            if (caps.length > 0) {
                captureSourceSet.add(sq);
                for (let i = 0; i < caps.length; i++) allCaptures.push(caps[i]);
            }
        }

        // Mandatory Capture Rule
        if (allCaptures.length > 0) {
            return {
                moves: allCaptures,
                mustCapture: true,
                captureSources: Array.from(captureSourceSet)
            };
        }

        const simpleMoves = [];
        for (let sq = 0; sq < 64; sq++) {
            const piece = board[sq];
            if (!piece || getOwner(piece) !== side) continue;
            const steps = getPieceSimpleMoves(board, sq);
            for (let i = 0; i < steps.length; i++) simpleMoves.push(steps[i]);
        }

        return {
            moves: simpleMoves,
            mustCapture: false,
            captureSources: []
        };
    }

    function applyMove(state, move) {
        const next = cloneState(state);
        const piece = next.board[move.from];
        const owner = getOwner(piece);
        const toRow = move.to >> 3;

        next.board[move.from] = null;
        let finalPiece = piece;
        let justCrowned = false;

        if (piece === 'p' && toRow === 0) {
            finalPiece = 'P';
            justCrowned = true;
            next.playerKingsCrowned += 1;
        } else if (piece === 'a' && toRow === 7) {
            finalPiece = 'A';
            justCrowned = true;
            next.aiKingsCrowned += 1;
        }

        next.board[move.to] = finalPiece;

        if (move.isCapture && move.capturedSq !== null) {
            next.board[move.capturedSq] = null;
            if (owner === 'p') next.playerCaptures += 1;
            else next.aiCaptures += 1;
            next.quietMoves = 0;
        } else if (piece === 'p' || piece === 'a') {
            next.quietMoves = 0;
        } else {
            next.quietMoves += 1;
        }

        next.movesPlayed += 1;
        next.lastMove = {
            from: move.from,
            to: move.to,
            isCapture: move.isCapture,
            capturedSq: move.capturedSq,
            justCrowned,
            owner
        };

        // Multi-jump check (American Checkers: crowning ends the jump chain immediately)
        if (move.isCapture && !justCrowned) {
            const followUp = getPieceCaptures(next.board, move.to);
            if (followUp.length > 0) {
                next.chainSq = move.to;
                next.turn = owner; // Same player continues jumping!
                return next;
            }
        }

        next.chainSq = null;
        next.turn = owner === 'p' ? 'a' : 'p';
        return next;
    }

    function countPieces(board) {
        let playerMen = 0, playerKings = 0, aiMen = 0, aiKings = 0;
        for (let i = 0; i < 64; i++) {
            const p = board[i];
            if (p === 'p') playerMen++;
            else if (p === 'P') playerKings++;
            else if (p === 'a') aiMen++;
            else if (p === 'A') aiKings++;
        }
        return {
            playerMen,
            playerKings,
            playerTotal: playerMen + playerKings,
            aiMen,
            aiKings,
            aiTotal: aiMen + aiKings
        };
    }

    function getGameStatus(state) {
        const counts = countPieces(state.board);
        if (counts.aiTotal === 0) {
            return { status: 'win', winner: 'p', reason: 'All AI pieces eliminated' };
        }
        if (counts.playerTotal === 0) {
            return { status: 'loss', winner: 'a', reason: 'All operator pieces eliminated' };
        }

        const legalInfo = getLegalMovesInfo(state);
        if (legalInfo.moves.length === 0) {
            const winner = state.turn === 'p' ? 'a' : 'p';
            return {
                status: winner === 'p' ? 'win' : 'loss',
                winner,
                reason: winner === 'p' ? 'AI has no legal moves' : 'No legal moves remaining'
            };
        }

        if (state.quietMoves >= 80) {
            return { status: 'draw', winner: null, reason: '40-Move King Draw' };
        }

        return { status: 'playing', winner: null, reason: '' };
    }

    // ========================================================================
    // AI ENGINE: MINIMAX WITH ALPHA-BETA PRUNING & MULTI-JUMP CHAINS
    // ========================================================================
    function evaluateBoard(state) {
        // Positive favors AI ('a'), Negative favors Player ('p')
        const board = state.board;
        let score = 0;
        let aiCount = 0;
        let pCount = 0;

        for (let sq = 0; sq < 64; sq++) {
            const p = board[sq];
            if (!p) continue;
            const r = sq >> 3;
            const c = sq & 7;
            const isCenter = c >= 2 && c <= 5 && r >= 2 && r <= 5;
            const isEdge = c === 0 || c === 7;

            if (p === 'a') {
                aiCount++;
                score += 100 + r * 7 + (isCenter ? 16 : 0) + (r === 0 ? 14 : 0) + (isEdge ? 4 : 0);
            } else if (p === 'A') {
                aiCount++;
                score += 185 + (isCenter ? 22 : 0) - (isEdge ? 6 : 0);
            } else if (p === 'p') {
                pCount++;
                score -= (100 + (7 - r) * 7 + (isCenter ? 16 : 0) + (r === 7 ? 14 : 0) + (isEdge ? 4 : 0));
            } else if (p === 'P') {
                pCount++;
                score -= (185 + (isCenter ? 22 : 0) - (isEdge ? 6 : 0));
            }
        }

        if (pCount === 0) return 50000;
        if (aiCount === 0) return -50000;

        // Bonus for available jump threats
        const caps = getLegalMovesInfo(state);
        if (caps.mustCapture) {
            score += state.turn === 'a' ? 25 : -25;
        }
        return score;
    }

    function minimax(state, depth, alpha, beta) {
        const status = getGameStatus(state);
        if (status.status === 'win') return -50000 - depth * 100;
        if (status.status === 'loss') return 50000 + depth * 100;
        if (status.status === 'draw') return 0;
        if (depth <= 0 && state.chainSq === null) {
            return evaluateBoard(state);
        }

        const legal = getLegalMovesInfo(state).moves;
        const maximizingAI = state.turn === 'a';

        if (maximizingAI) {
            let maxEval = -Infinity;
            for (let i = 0; i < legal.length; i++) {
                const child = applyMove(state, legal[i]);
                // Do not decrement depth while continuing a forced jump chain
                const nextDepth = child.chainSq !== null ? depth : depth - 1;
                const ev = minimax(child, nextDepth, alpha, beta);
                if (ev > maxEval) maxEval = ev;
                if (ev > alpha) alpha = ev;
                if (beta <= alpha) break;
            }
            return maxEval;
        } else {
            let minEval = Infinity;
            for (let i = 0; i < legal.length; i++) {
                const child = applyMove(state, legal[i]);
                const nextDepth = child.chainSq !== null ? depth : depth - 1;
                const ev = minimax(child, nextDepth, alpha, beta);
                if (ev < minEval) minEval = ev;
                if (ev < beta) beta = ev;
                if (beta <= alpha) break;
            }
            return minEval;
        }
    }

    function chooseBestAIMove(state, difficulty) {
        const diff = String(difficulty || 'sharp').toLowerCase();
        const depth = diff === 'casual' ? 2 : diff === 'brutal' ? 6 : 4;
        const legal = getLegalMovesInfo(state).moves;
        if (legal.length === 0) return null;
        if (legal.length === 1) return legal[0];

        const scored = [];
        let alpha = -Infinity;
        let beta = Infinity;

        for (let i = 0; i < legal.length; i++) {
            const m = legal[i];
            const child = applyMove(state, m);
            const nextDepth = child.chainSq !== null ? depth : depth - 1;
            const ev = minimax(child, nextDepth, alpha, beta);
            scored.push({ move: m, score: ev });
            if (ev > alpha) alpha = ev;
        }

        scored.sort((a, b) => b.score - a.score);

        if (diff === 'casual' && scored.length > 1) {
            const topScore = scored[0].score;
            const pool = scored.slice(0, 3).filter(s => Math.abs(s.score - topScore) <= 65);
            return (pool[Math.floor(Math.random() * pool.length)] || scored[0]).move;
        }

        const bestScore = scored[0].score;
        const tied = scored.filter(s => s.score === bestScore);
        return tied[Math.floor(Math.random() * tied.length)].move;
    }

    function calculateMatchScore({ won, difficulty, captures, kingsCrowned, piecesRemaining, winStreak }) {
        if (!won) return 0;
        const diff = String(difficulty || 'sharp').toLowerCase();
        const base = diff === 'brutal' ? 2400 : diff === 'sharp' ? 1300 : 600;
        const capBonus = (Number(captures) || 0) * 40;
        const kingBonus = (Number(kingsCrowned) || 0) * 120;
        const remBonus = (Number(piecesRemaining) || 0) * 35;
        const streakBonus = Math.min(10, Math.max(0, Number(winStreak) || 0)) * 100;
        return Math.round(base + capBonus + kingBonus + remBonus + streakBonus);
    }

    return {
        isPlayableSquare,
        coordToSq,
        sqToCoord,
        getOwner,
        isKing,
        createInitialBoard,
        createInitialState,
        cloneState,
        getPieceCaptures,
        getPieceSimpleMoves,
        getLegalMovesInfo,
        applyMove,
        countPieces,
        getGameStatus,
        evaluateBoard,
        chooseBestAIMove,
        calculateMatchScore
    };
});
