export type AccountGroup = 'cash' | 'credit' | 'investment';

export interface Account {
  id: string;
  name: string;
  institution: string;
  type: AccountGroup;
  subtype: 'checking' | 'savings' | 'credit_card' | 'brokerage' | 'retirement';
  mask: string;
  balance: number; // positive for assets (cash/investment) and positive for credit card debt owed
  apy?: number; // current APY for cash accounts (e.g., 0.01 for 0.01% checking, 4.10 for HYSA)
  cashbackRate?: number; // baseline average cashback % for credit cards
  lastSynced: string;
  source?: 'demo' | 'stripe' | 'plaid' | 'manual';
  externalAccountId?: string;
}

export type TransactionType = 'expense' | 'income';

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
  category: string;
  accountId: string;
  accountName: string;
  isSplit?: boolean;
  splits?: SplitItem[];
  ruleApplied?: boolean;
  budgetMonth?: string; // optional "YYYY-MM" override for budgets and monthly spending charts
  isReimbursement?: boolean; // incoming payback applied against an expense/budget category
  propertyId?: string; // optional linked PropertyAsset id
}

export interface BudgetCategory {
  id: string;
  category: string;
  monthlyLimit: number;
  rolloverEnabled: boolean;
  allowNegativeRollover?: boolean; // Carry forward prior-month overspending into next month's effectiveLimit
  lastMonthCarryover?: number; // optional manual/calculated rollover override
  group?: string;
  iconKey?: string;
}

export interface PropertyAsset {
  id: string;
  name: string;
  marketValue: number;
  mortgageBalance: number;
  addressOrNote?: string;
  updatedAt?: string;
}

export type SubscriptionBillingCycle = 'monthly' | 'quarterly' | 'annual';

export interface SubscriptionItem {
  id: string;
  name: string;
  amount: number;
  cycle: SubscriptionBillingCycle;
  nextRenewalDate: string; // YYYY-MM-DD
  reminderDaysBefore: number;
  autoRenew: boolean;
  status: 'active' | 'canceled';
  category?: string;
  linkedTransactionId?: string;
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
  detectedHeaders?: string[];
  parseWarning?: string;
}

export interface ParsedStatementItem {
  id: string;
  date: string;
  rawDescription: string;
  cleanMerchant: string;
  amount: number;
  type: TransactionType;
  category: string;
  matchedByRule: boolean;
  isDuplicate: boolean;
  selected: boolean;
}

export interface BudgetComputedStatus {
  id: string;
  category: string;
  baseLimit: number;
  rolloverAmount: number;
  effectiveLimit: number;
  spent: number;
  remaining: number;
  overBy: number;
  percentUsed: number;
  colorState: 'emerald' | 'amber' | 'crimson';
  rolloverEnabled: boolean;
  allowNegativeRollover?: boolean;
  previousMonthRolloverDelta?: number;
  grossSpent?: number;
  reimbursementTotal?: number;
  group?: string;
  iconKey?: string;
  isIncome?: boolean;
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
  properties?: PropertyAsset[];
  subscriptions?: SubscriptionItem[];
  dismissedDuplicatePairs?: string[];
  netWorthSnapshots: NetWorthHistoryBucket[];
  entitlement?: UserEntitlement;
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
  subscriptions?: SubscriptionItem[];
}
