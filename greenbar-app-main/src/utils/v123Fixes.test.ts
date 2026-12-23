import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseUniversalPdfLines,
  reconstructLinesFromPdfItems,
} from './pdfStatementParser';
import {
  deleteBudgetCategoryCascade,
  filterHiddenBudgets,
  renameBudgetCategoryCascade,
  restoreHiddenDefaultBudget,
} from './budgetCrud';
import { detectRecurringAndPriceHikes } from './v12Engine';
import type { BudgetCategory, Transaction } from '../types/finance';

test('v1.2.3 Amex PDF fixture: trailing *, multi-line wrapped charge, $-22.10 credit, Payments section, and Total skipped', () => {
  const lines = [
    'American Express Blue Cash Preferred',
    'Closing Date 11/25/26',
    'Payments',
    '11/10/26\tONLINE PAYMENT - THANK YOU\t-$450.00',
    'New Charges',
    '11/14/26*\tUBER EATS\t$34.80',
    '11/16/26*\tDELTA AIR LINES',
    'ATLANTA GA',
    '1234567890\t$128.45',
    '11/18/26*\tAMAZON MARKETPLACE\t$-22.10',
    'Total New Charges\t$1,234.56',
  ];

  const result = parseUniversalPdfLines(lines, { accountType: 'credit' });
  assert.equal(result.transactions.length, 4);

  assert.equal(result.transactions[0].date, '2026-11-10');
  assert.equal(result.transactions[0].importRole, 'payment');
  assert.equal(result.transactions[0].category, 'Transfer');
  assert.equal(result.transactions[0].amount, 450);

  assert.equal(result.transactions[1].date, '2026-11-14');
  assert.equal(result.transactions[1].importRole, 'expense');
  assert.equal(result.transactions[1].amount, 34.8);

  assert.equal(result.transactions[2].date, '2026-11-16');
  assert.equal(result.transactions[2].importRole, 'expense');
  assert.equal(result.transactions[2].amount, 128.45);
  assert.ok(result.transactions[2].rawDescription.toUpperCase().includes('DELTA'));

  assert.equal(result.transactions[3].date, '2026-11-18');
  assert.equal(result.transactions[3].importRole, 'refund');
  assert.equal(result.transactions[3].isReimbursement, true);
  assert.equal(result.transactions[3].amount, 22.1);
});

test('v1.2.3 Chase PDF fixture: yearless 12/28 + 01/03 on Jan 2027 statement resolves Dec->Jan rollover', () => {
  const lines = [
    'Chase Sapphire Preferred',
    'Opening/Closing Date 12/16/2026 - 01/15/2027',
    'Purchases',
    '12/28\tWHOLE FOODS MARKET\t$64.20',
    '01/03\tSTARBUCKS COFFEE\t$6.75',
  ];
  const res = parseUniversalPdfLines(lines, { accountType: 'credit' });
  assert.equal(res.transactions.length, 2);
  assert.equal(res.transactions[0].date, '2026-12-28');
  assert.equal(res.transactions[0].amount, 64.2);
  assert.equal(res.transactions[1].date, '2027-01-03');
  assert.equal(res.transactions[1].amount, 6.75);
});

test('v1.2.3 Capital One PDF fixture: Dec 12 Dec 13 dual-date row strips post date cleanly', () => {
  const lines = [
    'Capital One Venture',
    'Statement Period: Dec 01, 2026 - Dec 31, 2026',
    'Transactions',
    'Dec 12\tDec 13\tTARGET STORE #1234\t$54.10',
  ];
  const res = parseUniversalPdfLines(lines, { accountType: 'credit' });
  assert.equal(res.transactions.length, 1);
  assert.equal(res.transactions[0].date, '2026-12-12');
  assert.equal(res.transactions[0].amount, 54.1);
  assert.ok(!res.transactions[0].rawDescription.includes('Dec 13'));
});

test('v1.2.3 Checking/Bank PDF fixture: drops running balance column (42.15, NOT 2,450.85)', () => {
  const items = [
    { str: '12/05', x: 30, y: 500, width: 30, height: 10 },
    { str: 'TARGET STORE', x: 90, y: 500, width: 80, height: 10 },
    { str: '42.15', x: 300, y: 500, width: 30, height: 10 },
    { str: '2,450.85', x: 420, y: 500, width: 45, height: 10 },
  ];
  const reconstructed = reconstructLinesFromPdfItems(items).map((l) => l.text);
  assert.equal(reconstructed.length, 1);
  const res = parseUniversalPdfLines(['Wells Fargo Checking', '12/01/2026 - 12/31/2026', ...reconstructed], {
    accountType: 'cash',
  });
  assert.equal(res.transactions.length, 1);
  assert.equal(res.transactions[0].amount, 42.15);
});

test('v1.2.3 Budget Edit & Delete: rename cascades to transactions, deleted built-ins stay hidden on reload, and Restore works', () => {
  const budgets: BudgetCategory[] = [
    { id: 'b-pay', category: 'Paychecks', monthlyLimit: 5000, rolloverEnabled: false, kind: 'income', group: 'Income' },
    { id: 'b-rent', category: 'rent', monthlyLimit: 1800, rolloverEnabled: false, kind: 'expense', group: 'Housing' },
  ];
  const txs: Transaction[] = [
    { id: 't1', date: '2026-12-01', rawDescription: 'PAYROLL', cleanMerchant: 'Employer', amount: 2500, type: 'income', category: 'Paychecks', accountId: 'a1', accountName: 'Checking' },
    { id: 't2', date: '2026-12-01', rawDescription: 'APT RENT', cleanMerchant: 'Landlord', amount: 1800, type: 'expense', category: 'rent', accountId: 'a1', accountName: 'Checking' },
  ];

  // Rename Paychecks -> Salary & verify cascade + hidden old key
  const renamed = renameBudgetCategoryCascade({
    budgets,
    transactions: txs,
    rules: [],
    subscriptions: [],
    hiddenCategories: [],
    budgetId: 'b-pay',
    newName: 'Salary',
    newLimit: 5500,
  });
  assert.equal(renamed.error, undefined);
  assert.equal(renamed.budgets.find((b) => b.id === 'b-pay')?.category, 'Salary');
  assert.equal(renamed.transactions.find((t) => t.id === 't1')?.category, 'Salary');
  assert.ok(renamed.hiddenCategories.includes('paychecks'));

  // Delete built-in 'rent' without deleting transactions
  const deleted = deleteBudgetCategoryCascade({
    budgets: renamed.budgets,
    transactions: renamed.transactions,
    hiddenCategories: renamed.hiddenCategories,
    budgetId: 'b-rent',
  });
  assert.equal(deleted.budgets.some((b) => b.id === 'b-rent'), false);
  assert.equal(deleted.transactions.length, 2); // NEVER deletes transactions!
  assert.ok(deleted.hiddenCategories.includes('rent'));

  // Simulate reload: removed default 'rent' stays hidden
  const afterReload = filterHiddenBudgets(budgets, deleted.hiddenCategories);
  assert.equal(afterReload.length, 0);

  // Restore 'rent'
  const restored = restoreHiddenDefaultBudget({
    budgets: deleted.budgets,
    hiddenCategories: deleted.hiddenCategories,
    categoryKey: 'rent',
  });
  assert.equal(restored.budgets.some((b) => b.category.toLowerCase() === 'rent'), true);
  assert.equal(restored.hiddenCategories.includes('rent'), false);
});

test('v1.2.3 Recurring detector excludes credit card payments & generic bank withdrawals', () => {
  const txs: Transaction[] = [
    { id: 'c1', date: '2026-10-05', rawDescription: 'Withdrawal From Capital One Mobile Pmt', cleanMerchant: 'Capital One Mobile Pmt', amount: 300, type: 'expense', category: 'Bills', accountId: 'a1', accountName: 'Checking' },
    { id: 'c2', date: '2026-11-05', rawDescription: 'Withdrawal From Capital One Mobile Pmt', cleanMerchant: 'Capital One Mobile Pmt', amount: 300, type: 'expense', category: 'Bills', accountId: 'a1', accountName: 'Checking' },
    { id: 'c3', date: '2026-10-12', rawDescription: 'Withdrawal From Citi Autopay Payment', cleanMerchant: 'Citi Autopay Payment', amount: 450, type: 'expense', category: 'Bills', accountId: 'a1', accountName: 'Checking' },
    { id: 'c4', date: '2026-11-12', rawDescription: 'Withdrawal From Citi Autopay Payment', cleanMerchant: 'Citi Autopay Payment', amount: 450, type: 'expense', category: 'Bills', accountId: 'a1', accountName: 'Checking' },
    { id: 's1', date: '2026-10-15', rawDescription: 'SPOTIFY USA', cleanMerchant: 'Spotify', amount: 11.99, type: 'expense', category: 'Subscriptions', accountId: 'a1', accountName: 'Checking' },
    { id: 's2', date: '2026-11-15', rawDescription: 'SPOTIFY USA', cleanMerchant: 'Spotify', amount: 11.99, type: 'expense', category: 'Subscriptions', accountId: 'a1', accountName: 'Checking' },
  ];

  const detected = detectRecurringAndPriceHikes({
    transactions: txs,
    subscriptions: [],
  });
  assert.equal(detected.untrackedSuggestions.length, 1);
  assert.equal(detected.untrackedSuggestions[0].displayName, 'Spotify');
});
