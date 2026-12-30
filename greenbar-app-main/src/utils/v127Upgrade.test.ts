import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  Account,
  BudgetCategory,
  ContributionTargetConfig,
  DedicatedFund,
  FinancialGoal,
  PropertyAsset,
  Transaction,
} from '../types/finance.ts';
import {
  applyAccountBalanceForAddedTransaction,
  applyManualBalanceAnchor,
  calculateNetWorth,
  computeBudgetStatuses,
  computeContributionTrackerSummaries,
  computeGoalProgressList,
  computeMonthlyIncomeBudget,
  resolveDefaultContributionDirection,
  unlinkContributionTargetFromTransactions,
} from './financeEngine.ts';
import { buildTransactionUpdatePayload } from '../lib/supabase.ts';

// =====================================================================
// FIX 1: BUDGET -> INCOME SECTION RECONCILIATION
// =====================================================================

test('computeMonthlyIncomeBudget reconciles Income rows, Other/Uncategorized catch-all, Total Income, and Left to Budget to the penny', () => {
  const budgets: BudgetCategory[] = [
    {
      id: 'b-pay',
      category: 'Paychecks',
      monthlyLimit: 5000,
      rolloverEnabled: false,
      kind: 'income',
      group: 'Income',
    },
    {
      id: 'b-rent',
      category: 'Rent',
      monthlyLimit: 2200,
      rolloverEnabled: false,
      kind: 'expense',
      group: 'Housing',
    },
    {
      id: 'b-groceries',
      category: 'Groceries',
      monthlyLimit: 600,
      rolloverEnabled: false,
      kind: 'expense',
      group: 'Food & Dining',
    },
  ];

  const accounts: Account[] = [
    {
      id: 'acc-chk',
      name: 'Chase Checking',
      institution: 'Chase',
      type: 'cash',
      subtype: 'checking',
      mask: '1234',
      balance: 4500,
      lastSynced: 'now',
    },
    {
      id: 'acc-cc',
      name: 'Amex Gold',
      institution: 'American Express',
      type: 'credit',
      subtype: 'credit_card',
      mask: '9999',
      balance: 800,
      lastSynced: 'now',
    },
  ];

  const dedicatedFunds: DedicatedFund[] = [
    {
      id: 'fund-tuition',
      name: 'Tuition Fund',
      color: 'emerald',
      icon: 'graduation-cap',
      excludeFromGeneralBudget: true,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];

  const properties: PropertyAsset[] = [
    {
      id: 'prop-1',
      name: 'Oak Duplex',
      estimatedValue: 320000,
      mortgageBalance: 200000,
      monthlyRentTarget: 2400,
    },
  ];

  const transactions: Transaction[] = [
    // Paycheck matching Paychecks row (exceeds planned $5,000 by $350.55)
    {
      id: 'tx-pay1',
      date: '2026-12-01',
      rawDescription: 'ACME CORP PAYROLL',
      cleanMerchant: 'Acme Payroll',
      amount: 5350.55,
      type: 'income',
      transactionKind: 'income',
      category: 'Paychecks',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
    },
    // Uncategorized / deleted category genuine income -> lands in Other / Uncategorized Income row
    {
      id: 'tx-side',
      date: '2026-12-10',
      rawDescription: 'DESIGN CONSULTING',
      cleanMerchant: 'Freelance Client',
      amount: 425.25,
      type: 'income',
      transactionKind: 'income',
      category: 'Uncategorized',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
    },
    // MUST BE EXCLUDED from Budget Income:
    // 1. Transfer In linked to Investment
    {
      id: 'tx-xfer',
      date: '2026-12-11',
      rawDescription: 'VANGUARD TRANSFER',
      cleanMerchant: 'Vanguard',
      amount: 1000,
      type: 'income',
      transactionKind: 'transfer_in',
      category: 'Transfer',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
      contributionTargetType: 'goal',
      contributionTargetId: 'goal-ef',
      contributionDirection: 'withdrawal',
    },
    // 2. CC Payment
    {
      id: 'tx-ccpay',
      date: '2026-12-12',
      rawDescription: 'ONLINE PAYMENT THANK YOU',
      cleanMerchant: 'Amex Payment',
      amount: 500,
      type: 'income',
      transactionKind: 'cc_payment',
      category: 'Transfer',
      accountId: 'acc-cc',
      accountName: 'Amex Gold',
    },
    // 3. Refund / Payback Credit
    {
      id: 'tx-refund',
      date: '2026-12-13',
      rawDescription: 'WHOLE FOODS REFUND',
      cleanMerchant: 'Whole Foods',
      amount: 45,
      type: 'income',
      transactionKind: 'refund',
      category: 'Groceries',
      accountId: 'acc-cc',
      accountName: 'Amex Gold',
      isReimbursement: true,
    },
    // 4. Dedicated Fund excluded income
    {
      id: 'tx-fund-inc',
      date: '2026-12-14',
      rawDescription: 'STIPEND DEPOSIT',
      cleanMerchant: 'University',
      amount: 900,
      type: 'income',
      transactionKind: 'income',
      category: 'Paychecks',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
      dedicatedFundId: 'fund-tuition',
    },
    // 5. Rental property income when isolateRentals=true
    {
      id: 'tx-rent-inc',
      date: '2026-12-15',
      rawDescription: 'TENANT ZELLE RENT',
      cleanMerchant: 'Oak Tenant',
      amount: 2400,
      type: 'income',
      transactionKind: 'income',
      category: 'Rental Income',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
      propertyId: 'prop-1',
    },
  ];

  const result = computeMonthlyIncomeBudget({
    transactions,
    budgets,
    dedicatedFunds,
    monthKey: '2026-12',
    isolateRentals: true,
    properties,
    accounts,
  });

  // Visible rows: Paychecks + Other / Uncategorized Income
  assert.equal(result.rows.length, 2);
  const payRow = result.rows.find((r) => r.category === 'Paychecks')!;
  const catchAllRow = result.rows.find((r) => r.isCatchAll)!;
  assert.equal(payRow.planned, 5000);
  assert.equal(payRow.actual, 5350.55);
  assert.equal(payRow.variance, 350.55);

  assert.equal(catchAllRow.category, 'Other / Uncategorized Income');
  assert.equal(catchAllRow.planned, 0);
  assert.equal(catchAllRow.actual, 425.25);
  assert.equal(catchAllRow.variance, 425.25);

  // Exact footer & summary reconciliation invariants
  const sumPlanned = Number(result.rows.reduce((s, r) => s + r.planned, 0).toFixed(2));
  const sumActual = Number(result.rows.reduce((s, r) => s + r.actual, 0).toFixed(2));
  assert.equal(result.totalPlanned, 5000);
  assert.equal(result.totalActual, 5775.8);
  assert.equal(sumPlanned, result.totalPlanned);
  assert.equal(sumActual, result.totalActual);
  assert.equal(result.totalVariance, 775.8);
  assert.equal(result.extraIncome, 775.8);
  assert.equal(result.effectiveIncome, 5775.8);
  assert.equal(result.totalPlannedExpenses, 2800);
  // Extra income increases Left to Budget rather than subtracting!
  assert.equal(result.leftToBudget, Number((5775.8 - 2800).toFixed(2)));
  assert.equal(result.excludedDedicatedFundIncome, 900);
  assert.equal(result.excludedRentalIncome, 2400);
});

// =====================================================================
// FIX 2: MANUAL CURRENT BALANCE FOR CREDIT CARDS (STICKY ANCHOR)
// =====================================================================

test('applyManualBalanceAnchor normalizes Credit Card input, persists across existing tx, adjusts accurately on new charges/payments, and reconciles Net Worth', () => {
  const existingCard: Account = {
    id: 'acc-amex',
    name: 'Amex Gold',
    institution: 'American Express',
    type: 'credit',
    subtype: 'credit_card',
    mask: '4321',
    balance: 200,
    lastSynced: 'now',
  };
  const checking: Account = {
    id: 'acc-chk',
    name: 'Chase Checking',
    institution: 'Chase',
    type: 'cash',
    subtype: 'checking',
    mask: '1111',
    balance: 5000,
    lastSynced: 'now',
  };

  // Suppose user already imported a $200 historical charge earlier
  const historicalTxs: Transaction[] = [
    {
      id: 'tx-old',
      date: '2026-12-01',
      rawDescription: 'OLD CHARGE',
      cleanMerchant: 'Old Merchant',
      amount: 200,
      type: 'expense',
      transactionKind: 'expense',
      category: 'Dining Out',
      accountId: 'acc-amex',
      accountName: 'Amex Gold',
    },
  ];

  // User types "-1450.00" (or "1450.00") as current balance owed
  const anchoredCard = applyManualBalanceAnchor(existingCard, -1450, historicalTxs);
  assert.equal(anchoredCard.balance, 1450); // never inverted into asset
  assert.equal(anchoredCard.manualBalanceOverride, 1450);
  assert.equal(anchoredCard.startingBalance, 1250); // 1250 + 200 existing charge = 1450

  // Net worth reflects $5,000 cash - $1,450 debt = $3,550
  const nw1 = calculateNetWorth([checking, anchoredCard]);
  assert.equal(nw1.creditDebtTotal, 1450);
  assert.equal(nw1.totalDebt, 1450);
  assert.equal(nw1.netWorth, 3550);

  // Subsequent NEW charge of $80 increases balance owed to $1,530
  const afterCharge = applyAccountBalanceForAddedTransaction([checking, anchoredCard], {
    accountId: 'acc-amex',
    type: 'expense',
    amount: 80,
  });
  assert.equal(afterCharge.find((a) => a.id === 'acc-amex')?.balance, 1530);

  // Subsequent NEW refund/CC payment of $300 reduces balance owed to $1,230
  const afterPayment = applyAccountBalanceForAddedTransaction(afterCharge, {
    accountId: 'acc-amex',
    type: 'income',
    amount: 300,
  });
  assert.equal(afterPayment.find((a) => a.id === 'acc-amex')?.balance, 1230);
});

// =====================================================================
// FEATURE 3: INVESTMENT & SAVINGS CONTRIBUTION TRACKER
// =====================================================================

test('resolveDefaultContributionDirection distinguishes Checking vs Investment/Savings accounts cleanly', () => {
  const checking: Pick<Account, 'type' | 'subtype'> = { type: 'cash', subtype: 'checking' };
  const hysa: Pick<Account, 'type' | 'subtype'> = { type: 'cash', subtype: 'savings' };
  const brokerage: Pick<Account, 'type' | 'subtype'> = {
    type: 'investment',
    subtype: 'brokerage',
  };

  assert.equal(resolveDefaultContributionDirection(checking, 'transfer_out'), 'contribution');
  assert.equal(resolveDefaultContributionDirection(checking, 'transfer_in'), 'withdrawal');
  assert.equal(resolveDefaultContributionDirection(brokerage, 'transfer_in'), 'contribution');
  assert.equal(resolveDefaultContributionDirection(brokerage, 'transfer_out'), 'withdrawal');
  assert.equal(resolveDefaultContributionDirection(hysa, 'transfer_in'), 'contribution');
});

test('Contribution Tracker tracks Monthly/YTD/All-Time net, prevents double-counting expenses/income/linked goal balances, syncs Budget rows, and safely unlinks on delete', () => {
  const accounts: Account[] = [
    {
      id: 'acc-chk',
      name: 'Chase Checking',
      institution: 'Chase',
      type: 'cash',
      subtype: 'checking',
      mask: '1001',
      balance: 8000,
      lastSynced: 'now',
    },
    {
      id: 'acc-hysa',
      name: 'Ally HYSA',
      institution: 'Ally',
      type: 'cash',
      subtype: 'savings',
      mask: '2002',
      balance: 4000,
      lastSynced: 'now',
    },
    {
      id: 'acc-roth',
      name: 'Vanguard Roth IRA',
      institution: 'Vanguard',
      type: 'investment',
      subtype: 'retirement',
      mask: '3003',
      balance: 15000,
      lastSynced: 'now',
    },
  ];

  const goals: FinancialGoal[] = [
    {
      id: 'goal-ef',
      name: 'Emergency Fund',
      categoryType: 'Emergency Fund',
      targetAmount: 10000,
      monthlyContribution: 500,
      linkedAccountIds: ['acc-hysa'], // $4,000 live account balance
      includeLinkedTransfersInProgress: true,
    },
  ];

  const contributionTargets: ContributionTargetConfig[] = [
    {
      id: 'investment:acc-roth',
      targetType: 'investment',
      targetId: 'acc-roth',
      monthlyTarget: 583.33,
      annualLimit: 7000,
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];

  const budgets: BudgetCategory[] = [
    {
      id: 'b-pay',
      category: 'Paychecks',
      monthlyLimit: 6000,
      rolloverEnabled: false,
      kind: 'income',
      group: 'Income',
    },
    {
      id: 'b-groceries',
      category: 'Groceries',
      monthlyLimit: 500,
      rolloverEnabled: false,
      kind: 'expense',
      group: 'Food & Dining',
    },
  ];

  const transactions: Transaction[] = [
    // Prior year 2025 contribution to Roth IRA
    {
      id: 'tx-2025-roth',
      date: '2025-11-15',
      rawDescription: 'VANGUARD ROTH',
      cleanMerchant: 'Vanguard',
      amount: 3000,
      type: 'expense',
      transactionKind: 'transfer_out',
      category: 'Transfer',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
      contributionTargetType: 'investment',
      contributionTargetId: 'acc-roth',
      contributionDirection: 'contribution',
    },
    // Earlier 2026 YTD contribution to Roth IRA
    {
      id: 'tx-ytd-roth',
      date: '2026-06-15',
      rawDescription: 'VANGUARD ROTH',
      cleanMerchant: 'Vanguard',
      amount: 2000,
      type: 'expense',
      transactionKind: 'transfer_out',
      category: 'Transfer',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
      contributionTargetType: 'investment',
      contributionTargetId: 'acc-roth',
      contributionDirection: 'contribution',
    },
    // Current month (2026-12) Roth contribution from Checking
    {
      id: 'tx-dec-roth',
      date: '2026-12-05',
      rawDescription: 'VANGUARD ROTH',
      cleanMerchant: 'Vanguard',
      amount: 600,
      type: 'expense',
      transactionKind: 'transfer_out',
      category: 'Transfer',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
      contributionTargetType: 'investment',
      contributionTargetId: 'acc-roth',
      contributionDirection: 'contribution',
    },
    // Current month (2026-12) Emergency Fund transfer:
    // One on Ally HYSA itself (already in Ally's $4,000 balance) + one external transfer from Checking (+$300)
    {
      id: 'tx-ef-same-acc',
      date: '2026-12-02',
      rawDescription: 'INTERNAL DEPOSIT',
      cleanMerchant: 'Ally Deposit',
      amount: 200,
      type: 'income',
      transactionKind: 'transfer_in',
      category: 'Transfer',
      accountId: 'acc-hysa',
      accountName: 'Ally HYSA',
      contributionTargetType: 'goal',
      contributionTargetId: 'goal-ef',
      contributionDirection: 'contribution',
    },
    {
      id: 'tx-ef-external',
      date: '2026-12-08',
      rawDescription: 'ALLY XFER',
      cleanMerchant: 'Ally Transfer',
      amount: 300,
      type: 'expense',
      transactionKind: 'transfer_out',
      category: 'Transfer',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
      contributionTargetType: 'goal',
      contributionTargetId: 'goal-ef',
      contributionDirection: 'contribution',
    },
    // Genuine grocery expense ($100) + paycheck ($6000) to confirm transfers are NOT double-counted
    {
      id: 'tx-groc',
      date: '2026-12-03',
      rawDescription: 'TRADER JOES',
      cleanMerchant: "Trader Joe's",
      amount: 100,
      type: 'expense',
      transactionKind: 'expense',
      category: 'Groceries',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
    },
    {
      id: 'tx-wage',
      date: '2026-12-01',
      rawDescription: 'PAYROLL',
      cleanMerchant: 'Employer',
      amount: 6000,
      type: 'income',
      transactionKind: 'income',
      category: 'Paychecks',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
    },
  ];

  // 1. Contribution Tracker math
  const tracker = computeContributionTrackerSummaries({
    transactions,
    accounts,
    goals,
    contributionTargets,
    monthKey: '2026-12',
  });
  const roth = tracker.summaries.find((s) => s.targetId === 'acc-roth')!;
  const ef = tracker.summaries.find((s) => s.targetId === 'goal-ef')!;

  assert.equal(roth.monthlyNet, 600);
  assert.equal(roth.ytdNet, 2600);
  assert.equal(roth.allTimeNet, 5600);
  assert.equal(roth.budgetStatusLabel, 'Target Met');

  assert.equal(ef.monthlyNet, 500);
  assert.equal(ef.budgetStatusLabel, 'Target Met');
  assert.equal(tracker.totalMonthlyPlanned, 1083.33);
  assert.equal(tracker.totalMonthlyNet, 1100);

  // 2. Zero double-counting in Budget Expenses & Earned Income
  const statuses = computeBudgetStatuses(budgets, transactions, '2026-12');
  const grocBudget = statuses.find((b) => b.category === 'Groceries')!;
  assert.equal(grocBudget.spent, 100); // transfers excluded from expense budget

  const incBudget = computeMonthlyIncomeBudget({
    transactions,
    budgets,
    accounts,
    goals,
    contributionTargets,
    monthKey: '2026-12',
  });
  assert.equal(incBudget.totalActual, 6000); // $200 transfer_in NOT counted as wage income
  assert.equal(incBudget.goalContributions, 1083.33);

  // 3. Goal progress avoids double-counting linked account deposit ($200 on acc-hysa) while counting external transfer ($300 from acc-chk)
  const goalProg = computeGoalProgressList(goals, accounts, transactions)[0];
  assert.equal(goalProg.linkedTransfersNet, 500);
  assert.equal(goalProg.currentAmount, 4300); // $4,000 Ally HYSA + $300 external transfer

  // 4. Safe cleanup when deleting Goal/Account clears links without deleting transactions
  const unlinkedGoalTxs = unlinkContributionTargetFromTransactions(transactions, 'goal', 'goal-ef');
  assert.equal(unlinkedGoalTxs.length, transactions.length);
  assert.equal(
    unlinkedGoalTxs.filter((t) => t.contributionTargetId === 'goal-ef').length,
    0
  );
  assert.equal(
    unlinkedGoalTxs.filter((t) => t.contributionTargetId === 'acc-roth').length,
    3
  );

  // 5. Supabase transaction update payload carries contribution columns cleanly
  const payload = buildTransactionUpdatePayload(transactions[2]);
  assert.equal(payload.contribution_target_type, 'investment');
  assert.equal(payload.contribution_target_id, 'acc-roth');
  assert.equal(payload.contribution_direction, 'contribution');
});
