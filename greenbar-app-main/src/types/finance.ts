export type AccountGroup = 'cash' | 'credit' | 'investment';

export interface Account {
  id: string;
  name: string;
  institution: string;
  institutionId?: string;
  type: AccountGroup;
  subtype: 'checking' | 'savings' | 'credit_card' | 'brokerage' | 'retirement';
  mask: string;
  balance: number; // positive for assets (cash/investment) and positive for credit card debt owed
  apy?: number; // current APY for cash accounts (e.g., 0.01 for 0.01% checking, 4.10 for HYSA)
  cashbackRate?: number; // baseline average cashback % for credit cards
  lastSynced: string;
  source?: 'demo' | 'stripe' | 'plaid' | 'manual';
  externalAccountId?: string;
  importFingerprints?: string[];
  startingBalance?: number | null;
  manualBalanceOverride?: number | null;
  balanceAnchoredAt?: string | null;
}

export type TransactionType = 'expense' | 'income';

export type DetailedTransactionKind =
  | 'expense'
  | 'income'
  | 'refund'
  | 'cc_payment'
  | 'transfer_in'
  | 'transfer_out';

export interface SplitItem {
  id: string;
  category: string;
  amount: number;
  note?: string;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  rawDescription: string;
  cleanMerchant: string;
  amount: number; // positive number
  type: TransactionType;
  transactionKind?: DetailedTransactionKind | 'payment' | 'transfer';
  category: string;
  accountId: string;
  accountName: string;
  isSplit?: boolean;
  splits?: SplitItem[];
  ruleApplied?: boolean;
  propertyId?: string;
  budgetMonth?: string; // optional YYYY-MM override for budgeting
  isReimbursement?: boolean; // when true on incoming tx, offsets expense category & monthly spending
  reimbursementNote?: string;
  isSubscription?: boolean;
  subscriptionId?: string;
  importBatchId?: string;
  dedicatedFundId?: string;
  contributionTargetType?: 'goal' | 'investment' | null;
  contributionTargetId?: string | null;
  contributionDirection?: 'contribution' | 'withdrawal' | null;
}

export interface BudgetCategory {
  id: string;
  category: string;
  monthlyLimit: number;
  rolloverEnabled: boolean;
  allowPositiveRollover?: boolean;
  negativeRolloverEnabled?: boolean;
  allowNegativeRollover?: boolean;
  lastMonthCarryover?: number; // optional manual rollover override (non-zero)
  group?: string; // parent group (e.g., 'Housing', 'Food & Dining', 'Income')
  icon?: string; // SVG icon key
  kind?: 'income' | 'expense';
  createdAtMonth?: string; // YYYY-MM when created so brand-new budgets never fabricate prior-month rollovers
}

export interface MerchantRule {
  id: string;
  merchantPattern: string; // normalized substring or exact cleanMerchant
  cleanMerchant: string;
  category: string;
  createdAt: string;
}

export interface BillReminder {
  id: string;
  title: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  category: string;
  autopay: boolean;
  isPaid: boolean;
}

export type AssetClass =
  | 'U.S. Equities'
  | 'International'
  | 'Bonds/Treasuries'
  | 'Crypto/Digital Assets'
  | 'Cash';

export interface InvestmentHolding {
  id: string;
  ticker: string;
  name: string;
  accountId: string;
  accountName: string;
  shares: number;
  costBasis: number; // total dollar cost basis for position
  currentPrice: number;
  dayChangePercent?: number; // e.g., +1.35 or -0.42
  dayChangePct?: number;
  assetClass: AssetClass;
}

export interface InvestmentTransferSuggestion {
  transactionId: string;
  date: string;
  rawDescription: string;
  brokerageName: string;
  amount: number;
  targetAccountId: string;
  targetAccountName: string;
}

export type GoalCategoryType =
  | 'Emergency Fund'
  | 'Pay Off Debt'
  | 'Home/Auto Down Payment'
  | 'Vacation'
  | 'Custom';

export interface FinancialGoal {
  id: string;
  name: string;
  categoryType: GoalCategoryType;
  goalType?: 'savings' | 'debt_payoff';
  targetAmount: number;
  startingDebt?: number;
  startingDebtAmount?: number;
  savedAmountManual?: number;
  monthlyContribution: number;
  linkedAccountId?: string;
  linkedAccountIds: string[];
  targetDate?: string;
  includeLinkedTransfersInProgress?: boolean;
}

export interface ComputedGoalProgress {
  goal: FinancialGoal;
  linkedAccountNames: string[];
  currentAmount: number;
  remainingAmount: number;
  percentComplete: number;
  statusLabel: 'On Track' | 'In Progress' | 'Completed' | 'Needs Attention';
  projectedCompletionDate: string;
  monthsRemaining: number;
  linkedTransfersNet?: number;
}

export type StatementParseEngineMode =
  | 'Gemini Flash'
  | 'Local Instant Engine (Zero-Latency Fallback)';

export interface ParsedStatementMetadata {
  beginningBalance?: number;
  endingBalance?: number;
  statementPeriod?: string;
  accountNumber?: string;
  accountLast4?: string;
  mostRecentBalance?: number;
}

export type ImportTransactionRole =
  | 'expense'
  | 'refund'
  | 'income'
  | 'cc_payment'
  | 'transfer_in'
  | 'transfer_out'
  | 'payment'
  | 'transfer';

export interface ParsedStatementItem {
  id: string;
  date: string;
  rawDescription: string;
  cleanMerchant: string;
  amount: number;
  type: TransactionType;
  transactionKind?: DetailedTransactionKind;
  category: string;
  matchedByRule: boolean;
  isDuplicate: boolean;
  selected: boolean;
  isReimbursement?: boolean;
  reimbursementNote?: string;
  importRole?: ImportTransactionRole;
  dedicatedFundId?: string;
  contributionTargetType?: 'goal' | 'investment' | null;
  contributionTargetId?: string | null;
  contributionDirection?: 'contribution' | 'withdrawal' | null;
}

export interface BudgetComputedStatus {
  id: string;
  category: string;
  baseLimit: number;
  rolloverAmount: number;
  effectiveLimit: number;
  spent: number; // net spent = Math.max(0, grossSpent - reimbursedAmount) for expense categories
  rawNetSpent?: number; // grossSpent - credits (unclamped)
  grossSpent?: number;
  reimbursedAmount?: number;
  netCredit?: number;
  remaining: number;
  signedRemaining?: number; // effectiveLimit - rawNetSpent (unclamped)
  nextMonthCarryover?: number; // live preview of carryover into next month
  overBy: number;
  percentUsed: number;
  colorState: 'emerald' | 'amber' | 'crimson';
  rolloverEnabled: boolean;
  negativeRolloverEnabled?: boolean;
  allowNegativeRollover?: boolean;
  group?: string;
  icon?: string;
  kind?: 'income' | 'expense';
  matchingTransactionCount?: number;
}

export interface PartnerReferralOffer {
  id: string;
  category: 'hysa' | 'cashback' | 'brokerage';
  title: string;
  provider: string;
  apy?: number;
  cashbackTier?: 'smart3' | 'flat2';
  bonusRatePct?: number;
  bonusValue?: number;
  minBalance?: string;
  fee: string;
  highlight: string;
  referralUrl: string;
  ctaLabel: string;
}

export interface CircularHealthMetrics {
  budgetHealthPercent: number;
  categoriesUnderLimit: number;
  totalBudgetCategories: number;
  monthlySavingsRatePercent: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlyNetSavings: number;
  cashToDebtRatio: number;
  cashToDebtGaugePercent: number;
}

export type NetWorthBucketOrigin = 'Official Snapshot' | 'Interpolated' | 'Back-Calculated';

export interface NetWorthHistoryBucket {
  yearMonth: string; // e.g., '2026-01'
  month: string; // e.g., 'Jan 26'
  assets: number;
  debt: number;
  netWorth: number;
  origin: NetWorthBucketOrigin;
  txCount: number;
}

export interface QASmokeSubAssertion {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  severity: 'pass' | 'warning' | 'fail';
}

export interface QASmokeCheckResult {
  id: string;
  checkNumber: number;
  title: string;
  status: 'PASS' | 'WARNING' | 'FAIL';
  summary: string;
  metrics: Record<string, string | number | boolean>;
  assertions: QASmokeSubAssertion[];
  anomalies: string[];
}

export type CloudVaultModeLabel =
  | 'Connected (Signed In)'
  | 'Ready (Signed Out)'
  | 'Local-Only Mode';

export type CloudVaultSyncStatus =
  | 'local_only'
  | 'ready_signed_out'
  | 'synced'
  | 'syncing'
  | 'offline_local'
  | 'error';

export interface CloudVaultUser {
  id: string;
  email: string;
  fullName?: string;
  avatarUrl?: string;
  provider?: string;
}

export type PlanTier = 'free' | 'classic_pro' | 'live_sync_pass';

export interface UserEntitlement {
  planTier: PlanTier;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  maxLiveBanks: number;
  updatedAt?: string;
}

export interface PropertyAsset {
  id: string;
  name: string;
  estimatedValue: number;
  mortgageBalance: number;
  monthlyRentTarget?: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type SubscriptionBillingCycle = 'monthly' | 'quarterly' | 'annual';
export type SubscriptionStatus = 'active' | 'canceled';

export interface MembershipSubscription {
  id: string;
  name: string;
  amount: number;
  billingCycle: SubscriptionBillingCycle;
  nextRenewalDate: string; // YYYY-MM-DD
  reminderDaysBefore: number;
  autoRenew: boolean;
  status: SubscriptionStatus;
  category?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ImportBatchRecord {
  id: string;
  fileName: string;
  importedAt: string;
  accountId: string;
  accountName: string;
  accountType: AccountGroup;
  institutionId?: string;
  transactionCount: number;
}

export interface CloudVaultLedgerPayload {
  schemaVersion: 'GREENBAR-VAULT-1.0';
  updatedAt: string;
  isCustomizedFromDemo: boolean;
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  goals: FinancialGoal[];
  investments: InvestmentHolding[];
  rules: MerchantRule[];
  bills: BillReminder[];
  netWorthSnapshots: NetWorthHistoryBucket[];
  entitlement?: UserEntitlement;
  properties?: PropertyAsset[];
  subscriptions?: MembershipSubscription[];
  dismissedDuplicatePairs?: string[];
  hiddenBudgetCategories?: string[];
  renamedBudgetCategories?: Record<string, string>;
  importBatches?: ImportBatchRecord[];
  dedicatedFunds?: DedicatedFund[];
  contributionTargets?: ContributionTargetConfig[];
}

export type BankSyncProvider = 'stripe' | 'plaid';

export interface QAApiConfigProbe {
  reachable: boolean;
  stripeConfigured: boolean;
  plaidConfigured: boolean;
  defaultBankProvider: BankSyncProvider;
  hasGeminiKey: boolean;
  localStorageKB: number;
  cloudVaultMode?: CloudVaultModeLabel;
  cloudVaultUserEmail?: string;
  ledgerPayloadSerializable?: boolean;
  billingEndpointsReady?: boolean;
  planTier?: PlanTier;
  maxLiveBanks?: number;
  connectedLiveBankCount?: number;
  recordCounts: {
    accounts: number;
    transactions: number;
    budgets: number;
    rules: number;
    bills: number;
    holdings?: number;
    goals?: number;
    properties?: number;
    subscriptions?: number;
  };
}

export interface QASmokeAuditReport {
  schemaVersion: 'GREENBAR-QA-1.0';
  timestamp: string;
  overallStatus: 'ALL CHECKS PASS' | 'WARNINGS' | 'MATH MISMATCH';
  passedAssertions: number;
  totalAssertions: number;
  passedSuites: number;
  totalSuites: number;
  stressTestActive: boolean;
  reconciliationMath: {
    cashTotal: number;
    investmentTotal: number;
    propertyEquityTotal?: number;
    creditDebtTotal: number;
    computedNetWorth: number;
    displayedNetWorth: number;
    delta: number;
  };
  timelineClassification: {
    officialSnapshots: string[];
    interpolatedMonths: string[];
    backCalculatedMonths: string[];
  };
  apiProbe: QAApiConfigProbe;
  checks: QASmokeCheckResult[];
  anomalies: string[];
}

export interface QALedgerBackupSnapshot {
  savedAt: string;
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  rules: MerchantRule[];
  bills: BillReminder[];
  holdings?: InvestmentHolding[];
  goals?: FinancialGoal[];
  properties?: PropertyAsset[];
  subscriptions?: MembershipSubscription[];
}

// ===== GreenBar v1.2 Types =====

export type PayScheduleFrequency =
  | 'weekly'
  | 'biweekly'
  | 'semimonthly'
  | 'monthly'
  | 'last_day_of_month';

export interface PayScheduleItem {
  id: string;
  name: string;
  amount: number;
  frequency: PayScheduleFrequency;
  nextPayDate: string; // YYYY-MM-DD
  accountId?: string;
  active?: boolean;
  notes?: string;
}

export interface PlannedCashFlowItem {
  id: string;
  name: string;
  amount: number; // positive number
  type: 'income' | 'expense';
  date: string; // YYYY-MM-DD
  accountId?: string;
  category?: string;
  notes?: string;
}

export interface CashFlowSettings {
  lowBalanceThreshold: number; // default 300
  startingBalanceOverride?: number | null;
  isolatePropertyCashFlow: boolean;
  debtStrategy?: DebtStrategy;
  debtExtraMonthlyPayment?: number;
  hiddenBudgetCategories?: string[];
  renamedBudgetCategories?: Record<string, string>;
}

export type DebtType =
  | 'Credit Card'
  | 'Auto Loan'
  | 'Student Loan'
  | 'Mortgage'
  | 'Personal Loan';

export interface DebtItem {
  id: string;
  name: string;
  type: DebtType;
  currentBalance: number;
  apr: number; // annual percentage rate, e.g., 21.99
  minimumPayment: number;
  linkedAccountId?: string;
  linkedPropertyId?: string;
  notes?: string;
}

export type DebtStrategy = 'avalanche' | 'snowball';

export type BudgetPaceStatus = 'on_track' | 'tight_pace' | 'over_pace';

export interface DebtPayoffTimelineEntry {
  debtId: string;
  name: string;
  type: DebtType;
  apr: number;
  startingBalance: number;
  payoffMonth: number | null; // null if negative amortization or >600 months
  payoffDate: string | null; // YYYY-MM-DD
  totalInterestPaid: number;
  negativeAmortization: boolean;
}

export interface DebtStrategyResult {
  strategy: DebtStrategy | 'minimums_only';
  monthsToPayoff: number;
  hitCap: boolean;
  estimatedDebtFreeDate: string | null;
  totalInterestPaid: number;
  totalPaid: number;
  firstWinDebtId: string | null;
  firstWinDebtName: string | null;
  firstWinMonth: number | null;
  firstWinDate: string | null;
  negativeAmortizationDebtIds: string[];
  timeline: DebtPayoffTimelineEntry[];
  trajectory: Array<{
    month: number;
    label: string;
    date: string;
    remainingBalance: number;
  }>;
}

export interface UntrackedRecurringSuggestion {
  merchantKey: string;
  displayName: string;
  averageAmount: number;
  lastAmount: number;
  lastDate: string; // YYYY-MM-DD
  monthCount: number;
  occurrenceCount: number;
  category: string;
  suggestedCycle: SubscriptionBillingCycle;
  suggestedNextDate: string;
}

export interface SubscriptionPriceIncreaseAlert {
  subscriptionId: string;
  subscriptionName: string;
  savedAmount: number;
  latestChargeAmount: number;
  latestChargeDate: string;
  dollarIncrease: number;
  percentIncrease: number;
}

// ===== GreenBar v1.2.6 Dedicated Funds & Income/Transfer Extensions =====

export type DedicatedFundIconKey =
  | 'vault'
  | 'shield'
  | 'home'
  | 'car'
  | 'plane'
  | 'heart'
  | 'graduation'
  | 'sparkles';

export interface DedicatedFund {
  id: string;
  name: string;
  description?: string;
  color: string;
  icon: DedicatedFundIconKey | string;
  targetAmount?: number | null;
  excludeFromGeneralBudget: boolean;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DedicatedFundActivityEntry {
  transaction: Transaction;
  role: 'deposit' | 'expense' | 'refund';
  signedDelta: number; // + for deposit/refund, - for expense
}

export interface DedicatedFundComputedLedger {
  fund: DedicatedFund;
  totalFunded: number;
  totalSpent: number;
  totalRefunded: number;
  availableBalance: number;
  targetProgressPercent: number | null;
  linkedTransactionCount: number;
  activity: DedicatedFundActivityEntry[];
}

export interface IncomeCategoryVarianceSummary {
  planned: number;
  actual: number;
  variance: number; // actual - planned (positive = overage/extra, negative = expected remaining)
  isOverage: boolean;
  extraAmount: number;
  expectedRemaining: number;
  progressPercent: number;
}

export interface LeftToBudgetSummary {
  plannedIncome: number;
  actualGeneralIncome: number;
  extraIncome: number;
  effectiveBudgetIncome: number;
  totalPlannedExpenses: number;
  goalContributions: number;
  leftToBudget: number;
  leftToBudgetAfterGoals: number;
}

export interface CashAvailabilityBreakdown {
  totalCash: number;
  totalReservedFunds: number;
  availableForGeneralSpending: number;
}

export interface ContributionTargetConfig {
  id: string; // `${targetType}:${targetId}`
  targetType: 'goal' | 'investment';
  targetId: string;
  monthlyTarget: number;
  annualLimit: number;
  updatedAt: string;
}

export interface MonthlyIncomeBudgetRow {
  id: string;
  category: string;
  group: string;
  icon: string;
  isCatchAll: boolean;
  planned: number;
  actual: number;
  variance: number;
  isOverage: boolean;
  extraAmount: number;
  expectedRemaining: number;
  progressPercent: number;
  matchingTransactionCount: number;
  transactions: Transaction[];
  budgetStatus?: BudgetComputedStatus;
}

export interface MonthlyIncomeBudgetResult {
  monthKey: string;
  rows: MonthlyIncomeBudgetRow[];
  totalPlanned: number;
  totalActual: number;
  totalVariance: number;
  extraIncome: number;
  effectiveIncome: number;
  totalPlannedExpenses: number;
  goalContributions: number;
  leftToBudget: number;
  leftToBudgetAfterGoals: number;
  excludedDedicatedFundIncome: number;
  excludedRentalIncome: number;
}

export interface ContributionTargetSummary {
  key: string; // `${targetType}:${targetId}`
  targetType: 'goal' | 'investment';
  targetId: string;
  name: string;
  subtitle: string;
  institutionId?: string;
  accountType?: AccountGroup;
  accountSubtype?: Account['subtype'];
  monthlyTarget: number;
  annualLimit: number;
  monthlyContributed: number;
  monthlyWithdrawn: number;
  monthlyNet: number;
  monthlyProgressPercent: number | null;
  ytdContributed: number;
  ytdWithdrawn: number;
  ytdNet: number;
  annualProgressPercent: number | null;
  allTimeContributed: number;
  allTimeWithdrawn: number;
  allTimeNet: number;
  linkedTransactionCount: number;
  linkedTransactions: Transaction[];
  budgetStatusLabel: 'Target Met' | 'On Track' | 'Behind' | 'Net Withdrawal' | 'Active';
}

export interface ContributionTrackerTotals {
  summaries: ContributionTargetSummary[];
  totalMonthlyPlanned: number;
  totalMonthlyNet: number;
  totalYtdNet: number;
  totalAllTimeNet: number;
  totalLinkedTransactions: number;
}



