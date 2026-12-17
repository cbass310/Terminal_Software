/**
 * Terminal Yatzy — Pure Logic, Scoring, Daily Seed & Quant Bot Engine
 * Zero-dependency UMD module supporting Browser + Node.js unit tests.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.YatzyEngine = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const UPPER_CATEGORIES = [
        { id: 'ones',   label: 'Ones',   face: 1, hint: 'Sum of 1s' },
        { id: 'twos',   label: 'Twos',   face: 2, hint: 'Sum of 2s' },
        { id: 'threes', label: 'Threes', face: 3, hint: 'Sum of 3s' },
        { id: 'fours',  label: 'Fours',  face: 4, hint: 'Sum of 4s' },
        { id: 'fives',  label: 'Fives',  face: 5, hint: 'Sum of 5s' },
        { id: 'sixes',  label: 'Sixes',  face: 6, hint: 'Sum of 6s' }
    ];

    const LOWER_CATEGORIES = [
        { id: 'three_of_a_kind', label: '3 of a Kind',   hint: 'Sum of all 5' },
        { id: 'four_of_a_kind',  label: '4 of a Kind',   hint: 'Sum of all 5' },
        { id: 'full_house',      label: 'Full House',    hint: '25 pts' },
        { id: 'small_straight',  label: 'Small Straight', hint: '30 pts' },
        { id: 'large_straight',  label: 'Large Straight', hint: '40 pts' },
        { id: 'yatzy',           label: 'Yatzy',         hint: '50 pts' },
        { id: 'chance',          label: 'Chance',        hint: 'Sum of all 5' }
    ];

    const ALL_CATEGORIES = UPPER_CATEGORIES.concat(LOWER_CATEGORIES);
    const UPPER_ID_BY_FACE = {
        1: 'ones',
        2: 'twos',
        3: 'threes',
        4: 'fours',
        5: 'fives',
        6: 'sixes'
    };

    const UPPER_BONUS_THRESHOLD = 63;
    const UPPER_BONUS_POINTS = 35;
    const EXTRA_YATZY_BONUS_POINTS = 100;
    const TOTAL_ROUNDS = 13;
    const MAX_ROLLS_PER_TURN = 3;

    // ============================================================================
    // 1. PRNG & DETERMINISTIC DAILY SLATE MATRIX
    // ============================================================================
    function mulberry32(seed) {
        let a = (seed >>> 0) || 1;
        return function () {
            let t = (a += 0x6D2B79F5);
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function hashStringSeed(str) {
        const normalized = String(str || 'TERMINAL_YATZY_DEFAULT');
        let h = 2166136261 >>> 0;
        for (let i = 0; i < normalized.length; i++) {
            h ^= normalized.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    /**
     * Generates a deterministic 13 (rounds) x 3 (rolls) x 5 (dice) matrix from a numeric seed.
     * In Daily Slate mode, die slot `d` on roll `r` of round `t` is identical across all players.
     */
    function generateSeededRollMatrix(seed) {
        const rng = mulberry32(seed >>> 0);
        const matrix = [];
        for (let round = 0; round < TOTAL_ROUNDS; round++) {
            const roundRolls = [];
            for (let roll = 0; roll < MAX_ROLLS_PER_TURN; roll++) {
                const dice = [];
                for (let d = 0; d < 5; d++) {
                    dice.push(Math.floor(rng() * 6) + 1);
                }
                roundRolls.push(dice);
            }
            matrix.push(roundRolls);
        }
        return matrix;
    }

    // ============================================================================
    // 2. DICE ANALYSIS & EXACT NORTH AMERICAN 13-BOX SCORING
    // ============================================================================
    function getFaceCounts(dice) {
        const counts = [0, 0, 0, 0, 0, 0, 0]; // 1..6 indexed
        for (let i = 0; i < dice.length; i++) {
            const v = Number(dice[i]);
            if (v >= 1 && v <= 6) counts[v] += 1;
        }
        return counts;
    }

    function sumDice(dice) {
        let total = 0;
        for (let i = 0; i < dice.length; i++) {
            total += Number(dice[i]) || 0;
        }
        return total;
    }

    function isFiveOfAKind(dice) {
        if (!Array.isArray(dice) || dice.length !== 5) return false;
        const first = Number(dice[0]);
        if (first < 1 || first > 6) return false;
        for (let i = 1; i < 5; i++) {
            if (Number(dice[i]) !== first) return false;
        }
        return true;
    }

    function hasSmallStraight(counts) {
        return (
            (counts[1] >= 1 && counts[2] >= 1 && counts[3] >= 1 && counts[4] >= 1) ||
            (counts[2] >= 1 && counts[3] >= 1 && counts[4] >= 1 && counts[5] >= 1) ||
            (counts[3] >= 1 && counts[4] >= 1 && counts[5] >= 1 && counts[6] >= 1)
        );
    }

    function hasLargeStraight(counts) {
        return (
            (counts[1] === 1 && counts[2] === 1 && counts[3] === 1 && counts[4] === 1 && counts[5] === 1) ||
            (counts[2] === 1 && counts[3] === 1 && counts[4] === 1 && counts[5] === 1 && counts[6] === 1)
        );
    }

    /**
     * Evaluates Joker & Extra Yatzy bonus eligibility for the current 5 dice.
     * Rules:
     * - If player already scored 50 in `yatzy` and rolls another 5-of-a-kind:
     *   -> awards +100 automatic bonus (`earnsExtraYatzyBonus: true`)
     *   -> if matching Upper box is open, matching Upper box is the designated Joker target
     *   -> if matching Upper box is already filled, Joker unlocks Full House (25),
     *      Small Straight (30), and Large Straight (40) in the Lower section.
     */
    function getJokerContext(dice, scores) {
        const fiveKind = isFiveOfAKind(dice);
        if (!fiveKind || !scores) {
            return {
                isFiveOfAKind: false,
                earnsExtraYatzyBonus: false,
                jokerActive: false,
                matchingUpperId: null,
                matchingUpperOpen: false,
                jokerLowerUnlocked: false
            };
        }

        const face = Number(dice[0]);
        const matchingUpperId = UPPER_ID_BY_FACE[face] || null;
        const matchingUpperOpen = matchingUpperId ? scores[matchingUpperId] === null : false;
        const alreadyScoredYatzy50 = scores.yatzy === 50;
        const jokerActive = alreadyScoredYatzy50;
        const jokerLowerUnlocked = jokerActive && !matchingUpperOpen;

        return {
            isFiveOfAKind: true,
            earnsExtraYatzyBonus: alreadyScoredYatzy50,
            jokerActive,
            matchingUpperId,
            matchingUpperOpen,
            jokerLowerUnlocked
        };
    }

    /**
     * Computes exact points for a single category given 5 dice and the current scorecard.
     * Returns only the category box score (Extra Yatzy +100 bonus is tracked separately).
     */
    function calculateCategoryScore(categoryId, dice, scores) {
        if (!Array.isArray(dice) || dice.length !== 5) return 0;
        const counts = getFaceCounts(dice);
        const total = sumDice(dice);
        const freqs = counts.slice(1).sort((a, b) => b - a);
        const joker = getJokerContext(dice, scores);

        switch (categoryId) {
            case 'ones':   return counts[1] * 1;
            case 'twos':   return counts[2] * 2;
            case 'threes': return counts[3] * 3;
            case 'fours':  return counts[4] * 4;
            case 'fives':  return counts[5] * 5;
            case 'sixes':  return counts[6] * 6;

            case 'three_of_a_kind':
                return freqs[0] >= 3 ? total : 0;

            case 'four_of_a_kind':
                return freqs[0] >= 4 ? total : 0;

            case 'full_house':
                if (freqs[0] === 3 && freqs[1] === 2) return 25;
                if (joker.jokerLowerUnlocked) return 25;
                return 0;

            case 'small_straight':
                if (hasSmallStraight(counts)) return 30;
                if (joker.jokerLowerUnlocked) return 30;
                return 0;

            case 'large_straight':
                if (hasLargeStraight(counts)) return 40;
                if (joker.jokerLowerUnlocked) return 40;
                return 0;

            case 'yatzy':
                return freqs[0] === 5 ? 50 : 0;

            case 'chance':
                return total;

            default:
                return 0;
        }
    }

    function createEmptyScorecard() {
        const scores = {};
        for (let i = 0; i < ALL_CATEGORIES.length; i++) {
            scores[ALL_CATEGORIES[i].id] = null;
        }
        return scores;
    }

    function computeScoreSummary(scores, extraYatzyCount) {
        let upperSum = 0;
        let upperFilled = 0;
        for (let i = 0; i < UPPER_CATEGORIES.length; i++) {
            const v = scores[UPPER_CATEGORIES[i].id];
            if (v !== null && v !== undefined) {
                upperSum += Number(v);
                upperFilled += 1;
            }
        }

        let lowerSum = 0;
        let lowerFilled = 0;
        for (let i = 0; i < LOWER_CATEGORIES.length; i++) {
            const v = scores[LOWER_CATEGORIES[i].id];
            if (v !== null && v !== undefined) {
                lowerSum += Number(v);
                lowerFilled += 1;
            }
        }

        const upperBonus = upperSum >= UPPER_BONUS_THRESHOLD ? UPPER_BONUS_POINTS : 0;
        const extraYatzys = Math.max(0, Number(extraYatzyCount) || 0);
        const extraYatzyBonus = extraYatzys * EXTRA_YATZY_BONUS_POINTS;
        const totalYatzys = (scores.yatzy === 50 ? 1 : 0) + extraYatzys;
        const grandTotal = upperSum + upperBonus + lowerSum + extraYatzyBonus;

        return {
            upperSum,
            upperBonus,
            upperTotal: upperSum + upperBonus,
            upperRemainingForBonus: Math.max(0, UPPER_BONUS_THRESHOLD - upperSum),
            upperFilled,
            lowerSum,
            lowerFilled,
            extraYatzys,
            extraYatzyBonus,
            totalYatzys,
            filledCount: upperFilled + lowerFilled,
            isComplete: upperFilled + lowerFilled === TOTAL_ROUNDS,
            grandTotal
        };
    }

    /**
     * Returns preview scores for every open category plus highlights the best open category.
     */
    function getOpenCategoryPreviews(dice, scores) {
        const previews = {};
        let bestId = null;
        let bestScore = -1;
        const joker = getJokerContext(dice, scores);

        for (let i = 0; i < ALL_CATEGORIES.length; i++) {
            const id = ALL_CATEGORIES[i].id;
            if (scores[id] !== null && scores[id] !== undefined) continue;
            const pts = calculateCategoryScore(id, dice, scores);
            previews[id] = pts;
            if (pts > bestScore) {
                bestScore = pts;
                bestId = id;
            }
        }

        // If Joker is active and matching upper box is open, recommend the matching upper box first
        if (joker.jokerActive && joker.matchingUpperOpen && previews[joker.matchingUpperId] !== undefined) {
            bestId = joker.matchingUpperId;
            bestScore = previews[joker.matchingUpperId];
        }

        return {
            previews,
            bestId: bestScore > 0 ? bestId : null,
            bestScore: bestScore > 0 ? bestScore : 0,
            joker
        };
    }

    // ============================================================================
    // 3. GAME STATE MACHINE
    // ============================================================================
    function createPlayerState() {
        return {
            scores: createEmptyScorecard(),
            extraYatzyCount: 0
        };
    }

    function createGameState(options) {
        const opts = options || {};
        const mode = opts.mode || 'daily'; // 'daily' | 'classic' | 'bot'
        const dateStr = opts.dateStr || '2026-01-01';
        const seed = typeof opts.seed === 'number'
            ? (opts.seed >>> 0)
            : hashStringSeed(mode === 'daily' ? `YATZY_${dateStr}` : `YATZY_RAND_${Date.now()}_${Math.random()}`);

        const rng = mulberry32(seed);
        const dailyMatrix = mode === 'daily' ? generateSeededRollMatrix(seed) : null;

        return {
            mode,
            dateStr,
            seed,
            rng,
            dailyMatrix,
            round: 1,                  // 1..13
            rollsLeft: MAX_ROLLS_PER_TURN,
            hasRolledThisTurn: false,
            dice: [1, 2, 3, 4, 5],
            held: [false, false, false, false, false],
            turnOwner: 'player',       // 'player' | 'bot'
            completed: false,
            player: createPlayerState(),
            bot: createPlayerState(),
            lastActionText: 'Roll the dice to begin Round 1.'
        };
    }

    function rollDiceForState(state, owner) {
        if (!state || state.completed) return { ok: false, reason: 'Game completed' };
        const actor = owner || state.turnOwner;
        if (actor !== state.turnOwner) return { ok: false, reason: 'Not active turn' };
        if (state.rollsLeft <= 0) return { ok: false, reason: 'No rolls left' };

        const rollIndex = MAX_ROLLS_PER_TURN - state.rollsLeft; // 0, 1, 2
        const rolledIndices = [];
        const nextDice = state.dice.slice();

        for (let i = 0; i < 5; i++) {
            const isHeld = state.hasRolledThisTurn && Boolean(state.held[i]);
            if (!isHeld) {
                let face;
                if (state.mode === 'daily' && actor === 'player' && state.dailyMatrix) {
                    const rIdx = Math.min(TOTAL_ROUNDS - 1, Math.max(0, state.round - 1));
                    face = state.dailyMatrix[rIdx][rollIndex][i];
                } else {
                    face = Math.floor(state.rng() * 6) + 1;
                }
                nextDice[i] = face;
                rolledIndices.push(i);
            }
        }

        if (rolledIndices.length === 0) {
            return { ok: false, reason: 'All 5 dice are held' };
        }

        state.dice = nextDice;
        state.rollsLeft -= 1;
        state.hasRolledThisTurn = true;

        return {
            ok: true,
            dice: state.dice.slice(),
            rolledIndices,
            rollsLeft: state.rollsLeft
        };
    }

    function toggleHoldDie(state, index) {
        if (!state || state.completed || state.turnOwner !== 'player') return false;
        if (!state.hasRolledThisTurn || state.rollsLeft <= 0) return false;
        if (index < 0 || index > 4) return false;
        state.held[index] = !state.held[index];
        return true;
    }

    function applyCategoryScore(state, categoryId, owner) {
        if (!state || state.completed) return { ok: false, reason: 'Game completed' };
        const actor = owner || state.turnOwner;
        if (actor !== state.turnOwner) return { ok: false, reason: 'Not active turn' };
        if (!state.hasRolledThisTurn) return { ok: false, reason: 'Must roll before scoring' };

        const target = actor === 'bot' ? state.bot : state.player;
        if (!(categoryId in target.scores)) return { ok: false, reason: 'Invalid category' };
        if (target.scores[categoryId] !== null) return { ok: false, reason: 'Category already filled' };

        const joker = getJokerContext(state.dice, target.scores);
        const points = calculateCategoryScore(categoryId, state.dice, target.scores);
        let extraYatzyAwarded = false;

        if (joker.earnsExtraYatzyBonus) {
            target.extraYatzyCount += 1;
            extraYatzyAwarded = true;
        }

        target.scores[categoryId] = points;

        const summary = computeScoreSummary(target.scores, target.extraYatzyCount);

        // Reset dice turn controls
        state.rollsLeft = MAX_ROLLS_PER_TURN;
        state.hasRolledThisTurn = false;
        state.held = [false, false, false, false, false];

        if (state.mode === 'bot') {
            if (actor === 'player') {
                state.turnOwner = 'bot';
            } else {
                const botSummary = computeScoreSummary(state.bot.scores, state.bot.extraYatzyCount);
                if (botSummary.isComplete) {
                    state.completed = true;
                } else {
                    state.round += 1;
                    state.turnOwner = 'player';
                }
            }
        } else {
            if (summary.isComplete) {
                state.completed = true;
            } else {
                state.round += 1;
            }
        }

        return {
            ok: true,
            actor,
            categoryId,
            points,
            extraYatzyAwarded,
            summary,
            completed: state.completed
        };
    }

    // ============================================================================
    // 4. QUANT BOT SMART HOLD & SCORING HEURISTICS
    // ============================================================================
    function chooseBotHolds(dice, botScores, rollsLeft) {
        if (rollsLeft <= 0) return [true, true, true, true, true];
        const counts = getFaceCounts(dice);
        const joker = getJokerContext(dice, botScores);

        // 1. Keep any 5 of a kind (Yatzy or Extra Yatzy!)
        if (joker.isFiveOfAKind && (botScores.yatzy === null || botScores.yatzy === 50)) {
            return [true, true, true, true, true];
        }

        // 2. Keep a completed Large Straight if Large Straight is open
        if (botScores.large_straight === null && hasLargeStraight(counts)) {
            return [true, true, true, true, true];
        }

        // 3. Keep a completed Full House if Full House is open (unless chasing 4K/Yatzy with high trips)
        const freqPairs = [];
        for (let f = 6; f >= 1; f--) {
            if (counts[f] > 0) freqPairs.push({ face: f, count: counts[f] });
        }
        freqPairs.sort((a, b) => (b.count - a.count) || (b.face - a.face));

        if (
            botScores.full_house === null &&
            freqPairs.length === 2 &&
            freqPairs[0].count === 3 &&
            freqPairs[1].count === 2
        ) {
            return [true, true, true, true, true];
        }

        // 4. Four of a kind: hold the 4 matching dice (chasing Yatzy / 4K / high upper)
        if (freqPairs[0].count === 4) {
            const targetFace = freqPairs[0].face;
            return dice.map(v => v === targetFace);
        }

        // 5. Small Straight present: hold the 4 unique sequential dice to chase Large Straight (or lock SmStr)
        if ((botScores.large_straight === null || botScores.small_straight === null) && hasSmallStraight(counts)) {
            const seqSets = [
                [2, 3, 4, 5],
                [1, 2, 3, 4],
                [3, 4, 5, 6]
            ];
            for (let s = 0; s < seqSets.length; s++) {
                const seq = seqSets[s];
                if (seq.every(face => counts[face] >= 1)) {
                    const used = new Set();
                    return dice.map(v => {
                        if (seq.includes(v) && !used.has(v)) {
                            used.add(v);
                            return true;
                        }
                        return false;
                    });
                }
            }
        }

        // 6. Three of a kind: hold the 3 matching dice (chases 4K, Yatzy, Full House, Upper bonus)
        if (freqPairs[0].count === 3) {
            const targetFace = freqPairs[0].face;
            return dice.map(v => v === targetFace);
        }

        // 7. Two Pair when Full House is open: hold both pairs (4 dice) to hit Full House
        if (
            botScores.full_house === null &&
            freqPairs.length >= 2 &&
            freqPairs[0].count === 2 &&
            freqPairs[1].count === 2
        ) {
            const f1 = freqPairs[0].face;
            const f2 = freqPairs[1].face;
            return dice.map(v => v === f1 || v === f2);
        }

        // 8. 3-in-a-row straight draw (especially 2-3-4 or 3-4-5) when straights are open
        if (botScores.small_straight === null || botScores.large_straight === null) {
            const runs = [
                [2, 3, 4],
                [3, 4, 5],
                [1, 2, 3],
                [4, 5, 6]
            ];
            for (let r = 0; r < runs.length; r++) {
                const run = runs[r];
                if (run.every(face => counts[face] >= 1)) {
                    // Only prefer straight draw over a high pair (5s/6s) if no 5/6 pair exists
                    const hasHighPair = counts[6] >= 2 || counts[5] >= 2;
                    if (!hasHighPair) {
                        const used = new Set();
                        return dice.map(v => {
                            if (run.includes(v) && !used.has(v)) {
                                used.add(v);
                                return true;
                            }
                            return false;
                        });
                    }
                }
            }
        }

        // 9. One Pair: prefer pair whose Upper box is still open, or highest face pair
        if (freqPairs[0].count === 2) {
            let chosenFace = freqPairs[0].face;
            for (let i = 0; i < freqPairs.length; i++) {
                if (freqPairs[i].count === 2) {
                    const upperId = UPPER_ID_BY_FACE[freqPairs[i].face];
                    if (botScores[upperId] === null && freqPairs[i].face >= 4) {
                        chosenFace = freqPairs[i].face;
                        break;
                    }
                }
            }
            return dice.map(v => v === chosenFace);
        }

        // 10. Nothing matched: hold any 6s or 5s if their upper boxes are open, else re-roll all
        const highHold = dice.map(v => (v === 6 && botScores.sixes === null) || (v === 5 && botScores.fives === null));
        if (highHold.some(Boolean)) return highHold;

        return [false, false, false, false, false];
    }

    function chooseBotCategory(dice, botScores, extraYatzyCount) {
        const openIds = ALL_CATEGORIES
            .map(c => c.id)
            .filter(id => botScores[id] === null);

        if (openIds.length === 0) return null;

        const summary = computeScoreSummary(botScores, extraYatzyCount);
        const joker = getJokerContext(dice, botScores);

        // If Joker is active and matching upper box is open, take it immediately!
        if (joker.jokerActive && joker.matchingUpperOpen) {
            return joker.matchingUpperId;
        }

        let bestId = openIds[0];
        let bestUtility = -Infinity;

        for (let i = 0; i < openIds.length; i++) {
            const id = openIds[i];
            const pts = calculateCategoryScore(id, dice, botScores);
            let utility = pts;

            // Bonus weighting for Upper Section bonus chase
            const upperDef = UPPER_CATEGORIES.find(c => c.id === id);
            if (upperDef) {
                const par = upperDef.face * 3;
                if (pts >= par) {
                    utility += 10 + (summary.upperSum < UPPER_BONUS_THRESHOLD ? 8 : 0);
                } else if (pts === upperDef.face * 2 && upperDef.face <= 2) {
                    utility += 2;
                } else if (pts === 0) {
                    // Prefer scratching low upper boxes (Ones/Twos) over high-ceiling lower boxes
                    utility -= (upperDef.face * 3.5);
                }
            } else {
                if (id === 'yatzy' && pts === 50) utility += 40;
                else if (id === 'large_straight' && pts === 40) utility += 22;
                else if (id === 'small_straight' && pts === 30) utility += 14;
                else if (id === 'full_house' && pts === 25) utility += 12;
                else if (id === 'four_of_a_kind' && pts >= 20) utility += 6;
                else if (id === 'chance') {
                    // Save Chance as a late-game safety valve unless score is very strong
                    utility -= pts >= 24 ? 2 : 9;
                }

                // Scratch priority penalties when pts === 0
                if (pts === 0) {
                    if (id === 'yatzy') utility -= 12;
                    else if (id === 'four_of_a_kind') utility -= 14;
                    else if (id === 'large_straight') utility -= 15;
                    else if (id === 'full_house') utility -= 17;
                    else if (id === 'small_straight') utility -= 18;
                    else if (id === 'three_of_a_kind') utility -= 20;
                    else utility -= 25;
                }
            }

            if (utility > bestUtility) {
                bestUtility = utility;
                bestId = id;
            }
        }

        return bestId;
    }

    // ============================================================================
    // 5. RANK TIERS & SHARE SUMMARY
    // ============================================================================
    function getYatzyRankTier(score) {
        const s = Number(score) || 0;
        if (s >= 275) {
            return { code: 'S', label: '[S] GRANDMASTER', color: 'text-neon', border: 'border-neon/60' };
        }
        if (s >= 235) {
            return { code: 'A', label: '[A] SHARK', color: 'text-cyanAccent', border: 'border-cyanAccent/60' };
        }
        if (s >= 190) {
            return { code: 'B', label: '[B] OPERATOR', color: 'text-amberAccent', border: 'border-amberAccent/60' };
        }
        return { code: 'C', label: '[C] SOLVED', color: 'text-slate-200', border: 'border-white/30' };
    }

    function getCategoryLabel(categoryId) {
        const found = ALL_CATEGORIES.find(c => c.id === categoryId);
        return found ? found.label : categoryId;
    }

    function buildShareSummary(state) {
        const pSum = computeScoreSummary(state.player.scores, state.player.extraYatzyCount);
        const tier = getYatzyRankTier(pSum.grandTotal);
        const modeLabel = state.mode === 'daily'
            ? `DAILY SLATE ${state.dateStr}`
            : state.mode === 'bot'
                ? 'VS. QUANT BOT'
                : 'SOLO CLASSIC';

        const lines = [
            `TERMINAL YATZY // ${modeLabel}`,
            `SCORE: ${pSum.grandTotal} PTS • ${tier.label}`,
            `UPPER: ${pSum.upperSum}/63 (${pSum.upperBonus > 0 ? '+35 BONUS' : 'NO BONUS'}) | YATZYS: ${pSum.totalYatzys}`
        ];

        if (state.mode === 'bot') {
            const bSum = computeScoreSummary(state.bot.scores, state.bot.extraYatzyCount);
            const verdict = pSum.grandTotal > bSum.grandTotal
                ? 'WIN'
                : pSum.grandTotal < bSum.grandTotal
                    ? 'LOSS'
                    : 'TIE';
            lines.push(`MATCH: YOU ${pSum.grandTotal} — ${bSum.grandTotal} BOT_QUANT (${verdict})`);
        }

        lines.push('terminalsoftware.online/yatzy');
        return lines.join('\n');
    }

    return {
        UPPER_CATEGORIES,
        LOWER_CATEGORIES,
        ALL_CATEGORIES,
        UPPER_ID_BY_FACE,
        UPPER_BONUS_THRESHOLD,
        UPPER_BONUS_POINTS,
        EXTRA_YATZY_BONUS_POINTS,
        TOTAL_ROUNDS,
        MAX_ROLLS_PER_TURN,
        mulberry32,
        hashStringSeed,
        generateSeededRollMatrix,
        getFaceCounts,
        sumDice,
        isFiveOfAKind,
        hasSmallStraight,
        hasLargeStraight,
        getJokerContext,
        calculateCategoryScore,
        createEmptyScorecard,
        computeScoreSummary,
        getOpenCategoryPreviews,
        createGameState,
        rollDiceForState,
        toggleHoldDie,
        applyCategoryScore,
        chooseBotHolds,
        chooseBotCategory,
        getYatzyRankTier,
        getCategoryLabel,
        buildShareSummary
    };
});
