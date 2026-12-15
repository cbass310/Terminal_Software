/**
 * Terminal Software — Pure FreeCell Rules & Supermove Engine (freecell/freecell-engine.js)
 * UMD module runnable in both browser (window.FreeCellEngine) and Node.js (node:test).
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.FreeCellEngine = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const SUIT_ORDER = ['S', 'H', 'D', 'C'];

    function getRankValue(card) {
        if (!card) return 0;
        const r = String(card.rank || '').toUpperCase();
        if (r === 'A') return 1;
        if (r === 'J') return 11;
        if (r === 'Q') return 12;
        if (r === 'K') return 13;
        const n = Number(r);
        return Number.isFinite(n) ? n : 0;
    }

    function getSuitColor(suit) {
        return (suit === 'H' || suit === 'D') ? 'red' : 'black';
    }

    function cloneCard(card) {
        return card ? Object.assign({}, card) : null;
    }

    function cloneState(state) {
        return {
            tableau: state.tableau.map(col => col.map(cloneCard)),
            freeCells: state.freeCells.map(cloneCard),
            foundations: state.foundations.map(pile => pile.map(cloneCard)),
            score: state.score,
            moves: state.moves
        };
    }

    /**
     * Deals a 52-card deck face-up across 8 columns:
     * Columns 0-3 get 7 cards each, Columns 4-7 get 6 cards each.
     */
    function createGameStateFromDeck(deck, meta = {}) {
        const cards = Array.isArray(deck) ? deck.map(cloneCard) : [];
        const tableau = [[], [], [], [], [], [], [], []];
        for (let i = 0; i < cards.length; i++) {
            tableau[i % 8].push(cards[i]);
        }
        return {
            mode: meta.mode || 'daily',
            dateStr: meta.dateStr || '',
            seed: meta.seed || 0,
            initialDeck: cards.map(cloneCard),
            tableau,
            freeCells: [null, null, null, null],
            foundations: [[], [], [], []],
            score: 0,
            moves: 0,
            elapsedSeconds: 0,
            completed: false,
            undoStack: []
        };
    }

    function isValidTableauSequence(cards) {
        if (!Array.isArray(cards) || cards.length === 0) return false;
        for (let i = 0; i < cards.length - 1; i++) {
            const upper = cards[i];
            const lower = cards[i + 1];
            if (!upper || !lower) return false;
            if (getSuitColor(upper.suit) === getSuitColor(lower.suit)) return false;
            if (getRankValue(upper) !== getRankValue(lower) + 1) return false;
        }
        return true;
    }

    /**
     * Official FreeCell supermove capacity formula:
     * maxCards = (1 + emptyFreeCells) * (2 ** emptyTableauCols)
     * When moving INTO an empty tableau column, that destination column cannot
     * be used as an intermediate buffer, so emptyTableauCols is reduced by 1.
     */
    function getMaxSupermoveSize(state, targetIsEmptyTableau = false) {
        const emptyFreeCells = state.freeCells.filter(c => c === null).length;
        const emptyTableauCols = state.tableau.filter(col => col.length === 0).length;
        const usableEmptyCols = targetIsEmptyTableau
            ? Math.max(0, emptyTableauCols - 1)
            : emptyTableauCols;
        return (1 + emptyFreeCells) * Math.pow(2, usableEmptyCols);
    }

    function canMoveToFoundation(card, foundationPile) {
        if (!card) return false;
        const rank = getRankValue(card);
        if (!foundationPile || foundationPile.length === 0) {
            return rank === 1;
        }
        const top = foundationPile[foundationPile.length - 1];
        return top.suit === card.suit && rank === getRankValue(top) + 1;
    }

    function findMatchingFoundationIndex(state, card) {
        if (!card) return -1;
        // Prefer existing suit pile first, otherwise first empty foundation slot for Ace
        for (let i = 0; i < 4; i++) {
            const pile = state.foundations[i];
            if (pile.length > 0 && canMoveToFoundation(card, pile)) {
                return i;
            }
        }
        for (let i = 0; i < 4; i++) {
            const pile = state.foundations[i];
            if (pile.length === 0 && canMoveToFoundation(card, pile)) {
                return i;
            }
        }
        return -1;
    }

    function canPlaceOnTableauColumn(cards, targetColIdx, state) {
        if (!isValidTableauSequence(cards)) return false;
        const targetCol = state.tableau[targetColIdx];
        if (!targetCol) return false;

        const isEmptyTarget = targetCol.length === 0;
        const maxAllowed = getMaxSupermoveSize(state, isEmptyTarget);
        if (cards.length > maxAllowed) return false;

        if (isEmptyTarget) {
            return true;
        }
        const destTop = targetCol[targetCol.length - 1];
        const leadCard = cards[0];
        return (
            getSuitColor(destTop.suit) !== getSuitColor(leadCard.suit) &&
            getRankValue(destTop) === getRankValue(leadCard) + 1
        );
    }

    /**
     * Extract the movable card(s) from a source descriptor:
     * - { zone: 'freecell', index: 0..3 }
     * - { zone: 'tableau', col: 0..7, cardIndex: 0..len-1 }
     * - { zone: 'foundation', index: 0..3 }
     */
    function getSourceCards(state, source) {
        if (!source) return [];
        if (source.zone === 'freecell') {
            const card = state.freeCells[source.index];
            return card ? [card] : [];
        }
        if (source.zone === 'foundation') {
            const pile = state.foundations[source.index];
            return (pile && pile.length > 0) ? [pile[pile.length - 1]] : [];
        }
        if (source.zone === 'tableau') {
            const col = state.tableau[source.col];
            if (!col || source.cardIndex < 0 || source.cardIndex >= col.length) return [];
            return col.slice(source.cardIndex);
        }
        return [];
    }

    function isMovableSource(state, source) {
        const cards = getSourceCards(state, source);
        if (cards.length === 0) return false;
        if (source.zone === 'tableau') {
            if (!isValidTableauSequence(cards)) return false;
            return cards.length <= getMaxSupermoveSize(state, false);
        }
        return true;
    }

    function canExecuteMove(state, source, dest) {
        if (!source || !dest) return false;
        const cards = getSourceCards(state, source);
        if (cards.length === 0) return false;

        if (dest.zone === 'foundation') {
            if (cards.length !== 1) return false;
            if (source.zone === 'foundation' && source.index === dest.index) return false;
            return canMoveToFoundation(cards[0], state.foundations[dest.index]);
        }

        if (dest.zone === 'freecell') {
            if (cards.length !== 1) return false;
            if (source.zone === 'freecell' && source.index === dest.index) return false;
            return state.freeCells[dest.index] === null;
        }

        if (dest.zone === 'tableau') {
            if (source.zone === 'tableau' && source.col === dest.col) return false;
            return canPlaceOnTableauColumn(cards, dest.col, state);
        }

        return false;
    }

    /**
     * Smart Single-Tap Destination Priority:
     * 1. Foundation (single card)
     * 2. Matching Non-Empty Tableau Column
     * 3. Empty Tableau Column
     * 4. Open Free Cell (single card, not already in a free cell)
     */
    function findSmartDestination(state, source) {
        const cards = getSourceCards(state, source);
        if (cards.length === 0) return null;
        if (source.zone === 'tableau' && !isValidTableauSequence(cards)) return null;

        // 1. Foundation
        if (cards.length === 1 && source.zone !== 'foundation') {
            const fIdx = findMatchingFoundationIndex(state, cards[0]);
            if (fIdx !== -1) {
                return { zone: 'foundation', index: fIdx };
            }
        }

        // 2. Matching non-empty Tableau column
        for (let col = 0; col < 8; col++) {
            if (source.zone === 'tableau' && source.col === col) continue;
            if (state.tableau[col].length === 0) continue;
            if (canPlaceOnTableauColumn(cards, col, state)) {
                return { zone: 'tableau', col };
            }
        }

        // 3. Empty Tableau column (skip pointless move of an entire column to another empty column)
        const isWholeTableauColumn = source.zone === 'tableau' && source.cardIndex === 0;
        if (!isWholeTableauColumn) {
            for (let col = 0; col < 8; col++) {
                if (source.zone === 'tableau' && source.col === col) continue;
                if (state.tableau[col].length !== 0) continue;
                if (canPlaceOnTableauColumn(cards, col, state)) {
                    return { zone: 'tableau', col };
                }
            }
        }

        // 4. Open Free Cell (only for single cards not already in a free cell)
        if (cards.length === 1 && source.zone !== 'freecell') {
            const fcIdx = state.freeCells.findIndex(c => c === null);
            if (fcIdx !== -1) {
                return { zone: 'freecell', index: fcIdx };
            }
        }

        return null;
    }

    /**
     * Safe Auto-Foundation rule:
     * Aces (1) and Twos (2) are always safe.
     * Rank >= 3 is safe if BOTH opposite-color foundations already hold at least rank - 1.
     */
    function getFoundationMinOppositeColorRank(foundations, suit) {
        const targetColor = getSuitColor(suit) === 'red' ? 'black' : 'red';
        const oppositeSuits = targetColor === 'red' ? ['H', 'D'] : ['S', 'C'];
        let minRank = Infinity;
        for (const oppSuit of oppositeSuits) {
            const pile = foundations.find(p => p.length > 0 && p[0].suit === oppSuit);
            const topRank = pile ? getRankValue(pile[pile.length - 1]) : 0;
            if (topRank < minRank) minRank = topRank;
        }
        return minRank === Infinity ? 0 : minRank;
    }

    function isSafeForAutoFoundation(card, foundations) {
        if (!card) return false;
        const rank = getRankValue(card);
        if (rank <= 2) return true;
        const oppMin = getFoundationMinOppositeColorRank(foundations, card.suit);
        return oppMin >= rank - 1;
    }

    function findNextSafeFoundationMove(state) {
        for (let i = 0; i < 4; i++) {
            const card = state.freeCells[i];
            if (!card) continue;
            const fIdx = findMatchingFoundationIndex(state, card);
            if (fIdx !== -1 && isSafeForAutoFoundation(card, state.foundations)) {
                return {
                    source: { zone: 'freecell', index: i },
                    dest: { zone: 'foundation', index: fIdx },
                    card
                };
            }
        }
        for (let col = 0; col < 8; col++) {
            const pile = state.tableau[col];
            if (pile.length === 0) continue;
            const card = pile[pile.length - 1];
            const fIdx = findMatchingFoundationIndex(state, card);
            if (fIdx !== -1 && isSafeForAutoFoundation(card, state.foundations)) {
                return {
                    source: { zone: 'tableau', col, cardIndex: pile.length - 1 },
                    dest: { zone: 'foundation', index: fIdx },
                    card
                };
            }
        }
        return null;
    }

    /**
     * Find ANY legal move to a foundation (used during rapid Auto-Complete cascade).
     */
    function findAnyFoundationMove(state) {
        // Pick lowest-rank available foundation card so cascade flows smoothly
        let best = null;
        for (let i = 0; i < 4; i++) {
            const card = state.freeCells[i];
            if (!card) continue;
            const fIdx = findMatchingFoundationIndex(state, card);
            if (fIdx !== -1 && (!best || getRankValue(card) < getRankValue(best.card))) {
                best = {
                    source: { zone: 'freecell', index: i },
                    dest: { zone: 'foundation', index: fIdx },
                    card
                };
            }
        }
        for (let col = 0; col < 8; col++) {
            const pile = state.tableau[col];
            if (pile.length === 0) continue;
            const card = pile[pile.length - 1];
            const fIdx = findMatchingFoundationIndex(state, card);
            if (fIdx !== -1 && (!best || getRankValue(card) < getRankValue(best.card))) {
                best = {
                    source: { zone: 'tableau', col, cardIndex: pile.length - 1 },
                    dest: { zone: 'foundation', index: fIdx },
                    card
                };
            }
        }
        return best;
    }

    function getTotalFoundationCount(state) {
        return state.foundations.reduce((sum, pile) => sum + pile.length, 0);
    }

    /**
     * Auto-complete is guaranteed solvable when no tableau column has a lower-rank
     * card buried beneath a higher-rank card (every column is monotonically descending in rank).
     */
    function canAutoComplete(state) {
        if (!state || state.completed) return false;
        if (getTotalFoundationCount(state) >= 52) return false;

        for (let col = 0; col < 8; col++) {
            const pile = state.tableau[col];
            for (let i = 0; i < pile.length - 1; i++) {
                if (getRankValue(pile[i]) < getRankValue(pile[i + 1])) {
                    return false;
                }
            }
        }
        return findAnyFoundationMove(state) !== null;
    }

    function computeMoveScoreDelta(state, source, dest, movedCards) {
        if (dest.zone === 'foundation') {
            return 15;
        }
        if (dest.zone === 'tableau') {
            const targetCol = state.tableau[dest.col];
            // Moving from a free cell onto tableau, or stacking onto a matching non-empty tableau column
            if (source.zone === 'freecell') return 5;
            if (targetCol && targetCol.length > 0) {
                // Only award +5 when genuinely consolidating (not shuffling between identical parent ranks)
                if (source.zone === 'tableau' && source.cardIndex > 0) {
                    const prevParent = state.tableau[source.col][source.cardIndex - 1];
                    const nextParent = targetCol[targetCol.length - 1];
                    if (
                        prevParent &&
                        nextParent &&
                        getRankValue(prevParent) === getRankValue(nextParent) &&
                        getSuitColor(prevParent.suit) === getSuitColor(nextParent.suit)
                    ) {
                        return 0;
                    }
                }
                return 5;
            }
        }
        return 0;
    }

    function applyMove(state, source, dest, options = {}) {
        if (!canExecuteMove(state, source, dest)) {
            return { ok: false, state };
        }
        const recordUndo = options.recordUndo !== false;
        const countAsMove = options.countAsMove !== false;
        const cards = getSourceCards(state, source);
        const scoreDelta = computeMoveScoreDelta(state, source, dest, cards);

        if (recordUndo) {
            state.undoStack.push(cloneState(state));
        }

        // Remove from source
        if (source.zone === 'freecell') {
            state.freeCells[source.index] = null;
        } else if (source.zone === 'foundation') {
            state.foundations[source.index].pop();
        } else if (source.zone === 'tableau') {
            state.tableau[source.col].splice(source.cardIndex, cards.length);
        }

        // Add to destination
        if (dest.zone === 'freecell') {
            state.freeCells[dest.index] = cards[0];
        } else if (dest.zone === 'foundation') {
            state.foundations[dest.index].push(cards[0]);
        } else if (dest.zone === 'tableau') {
            for (const c of cards) {
                state.tableau[dest.col].push(c);
            }
        }

        state.score = Math.max(0, state.score + scoreDelta);
        if (countAsMove) {
            state.moves += 1;
        }

        const isWin = getTotalFoundationCount(state) === 52;
        return {
            ok: true,
            movedCards: cards,
            scoreDelta,
            isWin
        };
    }

    function undoMove(state) {
        if (!state || !state.undoStack || state.undoStack.length === 0) {
            return false;
        }
        const prev = state.undoStack.pop();
        state.tableau = prev.tableau;
        state.freeCells = prev.freeCells;
        state.foundations = prev.foundations;
        state.moves = prev.moves;
        // Apply -1 penalty per Undo (clamped to >= 0)
        state.score = Math.max(0, prev.score - 1);
        return true;
    }

    /**
     * Find the smartest valid Hint move in priority order:
     * 1. Foundation move (any legal foundation placement)
     * 2. Free Cell -> matching non-empty Tableau column
     * 3. Tableau sequence -> matching non-empty Tableau column (skipping useless same-rank swaps)
     * 4. Free Cell -> empty Tableau column
     * 5. Tableau partial stack -> empty Tableau column (to expose buried cards)
     * 6. Tableau top card -> open Free Cell (preferring cards that expose an Ace or lower card)
     */
    function findBestHint(state) {
        if (!state || state.completed) return null;

        // 1. Any legal foundation move
        const fMove = findAnyFoundationMove(state);
        if (fMove) {
            return {
                source: fMove.source,
                dest: fMove.dest,
                label: `Send ${fMove.card.rank}${fMove.card.suitSymbol || ''} to Foundation`
            };
        }

        // 2. Free Cell -> matching non-empty Tableau column
        for (let i = 0; i < 4; i++) {
            const card = state.freeCells[i];
            if (!card) continue;
            for (let col = 0; col < 8; col++) {
                if (state.tableau[col].length === 0) continue;
                if (canPlaceOnTableauColumn([card], col, state)) {
                    return {
                        source: { zone: 'freecell', index: i },
                        dest: { zone: 'tableau', col },
                        label: `Move ${card.rank}${card.suitSymbol || ''} from Free Cell to Col ${col + 1}`
                    };
                }
            }
        }

        // 3. Tableau -> matching non-empty Tableau column (skip horizontal equivalent parent swap)
        for (let col = 0; col < 8; col++) {
            const pile = state.tableau[col];
            if (pile.length === 0) continue;
            // Find the longest valid movable tail starting as high as possible
            for (let idx = 0; idx < pile.length; idx++) {
                const sub = pile.slice(idx);
                if (!isValidTableauSequence(sub)) continue;
                for (let destCol = 0; destCol < 8; destCol++) {
                    if (destCol === col || state.tableau[destCol].length === 0) continue;
                    if (!canPlaceOnTableauColumn(sub, destCol, state)) continue;
                    // Avoid pointless swap if card is already on a valid parent of identical rank
                    if (idx > 0) {
                        const curParent = pile[idx - 1];
                        const nextParent = state.tableau[destCol][state.tableau[destCol].length - 1];
                        if (
                            getSuitColor(curParent.suit) !== getSuitColor(sub[0].suit) &&
                            getRankValue(curParent) === getRankValue(sub[0]) + 1 &&
                            getRankValue(curParent) === getRankValue(nextParent)
                        ) {
                            continue;
                        }
                    }
                    return {
                        source: { zone: 'tableau', col, cardIndex: idx },
                        dest: { zone: 'tableau', col: destCol },
                        label: `Stack ${sub[0].rank}${sub[0].suitSymbol || ''} onto Col ${destCol + 1}`
                    };
                }
            }
        }

        // 4. Free Cell -> empty Tableau column
        const emptyColIdx = state.tableau.findIndex(c => c.length === 0);
        if (emptyColIdx !== -1) {
            for (let i = 0; i < 4; i++) {
                const card = state.freeCells[i];
                if (card) {
                    return {
                        source: { zone: 'freecell', index: i },
                        dest: { zone: 'tableau', col: emptyColIdx },
                        label: `Drop ${card.rank}${card.suitSymbol || ''} into Open Col ${emptyColIdx + 1}`
                    };
                }
            }
            // 5. Partial Tableau stack -> empty Tableau column (only if idx > 0 so it uncovers cards)
            for (let col = 0; col < 8; col++) {
                const pile = state.tableau[col];
                for (let idx = 1; idx < pile.length; idx++) {
                    const sub = pile.slice(idx);
                    if (isValidTableauSequence(sub) && canPlaceOnTableauColumn(sub, emptyColIdx, state)) {
                        return {
                            source: { zone: 'tableau', col, cardIndex: idx },
                            dest: { zone: 'tableau', col: emptyColIdx },
                            label: `Move ${sub[0].rank}${sub[0].suitSymbol || ''} to Open Col ${emptyColIdx + 1}`
                        };
                    }
                }
            }
        }

        // 6. Tableau top card -> open Free Cell (prefer uncovering an Ace/low card)
        const emptyFcIdx = state.freeCells.findIndex(c => c === null);
        if (emptyFcIdx !== -1) {
            let bestCol = -1;
            let bestUncoveredRank = Infinity;
            for (let col = 0; col < 8; col++) {
                const pile = state.tableau[col];
                if (pile.length <= 1) continue;
                const uncoveredRank = getRankValue(pile[pile.length - 2]);
                if (uncoveredRank < bestUncoveredRank) {
                    bestUncoveredRank = uncoveredRank;
                    bestCol = col;
                }
            }
            if (bestCol === -1) {
                bestCol = state.tableau.findIndex(p => p.length > 0);
            }
            if (bestCol !== -1) {
                const pile = state.tableau[bestCol];
                const topCard = pile[pile.length - 1];
                return {
                    source: { zone: 'tableau', col: bestCol, cardIndex: pile.length - 1 },
                    dest: { zone: 'freecell', index: emptyFcIdx },
                    label: `Park ${topCard.rank}${topCard.suitSymbol || ''} in Free Cell`
                };
            }
        }

        return null;
    }

    function calculateSpeedBonus(elapsedSeconds) {
        const secs = Math.max(0, Number(elapsedSeconds) || 0);
        return Math.max(0, Math.round(400 - secs * 1.2));
    }

    function getFreeCellRankTier(score) {
        if (score >= 1100) return { code: 'S', label: '[S] GRANDMASTER', color: 'text-neon' };
        if (score >= 900) return { code: 'A', label: '[A] SHARK', color: 'text-cyan-400' };
        if (score >= 720) return { code: 'B', label: '[B] OPERATOR', color: 'text-amber-400' };
        return { code: 'C', label: '[C] SOLVED', color: 'text-slate-200' };
    }

    function formatTimeMMSS(seconds) {
        const s = Math.max(0, Math.floor(Number(seconds) || 0));
        const mins = Math.floor(s / 60);
        const rem = s % 60;
        return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }

    return {
        SUIT_ORDER,
        getRankValue,
        getSuitColor,
        createGameStateFromDeck,
        isValidTableauSequence,
        getMaxSupermoveSize,
        canMoveToFoundation,
        findMatchingFoundationIndex,
        canPlaceOnTableauColumn,
        getSourceCards,
        isMovableSource,
        canExecuteMove,
        findSmartDestination,
        isSafeForAutoFoundation,
        findNextSafeFoundationMove,
        findAnyFoundationMove,
        getTotalFoundationCount,
        canAutoComplete,
        applyMove,
        undoMove,
        findBestHint,
        calculateSpeedBonus,
        getFreeCellRankTier,
        formatTimeMMSS
    };
});
