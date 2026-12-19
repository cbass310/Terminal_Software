/**
 * Terminal Shut the Box — Pure Rules & Exact 512-State DP Quant EV Engine
 * Zero DOM dependencies (UMD: works in browser window.ShutTheBoxEngine & Node tests).
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ShutTheBoxEngine = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const TILE_COUNT = 9;
    const ALL_OPEN_MASK = (1 << TILE_COUNT) - 1; // 511
    const TOTAL_INITIAL_SUM = 45; // 1+2+...+9
    const EPS = 1e-9;

    // Exact 2-die sum counts out of 36 outcomes for totals 2..12
    const TWO_DIE_WEIGHTS = Object.freeze([0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]);
    // Exact 1-die counts out of 6 outcomes for totals 1..6
    const ONE_DIE_WEIGHTS = Object.freeze([0, 1, 1, 1, 1, 1, 1]);

    // Precomputed tile sums, popcounts, and classic digit scores for all 512 states
    const MASK_SUM = new Uint8Array(512);
    const MASK_OPEN_COUNT = new Uint8Array(512);
    const MASK_CLASSIC_DIGITS = new Uint32Array(512);

    for (let m = 0; m < 512; m++) {
        let sum = 0;
        let count = 0;
        let digits = 0;
        for (let i = 0; i < TILE_COUNT; i++) {
            if ((m & (1 << i)) !== 0) {
                const tile = i + 1;
                sum += tile;
                count += 1;
                digits = digits * 10 + tile;
            }
        }
        MASK_SUM[m] = sum;
        MASK_OPEN_COUNT[m] = count;
        MASK_CLASSIC_DIGITS[m] = digits;
    }

    /**
     * Convert a 9-bit mask into sorted open tile numbers (1..9).
     */
    function maskToTiles(mask) {
        const clean = mask & ALL_OPEN_MASK;
        const tiles = [];
        for (let i = 0; i < TILE_COUNT; i++) {
            if ((clean & (1 << i)) !== 0) tiles.push(i + 1);
        }
        return tiles;
    }

    /**
     * Convert an array of tile numbers (1..9) into a 9-bit mask.
     */
    function tilesToMask(tiles) {
        if (!Array.isArray(tiles)) return 0;
        let mask = 0;
        for (let i = 0; i < tiles.length; i++) {
            const t = Number(tiles[i]);
            if (Number.isInteger(t) && t >= 1 && t <= TILE_COUNT) {
                mask |= (1 << (t - 1));
            }
        }
        return mask;
    }

    function sumMask(mask) {
        return MASK_SUM[mask & ALL_OPEN_MASK];
    }

    function countOpenTiles(mask) {
        return MASK_OPEN_COUNT[mask & ALL_OPEN_MASK];
    }

    function countShutTiles(mask) {
        return TILE_COUNT - MASK_OPEN_COUNT[mask & ALL_OPEN_MASK];
    }

    function classicDigitsMask(mask) {
        return MASK_CLASSIC_DIGITS[mask & ALL_OPEN_MASK];
    }

    function getScoreForMask(mask, scoringMode) {
        const clean = mask & ALL_OPEN_MASK;
        return scoringMode === 'classic' ? MASK_CLASSIC_DIGITS[clean] : MASK_SUM[clean];
    }

    /**
     * Official Shut the Box rule:
     * Roll 1 die automatically whenever the sum of remaining open tiles is <= 6.
     */
    function getDiceCountForMask(mask) {
        const clean = mask & ALL_OPEN_MASK;
        if (clean === 0) return 1;
        return MASK_SUM[clean] <= 6 ? 1 : 2;
    }

    /**
     * Enumerate all valid combinations of open tiles in `mask` that sum to `targetSum`.
     * Returns an array of sorted ascending tile arrays (e.g., [[9], [1, 8], [2, 7], ...]).
     */
    function getValidCombinations(mask, targetSum) {
        const clean = mask & ALL_OPEN_MASK;
        const target = Number(targetSum);
        if (!Number.isInteger(target) || target < 1 || target > 12 || clean === 0) {
            return [];
        }
        const openTiles = maskToTiles(clean);
        const results = [];

        function dfs(startIdx, remaining, current) {
            if (remaining === 0) {
                results.push(current.slice());
                return;
            }
            for (let i = startIdx; i < openTiles.length; i++) {
                const tile = openTiles[i];
                if (tile > remaining) break;
                current.push(tile);
                dfs(i + 1, remaining - tile, current);
                current.pop();
            }
        }

        dfs(0, target, []);

        // Sort cleanly: fewest tiles first, then largest highest tile first
        results.sort((a, b) => {
            if (a.length !== b.length) return a.length - b.length;
            const maxA = a[a.length - 1];
            const maxB = b[b.length - 1];
            if (maxA !== maxB) return maxB - maxA;
            return b[0] - a[0];
        });

        return results;
    }

    // Cache exact 512-state DP tables by scoringMode ('sum' | 'classic')
    const DP_CACHE = Object.create(null);

    /**
     * Solve exact optimal expected final score and Shut-the-Box win probability
     * for all 512 board states under the given scoring mode ('sum' or 'classic').
     * Runs in < 2ms in modern JS engines.
     */
    function solveExactEV(scoringMode) {
        const mode = scoringMode === 'classic' ? 'classic' : 'sum';
        if (DP_CACHE[mode]) return DP_CACHE[mode];

        const expectedScore = new Float64Array(512);
        const shutProb = new Float64Array(512);

        // Base state: all 9 tiles shut -> score 0, win probability 1.0
        expectedScore[0] = 0;
        shutProb[0] = 1.0;

        // Every valid move strictly removes >= 1 bit, so nextMask < mask always holds.
        for (let mask = 1; mask < 512; mask++) {
            const diceCount = MASK_SUM[mask] <= 6 ? 1 : 2;
            const minRoll = diceCount === 1 ? 1 : 2;
            const maxRoll = diceCount === 1 ? 6 : 12;
            const denom = diceCount === 1 ? 6 : 36;
            const weights = diceCount === 1 ? ONE_DIE_WEIGHTS : TWO_DIE_WEIGHTS;
            const terminalScore = mode === 'classic' ? MASK_CLASSIC_DIGITS[mask] : MASK_SUM[mask];

            let totalEV = 0;
            let totalWin = 0;

            for (let roll = minRoll; roll <= maxRoll; roll++) {
                const prob = weights[roll] / denom;
                const combos = getValidCombinations(mask, roll);

                if (combos.length === 0) {
                    totalEV += prob * terminalScore;
                    // shutProb contribution is 0
                } else {
                    let bestEV = Infinity;
                    let bestWin = -1;
                    for (let i = 0; i < combos.length; i++) {
                        const nextMask = mask ^ tilesToMask(combos[i]);
                        const ev = expectedScore[nextMask];
                        const win = shutProb[nextMask];
                        if (ev < bestEV - EPS || (Math.abs(ev - bestEV) <= EPS && win > bestWin + EPS)) {
                            bestEV = ev;
                            bestWin = win;
                        }
                    }
                    totalEV += prob * bestEV;
                    totalWin += prob * bestWin;
                }
            }

            expectedScore[mask] = totalEV;
            shutProb[mask] = totalWin;
        }

        const table = Object.freeze({
            scoringMode: mode,
            expectedScore,
            shutProb
        });
        DP_CACHE[mode] = table;
        return table;
    }

    /**
     * Evaluate all valid moves for (mask, roll) under `scoringMode` and return
     * ranked options from best EV (lowest expected final score) to worst.
     */
    function rankMovesForRoll(mask, roll, scoringMode) {
        const mode = scoringMode === 'classic' ? 'classic' : 'sum';
        const clean = mask & ALL_OPEN_MASK;
        const dp = solveExactEV(mode);
        const combos = getValidCombinations(clean, roll);

        const ranked = combos.map((tiles) => {
            const subMask = tilesToMask(tiles);
            const nextMask = clean ^ subMask;
            return {
                tiles,
                mask: subMask,
                nextMask,
                expectedScore: dp.expectedScore[nextMask],
                shutProb: dp.shutProb[nextMask]
            };
        });

        ranked.sort((a, b) => {
            if (Math.abs(a.expectedScore - b.expectedScore) > EPS) {
                return a.expectedScore - b.expectedScore;
            }
            if (Math.abs(a.shutProb - b.shutProb) > EPS) {
                return b.shutProb - a.shutProb;
            }
            if (a.tiles.length !== b.tiles.length) return a.tiles.length - b.tiles.length;
            return b.tiles[b.tiles.length - 1] - a.tiles[a.tiles.length - 1];
        });

        return ranked;
    }

    /**
     * Return the single highest-EV move (and all tied optimal moves) for (mask, roll).
     */
    function getOptimalMove(mask, roll, scoringMode) {
        const ranked = rankMovesForRoll(mask, roll, scoringMode);
        if (ranked.length === 0) return null;
        const best = ranked[0];
        const optimalCombos = ranked
            .filter((item) =>
                item.expectedScore <= best.expectedScore + EPS &&
                item.shutProb >= best.shutProb - EPS
            )
            .map((item) => item.tiles);

        return {
            bestTiles: best.tiles,
            bestNextMask: best.nextMask,
            bestExpectedScore: best.expectedScore,
            bestShutProb: best.shutProb,
            optimalCombos,
            allRanked: ranked
        };
    }

    function formatComboLabel(tiles) {
        if (!Array.isArray(tiles) || tiles.length === 0) return '[]';
        return `[${tiles.join('+')}]`;
    }

    /**
     * Grade a player's chosen tile combination against exact 512-state DP optimal EV.
     */
    function evaluateMove(mask, roll, chosenTiles, scoringMode) {
        const mode = scoringMode === 'classic' ? 'classic' : 'sum';
        const clean = mask & ALL_OPEN_MASK;
        const sortedChosen = Array.isArray(chosenTiles)
            ? chosenTiles.map(Number).filter((n) => Number.isInteger(n)).sort((a, b) => a - b)
            : [];
        const chosenMask = tilesToMask(sortedChosen);
        const chosenSum = sortedChosen.reduce((acc, v) => acc + v, 0);

        if (
            sortedChosen.length === 0 ||
            chosenSum !== Number(roll) ||
            (chosenMask & clean) !== chosenMask ||
            countOpenTiles(chosenMask) !== sortedChosen.length
        ) {
            return {
                valid: false,
                isOptimal: false,
                feedback: 'INVALID TILE SELECTION'
            };
        }

        const optimal = getOptimalMove(clean, roll, mode);
        if (!optimal) {
            return {
                valid: false,
                isOptimal: false,
                feedback: 'NO VALID MOVES AVAILABLE'
            };
        }

        const dp = solveExactEV(mode);
        const nextMask = clean ^ chosenMask;
        const chosenExpectedScore = dp.expectedScore[nextMask];
        const chosenShutProb = dp.shutProb[nextMask];
        const evDelta = Math.max(0, chosenExpectedScore - optimal.bestExpectedScore);
        const winDelta = Math.max(0, optimal.bestShutProb - chosenShutProb);

        const isOptimal =
            chosenExpectedScore <= optimal.bestExpectedScore + EPS &&
            chosenShutProb >= optimal.bestShutProb - EPS;

        let feedback;
        if (nextMask === 0) {
            feedback = 'BOX SHUT // PERFECT CLEAR';
        } else if (isOptimal) {
            feedback = optimal.allRanked.length === 1
                ? `OPTIMAL MOVE (ONLY LINE)`
                : `OPTIMAL MOVE // EV ${chosenExpectedScore.toFixed(mode === 'classic' ? 0 : 2)}`;
        } else {
            const bestLabel = formatComboLabel(optimal.bestTiles);
            feedback = `SUBOPTIMAL — ${bestLabel} HAD HIGHER EV`;
        }

        return {
            valid: true,
            isOptimal,
            chosenTiles: sortedChosen,
            bestTiles: optimal.bestTiles,
            optimalCombos: optimal.optimalCombos,
            chosenExpectedScore,
            bestExpectedScore: optimal.bestExpectedScore,
            chosenShutProb,
            bestShutProb: optimal.bestShutProb,
            evDelta,
            winDelta,
            forced: optimal.allRanked.length === 1,
            feedback
        };
    }

    /**
     * Mulberry32 deterministic PRNG for seeded Daily Slates and fair bot matches.
     */
    function createRng(seed) {
        let t = (Number(seed) >>> 0) || 1;
        return function nextFloat() {
            t = (t + 0x6D2B79F5) >>> 0;
            let r = Math.imul(t ^ (t >>> 15), 1 | t);
            r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
            return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
        };
    }

    function rollPairFromRng(rng) {
        const fn = typeof rng === 'function' ? rng : Math.random;
        const d1 = Math.floor(fn() * 6) + 1;
        const d2 = Math.floor(fn() * 6) + 1;
        return [d1, d2];
    }

    function formatClassicScore(val) {
        const num = Number(val) || 0;
        return num.toLocaleString('en-US');
    }

    /**
     * Create a fresh Shut the Box game state.
     */
    function createGameState(options) {
        const opts = options || {};
        const mode = opts.mode === 'daily' || opts.mode === 'bot' ? opts.mode : 'classic';
        const scoringMode = opts.scoringMode === 'classic' ? 'classic' : 'sum';
        const seed = opts.seed != null ? (Number(opts.seed) >>> 0) : ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
        const dateStr = opts.dateStr || '';

        // Warm DP table for current scoring mode
        const dp = solveExactEV(scoringMode);

        return {
            mode,
            scoringMode,
            seed,
            dateStr,
            _rng: createRng(seed),
            _botRng: createRng((seed ^ 0x9E3779B9) >>> 0),
            openMask: ALL_OPEN_MASK,
            selectedTiles: [],
            dice: [],
            diceCount: 2,
            rollTarget: null,
            validCombos: [],
            turnCount: 0,
            totalMoves: 0,
            optimalMoves: 0,
            evAccuracy: null, // null before first move; 0..100 integer after first move
            currentExpectedScore: dp.expectedScore[ALL_OPEN_MASK],
            currentShutProb: dp.shutProb[ALL_OPEN_MASK],
            phase: 'ready', // 'ready' | 'selecting' | 'bot_turn' | 'finished'
            boxShut: false,
            noValidMoves: false,
            lastMoveEval: null,
            moveHistory: [],
            finalSumScore: null,
            finalClassicScore: null,
            finalActiveScore: null,
            botState: mode === 'bot' ? createBotSubState(scoringMode) : null,
            matchOutcome: null // 'player' | 'bot' | 'tie' | null
        };
    }

    function createBotSubState(scoringMode) {
        return {
            openMask: ALL_OPEN_MASK,
            dice: [],
            diceCount: 2,
            rollTarget: null,
            turnCount: 0,
            boxShut: false,
            noValidMoves: false,
            finished: false,
            lastChoice: [],
            lastRoll: null,
            moveHistory: [],
            finalSumScore: null,
            finalClassicScore: null,
            finalActiveScore: null,
            scoringMode
        };
    }

    function finalizePlayerRound(state) {
        state.finalSumScore = sumMask(state.openMask);
        state.finalClassicScore = classicDigitsMask(state.openMask);
        state.finalActiveScore = getScoreForMask(state.openMask, state.scoringMode);
        state.boxShut = state.openMask === 0;
        if (state.evAccuracy === null) {
            // Ended on turn 1 with zero valid moves (rare, e.g. shouldn't happen on 511 since all 2..12 are valid)
            state.evAccuracy = 100;
        }
        if (state.mode === 'bot') {
            state.phase = 'bot_turn';
            state.botState = createBotSubState(state.scoringMode);
        } else {
            state.phase = 'finished';
        }
    }

    /**
     * Roll 2 dice (or 1 die if remaining sum <= 6).
     * Automatically detects NO VALID MOVES and ends the round immediately.
     */
    function rollDiceForState(state, forcedDice) {
        if (!state || state.phase !== 'ready') {
            return { ok: false, reason: 'NOT_READY' };
        }
        const diceCount = getDiceCountForMask(state.openMask);
        let rolled;
        if (Array.isArray(forcedDice) && forcedDice.length > 0) {
            rolled = forcedDice.slice(0, diceCount).map((d) => Math.max(1, Math.min(6, Number(d) || 1)));
        } else {
            const pair = rollPairFromRng(state._rng);
            rolled = diceCount === 1 ? [pair[0]] : pair;
        }

        const target = rolled.reduce((a, b) => a + b, 0);
        const validCombos = getValidCombinations(state.openMask, target);

        state.diceCount = diceCount;
        state.dice = rolled;
        state.rollTarget = target;
        state.validCombos = validCombos;
        state.selectedTiles = [];
        state.turnCount += 1;

        if (validCombos.length === 0) {
            state.noValidMoves = true;
            state.lastMoveEval = {
                valid: false,
                isOptimal: false,
                feedback: `NO VALID MOVES FOR ROLL ${target}`
            };
            finalizePlayerRound(state);
            return {
                ok: true,
                dice: rolled,
                diceCount,
                rollTarget: target,
                validCombos: [],
                noValidMoves: true,
                phase: state.phase
            };
        }

        state.phase = 'selecting';
        return {
            ok: true,
            dice: rolled,
            diceCount,
            rollTarget: target,
            validCombos,
            noValidMoves: false,
            phase: state.phase
        };
    }

    /**
     * Toggle selection of an open tile during the 'selecting' phase.
     */
    function toggleSelectTile(state, tile) {
        if (!state || state.phase !== 'selecting') {
            return { ok: false, reason: 'NOT_SELECTING' };
        }
        const t = Number(tile);
        if (!Number.isInteger(t) || t < 1 || t > TILE_COUNT) {
            return { ok: false, reason: 'INVALID_TILE' };
        }
        if ((state.openMask & (1 << (t - 1))) === 0) {
            return { ok: false, reason: 'TILE_ALREADY_SHUT' };
        }

        const idx = state.selectedTiles.indexOf(t);
        if (idx >= 0) {
            state.selectedTiles.splice(idx, 1);
        } else {
            // Prevent exceeding rollTarget if already at or above? Allow toggle freely so player can adjust,
            // or allow any open tile selection and clearly show SELECTED vs TARGET.
            state.selectedTiles.push(t);
            state.selectedTiles.sort((a, b) => a - b);
        }

        const selectedSum = state.selectedTiles.reduce((acc, v) => acc + v, 0);
        const isExactMatch = selectedSum === state.rollTarget;
        return {
            ok: true,
            selectedTiles: state.selectedTiles.slice(),
            selectedSum,
            rollTarget: state.rollTarget,
            isExactMatch
        };
    }

    /**
     * Commit currently selected tiles (must sum exactly to state.rollTarget).
     */
    function commitSelectedTiles(state) {
        if (!state || state.phase !== 'selecting') {
            return { ok: false, reason: 'NOT_SELECTING' };
        }
        const selectedSum = state.selectedTiles.reduce((acc, v) => acc + v, 0);
        if (selectedSum !== state.rollTarget || state.selectedTiles.length === 0) {
            return {
                ok: false,
                reason: 'SUM_MISMATCH',
                selectedSum,
                rollTarget: state.rollTarget
            };
        }

        const evalResult = evaluateMove(state.openMask, state.rollTarget, state.selectedTiles, state.scoringMode);
        if (!evalResult.valid) {
            return { ok: false, reason: 'INVALID_MOVE' };
        }

        const chosenMask = tilesToMask(evalResult.chosenTiles);
        state.openMask = state.openMask ^ chosenMask;
        state.totalMoves += 1;
        if (evalResult.isOptimal) {
            state.optimalMoves += 1;
        }
        state.evAccuracy = Math.round((state.optimalMoves / state.totalMoves) * 100);
        state.lastMoveEval = evalResult;
        state.moveHistory.push({
            turn: state.turnCount,
            roll: state.rollTarget,
            dice: state.dice.slice(),
            chosen: evalResult.chosenTiles.slice(),
            best: evalResult.bestTiles.slice(),
            isOptimal: evalResult.isOptimal,
            evDelta: evalResult.evDelta
        });

        const dp = solveExactEV(state.scoringMode);
        state.currentExpectedScore = dp.expectedScore[state.openMask];
        state.currentShutProb = dp.shutProb[state.openMask];

        state.selectedTiles = [];
        state.validCombos = [];
        state.rollTarget = null;
        state.diceCount = getDiceCountForMask(state.openMask);

        if (state.openMask === 0) {
            finalizePlayerRound(state);
        } else {
            state.phase = 'ready';
        }

        return {
            ok: true,
            evalResult,
            openMask: state.openMask,
            boxShut: state.boxShut,
            phase: state.phase
        };
    }

    /**
     * Update scoring mode cleanly (recomputes current EV metrics and final active score if finished).
     */
    function setScoringMode(state, scoringMode) {
        if (!state) return;
        const mode = scoringMode === 'classic' ? 'classic' : 'sum';
        state.scoringMode = mode;
        const dp = solveExactEV(mode);
        state.currentExpectedScore = dp.expectedScore[state.openMask];
        state.currentShutProb = dp.shutProb[state.openMask];
        if (state.finalSumScore !== null) {
            state.finalActiveScore = mode === 'classic' ? state.finalClassicScore : state.finalSumScore;
        }
        if (state.botState) {
            state.botState.scoringMode = mode;
            if (state.botState.finalSumScore !== null) {
                state.botState.finalActiveScore = mode === 'classic' ? state.botState.finalClassicScore : state.botState.finalSumScore;
            }
            if (state.phase === 'finished' && state.botState.finished) {
                state.matchOutcome = computeMatchOutcome(state);
            }
        }
    }

    function computeMatchOutcome(state) {
        if (!state || !state.botState || !state.botState.finished) return null;
        const pScore = state.finalActiveScore;
        const bScore = state.botState.finalActiveScore;
        if (pScore < bScore) return 'player';
        if (bScore < pScore) return 'bot';
        return 'tie';
    }

    /**
     * Execute one roll + optimal DP move step for BOT_QUANT in VS. QUANT BOT mode.
     * Call repeatedly on an interval for fast animated playback, or via runBotTurnToCompletion.
     */
    function stepBotTurn(state, forcedDice) {
        if (!state || state.mode !== 'bot' || state.phase !== 'bot_turn' || !state.botState) {
            return { ok: false, reason: 'NOT_BOT_TURN' };
        }
        const bot = state.botState;
        if (bot.finished) {
            return { ok: false, reason: 'BOT_ALREADY_FINISHED' };
        }

        const diceCount = getDiceCountForMask(bot.openMask);
        let rolled;
        if (Array.isArray(forcedDice) && forcedDice.length > 0) {
            rolled = forcedDice.slice(0, diceCount).map((d) => Math.max(1, Math.min(6, Number(d) || 1)));
        } else {
            const pair = rollPairFromRng(state._botRng);
            rolled = diceCount === 1 ? [pair[0]] : pair;
        }

        const target = rolled.reduce((a, b) => a + b, 0);
        bot.diceCount = diceCount;
        bot.dice = rolled;
        bot.rollTarget = target;
        bot.lastRoll = target;
        bot.turnCount += 1;

        const optimal = getOptimalMove(bot.openMask, target, state.scoringMode);
        if (!optimal) {
            bot.noValidMoves = true;
            bot.lastChoice = [];
            bot.finished = true;
            bot.finalSumScore = sumMask(bot.openMask);
            bot.finalClassicScore = classicDigitsMask(bot.openMask);
            bot.finalActiveScore = getScoreForMask(bot.openMask, state.scoringMode);
            state.phase = 'finished';
            state.matchOutcome = computeMatchOutcome(state);
            return {
                ok: true,
                finished: true,
                dice: rolled,
                rollTarget: target,
                chosen: [],
                boxShut: false,
                noValidMoves: true
            };
        }

        const chosen = optimal.bestTiles;
        bot.openMask = bot.openMask ^ tilesToMask(chosen);
        bot.lastChoice = chosen.slice();
        bot.moveHistory.push({
            turn: bot.turnCount,
            roll: target,
            dice: rolled.slice(),
            chosen: chosen.slice()
        });

        if (bot.openMask === 0) {
            bot.boxShut = true;
            bot.finished = true;
            bot.finalSumScore = 0;
            bot.finalClassicScore = 0;
            bot.finalActiveScore = 0;
            state.phase = 'finished';
            state.matchOutcome = computeMatchOutcome(state);
            return {
                ok: true,
                finished: true,
                dice: rolled,
                rollTarget: target,
                chosen,
                boxShut: true,
                noValidMoves: false
            };
        }

        bot.diceCount = getDiceCountForMask(bot.openMask);
        return {
            ok: true,
            finished: false,
            dice: rolled,
            rollTarget: target,
            chosen,
            boxShut: false,
            noValidMoves: false
        };
    }

    /**
     * Run BOT_QUANT's entire turn immediately to completion.
     */
    function runBotTurnToCompletion(state) {
        const steps = [];
        let guard = 0;
        while (state && state.phase === 'bot_turn' && guard < 30) {
            const res = stepBotTurn(state);
            if (!res.ok) break;
            steps.push(res);
            if (res.finished) break;
            guard += 1;
        }
        return steps;
    }

    /**
     * Rank tier based on sum score (0 = Shut the Box) & EV accuracy.
     */
    function getRankTier(sumScore, evAccuracy) {
        const s = Number(sumScore);
        const acc = Number(evAccuracy) || 0;
        if (s === 0) {
            return {
                tier: 'GRANDMASTER SHUT',
                badge: 'BOX SHUT // 0 PTS',
                color: 'text-neon'
            };
        }
        if (s <= 5) {
            return {
                tier: 'QUANT ELITE',
                badge: acc >= 90 ? 'SHARP ENDGAME' : 'CLOSE CLEAR',
                color: 'text-emerald-400'
            };
        }
        if (s <= 12) {
            return {
                tier: 'SYNDICATE PRO',
                badge: 'SOLID RUN',
                color: 'text-cyanAccent'
            };
        }
        if (s <= 22) {
            return {
                tier: 'TABLE REGULAR',
                badge: 'MIDFIELD',
                color: 'text-amberAccent'
            };
        }
        return {
            tier: 'ROUGH VARIANCE',
            badge: 'COLD DICE',
            color: 'text-slate-300'
        };
    }

    /**
     * Build a crisp shareable text summary for Clipboard copy.
     */
    function buildShareSummary(state) {
        if (!state) return '';
        const shutCount = countShutTiles(state.openMask);
        const sumScore = state.finalSumScore !== null ? state.finalSumScore : sumMask(state.openMask);
        const classicScore = state.finalClassicScore !== null ? state.finalClassicScore : classicDigitsMask(state.openMask);
        const acc = state.evAccuracy !== null ? `${state.evAccuracy}%` : '--';

        const modeLabel = state.mode === 'daily'
            ? `DAILY SLATE [${state.dateStr || 'TODAY'}]`
            : state.mode === 'bot'
                ? 'VS. QUANT BOT'
                : 'SOLO CLASSIC';

        // Visual tile row: green square = shut, dark square = open
        let tileStrip = '';
        for (let t = 1; t <= TILE_COUNT; t++) {
            const isOpen = (state.openMask & (1 << (t - 1))) !== 0;
            tileStrip += isOpen ? '⬜' : '🟩';
        }

        const headline = sumScore === 0
            ? '🏆 BOX SHUT // 0 PTS'
            : `Score: ${sumScore} PTS (Classic: ${formatClassicScore(classicScore)})`;

        const lines = [
            `TERMINAL SHUT THE BOX — ${modeLabel}`,
            headline,
            `Tiles: ${shutCount}/9 ${tileStrip}`,
            `EV Accuracy: ${acc}`
        ];

        if (state.mode === 'bot' && state.botState && state.botState.finished) {
            const bVal = state.scoringMode === 'classic'
                ? formatClassicScore(state.botState.finalClassicScore)
                : `${state.botState.finalSumScore} PTS`;
            const verdict = state.matchOutcome === 'player'
                ? 'VICTORY vs BOT_QUANT'
                : state.matchOutcome === 'bot'
                    ? 'DEFEAT vs BOT_QUANT'
                    : 'TIE — SUDDEN DEATH REMATCH';
            lines.push(`${verdict} (Bot: ${bVal})`);
        }

        lines.push('Play free at terminalsoftware.online/shut-the-box/');
        return lines.join('\n');
    }

    return {
        TILE_COUNT,
        ALL_OPEN_MASK,
        TOTAL_INITIAL_SUM,
        TWO_DIE_WEIGHTS,
        ONE_DIE_WEIGHTS,
        maskToTiles,
        tilesToMask,
        sumMask,
        countOpenTiles,
        countShutTiles,
        classicDigitsMask,
        getScoreForMask,
        getDiceCountForMask,
        getValidCombinations,
        solveExactEV,
        rankMovesForRoll,
        getOptimalMove,
        evaluateMove,
        createRng,
        createGameState,
        rollDiceForState,
        toggleSelectTile,
        commitSelectedTiles,
        setScoringMode,
        stepBotTurn,
        runBotTurnToCompletion,
        getRankTier,
        formatClassicScore,
        formatComboLabel,
        buildShareSummary
    };
}));
