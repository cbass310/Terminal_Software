import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCashFlowForecast,
  compareDebtStrategies,
  computeDashboardPacing,
  detectRecurringAndPriceHikes,
  filterHouseholdTransactions,
  simulateDebtPayoff,
} from './v12Engine';
import type {
  Account,
  BudgetComputedStatus,
  DebtItem,
  MembershipSubscription,
  PropertyAsset,
  Transaction,
} from '../types/finance';

test('v1.2 Debt Payoff: Avalanche beats Snowball on interest, rolls freed minimums forward, and flags negative amortization without hanging', () => {
  const debts: DebtItem[] = [
    {
      id: 'd-small',
      name: 'Store Card',
      type: 'Credit Card',
      currentBalance: 800,
      apr: 14,
      minimumPayment: 40,
    },
    {
      id: 'd-high-apr',
      name: 'Rewards Card',
      type: 'Credit Card',
      currentBalance: 3200,
      apr: 26,
      minimumPayment: 95,
    },
  ];

  const comparison = compareDebtStrategies(debts, 200, '2026-12-01');
  assert.equal(comparison.avalanche.hitCap, false);
  assert.equal(comparison.snowball.hitCap, false);
  // Snowball clears smallest balance first
  assert.equal(comparison.snowball.firstWinDebtId, 'd-small');
  // Avalanche clears highest APR first and pays <= Snowball interest
  assert.equal(comparison.avalanche.firstWinDebtId, 'd-high-apr');
  assert.ok(comparison.avalanche.totalInterestPaid <= comparison.snowball.totalInterestPaid);
  assert.ok(comparison.avalancheMonthsSaved > 0);
  assert.ok(comparison.avalancheInterestSaved > 0);

  // Negative amortization guard: $10,000 at 24% APR => $200/mo interest, min payment $150/mo
  const negDebts: DebtItem[] = [
    {
      id: 'd-neg',
      name: 'High APR Trap',
      type: 'Credit Card',
      currentBalance: 10000,
      apr: 24,
      minimumPayment: 150,
    },
  ];
  const negResult = simulateDebtPayoff(negDebts, 0, 'minimums_only', '2026-12-01');
  assert.deepEqual(negResult.negativeAmortizationDebtIds, ['d-neg']);
  assert.equal(negResult.hitCap, true);
  assert.equal(negResult.monthsToPayoff, 600);
  assert.ok(Number.isFinite(negResult.totalInterestPaid));
});

test('v1.2 Cash Flow Calendar: projects day-by-day balances across biweekly paydays and monthly subscriptions and flags low-balance days', () => {
  const accounts: Account[] = [
    {
      id: 'acc-chk',
      name: 'Checking',
      institution: 'Chase',
      type: 'cash',
      subtype: 'checking',
      mask: '1234',
      balance: 500,
      lastSynced: '2026-12-01',
    },
  ];
  const subscriptions: MembershipSubscription[] = [
    {
      id: 'sub-rent',
      name: 'Rent',
      amount: 400,
      billingCycle: 'monthly',
      nextRenewalDate: '2026-12-03',
      reminderDaysBefore: 3,
      autoRenew: true,
      status: 'active',
    },
  ];

  const forecast = buildCashFlowForecast({
    accounts,
    paySchedules: [
      {
        id: 'pay-1',
        name: 'Paycheck',
        amount: 1000,
        frequency: 'biweekly',
        nextPayDate: '2026-12-05',
      },
    ],
    plannedItems: [],
    subscriptions,
    bills: [],
    settings: { lowBalanceThreshold: 300, isolatePropertyCashFlow: false },
    startDate: '2026-12-01',
    horizonDays: 30,
  });

  // Dec 1: $500, Dec 3: $500 - $400 = $100 (LOW!), Dec 5: $100 + $1000 = $1100, Dec 19: $2100
  const dec3 = forecast.days.find((d) => d.date === '2026-12-03');
  const dec5 = forecast.days.find((d) => d.date === '2026-12-05');
  const dec19 = forecast.days.find((d) => d.date === '2026-12-19');
  assert.equal(dec3?.endingBalance, 100);
  assert.equal(dec3?.isLowBalance, true);
  assert.equal(dec5?.endingBalance, 1100);
  assert.equal(dec19?.endingBalance, 2100);
  assert.equal(forecast.lowestBalance, 100);
  assert.equal(forecast.lowestBalanceDate, '2026-12-03');
  assert.ok(forecast.lowBalanceDayCount >= 2);
  assert.equal(forecast.nextPayday?.date, '2026-12-05');
  assert.equal(forecast.nextPayday?.daysAway, 4);
});

test('v1.2 Dashboard Pacing: handles Day 1 of month and $0 budgets cleanly with zero NaN/Infinity', () => {
  const zeroBudgetPacing = computeDashboardPacing({
    budgetStatuses: [],
    transactions: [],
    yearMonth: '2026-12',
    todayIso: '2026-12-01',
  });
  assert.equal(zeroBudgetPacing.dayOfMonth, 1);
  assert.equal(zeroBudgetPacing.daysInMonth, 31);
  assert.equal(zeroBudgetPacing.percentBudgetSpent, 0);
  assert.equal(zeroBudgetPacing.dailySafeSpend, 0);
  assert.equal(zeroBudgetPacing.projectedEndOfMonthSpend, 0);
  assert.equal(zeroBudgetPacing.status, 'on_track');
  assert.ok(Number.isFinite(zeroBudgetPacing.paceDeltaPercent));

  const budgets: BudgetComputedStatus[] = [
    {
      id: 'b-1',
      category: 'Dining Out',
      baseLimit: 1000,
      rolloverAmount: 0,
      effectiveLimit: 1000,
      spent: 250,
      remaining: 750,
      overBy: 0,
      percentUsed: 25,
      colorState: 'emerald',
      rolloverEnabled: false,
      kind: 'expense',
    },
  ];
  const txs: Transaction[] = [
    {
      id: 't-1',
      date: '2026-12-01',
      rawDescription: 'DINNER',
      cleanMerchant: 'Dinner',
      amount: 250,
      type: 'expense',
      category: 'Dining Out',
      accountId: 'a1',
      accountName: 'Checking',
    },
  ];
  const day1 = computeDashboardPacing({
    budgetStatuses: budgets,
    transactions: txs,
    yearMonth: '2026-12',
    todayIso: '2026-12-01',
  });
  assert.equal(day1.status, 'over_pace');
  assert.equal(day1.remainingAllowance, 750);
  assert.equal(day1.projectedEndOfMonthSpend, 7750);
  assert.ok(Number.isFinite(day1.dailySafeSpend) && day1.dailySafeSpend > 0);
});

test('v1.2 Property P&L Isolation & Recurring/Price-Hike Detector', () => {
  const properties: PropertyAsset[] = [
    { id: 'prop-1', name: '123 Oak St', estimatedValue: 350000, mortgageBalance: 200000 },
  ];
  const txs: Transaction[] = [
    {
      id: 't-rent',
      date: '2026-12-01',
      rawDescription: 'TENANT RENT',
      cleanMerchant: 'Tenant Rent',
      amount: 2200,
      type: 'income',
      category: 'Rental Income',
      accountId: 'a1',
      accountName: 'Checking',
      propertyId: 'prop-1',
    },
    {
      id: 't-rep',
      date: '2026-12-05',
      rawDescription: 'PLUMBER REPAIR',
      cleanMerchant: 'Plumber',
      amount: 350,
      type: 'expense',
      category: 'Property Expenses',
      accountId: 'a1',
      accountName: 'Checking',
      propertyId: 'prop-1',
    },
    {
      id: 't-spot-1',
      date: '2026-10-10',
      rawDescription: 'SPOTIFY USA',
      cleanMerchant: 'Spotify',
      amount: 11.99,
      type: 'expense',
      category: 'Subscriptions',
      accountId: 'a1',
      accountName: 'Checking',
    },
    {
      id: 't-spot-2',
      date: '2026-11-10',
      rawDescription: 'SPOTIFY USA',
      cleanMerchant: 'Spotify',
      amount: 11.99,
      type: 'expense',
      category: 'Subscriptions',
      accountId: 'a1',
      accountName: 'Checking',
    },
    {
      id: 't-nf-new',
      date: '2026-12-12',
      rawDescription: 'NETFLIX.COM',
      cleanMerchant: 'Netflix',
      amount: 17.99,
      type: 'expense',
      category: 'Subscriptions',
      accountId: 'a1',
      accountName: 'Checking',
    },
  ];

  // Isolation ON excludes property-tagged txs; OFF keeps them
  assert.equal(filterHouseholdTransactions(txs, true, properties).length, 3);
  assert.equal(filterHouseholdTransactions(txs, false, properties).length, 5);

  const subs: MembershipSubscription[] = [
    {
      id: 'sub-nf',
      name: 'Netflix',
      amount: 15.49,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-12',
      reminderDaysBefore: 3,
      autoRenew: true,
      status: 'active',
    },
  ];

  const detected = detectRecurringAndPriceHikes({
    transactions: txs,
    subscriptions: subs,
    dismissedMerchantKeys: [],
  });
  assert.equal(detected.untrackedSuggestions.length, 1);
  assert.equal(detected.untrackedSuggestions[0].displayName, 'Spotify');
  assert.equal(detected.priceIncreaseAlerts.length, 1);
  assert.equal(detected.priceIncreaseAlerts[0].subscriptionName, 'Netflix');
  assert.equal(detected.priceIncreaseAlerts[0].dollarIncrease, 2.5);
});
