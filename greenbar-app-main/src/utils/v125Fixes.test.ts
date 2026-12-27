import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Account, BudgetCategory, ImportBatchRecord, Transaction } from '../types/finance.ts';
import {
  bulkDeleteTransactionsFromState,
  calculateNetWorth,
  computeBudgetStatuses,
  deleteAccountWithOptions,
  deleteImportBatchFromState,
  detectCreditCardImportHint,
  extractAccountLast4,
  findMatchingExistingAccount,
  getUnbudgetedTransactionsForMonth,
  moveTransactionsToAccountInState,
  parseStatementTextDeterministically,
} from './financeEngine.ts';
import {
  INSTITUTIONS,
  matchInstitutionFromText,
  resolveInstitutionIdForAccount,
} from './institutions.ts';
import {
  ALL_INSTITUTION_KEYS,
  hasExplicitSvgMarkForInstitution,
  InstitutionLogo,
} from '../components/InstitutionLogo.tsx';

test('v1.2.5 Credit Card CSV routing detects Credit Card type (NOT Cash), matches Amex/Chase/CapOne SVG, and rejects 2026 fake masks', () => {
  assert.equal(extractAccountLast4(undefined, 'amex_2026.csv'), '0000');
  assert.equal(extractAccountLast4('Statement 12-2026', 'chase_sapphire_2026.csv'), '0000');
  assert.equal(extractAccountLast4('XXXX-1008', 'amex_2026.csv'), '1008');

  const amexCsv = [
    'Date,Description,Card Member,Account #,Amount',
    '12/05/2026,TRADER JOES #120,ALEX MORGAN,-1008,64.20',
    '12/06/2026,ONLINE PAYMENT - THANK YOU,ALEX MORGAN,-1008,-450.00',
  ].join('\n');

  const amexHint = detectCreditCardImportHint({
    fileName: 'amex_2026.csv',
    rawText: amexCsv,
  });
  assert.equal(amexHint.isCreditCard, true);
  assert.equal(amexHint.suggestedAccountType, 'credit');
  assert.equal(amexHint.suggestedSubtype, 'credit_card');
  assert.equal(amexHint.suggestedInstitutionId, 'amex');
  assert.equal(amexHint.detectedLast4, '');
  assert.ok(!amexHint.suggestedAccountName.includes('2026'));

  // Simulate creating the Amex Credit Card account and verify Net Worth routes it under Credit Debt (NOT Cash)
  const parsed = parseStatementTextDeterministically(amexCsv, [], ['Groceries', 'Transfer'], {
    importMode: 'credit_card',
    accountType: amexHint.suggestedAccountType,
    accountSubtype: amexHint.suggestedSubtype,
    fileName: 'amex_2026.csv',
  });
  assert.equal(parsed.isCreditCardImport, true);

  const createdAcc: Account = {
    id: 'acc-amex-1',
    name: amexHint.suggestedAccountName,
    institution: amexHint.suggestedInstitutionName,
    institutionId: amexHint.suggestedInstitutionId,
    type: amexHint.suggestedAccountType,
    subtype: amexHint.suggestedSubtype,
    mask: amexHint.detectedLast4 || '0000',
    balance: 64.2,
    lastSynced: 'Imported just now',
  };
  const nw = calculateNetWorth([createdAcc]);
  assert.equal(nw.cashTotal, 0);
  assert.equal(nw.creditDebtTotal, 64.2);
  assert.equal(nw.totalDebt, 64.2);
  assert.equal(nw.netWorth, -64.2);

  // Importing another Amex file with the same name reuses existing account instead of duplicating
  const matched = findMatchingExistingAccount([createdAcc], {
    name: amexHint.suggestedAccountName,
    type: 'credit',
    mask: '0000',
    institutionId: 'amex',
  });
  assert.equal(matched?.id, 'acc-amex-1');
});

test('v1.2.5 Deleting an account with linked transactions removes both atomically and recalculates Net Worth & Budget', () => {
  const checking: Account = {
    id: 'acc-chk',
    name: 'Chase Checking',
    institution: 'Chase',
    institutionId: 'chase',
    type: 'cash',
    subtype: 'checking',
    mask: '4112',
    balance: 5000,
    lastSynced: 'now',
  };
  const misclassified: Account = {
    id: 'acc-bad',
    name: 'Imported Checking ••2026',
    institution: 'Imported Statement',
    type: 'cash',
    subtype: 'checking',
    mask: '2026',
    balance: 1200,
    lastSynced: 'now',
  };
  const txs: Transaction[] = [
    {
      id: 'tx-keep',
      date: '2026-12-03',
      rawDescription: 'WHOLE FOODS',
      cleanMerchant: 'Whole Foods',
      amount: 80,
      type: 'expense',
      category: 'Groceries',
      accountId: 'acc-chk',
      accountName: 'Chase Checking',
    },
    {
      id: 'tx-bad-1',
      date: '2026-12-04',
      rawDescription: 'AMAZON MKTPLACE',
      cleanMerchant: 'Amazon',
      amount: 150,
      type: 'expense',
      category: 'Shopping',
      accountId: 'acc-bad',
      accountName: 'Imported Checking ••2026',
      importBatchId: 'batch-bad',
    },
  ];
  const batches: ImportBatchRecord[] = [
    {
      id: 'batch-bad',
      fileName: 'amex_2026.csv',
      importedAt: '2026-12-10T00:00:00Z',
      accountId: 'acc-bad',
      accountName: 'Imported Checking ••2026',
      accountType: 'cash',
      transactionCount: 1,
    },
  ];

  const deleted = deleteAccountWithOptions({
    accounts: [checking, misclassified],
    transactions: txs,
    holdings: [],
    importBatches: batches,
    dismissedDuplicatePairs: [],
    accountId: 'acc-bad',
    deleteLinkedTransactions: true,
  });

  assert.equal(deleted.accounts.length, 1);
  assert.equal(deleted.transactions.length, 1);
  assert.equal(deleted.removedTransactionCount, 1);
  assert.equal(deleted.importBatches.length, 0);

  const nw = calculateNetWorth(deleted.accounts);
  assert.equal(nw.cashTotal, 5000);
  const unbudgeted = getUnbudgetedTransactionsForMonth([], deleted.transactions, '2026-12');
  assert.equal(unbudgeted.totalUnbudgetedExpenses, 80);
});

test('v1.2.5 Delete Entire Statement removes every transaction in importBatchId without touching other batches and reverts card balance', () => {
  const amexAcc: Account = {
    id: 'acc-amex',
    name: 'Amex Credit Card',
    institution: 'American Express',
    institutionId: 'amex',
    type: 'credit',
    subtype: 'credit_card',
    mask: '1008',
    balance: 250,
    lastSynced: 'now',
  };
  const txs: Transaction[] = [
    {
      id: 'tx-b1-1',
      date: '2026-12-02',
      rawDescription: 'DELTA AIR',
      cleanMerchant: 'Delta',
      amount: 150,
      type: 'expense',
      category: 'Travel',
      accountId: 'acc-amex',
      accountName: 'Amex Credit Card',
      importBatchId: 'batch-1',
    },
    {
      id: 'tx-b1-2',
      date: '2026-12-04',
      rawDescription: 'UBER',
      cleanMerchant: 'Uber',
      amount: 50,
      type: 'expense',
      category: 'Auto/Transport',
      accountId: 'acc-amex',
      accountName: 'Amex Credit Card',
      importBatchId: 'batch-1',
    },
    {
      id: 'tx-b2-1',
      date: '2026-12-05',
      rawDescription: 'COFFEE',
      cleanMerchant: 'Blue Bottle',
      amount: 50,
      type: 'expense',
      category: 'Dining Out',
      accountId: 'acc-amex',
      accountName: 'Amex Credit Card',
      importBatchId: 'batch-2',
    },
  ];
  const batches: ImportBatchRecord[] = [
    {
      id: 'batch-1',
      fileName: 'amex_bad.csv',
      importedAt: '2026-12-10T00:00:00Z',
      accountId: 'acc-amex',
      accountName: 'Amex Credit Card',
      accountType: 'credit',
      institutionId: 'amex',
      transactionCount: 2,
    },
    {
      id: 'batch-2',
      fileName: 'amex_good.csv',
      importedAt: '2026-12-11T00:00:00Z',
      accountId: 'acc-amex',
      accountName: 'Amex Credit Card',
      accountType: 'credit',
      institutionId: 'amex',
      transactionCount: 1,
    },
  ];

  const afterBatchUndo = deleteImportBatchFromState({
    accounts: [amexAcc],
    transactions: txs,
    importBatches: batches,
    dismissedDuplicatePairs: [],
    batchId: 'batch-1',
    removeEmptyAccount: false,
  });

  assert.equal(afterBatchUndo.removedTransactionCount, 2);
  assert.equal(afterBatchUndo.transactions.length, 1);
  assert.equal(afterBatchUndo.transactions[0].id, 'tx-b2-1');
  assert.equal(afterBatchUndo.accounts[0].balance, 50); // 250 - 150 - 50
  assert.equal(afterBatchUndo.importBatches.length, 1);
});

test('v1.2.5 Bulk delete & bulk move recalculate account balances and Budget unbudgeted totals cleanly', () => {
  const checking: Account = {
    id: 'acc-chk',
    name: 'Checking',
    institution: 'Chase',
    type: 'cash',
    subtype: 'checking',
    mask: '1111',
    balance: 1000,
    lastSynced: 'now',
  };
  const credit: Account = {
    id: 'acc-cc',
    name: 'Sapphire',
    institution: 'Chase',
    type: 'credit',
    subtype: 'credit_card',
    mask: '2222',
    balance: 0,
    lastSynced: 'now',
  };
  const budgets: BudgetCategory[] = [
    { id: 'b-groc', category: 'Groceries', monthlyLimit: 500, rolloverEnabled: false },
  ];
  const txs: Transaction[] = [
    {
      id: 'tx-1',
      date: '2026-12-02',
      rawDescription: 'SHOPPING A',
      cleanMerchant: 'Store A',
      amount: 120,
      type: 'expense',
      category: 'Shopping',
      accountId: 'acc-chk',
      accountName: 'Checking',
    },
    {
      id: 'tx-2',
      date: '2026-12-03',
      rawDescription: 'SHOPPING B',
      cleanMerchant: 'Store B',
      amount: 80,
      type: 'expense',
      category: 'Shopping',
      accountId: 'acc-chk',
      accountName: 'Checking',
    },
    {
      id: 'tx-3',
      date: '2026-12-04',
      rawDescription: 'TRADER JOES',
      cleanMerchant: 'Trader Joes',
      amount: 60,
      type: 'expense',
      category: 'Groceries',
      accountId: 'acc-chk',
      accountName: 'Checking',
    },
  ];

  const afterMove = moveTransactionsToAccountInState({
    accounts: [checking, credit],
    transactions: txs,
    txIds: ['tx-3'],
    targetAccountId: 'acc-cc',
  });
  assert.equal(afterMove.movedCount, 1);
  assert.equal(afterMove.accounts.find((a) => a.id === 'acc-chk')?.balance, 1060);
  assert.equal(afterMove.accounts.find((a) => a.id === 'acc-cc')?.balance, 60);

  const afterBulkDelete = bulkDeleteTransactionsFromState({
    accounts: afterMove.accounts,
    transactions: afterMove.transactions,
    importBatches: [],
    dismissedDuplicatePairs: [],
    txIds: ['tx-1', 'tx-2'],
  });
  assert.equal(afterBulkDelete.transactions.length, 1);
  assert.equal(afterBulkDelete.accounts.find((a) => a.id === 'acc-chk')?.balance, 1260);
  const unbudgeted = getUnbudgetedTransactionsForMonth(
    budgets,
    afterBulkDelete.transactions,
    '2026-12'
  );
  assert.equal(unbudgeted.totalUnbudgetedExpenses, 0);
  const statuses = computeBudgetStatuses(budgets, afterBulkDelete.transactions, '2026-12', '2026-11');
  assert.equal(statuses[0].spent, 60);
});

test('v1.2.5 All INSTITUTIONS keys render valid self-contained inline SVGs (zero external URLs) and match brand keywords cleanly', () => {
  const requiredInstitutions = [
    'chase',
    'bofa',
    'wells_fargo',
    'citi',
    'capital_one',
    'amex',
    'discover',
    'us_bank',
    'pnc',
    'td_bank',
    'truist',
    'barclays',
    'synchrony',
    'fifth_third',
    'regions',
    'citizens',
    'bmo',
    'huntington',
    'keybank',
    'ally',
    'sofi',
    'chime',
    'apple_card',
    'marcus',
    'navy_federal',
    'usaa',
    'paypal',
    'venmo',
    'cash_app',
    'fidelity',
    'schwab',
    'vanguard',
    'robinhood',
    'etrade',
    'merrill',
    'coinbase',
    'visa',
    'mastercard',
  ];

  for (const key of requiredInstitutions) {
    assert.ok(INSTITUTIONS[key], `Missing institution definition: ${key}`);
  }

  for (const key of ALL_INSTITUTION_KEYS) {
    assert.equal(hasExplicitSvgMarkForInstitution(key), true, `Missing SVG mark for ${key}`);
    const html = renderToStaticMarkup(
      React.createElement(InstitutionLogo, { institutionId: key, size: 24 })
    );
    assert.ok(html.includes('<svg') && html.includes('viewBox="0 0 32 32"'), `Invalid SVG for ${key}`);
    assert.ok(!html.includes('<img') && !html.includes('http://') && !html.includes('https://'), `External URL leaked in ${key}`);
  }

  assert.equal(matchInstitutionFromText('Amex Gold'), 'amex');
  assert.equal(matchInstitutionFromText('Bank of America Checking'), 'bofa');
  assert.equal(matchInstitutionFromText('CapOne Venture'), 'capital_one');
  assert.equal(matchInstitutionFromText('NFCU Active Duty'), 'navy_federal');
  assert.equal(matchInstitutionFromText('Apple Card'), 'apple_card');

  // Unknown accounts fall back gracefully by account type
  assert.equal(
    resolveInstitutionIdForAccount({
      institution: 'Small Town Credit Union',
      name: 'Credit Card',
      type: 'credit',
      subtype: 'credit_card',
    }),
    'generic_credit'
  );
  assert.equal(
    resolveInstitutionIdForAccount({
      institution: 'Local Bank',
      name: 'Rainy Day Savings',
      type: 'cash',
      subtype: 'savings',
    }),
    'generic_savings'
  );
  assert.equal(
    resolveInstitutionIdForAccount({
      institution: 'Neighborhood Bank',
      name: 'Everyday Account',
      type: 'cash',
      subtype: 'checking',
    }),
    'generic_checking'
  );
  assert.equal(
    resolveInstitutionIdForAccount({
      institution: 'Regional Broker',
      name: 'IRA Account',
      type: 'investment',
      subtype: 'retirement',
    }),
    'generic_investment'
  );
});
