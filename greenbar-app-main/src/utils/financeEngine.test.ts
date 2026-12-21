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
    isCustomizedFromDemo: true,
    accounts: [
      {
        id: 'acc-user-real-1',
        name: 'Primary Checking (••••4321)',
        institution: 'Statement Import',
        type: 'cash' as const,
        subtype: 'checking' as const,
        mask: '4321',
        balance: 5420.15,
        lastSynced: 'Statement Import',
        source: 'manual' as const,
      },
    ],
    transactions: [],
    budgets: [],
    goals: [],
    investments: [],
    rules: INITIAL_MERCHANT_RULES,
    bills: [],
    netWorthSnapshots: compute12MonthNetWorthTimeline([], []),
  };

  const serCheck = verifyLedgerPayloadSerialization(samplePayload);
  assert.equal(serCheck.valid, true);
  assert.ok(serCheck.serializedBytes > 400);

  // 1. If cloud vault exists (non-demo user data) and local storage is not customized -> hydrate_from_cloud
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

  const annualUrl = launchStripeCheckout('live_sync_pass', testUser);
  assert.equal(
    annualUrl,
    'https://buy.stripe.com/bJefZi3N3cYL6pG8b87kc01?client_reference_id=usr_supabase_9941_abcd&prefilled_email=alex.morgan%40greenbar.app'
  );
});

test('parseStatementTextDeterministically handles 6-column bank CSVs, RFC-4180 quoted commas, 2-digit/4-digit dates, Debit/Credit types, last-4 account digits, and most recent Balance', async () => {
  const { parseStatementTextDeterministically } = await import('./financeEngine');
  const { SAMPLE_STATEMENT_CSV } = await import('./demoData');

  const sixColCsv = `Account Number, Transaction Description, Transaction Date, Transaction Type, Transaction Amount, Balance
009988774321, "COFFEE SHOP, DOWNTOWN #12", 12/08/26, Debit, 6.75, 5420.15
009988774321, "GROCERY MARKET, INC.", 12/07/2026, Debit, 124.50, 5426.90
009988774321, "EMPLOYER DIRECT DEP PAYROLL", 2026-12-01, Credit, 2800.00, 5551.40`;

  const parsed = parseStatementTextDeterministically(
    sixColCsv,
    INITIAL_MERCHANT_RULES,
    undefined,
    'checking_export_2026.csv'
  );

  assert.equal(parsed.transactions.length, 3);
  assert.equal(parsed.metadata.accountLast4, '4321');
  assert.equal(parsed.metadata.accountNumber, '••••4321');
  assert.equal(parsed.metadata.endingBalance, 5420.15);
  assert.equal(parsed.metadata.beginningBalance, 5551.4);

  // Row 1: 12/08/26 -> 2026-12-08, Debit 6.75 -> expense
  assert.equal(parsed.transactions[0].date, '2026-12-08');
  assert.equal(parsed.transactions[0].type, 'expense');
  assert.equal(parsed.transactions[0].amount, 6.75);
  assert.equal(parsed.transactions[0].category, 'Dining Out');

  // Row 2: 12/07/2026 -> 2026-12-07, Debit 124.50 -> expense
  assert.equal(parsed.transactions[1].date, '2026-12-07');
  assert.equal(parsed.transactions[1].type, 'expense');
  assert.equal(parsed.transactions[1].amount, 124.5);
  assert.equal(parsed.transactions[1].category, 'Groceries');

  // Row 3: 2026-12-01, Credit 2800.00 -> income
  assert.equal(parsed.transactions[2].date, '2026-12-01');
  assert.equal(parsed.transactions[2].type, 'income');
  assert.equal(parsed.transactions[2].amount, 2800.0);
  assert.equal(parsed.transactions[2].category, 'Income');

  // VerifyPosted Date, Payee, Debit, Credit split columns
  const splitDebitCreditCsv = `Posted Date,Payee,Debit,Credit
12/06/26,"Neighborhood Bakery, LLC",18.25,
12/01/26,"Payroll Deposit",,2200.00`;
  const parsedSplit = parseStatementTextDeterministically(
    splitDebitCreditCsv,
    INITIAL_MERCHANT_RULES,
    undefined,
    'stmt_acct_7788.csv'
  );
  assert.equal(parsedSplit.transactions.length, 2);
  assert.equal(parsedSplit.transactions[0].type, 'expense');
  assert.equal(parsedSplit.transactions[0].amount, 18.25);
  assert.equal(parsedSplit.transactions[1].type, 'income');
  assert.equal(parsedSplit.transactions[1].amount, 2200.0);
  assert.equal(parsedSplit.metadata.accountLast4, '7788');

  // Verify generic SAMPLE_STATEMENT_CSV
  const parsedSample = parseStatementTextDeterministically(
    SAMPLE_STATEMENT_CSV,
    INITIAL_MERCHANT_RULES
  );
  assert.equal(parsedSample.transactions.length, 5);
  assert.equal(parsedSample.metadata.accountLast4, '0000');
  assert.equal(parsedSample.metadata.endingBalance, 4250.0);

  // Verify unrecognized headers return a descriptive parseWarning
  const badCsv = `FooHeader,BarHeader,BazHeader\n1,2,3`;
  const parsedBad = parseStatementTextDeterministically(badCsv, INITIAL_MERCHANT_RULES);
  assert.equal(parsedBad.transactions.length, 0);
  assert.ok(parsedBad.metadata.parseWarning?.includes('Unrecognized CSV headers'));
});

test('Budget overhaul: case-insensitive & alias matching (Rent/Timbers, Citi/Amex, Workada/Paychecks), zero phantom rollover on new budgets, and unbudgeted tracking', async () => {
  const {
    BUDGET_CATEGORY_GROUPS,
    ALL_PREINSTALLED_CATEGORIES,
    computeBudgetStatuses,
    getMatchingTransactionsForBudget,
    getUnbudgetedTransactionsForMonth,
    parseStatementTextDeterministically,
  } = await import('./financeEngine');

  // 1. Verify 11 standard groups exist in BUDGET_CATEGORY_GROUPS
  assert.equal(BUDGET_CATEGORY_GROUPS.length, 11);
  assert.ok(ALL_PREINSTALLED_CATEGORIES.includes('Rent'));
  assert.ok(ALL_PREINSTALLED_CATEGORIES.includes('Paychecks'));
  assert.ok(ALL_PREINSTALLED_CATEGORIES.includes('Loan Repayment'));

  // 2. Parse a bank CSV containing Timbers rent, Citi autopay, Workada payroll, and an unbudgeted Coffee Shop row
  const realUserCsv = `Account Number, Transaction Description, Transaction Date, Transaction Type, Transaction Amount, Balance
001122334455, "TIMBERS PROPERTY MGMT LEASE", 12/02/26, Debit, 2150.00, 6200.00
001122334455, "CITI CARD ONLINE AUTOPAY", 12/05/26, Debit, 420.50, 5779.50
001122334455, "WORKADA DIRECT DEPOSIT PAYROLL", 12/06/26, Credit, 4500.00, 10279.50
001122334455, "BLUE BOTTLE COFFEE", 12/07/26, Debit, 12.25, 10267.25`;

  const parsed = parseStatementTextDeterministically(
    realUserCsv,
    [],
    ['rent', 'Loan Repayment', 'Paychecks', ...ALL_PREINSTALLED_CATEGORIES]
  );
  assert.equal(parsed.transactions.length, 4);

  const importedTxs = parsed.transactions.map((t, idx) => ({
    id: `tx-import-${idx}`,
    date: t.date,
    rawDescription: t.rawDescription,
    cleanMerchant: t.cleanMerchant,
    amount: t.amount,
    type: t.type,
    category: t.category,
    accountId: 'acc-1',
    accountName: 'Checking',
  }));

  // User created lowercase "rent", "Loan Repayment", and "Paychecks" budgets with rolloverEnabled: true,
  // and has ZERO November 2026 transactions.
  const userBudgets = [
    {
      id: 'b-rent',
      category: 'rent',
      monthlyLimit: 2150,
      rolloverEnabled: true,
    },
    {
      id: 'b-loan',
      category: 'Loan Repayment',
      monthlyLimit: 400,
      rolloverEnabled: true,
    },
    {
      id: 'b-paychecks',
      category: 'Paychecks',
      monthlyLimit: 4500,
      rolloverEnabled: false,
      group: 'Income',
    },
  ];

  const statuses = computeBudgetStatuses(userBudgets, importedTxs, '2026-12', '2026-11');

  // Verify NO phantom rollover was added from 2026-11 (rolloverAmount MUST be 0, not 2150!)
  const rentStatus = statuses.find((s) => s.id === 'b-rent')!;
  assert.equal(rentStatus.rolloverAmount, 0);
  assert.equal(rentStatus.effectiveLimit, 2150);
  assert.equal(rentStatus.spent, 2150);
  assert.equal(rentStatus.remaining, 0);
  assert.equal(rentStatus.group, 'Housing');

  // Verify Citi autopay matched Loan Repayment and shows over-budget by $20.50
  const loanStatus = statuses.find((s) => s.id === 'b-loan')!;
  assert.equal(loanStatus.rolloverAmount, 0);
  assert.equal(loanStatus.spent, 420.5);
  assert.equal(loanStatus.overBy, 20.5);
  assert.equal(loanStatus.colorState, 'crimson');

  // Verify Workada payroll (Credit / income) summed into Paychecks Actual earned
  const paycheckStatus = statuses.find((s) => s.id === 'b-paychecks')!;
  assert.equal(paycheckStatus.isIncome, true);
  assert.equal(paycheckStatus.spent, 4500);

  // Verify drill-down helper returns exact matching transactions
  const rentMatches = getMatchingTransactionsForBudget(
    importedTxs,
    userBudgets[0],
    userBudgets,
    '2026-12'
  );
  assert.equal(rentMatches.length, 1);
  assert.equal(rentMatches[0].matchedAmount, 2150);

  // Verify unbudgeted Coffee Shops spend ($12.25) is surfaced in getUnbudgetedTransactionsForMonth
  const unbudgeted = getUnbudgetedTransactionsForMonth(importedTxs, userBudgets, '2026-12');
  assert.equal(unbudgeted.totalUnbudgetedExpenses, 12.25);
  assert.equal(unbudgeted.unbudgetedExpenseGroups.length, 1);
});

test('formatAxisCurrencyTick formats negative currency values with minus before $ and comma separators', async () => {
  const { formatAxisCurrencyTick } = await import('./financeEngine');

  assert.equal(formatAxisCurrencyTick(-412), '-$412');
  assert.equal(formatAxisCurrencyTick(-1957), '-$1,957');
  assert.equal(formatAxisCurrencyTick(2450), '$2,450');
  assert.equal(formatAxisCurrencyTick(0), '$0');
  assert.equal(formatAxisCurrencyTick(-4000, true), '-$4k');
  assert.equal(formatAxisCurrencyTick(12000, true), '$12k');
});

test('detectPotentialDuplicatePairs detects exact and ±1 day duplicate transactions on same account and respects dismissed pairs', async () => {
  const { detectPotentialDuplicatePairs, buildDuplicatePairKey } = await import('./financeEngine');

  const sampleTxs = [
    {
      id: 'tx-a1',
      date: '2026-12-02',
      rawDescription: 'TIMBERS APARTMENTS RENT AUTOPAY',
      cleanMerchant: 'Timbers Apartments',
      amount: 2150,
      type: 'expense' as const,
      category: 'Rent',
      accountId: 'acc-checking',
      accountName: 'Checking',
    },
    {
      id: 'tx-a2',
      date: '2026-12-03', // +1 day duplicate from second statement import
      rawDescription: 'TIMBERS APARTMENTS MONTHLY RENT',
      cleanMerchant: 'Timbers Apartments',
      amount: 2150,
      type: 'expense' as const,
      category: 'Rent',
      accountId: 'acc-checking',
      accountName: 'Checking',
    },
    {
      id: 'tx-b1',
      date: '2026-12-05',
      rawDescription: 'BLUE BOTTLE COFFEE',
      cleanMerchant: 'Blue Bottle Coffee',
      amount: 6.75,
      type: 'expense' as const,
      category: 'Coffee Shops',
      accountId: 'acc-checking',
      accountName: 'Checking',
    },
    {
      id: 'tx-b2',
      date: '2026-12-05', // exact same date, amount, merchant, account
      rawDescription: 'BLUE BOTTLE COFFEE #104',
      cleanMerchant: 'Blue Bottle Coffee',
      amount: 6.75,
      type: 'expense' as const,
      category: 'Coffee Shops',
      accountId: 'acc-checking',
      accountName: 'Checking',
    },
    {
      id: 'tx-different-day',
      date: '2026-12-12', // 7 days later -> not a duplicate
      rawDescription: 'BLUE BOTTLE COFFEE #104',
      cleanMerchant: 'Blue Bottle Coffee',
      amount: 6.75,
      type: 'expense' as const,
      category: 'Coffee Shops',
      accountId: 'acc-checking',
      accountName: 'Checking',
    },
  ];

  const pairs = detectPotentialDuplicatePairs(sampleTxs);
  assert.equal(pairs.length, 2);

  const exactPair = pairs.find((p) => p.primaryTx.id === 'tx-b1' || p.duplicateTx.id === 'tx-b1')!;
  assert.equal(exactPair.isExactDuplicate, true);
  assert.equal(exactPair.dayDifference, 0);

  const nearPair = pairs.find((p) => p.primaryTx.id === 'tx-a1' || p.duplicateTx.id === 'tx-a1')!;
  assert.equal(nearPair.dayDifference, 1);

  // Dismissing one pair removes it from detected results (supports both ':' and legacy '::')
  const remaining = detectPotentialDuplicatePairs(sampleTxs, [
    buildDuplicatePairKey('tx-a1', 'tx-a2'),
  ]);
  assert.equal(remaining.length, 1);

  assert.equal(buildDuplicatePairKey('tx-b', 'tx-a'), 'tx-a:tx-b');
  const legacyRemaining = detectPotentialDuplicatePairs(sampleTxs, ['tx-a1::tx-a2']);
  assert.equal(legacyRemaining.length, 1);
});

test('GreenBar v1.1: Property equity integrates into Total Net Worth without altering zero-property calculations', () => {
  const props = [
    {
      id: 'prop-1',
      name: 'Austin Duplex',
      marketValue: 450000,
      mortgageBalance: 300000,
    },
  ];
  const nw = calculateNetWorth(INITIAL_ACCOUNTS, props);
  assert.equal(nw.propertyMarketTotal, 450000);
  assert.equal(nw.propertyMortgageTotal, 300000);
  assert.equal(nw.propertyEquityTotal, 150000);
  assert.equal(nw.netWorth, 88474.5 + 150000);
});

test('GreenBar v1.1: Subscriptions compute monthly equivalent, annualized run-rate, renewal advance, and RFC 5545 .ics', async () => {
  const {
    computeSubscriptionSummary,
    advanceSubscriptionRenewalDate,
    getUpcomingRenewalSubscriptions,
    generateSubscriptionIcs,
  } = await import('./financeEngine');

  const subs = [
    {
      id: 's1',
      name: 'Prime',
      amount: 120,
      cycle: 'annual' as const,
      nextRenewalDate: '2026-12-25',
      reminderDaysBefore: 7,
      autoRenew: true,
      status: 'active' as const,
    },
    {
      id: 's2',
      name: 'Gym',
      amount: 50,
      cycle: 'monthly' as const,
      nextRenewalDate: '2027-01-10',
      reminderDaysBefore: 3,
      autoRenew: true,
      status: 'active' as const,
    },
    {
      id: 's3',
      name: 'Old App',
      amount: 30,
      cycle: 'monthly' as const,
      nextRenewalDate: '2026-12-22',
      reminderDaysBefore: 3,
      autoRenew: false,
      status: 'canceled' as const,
    },
  ];

  const summary = computeSubscriptionSummary(subs);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.monthlyEquivalentCost, 60);
  assert.equal(summary.annualizedRunRate, 720);

  const upcoming = getUpcomingRenewalSubscriptions(subs, '2026-12-21');
  assert.equal(upcoming.length, 1);
  assert.equal(upcoming[0].subscription.id, 's1');
  assert.equal(upcoming[0].daysUntil, 4);

  assert.equal(advanceSubscriptionRenewalDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(advanceSubscriptionRenewalDate('2026-12-25', 'annual'), '2027-12-25');

  const ics = generateSubscriptionIcs(subs[0]);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('TRIGGER:-P7D'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261225'));
});

test('GreenBar v1.1: allowNegativeRollover, budgetMonth override, and reimbursement rollback + savings rate rules', async () => {
  const { computeCircularHealthMetrics } = await import('./financeEngine');

  const budgets = [
    {
      id: 'b-dining',
      category: 'Dining Out',
      monthlyLimit: 200,
      rolloverEnabled: true,
      allowNegativeRollover: true,
    },
    {
      id: 'b-phone',
      category: 'Phone',
      monthlyLimit: 100,
      rolloverEnabled: true,
      allowNegativeRollover: false,
    },
  ];

  const txs = [
    // Prior month overspend on Dining Out: $260 vs $200 limit -> -$60 delta
    {
      id: 'tx-prev-dining',
      date: '2026-11-18',
      rawDescription: 'BISTRO',
      cleanMerchant: 'Bistro',
      amount: 260,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    // Prior month overspend on Phone (allowNegativeRollover=false -> clamped at 0)
    {
      id: 'tx-prev-phone',
      date: '2026-11-15',
      rawDescription: 'VERIZON',
      cleanMerchant: 'Verizon',
      amount: 140,
      type: 'expense' as const,
      category: 'Phone',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    // Current month paycheck ($5000)
    {
      id: 'tx-paycheck',
      date: '2026-12-01',
      rawDescription: 'PAYROLL',
      cleanMerchant: 'Employer',
      amount: 5000,
      type: 'income' as const,
      category: 'Paychecks',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    // Current month Phone expense ($120) + friend reimbursement ($20) -> $100 net
    {
      id: 'tx-cur-phone',
      date: '2026-12-10',
      rawDescription: 'VERIZON',
      cleanMerchant: 'Verizon',
      amount: 120,
      type: 'expense' as const,
      category: 'Phone',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    {
      id: 'tx-cur-reimb',
      date: '2026-12-12',
      rawDescription: 'VENMO FROM ALEX',
      cleanMerchant: 'Alex Venmo',
      amount: 20,
      type: 'income' as const,
      category: 'Phone',
      isReimbursement: true,
      accountId: 'acc-1',
      accountName: 'Checking',
    },
    // Expense dated 2026-11-30 rolled to 2026-12 via budgetMonth
    {
      id: 'tx-rolled',
      date: '2026-11-30',
      budgetMonth: '2026-12',
      rawDescription: 'CAFE',
      cleanMerchant: 'Late Cafe',
      amount: 40,
      type: 'expense' as const,
      category: 'Dining Out',
      accountId: 'acc-1',
      accountName: 'Checking',
    },
  ];

  const statuses = computeBudgetStatuses(budgets, txs, '2026-12', '2026-11');
  const dining = statuses.find((s) => s.id === 'b-dining')!;
  const phone = statuses.find((s) => s.id === 'b-phone')!;

  assert.equal(dining.rolloverAmount, -60);
  assert.equal(dining.effectiveLimit, 140);
  assert.equal(dining.spent, 40);

  assert.equal(phone.rolloverAmount, 0);
  assert.equal(phone.effectiveLimit, 100);
  assert.equal(phone.grossSpent, 120);
  assert.equal(phone.reimbursementTotal, 20);
  assert.equal(phone.spent, 100);
  assert.equal(phone.overBy, 0);

  const health = computeCircularHealthMetrics([], txs, statuses, '2026-12');
  // Income must remain $5,000 (not $5,020); expenses = 120 - 20 + 40 = $140
  assert.equal(health.monthlyIncome, 5000);
  assert.equal(health.monthlyExpenses, 140);
  assert.equal(health.monthlyNetSavings, 4860);
});




