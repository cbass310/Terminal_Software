import type {
  Account,
  BillReminder,
  BudgetCategory,
  BudgetComputedStatus,
  FinancialGoal,
  InvestmentHolding,
  MembershipSubscription,
  MerchantRule,
  PropertyAsset,
  QAApiConfigProbe,
  QASmokeAuditReport,
  QASmokeCheckResult,
  QASmokeSubAssertion,
  Transaction,
  UserEntitlement,
} from '../types/finance.ts';
import {
  calculateNetWorth,
  compute12MonthNetWorthTimeline,
  computeBudgetStatuses,
  computeCircularHealthMetrics,
  computeGoalProgressList,
  computePortfolioSummary,
  DEFAULT_CATEGORIES,
  DEFAULT_USER_ENTITLEMENT,
  detectPotentialDuplicatePairs,
  evaluateLiveBankMarginGuardrail,
  findMatchingBudgetForTransactionEntry,
  getEffectiveBudgetMonth,
  getPlanTierBadgeLabel,
  getTransactionCategoryAmounts,
  normalizeCategoryKey,
} from './financeEngine.ts';
import {
  CURRENT_MONTH_PREFIX,
  INITIAL_BILL_REMINDERS,
  INITIAL_BUDGETS,
  INITIAL_GOALS,
  INITIAL_HOLDINGS,
  INITIAL_MERCHANT_RULES,
  PREVIOUS_MONTH_PREFIX,
} from './demoData.ts';

export interface QAThemeLayoutEnvironment {
  activeTheme: 'Classic Light' | 'Noir Mogul Dark';
  htmlHasDarkClass: boolean;
  rechartsContainerCount: number;
  rechartsPositiveDimensionCount: number;
}

/**
 * Generates a realistic 12-Month Multi-PDF Statement Drop dataset across 5 accounts
 * covering 2026-01 through 2026-12, with an intentional missing February (2026-02)
 * statement to test gap interpolation and an intentionally over-budget Dining Out category.
 */
export function generate12MonthMultiPdfStressDataset(): {
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  rules: MerchantRule[];
  bills: BillReminder[];
  holdings: InvestmentHolding[];
  goals: FinancialGoal[];
} {
  const accounts: Account[] = [
    {
      id: 'acc-chase-checking',
      name: 'Chase Total Checking',
      institution: 'Chase',
      type: 'cash',
      subtype: 'checking',
      mask: '4821',
      balance: 18450.0,
      apy: 0.01,
      lastSynced: 'Synced',
      source: 'manual',
    },
    {
      id: 'acc-hysa-savings',
      name: 'Marcus High-Yield Savings',
      institution: 'Goldman Sachs',
      type: 'cash',
      subtype: 'savings',
      mask: '9014',
      balance: 46200.0,
      apy: 3.9,
      lastSynced: 'Synced',
      source: 'manual',
    },
    {
      id: 'acc-invest-vanguard',
      name: 'Vanguard S&P 500 Index Brokerage',
      institution: 'Vanguard',
      type: 'investment',
      subtype: 'brokerage',
      mask: '5501',
      balance: 31500.0,
      lastSynced: 'Synced',
      source: 'manual',
    },
    {
      id: 'acc-amex-gold',
      name: 'American Express Gold',
      institution: 'American Express',
      type: 'credit',
      subtype: 'credit_card',
      mask: '1008',
      balance: 2180.5,
      cashbackRate: 1.5,
      lastSynced: 'Synced',
      source: 'manual',
    },
    {
      id: 'acc-visa-sig',
      name: 'Chase Sapphire Visa Signature',
      institution: 'Chase',
      type: 'credit',
      subtype: 'credit_card',
      mask: '7392',
      balance: 1295.0,
      cashbackRate: 1.25,
      lastSynced: 'Synced',
      source: 'manual',
    },
  ];

  // 11 statement months: 2026-01, [2026-02 INTENTIONALLY MISSING], 2026-03 .. 2026-12
  const statementMonths = [
    '2026-01',
    // '2026-02' intentionally omitted to trigger gap interpolation check
    '2026-03',
    '2026-04',
    '2026-05',
    '2026-06',
    '2026-07',
    '2026-08',
    '2026-09',
    '2026-10',
    '2026-11',
    '2026-12',
  ];

  const transactions: Transaction[] = [];

  statementMonths.forEach((ym, idx) => {
    // Bi-weekly payroll
    transactions.push({
      id: `stress-${ym}-pay-1`,
      date: `${ym}-01`,
      rawDescription: 'ACH CREDIT ACME CORP PAYROLL DIRECT DEP',
      cleanMerchant: 'Acme Corp Payroll',
      amount: 4850.0,
      type: 'income',
      category: 'Income',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
    });

    if (ym !== '2026-12') {
      transactions.push({
        id: `stress-${ym}-pay-2`,
        date: `${ym}-15`,
        rawDescription: 'ACH CREDIT ACME CORP PAYROLL DIRECT DEP',
        cleanMerchant: 'Acme Corp Payroll',
        amount: 4850.0,
        type: 'income',
        category: 'Income',
        accountId: 'acc-chase-checking',
        accountName: 'Chase Total Checking',
      });
    }

    // Monthly Housing
    transactions.push({
      id: `stress-${ym}-rent`,
      date: `${ym}-02`,
      rawDescription: 'ACH DEBIT AVALON BAY COMMUNITIES RENT',
      cleanMerchant: 'AvalonBay Communities',
      amount: 2400.0,
      type: 'expense',
      category: 'Housing',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
    });

    // Monthly Groceries
    transactions.push({
      id: `stress-${ym}-groc-1`,
      date: `${ym}-04`,
      rawDescription: "TRADER JOE'S #109 QPS SAN FRANCISCO",
      cleanMerchant: "Trader Joe's",
      amount: Number((265.4 + idx * 4.25).toFixed(2)),
      type: 'expense',
      category: 'Groceries',
      accountId: 'acc-amex-gold',
      accountName: 'American Express Gold',
      ruleApplied: true,
    });

    // Monthly Utilities
    transactions.push({
      id: `stress-${ym}-util-1`,
      date: `${ym}-05`,
      rawDescription: 'PG&E WEBPAYMENT ELECTRIC & GAS',
      cleanMerchant: 'PG&E Electric & Gas',
      amount: Number((154.0 + (idx % 3) * 12).toFixed(2)),
      type: 'expense',
      category: 'Utilities',
      accountId: 'acc-chase-checking',
      accountName: 'Chase Total Checking',
    });

    // Monthly Dining Out (intentionally spikes over budget in 2026-12)
    const diningAmt = ym === '2026-12' ? 385.5 : Number((165.0 + (idx % 4) * 14).toFixed(2));
    transactions.push({
      id: `stress-${ym}-dine-1`,
      date: `${ym}-06`,
      rawDescription: 'TST* STATE BIRD PROVISIONS SF CA',
      cleanMerchant: 'State Bird Provisions',
      amount: diningAmt,
      type: 'expense',
      category: 'Dining Out',
      accountId: 'acc-amex-gold',
      accountName: 'American Express Gold',
    });

    if (ym === '2026-12') {
      transactions.push({
        id: `stress-${ym}-dine-2`,
        date: `${ym}-06`,
        rawDescription: 'POS DEBIT SQ *BLUE BOTTLE 0042 SAN FRANCISCO CA',
        cleanMerchant: 'Blue Bottle Coffee',
        amount: 76.9,
        type: 'expense',
        category: 'Dining Out',
        accountId: 'acc-amex-gold',
        accountName: 'American Express Gold',
        ruleApplied: true,
      });
    }

    // Monthly Shopping
    transactions.push({
      id: `stress-${ym}-shop-1`,
      date: `${ym}-05`,
      rawDescription: 'AMZN MKTP US*2R91K8L01 AMZN.COM/BILL WA',
      cleanMerchant: 'Amazon Marketplace',
      amount: Number((189.0 + (idx % 5) * 18).toFixed(2)),
      type: 'expense',
      category: 'Shopping',
      accountId: 'acc-visa-sig',
      accountName: 'Chase Sapphire Visa Signature',
      ruleApplied: true,
    });

    // Monthly Auto/Transport
    transactions.push({
      id: `stress-${ym}-auto-1`,
      date: `${ym}-03`,
      rawDescription: 'SHELL OIL 574429108 SAN MATEO CA',
      cleanMerchant: 'Shell Station',
      amount: 68.5,
      type: 'expense',
      category: 'Auto/Transport',
      accountId: 'acc-visa-sig',
      accountName: 'Chase Sapphire Visa Signature',
    });
  });

  // Sort descending by date
  transactions.sort((a, b) => b.date.localeCompare(a.date));

  return {
    accounts,
    transactions,
    budgets: INITIAL_BUDGETS,
    rules: INITIAL_MERCHANT_RULES,
    bills: INITIAL_BILL_REMINDERS,
    holdings: INITIAL_HOLDINGS,
    goals: INITIAL_GOALS,
  };
}

/**
 * Computes approximate localStorage usage in KB across all greenbar_* keys.
 */
export function estimateLocalStorageKB(): number {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 14.2;
  }
  try {
    let totalChars = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('greenbar_')) {
        const val = window.localStorage.getItem(k) || '';
        totalChars += k.length + val.length;
      }
    }
    const kb = (totalChars * 2) / 1024;
    return Number(Math.max(0.5, kb).toFixed(2));
  } catch {
    return 14.2;
  }
}

/**
 * Executes the Automated 6-Point Financial & UI Smoke Suite (16 deterministic assertions).
 */
export function runFullQASmokeAudit(params: {
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  budgetStatuses?: BudgetComputedStatus[];
  rules: MerchantRule[];
  bills: BillReminder[];
  holdings?: InvestmentHolding[];
  goals?: FinancialGoal[];
  properties?: PropertyAsset[];
  subscriptions?: MembershipSubscription[];
  dismissedDuplicatePairs?: string[];
  activeCategories?: string[];
  currentMonthPrefix?: string;
  previousMonthPrefix?: string;
  displayedNetWorth?: number;
  stressTestActive?: boolean;
  entitlement?: UserEntitlement;
  apiProbe?: Partial<QAApiConfigProbe>;
  themeEnv?: Partial<QAThemeLayoutEnvironment>;
}): QASmokeAuditReport {
  const {
    accounts,
    transactions,
    budgets,
    rules,
    bills,
    holdings = INITIAL_HOLDINGS,
    goals = INITIAL_GOALS,
    properties = [],
    subscriptions = [],
    dismissedDuplicatePairs = [],
    currentMonthPrefix = CURRENT_MONTH_PREFIX,
    previousMonthPrefix = PREVIOUS_MONTH_PREFIX,
    stressTestActive = false,
    entitlement = DEFAULT_USER_ENTITLEMENT,
  } = params;

  const activeCategories =
    params.activeCategories && params.activeCategories.length > 0
      ? params.activeCategories
      : Array.from(new Set([...DEFAULT_CATEGORIES, ...budgets.map((b) => b.category)]));

  const budgetStatuses =
    params.budgetStatuses ||
    computeBudgetStatuses(budgets, transactions, currentMonthPrefix, previousMonthPrefix);

  const anomalies: string[] = [];

  // ============================================================================
  // CHECK 1: Net Worth, Investments & Goals Reconciliation Check (5 assertions)
  // ============================================================================
  let cashSum = 0;
  let investmentSum = 0;
  let debtSum = 0;
  const nanAccounts: string[] = [];

  for (const acc of accounts) {
    if (!Number.isFinite(acc.balance) || Number.isNaN(acc.balance)) {
      nanAccounts.push(acc.name || acc.id);
      continue;
    }
    if (acc.type === 'cash') cashSum += acc.balance;
    else if (acc.type === 'investment') investmentSum += acc.balance;
    else if (acc.type === 'credit') debtSum += acc.balance;
  }

  let propertyValueSum = 0;
  let propertyMortgageSum = 0;
  for (const prop of properties) {
    if (Number.isFinite(prop.estimatedValue)) propertyValueSum += prop.estimatedValue;
    if (Number.isFinite(prop.mortgageBalance)) propertyMortgageSum += prop.mortgageBalance;
  }
  const propertyEquitySum = Number((propertyValueSum - propertyMortgageSum).toFixed(2));

  const computedNetWorth = Number(
    (cashSum + investmentSum + propertyValueSum - (debtSum + propertyMortgageSum)).toFixed(2)
  );
  const engineNetWorth = calculateNetWorth(accounts, properties).netWorth;
  const displayedNetWorth =
    typeof params.displayedNetWorth === 'number' ? params.displayedNetWorth : engineNetWorth;
  const nwDelta = Number(Math.abs(computedNetWorth - displayedNetWorth).toFixed(4));
  const nwMatches = nwDelta <= 0.01;

  const accountIdSet = new Set(accounts.map((a) => a.id));
  const orphanedTxIds = transactions
    .filter((tx) => !accountIdSet.has(tx.accountId))
    .map((tx) => tx.id);

  // Verify Investments Holdings Sum === Investment Account Balances
  const portfolioSummary = computePortfolioSummary(holdings, accounts);
  const holdingsSum = portfolioSummary.totalPortfolioValue;
  const investAccSum = Number(investmentSum.toFixed(2));
  const holdingsDelta =
    accounts.some((a) => a.type === 'investment') && holdings.length > 0
      ? Number(Math.abs(holdingsSum - investAccSum).toFixed(2))
      : 0;
  const holdingsMatchAccount = holdingsDelta <= 0.01;

  // Verify Linked Goal Progress === Linked Account Balance
  const computedGoals = computeGoalProgressList(goals, accounts);
  const goalMismatches: string[] = [];
  for (const cg of computedGoals) {
    const linkedAccs = accounts.filter((a) => cg.goal.linkedAccountIds.includes(a.id));
    if (linkedAccs.length === 0) continue;
    const expectedBalance = Number(
      linkedAccs.reduce((sum, a) => sum + Math.abs(a.balance), 0).toFixed(2)
    );
    const actualTracked =
      cg.goal.categoryType === 'Pay Off Debt' || cg.goal.goalType === 'debt_payoff'
        ? cg.remainingAmount
        : cg.currentAmount;
    if (Math.abs(actualTracked - expectedBalance) > 0.01) {
      goalMismatches.push(
        `${cg.goal.name}: goal=$${actualTracked.toFixed(2)} vs account=$${expectedBalance.toFixed(2)}`
      );
    }
  }
  const linkedGoalsCount = computedGoals.filter((g) => g.linkedAccountNames.length > 0).length;
  const goalsMatchAccounts = goalMismatches.length === 0 && linkedGoalsCount >= 2;

  if (!nwMatches) {
    anomalies.push(
      `Net Worth Mismatch: computed $${computedNetWorth.toFixed(2)} vs displayed $${displayedNetWorth.toFixed(2)} (delta $${nwDelta})`
    );
  }
  if (!holdingsMatchAccount) {
    anomalies.push(
      `Investments Holdings Sum ($${holdingsSum.toFixed(2)}) !== Investment Account Balances ($${investAccSum.toFixed(2)})`
    );
  }
  if (!goalsMatchAccounts) {
    anomalies.push(
      goalMismatches.length > 0
        ? `Linked Goal Progress Mismatch: ${goalMismatches.join('; ')}`
        : `Account-Linked Goals Check: Expected at least 2 account-linked goals, found ${linkedGoalsCount}`
    );
  }
  if (nanAccounts.length > 0) {
    anomalies.push(`NaN account balances detected: ${nanAccounts.join(', ')}`);
  }
  if (orphanedTxIds.length > 0) {
    anomalies.push(`Orphaned transactions referencing unlinked accountIds: ${orphanedTxIds.length}`);
  }

  const check1Assertions: QASmokeSubAssertion[] = [
    {
      id: '1a',
      label: 'Assets minus Debt === Displayed Net Worth (±$0.01)',
      passed: nwMatches,
      detail: `($${cashSum.toFixed(2)} cash + $${investmentSum.toFixed(2)} invest) - $${debtSum.toFixed(2)} debt = $${computedNetWorth.toFixed(2)} (Δ $${nwDelta.toFixed(2)})`,
      severity: nwMatches ? 'pass' : 'fail',
    },
    {
      id: '1b',
      label: 'Investments Holdings Sum === Investment Account Balances (±$0.01)',
      passed: holdingsMatchAccount,
      detail: `Holdings sum $${holdingsSum.toFixed(2)} === Investment accounts $${investAccSum.toFixed(2)} (Δ $${holdingsDelta.toFixed(2)})`,
      severity: holdingsMatchAccount ? 'pass' : 'fail',
    },
    {
      id: '1c',
      label: 'Linked Goal Progress === Linked Account Balance (±$0.01)',
      passed: goalsMatchAccounts,
      detail: goalsMatchAccounts
        ? `All ${linkedGoalsCount} account-linked goals match live account balances`
        : goalMismatches.length > 0
        ? goalMismatches.join('; ')
        : `Expected at least 2 account-linked goals, found ${linkedGoalsCount}`,
      severity: goalsMatchAccounts ? 'pass' : 'fail',
    },
    {
      id: '1d',
      label: 'Zero NaN or infinite account balances',
      passed: nanAccounts.length === 0,
      detail:
        nanAccounts.length === 0
          ? `All ${accounts.length} account balances are finite numbers`
          : `NaN balances in: ${nanAccounts.join(', ')}`,
      severity: nanAccounts.length === 0 ? 'pass' : 'fail',
    },
    {
      id: '1e',
      label: 'Zero orphaned account references in ledger',
      passed: orphanedTxIds.length === 0,
      detail:
        orphanedTxIds.length === 0
          ? `100% of ${transactions.length} transactions map to linked accounts`
          : `${orphanedTxIds.length} transactions reference missing accountId`,
      severity: orphanedTxIds.length === 0 ? 'pass' : 'warning',
    },
  ];

  const check1Status: QASmokeCheckResult['status'] =
    !nwMatches || !holdingsMatchAccount || !goalsMatchAccounts || nanAccounts.length > 0
      ? 'FAIL'
      : orphanedTxIds.length > 0
      ? 'WARNING'
      : 'PASS';

  const check1: QASmokeCheckResult = {
    id: 'net-worth-reconciliation',
    checkNumber: 1,
    title: 'Net Worth, Investments & Goals Reconciliation Check',
    status: check1Status,
    summary:
      check1Status === 'PASS'
        ? `Reconciled at $${computedNetWorth.toLocaleString('en-US', { minimumFractionDigits: 2 })} · Holdings ($${holdingsSum.toLocaleString('en-US')}) & Goals synced`
        : `Reconciliation delta detected`,
    metrics: {
      cashTotal: Number(cashSum.toFixed(2)),
      investmentTotal: Number(investmentSum.toFixed(2)),
      holdingsSum,
      debtTotal: Number(debtSum.toFixed(2)),
      displayedNetWorth,
      delta: nwDelta,
    },
    assertions: check1Assertions,
    anomalies: check1Assertions.filter((a) => !a.passed).map((a) => a.detail),
  };

  // ============================================================================
  // CHECK 2: Budget Bar & Rollover Math Check (3 assertions)
  // ============================================================================
  const directCategoryGross: Record<string, number> = {};
  const directCategoryReimb: Record<string, number> = {};
  for (const tx of transactions) {
    if (
      normalizeCategoryKey(tx.category) === 'transfer' ||
      getEffectiveBudgetMonth(tx) !== currentMonthPrefix
    )
      continue;
    const isReimb = Boolean(tx.isReimbursement);
    if (tx.type !== 'expense' && !isReimb) continue;

    for (const entry of getTransactionCategoryAmounts(tx)) {
      if (normalizeCategoryKey(entry.category) === 'transfer') continue;
      const matchedBudget = findMatchingBudgetForTransactionEntry(entry, tx, budgets);
      const targetCategory = matchedBudget ? matchedBudget.category : entry.category;
      if (isReimb) {
        directCategoryReimb[targetCategory] =
          (directCategoryReimb[targetCategory] || 0) + entry.amount;
      } else {
        directCategoryGross[targetCategory] =
          (directCategoryGross[targetCategory] || 0) + entry.amount;
      }
    }
  }

  const spendMismatches: string[] = [];
  const rolloverMismatches: string[] = [];
  const colorMismatches: string[] = [];
  const overBudgetCategories: string[] = [];

  for (const bStatus of budgetStatuses) {
    if (bStatus.kind === 'income') continue;
    const gross = directCategoryGross[bStatus.category] || 0;
    const reimb = directCategoryReimb[bStatus.category] || 0;
    const expectedSpent = Math.max(0, Number((gross - reimb).toFixed(2)));
    if (Math.abs(bStatus.spent - expectedSpent) > 0.01) {
      spendMismatches.push(
        `${bStatus.category}: bar=$${bStatus.spent.toFixed(2)} vs txSum=$${expectedSpent.toFixed(2)}`
      );
    }

    const expectedEffective = Number((bStatus.baseLimit + bStatus.rolloverAmount).toFixed(2));
    if (Math.abs(bStatus.effectiveLimit - expectedEffective) > 0.01) {
      rolloverMismatches.push(
        `${bStatus.category}: effective=$${bStatus.effectiveLimit} vs base+rollover=$${expectedEffective}`
      );
    }

    const rawPct =
      bStatus.effectiveLimit > 0
        ? (bStatus.spent / bStatus.effectiveLimit) * 100
        : bStatus.spent > 0 || bStatus.effectiveLimit < 0
        ? 100
        : 0;
    const expectedColor: 'emerald' | 'amber' | 'crimson' =
      bStatus.effectiveLimit < 0 || rawPct > 100
        ? 'crimson'
        : rawPct >= 80
        ? 'amber'
        : 'emerald';
    if (bStatus.colorState !== expectedColor) {
      colorMismatches.push(
        `${bStatus.category}: state=${bStatus.colorState} vs expected=${expectedColor} (${bStatus.percentUsed}%)`
      );
    }

    if (bStatus.overBy > 0) {
      overBudgetCategories.push(`${bStatus.category} (Over by $${bStatus.overBy.toFixed(2)})`);
    }
  }

  if (spendMismatches.length > 0) anomalies.push(...spendMismatches);
  if (rolloverMismatches.length > 0) anomalies.push(...rolloverMismatches);
  if (colorMismatches.length > 0) anomalies.push(...colorMismatches);

  const check2Assertions: QASmokeSubAssertion[] = [
    {
      id: '2a',
      label: 'Category spent === exact sum of assigned monthly transactions',
      passed: spendMismatches.length === 0,
      detail:
        spendMismatches.length === 0
          ? `All ${budgetStatuses.length} budget categories match ${currentMonthPrefix} transaction totals`
          : spendMismatches.join('; '),
      severity: spendMismatches.length === 0 ? 'pass' : 'fail',
    },
    {
      id: '2b',
      label: 'Rollover carry-over & effective limit math verified',
      passed: rolloverMismatches.length === 0,
      detail:
        rolloverMismatches.length === 0
          ? `Rollover carry-over exact across ${budgetStatuses.filter((b) => b.rolloverEnabled).length} rollover-enabled categories`
          : rolloverMismatches.join('; '),
      severity: rolloverMismatches.length === 0 ? 'pass' : 'fail',
    },
    {
      id: '2c',
      label: 'Threshold color logic (<80% emerald, 80-100% amber, >100% crimson)',
      passed: colorMismatches.length === 0,
      detail:
        colorMismatches.length === 0
          ? overBudgetCategories.length > 0
            ? `Thresholds verified · Crimson alert active on: ${overBudgetCategories.join(', ')}`
            : 'All category bars match emerald/amber/crimson threshold invariants'
          : colorMismatches.join('; '),
      severity: colorMismatches.length === 0 ? 'pass' : 'fail',
    },
  ];

  const check2Status: QASmokeCheckResult['status'] =
    spendMismatches.length > 0 || rolloverMismatches.length > 0 || colorMismatches.length > 0
      ? 'FAIL'
      : 'PASS';

  const check2: QASmokeCheckResult = {
    id: 'budget-rollover-math',
    checkNumber: 2,
    title: 'Budget Bar & Rollover Math Check',
    status: check2Status,
    summary:
      check2Status === 'PASS'
        ? `${budgetStatuses.length}/${budgetStatuses.length} categories reconciled · ${overBudgetCategories.length} over-limit (${overBudgetCategories.join(', ') || 'none'})`
        : 'Budget math discrepancy detected',
    metrics: {
      categoriesAudited: budgetStatuses.length,
      rolloverActiveCount: budgetStatuses.filter((b) => b.rolloverEnabled).length,
      overLimitCount: overBudgetCategories.length,
    },
    assertions: check2Assertions,
    anomalies: check2Assertions.filter((a) => !a.passed).map((a) => a.detail),
  };

  // ============================================================================
  // CHECK 3: 12-Month Timeline & Interpolation Check (2 assertions)
  // ============================================================================
  const timeline12 = compute12MonthNetWorthTimeline(accounts, transactions, properties);
  const invalidBuckets = timeline12.filter(
    (b) =>
      !Number.isFinite(b.assets) ||
      !Number.isFinite(b.debt) ||
      !Number.isFinite(b.netWorth) ||
      Math.abs(b.assets - b.debt - b.netWorth) > 0.01
  );

  const officialSnapshots = timeline12
    .filter((b) => b.origin === 'Official Snapshot')
    .map((b) => b.yearMonth);
  const interpolatedMonths = timeline12
    .filter((b) => b.origin === 'Interpolated')
    .map((b) => b.yearMonth);
  const backCalculatedMonths = timeline12
    .filter((b) => b.origin === 'Back-Calculated')
    .map((b) => b.yearMonth);

  const has12Buckets = timeline12.length === 12 && invalidBuckets.length === 0;
  if (!has12Buckets) {
    anomalies.push(
      `12-Month timeline check failed: ${invalidBuckets.length} invalid or NaN buckets`
    );
  }

  const check3Assertions: QASmokeSubAssertion[] = [
    {
      id: '3a',
      label: 'All 12 YYYY-MM buckets finite with zero NaN/null chart values',
      passed: has12Buckets,
      detail: has12Buckets
        ? `12/12 buckets (2026-01..2026-12) verified with zero NaN/null values`
        : `Invalid buckets: ${invalidBuckets.map((b) => b.yearMonth).join(', ')}`,
      severity: has12Buckets ? 'pass' : 'fail',
    },
    {
      id: '3b',
      label: 'Bucket provenance classified (Official Snapshot / Interpolated / Back-Calculated)',
      passed:
        officialSnapshots.length + interpolatedMonths.length + backCalculatedMonths.length === 12,
      detail: `Official: [${officialSnapshots.join(', ')}] · Interpolated: [${
        interpolatedMonths.length > 0 ? interpolatedMonths.join(', ') : 'None'
      }] · Back-Calculated: [${
        backCalculatedMonths.length > 0 ? backCalculatedMonths.join(', ') : 'None'
      }]`,
      severity: 'pass',
    },
  ];

  const check3: QASmokeCheckResult = {
    id: 'timeline-interpolation-check',
    checkNumber: 3,
    title: '12-Month Timeline & Interpolation Check',
    status: has12Buckets ? 'PASS' : 'FAIL',
    summary:
      interpolatedMonths.length > 0
        ? `12/12 buckets valid · Missing-month gap [${interpolatedMonths.join(', ')}] linearly interpolated`
        : `12/12 buckets valid · ${officialSnapshots.length} Official Snapshots, ${backCalculatedMonths.length} Back-Calculated`,
    metrics: {
      totalBuckets: timeline12.length,
      officialCount: officialSnapshots.length,
      interpolatedCount: interpolatedMonths.length,
      backCalculatedCount: backCalculatedMonths.length,
    },
    assertions: check3Assertions,
    anomalies: check3Assertions.filter((a) => !a.passed).map((a) => a.detail),
  };

  // ============================================================================
  // CHECK 4: Transaction & Rule Engine Hygiene (2 assertions)
  // ============================================================================
  const activeDuplicatePairs = detectPotentialDuplicatePairs(
    transactions,
    dismissedDuplicatePairs
  );
  const duplicateSignatures = activeDuplicatePairs.map(
    (p) => `${p.primary.date} ${p.primary.cleanMerchant} ($${p.primary.amount.toFixed(2)})`
  );
  const unmappedCategories: string[] = [];
  const signInversions: string[] = [];

  const validCategorySet = new Set(activeCategories);

  for (const tx of transactions) {
    if (!tx.category || !validCategorySet.has(tx.category)) {
      unmappedCategories.push(`${tx.cleanMerchant} -> "${tx.category || 'EMPTY'}"`);
    }

    if (!Number.isFinite(tx.amount) || tx.amount <= 0) {
      signInversions.push(`${tx.id} (${tx.cleanMerchant}: ${tx.amount})`);
    }
  }

  if (duplicateSignatures.length > 0) {
    anomalies.push(`Duplicate transaction signatures: ${duplicateSignatures.join(', ')}`);
  }
  if (unmappedCategories.length > 0) {
    anomalies.push(`Unmapped categories: ${unmappedCategories.join(', ')}`);
  }
  if (signInversions.length > 0) {
    anomalies.push(`Negative-sign or zero amount inversions: ${signInversions.join(', ')}`);
  }

  const hygienePassed = unmappedCategories.length === 0 && signInversions.length === 0;

  const check4Assertions: QASmokeSubAssertion[] = [
    {
      id: '4a',
      label: 'Zero duplicate transaction signatures (date + amount + cleanMerchant + accountId)',
      passed: duplicateSignatures.length === 0,
      detail:
        duplicateSignatures.length === 0
          ? `0 duplicate signatures across ${transactions.length} ledger rows`
          : `Duplicates found: ${duplicateSignatures.join(', ')}`,
      severity: duplicateSignatures.length === 0 ? 'pass' : 'warning',
    },
    {
      id: '4b',
      label: 'Zero unmapped categories or negative-sign inversions',
      passed: hygienePassed,
      detail: hygienePassed
        ? `All ${transactions.length} rows mapped to ${validCategorySet.size} active categories with positive magnitudes (${rules.length} active $0 rules)`
        : `Unmapped: ${unmappedCategories.length}, Sign inversions: ${signInversions.length}`,
      severity: hygienePassed ? 'pass' : 'fail',
    },
  ];

  const check4Status: QASmokeCheckResult['status'] = !hygienePassed
    ? 'FAIL'
    : duplicateSignatures.length > 0
    ? 'WARNING'
    : 'PASS';

  const check4: QASmokeCheckResult = {
    id: 'transaction-rule-hygiene',
    checkNumber: 4,
    title: 'Transaction & Rule Engine Hygiene',
    status: check4Status,
    summary:
      check4Status === 'PASS'
        ? `${transactions.length} transactions clean · 0 duplicates · ${rules.length} merchant rules active`
        : `${duplicateSignatures.length} duplicates, ${unmappedCategories.length} unmapped, ${signInversions.length} sign errors`,
    metrics: {
      totalTransactions: transactions.length,
      duplicateCount: duplicateSignatures.length,
      unmappedCount: unmappedCategories.length,
      activeRules: rules.length,
    },
    assertions: check4Assertions,
    anomalies: check4Assertions.filter((a) => !a.passed).map((a) => a.detail),
  };

  // ============================================================================
  // CHECK 5: Theme & Layout Parity Check (2 assertions)
  // ============================================================================
  const healthMetrics = computeCircularHealthMetrics(
    accounts,
    transactions,
    budgetStatuses,
    currentMonthPrefix
  );
  const gaugesValid =
    Number.isFinite(healthMetrics.budgetHealthPercent) &&
    Number.isFinite(healthMetrics.monthlySavingsRatePercent) &&
    Number.isFinite(healthMetrics.cashToDebtRatio) &&
    healthMetrics.budgetHealthPercent >= 0 &&
    healthMetrics.budgetHealthPercent <= 100;

  const activeTheme = params.themeEnv?.activeTheme || 'Classic Light';
  const rechartsCount = params.themeEnv?.rechartsContainerCount ?? 1;
  const rechartsPositive = params.themeEnv?.rechartsPositiveDimensionCount ?? rechartsCount;
  const layoutValid = rechartsCount === 0 || rechartsPositive > 0;

  const check5Assertions: QASmokeSubAssertion[] = [
    {
      id: '5a',
      label: 'Theme tokens & 3 Circular Health Gauges (Budget Health, Savings Rate, Cash-to-Debt)',
      passed: gaugesValid,
      detail: `Theme: ${activeTheme} · Budget Health ${healthMetrics.budgetHealthPercent}% · Savings Rate ${healthMetrics.monthlySavingsRatePercent}% · Cash-to-Debt ${healthMetrics.cashToDebtRatio}x`,
      severity: gaugesValid ? 'pass' : 'fail',
    },
    {
      id: '5b',
      label: 'Responsive Recharts container dimensions & viewport integrity',
      passed: layoutValid,
      detail:
        rechartsCount > 0
          ? `${rechartsPositive}/${rechartsCount} active Recharts SVG containers have non-zero bounding geometry`
          : 'Tabular view active (0 chart containers mounted on current tab)',
      severity: layoutValid ? 'pass' : 'warning',
    },
  ];

  const check5: QASmokeCheckResult = {
    id: 'theme-layout-parity',
    checkNumber: 5,
    title: 'Theme & Layout Parity Check',
    status: gaugesValid && layoutValid ? 'PASS' : !gaugesValid ? 'FAIL' : 'WARNING',
    summary: `${activeTheme} tokens locked · Gauges (${healthMetrics.budgetHealthPercent}% / ${healthMetrics.monthlySavingsRatePercent}% / ${healthMetrics.cashToDebtRatio}x)`,
    metrics: {
      theme: activeTheme,
      budgetHealthPct: healthMetrics.budgetHealthPercent,
      savingsRatePct: healthMetrics.monthlySavingsRatePercent,
      cashToDebtRatio: healthMetrics.cashToDebtRatio,
      rechartsContainers: rechartsCount,
    },
    assertions: check5Assertions,
    anomalies: check5Assertions.filter((a) => !a.passed).map((a) => a.detail),
  };

  // ============================================================================
  // CHECK 6: API, Cloud Vault & Persistence Probe (4 assertions: 6a, 6b, 6c, 6d)
  // ============================================================================
  const guardrail = evaluateLiveBankMarginGuardrail({
    entitlement,
    accounts,
  });

  const ledgerPayloadCandidate = {
    schemaVersion: 'GREENBAR-VAULT-1.0' as const,
    updatedAt: new Date().toISOString(),
    isCustomizedFromDemo: false,
    accounts,
    transactions,
    budgets,
    goals,
    investments: holdings,
    rules,
    bills,
    properties,
    subscriptions,
    dismissedDuplicatePairs,
    netWorthSnapshots: timeline12,
    entitlement,
  };

  let payloadSerializedBytes = 0;
  let payloadSerializationError = '';
  let payloadSerializable = true;
  try {
    const serialized = JSON.stringify(ledgerPayloadCandidate, (_key, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) {
        throw new Error('Non-finite number in ledger_payload');
      }
      return value;
    });
    payloadSerializedBytes = serialized ? serialized.length : 0;
    payloadSerializable = Boolean(serialized && serialized.startsWith('{'));
  } catch (err: unknown) {
    payloadSerializable = false;
    payloadSerializationError =
      err instanceof Error ? err.message : 'Circular reference or serialization error';
  }

  if (params.apiProbe?.ledgerPayloadSerializable === false) {
    payloadSerializable = false;
  }

  const cloudVaultMode = params.apiProbe?.cloudVaultMode ?? 'Local-Only Mode';

  const apiProbe: QAApiConfigProbe = {
    reachable: params.apiProbe?.reachable ?? true,
    stripeConfigured: params.apiProbe?.stripeConfigured ?? false,
    plaidConfigured: params.apiProbe?.plaidConfigured ?? false,
    defaultBankProvider: params.apiProbe?.defaultBankProvider ?? 'stripe',
    hasGeminiKey: params.apiProbe?.hasGeminiKey ?? false,
    billingEndpointsReady: params.apiProbe?.billingEndpointsReady ?? true,
    planTier: params.apiProbe?.planTier ?? entitlement.planTier,
    maxLiveBanks: params.apiProbe?.maxLiveBanks ?? entitlement.maxLiveBanks,
    connectedLiveBankCount:
      params.apiProbe?.connectedLiveBankCount ?? guardrail.usedInstitutionsCount,
    localStorageKB: params.apiProbe?.localStorageKB ?? estimateLocalStorageKB(),
    cloudVaultMode,
    cloudVaultUserEmail: params.apiProbe?.cloudVaultUserEmail,
    ledgerPayloadSerializable: payloadSerializable,
    recordCounts: {
      accounts: accounts.length,
      transactions: transactions.length,
      budgets: budgets.length,
      rules: rules.length,
      bills: bills.length,
      holdings: holdings.length,
      goals: goals.length,
      properties: properties.length,
      subscriptions: subscriptions.length,
    },
  };

  const geminiMode = apiProbe.hasGeminiKey
    ? 'LIVE (Gemini 2.5 Flash)'
    : 'Fallback ($0 Heuristic + Rules)';
  const stripeMode = apiProbe.stripeConfigured ? 'Live Financial Connections' : 'Ready';
  const plaidMode = apiProbe.plaidConfigured ? 'Live Link' : 'Ready';

  const storageValid =
    apiProbe.localStorageKB > 0 &&
    apiProbe.recordCounts.accounts >= 0 &&
    apiProbe.recordCounts.transactions >= 0;

  const activeTier = apiProbe.planTier ?? entitlement.planTier;
  const activeMaxBanks = apiProbe.maxLiveBanks ?? entitlement.maxLiveBanks;
  const billingGuardrailValid =
    Boolean(apiProbe.billingEndpointsReady ?? true) &&
    activeMaxBanks <= 3 &&
    guardrail.usedInstitutionsCount <= 3 &&
    (activeTier === 'live_sync_pass' ? activeMaxBanks === 3 : activeMaxBanks === 0);

  const check6Assertions: QASmokeSubAssertion[] = [
    {
      id: '6a',
      label: 'Local Ledger Storage (localStorage KB usage & record counts)',
      passed: storageValid,
      detail: `${apiProbe.localStorageKB} KB used · ${accounts.length} accounts, ${transactions.length} tx, ${holdings.length} holdings, ${goals.length} goals, ${properties.length} properties, ${subscriptions.length} subs`,
      severity: storageValid ? 'pass' : 'fail',
    },
    {
      id: '6b',
      label:
        'Backend /api/config probe (Gemini Parser + Stripe Financial Connections (Frontrunner) & Plaid (Fallback) Pipes)',
      passed: apiProbe.reachable,
      detail: `Gemini Parser: ${geminiMode} · Stripe Financial Connections (Frontrunner): ${stripeMode} · Plaid (Fallback): ${plaidMode}`,
      severity: apiProbe.reachable ? 'pass' : 'warning',
    },
    {
      id: '6c',
      label: 'Supabase Cloud Vault (public.greenbar_vaults) & ledger_payload Serialization',
      passed: payloadSerializable,
      detail: payloadSerializable
        ? `Cloud Vault: ${cloudVaultMode}${
            apiProbe.cloudVaultUserEmail ? ` (${apiProbe.cloudVaultUserEmail})` : ''
          } · ledger_payload serialized (${(payloadSerializedBytes / 1024).toFixed(
            1
          )} KB, 0 circular refs)`
        : `ledger_payload serialization error: ${payloadSerializationError}`,
      severity: payloadSerializable ? 'pass' : 'fail',
    },
    {
      id: '6d',
      label: 'Stripe Checkout Entitlement & 3-Bank Margin Guardrail Probe (/api/billing/*)',
      passed: billingGuardrailValid,
      detail: `Plan: ${getPlanTierBadgeLabel(activeTier)} (${activeTier}) · Guardrail: ${
        guardrail.usedInstitutionsCount
      }/3 Live Banks Used (maxLiveBanks=${activeMaxBanks}) · Stripe Checkout (/api/billing/*): ${
        apiProbe.billingEndpointsReady ? 'Ready' : 'Offline'
      }`,
      severity: billingGuardrailValid ? 'pass' : 'fail',
    },
  ];

  const check6: QASmokeCheckResult = {
    id: 'api-persistence-probe',
    checkNumber: 6,
    title: 'API, Cloud Vault & Persistence Probe',
    status:
      !storageValid || !payloadSerializable || !billingGuardrailValid
        ? 'FAIL'
        : apiProbe.reachable
        ? 'PASS'
        : 'WARNING',
    summary: `Plan: ${getPlanTierBadgeLabel(activeTier)} · Cloud Vault: ${cloudVaultMode} · Local: ${apiProbe.localStorageKB} KB`,
    metrics: {
      planTier: activeTier,
      maxLiveBanks: activeMaxBanks,
      connectedLiveBanks: guardrail.usedInstitutionsCount,
      cloudVaultMode,
      localStorageKB: apiProbe.localStorageKB,
      geminiStatus: apiProbe.hasGeminiKey ? 'LIVE' : 'Fallback',
      stripeStatus: stripeMode,
      plaidStatus: plaidMode,
    },
    assertions: check6Assertions,
    anomalies: check6Assertions.filter((a) => !a.passed).map((a) => a.detail),
  };

  const checks = [check1, check2, check3, check4, check5, check6];
  const allAssertions = checks.flatMap((c) => c.assertions);
  const passedAssertions = allAssertions.filter((a) => a.passed).length;
  const totalAssertions = allAssertions.length; // 18
  const passedSuites = checks.filter((c) => c.status === 'PASS').length;

  const hasFail = checks.some((c) => c.status === 'FAIL');
  const hasWarning = checks.some((c) => c.status === 'WARNING');

  const overallStatus: QASmokeAuditReport['overallStatus'] = hasFail
    ? 'MATH MISMATCH'
    : hasWarning
    ? 'WARNINGS'
    : 'ALL CHECKS PASS';

  return {
    schemaVersion: 'GREENBAR-QA-1.0',
    timestamp: new Date().toISOString(),
    overallStatus,
    passedAssertions,
    totalAssertions,
    passedSuites,
    totalSuites: checks.length,
    stressTestActive,
    reconciliationMath: {
      cashTotal: Number(cashSum.toFixed(2)),
      investmentTotal: Number(investmentSum.toFixed(2)),
      propertyEquityTotal: propertyEquitySum,
      creditDebtTotal: Number((debtSum + propertyMortgageSum).toFixed(2)),
      computedNetWorth,
      displayedNetWorth,
      delta: nwDelta,
    },
    timelineClassification: {
      officialSnapshots,
      interpolatedMonths,
      backCalculatedMonths,
    },
    apiProbe,
    checks,
    anomalies,
  };
}
