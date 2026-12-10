/**
 * Quant Chess — Pure 8x8 Chess Rules & Alpha-Beta Minimax AI Engine
 * Zero-dependency Vanilla JS (Browser Global + Node CommonJS compatible)
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.QuantChessEngine = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };
    const MATERIAL_POINTS = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };

    // Piece-Square Tables (White's perspective, index 0 = a8 ... index 63 = h1)
    const PST = {
        P: [
             0,  0,  0,  0,  0,  0,  0,  0,
            50, 50, 50, 50, 50, 50, 50, 50,
            10, 10, 20, 30, 30, 20, 10, 10,
             5,  5, 10, 27, 27, 10,  5,  5,
             0,  0,  0, 24, 24,  0,  0,  0,
             5, -5,-10,  0,  0,-10, -5,  5,
             5, 10, 10,-20,-20, 10, 10,  5,
             0,  0,  0,  0,  0,  0,  0,  0
        ],
        N: [
            -50,-40,-30,-30,-30,-30,-40,-50,
            -40,-20,  0,  0,  0,  0,-20,-40,
            -30,  0, 12, 16, 16, 12,  0,-30,
            -30,  5, 16, 22, 22, 16,  5,-30,
            -30,  0, 16, 22, 22, 16,  0,-30,
            -30,  5, 12, 16, 16, 12,  5,-30,
            -40,-20,  0,  5,  5,  0,-20,-40,
            -50,-40,-30,-30,-30,-30,-40,-50
        ],
        B: [
            -20,-10,-10,-10,-10,-10,-10,-20,
            -10,  0,  0,  0,  0,  0,  0,-10,
            -10,  0,  6, 12, 12,  6,  0,-10,
            -10,  6,  6, 12, 12,  6,  6,-10,
            -10,  0, 12, 12, 12, 12,  0,-10,
            -10, 10, 10, 10, 10, 10, 10,-10,
            -10,  6,  0,  0,  0,  0,  6,-10,
            -20,-10,-10,-10,-10,-10,-10,-20
        ],
        R: [
              0,  0,  0,  0,  0,  0,  0,  0,
              6, 12, 12, 12, 12, 12, 12,  6,
             -5,  0,  0,  0,  0,  0,  0, -5,
             -5,  0,  0,  0,  0,  0,  0, -5,
             -5,  0,  0,  0,  0,  0,  0, -5,
             -5,  0,  0,  0,  0,  0,  0, -5,
             -5,  0,  0,  0,  0,  0,  0, -5,
              0,  0,  2,  8,  8,  2,  0,  0
        ],
        Q: [
            -20,-10,-10, -5, -5,-10,-10,-20,
            -10,  0,  0,  0,  0,  0,  0,-10,
            -10,  0,  6,  6,  6,  6,  0,-10,
             -5,  0,  6,  6,  6,  6,  0, -5,
              0,  0,  6,  6,  6,  6,  0, -5,
            -10,  5,  6,  6,  6,  6,  0,-10,
            -10,  0,  5,  0,  0,  0,  0,-10,
            -20,-10,-10, -5, -5,-10,-10,-20
        ],
        K: [
            -30,-40,-40,-50,-50,-40,-40,-30,
            -30,-40,-40,-50,-50,-40,-40,-30,
            -30,-40,-40,-50,-50,-40,-40,-30,
            -30,-40,-40,-50,-50,-40,-40,-30,
            -20,-30,-30,-40,-40,-30,-30,-20,
            -10,-20,-20,-20,-20,-20,-20,-10,
             20, 20,  0,  0,  0,  0, 20, 20,
             20, 30, 10,  0,  0, 10, 30, 20
        ]
    };

    function sqToCoord(sq) {
        return { r: sq >> 3, c: sq & 7 };
    }

    function coordToSq(r, c) {
        return (r << 3) | c;
    }

    function sqToAlgebraic(sq) {
        const r = sq >> 3;
        const c = sq & 7;
        return FILES[c] + String(8 - r);
    }

    function algebraicToSq(str) {
        const c = FILES.indexOf(str[0]);
        const r = 8 - parseInt(str[1], 10);
        if (c < 0 || r < 0 || r > 7) return -1;
        return coordToSq(r, c);
    }

    function createInitialBoard() {
        const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
        const board = new Array(64).fill(null);
        for (let c = 0; c < 8; c++) {
            board[c] = 'b' + back[c];
            board[8 + c] = 'bP';
            board[48 + c] = 'wP';
            board[56 + c] = 'w' + back[c];
        }
        return board;
    }

    function createInitialState() {
        return {
            board: createInitialBoard(),
            turn: 'w',
            castling: { wK: true, wQ: true, bK: true, bQ: true },
            enPassant: null,
            halfMoveClock: 0,
            fullMoveNumber: 1,
            captured: { w: [], b: [] },
            moveLog: [],
            lastMove: null
        };
    }

    function cloneState(state) {
        return {
            board: state.board.slice(),
            turn: state.turn,
            castling: { ...state.castling },
            enPassant: state.enPassant,
            halfMoveClock: state.halfMoveClock,
            fullMoveNumber: state.fullMoveNumber,
            captured: {
                w: state.captured.w.slice(),
                b: state.captured.b.slice()
            },
            moveLog: state.moveLog.slice(),
            lastMove: state.lastMove ? { ...state.lastMove } : null
        };
    }

    function findKing(board, color) {
        const target = color + 'K';
        for (let i = 0; i < 64; i++) {
            if (board[i] === target) return i;
        }
        return -1;
    }

    function isSquareAttacked(board, sq, byColor) {
        const r = sq >> 3;
        const c = sq & 7;

        // Pawn attacks
        const pawnRow = byColor === 'w' ? r + 1 : r - 1;
        if (pawnRow >= 0 && pawnRow < 8) {
            if (c > 0 && board[coordToSq(pawnRow, c - 1)] === byColor + 'P') return true;
            if (c < 7 && board[coordToSq(pawnRow, c + 1)] === byColor + 'P') return true;
        }

        // Knight attacks
        const kOffsets = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
        for (let i = 0; i < 8; i++) {
            const nr = r + kOffsets[i][0];
            const nc = c + kOffsets[i][1];
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
                if (board[coordToSq(nr, nc)] === byColor + 'N') return true;
            }
        }

        // King attacks
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const nr = r + dr;
                const nc = c + dc;
                if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
                    if (board[coordToSq(nr, nc)] === byColor + 'K') return true;
                }
            }
        }

        // Diagonal sliders (Bishop / Queen)
        const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
        for (let d = 0; d < 4; d++) {
            let nr = r + diagDirs[d][0];
            let nc = c + diagDirs[d][1];
            while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
                const p = board[coordToSq(nr, nc)];
                if (p) {
                    if (p[0] === byColor && (p[1] === 'B' || p[1] === 'Q')) return true;
                    break;
                }
                nr += diagDirs[d][0];
                nc += diagDirs[d][1];
            }
        }

        // Orthogonal sliders (Rook / Queen)
        const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (let d = 0; d < 4; d++) {
            let nr = r + orthoDirs[d][0];
            let nc = c + orthoDirs[d][1];
            while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
                const p = board[coordToSq(nr, nc)];
                if (p) {
                    if (p[0] === byColor && (p[1] === 'R' || p[1] === 'Q')) return true;
                    break;
                }
                nr += orthoDirs[d][0];
                nc += orthoDirs[d][1];
            }
        }

        return false;
    }

    function isInCheck(board, color) {
        const kingSq = findKing(board, color);
        if (kingSq === -1) return false;
        const enemy = color === 'w' ? 'b' : 'w';
        return isSquareAttacked(board, kingSq, enemy);
    }

    function generatePseudoMoves(state, color) {
        const board = state.board;
        const enemy = color === 'w' ? 'b' : 'w';
        const moves = [];

        for (let sq = 0; sq < 64; sq++) {
            const piece = board[sq];
            if (!piece || piece[0] !== color) continue;

            const type = piece[1];
            const r = sq >> 3;
            const c = sq & 7;

            if (type === 'P') {
                const dir = color === 'w' ? -1 : 1;
                const startRow = color === 'w' ? 6 : 1;
                const promoRow = color === 'w' ? 0 : 7;
                const oneR = r + dir;

                if (oneR >= 0 && oneR < 8) {
                    const oneSq = coordToSq(oneR, c);
                    if (!board[oneSq]) {
                        if (oneR === promoRow) {
                            ['Q', 'R', 'B', 'N'].forEach(promo => {
                                moves.push({ from: sq, to: oneSq, piece, captured: null, promotion: promo, special: 'promotion' });
                            });
                        } else {
                            moves.push({ from: sq, to: oneSq, piece, captured: null, special: null });
                        }
                        if (r === startRow) {
                            const twoSq = coordToSq(r + dir * 2, c);
                            if (!board[twoSq]) {
                                moves.push({ from: sq, to: twoSq, piece, captured: null, special: 'double_pawn' });
                            }
                        }
                    }

                    // Diagonal captures & en passant
                    for (const dc of [-1, 1]) {
                        const nc = c + dc;
                        if (nc < 0 || nc > 7) continue;
                        const capSq = coordToSq(oneR, nc);
                        const target = board[capSq];
                        if (target && target[0] === enemy) {
                            if (oneR === promoRow) {
                                ['Q', 'R', 'B', 'N'].forEach(promo => {
                                    moves.push({ from: sq, to: capSq, piece, captured: target, promotion: promo, special: 'promotion' });
                                });
                            } else {
                                moves.push({ from: sq, to: capSq, piece, captured: target, special: null });
                            }
                        } else if (state.enPassant !== null && capSq === state.enPassant) {
                            const epCapturedSq = coordToSq(r, nc);
                            const epPiece = board[epCapturedSq];
                            if (epPiece === enemy + 'P') {
                                moves.push({ from: sq, to: capSq, piece, captured: epPiece, epCapturedSq, special: 'en_passant' });
                            }
                        }
                    }
                }
            } else if (type === 'N') {
                const kOffsets = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
                for (let i = 0; i < 8; i++) {
                    const nr = r + kOffsets[i][0];
                    const nc = c + kOffsets[i][1];
                    if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
                    const to = coordToSq(nr, nc);
                    const target = board[to];
                    if (!target || target[0] === enemy) {
                        moves.push({ from: sq, to, piece, captured: target || null, special: null });
                    }
                }
            } else if (type === 'B' || type === 'R' || type === 'Q') {
                const dirs = [];
                if (type === 'B' || type === 'Q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
                if (type === 'R' || type === 'Q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
                for (let d = 0; d < dirs.length; d++) {
                    let nr = r + dirs[d][0];
                    let nc = c + dirs[d][1];
                    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
                        const to = coordToSq(nr, nc);
                        const target = board[to];
                        if (!target) {
                            moves.push({ from: sq, to, piece, captured: null, special: null });
                        } else {
                            if (target[0] === enemy) {
                                moves.push({ from: sq, to, piece, captured: target, special: null });
                            }
                            break;
                        }
                        nr += dirs[d][0];
                        nc += dirs[d][1];
                    }
                }
            } else if (type === 'K') {
                for (let dr = -1; dr <= 1; dr++) {
                    for (let dc = -1; dc <= 1; dc++) {
                        if (dr === 0 && dc === 0) continue;
                        const nr = r + dr;
                        const nc = c + dc;
                        if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
                        const to = coordToSq(nr, nc);
                        const target = board[to];
                        if (!target || target[0] === enemy) {
                            moves.push({ from: sq, to, piece, captured: target || null, special: null });
                        }
                    }
                }

                // Castling
                if (color === 'w' && sq === 60 && !isSquareAttacked(board, 60, 'b')) {
                    if (state.castling.wK && board[63] === 'wR' && !board[61] && !board[62] &&
                        !isSquareAttacked(board, 61, 'b') && !isSquareAttacked(board, 62, 'b')) {
                        moves.push({ from: 60, to: 62, piece, captured: null, special: 'castle_k' });
                    }
                    if (state.castling.wQ && board[56] === 'wR' && !board[59] && !board[58] && !board[57] &&
                        !isSquareAttacked(board, 59, 'b') && !isSquareAttacked(board, 58, 'b')) {
                        moves.push({ from: 60, to: 58, piece, captured: null, special: 'castle_q' });
                    }
                } else if (color === 'b' && sq === 4 && !isSquareAttacked(board, 4, 'w')) {
                    if (state.castling.bK && board[7] === 'bR' && !board[5] && !board[6] &&
                        !isSquareAttacked(board, 5, 'w') && !isSquareAttacked(board, 6, 'w')) {
                        moves.push({ from: 4, to: 6, piece, captured: null, special: 'castle_k' });
                    }
                    if (state.castling.bQ && board[0] === 'bR' && !board[3] && !board[2] && !board[1] &&
                        !isSquareAttacked(board, 3, 'w') && !isSquareAttacked(board, 2, 'w')) {
                        moves.push({ from: 4, to: 2, piece, captured: null, special: 'castle_q' });
                    }
                }
            }
        }

        return moves;
    }

    function applyMoveFast(board, move) {
        const next = board.slice();
        next[move.from] = null;
        if (move.special === 'en_passant') {
            next[move.epCapturedSq] = null;
        }
        if (move.special === 'castle_k') {
            if (move.piece[0] === 'w') { next[63] = null; next[61] = 'wR'; }
            else { next[7] = null; next[5] = 'bR'; }
        } else if (move.special === 'castle_q') {
            if (move.piece[0] === 'w') { next[56] = null; next[59] = 'wR'; }
            else { next[0] = null; next[3] = 'bR'; }
        }
        next[move.to] = move.promotion ? move.piece[0] + move.promotion : move.piece;
        return next;
    }

    function getLegalMoves(state, fromSq) {
        const color = state.turn;
        const pseudo = generatePseudoMoves(state, color);
        const legal = [];
        for (let i = 0; i < pseudo.length; i++) {
            const m = pseudo[i];
            if (fromSq !== undefined && fromSq !== null && m.from !== fromSq) continue;
            const nextBoard = applyMoveFast(state.board, m);
            if (!isInCheck(nextBoard, color)) {
                legal.push(m);
            }
        }
        return legal;
    }

    function formatMoveSAN(prevState, move, nextState, nextStatus) {
        if (move.special === 'castle_k') return 'O-O' + (nextStatus.status === 'checkmate' ? '#' : nextStatus.status === 'check' ? '+' : '');
        if (move.special === 'castle_q') return 'O-O-O' + (nextStatus.status === 'checkmate' ? '#' : nextStatus.status === 'check' ? '+' : '');

        const type = move.piece[1];
        let san = '';
        if (type === 'P') {
            if (move.captured) san += FILES[move.from & 7] + 'x';
            san += sqToAlgebraic(move.to);
            if (move.promotion) san += '=' + move.promotion;
        } else {
            san += type;
            // Basic disambiguation if another piece of same type can move to same square
            const siblings = getLegalMoves(prevState).filter(m =>
                m.from !== move.from && m.to === move.to && m.piece === move.piece
            );
            if (siblings.length > 0) {
                const sameFile = siblings.some(m => (m.from & 7) === (move.from & 7));
                const sameRank = siblings.some(m => (m.from >> 3) === (move.from >> 3));
                if (!sameFile) san += FILES[move.from & 7];
                else if (!sameRank) san += String(8 - (move.from >> 3));
                else san += sqToAlgebraic(move.from);
            }
            if (move.captured) san += 'x';
            san += sqToAlgebraic(move.to);
        }

        if (nextStatus.status === 'checkmate') san += '#';
        else if (nextStatus.status === 'check') san += '+';
        return san;
    }

    function applyMove(state, move, skipSan) {
        const next = cloneState(state);
        const color = state.turn;
        const enemy = color === 'w' ? 'b' : 'w';

        next.board = applyMoveFast(state.board, move);

        // Update castling rights
        if (move.piece === 'wK') { next.castling.wK = false; next.castling.wQ = false; }
        if (move.piece === 'bK') { next.castling.bK = false; next.castling.bQ = false; }
        if (move.from === 56 || move.to === 56) next.castling.wQ = false;
        if (move.from === 63 || move.to === 63) next.castling.wK = false;
        if (move.from === 0 || move.to === 0) next.castling.bQ = false;
        if (move.from === 7 || move.to === 7) next.castling.bK = false;

        // En passant target
        if (move.special === 'double_pawn') {
            next.enPassant = (move.from + move.to) >> 1;
        } else {
            next.enPassant = null;
        }

        // Halfmove clock & captures
        if (move.captured) {
            next.captured[color].push(move.captured);
            next.halfMoveClock = 0;
        } else if (move.piece[1] === 'P') {
            next.halfMoveClock = 0;
        } else {
            next.halfMoveClock += 1;
        }

        if (color === 'b') {
            next.fullMoveNumber += 1;
        }

        next.turn = enemy;
        next.lastMove = {
            from: move.from,
            to: move.to,
            piece: move.piece,
            captured: move.captured || null,
            promotion: move.promotion || null,
            special: move.special || null
        };

        if (!skipSan) {
            const st = getGameStatus(next);
            const san = formatMoveSAN(state, move, next, st);
            next.moveLog.push({ color, san, from: move.from, to: move.to });
        }

        return next;
    }

    function isInsufficientMaterial(board) {
        const pieces = [];
        for (let i = 0; i < 64; i++) {
            const p = board[i];
            if (p && p[1] !== 'K') pieces.push({ piece: p, sq: i });
        }
        if (pieces.length === 0) return true;
        if (pieces.length === 1 && (pieces[0].piece[1] === 'N' || pieces[0].piece[1] === 'B')) return true;
        if (pieces.length === 2 && pieces[0].piece[1] === 'B' && pieces[1].piece[1] === 'B') {
            const c1 = ((pieces[0].sq >> 3) + (pieces[0].sq & 7)) % 2;
            const c2 = ((pieces[1].sq >> 3) + (pieces[1].sq & 7)) % 2;
            if (c1 === c2) return true;
        }
        return false;
    }

    function getGameStatus(state) {
        const color = state.turn;
        const inCheck = isInCheck(state.board, color);
        const kingSq = findKing(state.board, color);
        const legal = getLegalMoves(state);

        if (legal.length === 0) {
            if (inCheck) {
                return {
                    status: 'checkmate',
                    winner: color === 'w' ? 'b' : 'w',
                    reason: color === 'w' ? 'Checkmate — AI Wins' : 'Checkmate — Operator Wins',
                    inCheckSquare: kingSq
                };
            }
            return {
                status: 'stalemate',
                winner: null,
                reason: 'Stalemate — Draw',
                inCheckSquare: -1
            };
        }

        if (state.halfMoveClock >= 100) {
            return { status: 'draw', winner: null, reason: '50-Move Rule Draw', inCheckSquare: -1 };
        }
        if (isInsufficientMaterial(state.board)) {
            return { status: 'draw', winner: null, reason: 'Insufficient Material Draw', inCheckSquare: -1 };
        }

        return {
            status: inCheck ? 'check' : 'playing',
            winner: null,
            reason: inCheck ? 'Check' : '',
            inCheckSquare: inCheck ? kingSq : -1
        };
    }

    function getMaterialSummary(board) {
        let white = 0;
        let black = 0;
        for (let i = 0; i < 64; i++) {
            const p = board[i];
            if (!p) continue;
            const pts = MATERIAL_POINTS[p[1]] || 0;
            if (p[0] === 'w') white += pts;
            else black += pts;
        }
        return { white, black, advantage: white - black };
    }

    // ========================================================================
    // AI ENGINE: MINIMAX WITH ALPHA-BETA PRUNING & POSITIONAL TABLES
    // ========================================================================
    function evaluateBoard(board) {
        // Positive favors Black (AI), Negative favors White (Player)
        let score = 0;
        for (let sq = 0; sq < 64; sq++) {
            const p = board[sq];
            if (!p) continue;
            const color = p[0];
            const type = p[1];
            const base = PIECE_VALUES[type] || 0;
            const table = PST[type];
            if (color === 'w') {
                const pos = table ? table[sq] : 0;
                score -= (base + pos);
            } else {
                const flippedSq = ((7 - (sq >> 3)) << 3) | (sq & 7);
                const pos = table ? table[flippedSq] : 0;
                score += (base + pos);
            }
        }
        return score;
    }

    function orderMoves(moves) {
        return moves.slice().sort((a, b) => {
            const scoreA = (a.captured ? (PIECE_VALUES[a.captured[1]] * 10 - PIECE_VALUES[a.piece[1]]) : 0) + (a.promotion ? 800 : 0);
            const scoreB = (b.captured ? (PIECE_VALUES[b.captured[1]] * 10 - PIECE_VALUES[b.piece[1]]) : 0) + (b.promotion ? 800 : 0);
            return scoreB - scoreA;
        });
    }

    function minimax(state, depth, alpha, beta, maximizingBlack) {
        const legal = getLegalMoves(state);
        if (legal.length === 0) {
            if (isInCheck(state.board, state.turn)) {
                // Checkmate: prefer faster mates
                return maximizingBlack ? (-90000 - depth * 100) : (90000 + depth * 100);
            }
            return 0; // Stalemate
        }
        if (depth <= 0) {
            return evaluateBoard(state.board);
        }

        const ordered = orderMoves(legal);

        if (maximizingBlack) {
            let maxEval = -Infinity;
            for (let i = 0; i < ordered.length; i++) {
                const child = applyMove(state, ordered[i], true);
                const ev = minimax(child, depth - 1, alpha, beta, false);
                if (ev > maxEval) maxEval = ev;
                if (ev > alpha) alpha = ev;
                if (beta <= alpha) break;
            }
            return maxEval;
        } else {
            let minEval = Infinity;
            for (let i = 0; i < ordered.length; i++) {
                const child = applyMove(state, ordered[i], true);
                const ev = minimax(child, depth - 1, alpha, beta, true);
                if (ev < minEval) minEval = ev;
                if (ev < beta) beta = ev;
                if (beta <= alpha) break;
            }
            return minEval;
        }
    }

    function chooseBestAIMove(state, difficulty) {
        const diff = String(difficulty || 'tactical').toLowerCase();
        const depth = diff === 'casual' ? 1 : diff === 'quant' ? 3 : 2;
        const legal = orderMoves(getLegalMoves(state));
        if (legal.length === 0) return null;

        const maximizingBlack = state.turn === 'b';
        const scored = [];
        let alpha = -Infinity;
        let beta = Infinity;

        for (let i = 0; i < legal.length; i++) {
            const m = legal[i];
            const child = applyMove(state, m, true);
            const ev = minimax(child, depth - 1, alpha, beta, !maximizingBlack);
            scored.push({ move: m, score: ev });
            if (maximizingBlack) {
                if (ev > alpha) alpha = ev;
            } else {
                if (ev < beta) beta = ev;
            }
        }

        scored.sort((a, b) => maximizingBlack ? (b.score - a.score) : (a.score - b.score));

        if (diff === 'casual' && scored.length > 1) {
            // Slight randomness among top 3 reasonable moves for approachable play
            const poolSize = Math.min(3, scored.length);
            const topScore = scored[0].score;
            const candidates = scored.slice(0, poolSize).filter(s => Math.abs(s.score - topScore) <= 180);
            const pick = candidates[Math.floor(Math.random() * candidates.length)] || scored[0];
            return pick.move;
        }

        // Break exact ties with slight variety
        const bestScore = scored[0].score;
        const tied = scored.filter(s => s.score === bestScore);
        return tied[Math.floor(Math.random() * tied.length)].move;
    }

    function calculateMatchScore({ won, difficulty, materialAdvantage, moves }) {
        if (!won) return 0;
        const diff = String(difficulty || 'tactical').toLowerCase();
        const base = diff === 'quant' ? 2800 : diff === 'tactical' ? 1600 : 800;
        const matBonus = Math.max(0, Number(materialAdvantage) || 0) * 45;
        const efficiencyBonus = Math.max(0, (60 - Math.max(1, Number(moves) || 30)) * 18);
        return Math.round(base + matBonus + efficiencyBonus);
    }

    return {
        FILES,
        PIECE_VALUES,
        MATERIAL_POINTS,
        sqToCoord,
        coordToSq,
        sqToAlgebraic,
        algebraicToSq,
        createInitialBoard,
        createInitialState,
        cloneState,
        findKing,
        isSquareAttacked,
        isInCheck,
        getLegalMoves,
        applyMove,
        getGameStatus,
        getMaterialSummary,
        evaluateBoard,
        chooseBestAIMove,
        calculateMatchScore
    };
});
