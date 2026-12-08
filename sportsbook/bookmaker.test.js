import test from 'node:test';
import assert from 'node:assert/strict';
import {
    americanToImplied,
    shiftOdds,
    calculateNetLiability,
    stepLineTowardTrue,
    recordEscrowWager,
    settleMarketOutcome
} from './bookmaker.js';

test('americanToImplied converts positive and negative odds accurately', () => {
    assert.ok(Math.abs(americanToImplied(-110) - 0.5238) < 0.001);
    assert.ok(Math.abs(americanToImplied(150) - 0.4) < 0.001);
});

test('shiftOdds crosses the even-money boundary properly', () => {
    assert.equal(shiftOdds(-105, 'up'), 100);
    assert.equal(shiftOdds(100, 'down'), -105);
    assert.equal(shiftOdds(-110, 'up'), -105);
});

test('stepLineTowardTrue moves stale player line one step closer to true line', () => {
    assert.equal(stepLineTowardTrue(-110, -125), -115);
    assert.equal(stepLineTowardTrue(-125, -110), -120);
    assert.equal(stepLineTowardTrue(-110, -110), -110);
});

test('recordEscrowWager places bets into escrowHandle without inflating bankroll', () => {
    const state = {
        bankroll: 250000,
        escrowHandle: 0,
        marketEscrow: {},
        liabilities: {},
        sharpBans: {},
        upgrades: { autoLineSync: false, vigBoost: false },
        playerLines: { 'm1': { odds: -110 } }
    };

    const res = recordEscrowWager(state, 'm1', 1100, 'RETAIL');
    assert.equal(res.blocked, false);
    assert.equal(state.bankroll, 250000);
    assert.equal(state.escrowHandle, 1100);
    assert.equal(state.marketEscrow['m1'], 1100);
    assert.equal(state.liabilities['m1'], 1000);
});

test('recordEscrowWager blocks sharp syndicates and reduces retail volume by 20% when sharp ban is active', () => {
    const state = {
        bankroll: 250000,
        escrowHandle: 0,
        marketEscrow: {},
        liabilities: {},
        sharpBans: { 'm1': 3 },
        upgrades: { autoLineSync: false, vigBoost: false },
        playerLines: { 'm1': { odds: 100 } }
    };

    const sharpRes = recordEscrowWager(state, 'm1', 5000, 'SHARP_SYNDICATE');
    assert.equal(sharpRes.blocked, true);
    assert.equal(state.escrowHandle, 0);

    const retailRes = recordEscrowWager(state, 'm1', 500, 'RETAIL');
    assert.equal(retailRes.blocked, false);
    assert.equal(retailRes.wager, 400); // 20% lower retail volume
    assert.equal(state.escrowHandle, 400);
});

test('settleMarketOutcome pays winners from bankroll or absorbs losing escrow into bankroll', () => {
    const state = {
        bankroll: 250000,
        escrowHandle: 1000,
        marketEscrow: { 'm1': 600, 'm2': 400 },
        liabilities: { 'm1': 550, 'm2': 360 }
    };

    // House wins m1 -> absorbs $600 escrow into bankroll
    const lossSettlement = settleMarketOutcome(state, 'm1', false);
    assert.equal(lossSettlement.settled, true);
    assert.equal(state.bankroll, 250600);
    assert.equal(state.escrowHandle, 400);
    assert.equal(state.marketEscrow['m1'], 0);
    assert.equal(state.liabilities['m1'], 0);

    // Bettors win m2 -> house pays $360 liability from bankroll
    const winSettlement = settleMarketOutcome(state, 'm2', true);
    assert.equal(winSettlement.settled, true);
    assert.equal(state.bankroll, 250240);
    assert.equal(state.escrowHandle, 0);
    assert.equal(state.marketEscrow['m2'], 0);
    assert.equal(state.liabilities['m2'], 0);
});

test('calculateNetLiability applies +2% house margin when vigBoost is enabled', () => {
    const standardLiab = calculateNetLiability(1000, 100, false, 'RETAIL');
    const boostedLiab = calculateNetLiability(1000, 100, true, 'RETAIL');
    assert.equal(standardLiab, 1000);
    assert.equal(boostedLiab, 980);
});
