import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAccountImportFingerprints,
  computeBudgetStatuses,
  computeCashAvailabilityBreakdown,
  computeDedicatedFundLedgers,
  computeIncomeCategoryVariance,
  computeLeftToBudgetSummary,
  computeTransactionsMonthlySummary,
  findMatchingExistingAccount,
  parseStatementTextDeterministically,
  resolveTransactionKind,
  unlinkTransactionsFromFund,
} from './financeEngine';
import type {
  Account,
  BudgetCategory,
  DedicatedFund,
  Transaction,
} from '../types/finance';

test('v1.2.6 Fix 1: Income overage adds to Left to Budget and renders positive variance', () => {
  const varianceOver = computeIncomeCategoryVariance(1500, 1900);
  assert.equal(varianceOver.planned, 1500);
  assert.equal(varianceOver.actual, 1900);
  assert.equal(varianceOver.variance, 400);
  assert.equal(varianceOver.isOverage, true);
  assert.equal(varianceOver.extraAmount, 400);
  assert.equal(varianceOver.expectedRemaining, 0);
  assert.equal(varianceOver.progressPercent, 100);

  const varianceUnder = computeIncomeCategoryVariance(1500, 1200);
  assert.equal(varianceUnder.variance, -300);
  assert.equal(varianceUnder.isOverage, false);
  assert.equal(varianceUnder.extraAmount, 0);
  assert.equal(varianceUnder.expectedRemaining, 300);
  assert.equal(varianceUnder.progressPercent, 80);

  const budgets: BudgetCategory[] = [
    {
      id: 'b-inc',
      category: 'Income',
      monthlyLimit: 1500,
      rolloverEnabled: false,
      kind: 'income',
      group: 'Income',
    },
    {
      id: 'b-exp',
      category: 'Groceries',
      monthlyLimit: 1400,
      rolloverEnabled: false,
      kind: 'expense',
      group: 'Food & Dining',
    },
  ];
  const txs: Transaction[] = [
    {
      id: 'tx-pay',
      date: '2026-12-05',
      rawDescription: 'ACME PAYROLL',
      cleanMerchant: 'Acme Payroll',
      amount: 1900,
      type: 'income',
      transactionKind: 'income',
      category: 'Income',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
    },
  ];

  const statuses = computeBudgetStatuses(budgets, txs, '2026-12');
  const summary = computeLeftToBudgetSummary({
    budgets,
    budgetStatuses: statuses,
    transactions: txs,
    monthPrefix: '2026-12',
  });

  assert.equal(summary.plannedIncome, 1500);
  assert.equal(summary.actualGeneralIncome, 1900);
  assert.equal(summary.extraIncome, 400);
  assert.equal(summary.effectiveBudgetIncome, 1900);
  assert.equal(summary.totalPlannedExpenses, 1400);
  assert.equal(summary.leftToBudget, 500);
});

test('v1.2.6 Fix 2: Separate CC payments from directional transfers and stay neutral to Income/Expense', () => {
  const csv = [
    'Date,Description,Amount',
    '2026-12-02,AMEX EPAYMENT ACH PMT,-450.00',
    '2026-12-03,CITI CARD AUTOPAY,-300.00',
    '2026-12-04,ONLINE TRANSFER TO SAVINGS,-200.00',
    '2026-12-05,VENMO CASHOUT,120.00',
    '2026-12-06,AMAZON MARKETPLACE,-50.00',
    '2026-12-07,ACME PAYROLL DIRECT DEP,2000.00',
  ].join('\n');

  const parsed = parseStatementTextDeterministically(csv, [], undefined, {
    accountType: 'cash',
    importMode: 'checking_savings',
  });

  assert.equal(parsed.transactions.length, 6);

  const byMerchant = new Map(
    parsed.transactions.map((t) => [t.rawDescription, t])
  );

  const amex = byMerchant.get('AMEX EPAYMENT ACH PMT')!;
  const citi = byMerchant.get('CITI CARD AUTOPAY')!;
  const xferOut = byMerchant.get('ONLINE TRANSFER TO SAVINGS')!;
  const venmoIn = byMerchant.get('VENMO CASHOUT')!;
  const amazon = byMerchant.get('AMAZON MARKETPLACE')!;
  const payroll = byMerchant.get('ACME PAYROLL DIRECT DEP')!;

  assert.equal(amex.transactionKind, 'cc_payment');
  assert.equal(amex.category, 'Transfer');
  assert.equal(citi.transactionKind, 'cc_payment');
  assert.equal(citi.category, 'Transfer');
  assert.equal(xferOut.transactionKind, 'transfer_out');
  assert.equal(xferOut.type, 'expense');
  assert.equal(venmoIn.transactionKind, 'transfer_in');
  assert.equal(venmoIn.type, 'income');
  assert.equal(amazon.transactionKind, 'expense');
  assert.equal(payroll.transactionKind, 'income');

  const txsForSummary: Transaction[] = parsed.transactions.map((p, idx) => ({
    id: `tx-${idx}`,
    date: p.date,
    rawDescription: p.rawDescription,
    cleanMerchant: p.cleanMerchant,
    amount: p.amount,
    type: p.type,
    transactionKind: p.transactionKind,
    category: p.category,
    accountId: 'acc-chk',
    accountName: 'Checking',
    isReimbursement: p.isReimbursement,
  }));

  assert.equal(resolveTransactionKind(txsForSummary[0]), 'cc_payment');
  assert.equal(resolveTransactionKind(txsForSummary[2]), 'transfer_out');
  assert.equal(resolveTransactionKind(txsForSummary[3]), 'transfer_in');

  const summary = computeTransactionsMonthlySummary(txsForSummary);
  assert.equal(summary.totalInflow, 2000);
  assert.equal(summary.totalOutflow, 50);
  assert.equal(summary.netChange, 1950);
});

test('v1.2.6 Fix 3: Renaming an imported account preserves fingerprint matching on future CSV imports', () => {
  const initialFps = buildAccountImportFingerprints({
    accountName: 'Amex Credit Card ••1008',
    fileName: 'amex_dec_2026.csv',
    institutionId: 'amex',
    accountType: 'credit',
    mask: '1008',
  });

  const existingAccounts: Account[] = [
    {
      id: 'acc-amex',
      institution: 'American Express',
      institutionId: 'amex',
      name: 'Business Gold Reserve',
      mask: '1008',
      type: 'credit',
      subtype: 'credit_card',
      balance: 850,
      lastSynced: 'Just now',
      importFingerprints: initialFps,
    },
  ];

  const nextFps = buildAccountImportFingerprints({
    accountName: 'Amex Credit Card ••1008',
    fileName: 'amex_jan_2027.csv',
    institutionId: 'amex',
    accountType: 'credit',
    mask: '1008',
  });

  const matched = findMatchingExistingAccount(existingAccounts, {
    name: 'Amex Credit Card ••1008',
    type: 'credit',
    mask: '1008',
    institutionId: 'amex',
    importFingerprints: nextFps,
  });

  assert.ok(matched, 'Should match the user-renamed account via stored importFingerprints');
  assert.equal(matched?.id, 'acc-amex');
  assert.equal(matched?.name, 'Business Gold Reserve');
});

test('v1.2.6 Feature 4: Dedicated Funds track cumulative multi-year balance, isolate general budget, and reserve cash', () => {
  const accounts: Account[] = [
    {
      id: 'acc-chk',
      institution: 'Chase',
      name: 'Total Checking',
      mask: '4421',
      type: 'cash',
      subtype: 'checking',
      balance: 4000,
      lastSynced: 'Now',
    },
  ];

  const funds: DedicatedFund[] = [
    {
      id: 'fund-tuition',
      name: 'Tuition Vault',
      color: '#10b981',
      icon: 'graduation',
      targetAmount: 2000,
      excludeFromGeneralBudget: true,
      isArchived: false,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const budgets: BudgetCategory[] = [
    {
      id: 'b-inc',
      category: 'Income',
      monthlyLimit: 1500,
      rolloverEnabled: false,
      kind: 'income',
      group: 'Income',
    },
    {
      id: 'b-edu',
      category: 'Education',
      monthlyLimit: 400,
      rolloverEnabled: false,
      kind: 'expense',
      group: 'Other',
    },
  ];

  const transactions: Transaction[] = [
    // General budget transactions
    {
      id: 'tx-gen-inc',
      date: '2026-12-05',
      rawDescription: 'SALARY',
      cleanMerchant: 'Salary',
      amount: 1500,
      type: 'income',
      transactionKind: 'income',
      category: 'Income',
      accountId: 'acc-chk',
      accountName: 'Total Checking',
    },
    {
      id: 'tx-gen-exp',
      date: '2026-12-10',
      rawDescription: 'BOOKSTORE',
      cleanMerchant: 'Bookstore',
      amount: 100,
      type: 'expense',
      transactionKind: 'expense',
      category: 'Education',
      accountId: 'acc-chk',
      accountName: 'Total Checking',
    },
    // Multi-year Dedicated Fund ledger: +1000 - 300 + 75 + 225 = 1000
    {
      id: 'tx-fund-dep-1',
      date: '2026-12-12',
      rawDescription: 'SCHOLARSHIP REBATE',
      cleanMerchant: 'Scholarship Rebate',
      amount: 1000,
      type: 'income',
      transactionKind: 'income',
      category: 'Income',
      accountId: 'acc-chk',
      accountName: 'Total Checking',
      dedicatedFundId: 'fund-tuition',
    },
    {
      id: 'tx-fund-exp-1',
      date: '2026-12-20',
      rawDescription: 'WINTER TUITION INSTALLMENT',
      cleanMerchant: 'University Bursar',
      amount: 300,
      type: 'expense',
      transactionKind: 'expense',
      category: 'Education',
      accountId: 'acc-chk',
      accountName: 'Total Checking',
      dedicatedFundId: 'fund-tuition',
    },
    {
      id: 'tx-fund-ref-1',
      date: '2027-01-15',
      rawDescription: 'LAB FEE REFUND',
      cleanMerchant: 'University Bursar',
      amount: 75,
      type: 'income',
      transactionKind: 'refund',
      isReimbursement: true,
      category: 'Education',
      accountId: 'acc-chk',
      accountName: 'Total Checking',
      dedicatedFundId: 'fund-tuition',
    },
    {
      id: 'tx-fund-dep-2',
      date: '2027-02-02',
      rawDescription: 'TAX BONUS TRANSFER',
      cleanMerchant: 'State Refund',
      amount: 225,
      type: 'income',
      transactionKind: 'income',
      category: 'Income',
      accountId: 'acc-chk',
      accountName: 'Total Checking',
      dedicatedFundId: 'fund-tuition',
    },
  ];

  // 1. All-time cumulative fund balance across 2026 -> 2027
  const ledgers = computeDedicatedFundLedgers(funds, transactions, accounts);
  assert.equal(ledgers.length, 1);
  assert.equal(ledgers[0].totalFunded, 1225);
  assert.equal(ledgers[0].totalSpent, 300);
  assert.equal(ledgers[0].totalRefunded, 75);
  assert.equal(ledgers[0].availableBalance, 1000);
  assert.equal(ledgers[0].targetProgressPercent, 50);
  assert.equal(ledgers[0].linkedTransactionCount, 4);

  // 2. General budget excludes Dedicated Fund deposit & expense
  const statuses = computeBudgetStatuses(budgets, transactions, '2026-12', undefined, funds);
  const incStatus = statuses.find((b) => b.id === 'b-inc')!;
  const eduStatus = statuses.find((b) => b.id === 'b-edu')!;
  assert.equal(incStatus.spent, 1500);
  assert.equal(eduStatus.spent, 100);

  const ltb = computeLeftToBudgetSummary({
    budgets,
    budgetStatuses: statuses,
    transactions,
    monthPrefix: '2026-12',
    dedicatedFunds: funds,
    accounts,
  });
  assert.equal(ltb.actualGeneralIncome, 1500);
  assert.equal(ltb.leftToBudget, 1100); // 1500 - 400 (NOT 2500 - 400)

  // 3. Cash Availability Breakdown
  const cash = computeCashAvailabilityBreakdown(accounts, funds, transactions);
  assert.equal(cash.totalCash, 4000);
  assert.equal(cash.totalReservedFunds, 1000);
  assert.equal(cash.availableForGeneralSpending, 3000);

  // 4. Deleting a Dedicated Fund unlinks transactions without deleting them
  const afterUnlink = unlinkTransactionsFromFund(transactions, 'fund-tuition');
  assert.equal(afterUnlink.length, transactions.length);
  assert.equal(
    afterUnlink.filter((t) => Boolean(t.dedicatedFundId)).length,
    0
  );
});
