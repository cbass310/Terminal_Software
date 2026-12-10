/**
 * Neon Blocks — Pure Falling-Block Matrix Engine
 * Zero-dependency Vanilla JS (Browser Global + Node CommonJS compatible)
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.NeonBlocksEngine = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const COLS = 10;
    const ROWS = 20;

    // 7 distinct cyberpunk tetrominoes with 4 SRS-aligned rotation matrices each
    const PIECE_TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

    const PIECE_STYLES = {
        I: { fill: '#06b6d4', glow: 'rgba(6, 182, 212, 0.7)', border: '#67e8f9', dark: '#0e7490' },
        O: { fill: '#f59e0b', glow: 'rgba(245, 158, 11, 0.7)', border: '#fde68a', dark: '#b45309' },
        T: { fill: '#a855f7', glow: 'rgba(168, 85, 247, 0.7)', border: '#d8b4fe', dark: '#7e22ce' },
        S: { fill: '#39ff14', glow: 'rgba(57, 255, 20, 0.7)', border: '#bbf7d0', dark: '#15803d' },
        Z: { fill: '#f43f5e', glow: 'rgba(244, 63, 94, 0.7)', border: '#fda4af', dark: '#be123c' },
        J: { fill: '#38bdf8', glow: 'rgba(56, 189, 248, 0.7)', border: '#bae6fd', dark: '#0369a1' },
        L: { fill: '#fb923c', glow: 'rgba(251, 146, 60, 0.7)', border: '#fed7aa', dark: '#c2410c' }
    };

    // Coordinate offsets [x, y] for each rotation state (0, 1, 2, 3)
    const SHAPES = {
        I: [
            [[0, 1], [1, 1], [2, 1], [3, 1]],
            [[2, 0], [2, 1], [2, 2], [2, 3]],
            [[0, 2], [1, 2], [2, 2], [3, 2]],
            [[1, 0], [1, 1], [1, 2], [1, 3]]
        ],
        O: [
            [[1, 0], [2, 0], [1, 1], [2, 1]],
            [[1, 0], [2, 0], [1, 1], [2, 1]],
            [[1, 0], [2, 0], [1, 1], [2, 1]],
            [[1, 0], [2, 0], [1, 1], [2, 1]]
        ],
        T: [
            [[1, 0], [0, 1], [1, 1], [2, 1]],
            [[1, 0], [1, 1], [2, 1], [1, 2]],
            [[0, 1], [1, 1], [2, 1], [1, 2]],
            [[1, 0], [0, 1], [1, 1], [1, 2]]
        ],
        S: [
            [[1, 0], [2, 0], [0, 1], [1, 1]],
            [[1, 0], [1, 1], [2, 1], [2, 2]],
            [[1, 1], [2, 1], [0, 2], [1, 2]],
            [[0, 0], [0, 1], [1, 1], [1, 2]]
        ],
        Z: [
            [[0, 0], [1, 0], [1, 1], [2, 1]],
            [[2, 0], [1, 1], [2, 1], [1, 2]],
            [[0, 1], [1, 1], [1, 2], [2, 2]],
            [[1, 0], [0, 1], [1, 1], [0, 2]]
        ],
        J: [
            [[0, 0], [0, 1], [1, 1], [2, 1]],
            [[1, 0], [2, 0], [1, 1], [1, 2]],
            [[0, 1], [1, 1], [2, 1], [2, 2]],
            [[1, 0], [1, 1], [0, 2], [1, 2]]
        ],
        L: [
            [[2, 0], [0, 1], [1, 1], [2, 1]],
            [[1, 0], [1, 1], [1, 2], [2, 2]],
            [[0, 1], [1, 1], [2, 1], [0, 2]],
            [[0, 0], [1, 0], [1, 1], [1, 2]]
        ]
    };

    // Standard SRS wall kick tables (dx, dy where +y is DOWN)
    const JLSTZ_KICKS = {
        '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
        '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
        '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
        '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
        '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
        '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
        '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
        '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]]
    };

    const I_KICKS = {
        '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
        '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
        '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
        '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
        '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
        '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
        '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
        '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]]
    };

    const LINE_BASE_SCORES = [0, 100, 300, 500, 800];

    function getTodayDateStr(dateObj) {
        const d = dateObj || new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    function hashSeed(str) {
        let h = 2166136261 >>> 0;
        const s = String(str || 'NEON_BLOCKS');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    function createPRNG(seedStr) {
        let a = hashSeed(seedStr) || 0x6d2b79f5;
        return function nextFloat() {
            a |= 0;
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function createSevenBag(seedStr) {
        const rng = createPRNG(seedStr);
        const queue = [];

        function refill() {
            const bag = PIECE_TYPES.slice();
            for (let i = bag.length - 1; i > 0; i--) {
                const j = Math.floor(rng() * (i + 1));
                const tmp = bag[i];
                bag[i] = bag[j];
                bag[j] = tmp;
            }
            for (let i = 0; i < bag.length; i++) {
                queue.push(bag[i]);
            }
        }

        refill();
        refill();

        return {
            next() {
                if (queue.length < 7) refill();
                return queue.shift();
            },
            peek(count) {
                while (queue.length < count) refill();
                return queue.slice(0, count);
            }
        };
    }

    function createEmptyBoard() {
        return Array.from({ length: ROWS }, () => new Array(COLS).fill(null));
    }

    function getCells(type, rotation, x, y) {
        const shape = SHAPES[type][((rotation % 4) + 4) % 4];
        return shape.map(([dx, dy]) => [x + dx, y + dy]);
    }

    function collides(board, type, rotation, x, y) {
        const cells = getCells(type, rotation, x, y);
        for (let i = 0; i < cells.length; i++) {
            const cx = cells[i][0];
            const cy = cells[i][1];
            if (cx < 0 || cx >= COLS || cy >= ROWS) return true;
            if (cy >= 0 && board[cy][cx] !== null) return true;
        }
        return false;
    }

    function getDropIntervalMs(level) {
        const lvl = Math.max(1, Number(level) || 1);
        return Math.max(65, Math.round(800 * Math.pow(0.84, lvl - 1)));
    }

    function spawnPiece(state, forcedType) {
        const type = forcedType || state.bag.next();
        const piece = {
            type,
            rotation: 0,
            x: 3,
            y: type === 'I' ? -1 : 0
        };
        state.active = piece;
        state.canHold = forcedType ? false : true;
        state.lockTimerMs = 0;

        if (collides(state.board, piece.type, piece.rotation, piece.x, piece.y)) {
            // Try one row higher before declaring top-out
            if (!collides(state.board, piece.type, piece.rotation, piece.x, piece.y - 1)) {
                piece.y -= 1;
            } else {
                state.gameOver = true;
                return false;
            }
        }
        return true;
    }

    function createGameState(options) {
        const opts = options || {};
        const mode = opts.mode === 'daily' ? 'daily' : 'marathon';
        const today = opts.dateStr || getTodayDateStr();
        const seedStr = opts.seedStr || (mode === 'daily'
            ? `NEON_BLOCKS_DAILY::${today}`
            : `NEON_BLOCKS_MARATHON::${Date.now()}::${Math.random()}`);
        const bag = createSevenBag(seedStr);

        const state = {
            mode,
            seedStr,
            dateStr: today,
            board: createEmptyBoard(),
            bag,
            active: null,
            hold: null,
            canHold: true,
            score: 0,
            lines: 0,
            level: Math.max(1, opts.startLevel || 1),
            combo: -1,
            backToBack: false,
            piecesLocked: 0,
            quadsCleared: 0,
            lockTimerMs: 0,
            gameOver: false,
            lastActionLabel: ''
        };

        spawnPiece(state);
        return state;
    }

    function getGhostY(state) {
        if (!state || !state.active) return 0;
        const p = state.active;
        let gy = p.y;
        while (!collides(state.board, p.type, p.rotation, p.x, gy + 1)) {
            gy++;
        }
        return gy;
    }

    function movePiece(state, dx, dy, isSoftDrop) {
        if (!state || state.gameOver || !state.active) return false;
        const p = state.active;
        if (!collides(state.board, p.type, p.rotation, p.x + dx, p.y + dy)) {
            p.x += dx;
            p.y += dy;
            if (isSoftDrop && dy > 0) {
                state.score += dy;
            }
            if (dy > 0) {
                state.lockTimerMs = 0;
            }
            return true;
        }
        return false;
    }

    function rotatePiece(state, dir) {
        if (!state || state.gameOver || !state.active) return false;
        const p = state.active;
        const fromRot = p.rotation;
        const toRot = (((fromRot + dir) % 4) + 4) % 4;

        if (p.type === 'O') {
            p.rotation = toRot;
            return true;
        }

        const key = `${fromRot}>${toRot}`;
        const kickTable = p.type === 'I' ? I_KICKS : JLSTZ_KICKS;
        const kicks = kickTable[key] || [[0, 0]];

        for (let i = 0; i < kicks.length; i++) {
            const kx = kicks[i][0];
            const ky = kicks[i][1];
            if (!collides(state.board, p.type, toRot, p.x + kx, p.y + ky)) {
                p.x += kx;
                p.y += ky;
                p.rotation = toRot;
                return true;
            }
        }
        return false;
    }

    function holdActivePiece(state) {
        if (!state || state.gameOver || !state.active || !state.canHold) return false;
        const currentType = state.active.type;
        if (state.hold === null) {
            state.hold = currentType;
            spawnPiece(state);
            state.canHold = false;
        } else {
            const swappedType = state.hold;
            state.hold = currentType;
            spawnPiece(state, swappedType);
            state.canHold = false;
        }
        return true;
    }

    function lockActivePiece(state) {
        if (!state || state.gameOver || !state.active) {
            return { locked: false, clearedRows: [], linesCleared: 0, pointsEarned: 0, gameOver: true };
        }

        const p = state.active;
        const cells = getCells(p.type, p.rotation, p.x, p.y);
        const lockedCells = [];
        let toppedOut = false;

        for (let i = 0; i < cells.length; i++) {
            const cx = cells[i][0];
            const cy = cells[i][1];
            if (cy < 0) {
                toppedOut = true;
            } else if (cy < ROWS && cx >= 0 && cx < COLS) {
                state.board[cy][cx] = p.type;
                lockedCells.push({ x: cx, y: cy, type: p.type });
            }
        }

        state.piecesLocked += 1;

        // Detect full rows
        const clearedRows = [];
        for (let r = 0; r < ROWS; r++) {
            let full = true;
            for (let c = 0; c < COLS; c++) {
                if (state.board[r][c] === null) {
                    full = false;
                    break;
                }
            }
            if (full) clearedRows.push(r);
        }

        const linesCleared = clearedRows.length;
        let pointsEarned = 0;
        let isQuad = false;
        let isBackToBack = false;
        let levelUp = false;
        let actionLabel = '';

        if (linesCleared > 0) {
            // Remove cleared rows and prepend empty rows
            const kept = [];
            const clearedSet = new Set(clearedRows);
            for (let r = 0; r < ROWS; r++) {
                if (!clearedSet.has(r)) kept.push(state.board[r]);
            }
            while (kept.length < ROWS) {
                kept.unshift(new Array(COLS).fill(null));
            }
            state.board = kept;

            state.combo += 1;
            const base = LINE_BASE_SCORES[linesCleared] || 800;
            let mult = 1;

            if (linesCleared === 4) {
                isQuad = true;
                state.quadsCleared += 1;
                if (state.backToBack) {
                    isBackToBack = true;
                    mult = 1.5;
                }
                state.backToBack = true;
            } else {
                state.backToBack = false;
            }

            const linePoints = Math.round(base * mult * state.level);
            const comboPoints = state.combo > 0 ? 50 * state.combo * state.level : 0;
            pointsEarned = linePoints + comboPoints;
            state.score += pointsEarned;

            const prevLevel = state.level;
            state.lines += linesCleared;
            state.level = Math.max(prevLevel, Math.floor(state.lines / 10) + 1);
            levelUp = state.level > prevLevel;

            const names = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'MATRIX QUAD'];
            actionLabel = (isBackToBack ? 'B2B ' : '') + (names[linesCleared] || 'CLEAR');
            if (state.combo > 0) actionLabel += ` • ${state.combo + 1}x COMBO`;
            state.lastActionLabel = actionLabel;
        } else {
            state.combo = -1;
            state.lastActionLabel = '';
        }

        if (toppedOut) {
            state.gameOver = true;
        } else {
            spawnPiece(state);
        }

        return {
            locked: true,
            lockedCells,
            clearedRows,
            linesCleared,
            pointsEarned,
            isQuad,
            isBackToBack,
            combo: state.combo,
            levelUp,
            actionLabel,
            gameOver: state.gameOver
        };
    }

    function hardDrop(state) {
        if (!state || state.gameOver || !state.active) return null;
        const gy = getGhostY(state);
        const dist = Math.max(0, gy - state.active.y);
        state.active.y = gy;
        state.score += dist * 2;
        const result = lockActivePiece(state);
        result.dropDistance = dist;
        return result;
    }

    function isGrounded(state) {
        if (!state || !state.active) return false;
        const p = state.active;
        return collides(state.board, p.type, p.rotation, p.x, p.y + 1);
    }

    return {
        COLS,
        ROWS,
        PIECE_TYPES,
        PIECE_STYLES,
        SHAPES,
        LINE_BASE_SCORES,
        getTodayDateStr,
        hashSeed,
        createPRNG,
        createSevenBag,
        createEmptyBoard,
        getCells,
        collides,
        getDropIntervalMs,
        createGameState,
        getGhostY,
        movePiece,
        rotatePiece,
        holdActivePiece,
        lockActivePiece,
        hardDrop,
        isGrounded
    };
});
