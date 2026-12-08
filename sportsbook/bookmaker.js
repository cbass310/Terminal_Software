// bookmaker.js - Pure two-sided bookmaking, settlement, line-sync, and defense math

export function americanToImplied(odds) {
    const num = parseInt(odds, 10);
    if (isNaN(num) || num === 0) return 0.5;
    if (num > 0) return 100 / (num + 100);
    return Math.abs(num) / (Math.abs(num) + 100);
}

export function shiftOdds(currentOdds, direction) {
    const odds = parseInt(currentOdds, 10);
    if (isNaN(odds)) return currentOdds;

    if (direction === 'up') {
        if (odds >= -105 && odds < 100) return 100;
        return odds + 5;
    } else {
        if (odds <= 105 && odds > -100) return -105;
        return odds - 5;
    }
}

export function formatAmericanOdds(odds) {
    const num = parseInt(odds, 10);
    if (isNaN(num)) return String(odds);
    return num > 0 ? `+${num}` : `${num}`;
}

export function calculateNetLiability(wager, americanOdds, vigBoost = false, bettorType = 'RETAIL') {
    const num = parseInt(americanOdds, 10);
    let rawProfit;
    if (isNaN(num) || num === 0) {
        rawProfit = wager * 0.91;
    } else if (num > 0) {
        rawProfit = wager * (num / 100);
    } else {
        rawProfit = wager * (100 / Math.abs(num));
    }

    // Vig Boost gives +2% house margin on retail/square bets (reduces payout liability by 2%)
    if (vigBoost && (bettorType === 'RETAIL' || bettorType === 'SQUARE')) {
        rawProfit = rawProfit * 0.98;
    }

    return Math.max(1, Math.round(rawProfit));
}

export function stepLineTowardTrue(playerOdds, trueOdds) {
    const p = parseInt(playerOdds, 10);
    const t = parseInt(trueOdds, 10);
    if (isNaN(p) || isNaN(t) || p === t) return p;
    return p < t ? shiftOdds(p, 'up') : shiftOdds(p, 'down');
}

export function recordEscrowWager(state, gameId, rawWager, bettorType) {
    const isBanned = (state.sharpBans?.[gameId] || 0) > 0;

    // If sharps are banned on this market, block sharp syndicate attacks
    if (bettorType === 'SHARP_SYNDICATE' && isBanned) {
        return {
            blocked: true,
            wager: 0,
            liabilityAdded: 0
        };
    }

    // Apply 20% lower retail volume on markets with active sharp ban
    let effectiveWager = rawWager;
    if (isBanned && (bettorType === 'RETAIL' || bettorType === 'SQUARE')) {
        effectiveWager = Math.max(10, Math.round(rawWager * 0.8));
    }

    // Vig Boost adds +2% house margin on retail/square handle
    const vigBoostActive = Boolean(state.upgrades?.vigBoost);
    if (vigBoostActive && (bettorType === 'RETAIL' || bettorType === 'SQUARE')) {
        effectiveWager = Math.round(effectiveWager * 1.02);
    }

    const odds = state.playerLines?.[gameId]?.odds ?? -110;
    const liabilityAdded = calculateNetLiability(
        effectiveWager,
        odds,
        vigBoostActive,
        bettorType
    );

    state.escrowHandle = (state.escrowHandle || 0) + effectiveWager;
    state.marketEscrow[gameId] = (state.marketEscrow[gameId] || 0) + effectiveWager;
    state.liabilities[gameId] = (state.liabilities[gameId] || 0) + liabilityAdded;

    return {
        blocked: false,
        wager: effectiveWager,
        liabilityAdded,
        isBanned
    };
}

export function settleMarketOutcome(state, gameId, bettorWins) {
    const escrow = state.marketEscrow?.[gameId] || 0;
    const liability = state.liabilities?.[gameId] || 0;

    if (escrow <= 0 && liability <= 0) {
        return { settled: false, escrow: 0, liability: 0, bankrollDelta: 0 };
    }

    let bankrollDelta = 0;
    if (bettorWins) {
        // Bettors win: escrow is returned to bettors and house pays net liability from bankroll
        state.bankroll -= liability;
        bankrollDelta = -liability;
    } else {
        // House wins: losing wagers in escrow are absorbed into house bankroll
        state.bankroll += escrow;
        bankrollDelta = escrow;
    }

    state.escrowHandle = Math.max(0, (state.escrowHandle || 0) - escrow);
    state.marketEscrow[gameId] = 0;
    state.liabilities[gameId] = 0;

    return {
        settled: true,
        bettorWins,
        escrow,
        liability,
        bankrollDelta
    };
}
