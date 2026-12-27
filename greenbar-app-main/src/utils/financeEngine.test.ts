import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNetWorth,
  cleanRawMerchantName,
  computeBudgetStatuses,
  isDuplicateTransaction,
  matchMerchantRule,
  calculateSavingsOptimization,
  parseCSVStatementLinesLocally,
  computePortfolioSummary,
  extractBrokerageHoldingsDeterministically,
  detectInvestmentTransferTransactions,
  computeGoalProgressList,
} from './financeEngine';
import {
  INITIAL_ACCOUNTS,
  INITIAL_BUDGETS,
  INITIAL_MERCHANT_RULES,
  INITIAL_TRANSACTIONS,
  INITIAL_HOLDINGS,
  INITIAL_GOALS,
  SAMPLE_BROKERAGE_CSV,
  CURRENT_MONTH_PREFIX,
  PREVIOUS_MONTH_PREFIX,
} from './demoData';

test('demo data has 5 accounts, 7 holdings, 3 goals, and 35 realistic transactions', () => {
  assert.equal(INITIAL_ACCOUNTS.length, 5);
  assert.equal(INITIAL_HOLDINGS.length, 7);
  assert.equal(INITIAL_GOALS.length, 3);
  assert.equal(INITIAL_TRANSACTIONS.length, 35);
});

test('calculateNetWorth computes assets, debt, and net worth accurately across Cash, Investments, and Credit', () => {
  const nw = calculateNetWorth(INITIAL_ACCOUNTS);
  assert.equal(nw.cashTotal, 60450.0);
  assert.equal(nw.investmentTotal, 31500.0);
  assert.equal(nw.creditDebtTotal, 3475.5);
  assert.equal(nw.totalAssets, 91950.0);
  assert.equal(nw.totalDebt, 3475.5);
  assert.equal(nw.netWorth, 88474.5);
});

test('cleanRawMerchantName strips POS prefixes and store numbers', () => {
  const cleaned = cleanRawMerchantName('POS DEBIT SQ *BLUE BOTTLE 0042');
  assert.equal(cleaned, 'Blue Bottle');
});

test('matchMerchantRule matches saved rules at $0 cost', () => {
  const match = matchMerchantRule(
    'POS DEBIT SQ *BLUE BOTTLE 0042',
    'Blue Bottle',
    INITIAL_MERCHANT_RULES
  );
  assert.ok(match);
  assert.equal(match.cleanMerchant, 'Blue Bottle Coffee');
  assert.equal(match.category, 'Dining Out');
});

test('computeBudgetStatuses applies emerald (<80%), amber (80-100%), and crimson (>100%) color logic', () => {
  const statuses = computeBudgetStatuses(
    INITIAL_BUDGETS,
    INITIAL_TRANSACTIONS,
    CURRENT_MONTH_PREFIX,
    PREVIOUS_MONTH_PREFIX
  );

  const housing = statuses.find((s) => s.category === 'Housing')!;
  assert.equal(housing.spent, 2400);
  assert.equal(housing.effectiveLimit, 2400);
  assert.equal(housing.percentUsed, 100);
  assert.equal(housing.colorState, 'amber');

  const shopping = statuses.find((s) => s.category === 'Shopping')!;
  assert.equal(shopping.colorState, 'amber');

  const noRolloverBudgets = INITIAL_BUDGETS.map((b) =>
    b.category === 'Shopping' ? { ...b, rolloverEnabled: false } : b
  );
  const statusesNoRoll = computeBudgetStatuses(
    noRolloverBudgets,
    INITIAL_TRANSACTIONS,
    CURRENT_MONTH_PREFIX,
    PREVIOUS_MONTH_PREFIX
  );
  const shoppingNoRoll = statusesNoRoll.find((s) => s.category === 'Shopping')!;
  assert.equal(shoppingNoRoll.colorState, 'crimson');
  assert.equal(shoppingNoRoll.overBy, 63.9);

  const dining = statuses.find((s) => s.category === 'Dining Out')!;
  assert.equal(dining.colorState, 'crimson');
  assert.equal(dining.overBy, 72.5);

  const entertainment = statuses.find((s) => s.category === 'Entertainment')!;
  assert.equal(entertainment.colorState, 'emerald');
});

test('isDuplicateTransaction detects matching Date + Amount + Clean Merchant', () => {
  const dup = isDuplicateTransaction(
    {
      date: '2026-12-06',
      amount: 14.75,
      cleanMerchant: 'Blue Bottle Coffee',
    },
    INITIAL_TRANSACTIONS
  );
  assert.equal(dup, true);

  const nonDup = isDuplicateTransaction(
    {
      date: '2026-12-06',
      amount: 29.99,
      cleanMerchant: 'Blue Bottle Coffee',
    },
    INITIAL_TRANSACTIONS
  );
  assert.equal(nonDup, false);
});

test('parseCSVStatementLinesLocally applies rules first and flags duplicates', () => {
  const csv = `Date,Description,Amount
2026-12-06,POS DEBIT SQ *BLUE BOTTLE 0042,14.75
2026-12-05,TST* NEW PLACE BISTRO,45.00`;

  const res = parseCSVStatementLinesLocally(
    csv,
    INITIAL_MERCHANT_RULES,
    ['Dining Out', 'Groceries', 'Shopping'],
    INITIAL_TRANSACTIONS
  );

  assert.equal(res.parsedByRule.length, 1);
  assert.equal(res.parsedByRule[0].cleanMerchant, 'Blue Bottle Coffee');
  assert.equal(res.parsedByRule[0].isDuplicate, true);
  assert.equal(res.unmatchedLines.length, 1);
  assert.equal(res.unmatchedLines[0].rawDescription, 'TST* NEW PLACE BISTRO');
});

test('calculateSavingsOptimization calculates extra annual HYSA interest and cashback', () => {
  const opt = calculateSavingsOptimization(INITIAL_ACCOUNTS, INITIAL_TRANSACTIONS, 4.75);
  assert.equal(opt.totalCashBalance, 60450);
  assert.ok(opt.totalExtraInterest > 900);
  assert.ok(opt.extraCashback3Percent > 150);
  assert.ok(opt.totalCombinedAnnualGain > 1100);
});

test('computeCircularHealthMetrics computes Budget Health %, Savings Rate %, and Cash-to-Debt Ratio', async () => {
  const { computeCircularHealthMetrics } = await import('./financeEngine');
  const { sanitizeReferralUrl } = await import('./referralOffers');

  const statuses = computeBudgetStatuses(
    INITIAL_BUDGETS,
    INITIAL_TRANSACTIONS,
    CURRENT_MONTH_PREFIX,
    PREVIOUS_MONTH_PREFIX
  );
  const metrics = computeCircularHealthMetrics(
    INITIAL_ACCOUNTS,
    INITIAL_TRANSACTIONS,
    statuses,
    CURRENT_MONTH_PREFIX
  );

  assert.equal(metrics.categoriesUnderLimit, 6);
  assert.equal(metrics.totalBudgetCategories, 7);
  assert.equal(metrics.budgetHealthPercent, 85.7);
  assert.ok(metrics.monthlySavingsRatePercent > 0);
  assert.equal(metrics.cashToDebtRatio, 17.4);

  assert.equal(sanitizeReferralUrl('javascript:alert(1)', 'hysa-marcus'), 'https://www.marcus.com');
  assert.equal(
    sanitizeReferralUrl('https://www.wealthfront.com/c/terminal-software-greenbar', 'hysa-wealthfront'),
    'https://www.wealthfront.com'
  );
  assert.equal(
    sanitizeReferralUrl('https://www.wealthfront.com/c/my-custom-referral', 'hysa-wealthfront'),
    'https://www.wealthfront.com/c/my-custom-referral'
  );
});

test('computePortfolioSummary and extractBrokerageHoldingsDeterministically reconcile $31,500 brokerage portfolio', () => {
  const summary = computePortfolioSummary(INITIAL_HOLDINGS, INITIAL_ACCOUNTS);
  assert.equal(summary.totalPortfolioValue, 31500.0);
  assert.ok(summary.totalGainLossDollar > 6000);
  assert.equal(summary.uninvestedCashBalance, 900.0);
  assert.equal(summary.allocationBreakdown.length, 5);

  const extracted = extractBrokerageHoldingsDeterministically(SAMPLE_BROKERAGE_CSV);
  assert.equal(extracted.length, 5);
  assert.equal(extracted[0].ticker, 'VOO');
  assert.equal(extracted[0].assetClass, 'U.S. Equities');
  assert.equal(extracted[3].ticker, 'BTC');
  assert.equal(extracted[4].ticker, 'SGOV');
  assert.equal(extracted[4].assetClass, 'Bonds/Treasuries');

  const suggestions = detectInvestmentTransferTransactions(
    [
      ...INITIAL_TRANSACTIONS,
      {
        id: 'tx-vanguard-xfer',
        date: '2026-12-07',
        rawDescription: 'ACH TRANSFER VANGUARD BROKERAGE BUY',
        cleanMerchant: 'Vanguard Brokerage',
        amount: 750,
        type: 'expense',
        category: 'Transfer',
        accountId: 'acc-chase-checking',
        accountName: 'Chase Total Checking',
      },
    ],
    INITIAL_ACCOUNTS
  );
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].brokerageName, 'Vanguard');
  assert.equal(suggestions[0].amount, 750);
});

test('computeGoalProgressList reconciles Emergency Fund (92.4%) and Crush Credit Card Debt ($3,475.50 remaining) from live accounts', () => {
  const progressList = computeGoalProgressList(INITIAL_GOALS, INITIAL_ACCOUNTS);
  assert.equal(progressList.length, 3);

  const emergency = progressList.find((g) => g.goal.id === 'goal-emergency-fund')!;
  assert.equal(emergency.currentAmount, 46200);
  assert.equal(emergency.percentComplete, 92.4);
  assert.equal(emergency.remainingAmount, 3800);
  assert.equal(emergency.statusLabel, 'On Track');

  const debtGoal = progressList.find((g) => g.goal.id === 'goal-crush-credit-debt')!;
  assert.equal(debtGoal.remainingAmount, 3475.5);
  assert.equal(debtGoal.currentAmount, 2524.5);
  assert.equal(debtGoal.goal.startingDebtAmount, 6000);
  assert.equal(debtGoal.percentComplete, 42.1);
  assert.equal(debtGoal.linkedAccountNames.length, 2);

  const vacationGoal = progressList.find((g) => g.goal.id === 'goal-vacation-japan')!;
  assert.equal(vacationGoal.currentAmount, 2200);
  assert.equal(vacationGoal.remainingAmount, 2800);
  assert.equal(vacationGoal.monthsRemaining, 7);
});

test('runFullQASmokeAudit passes 18/18 assertions on default demo ledger (including Holdings, Goals, Cloud Vault 6c, and Stripe Checkout 6d checks) and detects math mismatches', async () => {
  const { runFullQASmokeAudit, generate12MonthMultiPdfStressDataset } = await import(
    './qaSmokeAuditor'
  );
  const { INITIAL_BILL_REMINDERS } = await import('./demoData');
  const {
    buildEntitlementForTier,
    evaluateLiveBankMarginGuardrail,
  } = await import('./financeEngine');

  const report = runFullQASmokeAudit({
    accounts: INITIAL_ACCOUNTS,
    transactions: INITIAL_TRANSACTIONS,
    budgets: INITIAL_BUDGETS,
    rules: INITIAL_MERCHANT_RULES,
    bills: INITIAL_BILL_REMINDERS,
    holdings: INITIAL_HOLDINGS,
    goals: INITIAL_GOALS,
  });

  assert.equal(report.overallStatus, 'ALL CHECKS PASS');
  assert.equal(report.passedAssertions, 18);
  assert.equal(report.totalAssertions, 18);
  assert.equal(report.passedSuites, 6);
  assert.equal(report.totalSuites, 6);
  assert.equal(report.reconciliationMath.delta, 0);

  const check1 = report.checks.find((c) => c.checkNumber === 1)!;
  const assertion1c = check1.assertions.find((a) => a.id === '1c')!;
  assert.equal(assertion1c.passed, true);
  assert.equal(assertion1c.detail, 'All 2 account-linked goals match live account balances');

  const check6 = report.checks.find((c) => c.checkNumber === 6)!;
  const assertion6c = check6.assertions.find((a) => a.id === '6c')!;
  assert.equal(assertion6c.passed, true);
  assert.ok(assertion6c.detail.includes('Cloud Vault: Local-Only Mode'));
  assert.ok(assertion6c.detail.includes('0 circular refs'));

  const assertion6d = check6.assertions.find((a) => a.id === '6d')!;
  assert.equal(assertion6d.passed, true);
  assert.ok(assertion6d.detail.includes('Plan: Free Tier (free)'));
  assert.ok(assertion6d.detail.includes('1/3 Live Banks Used'));
  assert.ok(assertion6d.detail.includes('Stripe Checkout (/api/billing/*): Ready'));

  // Verify 3-Bank Margin Guardrail across Free, Classic Pro ($4.99), and Live Sync Pass ($19.99/yr)
  const freeGuardrail = evaluateLiveBankMarginGuardrail({
    entitlement: buildEntitlementForTier('free'),
    accounts: INITIAL_ACCOUNTS,
    candidateInstitutionName: 'Bank of America',
  });
  assert.equal(freeGuardrail.canConnectInstitution, false);
  assert.equal(freeGuardrail.reason, 'upgrade_required');
  assert.equal(freeGuardrail.usedInstitutionsCount, 1); // Chase

  const proGuardrail = evaluateLiveBankMarginGuardrail({
    entitlement: buildEntitlementForTier('classic_pro'),
    accounts: INITIAL_ACCOUNTS,
    candidateInstitutionName: 'Bank of America',
  });
  assert.equal(proGuardrail.canConnectInstitution, false);
  assert.equal(proGuardrail.reason, 'upgrade_required');

  const livePassEnt = buildEntitlementForTier('live_sync_pass', {
    stripeCustomerId: 'cus_greenbar_test',
    stripeSubscriptionId: 'sub_greenbar_test',
  });
  const livePassGuardrail = evaluateLiveBankMarginGuardrail({
    entitlement: livePassEnt,
    accounts: INITIAL_ACCOUNTS,
    candidateInstitutionName: 'Bank of America',
  });
  assert.equal(livePassGuardrail.canConnectInstitution, true);
  assert.equal(livePassGuardrail.maxInstitutions, 3);
  assert.equal(livePassGuardrail.usedInstitutionsCount, 1);
  assert.equal(
    livePassGuardrail.counterLabel,
    'Live Bank Connections: 1 of 3 Institutions Used'
  );

  const stressData = generate12MonthMultiPdfStressDataset();
  const stressReport = runFullQASmokeAudit({
    ...stressData,
    stressTestActive: true,
    entitlement: livePassEnt,
  });

  assert.equal(stressReport.overallStatus, 'ALL CHECKS PASS');
  assert.equal(stressReport.passedAssertions, 18);
  assert.equal(stressReport.totalAssertions, 18);
  const stressCheck1 = stressReport.checks.find((c) => c.checkNumber === 1)!;
  const stressAssertion1c = stressCheck1.assertions.find((a) => a.id === '1c')!;
  assert.equal(stressAssertion1c.passed, true);
  assert.equal(stressAssertion1c.detail, 'All 2 account-linked goals match live account balances');
  assert.deepEqual(stressReport.timelineClassification.interpolatedMonths, ['2026-02']);
  assert.equal(stressReport.timelineClassification.officialSnapshots.length, 11);
  assert.equal(stressReport.timelineClassification.backCalculatedMonths.length, 0);

  const mismatchReport = runFullQASmokeAudit({
    accounts: INITIAL_ACCOUNTS,
    transactions: INITIAL_TRANSACTIONS,
    budgets: INITIAL_BUDGETS,
    rules: INITIAL_MERCHANT_RULES,
    bills: INITIAL_BILL_REMINDERS,
    holdings: INITIAL_HOLDINGS,
    goals: INITIAL_GOALS,
    displayedNetWorth: 99999.99,
  });
  assert.equal(mismatchReport.overallStatus, 'MATH MISMATCH');
  assert.equal(mismatchReport.passedAssertions, 17);
});

test('Cloud Vault conflict resolution and ledger_payload serialization verify smart two-way sync', async () => {
  const { verifyLedgerPayloadSerialization } = await import('../lib/supabase');
  const {
    isLocalLedgerCustomizedFromDemo,
    resolveCloudVaultConflict,
  } = await import('../hooks/useCloudVaultSync');
  const { INITIAL_BILL_REMINDERS } = await import('./demoData');
  const { compute12MonthNetWorthTimeline } = await import('./financeEngine');

  const isDefaultDemoCustomized = isLocalLedgerCustomizedFromDemo({
    accounts: INITIAL_ACCOUNTS,
    transactions: INITIAL_TRANSACTIONS,
    holdings: INITIAL_HOLDINGS,
    goals: INITIAL_GOALS,
    rules: INITIAL_MERCHANT_RULES,
  });
  assert.equal(isDefaultDemoCustomized, false);

  const samplePayload = {
    schemaVersion: 'GREENBAR-VAULT-1.0' as const,
    updatedAt: '2026-12-07T08:00:00.000Z',
    isCustomizedFromDemo: false,
    accounts: INITIAL_ACCOUNTS,
    transactions: INITIAL_TRANSACTIONS,
    budgets: INITIAL_BUDGETS,
    goals: INITIAL_GOALS,
    investments: INITIAL_HOLDINGS,
    rules: INITIAL_MERCHANT_RULES,
    bills: INITIAL_BILL_REMINDERS,
    netWorthSnapshots: compute12MonthNetWorthTimeline(INITIAL_ACCOUNTS, INITIAL_TRANSACTIONS),
  };

  const serCheck = verifyLedgerPayloadSerialization(samplePayload);
  assert.equal(serCheck.valid, true);
  assert.ok(serCheck.serializedBytes > 1000);

  // 1. If cloud vault exists and local storage is still on default demo data -> hydrate_from_cloud
  assert.equal(
    resolveCloudVaultConflict({
      cloudPayload: samplePayload,
      cloudUpdatedAt: '2026-12-06T12:00:00.000Z',
      localIsCustomized: false,
      localUpdatedAt: '2026-12-07T08:00:00.000Z',
    }),
    'hydrate_from_cloud'
  );

  // 2. If guest imported statements locally before signing in (localIsCustomized && local newer) -> push_local_to_cloud
  assert.equal(
    resolveCloudVaultConflict({
      cloudPayload: samplePayload,
      cloudUpdatedAt: '2026-12-06T12:00:00.000Z',
      localIsCustomized: true,
      localUpdatedAt: '2026-12-07T08:00:00.000Z',
    }),
    'push_local_to_cloud'
  );

  // 3. If no cloud vault exists yet -> push_local_to_cloud
  assert.equal(
    resolveCloudVaultConflict({
      cloudPayload: null,
      cloudUpdatedAt: null,
      localIsCustomized: false,
      localUpdatedAt: null,
    }),
    'push_local_to_cloud'
  );
});

test('parseStatementTextDeterministically extracts metadata, cleans merchants, and categorizes rows with zero latency', async () => {
  const { parseStatementTextDeterministically } = await import('./financeEngine');
  const rawStatement = `
CHASE TOTAL CHECKING STATEMENT
Account Number: ****-4821
Statement Period: 2026-12-01 to 2026-12-31
Beginning Balance: $11,240.00
Ending Balance: $14,820.50

2026-12-06 POS DEBIT SQ *BLUE BOTTLE #1234 -14.75
2026-12-07 ACH DEPOSIT ACME CORP PAYROLL +4100.00
2026-12-08 POS DEBIT SAFEWAY MARKET #0419 -84.20
`;

  const parsed = parseStatementTextDeterministically(
    rawStatement,
    INITIAL_MERCHANT_RULES,
    ['Dining Out', 'Groceries', 'Income', 'Shopping', 'Uncategorized']
  );

  assert.equal(parsed.metadata.accountNumber, '****-4821');
  assert.equal(parsed.metadata.statementPeriod, '2026-12-01 to 2026-12-31');
  assert.equal(parsed.metadata.beginningBalance, 11240.0);
  assert.equal(parsed.metadata.endingBalance, 14820.5);

  assert.equal(parsed.transactions.length, 3);
  assert.equal(parsed.transactions[0].cleanMerchant, 'Blue Bottle Coffee');
  assert.equal(parsed.transactions[0].category, 'Dining Out');
  assert.equal(parsed.transactions[0].matchedByRule, true);

  assert.equal(parsed.transactions[1].type, 'income');
  assert.equal(parsed.transactions[1].amount, 4100);
  assert.equal(parsed.transactions[1].category, 'Income');

  assert.equal(parsed.transactions[2].cleanMerchant, 'Safeway Market');
  assert.equal(parsed.transactions[2].category, 'Groceries');
  assert.equal(parsed.transactions[2].matchedByRule, false);
});

test('internal transfers (ACH TRANSFER, ONLINE TRANSFER, XFER, CREDIT CARD AUTOPAY) map to Transfer, preserve -/+ sign direction, and stay neutral to budgets and monthly totals', async () => {
  const {
    parseStatementTextDeterministically,
    computeCircularHealthMetrics,
  } = await import('./financeEngine');

  const rawTransferLines = `
2026-12-06 ACH TRANSFER TO MARCUS SAVINGS -$1,000.00
2026-12-06 ONLINE TRANSFER FROM CHECKING +$1,000.00
2026-12-07 XFER TO BROKERAGE -500.00
2026-12-08 CREDIT CARD AUTOPAY AMEX -$1,842.65
`;

  const parsed = parseStatementTextDeterministically(rawTransferLines, INITIAL_MERCHANT_RULES);
  assert.equal(parsed.transactions.length, 4);
  assert.equal(parsed.unknownMerchantLines.length, 0);

  assert.equal(parsed.transactions[0].category, 'Transfer');
  assert.equal(parsed.transactions[0].type, 'expense');
  assert.equal(parsed.transactions[0].amount, 1000);

  assert.equal(parsed.transactions[1].category, 'Transfer');
  assert.equal(parsed.transactions[1].type, 'income');
  assert.equal(parsed.transactions[1].amount, 1000);

  assert.equal(parsed.transactions[2].category, 'Transfer');
  assert.equal(parsed.transactions[2].type, 'expense');
  assert.equal(parsed.transactions[3].category, 'Transfer');
  assert.equal(parsed.transactions[3].type, 'expense');

  const baseStatuses = computeBudgetStatuses(
    INITIAL_BUDGETS,
    INITIAL_TRANSACTIONS,
    CURRENT_MONTH_PREFIX,
    PREVIOUS_MONTH_PREFIX
  );
  const baseMetrics = computeCircularHealthMetrics(
    INITIAL_ACCOUNTS,
    INITIAL_TRANSACTIONS,
    baseStatuses,
    CURRENT_MONTH_PREFIX
  );

  const txWithTransfers = [
    ...INITIAL_TRANSACTIONS,
    ...parsed.transactions.map((t, i) => ({
      id: `xfer-test-${i}`,
      date: t.date,
      rawDescription: t.rawDescription,
      cleanMerchant: t.cleanMerchant,
      amount: t.amount,
      type: t.type,
      category: t.category,
      accountId: INITIAL_ACCOUNTS[0].id,
      accountName: INITIAL_ACCOUNTS[0].name,
    })),
  ];

  const afterStatuses = computeBudgetStatuses(
    INITIAL_BUDGETS,
    txWithTransfers,
    CURRENT_MONTH_PREFIX,
    PREVIOUS_MONTH_PREFIX
  );
  const afterMetrics = computeCircularHealthMetrics(
    INITIAL_ACCOUNTS,
    txWithTransfers,
    afterStatuses,
    CURRENT_MONTH_PREFIX
  );

  assert.equal(afterMetrics.monthlyIncome, baseMetrics.monthlyIncome);
  assert.equal(afterMetrics.monthlyExpenses, baseMetrics.monthlyExpenses);
  assert.deepEqual(
    afterStatuses.map((s) => s.spent),
    baseStatuses.map((s) => s.spent)
  );
});

test('launchStripeCheckout and buildStripePaymentLinkUrl construct exact live Stripe Payment Links with client_reference_id and prefilled_email', async () => {
  const {
    STRIPE_PAYMENT_LINKS,
    buildStripePaymentLinkUrl,
    launchStripeCheckout,
  } = await import('./financeEngine');

  assert.equal(
    STRIPE_PAYMENT_LINKS.classic_pro,
    'https://buy.stripe.com/bJe9AU5Vb9Mz29qgHE7kc00'
  );
  assert.equal(
    STRIPE_PAYMENT_LINKS.live_sync_pass,
    'https://buy.stripe.com/bJefZi3N3cYL6pG8b87kc01'
  );

  // Without user (guest mode)
  assert.equal(
    buildStripePaymentLinkUrl('classic_pro', null),
    'https://buy.stripe.com/bJe9AU5Vb9Mz29qgHE7kc00'
  );
  assert.equal(
    buildStripePaymentLinkUrl('live_sync_pass', null),
    'https://buy.stripe.com/bJefZi3N3cYL6pG8b87kc01'
  );

  // With logged-in Supabase user (appends client_reference_id and prefilled_email)
  const testUser = {
    id: 'usr_supabase_9941_abcd',
    email: 'alex.morgan@greenbar.app',
  };

  const classicUrl = buildStripePaymentLinkUrl('classic_pro', testUser);
  assert.equal(
    classicUrl,
    'https://buy.stripe.com/bJe9AU5Vb9Mz29qgHE7kc00?client_reference_id=usr_supabase_9941_abcd&prefilled_email=alex.morgan%40greenbar.app'
  );
  assert.equal(
    buildStripePaymentLinkUrl('pdf_drops', testUser),
    'https://buy.stripe.com/bJe9AU5Vb9Mz29qgHE7kc00?client_reference_id=usr_supabase_9941_abcd&prefilled_email=alex.morgan%40greenbar.app'
  );

  const annualUrl = launchStripeCheckout('live_sync_pass', testUser);
  assert.equal(
    annualUrl,
    'https://buy.stripe.com/bJefZi3N3cYL6pG8b87kc01?client_reference_id=usr_supabase_9941_abcd&prefilled_email=alex.morgan%40greenbar.app'
  );
  assert.equal(
    buildStripePaymentLinkUrl('pro_annual', testUser),
    'https://buy.stripe.com/bJefZi3N3cYL6pG8b87kc01?client_reference_id=usr_supabase_9941_abcd&prefilled_email=alex.morgan%40greenbar.app'
  );
});

test('getSupabaseAuthRedirectUrl preserves /greenbar/ subpath via Vite BASE_URL and pathname fallback', async () => {
  const { getSupabaseAuthRedirectUrl } = await import('../hooks/useCloudVaultSync.ts');

  assert.equal(
    getSupabaseAuthRedirectUrl('/greenbar/', 'https://terminalsoftware.online', '/greenbar/'),
    'https://terminalsoftware.online/greenbar/'
  );
  assert.equal(
    getSupabaseAuthRedirectUrl('/', 'https://terminalsoftware.online', '/greenbar/'),
    'https://terminalsoftware.online/greenbar/'
  );
  assert.equal(
    getSupabaseAuthRedirectUrl('/', 'https://terminalsoftware.online', '/'),
    'https://terminalsoftware.online/'
  );
});

test('Zero-state ($0.00 / empty arrays) ledger calculations produce finite 0 values with zero NaN or degenerate loops', async () => {
  const {
    calculateNetWorth,
    computeMonthlySpendingComparison,
    computeCircularHealthMetrics,
    compute12MonthNetWorthTimeline,
    computePortfolioSummary,
    computeGoalProgressList,
    computeBudgetStatuses,
  } = await import('./financeEngine');

  const nw = calculateNetWorth([]);
  assert.equal(nw.totalAssets, 0);
  assert.equal(nw.totalDebt, 0);
  assert.equal(nw.netWorth, 0);

  const spendCurve = computeMonthlySpendingComparison([], CURRENT_MONTH_PREFIX, PREVIOUS_MONTH_PREFIX);
  assert.equal(spendCurve.length, 30);
  for (const pt of spendCurve) {
    assert.equal(pt.thisMonth, 0);
    assert.equal(pt.lastMonth, 0);
  }

  const budgetStatuses = computeBudgetStatuses([], [], CURRENT_MONTH_PREFIX, PREVIOUS_MONTH_PREFIX);
  assert.equal(budgetStatuses.length, 0);

  const health = computeCircularHealthMetrics([], [], budgetStatuses, CURRENT_MONTH_PREFIX);
  assert.ok(Number.isFinite(health.budgetHealthPercent));
  assert.ok(Number.isFinite(health.monthlySavingsRatePercent));
  assert.ok(Number.isFinite(health.cashToDebtRatio));
  assert.equal(health.monthlySavingsRatePercent, 0);
  assert.equal(health.cashToDebtRatio, 0);

  const timeline = compute12MonthNetWorthTimeline([], []);
  assert.equal(timeline.length, 12);
  for (const pt of timeline) {
    assert.equal(pt.assets, 0);
    assert.equal(pt.debt, 0);
    assert.equal(pt.netWorth, 0);
  }

  const portfolio = computePortfolioSummary([], []);
  assert.equal(portfolio.totalPortfolioValue, 0);
  assert.equal(portfolio.totalCostBasis, 0);
  assert.equal(portfolio.totalGainLossPercent, 0);
  assert.equal(portfolio.benchmarkHistory.length, 12);
  for (const pt of portfolio.benchmarkHistory) {
    assert.equal(pt.portfolioValue, 0);
    assert.equal(pt.costBasis, 0);
    assert.equal(pt.sp500Benchmark, 0);
  }

  const goalProgress = computeGoalProgressList([], []);
  assert.equal(goalProgress.length, 0);
});

test('RFC-4180 CSV parser handles 6-column bank exports, quoted commas, 2-digit MM/DD/YY dates, Debit/Credit Transaction Type, and extracts accountLast4 + mostRecentBalance', async () => {
  const {
    parseRfc4180CsvRows,
    parseStatementTextDeterministically,
    extractAccountLast4,
  } = await import('./financeEngine');
  const { SAMPLE_STATEMENT_CSV } = await import('./demoData');

  const bankCsv6Col = `Account Number,Transaction Description,Transaction Date,Transaction Type,Transaction Amount,Balance
"Checking - 7492","COFFEE SHOP, MAIN ST, #104",12/06/26,Debit,6.50,"5,420.15"
"Checking - 7492","DIRECT DEPOSIT, PAYROLL INC",12/05/2026,Credit,"3,850.00","5,426.65"
"Checking - 7492","GROCERY MARKET, FRESH FOODS",2026-12-03,Debit,94.25,"1,576.65"
`;

  const rows = parseRfc4180CsvRows(bankCsv6Col);
  assert.equal(rows.length, 4);
  assert.equal(rows[1][1], 'COFFEE SHOP, MAIN ST, #104');
  assert.equal(rows[1][5], '5,420.15');

  const parsed = parseStatementTextDeterministically(bankCsv6Col, INITIAL_MERCHANT_RULES);
  assert.equal(parsed.transactions.length, 3);
  assert.equal(parsed.metadata.accountLast4, '7492');
  assert.equal(parsed.metadata.mostRecentBalance, 5420.15);
  assert.equal(parsed.metadata.endingBalance, 5420.15);

  // Row 1: 12/06/26 -> 2026-12-06, Debit 6.50 -> expense
  assert.equal(parsed.transactions[0].date, '2026-12-06');
  assert.equal(parsed.transactions[0].type, 'expense');
  assert.equal(parsed.transactions[0].amount, 6.5);

  // Row 2: 12/05/2026 -> 2026-12-05, Credit 3,850.00 -> income
  assert.equal(parsed.transactions[1].date, '2026-12-05');
  assert.equal(parsed.transactions[1].type, 'income');
  assert.equal(parsed.transactions[1].amount, 3850.0);
  assert.equal(parsed.transactions[1].category, 'Income');

  // Row 3: 2026-12-03, Debit 94.25 -> expense
  assert.equal(parsed.transactions[2].date, '2026-12-03');
  assert.equal(parsed.transactions[2].type, 'expense');
  assert.equal(parsed.transactions[2].amount, 94.25);

  // Verify extractAccountLast4 fallback from filename when accountNumber has no 4 digits
  assert.equal(extractAccountLast4('', 'chase_checking_9182_dec2026.csv'), '9182');
  assert.equal(extractAccountLast4('Sample Checking 0000', 'statement.csv'), '0000');

  // Verify SAMPLE_STATEMENT_CSV uses 100% generic fictional data and parses cleanly
  const sampleParsed = parseStatementTextDeterministically(
    SAMPLE_STATEMENT_CSV,
    INITIAL_MERCHANT_RULES
  );
  assert.equal(sampleParsed.transactions.length, 5);
  assert.equal(sampleParsed.metadata.accountLast4, '0000');
  assert.equal(sampleParsed.metadata.mostRecentBalance, 4250);
});

test('Flexible CSV header detection supports Posted Date, Payee, Debit, Credit format and returns descriptive parseErrorReason on unrecognized headers', async () => {
  const { parseStatementTextDeterministically } = await import('./financeEngine');

  const splitDebitCreditCsv = `Posted Date,Payee,Debit,Credit
12/07/26,"Corner Bakery Cafe",14.20,
12/05/26,"Payroll Direct Deposit",,3200.00`;

  const parsedSplit = parseStatementTextDeterministically(
    splitDebitCreditCsv,
    INITIAL_MERCHANT_RULES
  );
  assert.equal(parsedSplit.transactions.length, 2);
  assert.equal(parsedSplit.transactions[0].date, '2026-12-07');
  assert.equal(parsedSplit.transactions[0].type, 'expense');
  assert.equal(parsedSplit.transactions[0].amount, 14.2);
  assert.equal(parsedSplit.transactions[1].date, '2026-12-05');
  assert.equal(parsedSplit.transactions[1].type, 'income');
  assert.equal(parsedSplit.transactions[1].amount, 3200);

  const unrecognizedCsv = `FooHeader,BarHeader,BazHeader
alpha,beta,gamma`;
  const failedParse = parseStatementTextDeterministically(
    unrecognizedCsv,
    INITIAL_MERCHANT_RULES
  );
  assert.equal(failedParse.transactions.length, 0);
  assert.ok(failedParse.parseErrorReason);
  assert.ok(failedParse.parseErrorReason!.includes('Unrecognized CSV headers'));
});

test('Transaction-to-budget matching is case-insensitive, maps aliases (timbers/rent -> Rent, citi/amex/autopay -> Loan Repayment, workada/payroll -> Paychecks), prevents phantom rollover on new categories, and surfaces unbudgeted spend', async () => {
  const {
    PREINSTALLED_BUDGET_GROUPS,
    ALL_PREINSTALLED_SUBCATEGORIES,
    computeBudgetStatuses,
    getMatchingTransactionsForBudget,
    getUnbudgetedTransactionsForMonth,
    parseStatementTextDeterministically,
  } = await import('./financeEngine');

  // Verify 11 pre-installed groups and 31 subcategories exist with SVG icons
  assert.equal(PREINSTALLED_BUDGET_GROUPS.length, 11);
  assert.equal(ALL_PREINSTALLED_SUBCATEGORIES.length, 31);

  // Import a CSV containing Timbers apartment rent, Workada payroll, Citi autopay, and an unbudgeted Electronics purchase
  const csv = `Account Number,Transaction Description,Transaction Date,Transaction Type,Transaction Amount,Balance
"Checking 7492","TIMBERS APARTMENT LEASE PMT",12/01/26,Debit,1850.00,4000.00
"Checking 7492","WORKADA DIRECT DEPOSIT PAYROLL",12/02/26,Credit,3500.00,7500.00
"Checking 7492","SOFI STUDENT LOAN AUTOPAY PMT",12/03/26,Debit,420.00,7080.00
"Checking 7492","APPLE STORE MACBOOK PRO",12/04/26,Debit,1299.00,5781.00`;

  const parsed = parseStatementTextDeterministically(
    csv,
    [],
    ALL_PREINSTALLED_SUBCATEGORIES.map((s) => s.name)
  );
  assert.equal(parsed.transactions.length, 4);
  assert.equal(parsed.transactions[0].category, 'Rent');
  assert.equal(parsed.transactions[1].type, 'income');
  assert.equal(parsed.transactions[1].category, 'Paychecks');
  assert.equal(parsed.transactions[2].category, 'Loan Repayment');
  assert.equal(parsed.transactions[3].category, 'Electronics');

  const testBudgets = [
    {
      id: 'b-rent',
      category: 'Rent',
      monthlyLimit: 1850,
      rolloverEnabled: true, // rollover enabled, but NO November transactions exist -> must NOT fabricate a phantom $1,850 rollover!
    },
    {
      id: 'b-loan',
      category: 'Loan Repayment',
      monthlyLimit: 400,
      rolloverEnabled: true,
      createdAtMonth: '2026-12',
    },
    {
      id: 'b-paychecks',
      category: 'Paychecks',
      monthlyLimit: 3500,
      rolloverEnabled: false,
      kind: 'income' as const,
    },
  ];

  const txs = [
    {
      id: 'tx-rent-lower',
      date: '2026-12-01',
      rawDescription: 'TIMBERS APARTMENT LEASE PMT',
      cleanMerchant: 'Timbers Apartment',
      amount: 1850,
      type: 'expense' as const,
      category: '  rent ', // lowercase + whitespace -> still matches 'Rent'
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    {
      id: 'tx-workada',
      date: '2026-12-02',
      rawDescription: 'WORKADA DIRECT DEPOSIT PAYROLL',
      cleanMerchant: 'Workada Payroll',
      amount: 3500,
      type: 'income' as const,
      category: 'Income', // generic 'Income' -> matches 'Paychecks' budget
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    {
      id: 'tx-citi',
      date: '2026-12-03',
      rawDescription: 'CITI CARD AUTOPAY PMT',
      cleanMerchant: 'Citi Autopay',
      amount: 420,
      type: 'expense' as const,
      category: 'Shopping', // even if imported with fallback 'Shopping', keyword 'CITI' matches 'Loan Repayment' budget
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    {
      id: 'tx-apple-unbudgeted',
      date: '2026-12-04',
      rawDescription: 'APPLE STORE MACBOOK PRO',
      cleanMerchant: 'Apple Store',
      amount: 1299,
      type: 'expense' as const,
      category: 'Electronics',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
  ];

  const statuses = computeBudgetStatuses(testBudgets, txs, '2026-12', '2026-11');
  const rentStatus = statuses.find((s) => s.id === 'b-rent')!;
  assert.equal(rentStatus.spent, 1850);
  assert.equal(rentStatus.rolloverAmount, 0); // Phantom Rollover Bug fixed: $0 prior rollover when no Nov history exists
  assert.equal(rentStatus.effectiveLimit, 1850);
  assert.equal(rentStatus.remaining, 0);

  const loanStatus = statuses.find((s) => s.id === 'b-loan')!;
  assert.equal(loanStatus.spent, 420);
  assert.equal(loanStatus.rolloverAmount, 0);
  assert.equal(loanStatus.overBy, 20);
  assert.equal(loanStatus.colorState, 'crimson');

  const paycheckStatus = statuses.find((s) => s.id === 'b-paychecks')!;
  assert.equal(paycheckStatus.spent, 3500);
  assert.equal(paycheckStatus.kind, 'income');

  const rentDrilldown = getMatchingTransactionsForBudget(testBudgets[0], testBudgets, txs, '2026-12');
  assert.equal(rentDrilldown.length, 1);
  assert.equal(rentDrilldown[0].transaction.cleanMerchant, 'Timbers Apartment');

  const unbudgeted = getUnbudgetedTransactionsForMonth(testBudgets, txs, '2026-12');
  assert.equal(unbudgeted.unbudgetedExpenseCategories.length, 1);
  assert.equal(unbudgeted.unbudgetedExpenseCategories[0].category, 'Electronics');
  assert.equal(unbudgeted.totalUnbudgetedExpenses, 1299);
});

test('detectPotentialDuplicatePairs, mergeDuplicateTransactionPair, and mergeAllExactDuplicateTransactions detect ±1 day duplicates, merge into one preserving category/notes, and respect Keep Both dismissals', async () => {
  const {
    detectPotentialDuplicatePairs,
    mergeDuplicateTransactionPair,
    mergeAllExactDuplicateTransactions,
    getDuplicatePairKey,
  } = await import('./financeEngine');

  const ledgerTxs = [
    {
      id: 'tx-dup-1a',
      date: '2026-12-06',
      rawDescription: 'POS DEBIT SQ *BLUE BOTTLE 0042',
      cleanMerchant: 'Blue Bottle Coffee',
      amount: 14.75,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
    },
    {
      id: 'tx-dup-1b',
      date: '2026-12-07', // ±1 day apart, same account, exact amount, normalized similar merchant
      rawDescription: 'SQ *BLUE BOTTLE COFFEE #0042',
      cleanMerchant: 'Blue Bottle Coffee',
      amount: 14.75,
      type: 'expense' as const,
      category: 'Coffee Shops',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
    },
    {
      id: 'tx-dup-2a',
      date: '2026-12-03',
      rawDescription: 'WHOLEFDS MKT 10248',
      cleanMerchant: 'Whole Foods Market',
      amount: 142.8,
      type: 'expense' as const,
      category: 'Groceries',
      accountId: 'acc-amex-gold',
      accountName: 'Amex Gold Card',
    },
    {
      id: 'tx-dup-2b',
      date: '2026-12-03', // exact same date
      rawDescription: 'WHOLEFDS MKT 10248',
      cleanMerchant: 'Whole Foods Market',
      amount: 142.8,
      type: 'expense' as const,
      category: 'Groceries',
      accountId: 'acc-amex-gold',
      accountName: 'Amex Gold Card',
    },
    {
      id: 'tx-non-dup-diff-day',
      date: '2026-12-10', // 3 days apart -> not flagged
      rawDescription: 'POS DEBIT SQ *BLUE BOTTLE 0042',
      cleanMerchant: 'Blue Bottle Coffee',
      amount: 14.75,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
    },
  ];

  const pairs = detectPotentialDuplicatePairs(ledgerTxs);
  assert.equal(pairs.length, 2);

  const blueBottlePair = pairs.find((p) => p.primary.cleanMerchant === 'Blue Bottle Coffee')!;
  assert.ok(blueBottlePair);
  assert.equal(blueBottlePair.daysApart, 1);

  const wholeFoodsPair = pairs.find((p) => p.primary.cleanMerchant === 'Whole Foods Market')!;
  assert.ok(wholeFoodsPair);
  assert.equal(wholeFoodsPair.daysApart, 0);
  assert.equal(wholeFoodsPair.isExactDuplicate, true);

  // Dismissing a pair via Keep Both excludes it from future duplicate scans
  const dismissedKey = getDuplicatePairKey('tx-dup-1a', 'tx-dup-1b');
  const pairsAfterDismiss = detectPotentialDuplicatePairs(ledgerTxs, [dismissedKey]);
  assert.equal(pairsAfterDismiss.length, 1);
  assert.equal(pairsAfterDismiss[0].primary.cleanMerchant, 'Whole Foods Market');

  // Merging a single pair into one preserves chosen category & notes and removes the duplicate
  const afterSingleMerge = mergeDuplicateTransactionPair(
    ledgerTxs,
    blueBottlePair.primary.id,
    blueBottlePair.duplicate.id,
    {
      category: 'Coffee Shops',
      rawDescription: 'Blue Bottle Morning Pour-Over (Merged)',
    }
  );
  assert.equal(afterSingleMerge.length, 4);
  const keptBlueBottle = afterSingleMerge.find((t) => t.id === blueBottlePair.primary.id)!;
  assert.equal(keptBlueBottle.category, 'Coffee Shops');
  assert.equal(keptBlueBottle.rawDescription, 'Blue Bottle Morning Pour-Over (Merged)');

  // Merge All Exact Duplicates shortcut resolves all active duplicate pairs
  const bulkMergeRes = mergeAllExactDuplicateTransactions(ledgerTxs);
  assert.equal(bulkMergeRes.mergedCount, 2);
  assert.equal(bulkMergeRes.nextTransactions.length, 3);
  assert.equal(detectPotentialDuplicatePairs(bulkMergeRes.nextTransactions).length, 0);
});

test('formatTrendsAxisCurrency formats negative Y-axis ticks cleanly as -$412 and -$1,957 instead of $-412', async () => {
  const { formatTrendsAxisCurrency } = await import('./financeEngine');

  assert.equal(formatTrendsAxisCurrency(-412), '-$412');
  assert.equal(formatTrendsAxisCurrency(-1957), '-$1,957');
  assert.equal(formatTrendsAxisCurrency(0), '$0');
  assert.equal(formatTrendsAxisCurrency(4650), '$4,650');
  assert.equal(formatTrendsAxisCurrency(-412, true), '-$412');
  assert.equal(formatTrendsAxisCurrency(-1957, true), '-$1,957');
  assert.equal(formatTrendsAxisCurrency(-20000, true), '-$20k');
  assert.equal(formatTrendsAxisCurrency(90000, true), '$90k');
});

test('v1.1 Feature 1: canonical sorted colon pair keys dismiss only that pair while flagging future accidental imports and honoring legacy :: keys', async () => {
  const {
    getDuplicatePairKey,
    detectPotentialDuplicatePairs,
  } = await import('./financeEngine');

  assert.equal(getDuplicatePairKey('tx-b', 'tx-a'), 'tx-a:tx-b');
  assert.equal(getDuplicatePairKey('tx-a', 'tx-b'), 'tx-a:tx-b');

  const txs = [
    {
      id: 'tx-1',
      date: '2026-12-10',
      rawDescription: 'COFFEE ROASTERS #1',
      cleanMerchant: 'Coffee Roasters',
      amount: 6.5,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
    },
    {
      id: 'tx-2',
      date: '2026-12-10',
      rawDescription: 'COFFEE ROASTERS #1',
      cleanMerchant: 'Coffee Roasters',
      amount: 6.5,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
    },
  ];

  const dismissed = [getDuplicatePairKey('tx-1', 'tx-2')];
  assert.equal(detectPotentialDuplicatePairs(txs, dismissed).length, 0);

  // Legacy double-colon keys remain backward-compatible
  assert.equal(detectPotentialDuplicatePairs(txs, ['tx-1::tx-2']).length, 0);

  // Future accidental import (tx-3) is still flagged against tx-1
  const txsWithNewImport = [
    ...txs,
    {
      id: 'tx-3',
      date: '2026-12-10',
      rawDescription: 'COFFEE ROASTERS #1',
      cleanMerchant: 'Coffee Roasters',
      amount: 6.5,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
    },
  ];
  const pairsAfterThird = detectPotentialDuplicatePairs(txsWithNewImport, dismissed);
  assert.equal(pairsAfterThird.length, 1);
  assert.ok(pairsAfterThird[0].pairKey.includes('tx-3'));
});

test('v1.1 Feature 2: Properties equity integrates into Net Worth, Rental Income/Property Expenses are built-in, and monthly cashflow computes accurately', async () => {
  const {
    calculateNetWorth,
    computePropertyMonthlyMetrics,
    DEFAULT_CATEGORIES,
    getBudgetCategoryMeta,
  } = await import('./financeEngine');
  const { runFullQASmokeAudit } = await import('./qaSmokeAuditor');
  const { INITIAL_BILL_REMINDERS } = await import('./demoData');

  assert.ok(DEFAULT_CATEGORIES.includes('Rental Income'));
  assert.ok(DEFAULT_CATEGORIES.includes('Property Expenses'));
  assert.equal(getBudgetCategoryMeta('Rental Income').kind, 'income');
  assert.equal(getBudgetCategoryMeta('Property Expenses').kind, 'expense');

  const properties = [
    {
      id: 'prop-oak',
      name: '123 Oak St Rental',
      estimatedValue: 450000,
      mortgageBalance: 300000,
    },
  ];

  const nwWithProp = calculateNetWorth(INITIAL_ACCOUNTS, properties);
  assert.equal(nwWithProp.propertyValueTotal, 450000);
  assert.equal(nwWithProp.propertyMortgageTotal, 300000);
  assert.equal(nwWithProp.propertyEquityTotal, 150000);
  assert.equal(nwWithProp.netWorth, 88474.5 + 150000);

  const propTxs = [
    ...INITIAL_TRANSACTIONS,
    {
      id: 'tx-rent-in',
      date: '2026-12-02',
      rawDescription: 'ZELLE RENT DEPOSIT OAK ST',
      cleanMerchant: 'Oak St Tenant',
      amount: 2800,
      type: 'income' as const,
      category: 'Rental Income',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
      propertyId: 'prop-oak',
    },
    {
      id: 'tx-prop-exp',
      date: '2026-12-05',
      rawDescription: 'PLUMBING REPAIR OAK ST',
      cleanMerchant: 'Oak St Plumbing',
      amount: 450,
      type: 'expense' as const,
      category: 'Property Expenses',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
      propertyId: 'prop-oak',
    },
    {
      id: 'tx-prop-prev-month',
      date: '2026-11-05',
      rawDescription: 'PRIOR MONTH RENT',
      cleanMerchant: 'Oak St Tenant',
      amount: 2800,
      type: 'income' as const,
      category: 'Rental Income',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
      propertyId: 'prop-oak',
    },
  ];

  const propMetrics = computePropertyMonthlyMetrics(properties[0], propTxs, '2026-12');
  assert.equal(propMetrics.equity, 150000);
  assert.equal(propMetrics.monthlyRentalIncome, 2800);
  assert.equal(propMetrics.monthlyPropertyExpenses, 450);
  assert.equal(propMetrics.monthlyNetCashFlow, 2350);
  assert.equal(propMetrics.taggedTransactionCount, 3);

  // QA Smoke Audit remains 18/18 PASS with properties and tagged transactions
  const qaReport = runFullQASmokeAudit({
    accounts: INITIAL_ACCOUNTS,
    transactions: propTxs,
    budgets: INITIAL_BUDGETS,
    rules: INITIAL_MERCHANT_RULES,
    bills: INITIAL_BILL_REMINDERS,
    holdings: INITIAL_HOLDINGS,
    goals: INITIAL_GOALS,
    properties,
    activeCategories: DEFAULT_CATEGORIES,
  });
  assert.equal(qaReport.overallStatus, 'ALL CHECKS PASS');
  assert.equal(qaReport.reconciliationMath.propertyEquityTotal, 150000);
});

test('v1.1 Feature 3: Subscriptions monthly equivalent cost, renewal advancement, upcoming alerts, and RFC 5545 .ics export with VALARM', async () => {
  const {
    advanceRenewalDate,
    computeMonthlyEquivalentSubscriptionCost,
    generateSubscriptionIcsContent,
    getDefaultReminderDaysForCycle,
    getUpcomingRenewalAlerts,
  } = await import('./financeEngine');

  assert.equal(getDefaultReminderDaysForCycle('annual'), 7);
  assert.equal(getDefaultReminderDaysForCycle('monthly'), 3);
  assert.equal(getDefaultReminderDaysForCycle('quarterly'), 3);

  const subs = [
    {
      id: 'sub-costco',
      name: 'Costco Executive',
      amount: 120,
      billingCycle: 'annual' as const,
      nextRenewalDate: '2026-12-25',
      reminderDaysBefore: 7,
      autoRenew: true,
      status: 'active' as const,
    },
    {
      id: 'sub-gym',
      name: 'Neighborhood Gym',
      amount: 90,
      billingCycle: 'quarterly' as const,
      nextRenewalDate: '2027-02-15',
      reminderDaysBefore: 3,
      autoRenew: true,
      status: 'active' as const,
    },
    {
      id: 'sub-netflix',
      name: 'Netflix',
      amount: 15.99,
      billingCycle: 'monthly' as const,
      nextRenewalDate: '2026-12-19', // overdue relative to 2026-12-20
      reminderDaysBefore: 3,
      autoRenew: true,
      status: 'active' as const,
    },
    {
      id: 'sub-canceled',
      name: 'Old Magazine',
      amount: 50,
      billingCycle: 'monthly' as const,
      nextRenewalDate: '2026-12-21',
      reminderDaysBefore: 7,
      autoRenew: false,
      status: 'canceled' as const,
    },
  ];

  // Monthly equivalent: 120/12 (10) + 90/3 (30) + 15.99 = 55.99 (canceled excluded)
  assert.equal(computeMonthlyEquivalentSubscriptionCost(subs), 55.99);

  // Upcoming alerts relative to 2026-12-20: Netflix (-1d overdue) and Costco (+5d within 7d window)
  const alerts = getUpcomingRenewalAlerts(subs, '2026-12-20');
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].subscription.id, 'sub-netflix');
  assert.equal(alerts[0].isOverdue, true);
  assert.equal(alerts[1].subscription.id, 'sub-costco');
  assert.equal(alerts[1].daysUntilRenewal, 5);

  // Renewal date advancement (including Jan 31 -> Feb 28 clamp)
  assert.equal(advanceRenewalDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(advanceRenewalDate('2026-12-25', 'quarterly'), '2027-03-25');
  assert.equal(advanceRenewalDate('2026-12-25', 'annual'), '2027-12-25');

  // RFC 5545 .ics output contains VCALENDAR, VEVENT, VALARM, TRIGGER:-P7D
  const ics = generateSubscriptionIcsContent(subs[0]);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261225'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20261226'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('ACTION:DISPLAY'));
  assert.ok(ics.includes('TRIGGER:-P7D'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('Budgeting v1.2 Feature 1: Negative Rollover carries prior overage, guards <=0 effectiveLimit against NaN/negative %, and respects per-tx budgetMonth', async () => {
  const {
    computeBudgetStatuses,
    getEffectiveBudgetMonth,
    getMatchingTransactionsForBudget,
    shiftYearMonth,
    formatYearMonthShort,
  } = await import('./financeEngine');
  const { runFullQASmokeAudit } = await import('./qaSmokeAuditor');

  assert.equal(shiftYearMonth('2026-12', 1), '2027-01');
  assert.equal(shiftYearMonth('2027-01', -1), '2026-12');
  assert.equal(formatYearMonthShort('2027-01'), 'Jan 2027');

  const baseBudgets = [
    {
      id: 'b-dining',
      category: 'Dining Out',
      monthlyLimit: 200,
      rolloverEnabled: true,
      negativeRolloverEnabled: false,
    },
    {
      id: 'b-extreme',
      category: 'Shopping',
      monthlyLimit: 200,
      rolloverEnabled: false,
      negativeRolloverEnabled: true,
    },
  ];

  const txs = [
    // November Dining Out: spent $230 ($30 overage)
    {
      id: 'tx-nov-dine',
      date: '2026-11-18',
      rawDescription: 'BISTRO',
      cleanMerchant: 'Bistro',
      amount: 230,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    // November Shopping: spent $450 ($250 overage -> extreme negative effectiveLimit -$50)
    {
      id: 'tx-nov-shop',
      date: '2026-11-20',
      rawDescription: 'MALL',
      cleanMerchant: 'Mall',
      amount: 450,
      type: 'expense' as const,
      category: 'Shopping',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    // December Dining Out: $50
    {
      id: 'tx-dec-dine',
      date: '2026-12-05',
      rawDescription: 'CAFE',
      cleanMerchant: 'Cafe',
      amount: 50,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    // December 30 Dining Out rolled to Jan 2027 budgetMonth
    {
      id: 'tx-dec-rolled',
      date: '2026-12-30',
      rawDescription: 'NYE GROCERY',
      cleanMerchant: 'Whole Foods',
      amount: 80,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Checking',
      budgetMonth: '2027-01',
    },
  ];

  assert.equal(getEffectiveBudgetMonth(txs[0]), '2026-11');
  assert.equal(getEffectiveBudgetMonth(txs[3]), '2027-01');

  // With negativeRolloverEnabled = false, Dining Out clamps rollover at 0 -> effectiveLimit = 200
  const decStatusesClamp = computeBudgetStatuses(baseBudgets, txs, '2026-12', '2026-11');
  const diningClamped = decStatusesClamp.find((b) => b.id === 'b-dining')!;
  assert.equal(diningClamped.rolloverAmount, 0);
  assert.equal(diningClamped.effectiveLimit, 200);
  assert.equal(diningClamped.spent, 50); // $80 rolled to 2027-01 is NOT counted in 2026-12!

  // Extreme negative rollover (effectiveLimit = -50): percentUsed must be finite and >= 0
  const extremeShop = decStatusesClamp.find((b) => b.id === 'b-extreme')!;
  assert.equal(extremeShop.rolloverAmount, -250);
  assert.equal(extremeShop.effectiveLimit, -50);
  assert.equal(extremeShop.overBy, 50);
  assert.equal(extremeShop.remaining, 0);
  assert.ok(Number.isFinite(extremeShop.percentUsed) && extremeShop.percentUsed >= 0);
  assert.equal(extremeShop.colorState, 'crimson');

  // Turn negativeRolloverEnabled ON for Dining Out -> effectiveLimit = 200 - 30 = 170
  const negOnBudgets = baseBudgets.map((b) =>
    b.id === 'b-dining' ? { ...b, negativeRolloverEnabled: true } : b
  );
  const decStatusesNeg = computeBudgetStatuses(negOnBudgets, txs, '2026-12', '2026-11');
  const diningNeg = decStatusesNeg.find((b) => b.id === 'b-dining')!;
  assert.equal(diningNeg.rolloverAmount, -30);
  assert.equal(diningNeg.effectiveLimit, 170);
  assert.equal(diningNeg.remaining, 120);

  // Rolled transaction appears in Jan 2027 matches and spending, excluded from Dec 2026
  const janMatches = getMatchingTransactionsForBudget(negOnBudgets[0], negOnBudgets, txs, '2027-01');
  assert.equal(janMatches.length, 1);
  assert.equal(janMatches[0].transaction.id, 'tx-dec-rolled');

  const janStatuses = computeBudgetStatuses(negOnBudgets, txs, '2027-01', '2026-12');
  const janDining = janStatuses.find((b) => b.id === 'b-dining')!;
  assert.equal(janDining.spent, 80);

  // QA Smoke Auditor Check 2 passes cleanly with negative rollover + budgetMonth overrides
  const qa = runFullQASmokeAudit({
    accounts: [
      {
        id: 'acc-1',
        name: 'Checking',
        institution: 'Chase',
        type: 'cash',
        subtype: 'checking',
        mask: '1111',
        balance: 5000,
        lastSynced: 'Just now',
      },
    ],
    transactions: txs,
    budgets: negOnBudgets,
    rules: [],
    bills: [],
    holdings: [],
    goals: [],
    displayedNetWorth: 5000,
    themeEnv: {
      activeTheme: 'Classic Light',
      htmlHasDarkClass: false,
    },
  });
  const check2 = qa.checks.find((c) => c.id === 'budget-rollover-math')!;
  assert.equal(check2.status, 'PASS');
});

test('Budgeting v1.2 Feature 2: Reimbursements roll back expense budgets, never divide negative/NaN, reduce spending, and preserve real Net Worth without inflating Monthly Income', async () => {
  const {
    computeBudgetStatuses,
    computeCircularHealthMetrics,
    computeMonthlySpendingComparison,
    compute12MonthNetWorthTimeline,
  } = await import('./financeEngine');
  const { runFullQASmokeAudit } = await import('./qaSmokeAuditor');

  const budgets = [
    {
      id: 'b-dining',
      category: 'Dining Out',
      monthlyLimit: 100,
      rolloverEnabled: false,
    },
    {
      id: 'b-phone',
      category: 'Phone',
      monthlyLimit: 80,
      rolloverEnabled: false,
    },
  ];

  const accounts = [
    {
      id: 'acc-1',
      name: 'Checking',
      institution: 'Chase',
      type: 'cash' as const,
      subtype: 'checking' as const,
      mask: '1111',
      balance: 2000,
      lastSynced: 'Just now',
    },
  ];

  const baseTxs = [
    {
      id: 'tx-paycheck',
      date: '2026-12-01',
      rawDescription: 'PAYROLL',
      cleanMerchant: 'Employer Payroll',
      amount: 1000,
      type: 'income' as const,
      category: 'Income',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    {
      id: 'tx-dinner',
      date: '2026-12-04',
      rawDescription: 'STEAKHOUSE',
      cleanMerchant: 'Steakhouse',
      amount: 120,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    {
      id: 'tx-phone',
      date: '2026-12-05',
      rawDescription: 'VERIZON WIRELESS',
      cleanMerchant: 'Verizon',
      amount: 60,
      type: 'expense' as const,
      category: 'Phone',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
  ];

  // Before payback: Dining Out is Over Budget ($120 / $100 -> crimson, overBy = 20)
  const beforeStatuses = computeBudgetStatuses(budgets, baseTxs, '2026-12', '2026-11');
  const diningBefore = beforeStatuses.find((b) => b.id === 'b-dining')!;
  assert.equal(diningBefore.overBy, 20);
  assert.equal(diningBefore.colorState, 'crimson');

  // Add $20 friend reimbursement for Dining Out & full+over $90 Mom payback for Phone
  const withPaybackTxs = [
    ...baseTxs,
    {
      id: 'tx-friend-venmo',
      date: '2026-12-06',
      rawDescription: 'VENMO FRIEND',
      cleanMerchant: 'Alex Venmo',
      amount: 20,
      type: 'income' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Checking',
      isReimbursement: true,
      reimbursementNote: 'Alex - dinner split',
    },
    {
      id: 'tx-mom-phone',
      date: '2026-12-07',
      rawDescription: 'ZELLE MOM',
      cleanMerchant: 'Mom',
      amount: 90, // exceeds $60 Phone bill -> netCredit = $30, percentUsed must clamp to 0
      type: 'income' as const,
      category: 'Phone',
      accountId: 'acc-1',
      accountName: 'Checking',
      isReimbursement: true,
      reimbursementNote: 'Mom - phone share',
    },
  ];

  const afterStatuses = computeBudgetStatuses(budgets, withPaybackTxs, '2026-12', '2026-11');
  const diningAfter = afterStatuses.find((b) => b.id === 'b-dining')!;
  assert.equal(diningAfter.grossSpent, 120);
  assert.equal(diningAfter.reimbursedAmount, 20);
  assert.equal(diningAfter.spent, 100);
  assert.equal(diningAfter.overBy, 0);
  assert.equal(diningAfter.percentUsed, 100);
  assert.equal(diningAfter.colorState, 'amber');

  const phoneAfter = afterStatuses.find((b) => b.id === 'b-phone')!;
  assert.equal(phoneAfter.grossSpent, 60);
  assert.equal(phoneAfter.reimbursedAmount, 90);
  assert.equal(phoneAfter.spent, 0);
  assert.equal(phoneAfter.netCredit, 30);
  assert.equal(phoneAfter.percentUsed, 0);
  assert.equal(phoneAfter.colorState, 'emerald');

  // Accounting Rule:
  // Earned Monthly Income must remain $1,000 (NOT $1,110), while Net Monthly Spending drops by $110 ($180 - $110 = $70)
  const health = computeCircularHealthMetrics(accounts, withPaybackTxs, afterStatuses, '2026-12');
  assert.equal(health.monthlyIncome, 1000);
  assert.equal(health.monthlyExpenses, 70);
  assert.equal(health.monthlyNetSavings, 930);
  assert.equal(health.monthlySavingsRatePercent, 93);
  assert.equal(health.budgetHealthPercent, 100);

  // Overview Monthly Spending vs Last Month reflects net spending ($70 at end of Dec, never dips negative)
  const curve = computeMonthlySpendingComparison(withPaybackTxs, '2026-12', '2026-11');
  assert.equal(curve[curve.length - 1].thisMonth, 70);
  assert.ok(curve.every((pt) => pt.thisMonth >= 0 && Number.isFinite(pt.thisMonth)));

  // Real cash inflows (including reimbursements) still count toward Net Worth timeline cashflow
  const timeline = compute12MonthNetWorthTimeline(accounts, withPaybackTxs, []);
  assert.equal(timeline[11].netWorth, 2000);
  assert.ok(timeline[10].assets < timeline[11].assets); // real positive cash surplus stepped assets up into Dec

  // QA Smoke Auditor passes 100% with reimbursements active
  const qa = runFullQASmokeAudit({
    accounts,
    transactions: withPaybackTxs,
    budgets,
    rules: [],
    bills: [],
    holdings: [],
    goals: [],
    displayedNetWorth: 2000,
    themeEnv: {
      activeTheme: 'Classic Light',
      htmlHasDarkClass: false,
    },
  });
  const check2 = qa.checks.find((c) => c.id === 'budget-rollover-math')!;
  assert.equal(check2.status, 'PASS');
});

test('v1.1.1 formatTransactionDateGroupLabel formats YYYY-MM-DD in local calendar without UTC off-by-one shifts', async () => {
  const { formatTransactionDateGroupLabel } = await import('./financeEngine');
  const label = formatTransactionDateGroupLabel('2026-12-01');
  assert.ok(label.includes('Dec') && label.includes('1') && label.includes('2026'), `Unexpected label: ${label}`);
  assert.equal(formatTransactionDateGroupLabel('invalid-date'), 'invalid-date');
});

test('v1.1.1 computeTransactionsMonthlySummary respects reimbursement accounting and excludes transfers', async () => {
  const { computeTransactionsMonthlySummary } = await import('./financeEngine');
  const txs = [
    {
      id: 't1',
      date: '2026-12-05',
      rawDescription: 'PAYROLL',
      cleanMerchant: 'Employer',
      amount: 3000,
      type: 'income' as const,
      category: 'Income',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    {
      id: 't2',
      date: '2026-12-06',
      rawDescription: 'DINNER',
      cleanMerchant: 'Bistro',
      amount: 120,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    {
      id: 't3',
      date: '2026-12-07',
      rawDescription: 'VENMO',
      cleanMerchant: 'Friend',
      amount: 40,
      type: 'income' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Checking',
      isReimbursement: true,
    },
    {
      id: 't4',
      date: '2026-12-08',
      rawDescription: 'XFER',
      cleanMerchant: 'Savings Transfer',
      amount: 500,
      type: 'expense' as const,
      category: 'Transfer',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
  ];

  const summary = computeTransactionsMonthlySummary(txs);
  assert.equal(summary.count, 4);
  assert.equal(summary.totalInflow, 3000);
  assert.equal(summary.grossOutflow, 120);
  assert.equal(summary.reimbursements, 40);
  assert.equal(summary.totalOutflow, 80);
  assert.equal(summary.netChange, 2920);
});

test('v1.1.1 transaction add, edit, delete recalculate linked cash & credit account balances and clean dismissed duplicate pairs', async () => {
  const {
    applyAccountBalanceForAddedTransaction,
    applyAccountBalanceForTransactionUpdate,
    revertAccountBalanceForDeletedTransaction,
    removeTransactionReferencesFromDismissedPairs,
    calculateNetWorth,
  } = await import('./financeEngine');

  const accounts = [
    {
      id: 'acc-cash',
      name: 'Checking',
      institution: 'Chase',
      type: 'cash' as const,
      subtype: 'checking' as const,
      balance: 1000,
      mask: '1111',
      lastSynced: '2026-12-20',
    },
    {
      id: 'acc-card',
      name: 'Amex',
      institution: 'Amex',
      type: 'credit' as const,
      subtype: 'credit_card' as const,
      balance: 200,
      mask: '2222',
      lastSynced: '2026-12-20',
    },
  ];

  // Add $50 expense on cash (-50 -> 950)
  const addedTx = {
    id: 'tx-new',
    date: '2026-12-10',
    rawDescription: 'CAFE',
    cleanMerchant: 'Cafe',
    amount: 50,
    type: 'expense' as const,
    category: 'Dining Out',
    accountId: 'acc-cash',
    accountName: 'Checking',
  };
  const afterAdd = applyAccountBalanceForAddedTransaction(accounts, addedTx);
  assert.equal(afterAdd.find((a) => a.id === 'acc-cash')!.balance, 950);

  // Edit tx: move from cash $50 -> credit card $80 (cash reverts +50 to 1000, credit increases by +80 to 280)
  const updatedTx = {
    ...addedTx,
    amount: 80,
    accountId: 'acc-card',
    accountName: 'Amex',
  };
  const afterEdit = applyAccountBalanceForTransactionUpdate(afterAdd, addedTx, updatedTx);
  assert.equal(afterEdit.find((a) => a.id === 'acc-cash')!.balance, 1000);
  assert.equal(afterEdit.find((a) => a.id === 'acc-card')!.balance, 280);
  assert.equal(calculateNetWorth(afterEdit).netWorth, 720);

  // Delete tx: credit card reverts by -80 back to 200
  const afterDelete = revertAccountBalanceForDeletedTransaction(afterEdit, updatedTx);
  assert.equal(afterDelete.find((a) => a.id === 'acc-card')!.balance, 200);
  assert.equal(calculateNetWorth(afterDelete).netWorth, 800);

  // Dismissed duplicate pair cleanup removes only pairs referencing deleted tx ID
  const cleanedPairs = removeTransactionReferencesFromDismissedPairs(
    ['tx-new:tx-other', 'tx-a:tx-b'],
    'tx-new'
  );
  assert.deepEqual(cleanedPairs, ['tx-a:tx-b']);
});

test('assertSupabaseMutationRows throws on error or silent 0-row RLS blocks and returns touched rows', async () => {
  const { assertSupabaseMutationRows } = await import('../lib/supabase.ts');

  const ok = assertSupabaseMutationRows([{ id: 'tx-1' }], null, 'Delete blocked or row not found');
  assert.deepEqual(ok, [{ id: 'tx-1' }]);

  assert.throws(
    () => assertSupabaseMutationRows([], null, 'Delete blocked or row not found'),
    /Delete blocked or row not found/
  );

  assert.throws(
    () => assertSupabaseMutationRows(null, null, 'Update blocked or row not found'),
    /Update blocked or row not found/
  );

  assert.throws(
    () =>
      assertSupabaseMutationRows(
        [{ id: 'tx-1' }],
        { message: 'new row violates row-level security policy' },
        'Delete blocked or row not found'
      ),
    /new row violates row-level security policy/
  );
});

test('buildTransactionUpdatePayload passes only editable transaction fields and never includes user_id', async () => {
  const { buildTransactionUpdatePayload } = await import('../lib/supabase.ts');

  const txWithExtras = {
    id: 'tx-edit-1',
    date: '2026-12-15',
    rawDescription: 'TRADER JOES #123',
    cleanMerchant: "Trader Joe's",
    amount: 64.2,
    type: 'expense' as const,
    category: 'Groceries',
    accountId: 'acc-1',
    accountName: 'Checking',
    propertyId: 'prop-1',
    budgetMonth: '2027-01',
    isReimbursement: false,
    user_id: undefined,
  } as unknown as import('../types/finance.ts').Transaction;

  const payload = buildTransactionUpdatePayload(txWithExtras);
  assert.equal('user_id' in payload, false);
  assert.equal('id' in payload, false);
  assert.equal(payload.date, '2026-12-15');
  assert.equal(payload.clean_merchant, "Trader Joe's");
  assert.equal(payload.amount, 64.2);
  assert.equal(payload.type, 'expense');
  assert.equal(payload.category, 'Groceries');
  assert.equal(payload.account_id, 'acc-1');
  assert.equal(payload.property_id, 'prop-1');
  assert.equal(payload.budget_month, '2027-01');
  assert.equal(payload.is_reimbursement, false);
});

test('v1.1.2 computeCategoryMonthRollover carries positive surplus and negative deficit chronologically across months and ignores legacy lastMonthCarryover: 0', async () => {
  const { computeCategoryMonthRollover, computeBudgetStatuses } = await import('./financeEngine');
  const { buildBudgetUpdatePayload } = await import('../lib/supabase.ts');

  const budgets = [
    {
      id: 'b-pos',
      category: 'Dining Out',
      monthlyLimit: 200,
      rolloverEnabled: true,
      allowNegativeRollover: false,
      lastMonthCarryover: 0, // legacy v1.1 placeholder must NOT block chronological rollover!
    },
    {
      id: 'b-neg',
      category: 'Shopping',
      monthlyLimit: 200,
      rolloverEnabled: false,
      allowNegativeRollover: true,
      lastMonthCarryover: 0,
    },
  ];

  const txs = [
    // Month 1 (2026-10): Dining Out spends $155 -> +$45 surplus; Shopping spends $230 -> -$30 deficit
    {
      id: 'tx-m1-dine',
      date: '2026-10-12',
      rawDescription: 'CAFE',
      cleanMerchant: 'Cafe',
      amount: 155,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Card',
    },
    {
      id: 'tx-m1-shop',
      date: '2026-10-14',
      rawDescription: 'TARGET',
      cleanMerchant: 'Target',
      amount: 230,
      type: 'expense' as const,
      category: 'Shopping',
      accountId: 'acc-1',
      accountName: 'Card',
    },
    // Month 2 (2026-11): Dining Out spends $180 with $245 available -> +$65 carries to Month 3
    {
      id: 'tx-m2-dine',
      date: '2026-11-10',
      rawDescription: 'BISTRO',
      cleanMerchant: 'Bistro',
      amount: 180,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Card',
    },
    // Month 2 (2026-11): Shopping spends $200 with $170 available -> -$30 carries to Month 3
    {
      id: 'tx-m2-shop',
      date: '2026-11-15',
      rawDescription: 'AMAZON',
      cleanMerchant: 'Amazon',
      amount: 200,
      type: 'expense' as const,
      category: 'Shopping',
      accountId: 'acc-1',
      accountName: 'Card',
    },
  ];

  // Month 1 -> Month 2 Positive Rollover: $200 + $45 = $245 available
  const m2Pos = computeCategoryMonthRollover(budgets[0], '2026-11', txs, budgets);
  assert.equal(m2Pos.incomingCarryover, 45);
  assert.equal(m2Pos.effectiveLimit, 245);
  assert.equal(m2Pos.netSpent, 180);
  assert.equal(m2Pos.nextMonthCarryover, 65);

  // Month 2 -> Month 3 Positive Rollover chains accurately: $200 + $65 = $265 available
  const m3Pos = computeCategoryMonthRollover(budgets[0], '2026-12', txs, budgets);
  assert.equal(m3Pos.incomingCarryover, 65);
  assert.equal(m3Pos.effectiveLimit, 265);

  // Month 1 -> Month 2 Negative Rollover: $200 - $30 = $170 available (NOT clamped to 0!)
  const m2Neg = computeCategoryMonthRollover(budgets[1], '2026-11', txs, budgets);
  assert.equal(m2Neg.incomingCarryover, -30);
  assert.equal(m2Neg.effectiveLimit, 170);
  assert.equal(m2Neg.netSpent, 200);
  assert.equal(m2Neg.nextMonthCarryover, -30);

  // computeBudgetStatuses reflects exact carryovers
  const novStatuses = computeBudgetStatuses(budgets, txs, '2026-11');
  assert.equal(novStatuses.find((s) => s.id === 'b-pos')!.rolloverAmount, 45);
  assert.equal(novStatuses.find((s) => s.id === 'b-pos')!.effectiveLimit, 245);
  assert.equal(novStatuses.find((s) => s.id === 'b-neg')!.rolloverAmount, -30);
  assert.equal(novStatuses.find((s) => s.id === 'b-neg')!.effectiveLimit, 170);

  // Supabase budget update payload maps allow_negative_rollover cleanly without user_id
  const dbPayload = buildBudgetUpdatePayload(budgets[1]);
  assert.equal(dbPayload.rollover_enabled, false);
  assert.equal(dbPayload.allow_negative_rollover, true);
  assert.equal(dbPayload.monthly_limit, 200);
  assert.equal('user_id' in dbPayload, false);
});

test('v1.1.2 Credit Card CSV & PDF parser distinguishes charges, merchant refunds (as category credits), and CC payments across Chase, Amex/Citi, split columns, PDF sections, and manual Flip', async () => {
  const {
    parseStatementTextDeterministically,
    parseRawStatementAmount,
    flipParsedImportItemsChargesAndRefunds,
    setParsedImportItemRole,
    computeCircularHealthMetrics,
    computeBudgetStatuses,
  } = await import('./financeEngine');

  // 1. Raw amount normalization BEFORE stripping symbols
  assert.deepEqual(parseRawStatementAmount('(45.00)'), {
    amount: 45,
    hasExplicitPlus: false,
    hasExplicitMinus: true,
    isCrSuffix: false,
    isDrSuffix: false,
  });
  assert.deepEqual(parseRawStatementAmount('45.00-'), {
    amount: 45,
    hasExplicitPlus: false,
    hasExplicitMinus: true,
    isCrSuffix: false,
    isDrSuffix: false,
  });
  assert.deepEqual(parseRawStatementAmount('45.00 CR'), {
    amount: 45,
    hasExplicitPlus: false,
    hasExplicitMinus: false,
    isCrSuffix: true,
    isDrSuffix: false,
  });

  // 2. Chase-style Credit Card CSV (negative charges, positive refunds, PAYMENT THANK YOU)
  const chaseCsv = `Transaction Date,Post Date,Description,Category,Type,Amount
12/01/2026,12/02/2026,AMZN MKTP US*12345,Shopping,Sale,-120.00
12/02/2026,12/03/2026,WHOLE FOODS MARKET,Groceries,Sale,-85.50
12/03/2026,12/04/2026,CHIPOTLE MEXICAN GRILL,Dining Out,Sale,-16.75
12/04/2026,12/05/2026,AMZN MKTP US*12345,Shopping,Return,45.00
12/05/2026,12/05/2026,PAYMENT THANK YOU - WEB,,Payment,500.00`;

  const chaseParsed = parseStatementTextDeterministically(chaseCsv, [], undefined, {
    accountType: 'credit',
    fileName: 'Chase_Sapphire_Dec2026.csv',
  });
  assert.equal(chaseParsed.transactions.length, 5);
  assert.equal(chaseParsed.transactions[0].type, 'expense');
  assert.equal(chaseParsed.transactions[0].importRole, 'expense');
  assert.equal(chaseParsed.transactions[1].type, 'expense');
  assert.equal(chaseParsed.transactions[2].type, 'expense');
  // Merchant return: refund / isReimbursement offsetting Shopping, NOT income!
  assert.equal(chaseParsed.transactions[3].importRole, 'refund');
  assert.equal(chaseParsed.transactions[3].type, 'income');
  assert.equal(chaseParsed.transactions[3].isReimbursement, true);
  assert.equal(chaseParsed.transactions[3].category, 'Shopping');
  // Card bill payment: neutral Transfer
  assert.equal(chaseParsed.transactions[4].importRole, 'payment');
  assert.equal(chaseParsed.transactions[4].category, 'Transfer');

  // 3. Amex / Citi / Capital One single-Amount Credit Card CSV (positive charges, negative refunds, no Type column)
  const amexCsv = `Date,Description,Amount
12/01/2026,AMAZON MARKETPLACE,120.00
12/02/2026,TRADER JOES #109,85.00
12/03/2026,STARBUCKS COFFEE,7.50
12/04/2026,AMAZON MARKETPLACE,-45.00
12/05/2026,ONLINE PAYMENT - THANK YOU,-400.00`;

  const amexParsed = parseStatementTextDeterministically(amexCsv, [], undefined, {
    accountType: 'credit',
    fileName: 'Amex_Gold.csv',
  });
  assert.equal(amexParsed.detectedSignConvention, 'positive_charges');
  assert.equal(amexParsed.transactions.length, 5);
  assert.equal(amexParsed.transactions[0].importRole, 'expense');
  assert.equal(amexParsed.transactions[0].type, 'expense');
  assert.equal(amexParsed.transactions[1].importRole, 'expense');
  assert.equal(amexParsed.transactions[2].importRole, 'expense');
  assert.equal(amexParsed.transactions[3].importRole, 'refund');
  assert.equal(amexParsed.transactions[3].isReimbursement, true);
  assert.equal(amexParsed.transactions[3].category, 'Shopping');
  assert.equal(amexParsed.transactions[4].importRole, 'payment');
  assert.equal(amexParsed.transactions[4].category, 'Transfer');

  // Verify accounting impact: $120 Amazon charge + $45 Amazon refund => $75 net Shopping spend & $0 Earned Income!
  const importedTxs = amexParsed.transactions.map((t, i) => ({
    id: `cc-${i}`,
    date: t.date,
    rawDescription: t.rawDescription,
    cleanMerchant: t.cleanMerchant,
    amount: t.amount,
    type: t.type,
    category: t.category,
    accountId: 'acc-amex',
    accountName: 'Amex Gold',
    isReimbursement: t.isReimbursement,
  }));
  const ccBudgets = [
    { id: 'b-shop', category: 'Shopping', monthlyLimit: 200, rolloverEnabled: false },
  ];
  const statuses = computeBudgetStatuses(ccBudgets, importedTxs, '2026-12');
  assert.equal(statuses[0].spent, 75); // $120 - $45 refund
  const health = computeCircularHealthMetrics([], importedTxs, statuses, '2026-12');
  assert.equal(health.monthlyIncome, 0); // Neither refund nor CC payment inflates Monthly Income!
  assert.equal(health.monthlyExpenses, 167.5); // 120 + 85 + 7.5 - 45 = 167.5

  // 4. Separate Charges / Credits columns on Credit Card CSV
  const splitCcCsv = `Date,Description,Charges,Credits
2026-12-02,TARGET STORE #22,60.00,
2026-12-03,TARGET STORE #22,,20.00
2026-12-05,AUTOPAY PAYMENT,,300.00`;
  const splitParsed = parseStatementTextDeterministically(splitCcCsv, [], undefined, {
    accountType: 'credit',
  });
  assert.equal(splitParsed.transactions[0].importRole, 'expense');
  assert.equal(splitParsed.transactions[1].importRole, 'refund');
  assert.equal(splitParsed.transactions[1].isReimbursement, true);
  assert.equal(splitParsed.transactions[1].category, 'Shopping');
  assert.equal(splitParsed.transactions[2].importRole, 'payment');
  assert.equal(splitParsed.transactions[2].category, 'Transfer');

  // 5. PDF Statement Text with section headers, parentheses, trailing minus, and CR suffix
  const pdfText = `Statement Period: 12/01/2026 - 12/31/2026
Payments and Other Credits
12/02/2026 DIRECTPAY AUTOMATIC PAYMENT 450.00
12/04/2026 UNITED AIRLINES CREDIT 110.00 CR
Purchases
12/05/2026 WHOLE FOODS MARKET 92.40
12/06/2026 AMAZON MARKETPLACE (32.00)
12/07/2026 NIKE STORE RETURN 48.00-`;
  const pdfParsed = parseStatementTextDeterministically(pdfText, [], undefined, {
    accountType: 'credit',
  });
  assert.equal(pdfParsed.transactions.length, 5);
  assert.equal(pdfParsed.transactions[0].importRole, 'payment');
  assert.equal(pdfParsed.transactions[0].category, 'Transfer');
  assert.equal(pdfParsed.transactions[1].importRole, 'refund');
  assert.equal(pdfParsed.transactions[1].category, 'Travel');
  assert.equal(pdfParsed.transactions[2].importRole, 'expense');
  assert.equal(pdfParsed.transactions[3].importRole, 'refund');
  assert.equal(pdfParsed.transactions[4].importRole, 'refund');

  // 6. Manual "Flip Charges <-> Refunds" & per-row override
  const preview = amexParsed.transactions.map((t, i) => ({
    id: `p-${i}`,
    date: t.date,
    rawDescription: t.rawDescription,
    cleanMerchant: t.cleanMerchant,
    amount: t.amount,
    type: t.type,
    category: t.category,
    matchedByRule: t.matchedByRule,
    isDuplicate: false,
    selected: true,
    isReimbursement: t.isReimbursement,
    reimbursementNote: t.reimbursementNote,
    importRole: t.importRole,
  }));
  const flipped = flipParsedImportItemsChargesAndRefunds(preview);
  assert.equal(flipped[0].importRole, 'refund');
  assert.equal(flipped[0].isReimbursement, true);
  assert.equal(flipped[3].importRole, 'expense');
  assert.equal(flipped[3].isReimbursement, undefined);
  // CC payment stays untouched!
  assert.equal(flipped[4].importRole, 'payment');
  assert.equal(flipped[4].category, 'Transfer');

  const overridden = setParsedImportItemRole(preview[0], 'payment');
  assert.equal(overridden.importRole, 'payment');
  assert.equal(overridden.category, 'Transfer');
});

test('HOTFIX v1.2.2: supports CR prefix, case-insensitive CC account variants, importMode override, multi-page PDF Payments and Other Credits, and committed refund balance/spending accounting', async () => {
  const {
    parseRawStatementAmount,
    isCreditCardAccountLike,
    parseStatementTextDeterministically,
    computeCircularHealthMetrics,
    getSignedAccountBalanceEffect,
  } = await import('./financeEngine');

  assert.equal(parseRawStatementAmount('CR 45.00')?.isCrSuffix, true);
  assert.equal(parseRawStatementAmount('CR $45.00')?.amount, 45);
  assert.equal(parseRawStatementAmount('($25.00)')?.hasExplicitMinus, true);
  assert.equal(parseRawStatementAmount('25.00-')?.hasExplicitMinus, true);
  assert.equal(parseRawStatementAmount('25.00 CR')?.isCrSuffix, true);

  for (const variant of ['credit', 'credit_card', 'Credit Card', 'CC', 'liability', 'card']) {
    assert.equal(isCreditCardAccountLike({ type: variant }), true, `${variant} should be CC`);
  }
  assert.equal(isCreditCardAccountLike({ type: 'cash', subtype: 'checking' }), false);

  const multiPagePdf = [
    'Purchases',
    '12/02/2026 NORDSTROM #0421 $80.00',
    '12/03/2026 TRADER JOES #112 $55.00',
    'Payments and Other Credits',
    '12/06/2026 NORDSTROM RETURN ($25.00)',
    'Page 2 of 3',
    'Account Summary (continued)',
    '12/07/2026 AMAZON MARKETPLACE ADJUSTMENT 25.00-',
    '12/08/2026 REI GEAR RETURN CR $25.00',
    '12/09/2026 AIRLINE STATEMENT CREDIT 40.00',
    '12/15/2026 AUTOMATIC PAYMENT THANK YOU 300.00',
  ].join('\n');

  const parsed = parseStatementTextDeterministically(multiPagePdf, [], undefined, {
    importMode: 'credit_card',
  });
  assert.equal(parsed.isCreditCardImport, true);
  assert.equal(parsed.transactions.find((t) => t.rawDescription.includes('NORDSTROM #0421'))?.importRole, 'expense');
  for (const kw of ['NORDSTROM RETURN', 'AMAZON MARKETPLACE', 'REI GEAR RETURN', 'AIRLINE STATEMENT CREDIT']) {
    const row = parsed.transactions.find((t) => t.rawDescription.includes(kw))!;
    assert.equal(row.importRole, 'refund', `${kw} should be refund`);
    assert.equal(row.isReimbursement, true, `${kw} should set isReimbursement=true`);
  }
  assert.equal(
    parsed.transactions.find((t) => t.rawDescription.includes('AUTOMATIC PAYMENT'))?.importRole,
    'payment'
  );

  // Explicit checking_savings override respects checking conventions even on card keywords
  const forcedChecking = parseStatementTextDeterministically(
    '12/05/2026 DIRECT DEPOSIT WORKADA +1500.00\n12/06/2026 COFFEE SHOP -6.50',
    [],
    undefined,
    { importMode: 'checking_savings', accountType: 'credit' }
  );
  assert.equal(forcedChecking.isCreditCardImport, false);
  assert.equal(forcedChecking.transactions[0].type, 'income');
  assert.equal(forcedChecking.transactions[1].type, 'expense');

  // Committed refund reduces netSpent & CC balance without inflating Monthly Income
  const accounts: import('../types/finance.ts').Account[] = [
    {
      id: 'acc-cc',
      name: 'Amex Gold',
      institution: 'American Express',
      type: 'credit',
      subtype: 'credit_card',
      mask: '1001',
      balance: 200,
      lastSynced: '2026-12-20T00:00:00Z',
    },
  ];
  const budgets: import('../types/finance.ts').BudgetCategory[] = [
    { id: 'b-shop', category: 'Shopping', monthlyLimit: 100, rolloverEnabled: false, allowNegativeRollover: false },
  ];
  const txs: import('../types/finance.ts').Transaction[] = [
    {
      id: 'tx-pay',
      date: '2026-12-01',
      rawDescription: 'PAYROLL',
      cleanMerchant: 'Payroll',
      amount: 3000,
      type: 'income',
      category: 'Paychecks',
      accountId: 'acc-chk',
      accountName: 'Checking',
    },
    {
      id: 'tx-exp',
      date: '2026-12-02',
      rawDescription: 'NORDSTROM',
      cleanMerchant: 'Nordstrom',
      amount: 50,
      type: 'expense',
      category: 'Shopping',
      accountId: 'acc-cc',
      accountName: 'Amex Gold',
    },
    {
      id: 'tx-ref',
      date: '2026-12-05',
      rawDescription: 'NORDSTROM RETURN',
      cleanMerchant: 'Nordstrom',
      amount: 25,
      type: 'income',
      category: 'Shopping',
      accountId: 'acc-cc',
      accountName: 'Amex Gold',
      isReimbursement: true,
      reimbursementNote: 'Credit card refund',
    },
  ];
  const statuses = computeBudgetStatuses(budgets, txs, '2026-12');
  assert.equal(statuses[0].grossSpent, 50);
  assert.equal(statuses[0].reimbursedAmount, 25);
  assert.equal(statuses[0].spent, 25);
  const health = computeCircularHealthMetrics(accounts, txs, statuses, '2026-12');
  assert.equal(health.monthlyIncome, 3000);
  assert.equal(health.monthlyExpenses, 25);
  assert.equal(getSignedAccountBalanceEffect(txs[1], 'credit'), 50);
  assert.equal(getSignedAccountBalanceEffect(txs[2], 'credit'), -25);
});

test('HOTFIX v1.2.2: renameBudgetCategoryCascade updates budgets/transactions/rules/subscriptions and deleteBudgetCategoryCascade reassigns to Uncategorized', async () => {
  const { renameBudgetCategoryCascade, deleteBudgetCategoryCascade } = await import('./financeEngine');

  const budgets: import('../types/finance.ts').BudgetCategory[] = [
    { id: 'b-dining', category: 'Dining Out', monthlyLimit: 300, rolloverEnabled: true, allowNegativeRollover: false },
    { id: 'b-groc', category: 'Groceries', monthlyLimit: 500, rolloverEnabled: false, allowNegativeRollover: false },
  ];
  const txs: import('../types/finance.ts').Transaction[] = [
    {
      id: 'tx-1',
      date: '2026-12-03',
      rawDescription: 'SWEETGREEN',
      cleanMerchant: 'Sweetgreen',
      amount: 22,
      type: 'expense',
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Card',
    },
    {
      id: 'tx-2',
      date: '2026-12-04',
      rawDescription: 'COSTCO SPLIT',
      cleanMerchant: 'Costco',
      amount: 60,
      type: 'expense',
      category: 'Groceries + 1 split',
      accountId: 'acc-1',
      accountName: 'Card',
      isSplit: true,
      splits: [
        { id: 'sp-1', category: 'Groceries', amount: 40 },
        { id: 'sp-2', category: 'Dining Out', amount: 20 },
      ],
    },
  ];
  const rules: import('../types/finance.ts').MerchantRule[] = [
    { id: 'r-1', merchantPattern: 'sweetgreen', cleanMerchant: 'Sweetgreen', category: 'Dining Out', createdAt: '2026-12-01' },
  ];
  const subs: import('../types/finance.ts').MembershipSubscription[] = [
    {
      id: 's-1',
      name: 'Coffee Club',
      amount: 19,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-01',
      reminderDaysBefore: 3,
      autoRenew: true,
      status: 'active',
      category: 'Dining Out',
    },
  ];

  const renamed = renameBudgetCategoryCascade({
    budgets,
    transactions: txs,
    rules,
    subscriptions: subs,
    budgetId: 'b-dining',
    nextCategory: 'Restaurants',
    nextMonthlyLimit: 350,
    rolloverEnabled: true,
    negativeRolloverEnabled: true,
  });

  assert.equal(renamed.ok, true);
  assert.equal(renamed.budgets[0].category, 'Restaurants');
  assert.equal(renamed.budgets[0].monthlyLimit, 350);
  assert.equal(renamed.budgets[0].allowNegativeRollover, true);
  assert.equal(renamed.transactions[0].category, 'Restaurants');
  assert.equal(renamed.transactions[1].splits?.[1].category, 'Restaurants');
  assert.equal(renamed.rules[0].category, 'Restaurants');
  assert.equal(renamed.subscriptions[0].category, 'Restaurants');

  const dup = renameBudgetCategoryCascade({
    budgets: renamed.budgets,
    transactions: renamed.transactions,
    rules: renamed.rules,
    subscriptions: renamed.subscriptions,
    budgetId: 'b-dining',
    nextCategory: 'groceries',
    nextMonthlyLimit: 350,
    rolloverEnabled: true,
    negativeRolloverEnabled: true,
  });
  assert.equal(dup.ok, false);
  assert.ok(dup.error);

  const deleted = deleteBudgetCategoryCascade({
    budgets: renamed.budgets,
    transactions: renamed.transactions,
    rules: renamed.rules,
    subscriptions: renamed.subscriptions,
    budgetId: 'b-dining',
  });
  assert.equal(deleted.deletedBudget?.id, 'b-dining');
  assert.equal(deleted.budgets.length, 1);
  assert.equal(deleted.reassignedCount, 2);
  assert.equal(deleted.transactions.length, 2);
  assert.equal(deleted.transactions[0].category, 'Uncategorized');
  assert.equal(deleted.transactions[1].splits?.[1].category, 'Uncategorized');
  assert.equal(deleted.rules[0].category, 'Uncategorized');
  assert.equal(deleted.subscriptions[0].category, 'Uncategorized');
});

test('Removing or renaming built-in categories (e.g. Rent) persists across simulated reload, supports restore, and keeps Budget Health % NaN-free', async () => {
  const {
    isBuiltinBudgetCategory,
    reconcileBudgetsWithPreferences,
    getActiveSelectableCategories,
    getUnbudgetedTransactionsForMonth,
    renameBudgetCategoryCascade,
    deleteBudgetCategoryCascade,
    computeBudgetStatuses,
    computeCircularHealthMetrics,
  } = await import('./financeEngine');

  assert.equal(isBuiltinBudgetCategory('Rent'), true);
  assert.equal(isBuiltinBudgetCategory('Housing'), true);
  assert.equal(isBuiltinBudgetCategory('My Custom Hobby'), false);

  const initialBudgets = [
    { id: 'b-rent', category: 'Rent', group: 'Housing', monthlyLimit: 1800, rolloverEnabled: true },
    { id: 'b-groc', category: 'Groceries', group: 'Food & Dining', monthlyLimit: 600, rolloverEnabled: true },
  ];
  const initialTxs = [
    {
      id: 'tx-rent-1',
      date: '2026-12-01',
      rawDescription: 'OAKWOOD APARTMENTS RENT',
      cleanMerchant: 'Oakwood Apartments',
      amount: 1800,
      type: 'expense' as const,
      category: 'Rent',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    {
      id: 'tx-groc-1',
      date: '2026-12-05',
      rawDescription: 'TRADER JOES',
      cleanMerchant: 'Trader Joes',
      amount: 150,
      type: 'expense' as const,
      category: 'Groceries',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
  ];

  // 1. Remove built-in Rent while keeping existing Rent transaction as-is
  const removedRent = deleteBudgetCategoryCascade({
    budgets: initialBudgets,
    transactions: initialTxs,
    rules: [{ id: 'r1', merchantPattern: 'oakwood', cleanMerchant: 'Oakwood', category: 'Rent', createdAt: '2026-12-01' }],
    subscriptions: [{ id: 's1', name: 'Oakwood', amount: 1800, billingCycle: 'monthly', nextRenewalDate: '2027-01-01', reminderDaysBefore: 3, autoRenew: true, status: 'active', category: 'Rent' }],
    budgetId: 'b-rent',
    transactionAction: 'keep',
  });
  assert.equal(removedRent.budgets.length, 1);
  assert.equal(removedRent.matchedCount, 1);
  assert.equal(removedRent.reassignedCount, 0);
  assert.equal(removedRent.hiddenCategoryKey, 'rent');
  // Historical transaction preserved untouched
  assert.equal(removedRent.transactions[0].category, 'Rent');

  // Hidden category disappears from unbudgeted Budget resurfacing & selectable dropdowns
  const hiddenList = [removedRent.hiddenCategoryKey!];
  const unbudgetedAfterHide = getUnbudgetedTransactionsForMonth(
    removedRent.budgets,
    removedRent.transactions,
    '2026-12',
    hiddenList
  );
  assert.equal(
    unbudgetedAfterHide.unbudgetedExpenseCategories.some((u) => u.category === 'Rent'),
    false
  );
  const selectableAfterHide = getActiveSelectableCategories(removedRent.budgets, hiddenList, {});
  assert.equal(selectableAfterHide.includes('Rent'), false);
  assert.equal(selectableAfterHide.includes('Groceries'), true);

  // Simulated reload/hydration never re-injects hidden Rent
  const reloadedBudgets = reconcileBudgetsWithPreferences(
    [...removedRent.budgets, { id: 'b-rent-dup', category: 'Rent', monthlyLimit: 1800, rolloverEnabled: true }],
    hiddenList,
    {}
  );
  assert.equal(reloadedBudgets.some((b) => b.category === 'Rent'), false);

  // Restore clears hidden flag and brings Rent back into selectable categories
  const selectableAfterRestore = getActiveSelectableCategories(removedRent.budgets, [], {});
  assert.equal(selectableAfterRestore.includes('Rent'), true);

  // 2. Rename built-in Rent -> Lease (updating group cleanly) and verify no duplicate old default on reload
  const renamedRent = renameBudgetCategoryCascade({
    budgets: initialBudgets,
    transactions: initialTxs,
    rules: [{ id: 'r1', merchantPattern: 'oakwood', cleanMerchant: 'Oakwood', category: 'Rent', createdAt: '2026-12-01' }],
    subscriptions: [{ id: 's1', name: 'Oakwood', amount: 1800, billingCycle: 'monthly', nextRenewalDate: '2027-01-01', reminderDaysBefore: 3, autoRenew: true, status: 'active', category: 'Rent' }],
    budgetId: 'b-rent',
    nextCategory: 'Lease',
    nextMonthlyLimit: 1950,
    rolloverEnabled: true,
    negativeRolloverEnabled: false,
    nextGroup: 'Housing',
  });
  assert.equal(renamedRent.ok, true);
  assert.equal(renamedRent.renameEntry?.oldKey, 'rent');
  assert.equal(renamedRent.renameEntry?.nextCategory, 'Lease');
  assert.equal(renamedRent.budgets.find((b) => b.id === 'b-rent')?.category, 'Lease');
  assert.equal(renamedRent.budgets.find((b) => b.id === 'b-rent')?.group, 'Housing');
  assert.equal(renamedRent.budgets.find((b) => b.id === 'b-rent')?.kind, 'expense');
  assert.equal(renamedRent.transactions[0].category, 'Lease');
  assert.equal(renamedRent.rules[0].category, 'Lease');
  assert.equal(renamedRent.subscriptions[0].category, 'Lease');

  // Verify custom expense category name + explicitKind='expense' never gets misclassified as 'income'
  const foodMarketBudget = {
    id: 'b-groc-custom',
    category: 'Groceries',
    group: 'Food & Dining',
    icon: 'shopping-cart',
    kind: 'expense' as const,
    monthlyLimit: 600,
    rolloverEnabled: true,
  };
  const renamedFood = renameBudgetCategoryCascade({
    budgets: [foodMarketBudget],
    transactions: initialTxs,
    rules: [],
    subscriptions: [],
    budgetId: 'b-groc-custom',
    nextCategory: 'Food Market',
    nextMonthlyLimit: 600,
    rolloverEnabled: true,
    negativeRolloverEnabled: false,
    nextGroup: 'Food & Dining',
  });
  const foodStatuses = computeBudgetStatuses(
    renamedFood.budgets,
    renamedFood.transactions,
    '2026-12',
    '2026-11'
  );
  assert.equal(foodStatuses[0].category, 'Food Market');
  assert.equal(foodStatuses[0].kind, 'expense');
  assert.equal(foodStatuses[0].group, 'Food & Dining');
  assert.equal(foodStatuses[0].spent, 150);

  const reloadedAfterRename = reconcileBudgetsWithPreferences(
    [...renamedRent.budgets, { id: 'b-rent-old', category: 'Rent', monthlyLimit: 1800, rolloverEnabled: true }],
    [],
    { [renamedRent.renameEntry!.oldKey]: renamedRent.renameEntry!.nextCategory }
  );
  assert.equal(reloadedAfterRename.some((b) => b.category === 'Rent'), false);
  assert.equal(reloadedAfterRename.filter((b) => b.category === 'Lease').length, 1);

  // 3. Removing an over-budget category or zero-transaction category keeps Budget Health % finite (never NaN)
  const overRentStatuses = computeBudgetStatuses(
    [
      { id: 'b-rent', category: 'Rent', group: 'Housing', monthlyLimit: 1500, rolloverEnabled: false },
      { id: 'b-groc', category: 'Groceries', group: 'Food & Dining', monthlyLimit: 600, rolloverEnabled: false },
    ],
    initialTxs,
    '2026-12',
    '2026-11'
  );
  const healthBefore = computeCircularHealthMetrics([], initialTxs, overRentStatuses, '2026-12');
  assert.equal(healthBefore.budgetHealthPercent, 50);

  const afterRemoveOver = deleteBudgetCategoryCascade({
    budgets: [
      { id: 'b-rent', category: 'Rent', group: 'Housing', monthlyLimit: 1500, rolloverEnabled: false },
      { id: 'b-groc', category: 'Groceries', group: 'Food & Dining', monthlyLimit: 600, rolloverEnabled: false },
    ],
    transactions: initialTxs,
    rules: [],
    subscriptions: [],
    budgetId: 'b-rent',
    transactionAction: 'keep',
  });
  const statusesAfterRemove = computeBudgetStatuses(
    afterRemoveOver.budgets,
    afterRemoveOver.transactions,
    '2026-12',
    '2026-11'
  );
  const healthAfter = computeCircularHealthMetrics([], afterRemoveOver.transactions, statusesAfterRemove, '2026-12');
  assert.equal(healthAfter.budgetHealthPercent, 100);

  const zeroRemaining = deleteBudgetCategoryCascade({
    budgets: [{ id: 'b-empty', category: 'Empty Custom', monthlyLimit: 100, rolloverEnabled: false }],
    transactions: [],
    rules: [],
    subscriptions: [],
    budgetId: 'b-empty',
    transactionAction: 'keep',
  });
  assert.equal(zeroRemaining.budgets.length, 0);
  const statusesEmpty = computeBudgetStatuses([], [], '2026-12', '2026-11');
  const healthEmpty = computeCircularHealthMetrics([], [], statusesEmpty, '2026-12');
  assert.equal(Number.isFinite(healthEmpty.budgetHealthPercent), true);
  assert.equal(Number.isNaN(healthEmpty.budgetHealthPercent), false);
});

test('v1.2.4 Unclamped credits add into Remaining, clamp bar width cleanly, and expose live nextMonthCarryover preview', async () => {
  const { computeBudgetStatuses } = await import('./financeEngine');

  const budgets: import('../types/finance.ts').BudgetCategory[] = [
    {
      id: 'b-shop',
      category: 'Shopping',
      monthlyLimit: 100,
      rolloverEnabled: true,
      allowPositiveRollover: true,
      allowNegativeRollover: false,
    },
    {
      id: 'b-dining',
      category: 'Dining Out',
      monthlyLimit: 200,
      rolloverEnabled: false,
      allowPositiveRollover: false,
      allowNegativeRollover: true,
    },
    {
      id: 'b-travel',
      category: 'Travel',
      monthlyLimit: 200,
      rolloverEnabled: true,
      allowPositiveRollover: true,
      allowNegativeRollover: false,
    },
  ];

  const txs: import('../types/finance.ts').Transaction[] = [
    // Shopping: $40 spent, $60 refund -> rawNetSpent = -$20, remaining = $120, nextMonthCarryover = +$120
    {
      id: 't-shop-exp',
      date: '2026-12-03',
      rawDescription: 'TARGET',
      cleanMerchant: 'Target',
      amount: 40,
      type: 'expense',
      category: 'Shopping',
      accountId: 'acc-cc',
      accountName: 'Chase Sapphire',
    },
    {
      id: 't-shop-ref',
      date: '2026-12-08',
      rawDescription: 'TARGET RETURN',
      cleanMerchant: 'Target',
      amount: 60,
      type: 'income',
      category: 'Shopping',
      accountId: 'acc-cc',
      accountName: 'Chase Sapphire',
      isReimbursement: true,
      reimbursementNote: 'Refund',
    },
    // Dining Out: $230 spent on $200 budget with negative rollover ON -> signedRemaining = -$30, nextMonthCarryover = -$30
    {
      id: 't-din-exp',
      date: '2026-12-05',
      rawDescription: 'STEAKHOUSE',
      cleanMerchant: 'Steakhouse',
      amount: 230,
      type: 'expense',
      category: 'Dining Out',
      accountId: 'acc-cc',
      accountName: 'Chase Sapphire',
    },
    // Travel: $0 spent, $50 credit on $200 limit -> remaining = $250
    {
      id: 't-trv-cred',
      date: '2026-12-10',
      rawDescription: 'AIRLINE CREDIT',
      cleanMerchant: 'United Airlines',
      amount: 50,
      type: 'income',
      category: 'Travel',
      accountId: 'acc-cc',
      accountName: 'Chase Sapphire',
      isReimbursement: true,
      reimbursementNote: 'Travel credit',
    },
  ];

  const decStatuses = computeBudgetStatuses(budgets, txs, '2026-12');
  const shop = decStatuses.find((b) => b.id === 'b-shop')!;
  assert.equal(shop.grossSpent, 40);
  assert.equal(shop.reimbursedAmount, 60);
  assert.equal(shop.spent, 0);
  assert.equal(shop.rawNetSpent, -20);
  assert.equal(shop.remaining, 120);
  assert.equal(shop.signedRemaining, 120);
  assert.equal(shop.percentUsed, 0); // Safe 0% bar width
  assert.equal(shop.colorState, 'emerald');
  assert.equal(shop.nextMonthCarryover, 120);

  const dining = decStatuses.find((b) => b.id === 'b-dining')!;
  assert.equal(dining.remaining, 0);
  assert.equal(dining.signedRemaining, -30);
  assert.equal(dining.overBy, 30);
  assert.equal(dining.nextMonthCarryover, -30);

  const travel = decStatuses.find((b) => b.id === 'b-travel')!;
  assert.equal(travel.remaining, 250);
  assert.equal(travel.signedRemaining, 250);
  assert.equal(travel.percentUsed, 0);
  assert.equal(travel.nextMonthCarryover, 250);

  // Confirm Jan 2027 inherits those exact carryovers automatically
  const janStatuses = computeBudgetStatuses(budgets, txs, '2027-01');
  assert.equal(janStatuses.find((b) => b.id === 'b-shop')!.rolloverAmount, 120);
  assert.equal(janStatuses.find((b) => b.id === 'b-dining')!.rolloverAmount, -30);
  assert.equal(janStatuses.find((b) => b.id === 'b-travel')!.rolloverAmount, 250);
});

test('v1.2.4 Subscription tagging upserts cleanly into Subscriptions without duplicates and updates transaction badge match', async () => {
  const {
    upsertSubscriptionFromTransaction,
    findMatchingSubscriptionForTransaction,
    advanceRenewalDate,
  } = await import('./financeEngine');

  const tx: import('../types/finance.ts').Transaction = {
    id: 'tx-spotify',
    date: '2026-12-15',
    rawDescription: 'SPOTIFY USA',
    cleanMerchant: 'Spotify',
    amount: 11.99,
    type: 'expense',
    category: 'Entertainment & Recreation',
    accountId: 'acc-1',
    accountName: 'Checking',
  };

  // 1. First tap ("Track as Subscription" or Edit modal toggle ON) creates the subscription
  const first = upsertSubscriptionFromTransaction({
    tx,
    subscriptions: [],
    billingCycle: 'monthly',
    nextRenewalDate: advanceRenewalDate(tx.date, 'monthly'),
  });
  assert.equal(first.created, true);
  assert.equal(first.subscriptions.length, 1);
  assert.equal(first.subscription.name, 'Spotify');
  assert.equal(first.subscription.amount, 11.99);
  assert.equal(first.subscription.nextRenewalDate, '2027-01-15');
  assert.equal(first.subscription.autoRenew, true);

  const taggedTx: import('../types/finance.ts').Transaction = {
    ...tx,
    isSubscription: true,
    subscriptionId: first.subscription.id,
  };
  assert.ok(findMatchingSubscriptionForTransaction(taggedTx, first.subscriptions));

  // 2. Saving/clicking again updates existing entry instead of duplicating
  const second = upsertSubscriptionFromTransaction({
    tx: { ...taggedTx, amount: 12.99 },
    subscriptions: first.subscriptions,
    billingCycle: 'annual',
    nextRenewalDate: advanceRenewalDate(tx.date, 'annual'),
  });
  assert.equal(second.created, false);
  assert.equal(second.subscriptions.length, 1);
  assert.equal(second.subscription.amount, 12.99);
  assert.equal(second.subscription.billingCycle, 'annual');
  assert.equal(second.subscription.nextRenewalDate, '2027-12-15');

  // 3. Untagging a single transaction (`isSubscription: false`) hides the badge cleanly without deleting subscription
  const untaggedTx: import('../types/finance.ts').Transaction = {
    ...taggedTx,
    isSubscription: false,
    subscriptionId: undefined,
  };
  assert.equal(findMatchingSubscriptionForTransaction(untaggedTx, second.subscriptions), undefined);
  assert.equal(second.subscriptions.length, 1);
});









