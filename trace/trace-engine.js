// Terminal Trace — Pure Deterministic Hamiltonian Path & Backbite Engine
// Shared by /trace/index.html (browser) and Node unit tests.

(function (root) {
    'use strict';

    const TRACE_EPOCH_UTC = '2026-12-23';

    const DIFFICULTY_MODES = {
        5: { gridSize: 5, label: '5×5 QUICK', shortLabel: '5x5', minNodes: 7, maxNodes: 8, minWalls: 0, maxWalls: 0 },
        6: { gridSize: 6, label: '6×6 STANDARD', shortLabel: '6x6', minNodes: 9, maxNodes: 10, minWalls: 3, maxWalls: 5 },
        7: { gridSize: 7, label: '7×7 PRO', shortLabel: '7x7', minNodes: 11, maxNodes: 13, minWalls: 4, maxWalls: 6 }
    };

    function getUtcDateStr(dateInput) {
        const d = dateInput instanceof Date && !Number.isNaN(dateInput.getTime())
            ? dateInput
            : new Date();
        return d.toISOString().slice(0, 10);
    }

    function getTraceNumberForDate(dateStr) {
        const clean = String(dateStr || getUtcDateStr()).slice(0, 10);
        const epochMs = Date.parse(`${TRACE_EPOCH_UTC}T00:00:00Z`);
        const targetMs = Date.parse(`${clean}T00:00:00Z`);
        if (!Number.isFinite(epochMs) || !Number.isFinite(targetMs)) return 1;
        const diffDays = Math.floor((targetMs - epochMs) / 86400000);
        return Math.max(1, diffDays + 1);
    }

    function hashStringFNV1a(str) {
        const s = String(str || '');
        let h = 0x811c9dc5;
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 0x01000193);
        }
        return h >>> 0;
    }

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function edgeKey(a, b) {
        return a < b ? `${a}-${b}` : `${b}-${a}`;
    }

    function areAdjacentCells(a, b, gridSize) {
        if (a < 0 || b < 0 || a >= gridSize * gridSize || b >= gridSize * gridSize || a === b) return false;
        const ar = Math.floor(a / gridSize);
        const ac = a % gridSize;
        const br = Math.floor(b / gridSize);
        const bc = b % gridSize;
        return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
    }

    function getOrthogonalNeighbors(cell, gridSize) {
        const r = Math.floor(cell / gridSize);
        const c = cell % gridSize;
        const out = [];
        if (r > 0) out.push((r - 1) * gridSize + c);
        if (r < gridSize - 1) out.push((r + 1) * gridSize + c);
        if (c > 0) out.push(r * gridSize + (c - 1));
        if (c < gridSize - 1) out.push(r * gridSize + (c + 1));
        return out;
    }

    function generateHamiltonianPathBackbite(gridSize, rng) {
        const total = gridSize * gridSize;
        const path = new Array(total);
        const posOfCell = new Array(total);

        // Start with serpentine Hamiltonian path across N×N
        let idx = 0;
        for (let r = 0; r < gridSize; r++) {
            if (r % 2 === 0) {
                for (let c = 0; c < gridSize; c++) {
                    const cell = r * gridSize + c;
                    path[idx] = cell;
                    posOfCell[cell] = idx;
                    idx++;
                }
            } else {
                for (let c = gridSize - 1; c >= 0; c--) {
                    const cell = r * gridSize + c;
                    path[idx] = cell;
                    posOfCell[cell] = idx;
                    idx++;
                }
            }
        }

        const iterations = 20 * gridSize * gridSize * gridSize;
        for (let step = 0; step < iterations; step++) {
            const fromHead = rng() < 0.5;
            const tipCell = fromHead ? path[0] : path[total - 1];
            const adj = getOrthogonalNeighbors(tipCell, gridSize);

            // Filter out the immediate neighbor along the path
            const candidates = [];
            const forbiddenCell = fromHead ? path[1] : path[total - 2];
            for (let i = 0; i < adj.length; i++) {
                if (adj[i] !== forbiddenCell) {
                    candidates.push(adj[i]);
                }
            }
            if (candidates.length === 0) continue;

            const chosenNb = candidates[Math.floor(rng() * candidates.length)];
            const k = posOfCell[chosenNb];

            if (fromHead) {
                // Reverse prefix path[0 .. k - 1]
                let left = 0;
                let right = k - 1;
                while (left < right) {
                    const tmp = path[left];
                    path[left] = path[right];
                    path[right] = tmp;
                    posOfCell[path[left]] = left;
                    posOfCell[path[right]] = right;
                    left++;
                    right--;
                }
            } else {
                // Reverse suffix path[k + 1 .. total - 1]
                let left = k + 1;
                let right = total - 1;
                while (left < right) {
                    const tmp = path[left];
                    path[left] = path[right];
                    path[right] = tmp;
                    posOfCell[path[left]] = left;
                    posOfCell[path[right]] = right;
                    left++;
                    right--;
                }
            }
        }

        // 50% chance to flip direction so start isn't biased to one endpoint
        if (rng() < 0.5) {
            path.reverse();
        }

        return path;
    }

    function placeWaypointsAlongPath(path, cfg, rng) {
        const total = path.length;
        const countSpan = cfg.maxNodes - cfg.minNodes + 1;
        const nodeCount = cfg.minNodes + Math.floor(rng() * countSpan);

        const pathIndices = [0];
        const innerCount = nodeCount - 2;
        const usableEnd = total - 2;

        for (let i = 1; i <= innerCount; i++) {
            const ideal = Math.round((i * (total - 1)) / (nodeCount - 1));
            const jitter = rng() < 0.34 ? -1 : rng() < 0.68 ? 1 : 0;
            const prevIdx = pathIndices[pathIndices.length - 1];
            const remainingInner = innerCount - i;
            const minAllowed = prevIdx + 2;
            const maxAllowed = usableEnd - remainingInner * 2;
            let chosen = ideal + jitter;
            if (chosen < minAllowed) chosen = minAllowed;
            if (chosen > maxAllowed) chosen = maxAllowed;
            pathIndices.push(chosen);
        }
        pathIndices.push(total - 1);

        const waypoints = {};
        const waypointList = [];
        for (let i = 0; i < pathIndices.length; i++) {
            const num = i + 1;
            const pathIdx = pathIndices[i];
            const cell = path[pathIdx];
            waypoints[cell] = num;
            waypointList.push({ num, cell, pathIdx });
        }

        return { waypoints, waypointList, nodeCount: waypointList.length };
    }

    function selectBarrierWalls(path, gridSize, cfg, rng) {
        if (!cfg || cfg.maxWalls <= 0) return [];

        const total = path.length;
        const solutionEdges = new Set();
        const posOfCell = new Array(total);

        for (let i = 0; i < total; i++) {
            posOfCell[path[i]] = i;
            if (i < total - 1) {
                solutionEdges.add(edgeKey(path[i], path[i + 1]));
            }
        }

        const candidateEdges = new Map();
        for (let r = 0; r < gridSize; r++) {
            for (let c = 0; c < gridSize; c++) {
                const cell = r * gridSize + c;
                if (c < gridSize - 1) {
                    const right = cell + 1;
                    const key = edgeKey(cell, right);
                    if (!solutionEdges.has(key)) {
                        const separation = Math.abs(posOfCell[cell] - posOfCell[right]);
                        candidateEdges.set(key, { a: cell, b: right, key, separation });
                    }
                }
                if (r < gridSize - 1) {
                    const down = cell + gridSize;
                    const key = edgeKey(cell, down);
                    if (!solutionEdges.has(key)) {
                        const separation = Math.abs(posOfCell[cell] - posOfCell[down]);
                        candidateEdges.set(key, { a: cell, b: down, key, separation });
                    }
                }
            }
        }

        const pool = Array.from(candidateEdges.values());
        if (pool.length === 0) return [];

        // Deterministic shuffle then bias slightly toward walls separating distant path segments
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = pool[i];
            pool[i] = pool[j];
            pool[j] = tmp;
        }
        pool.sort((x, y) => (y.separation > 4 ? 1 : 0) - (x.separation > 4 ? 1 : 0));

        const targetWalls = cfg.minWalls + Math.floor(rng() * (cfg.maxWalls - cfg.minWalls + 1));
        const selected = pool.slice(0, Math.min(targetWalls, pool.length)).map((w) => ({
            a: w.a,
            b: w.b,
            key: w.key
        }));

        return selected;
    }

    function generateTracePuzzle(options) {
        const opts = options && typeof options === 'object' ? options : {};
        const mode = opts.mode === 'practice' ? 'practice' : 'daily';
        const requestedSize = Number(opts.gridSize) || (mode === 'daily' ? 6 : 6);
        const gridSize = mode === 'daily'
            ? 6
            : (DIFFICULTY_MODES[requestedSize] ? requestedSize : 6);

        const cfg = DIFFICULTY_MODES[gridSize];
        const slateDate = String(opts.slateDate || getUtcDateStr()).slice(0, 10);
        const traceNumber = getTraceNumberForDate(slateDate);
        const seedStr = opts.seedStr || (
            mode === 'daily'
                ? `terminal-trace-daily-${slateDate}-6x6`
                : `terminal-trace-practice-${gridSize}x${gridSize}-${opts.practiceNonce || '1'}`
        );

        const seedNum = hashStringFNV1a(seedStr);
        const rng = mulberry32(seedNum);

        const solutionPath = generateHamiltonianPathBackbite(gridSize, rng);
        const { waypoints, waypointList, nodeCount } = placeWaypointsAlongPath(solutionPath, cfg, rng);
        const walls = selectBarrierWalls(solutionPath, gridSize, cfg, rng);
        const wallSet = new Set(walls.map((w) => w.key));

        return {
            mode,
            gridSize,
            totalCells: gridSize * gridSize,
            difficultyLabel: cfg.label,
            shortSizeLabel: cfg.shortLabel,
            slateDate,
            traceNumber,
            seedStr,
            solutionPath,
            startCell: solutionPath[0],
            endCell: solutionPath[solutionPath.length - 1],
            waypoints,
            waypointList,
            nodeCount,
            walls,
            wallSet
        };
    }

    function hasWallBetween(puzzle, a, b) {
        if (!puzzle || !puzzle.wallSet) return false;
        return puzzle.wallSet.has(edgeKey(a, b));
    }

    function getHighestReachedWaypoint(puzzle, playerPath) {
        if (!puzzle || !Array.isArray(playerPath)) return 1;
        let maxNum = 1;
        for (let i = 0; i < playerPath.length; i++) {
            const w = puzzle.waypoints[playerPath[i]];
            if (w && w > maxNum) maxNum = w;
        }
        return maxNum;
    }

    function getNextRequiredWaypoint(puzzle, playerPath) {
        const highest = getHighestReachedWaypoint(puzzle, playerPath);
        return Math.min(puzzle.nodeCount, highest + 1);
    }

    function evaluateStep(puzzle, playerPath, targetCell) {
        if (!puzzle || !Array.isArray(playerPath) || playerPath.length === 0) {
            return { action: 'invalid', reason: 'no_path' };
        }
        const total = puzzle.totalCells;
        if (targetCell < 0 || targetCell >= total) {
            return { action: 'invalid', reason: 'out_of_bounds' };
        }

        const tip = playerPath[playerPath.length - 1];
        if (targetCell === tip) {
            return { action: 'noop', reason: 'same_cell' };
        }

        // Backtrack one cell if dragging directly onto previous cell
        if (playerPath.length >= 2 && targetCell === playerPath[playerPath.length - 2]) {
            return { action: 'backtrack', toIndex: playerPath.length - 2 };
        }

        if (!areAdjacentCells(tip, targetCell, puzzle.gridSize)) {
            return { action: 'invalid', reason: 'not_adjacent' };
        }

        if (hasWallBetween(puzzle, tip, targetCell)) {
            return { action: 'blocked_wall', reason: 'wall', cell: targetCell };
        }

        // Prevent crossing self
        if (playerPath.includes(targetCell)) {
            return { action: 'blocked_self', reason: 'occupied', cell: targetCell };
        }

        // Enforce ascending waypoint sequence
        const nextReq = getNextRequiredWaypoint(puzzle, playerPath);
        const wpNum = puzzle.waypoints[targetCell] || 0;
        if (wpNum > 0) {
            if (wpNum !== nextReq) {
                return {
                    action: 'blocked_order',
                    reason: 'out_of_order',
                    attemptedNum: wpNum,
                    requiredNum: nextReq,
                    cell: targetCell
                };
            }
            // Enforce 100% grid fill before hitting final endpoint K
            if (wpNum === puzzle.nodeCount && playerPath.length + 1 < total) {
                return {
                    action: 'blocked_incomplete',
                    reason: 'grid_not_full',
                    requiredNum: nextReq,
                    remainingCells: total - (playerPath.length + 1),
                    cell: targetCell
                };
            }
        }

        return { action: 'extend', cell: targetCell, reachedWaypoint: wpNum };
    }

    function verifySolution(puzzle, candidatePath) {
        if (!puzzle || !Array.isArray(candidatePath)) return false;
        const total = puzzle.gridSize * puzzle.gridSize;
        if (candidatePath.length !== total) return false;

        const seen = new Set();
        let expectedWp = 1;

        for (let i = 0; i < total; i++) {
            const cell = candidatePath[i];
            if (typeof cell !== 'number' || cell < 0 || cell >= total || seen.has(cell)) {
                return false;
            }
            seen.add(cell);

            if (i > 0) {
                const prev = candidatePath[i - 1];
                if (!areAdjacentCells(prev, cell, puzzle.gridSize)) return false;
                if (hasWallBetween(puzzle, prev, cell)) return false;
            }

            const wp = puzzle.waypoints[cell] || 0;
            if (wp > 0) {
                if (wp !== expectedWp) return false;
                expectedWp++;
            }
        }

        return expectedWp === puzzle.nodeCount + 1;
    }

    function isPuzzleWon(puzzle, playerPath) {
        return verifySolution(puzzle, playerPath);
    }

    function computeSmartHint(puzzle, playerPath) {
        if (!puzzle || !Array.isArray(puzzle.solutionPath) || !Array.isArray(playerPath)) {
            return null;
        }
        const sol = puzzle.solutionPath;
        if (playerPath.length >= sol.length && verifySolution(puzzle, playerPath)) {
            return { type: 'already_won', nextPath: playerPath.slice(), flashCell: null };
        }

        let divergedAt = -1;
        for (let i = 0; i < playerPath.length; i++) {
            if (playerPath[i] !== sol[i]) {
                divergedAt = i;
                break;
            }
        }

        if (divergedAt !== -1) {
            const safeTrimLen = Math.max(1, divergedAt);
            return {
                type: 'trimmed_to_solution',
                nextPath: sol.slice(0, safeTrimLen),
                flashCell: sol[safeTrimLen] ?? sol[safeTrimLen - 1],
                trimmedCount: playerPath.length - safeTrimLen
            };
        }

        const nextLen = Math.min(sol.length, playerPath.length + 2);
        return {
            type: 'advanced',
            nextPath: sol.slice(0, nextLen),
            flashCell: sol[nextLen - 1],
            stepsAdded: nextLen - playerPath.length
        };
    }

    function formatTraceTime(totalSeconds) {
        const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
        const mins = Math.floor(sec / 60);
        const rem = sec % 60;
        return `${mins}:${String(rem).padStart(2, '0')}`;
    }

    function buildTraceShareText(result) {
        const r = result && typeof result === 'object' ? result : {};
        const timeStr = formatTraceTime(r.timeSeconds);
        const cleanTag = r.cleanSolve ? 'No Hints' : `${r.hintsUsed || 1} Hint${r.hintsUsed === 1 ? '' : 's'}`;
        const sizeTag = r.shortSizeLabel || `${r.gridSize || 6}x${r.gridSize || 6}`;
        if (r.mode === 'daily') {
            return `Terminal Trace #${r.traceNumber || 1} ⚡ ${timeStr} • ${cleanTag} • ${sizeTag} | terminalsoftware.online/trace/`;
        }
        return `Terminal Trace (${sizeTag} Practice) ⚡ ${timeStr} • ${cleanTag} | terminalsoftware.online/trace/`;
    }

    const api = {
        TRACE_EPOCH_UTC,
        DIFFICULTY_MODES,
        getUtcDateStr,
        getTraceNumberForDate,
        hashStringFNV1a,
        mulberry32,
        edgeKey,
        areAdjacentCells,
        getOrthogonalNeighbors,
        generateHamiltonianPathBackbite,
        generateTracePuzzle,
        hasWallBetween,
        getHighestReachedWaypoint,
        getNextRequiredWaypoint,
        evaluateStep,
        verifySolution,
        isPuzzleWon,
        computeSmartHint,
        formatTraceTime,
        buildTraceShareText
    };

    if (typeof root !== 'undefined') {
        root.TerminalTraceEngine = api;
    }
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
