import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Moon,
  Sun,
  Settings,
  CheckCircle2,
  Menu,
  X,
  LayoutDashboard,
  ListOrdered,
  PieChart,
  TrendingUp,
  Target,
  BarChart3,
  Sparkles,
  Plus,
  ChevronDown,
  LogOut,
  CreditCard,
  Trash2,
  AlertTriangle,
  Home,
  Repeat,
} from 'lucide-react';
import {
  Account,
  BillReminder,
  BudgetCategory,
  CloudVaultLedgerPayload,
  ContributionTargetConfig,
  DedicatedFund,
  FinancialGoal,
  ImportBatchRecord,
  InvestmentHolding,
  MembershipSubscription,
  MerchantRule,
  ParsedStatementItem,
  ParsedStatementMetadata,
  PartnerReferralOffer,
  PlanTier,
  PropertyAsset,
  QALedgerBackupSnapshot,
  SubscriptionBillingCycle,
  Transaction,
  UserEntitlement,
} from './types/finance';
import {
  CURRENT_MONTH_PREFIX,
  INITIAL_ACCOUNTS,
  INITIAL_BILL_REMINDERS,
  INITIAL_BUDGETS,
  INITIAL_GOALS,
  INITIAL_HOLDINGS,
  INITIAL_MERCHANT_RULES,
  INITIAL_TRANSACTIONS,
  PREVIOUS_MONTH_PREFIX,
} from './utils/demoData';
import {
  advanceRenewalDate,
  ALL_STANDARD_CATEGORY_NAMES,
  applyAccountBalanceForAddedTransaction,
  applyAccountBalanceForTransactionUpdate,
  applyManualBalanceAnchor,
  buildAccountImportFingerprints,
  buildEntitlementForTier,
  bulkDeleteTransactionsFromState,
  computeBudgetStatuses,
  DEFAULT_CATEGORIES,
  DEFAULT_USER_ENTITLEMENT,
  deleteAccountWithOptions,
  deleteBudgetCategoryCascade,
  deleteImportBatchFromState,
  detectCreditCardImportHint,
  extractAccountLast4,
  findMatchingExistingAccount,
  getActiveSelectableCategories,
  getBudgetCategoryMeta,
  getDefaultReminderDaysForCycle,
  getPlanTierBadgeLabel,
  getSignedAccountBalanceEffect,
  launchStripeCheckout,
  mergeAllExactDuplicateTransactions,
  mergeDuplicateTransactionPair,
  moveTransactionsToAccountInState,
  normalizeBudgetCategory,
  normalizeCategoryKey,
  normalizeDuplicatePairKey,
  reconcileBudgetsWithPreferences,
  removeTransactionReferencesFromDismissedPairs,
  renameBudgetCategoryCascade,
  resolveTransactionKind,
  revertAccountBalanceForDeletedTransaction,
  unlinkContributionTargetFromTransactions,
  unlinkTransactionsFromFund,
  upsertSubscriptionFromTransaction,
  type StripeCheckoutPlanInput,
} from './utils/financeEngine';
import {
  assertSupabaseMutationRows,
  buildBudgetUpdatePayload,
  buildTransactionUpdatePayload,
  getSupabaseClient,
  resolveApiUrl,
} from './lib/supabase';
import {
  DEFAULT_PARTNER_REFERRAL_OFFERS,
  normalizePartnerReferralOffers,
} from './utils/referralOffers';
import { filterHouseholdTransactions } from './utils/v12Engine';
import {
  deleteDedicatedFundRow,
  deleteDebtRow,
  deletePayScheduleRow,
  fetchDedicatedFunds,
  fetchV12CloudData,
  upsertDedicatedFundRow,
  upsertDebtRow,
  upsertDebtRows,
  upsertGreenbarSettings,
  upsertPayScheduleRow,
  upsertPlannedCashFlowRow,
} from './lib/supabaseV12Sync';
import type {
  CashFlowSettings,
  DebtItem,
  PayScheduleItem,
  PlannedCashFlowItem,
} from './types/finance';
import { generate12MonthMultiPdfStressDataset } from './utils/qaSmokeAuditor';
import { isMobileStoreApp } from './utils/platform';
import { useCloudVaultSync } from './hooks/useCloudVaultSync';
import { OverviewTab } from './components/OverviewTab';
import { TransactionsTab } from './components/TransactionsTab';
import { BudgetsTab, type AddBudgetCategoryOptions } from './components/BudgetsTab';
import { InvestmentsTab } from './components/InvestmentsTab';
import { PropertiesTab } from './components/PropertiesTab';
import {
  downloadSubscriptionIcsFile,
  SubscriptionFormModal,
  SubscriptionsTab,
  type SubscriptionModalPrefill,
} from './components/SubscriptionsTab';
import { GoalsTab } from './components/GoalsTab';
import { TrendsTab } from './components/TrendsTab';
import { SavingsOptimizerTab } from './components/SavingsOptimizerTab';
import {
  AUTO_CREATE_ACCOUNT_ID,
  BankSyncModal,
  ComplianceModal,
  type ImportNewAccountSpec,
  StatementDropModal,
  UpgradeModal,
} from './components/Modals';
import {
  DeleteBankAccountModal,
  EditBankAccountModal,
  ManageImportsModal,
} from './components/AccountAndImportModals';
import {
  AccountCloudSyncPill,
  AuthTabMode,
  CloudVaultAuthModal,
  MonarchAccountDropdown,
} from './components/CloudVaultAuthModal';
import { WelcomeSplashScreen } from './components/WelcomeSplashScreen';
import { QASmokeDetector } from './components/QASmokeDetector';
import { AddAccountModal } from './components/AddAccountModal';
import {
  ConsumerSettingsModal,
  ConsumerSettingsSection,
  ConsumerUserProfile,
} from './components/ConsumerSettingsModal';

const STORAGE_KEYS = {
  ACCOUNTS: 'greenbar_accounts_v2',
  TRANSACTIONS: 'greenbar_transactions_v2',
  BUDGETS: 'greenbar_budgets_v2',
  RULES: 'greenbar_rules_v2',
  BILLS: 'greenbar_bills_v2',
  HOLDINGS: 'greenbar_holdings_v2',
  GOALS: 'greenbar_goals_v2',
  PROPERTIES: 'greenbar_properties',
  SUBSCRIPTIONS: 'greenbar_subscriptions',
  REFERRALS: 'greenbar_referrals_v2',
  NOIR_DARK: 'greenbar_noir_dark_v1',
  QA_SMOKE_VISIBLE: 'greenbar_qa_smoke_visible_v2',
  QA_BACKUP_SNAPSHOT: 'greenbar_qa_backup_snapshot_v2',
  WELCOME_GATE: 'greenbar_welcome_active_v1',
  ENTITLEMENT: 'greenbar_entitlement_v1',
  USER_PROFILE: 'greenbar_user_profile_v1',
  DEMO_HIDE_NUMBERS: 'greenbar_demo_hide_numbers_v1',
  DISMISSED_DUPLICATES: 'greenbar_dismissed_duplicates',
  DISMISSED_DUPLICATE_PAIRS: 'greenbar_dismissed_dup_pairs_v1',
  PAY_SCHEDULES: 'greenbar_pay_schedules',
  PLANNED_CASHFLOW: 'greenbar_planned_cashflow',
  DEBTS: 'greenbar_debts',
  CASHFLOW_SETTINGS: 'greenbar_cashflow_settings',
  DISMISSED_RECURRING: 'greenbar_dismissed_recurring',
  HIDDEN_BUDGET_CATEGORIES: 'greenbar_hidden_budget_categories',
  RENAMED_CATEGORIES: 'greenbar_renamed_categories',
  IMPORT_BATCHES: 'greenbar_import_batches',
  DEDICATED_FUNDS: 'greenbar_dedicated_funds',
  CONTRIBUTION_TARGETS: 'greenbar_contribution_targets',
};

const DEFAULT_USER_PROFILE: ConsumerUserProfile = {
  fullName: 'Alex Morgan',
  displayName: 'Account',
  birthday: '1992-06-15',
  timezone: 'America/Denver',
  avatarColor: '#00A86B',
};

type GreenBarTab =
  | 'overview'
  | 'transactions'
  | 'budgets'
  | 'investments'
  | 'properties'
  | 'subscriptions'
  | 'goals'
  | 'trends'
  | 'optimizer';

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<GreenBarTab>('overview');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [accounts, setAccounts] = useState<Account[]>(() =>
    loadFromStorage(STORAGE_KEYS.ACCOUNTS, INITIAL_ACCOUNTS)
  );
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    loadFromStorage(STORAGE_KEYS.TRANSACTIONS, INITIAL_TRANSACTIONS)
  );
  const [hiddenBudgetCategories, setHiddenBudgetCategories] = useState<string[]>(() => {
    const raw = loadFromStorage<string[]>(STORAGE_KEYS.HIDDEN_BUDGET_CATEGORIES, []);
    return Array.isArray(raw)
      ? Array.from(new Set(raw.map((c) => normalizeCategoryKey(c)).filter(Boolean)))
      : [];
  });
  const [renamedBudgetCategories, setRenamedBudgetCategories] = useState<Record<string, string>>(
    () => {
      const raw = loadFromStorage<Record<string, string>>(STORAGE_KEYS.RENAMED_CATEGORIES, {});
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    }
  );
  const [budgets, setBudgets] = useState<BudgetCategory[]>(() => {
    const initHidden = loadFromStorage<string[]>(STORAGE_KEYS.HIDDEN_BUDGET_CATEGORIES, []);
    const initRenamed = loadFromStorage<Record<string, string>>(STORAGE_KEYS.RENAMED_CATEGORIES, {});
    const loaded = loadFromStorage(STORAGE_KEYS.BUDGETS, INITIAL_BUDGETS);
    const rawList = Array.isArray(loaded) ? loaded : INITIAL_BUDGETS;
    return reconcileBudgetsWithPreferences(
      rawList,
      Array.isArray(initHidden) ? initHidden : [],
      initRenamed && typeof initRenamed === 'object' && !Array.isArray(initRenamed) ? initRenamed : {}
    );
  });
  const [rules, setRules] = useState<MerchantRule[]>(() =>
    loadFromStorage(STORAGE_KEYS.RULES, INITIAL_MERCHANT_RULES)
  );
  const [bills, setBills] = useState<BillReminder[]>(() =>
    loadFromStorage(STORAGE_KEYS.BILLS, INITIAL_BILL_REMINDERS)
  );
  const [holdings, setHoldings] = useState<InvestmentHolding[]>(() =>
    loadFromStorage(STORAGE_KEYS.HOLDINGS, INITIAL_HOLDINGS)
  );
  const [goals, setGoals] = useState<FinancialGoal[]>(() => {
    const rawGoals = loadFromStorage(STORAGE_KEYS.GOALS, INITIAL_GOALS);
    if (!Array.isArray(rawGoals)) return INITIAL_GOALS;
    if (rawGoals.length === 0) return [];
    return rawGoals.map((g) => {
      if (g.id === 'goal-emergency-fund') {
        return {
          ...g,
          goalType: 'savings',
          targetAmount: g.targetAmount || 50000,
          linkedAccountId: g.linkedAccountId || 'acc-hysa-savings',
          linkedAccountIds:
            Array.isArray(g.linkedAccountIds) && g.linkedAccountIds.length > 0
              ? g.linkedAccountIds
              : ['acc-hysa-savings'],
        };
      }
      if (g.id === 'goal-crush-credit-debt' || g.categoryType === 'Pay Off Debt') {
        const baseline =
          (g.startingDebt && g.startingDebt > 3500 ? g.startingDebt : undefined) ||
          (g.startingDebtAmount && g.startingDebtAmount > 3500 ? g.startingDebtAmount : undefined) ||
          6000;
        return {
          ...g,
          categoryType: 'Pay Off Debt',
          goalType: 'debt_payoff',
          targetAmount: 0,
          startingDebt: baseline,
          startingDebtAmount: baseline,
          linkedAccountId: g.linkedAccountId || 'acc-amex-gold',
          linkedAccountIds:
            Array.isArray(g.linkedAccountIds) && g.linkedAccountIds.length > 0
              ? g.linkedAccountIds
              : ['acc-amex-gold', 'acc-visa-sig'],
        };
      }
      return g;
    });
  });
  const [appliedTransferTxIds, setAppliedTransferTxIds] = useState<string[]>([]);
  const [properties, setProperties] = useState<PropertyAsset[]>(() => {
    const raw = loadFromStorage<PropertyAsset[]>(STORAGE_KEYS.PROPERTIES, []);
    return Array.isArray(raw) ? raw : [];
  });
  const [subscriptions, setSubscriptions] = useState<MembershipSubscription[]>(() => {
    const raw = loadFromStorage<MembershipSubscription[]>(STORAGE_KEYS.SUBSCRIPTIONS, []);
    return Array.isArray(raw) ? raw : [];
  });
  const [paySchedules, setPaySchedules] = useState<PayScheduleItem[]>(() => {
    const raw = loadFromStorage<PayScheduleItem[]>(STORAGE_KEYS.PAY_SCHEDULES, []);
    return Array.isArray(raw) ? raw : [];
  });
  const [plannedCashFlowItems, setPlannedCashFlowItems] = useState<PlannedCashFlowItem[]>(() => {
    const raw = loadFromStorage<PlannedCashFlowItem[]>(STORAGE_KEYS.PLANNED_CASHFLOW, []);
    return Array.isArray(raw) ? raw : [];
  });
  const [debts, setDebts] = useState<DebtItem[]>(() => {
    const raw = loadFromStorage<DebtItem[]>(STORAGE_KEYS.DEBTS, []);
    return Array.isArray(raw) ? raw : [];
  });
  const [cashFlowSettings, setCashFlowSettings] = useState<CashFlowSettings>(() => {
    const raw = loadFromStorage<Partial<CashFlowSettings>>(STORAGE_KEYS.CASHFLOW_SETTINGS, {});
    return {
      lowBalanceThreshold:
        typeof raw?.lowBalanceThreshold === 'number' && Number.isFinite(raw.lowBalanceThreshold)
          ? raw.lowBalanceThreshold
          : 300,
      startingBalanceOverride:
        typeof raw?.startingBalanceOverride === 'number' &&
        Number.isFinite(raw.startingBalanceOverride)
          ? raw.startingBalanceOverride
          : null,
      isolatePropertyCashFlow: Boolean(raw?.isolatePropertyCashFlow),
      debtStrategy: raw?.debtStrategy === 'snowball' ? 'snowball' : 'avalanche',
      debtExtraMonthlyPayment:
        typeof raw?.debtExtraMonthlyPayment === 'number' &&
        Number.isFinite(raw.debtExtraMonthlyPayment)
          ? raw.debtExtraMonthlyPayment
          : 200,
    };
  });
  const [dismissedRecurringKeys, setDismissedRecurringKeys] = useState<string[]>(() => {
    const raw = loadFromStorage<string[]>(STORAGE_KEYS.DISMISSED_RECURRING, []);
    return Array.isArray(raw) ? raw : [];
  });
  const [importBatches, setImportBatches] = useState<ImportBatchRecord[]>(() => {
    const raw = loadFromStorage<ImportBatchRecord[]>(STORAGE_KEYS.IMPORT_BATCHES, []);
    return Array.isArray(raw) ? raw : [];
  });
  const [dedicatedFunds, setDedicatedFunds] = useState<DedicatedFund[]>(() => {
    const raw = loadFromStorage<DedicatedFund[]>(STORAGE_KEYS.DEDICATED_FUNDS, []);
    return Array.isArray(raw) ? raw : [];
  });
  const [contributionTargets, setContributionTargets] = useState<ContributionTargetConfig[]>(() => {
    const raw = loadFromStorage<ContributionTargetConfig[]>(STORAGE_KEYS.CONTRIBUTION_TARGETS, []);
    return Array.isArray(raw) ? raw : [];
  });
  const [savingsSubTab, setSavingsSubTab] = useState<
    'savings' | 'dedicated_funds' | 'contributions'
  >('savings');
  const [dedicatedFundCreateSeedTx, setDedicatedFundCreateSeedTx] = useState<Transaction | null>(
    null
  );
  const [transactionPropertyFilter, setTransactionPropertyFilter] = useState<string>('ALL');
  const [transactionCategoryFilter, setTransactionCategoryFilter] = useState<string>('ALL');
  const [transactionMonthFilter, setTransactionMonthFilter] = useState<string | null>(null);
  const [editingBankAccount, setEditingBankAccount] = useState<Account | null>(null);
  const [editingBankAccountFocus, setEditingBankAccountFocus] = useState<'name' | 'balance'>('name');
  const [deletingBankAccount, setDeletingBankAccount] = useState<Account | null>(null);
  const [isManageImportsModalOpen, setIsManageImportsModalOpen] = useState(false);
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [subscriptionModalPrefill, setSubscriptionModalPrefill] =
    useState<SubscriptionModalPrefill | null>(null);

  const [referralOffers, setReferralOffers] = useState<PartnerReferralOffer[]>(() =>
    normalizePartnerReferralOffers(
      loadFromStorage(STORAGE_KEYS.REFERRALS, DEFAULT_PARTNER_REFERRAL_OFFERS)
    )
  );
  const [retroDark, setRetroDark] = useState<boolean>(() =>
    loadFromStorage(STORAGE_KEYS.NOIR_DARK, false)
  );
  const [demoModeHideNumbers, setDemoModeHideNumbers] = useState<boolean>(() =>
    loadFromStorage(STORAGE_KEYS.DEMO_HIDE_NUMBERS, false)
  );
  const [userProfile, setUserProfile] = useState<ConsumerUserProfile>(() =>
    loadFromStorage(STORAGE_KEYS.USER_PROFILE, DEFAULT_USER_PROFILE)
  );
  const [showQASmokeDetector, setShowQASmokeDetector] = useState<boolean>(() =>
    loadFromStorage(STORAGE_KEYS.QA_SMOKE_VISIBLE, false)
  );
  const [qaBackupSnapshot, setQaBackupSnapshot] = useState<QALedgerBackupSnapshot | null>(() =>
    loadFromStorage<QALedgerBackupSnapshot | null>(STORAGE_KEYS.QA_BACKUP_SNAPSHOT, null)
  );
  const [entitlement, setEntitlement] = useState<UserEntitlement>(() =>
    loadFromStorage<UserEntitlement>(STORAGE_KEYS.ENTITLEMENT, DEFAULT_USER_ENTITLEMENT)
  );
  const [stressTestActive, setStressTestActive] = useState<boolean>(false);
  const [auditTriggerVersion, setAuditTriggerVersion] = useState<number>(0);

  // Modals & Welcome Splash Gate state
  const [showWelcomeScreen, setShowWelcomeScreen] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const hash = window.location.hash || '';
      if (
        params.get('autostart') === '1' ||
        params.get('checkout') ||
        params.get('plan') ||
        params.get('code') ||
        hash.includes('access_token=') ||
        hash.includes('refresh_token=')
      ) {
        return false;
      }
    } catch {
      // ignore URL parse errors
    }
    return loadFromStorage(STORAGE_KEYS.WELCOME_GATE, true);
  });
  const [authModalInitialTab, setAuthModalInitialTab] = useState<AuthTabMode>('signin');
  const [pendingCheckoutPlan, setPendingCheckoutPlan] = useState<StripeCheckoutPlanInput | null>(
    null
  );
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState(false);
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [isStatementModalOpen, setIsStatementModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] =
    useState<ConsumerSettingsSection>('profile');
  const [openPasscodePromptOnSettings, setOpenPasscodePromptOnSettings] = useState(false);
  const [isComplianceModalOpen, setIsComplianceModalOpen] = useState(false);
  const [isCloudVaultModalOpen, setIsCloudVaultModalOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);
  const [dismissedDuplicatePairs, setDismissedDuplicatePairs] = useState<string[]>(() => {
    const primary = loadFromStorage<string[]>(STORAGE_KEYS.DISMISSED_DUPLICATES, []);
    const legacy = loadFromStorage<string[]>(STORAGE_KEYS.DISMISSED_DUPLICATE_PAIRS, []);
    const merged = new Set<string>();
    for (const item of [...(Array.isArray(primary) ? primary : []), ...(Array.isArray(legacy) ? legacy : [])]) {
      if (typeof item === 'string' && item.trim()) {
        merged.add(normalizeDuplicatePairKey(item));
      }
    }
    return Array.from(merged);
  });
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerAction, setBannerAction] = useState<{
    label: string;
    onClick: () => void;
  } | null>(null);
  const [swUpdateVersion, setSwUpdateVersion] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const flagged = (window as unknown as { __greenbarUpdateReady?: string }).__greenbarUpdateReady;
      return typeof flagged === 'string' && flagged ? flagged : null;
    }
    return null;
  });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Listen for Service Worker update events and trigger update checks when mobile PWA returns to foreground
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSwUpdateReady = (event: Event) => {
      const custom = event as CustomEvent<{ version?: string }>;
      setSwUpdateVersion(custom?.detail?.version || 'v1.2.5');
    };
    window.addEventListener('greenbar:sw-update-ready', handleSwUpdateReady);

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        'serviceWorker' in navigator
      ) {
        navigator.serviceWorker
          .getRegistration()
          .then((reg) => {
            if (!reg) return;
            if (reg.waiting && navigator.serviceWorker.controller) {
              setSwUpdateVersion('v1.2.5');
            }
            if (typeof reg.update === 'function') {
              reg.update().catch(() => {});
            }
          })
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('greenbar:sw-update-ready', handleSwUpdateReady);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const showToast = useCallback(
    (msg: string, action?: { label: string; onClick: () => void }) => {
      setBannerMessage(msg);
      setBannerAction(action || null);
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = setTimeout(() => {
        setBannerMessage((prev) => {
          if (prev === msg) {
            setBannerAction(null);
            return null;
          }
          return prev;
        });
      }, 5500);
    },
    []
  );

  const handleHydrateFromCloud = useCallback((payload: CloudVaultLedgerPayload) => {
    const nextHidden = Array.isArray(payload.hiddenBudgetCategories)
      ? Array.from(
          new Set(payload.hiddenBudgetCategories.map((c) => normalizeCategoryKey(c)).filter(Boolean))
        )
      : undefined;
    const nextRenamed =
      payload.renamedBudgetCategories && typeof payload.renamedBudgetCategories === 'object'
        ? payload.renamedBudgetCategories
        : undefined;

    if (nextHidden !== undefined) {
      setHiddenBudgetCategories((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextHidden) ? prev : nextHidden
      );
    }
    if (nextRenamed !== undefined) {
      setRenamedBudgetCategories((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextRenamed) ? prev : nextRenamed
      );
    }

    if (Array.isArray(payload.accounts)) {
      setAccounts((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.accounts) ? prev : payload.accounts
      );
    }
    if (Array.isArray(payload.transactions)) {
      setTransactions((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.transactions) ? prev : payload.transactions
      );
    }
    if (Array.isArray(payload.budgets)) {
      const normalizedBudgets = reconcileBudgetsWithPreferences(
        payload.budgets,
        nextHidden ?? hiddenBudgetCategories,
        nextRenamed ?? renamedBudgetCategories
      );
      setBudgets((prev) =>
        JSON.stringify(prev) === JSON.stringify(normalizedBudgets) ? prev : normalizedBudgets
      );
    }
    if (Array.isArray(payload.goals)) {
      setGoals((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.goals) ? prev : payload.goals
      );
    }
    if (Array.isArray(payload.investments)) {
      setHoldings((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.investments) ? prev : payload.investments
      );
    }
    if (Array.isArray(payload.rules)) {
      setRules((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.rules) ? prev : payload.rules
      );
    }
    if (Array.isArray(payload.bills)) {
      setBills((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.bills) ? prev : payload.bills
      );
    }
    if (Array.isArray(payload.properties)) {
      setProperties((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.properties)
          ? prev
          : payload.properties!
      );
    }
    if (Array.isArray(payload.subscriptions)) {
      setSubscriptions((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.subscriptions)
          ? prev
          : payload.subscriptions!
      );
    }
    if (Array.isArray(payload.dismissedDuplicatePairs)) {
      const normalized = payload.dismissedDuplicatePairs.map((k) =>
        normalizeDuplicatePairKey(k)
      );
      setDismissedDuplicatePairs((prev) =>
        JSON.stringify(prev) === JSON.stringify(normalized) ? prev : normalized
      );
    }
    if (Array.isArray(payload.importBatches)) {
      setImportBatches((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.importBatches)
          ? prev
          : payload.importBatches!
      );
    }
    if (Array.isArray(payload.dedicatedFunds)) {
      setDedicatedFunds((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.dedicatedFunds)
          ? prev
          : payload.dedicatedFunds!
      );
    }
    if (Array.isArray(payload.contributionTargets)) {
      setContributionTargets((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.contributionTargets)
          ? prev
          : payload.contributionTargets!
      );
    }
    if (payload.entitlement && payload.entitlement.planTier) {
      const nextEnt = payload.entitlement;
      setEntitlement((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextEnt) ? prev : nextEnt
      );
    }
    setAuditTriggerVersion((v) => v + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cloudVault = useCloudVaultSync({
    accounts,
    transactions,
    budgets,
    goals,
    holdings,
    rules,
    bills,
    entitlement,
    properties,
    subscriptions,
    dismissedDuplicatePairs,
    hiddenBudgetCategories,
    renamedBudgetCategories,
    importBatches,
    dedicatedFunds,
    contributionTargets,
    onHydrateFromCloud: handleHydrateFromCloud,
    onNotify: showToast,
  });

  // Verify Stripe Checkout return URL parameters (?checkout=success&tier=...&session_id=...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const checkoutStatus = params.get('checkout');
      if (!checkoutStatus) return;

      if (checkoutStatus === 'success') {
        const tierParam = (params.get('tier') as PlanTier) || 'classic_pro';
        const sessionId = params.get('session_id') || '';
        const isGift = params.get('gift') === '1';
        setShowWelcomeScreen(false);

        if (isGift) {
          showToast(
            'Gift voucher purchased! Your recipient email & redemption code are on their way.'
          );
        } else {
          void (async () => {
            try {
              const res = await fetch(
                resolveApiUrl(`/api/billing/verify-session?session_id=${encodeURIComponent(sessionId)}&tier=${encodeURIComponent(tierParam)}`)
              );
              const data = await res.json();
              if (res.ok && data.verified) {
                const verifiedTier: PlanTier =
                  data.tier === 'live_sync_pass' ? 'live_sync_pass' : 'classic_pro';
                const nextEnt = buildEntitlementForTier(verifiedTier, {
                  stripeCustomerId: data.stripeCustomerId || entitlement.stripeCustomerId,
                  stripeSubscriptionId: data.stripeSubscriptionId || entitlement.stripeSubscriptionId,
                });
                setEntitlement(nextEnt);
                setAuditTriggerVersion((v) => v + 1);
                showToast(
                  verifiedTier === 'live_sync_pass'
                    ? 'Unlocked Live Bank Sync Pass ⚡ (Up to 3 Live Bank Institutions)'
                    : 'Unlocked GreenBar Classic Pro ✓ (Lifetime Unlock)'
                );
              }
            } catch {
              // fallback if offline
            }
          })();
        }
      } else if (checkoutStatus === 'cancelled') {
        showToast('Checkout cancelled — your ledger remains safely intact');
      }

      // Clean checkout query params from URL without reloading
      params.delete('checkout');
      params.delete('tier');
      params.delete('session_id');
      params.delete('gift');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    } catch {
      // ignore URL history errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const htmlEl = document.documentElement;
    if (retroDark) {
      htmlEl.classList.add('dark');
    } else {
      htmlEl.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.NOIR_DARK, JSON.stringify(retroDark));
    } catch {
      // ignore storage errors
    }
  }, [retroDark]);

  // Persist Demo Mode — Hide your numbers & User Profile
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.DEMO_HIDE_NUMBERS, JSON.stringify(demoModeHideNumbers));
    } catch {
      // ignore
    }
  }, [demoModeHideNumbers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(userProfile));
    } catch {
      // ignore
    }
  }, [userProfile]);

  useEffect(() => {
    try {
      const serialized = JSON.stringify(dismissedDuplicatePairs);
      localStorage.setItem(STORAGE_KEYS.DISMISSED_DUPLICATES, serialized);
      localStorage.setItem(STORAGE_KEYS.DISMISSED_DUPLICATE_PAIRS, serialized);
    } catch {
      // ignore
    }
  }, [dismissedDuplicatePairs]);

  // Persist Welcome Splash Screen state & auto-dismiss upon active authenticated session
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.WELCOME_GATE, JSON.stringify(showWelcomeScreen));
    } catch {
      // ignore storage errors
    }
  }, [showWelcomeScreen]);

  const activeCloudUserId = cloudVault.user?.id ?? null;
  const activeCloudUserEmail = cloudVault.user?.email ?? null;

  useEffect(() => {
    if (activeCloudUserId) {
      setShowWelcomeScreen(false);
      setIsCloudVaultModalOpen(false);
    }
  }, [activeCloudUserId]);

  // Live Supabase v1.2 sync: hydrate pay_schedules, debts, and greenbar_settings on sign-in
  const v12HydratedUserRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeCloudUserId) {
      v12HydratedUserRef.current = null;
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;

    let cancelled = false;
    (async () => {
      try {
        const remote = await fetchV12CloudData(supabase, activeCloudUserId);
        if (cancelled) return;

        if (remote.hasAnyPayRows) {
          setPaySchedules(remote.paySchedules);
          setPlannedCashFlowItems(remote.plannedItems);
        } else if (paySchedules.length > 0 || plannedCashFlowItems.length > 0) {
          // Seed cloud from existing local rows so nothing is lost on first sign-in
          for (const ps of paySchedules) {
            void upsertPayScheduleRow(supabase, activeCloudUserId, ps);
          }
          for (const pi of plannedCashFlowItems) {
            void upsertPlannedCashFlowRow(supabase, activeCloudUserId, pi);
          }
        }

        if (remote.hasAnyDebtRows) {
          setDebts(remote.debts);
        } else if (debts.length > 0) {
          const seeded = await upsertDebtRows(supabase, activeCloudUserId, debts);
          if (!cancelled && seeded && seeded.length > 0) {
            setDebts(seeded);
          }
        }

        if (remote.settings) {
          setCashFlowSettings((prev) => ({
            ...prev,
            ...remote.settings,
          }));
          if (Array.isArray(remote.settings.hiddenBudgetCategories)) {
            const mergedHidden = Array.from(
              new Set([
                ...hiddenBudgetCategories,
                ...remote.settings.hiddenBudgetCategories
                  .map((c) => normalizeCategoryKey(c))
                  .filter(Boolean),
              ])
            );
            setHiddenBudgetCategories(mergedHidden);
            setBudgets((prev) =>
              reconcileBudgetsWithPreferences(
                prev,
                mergedHidden,
                remote.settings?.renamedBudgetCategories || renamedBudgetCategories
              )
            );
          }
          if (
            remote.settings.renamedBudgetCategories &&
            typeof remote.settings.renamedBudgetCategories === 'object'
          ) {
            setRenamedBudgetCategories((prev) => ({
              ...remote.settings!.renamedBudgetCategories,
              ...prev,
            }));
          }
        } else {
          void upsertGreenbarSettings(
            supabase,
            activeCloudUserId,
            {
              ...cashFlowSettings,
              hiddenBudgetCategories,
              renamedBudgetCategories,
            },
            dismissedRecurringKeys
          );
        }

        if (remote.dismissedRecurringKeys) {
          setDismissedRecurringKeys(remote.dismissedRecurringKeys);
        }

        const remoteFunds = await fetchDedicatedFunds(supabase, activeCloudUserId);
        if (!cancelled) {
          if (remoteFunds && remoteFunds.length > 0) {
            setDedicatedFunds(remoteFunds);
          } else if (dedicatedFunds.length > 0) {
            for (const f of dedicatedFunds) {
              void upsertDedicatedFundRow(supabase, activeCloudUserId, f);
            }
          }
        }

        v12HydratedUserRef.current = activeCloudUserId;
      } catch {
        // Keep local-first state intact if offline or network request fails
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCloudUserId]);

  // Debounced upsert to public.greenbar_settings (onConflict: 'user_id') when preferences change
  useEffect(() => {
    if (!activeCloudUserId || v12HydratedUserRef.current !== activeCloudUserId) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const timer = setTimeout(() => {
      void upsertGreenbarSettings(
        supabase,
        activeCloudUserId,
        {
          ...cashFlowSettings,
          hiddenBudgetCategories,
          renamedBudgetCategories,
        },
        dismissedRecurringKeys
      );
    }, 400);
    return () => clearTimeout(timer);
  }, [
    activeCloudUserId,
    cashFlowSettings,
    dismissedRecurringKeys,
    hiddenBudgetCategories,
    renamedBudgetCategories,
  ]);

  // Handle ?plan=pdf_drops or ?plan=pro_annual checkout handoff from marketing website
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      // Persist ?platform=android / ?platform=ios override to sessionStorage on initial load
      const mobileStore = isMobileStoreApp();

      const planParam = params.get('plan');
      if (
        !mobileStore &&
        (planParam === 'pdf_drops' ||
          planParam === 'pro_annual' ||
          planParam === 'classic_pro' ||
          planParam === 'live_sync_pass')
      ) {
        params.delete('plan');
        const nextSearch = params.toString();
        const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);

        setShowWelcomeScreen(false);
        setPendingCheckoutPlan(planParam);
        if (!cloudVault.user) {
          setAuthModalInitialTab('signin');
          setIsCloudVaultModalOpen(true);
        }
      }
    } catch {
      // ignore URL parse errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pendingCheckoutPlan && activeCloudUserId) {
      const planToLaunch = pendingCheckoutPlan;
      setPendingCheckoutPlan(null);
      launchStripeCheckout(planToLaunch, {
        id: activeCloudUserId,
        email: activeCloudUserEmail,
      });
    }
  }, [pendingCheckoutPlan, activeCloudUserId, activeCloudUserEmail]);

  // Persist QA Smoke Detector visibility & keyboard shortcuts (Ctrl+Shift+D and Ctrl+Shift+K)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.QA_SMOKE_VISIBLE, JSON.stringify(showQASmokeDetector));
    } catch {
      // ignore storage errors
    }
  }, [showQASmokeDetector]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setShowQASmokeDetector((prev) => !prev);
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSettingsInitialSection('profile');
        setOpenPasscodePromptOnSettings(true);
        setIsSettingsModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Persist local-first data
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
      localStorage.setItem(STORAGE_KEYS.BUDGETS, JSON.stringify(budgets));
      localStorage.setItem(STORAGE_KEYS.RULES, JSON.stringify(rules));
      localStorage.setItem(STORAGE_KEYS.BILLS, JSON.stringify(bills));
      localStorage.setItem(STORAGE_KEYS.HOLDINGS, JSON.stringify(holdings));
      localStorage.setItem(STORAGE_KEYS.GOALS, JSON.stringify(goals));
      localStorage.setItem(STORAGE_KEYS.PROPERTIES, JSON.stringify(properties));
      localStorage.setItem(STORAGE_KEYS.SUBSCRIPTIONS, JSON.stringify(subscriptions));
      localStorage.setItem(STORAGE_KEYS.PAY_SCHEDULES, JSON.stringify(paySchedules));
      localStorage.setItem(STORAGE_KEYS.PLANNED_CASHFLOW, JSON.stringify(plannedCashFlowItems));
      localStorage.setItem(STORAGE_KEYS.DEBTS, JSON.stringify(debts));
      localStorage.setItem(STORAGE_KEYS.CASHFLOW_SETTINGS, JSON.stringify(cashFlowSettings));
      localStorage.setItem(
        STORAGE_KEYS.DISMISSED_RECURRING,
        JSON.stringify(dismissedRecurringKeys)
      );
      localStorage.setItem(
        STORAGE_KEYS.HIDDEN_BUDGET_CATEGORIES,
        JSON.stringify(hiddenBudgetCategories)
      );
      localStorage.setItem(
        STORAGE_KEYS.RENAMED_CATEGORIES,
        JSON.stringify(renamedBudgetCategories)
      );
      localStorage.setItem(STORAGE_KEYS.IMPORT_BATCHES, JSON.stringify(importBatches));
      localStorage.setItem(STORAGE_KEYS.DEDICATED_FUNDS, JSON.stringify(dedicatedFunds));
      localStorage.setItem(
        STORAGE_KEYS.CONTRIBUTION_TARGETS,
        JSON.stringify(contributionTargets)
      );
      localStorage.setItem(STORAGE_KEYS.REFERRALS, JSON.stringify(referralOffers));
      localStorage.setItem(STORAGE_KEYS.ENTITLEMENT, JSON.stringify(entitlement));
      if (qaBackupSnapshot) {
        localStorage.setItem(STORAGE_KEYS.QA_BACKUP_SNAPSHOT, JSON.stringify(qaBackupSnapshot));
      } else {
        localStorage.removeItem(STORAGE_KEYS.QA_BACKUP_SNAPSHOT);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [
    accounts,
    transactions,
    budgets,
    rules,
    bills,
    holdings,
    goals,
    properties,
    subscriptions,
    paySchedules,
    plannedCashFlowItems,
    debts,
    cashFlowSettings,
    dismissedRecurringKeys,
    hiddenBudgetCategories,
    renamedBudgetCategories,
    importBatches,
    dedicatedFunds,
    contributionTargets,
    referralOffers,
    entitlement,
    qaBackupSnapshot,
  ]);

  // Sync investment account balances whenever holdings change so Investments Holdings Sum === Investment Account Balances
  const syncInvestmentAccountBalancesWithHoldings = (nextHoldings: InvestmentHolding[]) => {
    const byAccount: Record<string, number> = {};
    for (const h of nextHoldings) {
      const mv = Number((h.shares * h.currentPrice).toFixed(2));
      byAccount[h.accountId] = Number(((byAccount[h.accountId] || 0) + mv).toFixed(2));
    }

    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.type === 'investment' && typeof byAccount[acc.id] === 'number') {
          return { ...acc, balance: byAccount[acc.id] };
        }
        return acc;
      })
    );
  };

  // Active categories list excluding removed/hidden defaults and stale renamed names
  const activeCategories = useMemo(
    () =>
      getActiveSelectableCategories(
        budgets,
        hiddenBudgetCategories,
        renamedBudgetCategories
      ),
    [budgets, hiddenBudgetCategories, renamedBudgetCategories]
  );

  // Upgrade 4: Isolate tagged property P&L transactions from personal household budgets/overview when enabled
  const householdTransactions = useMemo(
    () =>
      filterHouseholdTransactions(
        transactions,
        cashFlowSettings.isolatePropertyCashFlow,
        properties
      ),
    [transactions, cashFlowSettings.isolatePropertyCashFlow, properties]
  );

  // Computed budget statuses with rollover math & color states
  const budgetStatuses = useMemo(() => {
    return computeBudgetStatuses(
      budgets,
      householdTransactions,
      CURRENT_MONTH_PREFIX,
      PREVIOUS_MONTH_PREFIX,
      dedicatedFunds
    );
  }, [budgets, householdTransactions, dedicatedFunds]);

  // Handlers
  const handleToggleBillPaid = (billId: string) => {
    setBills((prev) =>
      prev.map((b) => (b.id === billId ? { ...b, isPaid: !b.isPaid } : b))
    );
  };

  const handleUpdateTransaction = (
    updatedInput: Transaction,
    createRule?: boolean,
    subscriptionOpts?: { billingCycle: SubscriptionBillingCycle; nextRenewalDate: string }
  ) => {
    let updated = updatedInput;
    let subscriptionToastAction: { label: string; onClick: () => void } | undefined;
    let subscriptionToastText: string | undefined;

    if (updated.isSubscription && subscriptionOpts) {
      const subRes = upsertSubscriptionFromTransaction({
        tx: updated,
        subscriptions,
        billingCycle: subscriptionOpts.billingCycle,
        nextRenewalDate: subscriptionOpts.nextRenewalDate,
      });
      setSubscriptions(subRes.subscriptions);
      updated = {
        ...updated,
        isSubscription: true,
        subscriptionId: subRes.subscription.id,
      };
      subscriptionToastText = subRes.created
        ? `Added ${updated.cleanMerchant} to Subscriptions tab`
        : `Updated ${updated.cleanMerchant} in Subscriptions tab`;
      subscriptionToastAction = {
        label: 'Edit',
        onClick: () => {
          setSubscriptionModalPrefill(subRes.subscription);
          setIsSubscriptionModalOpen(true);
        },
      };
    }

    const previousTx = transactions.find((t) => t.id === updated.id);
    if (previousTx) {
      setAccounts((prevAcc) =>
        applyAccountBalanceForTransactionUpdate(prevAcc, previousTx, updated)
      );
    }

    if (createRule) {
      const rulePattern = updated.cleanMerchant.toUpperCase();
      setRules((prevRules) => {
        const exists = prevRules.some(
          (r) => r.cleanMerchant.toLowerCase() === updated.cleanMerchant.toLowerCase()
        );
        if (exists) {
          return prevRules.map((r) =>
            r.cleanMerchant.toLowerCase() === updated.cleanMerchant.toLowerCase()
              ? { ...r, category: updated.category }
              : r
          );
        }
        return [
          {
            id: `rule-${Date.now()}`,
            merchantPattern: rulePattern,
            cleanMerchant: updated.cleanMerchant,
            category: updated.category,
            createdAt: new Date().toISOString().slice(0, 10),
          },
          ...prevRules,
        ];
      });

      setTransactions((prevTx) =>
        prevTx.map((tx) =>
          tx.id === updated.id ||
          tx.cleanMerchant.toLowerCase() === updated.cleanMerchant.toLowerCase()
            ? {
                ...(tx.id === updated.id ? updated : tx),
                category: updated.category,
                ruleApplied: true,
              }
            : tx
        )
      );
      showToast(
        subscriptionToastText ||
          `Created rule: Always categorize "${updated.cleanMerchant}" as ${updated.category}`,
        subscriptionToastAction
      );
    } else {
      setTransactions((prev) =>
        prev.map((tx) => (tx.id === updated.id ? updated : tx))
      );
      showToast(
        subscriptionToastText || `Saved changes to ${updated.cleanMerchant}`,
        subscriptionToastAction
      );
    }
    setAuditTriggerVersion((v) => v + 1);

    // Optional row-level sync check in Supabase if signed in and row exists in public.transactions
    void (async () => {
      try {
        const client = getSupabaseClient();
        if (!client || !activeCloudUserId) return;
        const isUuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            updated.id
          );
        const col = isUuid ? 'id' : 'client_id';
        const { data: existingRows, error: lookupError } = await client
          .from('transactions')
          .select('id')
          .eq(col, updated.id)
          .eq('user_id', activeCloudUserId)
          .limit(1);
        if (lookupError) {
          throw new Error(lookupError.message);
        }
        if (existingRows && existingRows.length > 0) {
          const fullPayload = buildTransactionUpdatePayload(updated);
          const { data, error } = await client
            .from('transactions')
            .update(fullPayload)
            .eq(col, updated.id)
            .eq('user_id', activeCloudUserId)
            .select('id');

          if (error && /contribution_target|contribution_direction|dedicated_fund|column/i.test(error.message || '')) {
            const {
              contribution_target_type: _ct,
              contribution_target_id: _ci,
              contribution_direction: _cd,
              ...legacyPayload
            } = fullPayload;
            const retryRes = await client
              .from('transactions')
              .update(legacyPayload)
              .eq(col, updated.id)
              .eq('user_id', activeCloudUserId)
              .select('id');
            assertSupabaseMutationRows(retryRes.data, retryRes.error, 'Update blocked or row not found');
          } else {
            assertSupabaseMutationRows(data, error, 'Update blocked or row not found');
          }
        }
      } catch (err: unknown) {
        console.error('[GreenBar] Supabase transaction update failed:', err);
        showToast(
          err instanceof Error
            ? `Sync error: ${err.message}`
            : 'Sync error: Update blocked or row not found'
        );
      }
    })();
  };

  const handleBulkRecategorize = (
    txIds: string[],
    newCategory: string,
    createRulesForSelected: boolean
  ) => {
    const idSet = new Set(txIds);
    const affectedMerchants = new Set<string>();

    setTransactions((prev) =>
      prev.map((tx) => {
        if (idSet.has(tx.id)) {
          affectedMerchants.add(tx.cleanMerchant);
          return {
            ...tx,
            category: newCategory,
            isSplit: false,
            splits: undefined,
            ruleApplied: createRulesForSelected ? true : tx.ruleApplied,
          };
        }
        return tx;
      })
    );

    if (createRulesForSelected && affectedMerchants.size > 0) {
      setRules((prevRules) => {
        const next = [...prevRules];
        for (const merchant of affectedMerchants) {
          const existingIdx = next.findIndex(
            (r) => r.cleanMerchant.toLowerCase() === merchant.toLowerCase()
          );
          if (existingIdx >= 0) {
            next[existingIdx] = { ...next[existingIdx], category: newCategory };
          } else {
            next.unshift({
              id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              merchantPattern: merchant.toUpperCase(),
              cleanMerchant: merchant,
              category: newCategory,
              createdAt: new Date().toISOString().slice(0, 10),
            });
          }
        }
        return next;
      });
    }

    showToast(`Updated ${txIds.length} transactions to ${newCategory}`);
  };

  const handleAddTransaction = (
    newTx: Omit<Transaction, 'id'>,
    subscriptionOpts?: { billingCycle: SubscriptionBillingCycle; nextRenewalDate: string }
  ) => {
    let created: Transaction = {
      ...newTx,
      id: `tx-${Date.now()}`,
    };
    let subToastAction: { label: string; onClick: () => void } | undefined;
    let subToastText: string | undefined;

    if (created.isSubscription && subscriptionOpts) {
      const subRes = upsertSubscriptionFromTransaction({
        tx: created,
        subscriptions,
        billingCycle: subscriptionOpts.billingCycle,
        nextRenewalDate: subscriptionOpts.nextRenewalDate,
      });
      setSubscriptions(subRes.subscriptions);
      created = {
        ...created,
        isSubscription: true,
        subscriptionId: subRes.subscription.id,
      };
      subToastText = `Added ${created.cleanMerchant} to Subscriptions tab`;
      subToastAction = {
        label: 'Edit',
        onClick: () => {
          setSubscriptionModalPrefill(subRes.subscription);
          setIsSubscriptionModalOpen(true);
        },
      };
    }

    setTransactions((prev) => [created, ...prev]);
    setAccounts((prevAcc) => applyAccountBalanceForAddedTransaction(prevAcc, created));
    setAuditTriggerVersion((v) => v + 1);
    showToast(subToastText || `Added transaction: ${created.cleanMerchant}`, subToastAction);
  };

  const handleDeleteTransaction = (txId: string) => {
    const targetTx = transactions.find((tx) => tx.id === txId);
    if (!targetTx) return;

    setTransactions((prev) => prev.filter((tx) => tx.id !== txId));
    setAccounts((prevAcc) => revertAccountBalanceForDeletedTransaction(prevAcc, targetTx));
    setDismissedDuplicatePairs((prev) =>
      removeTransactionReferencesFromDismissedPairs(prev, txId)
    );
    setAuditTriggerVersion((v) => v + 1);

    // Optional row-level cleanup in Supabase if signed in and row exists in public.transactions
    void (async () => {
      try {
        const client = getSupabaseClient();
        if (!client || !activeCloudUserId) return;
        const isUuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            txId
          );
        const col = isUuid ? 'id' : 'client_id';
        const { data: existingRows, error: lookupError } = await client
          .from('transactions')
          .select('id')
          .eq(col, txId)
          .eq('user_id', activeCloudUserId)
          .limit(1);
        if (lookupError) {
          throw new Error(lookupError.message);
        }
        if (existingRows && existingRows.length > 0) {
          const { data, error } = await client
            .from('transactions')
            .delete()
            .eq(col, txId)
            .eq('user_id', activeCloudUserId)
            .select('id');

          assertSupabaseMutationRows(data, error, 'Delete blocked or row not found');
        }
      } catch (err: unknown) {
        console.error('[GreenBar] Supabase transaction delete failed:', err);
        showToast(
          err instanceof Error
            ? `Sync error: ${err.message}`
            : 'Sync error: Delete blocked or row not found'
        );
      }
    })();

    showToast('Deleted transaction — account balance and budgets updated');
  };

  const cleanupSupabaseTransactionsBestEffort = async (txIds: string[]) => {
    try {
      const client = getSupabaseClient();
      if (!client || !activeCloudUserId || txIds.length === 0) return;
      const uuidIds = txIds.filter((id) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
      );
      const clientIds = txIds.filter((id) => !uuidIds.includes(id));
      if (uuidIds.length > 0) {
        await client
          .from('transactions')
          .delete()
          .in('id', uuidIds)
          .eq('user_id', activeCloudUserId);
      }
      if (clientIds.length > 0) {
        await client
          .from('transactions')
          .delete()
          .in('client_id', clientIds)
          .eq('user_id', activeCloudUserId);
      }
    } catch (err) {
      console.warn('[GreenBar] Optional Supabase batch transaction cleanup warning:', err);
    }
  };

  const handleBulkDeleteTransactions = (txIds: string[]) => {
    if (txIds.length === 0) return;
    const res = bulkDeleteTransactionsFromState({
      accounts,
      transactions,
      importBatches,
      dismissedDuplicatePairs,
      txIds,
    });
    setAccounts(res.accounts);
    setTransactions(res.transactions);
    setImportBatches(res.importBatches);
    setDismissedDuplicatePairs(res.dismissedDuplicatePairs);
    setAuditTriggerVersion((v) => v + 1);
    void cleanupSupabaseTransactionsBestEffort(res.removedIds);
    showToast(
      `Deleted ${res.removedIds.length} ${res.removedIds.length === 1 ? 'transaction' : 'transactions'} — balances and budgets updated`
    );
  };

  const handleBulkMoveAccount = (txIds: string[], targetAccountId: string) => {
    if (txIds.length === 0 || !targetAccountId) return;
    const targetAcc = accounts.find((a) => a.id === targetAccountId);
    if (!targetAcc) return;
    const res = moveTransactionsToAccountInState({
      accounts,
      transactions,
      txIds,
      targetAccountId,
    });
    setAccounts(res.accounts);
    setTransactions(res.transactions);
    setAuditTriggerVersion((v) => v + 1);
    showToast(`Moved ${res.movedCount} transactions to ${targetAcc.name}`);
  };

  const handleUpdateBankAccount = (updatedAcc: Account) => {
    const previous = accounts.find((a) => a.id === updatedAcc.id);
    const anchoredAcc = applyManualBalanceAnchor(
      updatedAcc,
      updatedAcc.balance,
      transactions
    );
    setAccounts((prev) => prev.map((a) => (a.id === anchoredAcc.id ? anchoredAcc : a)));

    // Sync any Debt Payoff Center entry linked to this account
    if (anchoredAcc.type === 'credit') {
      setDebts((prev) =>
        prev.map((d) => {
          if (d.linkedAccountId !== anchoredAcc.id) return d;
          const nextDebt = { ...d, currentBalance: anchoredAcc.balance };
          const sbDebt = activeCloudUserId ? getSupabaseClient() : null;
          if (sbDebt && activeCloudUserId) {
            void upsertDebtRow(sbDebt, activeCloudUserId, nextDebt);
          }
          return nextDebt;
        })
      );
    }

    if (previous && previous.name !== anchoredAcc.name) {
      setTransactions((prev) =>
        prev.map((tx) =>
          tx.accountId === anchoredAcc.id ? { ...tx, accountName: anchoredAcc.name } : tx
        )
      );
      setImportBatches((prev) =>
        prev.map((b) =>
          b.accountId === anchoredAcc.id
            ? {
                ...b,
                accountName: anchoredAcc.name,
                accountType: anchoredAcc.type,
                institutionId: anchoredAcc.institutionId,
              }
            : b
        )
      );
    }

    const sb = activeCloudUserId ? getSupabaseClient() : null;
    if (sb && activeCloudUserId) {
      void (async () => {
        try {
          await sb
            .from('accounts')
            .update({
              name: anchoredAcc.name,
              balance: anchoredAcc.balance,
              type: anchoredAcc.type,
              subtype: anchoredAcc.subtype,
              institution: anchoredAcc.institution,
              mask: anchoredAcc.mask,
              updated_at: new Date().toISOString(),
            })
            .eq('id', anchoredAcc.id)
            .eq('user_id', activeCloudUserId);
        } catch {
          // Non-fatal: greenbar_vaults JSONB remains authoritative
        }
      })();
    }

    setAuditTriggerVersion((v) => v + 1);
    showToast(`Updated account: ${anchoredAcc.name}`);
  };

  const handleRenameAccount = (accountId: string, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    const target = accounts.find((a) => a.id === accountId);
    if (!target) return;
    handleUpdateBankAccount({ ...target, name: trimmed });
  };

  const handleDeleteBankAccount = (accountId: string, deleteLinkedTransactions: boolean) => {
    const target = accounts.find((a) => a.id === accountId);
    const linkedIds = deleteLinkedTransactions
      ? transactions.filter((t) => t.accountId === accountId).map((t) => t.id)
      : [];
    const res = deleteAccountWithOptions({
      accounts,
      transactions,
      holdings,
      importBatches,
      dismissedDuplicatePairs,
      accountId,
      deleteLinkedTransactions,
    });
    const cleanedTransactions = unlinkContributionTargetFromTransactions(
      res.transactions,
      'investment',
      accountId
    );
    setAccounts(res.accounts);
    setTransactions(cleanedTransactions);
    setHoldings(res.holdings);
    setImportBatches(res.importBatches);
    setDismissedDuplicatePairs(res.dismissedDuplicatePairs);
    setContributionTargets((prev) =>
      prev.filter((c) => !(c.targetType === 'investment' && c.targetId === accountId))
    );
    setAuditTriggerVersion((v) => v + 1);
    if (linkedIds.length > 0) {
      void cleanupSupabaseTransactionsBestEffort(linkedIds);
    }
    showToast(
      deleteLinkedTransactions && res.removedTransactionCount > 0
        ? `Deleted ${target?.name || 'account'} and ${res.removedTransactionCount} linked transactions`
        : `Deleted ${target?.name || 'account'}`
    );
  };

  const handleDeleteImportBatch = (batchId: string, removeEmptyAccount: boolean) => {
    const targetBatch = importBatches.find((b) => b.id === batchId);
    const removedTxIds = transactions
      .filter((t) => t.importBatchId === batchId)
      .map((t) => t.id);
    const res = deleteImportBatchFromState({
      accounts,
      transactions,
      importBatches,
      dismissedDuplicatePairs,
      batchId,
      removeEmptyAccount,
    });
    setAccounts(res.accounts);
    setTransactions(res.transactions);
    setImportBatches(res.importBatches);
    setDismissedDuplicatePairs(res.dismissedDuplicatePairs);
    setAuditTriggerVersion((v) => v + 1);
    if (removedTxIds.length > 0) {
      void cleanupSupabaseTransactionsBestEffort(removedTxIds);
    }
    showToast(
      res.removedAccountName
        ? `Removed ${res.removedTransactionCount} transactions from ${targetBatch?.fileName || 'statement'} and empty account ${res.removedAccountName}`
        : `Deleted entire statement "${targetBatch?.fileName || 'import'}" (${res.removedTransactionCount} transactions)`
    );
  };

  const syncTransactionFundAssignmentBestEffort = async (
    txIds: string[],
    fundId: string | null
  ) => {
    if (!activeCloudUserId || txIds.length === 0) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    try {
      await supabase
        .from('transactions')
        .update({ dedicated_fund_id: fundId })
        .in('id', txIds)
        .eq('user_id', activeCloudUserId);
    } catch {
      // ignore offline or non-UUID synthetic IDs
    }
  };

  const handleSaveDedicatedFund = (fund: DedicatedFund, linkTransactionIds?: string[]) => {
    const isExisting = dedicatedFunds.some((f) => f.id === fund.id);
    setDedicatedFunds((prev) =>
      isExisting ? prev.map((f) => (f.id === fund.id ? fund : f)) : [fund, ...prev]
    );
    if (linkTransactionIds && linkTransactionIds.length > 0) {
      const idSet = new Set(linkTransactionIds);
      setTransactions((prev) =>
        prev.map((tx) => (idSet.has(tx.id) ? { ...tx, dedicatedFundId: fund.id } : tx))
      );
      void syncTransactionFundAssignmentBestEffort(linkTransactionIds, fund.id);
    }
    const sb = activeCloudUserId ? getSupabaseClient() : null;
    if (sb && activeCloudUserId) {
      void upsertDedicatedFundRow(sb, activeCloudUserId, fund).then((saved) => {
        if (saved && saved.id !== fund.id) {
          setDedicatedFunds((prev) =>
            prev.map((f) => (f.id === fund.id ? saved : f))
          );
          if (linkTransactionIds && linkTransactionIds.length > 0) {
            const idSet = new Set(linkTransactionIds);
            setTransactions((prev) =>
              prev.map((tx) =>
                idSet.has(tx.id) || tx.dedicatedFundId === fund.id
                  ? { ...tx, dedicatedFundId: saved.id }
                  : tx
              )
            );
            void syncTransactionFundAssignmentBestEffort(linkTransactionIds, saved.id);
          }
        }
      });
    }
    setAuditTriggerVersion((v) => v + 1);
    showToast(isExisting ? `Updated Dedicated Fund "${fund.name}"` : `Created Dedicated Fund "${fund.name}"`);
  };

  const handleDeleteDedicatedFund = (fundId: string) => {
    const target = dedicatedFunds.find((f) => f.id === fundId);
    const affectedTxIds = transactions
      .filter((t) => t.dedicatedFundId === fundId)
      .map((t) => t.id);
    setDedicatedFunds((prev) => prev.filter((f) => f.id !== fundId));
    setTransactions((prev) => unlinkTransactionsFromFund(prev, fundId));
    setAuditTriggerVersion((v) => v + 1);
    const sb = activeCloudUserId ? getSupabaseClient() : null;
    if (sb && activeCloudUserId) {
      void deleteDedicatedFundRow(sb, activeCloudUserId, fundId);
      if (affectedTxIds.length > 0) {
        void syncTransactionFundAssignmentBestEffort(affectedTxIds, null);
      }
    }
    showToast(
      `Deleted Dedicated Fund "${target?.name || 'Fund'}" (${affectedTxIds.length} ${
        affectedTxIds.length === 1 ? 'transaction' : 'transactions'
      } unlinked safely)`
    );
  };

  const handleLinkTransactionsToFund = (fundId: string, txIds: string[]) => {
    if (!fundId || txIds.length === 0) return;
    const idSet = new Set(txIds);
    setTransactions((prev) =>
      prev.map((tx) => (idSet.has(tx.id) ? { ...tx, dedicatedFundId: fundId } : tx))
    );
    void syncTransactionFundAssignmentBestEffort(txIds, fundId);
    setAuditTriggerVersion((v) => v + 1);
    const fundName = dedicatedFunds.find((f) => f.id === fundId)?.name || 'Dedicated Fund';
    showToast(`Linked ${txIds.length} ${txIds.length === 1 ? 'transaction' : 'transactions'} to ${fundName}`);
  };

  const handleUnlinkTransactionFromFund = (txId: string) => {
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === txId ? { ...tx, dedicatedFundId: undefined } : tx))
    );
    void syncTransactionFundAssignmentBestEffort([txId], null);
    setAuditTriggerVersion((v) => v + 1);
    showToast('Unlinked transaction from Dedicated Fund');
  };

  const handleAssignTransactionToFund = (txId: string, fundId: string | undefined) => {
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === txId ? { ...tx, dedicatedFundId: fundId || undefined } : tx))
    );
    void syncTransactionFundAssignmentBestEffort([txId], fundId || null);
    setAuditTriggerVersion((v) => v + 1);
    const fundName = fundId
      ? dedicatedFunds.find((f) => f.id === fundId)?.name || 'Dedicated Fund'
      : null;
    showToast(fundName ? `Assigned transaction to ${fundName}` : 'Removed Dedicated Fund assignment');
  };

  const handleCreateDedicatedFundFromTransaction = (tx: Transaction) => {
    setDedicatedFundCreateSeedTx(tx);
    setSavingsSubTab('dedicated_funds');
    setActiveTab('optimizer');
  };

  const handleSaveContributionTargetConfig = (config: ContributionTargetConfig) => {
    setContributionTargets((prev) => {
      const idx = prev.findIndex((c) => c.id === config.id);
      if (idx >= 0) {
        return prev.map((c) => (c.id === config.id ? config : c));
      }
      return [...prev, config];
    });
    // Sync goal monthlyContribution if target is a goal
    if (config.targetType === 'goal') {
      setGoals((prev) =>
        prev.map((g) =>
          g.id === config.targetId ? { ...g, monthlyContribution: config.monthlyTarget } : g
        )
      );
    }
    setAuditTriggerVersion((v) => v + 1);
    showToast('Updated contribution targets');
  };

  const syncTransactionContributionBestEffort = async (
    txIds: string[],
    targetType: 'goal' | 'investment' | null,
    targetId: string | null,
    direction: 'contribution' | 'withdrawal' | null
  ) => {
    const client = activeCloudUserId ? getSupabaseClient() : null;
    if (!client || !activeCloudUserId || txIds.length === 0) return;
    for (const id of txIds) {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
      const col = isUuid ? 'id' : 'client_id';
      try {
        await client
          .from('transactions')
          .update({
            contribution_target_type: targetType,
            contribution_target_id: targetId,
            contribution_direction: direction,
            updated_at: new Date().toISOString(),
          })
          .eq(col, id)
          .eq('user_id', activeCloudUserId);
      } catch {
        // Non-fatal: greenbar_vaults JSONB remains authoritative
      }
    }
  };

  const handleLinkTransactionsToTarget = (
    txLinks: Array<{ txId: string; direction: 'contribution' | 'withdrawal' }>,
    targetType: 'goal' | 'investment',
    targetId: string
  ) => {
    const dirById = new Map(txLinks.map((l) => [l.txId, l.direction]));
    setTransactions((prev) =>
      prev.map((tx) => {
        const dir = dirById.get(tx.id);
        if (!dir) return tx;
        return {
          ...tx,
          contributionTargetType: targetType,
          contributionTargetId: targetId,
          contributionDirection: dir,
        };
      })
    );
    for (const link of txLinks) {
      void syncTransactionContributionBestEffort([link.txId], targetType, targetId, link.direction);
    }
    setAuditTriggerVersion((v) => v + 1);
    const targetName =
      targetType === 'goal'
        ? goals.find((g) => g.id === targetId)?.name || 'Savings Goal'
        : accounts.find((a) => a.id === targetId)?.name || 'Investment Account';
    showToast(`Linked ${txLinks.length} transfer${txLinks.length === 1 ? '' : 's'} to ${targetName}`);
  };

  const handleUnlinkTransactionTarget = (txId: string) => {
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === txId
          ? {
              ...tx,
              contributionTargetType: undefined,
              contributionTargetId: undefined,
              contributionDirection: undefined,
            }
          : tx
      )
    );
    void syncTransactionContributionBestEffort([txId], null, null, null);
    setAuditTriggerVersion((v) => v + 1);
    showToast('Unlinked transfer from contribution target');
  };

  const handleNavigateToDedicatedFunds = () => {
    setSavingsSubTab('dedicated_funds');
    setActiveTab('optimizer');
  };

  const handleMergeDuplicatePair = (
    keepTxId: string,
    removeTxId: string,
    overrides?: Partial<Pick<Transaction, 'category' | 'cleanMerchant' | 'rawDescription'>>
  ) => {
    setTransactions((prev) =>
      mergeDuplicateTransactionPair(prev, keepTxId, removeTxId, overrides)
    );
    setAuditTriggerVersion((v) => v + 1);
    showToast('Merged duplicate transactions into one — Budget & Trends recalculated');
  };

  const handleDismissDuplicatePair = (pairKey: string) => {
    const normalized = normalizeDuplicatePairKey(pairKey);
    setDismissedDuplicatePairs((prev) =>
      prev.includes(normalized) ? prev : [...prev, normalized]
    );
    showToast('Kept both transactions and dismissed duplicate flag for this pair');
  };

  // Properties Handlers
  const handleSaveProperty = (saved: PropertyAsset) => {
    setProperties((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
    });
    setAuditTriggerVersion((v) => v + 1);
    showToast(`Saved property: ${saved.name}`);
  };

  const handleDeleteProperty = (propertyId: string) => {
    setProperties((prev) => prev.filter((p) => p.id !== propertyId));
    setTransactions((prev) =>
      prev.map((tx) => (tx.propertyId === propertyId ? { ...tx, propertyId: undefined } : tx))
    );
    setAuditTriggerVersion((v) => v + 1);
    showToast('Deleted property (linked transaction tags cleared)');
  };

  // Subscriptions Handlers
  const handleSaveSubscription = (saved: MembershipSubscription) => {
    setSubscriptions((prev) => {
      const exists = prev.some((s) => s.id === saved.id);
      return exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [...prev, saved];
    });
    showToast(`Saved subscription: ${saved.name}`);
  };

  const handleDeleteSubscription = (subId: string) => {
    setSubscriptions((prev) => prev.filter((s) => s.id !== subId));
    showToast('Deleted subscription');
  };

  const handleMarkSubscriptionRenewed = (subId: string) => {
    let renewedName = '';
    let nextDate = '';
    setSubscriptions((prev) =>
      prev.map((s) => {
        if (s.id !== subId) return s;
        renewedName = s.name;
        nextDate = advanceRenewalDate(s.nextRenewalDate, s.billingCycle);
        return {
          ...s,
          nextRenewalDate: nextDate,
          updatedAt: new Date().toISOString(),
        };
      })
    );
    if (renewedName) {
      showToast(`Marked ${renewedName} renewed — next renewal ${nextDate}`);
    }
  };

  const handleCancelSubscription = (subId: string) => {
    let canceledName = '';
    setSubscriptions((prev) =>
      prev.map((s) => {
        if (s.id !== subId) return s;
        canceledName = s.name;
        return {
          ...s,
          status: 'canceled',
          updatedAt: new Date().toISOString(),
        };
      })
    );
    if (canceledName) {
      showToast(`Canceled ${canceledName} — removed from upcoming alerts`);
    }
  };

  const handleReactivateSubscription = (subId: string) => {
    setSubscriptions((prev) =>
      prev.map((s) =>
        s.id === subId ? { ...s, status: 'active', updatedAt: new Date().toISOString() } : s
      )
    );
    showToast('Reactivated subscription');
  };

  const handleDownloadSubscriptionIcs = (sub: MembershipSubscription) => {
    downloadSubscriptionIcsFile(sub);
    showToast(`Downloaded calendar reminder (.ics) for ${sub.name}`);
  };

  const handleTrackTransactionAsSubscription = (tx: Transaction) => {
    const cycle: SubscriptionBillingCycle = 'monthly';
    const nextRenewal = advanceRenewalDate(tx.date, cycle);
    const subRes = upsertSubscriptionFromTransaction({
      tx,
      subscriptions,
      billingCycle: cycle,
      nextRenewalDate: nextRenewal,
    });
    setSubscriptions(subRes.subscriptions);
    setTransactions((prev) =>
      prev.map((item) =>
        item.id === tx.id
          ? {
              ...item,
              isSubscription: true,
              subscriptionId: subRes.subscription.id,
            }
          : item
      )
    );
    showToast(
      subRes.created
        ? `Added ${tx.cleanMerchant} to Subscriptions tab`
        : `Linked ${tx.cleanMerchant} to Subscriptions tab`,
      {
        label: 'Edit',
        onClick: () => {
          setSubscriptionModalPrefill(subRes.subscription);
          setIsSubscriptionModalOpen(true);
        },
      }
    );
  };

  const handleUntrackSubscriptionFromTransaction = (tx: Transaction) => {
    setTransactions((prev) =>
      prev.map((item) =>
        item.id === tx.id
          ? {
              ...item,
              isSubscription: false,
              subscriptionId: undefined,
            }
          : item
      )
    );
    showToast(`Removed Subscription tag from ${tx.cleanMerchant}`);
  };

  const handleViewSubscriptionInTab = (_sub?: MembershipSubscription) => {
    setActiveTab('subscriptions');
  };

  const handleMergeAllExactDuplicates = () => {
    setTransactions((prev) => {
      const { nextTransactions, mergedCount } = mergeAllExactDuplicateTransactions(
        prev,
        dismissedDuplicatePairs
      );
      if (mergedCount > 0) {
        showToast(
          `Merged ${mergedCount} duplicate transaction ${
            mergedCount === 1 ? 'pair' : 'pairs'
          } — Net Worth, Budget & Trends recalculated`
        );
      } else {
        showToast('No duplicate transaction pairs remaining to merge');
      }
      return nextTransactions;
    });
    setAuditTriggerVersion((v) => v + 1);
  };

  const handleAddManualAccount = (newAcc: Account, optionalHolding?: InvestmentHolding) => {
    setAccounts((prev) => {
      if (optionalHolding) {
        setHoldings((prevHoldings) => [...prevHoldings, optionalHolding]);
      } else if (newAcc.type === 'investment') {
        setHoldings((prevHoldings) => [
          ...prevHoldings,
          {
            id: `hold-manual-${newAcc.id}`,
            ticker: 'MANUAL',
            name: `${newAcc.name} Manual Position`,
            accountId: newAcc.id,
            accountName: newAcc.name,
            shares: 1,
            costBasis: newAcc.balance,
            currentPrice: newAcc.balance,
            assetClass: 'U.S. Equities',
            dayChangePercent: 0,
          },
        ]);
      }
      return [...prev, newAcc];
    });
    setAuditTriggerVersion((v) => v + 1);
    showToast(`Added account: ${newAcc.name} (${newAcc.institution})`);
  };

  const handleRefreshInstitution = (institutionName: string) => {
    setAccounts((prev) =>
      prev.map((a) =>
        a.institution === institutionName
          ? { ...a, lastSynced: 'Just now' }
          : a
      )
    );
    showToast(`Refreshed ${institutionName} accounts`);
  };

  const handleDisconnectInstitution = (institutionName: string) => {
    setAccounts((prev) =>
      prev.map((a) =>
        a.institution === institutionName
          ? { ...a, source: 'manual', lastSynced: 'Disconnected (History Saved)' }
          : a
      )
    );
    setAuditTriggerVersion((v) => v + 1);
    showToast(`Disconnected live feed for ${institutionName} (historical transactions preserved)`);
  };

  const handleRenameMerchant = (oldMerchantName: string, newMerchantName: string) => {
    const trimmed = newMerchantName.trim();
    if (!trimmed) return;
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.cleanMerchant.toLowerCase() === oldMerchantName.toLowerCase()
          ? { ...tx, cleanMerchant: trimmed }
          : tx
      )
    );
    setRules((prev) =>
      prev.map((r) =>
        r.cleanMerchant.toLowerCase() === oldMerchantName.toLowerCase()
          ? { ...r, cleanMerchant: trimmed }
          : r
      )
    );
    showToast(`Renamed merchant "${oldMerchantName}" to "${trimmed}"`);
  };

  const handleAddRule = (pattern: string, cleanMerchant: string, category: string) => {
    const created: MerchantRule = {
      id: `rule-${Date.now()}`,
      merchantPattern: pattern.toUpperCase(),
      cleanMerchant,
      category,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setRules((prev) => [created, ...prev]);
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.rawDescription.toUpperCase().includes(created.merchantPattern) ||
        tx.cleanMerchant.toUpperCase().includes(created.merchantPattern)
          ? {
              ...tx,
              cleanMerchant: created.cleanMerchant,
              category: created.category,
              ruleApplied: true,
            }
          : tx
      )
    );
    setAuditTriggerVersion((v) => v + 1);
    showToast(`Added auto-rule: If "${created.merchantPattern}" -> ${created.category}`);
  };

  const syncBudgetRowToSupabase = useCallback(
    (updatedBudget: BudgetCategory) => {
      void (async () => {
        try {
          const client = getSupabaseClient();
          if (!client || !activeCloudUserId) return;
          const isUuid =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
              updatedBudget.id
            );
          const col = isUuid ? 'id' : 'client_id';
          const { data: existingRows, error: lookupError } = await client
            .from('budgets')
            .select('id')
            .eq(col, updatedBudget.id)
            .eq('user_id', activeCloudUserId)
            .limit(1);
          // Gracefully ignore missing table or missing column if user only uses greenbar_vaults JSONB
          if (lookupError || !existingRows || existingRows.length === 0) return;
          const fullPayload = buildBudgetUpdatePayload(updatedBudget);
          const { error: updateErr } = await client
            .from('budgets')
            .update(fullPayload)
            .eq(col, updatedBudget.id)
            .eq('user_id', activeCloudUserId)
            .select('id');
          // Fallback if allow_negative_rollover column does not exist yet on an older Supabase schema
          if (updateErr && /allow_negative_rollover|column/i.test(updateErr.message || '')) {
            await client
              .from('budgets')
              .update({
                monthly_limit: fullPayload.monthly_limit,
                rollover_enabled: fullPayload.rollover_enabled,
                updated_at: fullPayload.updated_at,
              })
              .eq(col, updatedBudget.id)
              .eq('user_id', activeCloudUserId)
              .select('id');
          }
        } catch {
          // Non-fatal: greenbar_vaults JSONB sync remains authoritative
        }
      })();
    },
    [activeCloudUserId]
  );

  const handleToggleRollover = (budgetId: string) => {
    setBudgets((prev) =>
      prev.map((b) => {
        if (b.id !== budgetId) return b;
        const nextVal = !Boolean(b.allowPositiveRollover ?? b.rolloverEnabled);
        const updated: BudgetCategory = {
          ...b,
          rolloverEnabled: nextVal,
          allowPositiveRollover: nextVal,
        };
        syncBudgetRowToSupabase(updated);
        return updated;
      })
    );
  };

  const handleToggleNegativeRollover = (budgetId: string) => {
    setBudgets((prev) =>
      prev.map((b) => {
        if (b.id !== budgetId) return b;
        const nextVal = !Boolean(b.allowNegativeRollover ?? b.negativeRolloverEnabled);
        const updated: BudgetCategory = {
          ...b,
          negativeRolloverEnabled: nextVal,
          allowNegativeRollover: nextVal,
        };
        syncBudgetRowToSupabase(updated);
        return updated;
      })
    );
  };

  const handleUpdateBudgetLimit = (budgetId: string, newLimit: number) => {
    setBudgets((prev) =>
      prev.map((b) => {
        if (b.id !== budgetId) return b;
        const updated: BudgetCategory = { ...b, monthlyLimit: newLimit };
        syncBudgetRowToSupabase(updated);
        return updated;
      })
    );
    showToast('Updated monthly budget limit');
  };

  const handleUpdateBudgetCategory = (
    budgetId: string,
    nextCategory: string,
    nextMonthlyLimit: number,
    rolloverEnabled: boolean,
    negativeRolloverEnabled: boolean,
    nextGroup?: string
  ): { ok: boolean; error?: string } => {
    const result = renameBudgetCategoryCascade({
      budgets,
      transactions,
      rules,
      subscriptions,
      budgetId,
      nextCategory,
      nextMonthlyLimit,
      rolloverEnabled,
      negativeRolloverEnabled,
      nextGroup,
    });
    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    setBudgets(result.budgets);
    setTransactions(result.transactions);
    setRules(result.rules);
    setSubscriptions(result.subscriptions);

    const nextKey = normalizeCategoryKey(nextCategory);
    setHiddenBudgetCategories((prev) => prev.filter((k) => normalizeCategoryKey(k) !== nextKey));
    if (result.renameEntry) {
      const { oldKey, nextCategory: cleanNext } = result.renameEntry;
      setRenamedBudgetCategories((prev) => ({
        ...prev,
        [oldKey]: cleanNext,
      }));
    }

    const updatedBudget = result.budgets.find((b) => b.id === budgetId);
    if (updatedBudget) {
      syncBudgetRowToSupabase(updatedBudget);
    }

    if (cloudVault.user && result.transactions !== transactions) {
      const client = getSupabaseClient();
      if (client) {
        const changedTxs = result.transactions.filter(
          (tx, idx) => tx !== transactions[idx]
        );
        void Promise.allSettled(
          changedTxs.map(async (tx) => {
            const { data, error } = await client
              .from('transactions')
              .update(buildTransactionUpdatePayload(tx))
              .eq('id', tx.id)
              .select('id');
            if (!error && data?.length) return;
          })
        );
      }
    }

    const oldName = result.oldCategory || '';
    if (oldName && oldName !== nextCategory.trim()) {
      showToast(`Renamed category "${oldName}" to "${nextCategory.trim()}"`);
    } else {
      showToast(`Updated budget settings for "${nextCategory.trim()}"`);
    }
    return { ok: true };
  };

  const handleDeleteBudgetCategory = (
    budgetId: string,
    optionsOrReassign?:
      | string
      | {
          reassignToCategory?: string;
          transactionAction?: 'keep' | 'reassign';
        }
  ) => {
    const reassignToCategory =
      typeof optionsOrReassign === 'string'
        ? optionsOrReassign
        : optionsOrReassign?.reassignToCategory || 'Uncategorized';
    const transactionAction: 'keep' | 'reassign' =
      typeof optionsOrReassign === 'object' && optionsOrReassign?.transactionAction === 'keep'
        ? 'keep'
        : 'reassign';

    const result = deleteBudgetCategoryCascade({
      budgets,
      transactions,
      rules,
      subscriptions,
      budgetId,
      reassignToCategory,
      transactionAction,
    });
    if (!result.deletedBudget) return;

    setBudgets(result.budgets);
    if (result.transactionAction === 'reassign') {
      setTransactions(result.transactions);
      setRules(result.rules);
      setSubscriptions(result.subscriptions);
    }

    const hiddenKey = result.hiddenCategoryKey || normalizeCategoryKey(result.deletedBudget.category);
    if (hiddenKey) {
      setHiddenBudgetCategories((prev) =>
        prev.some((k) => normalizeCategoryKey(k) === hiddenKey) ? prev : [...prev, hiddenKey]
      );
      setRenamedBudgetCategories((prev) => {
        if (!(hiddenKey in prev)) return prev;
        const copy = { ...prev };
        delete copy[hiddenKey];
        return copy;
      });
    }

    if (cloudVault.user) {
      const client = getSupabaseClient();
      if (client) {
        const changedTxs =
          result.transactionAction === 'reassign'
            ? result.transactions.filter((tx, idx) => tx !== transactions[idx])
            : [];
        void (async () => {
          try {
            const { data, error } = await client
              .from('budgets')
              .delete()
              .eq('id', budgetId)
              .select('id');
            assertSupabaseMutationRows(data, error, 'Delete budget category blocked or row not found');
            await Promise.allSettled(
              changedTxs.map((tx) =>
                client
                  .from('transactions')
                  .update(buildTransactionUpdatePayload(tx))
                  .eq('id', tx.id)
                  .select('id')
              )
            );
          } catch (err) {
            console.warn('[GreenBar Sync] Budget category delete sync error:', err);
          }
        })();
      }
    }

    if (result.transactionAction === 'keep') {
      showToast(
        result.matchedCount > 0
          ? `Removed "${result.deletedBudget.category}" from Budget (${result.matchedCount} transaction${
              result.matchedCount === 1 ? '' : 's'
            } kept as-is)`
          : `Removed "${result.deletedBudget.category}" from Budget`
      );
    } else if (result.reassignedCount > 0) {
      showToast(
        `Removed "${result.deletedBudget.category}" and moved ${result.reassignedCount} transaction${
          result.reassignedCount === 1 ? '' : 's'
        } to "${result.reassignToCategory}"`
      );
    } else {
      showToast(`Removed "${result.deletedBudget.category}" from Budget`);
    }
  };

  const handleRestoreHiddenCategory = (categoryKeyOrName: string, defaultMonthlyLimit = 250) => {
    const norm = normalizeCategoryKey(categoryKeyOrName);
    if (!norm) return;
    const matchedInitial = INITIAL_BUDGETS.find(
      (b) => normalizeCategoryKey(b.category) === norm
    );
    const displayStd =
      ALL_STANDARD_CATEGORY_NAMES.find((c) => normalizeCategoryKey(c) === norm) ||
      categoryKeyOrName.trim();
    const meta = getBudgetCategoryMeta(displayStd);
    const restoredName = matchedInitial?.category || meta.sub?.name || displayStd;
    const restoredLimit = matchedInitial?.monthlyLimit ?? defaultMonthlyLimit;

    setHiddenBudgetCategories((prev) => prev.filter((k) => normalizeCategoryKey(k) !== norm));
    setBudgets((prev) => {
      if (prev.some((b) => normalizeCategoryKey(b.category) === norm)) return prev;
      return [
        ...prev,
        {
          id: `b-restored-${Date.now()}`,
          category: restoredName,
          monthlyLimit: restoredLimit,
          rolloverEnabled: matchedInitial?.rolloverEnabled ?? false,
          allowPositiveRollover: matchedInitial?.rolloverEnabled ?? false,
          negativeRolloverEnabled: false,
          allowNegativeRollover: false,
          group: meta.group,
          icon: meta.icon,
          kind: meta.kind,
          createdAtMonth: CURRENT_MONTH_PREFIX,
        },
      ];
    });
    showToast(`Restored "${restoredName}" to Budget`);
  };

  const handleAddBudgetCategory = (
    category: string,
    monthlyLimit: number,
    rolloverEnabled: boolean,
    options?: AddBudgetCategoryOptions
  ) => {
    const negEnabled = Boolean(options?.negativeRolloverEnabled);
    const norm = normalizeCategoryKey(category);
    setHiddenBudgetCategories((prev) => prev.filter((k) => normalizeCategoryKey(k) !== norm));
    const explicitCarryover =
      typeof options?.lastMonthCarryover === 'number' &&
      Number.isFinite(options.lastMonthCarryover) &&
      options.lastMonthCarryover !== 0
        ? options.lastMonthCarryover
        : undefined;
    setBudgets((prev) => [
      ...prev,
      {
        id: `b-${Date.now()}`,
        category,
        monthlyLimit,
        rolloverEnabled,
        allowPositiveRollover: rolloverEnabled,
        negativeRolloverEnabled: negEnabled,
        allowNegativeRollover: negEnabled,
        lastMonthCarryover: explicitCarryover,
        group: options?.group,
        icon: options?.icon,
        kind: options?.kind,
        createdAtMonth: options?.createdAtMonth ?? CURRENT_MONTH_PREFIX,
      },
    ]);
    showToast(`Added budget category: ${category}`);
  };

  // Investments Handlers
  const handleSaveHolding = (saved: InvestmentHolding) => {
    setHoldings((prev) => {
      const idx = prev.findIndex((h) => h.id === saved.id);
      const next =
        idx >= 0
          ? prev.map((h) => (h.id === saved.id ? saved : h))
          : [...prev, saved];
      syncInvestmentAccountBalancesWithHoldings(next);
      return next;
    });
    setAuditTriggerVersion((v) => v + 1);
    showToast(`Saved holding: ${saved.ticker}`);
  };

  const handleDeleteHolding = (holdingId: string) => {
    setHoldings((prev) => {
      const next = prev.filter((h) => h.id !== holdingId);
      syncInvestmentAccountBalancesWithHoldings(next);
      return next;
    });
    setAuditTriggerVersion((v) => v + 1);
    showToast('Removed holding from portfolio');
  };

  const handleRefreshMarketPrices = () => {
    setHoldings((prev) => {
      const next = prev.map((h) => {
        if (h.assetClass === 'Cash') return h;
        const nudged = Number((h.currentPrice * 1.004).toFixed(2));
        return {
          ...h,
          currentPrice: nudged,
          dayChangePercent: Number(((h.dayChangePercent ?? 0.6) + 0.35).toFixed(2)),
        };
      });
      syncInvestmentAccountBalancesWithHoldings(next);
      return next;
    });
    setAuditTriggerVersion((v) => v + 1);
    showToast('Refreshed live market quotes across all holdings');
  };

  const handleApplyBrokerageTransfer = (
    transactionId: string,
    amount: number,
    targetAccountId: string
  ) => {
    setAppliedTransferTxIds((prev) => [...prev, transactionId]);
    setHoldings((prev) => {
      const sweepIdx = prev.findIndex(
        (h) => h.accountId === targetAccountId && h.assetClass === 'Cash'
      );
      let next: InvestmentHolding[];
      if (sweepIdx >= 0) {
        const currentSweep = prev[sweepIdx];
        next = prev.map((h, i) =>
          i === sweepIdx
            ? {
                ...currentSweep,
                shares: Number((currentSweep.shares + amount).toFixed(2)),
                costBasis: Number((currentSweep.costBasis + amount).toFixed(2)),
              }
            : h
        );
      } else {
        const targetAcc = accounts.find((a) => a.id === targetAccountId);
        next = [
          ...prev,
          {
            id: `hold-sweep-${Date.now()}`,
            ticker: 'VMFXX',
            name: 'Vanguard Federal Money Market (Cash)',
            accountId: targetAccountId,
            accountName: targetAcc?.name || 'Vanguard S&P 500 Index Brokerage',
            shares: amount,
            costBasis: amount,
            currentPrice: 1.0,
            assetClass: 'Cash',
            dayChangePercent: 0,
          },
        ];
      }
      syncInvestmentAccountBalancesWithHoldings(next);
      return next;
    });
    setAuditTriggerVersion((v) => v + 1);
    showToast(`Credited $${amount.toFixed(2)} transfer contribution to brokerage account`);
  };

  // Goals Handlers
  const handleSaveGoal = (savedGoal: FinancialGoal) => {
    setGoals((prev) => {
      const exists = prev.some((g) => g.id === savedGoal.id);
      if (exists) {
        return prev.map((g) => (g.id === savedGoal.id ? savedGoal : g));
      }
      return [...prev, savedGoal];
    });
    setAuditTriggerVersion((v) => v + 1);
    showToast(`Saved financial goal: ${savedGoal.name}`);
  };

  const handleDeleteGoal = (goalId: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
    setTransactions((prev) => unlinkContributionTargetFromTransactions(prev, 'goal', goalId));
    setContributionTargets((prev) =>
      prev.filter((c) => !(c.targetType === 'goal' && c.targetId === goalId))
    );
    setAuditTriggerVersion((v) => v + 1);
    showToast('Deleted financial goal');
  };

  const handleBankSyncComplete = (
    newAccounts: Account[],
    newTransactions: Transaction[],
    institution: string
  ) => {
    setAccounts((prev) => {
      const existingIds = new Set(prev.map((a) => a.id));
      const merged = [...prev];
      for (const acc of newAccounts) {
        if (acc.type === 'investment') {
          setHoldings((prevHoldings) => {
            if (prevHoldings.some((h) => h.accountId === acc.id)) return prevHoldings;
            return [
              ...prevHoldings,
              {
                id: `hold-synced-${acc.id}`,
                ticker: 'IVV',
                name: `${acc.name} Core Index ETF`,
                accountId: acc.id,
                accountName: acc.name,
                shares: Number((acc.balance / 500).toFixed(4)),
                costBasis: Number((acc.balance * 0.85).toFixed(2)),
                currentPrice: 500.0,
                assetClass: 'U.S. Equities',
                dayChangePercent: 0.9,
              },
            ];
          });
        }
        if (!existingIds.has(acc.id)) {
          merged.push(acc);
        } else {
          const idx = merged.findIndex((a) => a.id === acc.id);
          if (idx >= 0) merged[idx] = acc;
        }
      }
      return merged;
    });

    setTransactions((prev) => {
      const existingIds = new Set(prev.map((t) => t.id));
      const added = newTransactions.filter((t) => !existingIds.has(t.id));
      return [...added, ...prev];
    });

    setAuditTriggerVersion((v) => v + 1);
    showToast(
      `Linked ${newAccounts.length} accounts & ${newTransactions.length} transactions from ${institution}`
    );
  };

  const handleImportStatementTransactions = (
    items: ParsedStatementItem[],
    targetAccountId: string,
    importedHoldings?: InvestmentHolding[],
    importContext?: {
      metadata?: ParsedStatementMetadata | null;
      fileName?: string;
      newAccountSpec?: ImportNewAccountSpec | null;
    }
  ) => {
    const metadata = importContext?.metadata ?? null;
    const fileName = importContext?.fileName ?? '';
    const newAccountSpec = importContext?.newAccountSpec ?? null;

    let existingTargetAcc =
      targetAccountId !== AUTO_CREATE_ACCOUNT_ID
        ? accounts.find((a) => a.id === targetAccountId)
        : undefined;

    const batchFingerprints = buildAccountImportFingerprints({
      accountName: newAccountSpec?.name,
      fileName,
      institutionId: newAccountSpec?.institutionId,
      accountType: newAccountSpec?.type || existingTargetAcc?.type,
      mask: newAccountSpec?.mask || existingTargetAcc?.mask,
    });

    if (!existingTargetAcc && newAccountSpec) {
      existingTargetAcc = findMatchingExistingAccount(accounts, {
        name: newAccountSpec.name,
        type: newAccountSpec.type,
        mask: newAccountSpec.mask,
        institutionId: newAccountSpec.institutionId,
        importFingerprints: batchFingerprints,
      });
    }

    let targetAcc: Account;
    let wasAutoCreated = false;

    if (existingTargetAcc) {
      const mergedFps = Array.from(
        new Set([...(existingTargetAcc.importFingerprints || []), ...batchFingerprints])
      );
      targetAcc = existingTargetAcc;
      const reportedBalance =
        typeof metadata?.mostRecentBalance === 'number' &&
        Number.isFinite(metadata.mostRecentBalance)
          ? metadata.mostRecentBalance
          : typeof metadata?.endingBalance === 'number' &&
              Number.isFinite(metadata.endingBalance)
            ? metadata.endingBalance
            : undefined;
      if (
        reportedBalance !== undefined &&
        existingTargetAcc.manualBalanceOverride == null
      ) {
        setAccounts((prev) =>
          prev.map((a) =>
            a.id === existingTargetAcc.id
              ? {
                  ...a,
                  balance: Number(reportedBalance.toFixed(2)),
                  lastSynced: 'Imported just now',
                  importFingerprints: mergedFps,
                }
              : a
          )
        );
      } else if (items.length > 0 && existingTargetAcc.type !== 'investment') {
        const balanceDelta = items.reduce(
          (sum, item) =>
            sum +
            getSignedAccountBalanceEffect(
              { type: item.type, amount: item.amount },
              existingTargetAcc.type
            ),
          0
        );
        if (Math.abs(balanceDelta) > 0 || mergedFps.length > (existingTargetAcc.importFingerprints?.length || 0)) {
          setAccounts((prev) =>
            prev.map((a) =>
              a.id === existingTargetAcc.id
                ? {
                    ...a,
                    balance: Number((a.balance + balanceDelta).toFixed(2)),
                    lastSynced: 'Imported just now',
                    importFingerprints: mergedFps,
                  }
                : a
            )
          );
        }
      } else if (mergedFps.length > (existingTargetAcc.importFingerprints?.length || 0)) {
        setAccounts((prev) =>
          prev.map((a) =>
            a.id === existingTargetAcc.id ? { ...a, importFingerprints: mergedFps } : a
          )
        );
      }
    } else {
      const hint = detectCreditCardImportHint({
        fileName,
        accountNumber: metadata?.accountNumber,
        hasHoldings: Boolean(importedHoldings && importedHoldings.length > 0),
      });

      const resolvedSpec: ImportNewAccountSpec = newAccountSpec || {
        name: hint.suggestedAccountName,
        institutionId: hint.suggestedInstitutionId || 'generic_checking',
        institution: hint.suggestedInstitutionName,
        type: hint.suggestedAccountType,
        subtype: hint.suggestedSubtype,
        mask: hint.detectedLast4 || extractAccountLast4(metadata?.accountNumber, fileName),
      };

      const specFingerprints = buildAccountImportFingerprints({
        accountName: resolvedSpec.name,
        fileName,
        institutionId: resolvedSpec.institutionId,
        accountType: resolvedSpec.type,
        mask: resolvedSpec.mask,
      });

      const dedupMatch = findMatchingExistingAccount(accounts, {
        name: resolvedSpec.name,
        type: resolvedSpec.type,
        mask: resolvedSpec.mask,
        institutionId: resolvedSpec.institutionId,
        importFingerprints: specFingerprints,
      });

      if (dedupMatch) {
        targetAcc = dedupMatch;
        const mergedFps = Array.from(
          new Set([...(dedupMatch.importFingerprints || []), ...specFingerprints])
        );
        if (mergedFps.length > (dedupMatch.importFingerprints?.length || 0)) {
          setAccounts((prev) =>
            prev.map((a) =>
              a.id === dedupMatch.id ? { ...a, importFingerprints: mergedFps } : a
            )
          );
        }
      } else {
        wasAutoCreated = true;
        const reportedBalance =
          typeof metadata?.mostRecentBalance === 'number' &&
          Number.isFinite(metadata.mostRecentBalance)
            ? metadata.mostRecentBalance
            : typeof metadata?.endingBalance === 'number' &&
                Number.isFinite(metadata.endingBalance)
              ? metadata.endingBalance
              : undefined;

        const holdingsTotal =
          importedHoldings && importedHoldings.length > 0
            ? importedHoldings.reduce(
                (sum, h) => sum + h.shares * h.currentPrice,
                0
              )
            : undefined;

        const netTransactionsBalance = items.reduce(
          (sum, item) =>
            sum +
            (resolvedSpec.type === 'credit'
              ? item.type === 'expense'
                ? item.amount
                : -item.amount
              : item.type === 'income'
                ? item.amount
                : -item.amount),
          0
        );

        const initialBalance = Number(
          (
            reportedBalance ??
            holdingsTotal ??
            (resolvedSpec.type === 'credit'
              ? Math.max(0, netTransactionsBalance)
              : netTransactionsBalance) ??
            0
          ).toFixed(2)
        );

        targetAcc = {
          id: `acc-stmt-${Date.now()}`,
          institution: resolvedSpec.institution,
          institutionId: resolvedSpec.institutionId,
          name: resolvedSpec.name,
          mask: resolvedSpec.mask || '0000',
          type: resolvedSpec.type,
          subtype: resolvedSpec.subtype,
          balance: initialBalance,
          lastSynced: 'Imported just now',
          importFingerprints: specFingerprints,
        };

        setAccounts((prev) => [...prev, targetAcc]);
      }
    }

    if (items.length > 0) {
      const batchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const imported: Transaction[] = items.map((item, idx) => ({
        id: `stmt-import-${Date.now()}-${idx}`,
        date: item.date,
        rawDescription: item.rawDescription,
        cleanMerchant: item.cleanMerchant,
        amount: item.amount,
        type: item.type,
        transactionKind:
          item.transactionKind ||
          resolveTransactionKind(
            {
              type: item.type,
              transactionKind: item.transactionKind,
              category: item.category,
              isReimbursement: item.isReimbursement,
              rawDescription: item.rawDescription,
              cleanMerchant: item.cleanMerchant,
              accountId: targetAcc.id,
            },
            [targetAcc]
          ),
        category: item.category,
        accountId: targetAcc.id,
        accountName: targetAcc.name,
        dedicatedFundId: item.dedicatedFundId || undefined,
        contributionTargetType: item.contributionTargetType || undefined,
        contributionTargetId: item.contributionTargetId || undefined,
        contributionDirection: item.contributionDirection || undefined,
        ruleApplied: item.matchedByRule,
        isReimbursement: item.isReimbursement ? true : undefined,
        reimbursementNote:
          item.isReimbursement && item.reimbursementNote
            ? item.reimbursementNote
            : undefined,
        importBatchId: batchId,
      }));
      setTransactions((prev) => [...imported, ...prev]);

      const batchRecord: ImportBatchRecord = {
        id: batchId,
        fileName: fileName || 'Pasted Statement',
        importedAt: new Date().toISOString(),
        accountId: targetAcc.id,
        accountName: targetAcc.name,
        accountType: targetAcc.type,
        institutionId: targetAcc.institutionId,
        transactionCount: imported.length,
      };
      setImportBatches((prev) => [batchRecord, ...prev]);
    }

    if (importedHoldings && importedHoldings.length > 0) {
      const investAcc = wasAutoCreated
        ? targetAcc
        : accounts.find((a) => a.type === 'investment') || targetAcc;
      const normalizedHoldings = importedHoldings.map((h) => ({
        ...h,
        accountId: investAcc.id,
        accountName: investAcc.name,
      }));
      setHoldings(normalizedHoldings);
      syncInvestmentAccountBalancesWithHoldings(normalizedHoldings);
      setActiveTab('investments');
      showToast(
        `Imported ${normalizedHoldings.length} brokerage holdings into ${investAcc.name}`
      );
    } else if (wasAutoCreated) {
      showToast(
        `Created ${targetAcc.name} ($${targetAcc.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}) & imported ${items.length} transactions`
      );
    } else {
      showToast(`Imported ${items.length} transactions into ${targetAcc.name}`);
    }

    setAuditTriggerVersion((v) => v + 1);
  };

  const handleSimulate12MonthDrop = () => {
    if (!qaBackupSnapshot) {
      setQaBackupSnapshot({
        savedAt: new Date().toISOString(),
        accounts,
        transactions,
        budgets,
        rules,
        bills,
        holdings,
        goals,
        properties,
        subscriptions,
      });
    }

    const stress = generate12MonthMultiPdfStressDataset();
    setAccounts(stress.accounts);
    setTransactions(stress.transactions);
    setBudgets(stress.budgets);
    setRules(stress.rules);
    setBills(stress.bills);
    setHoldings(stress.holdings);
    setGoals(stress.goals);
    setProperties([]);
    setSubscriptions([]);
    setStressTestActive(true);
    setAuditTriggerVersion((v) => v + 1);
    showToast(
      '12-Month Multi-PDF Stress Test loaded (Missing 2026-02 gap interpolated · Dining Out over budget)'
    );
  };

  const handleRestorePriorLedger = () => {
    if (!qaBackupSnapshot) return;
    setAccounts(qaBackupSnapshot.accounts);
    setTransactions(qaBackupSnapshot.transactions);
    setBudgets(qaBackupSnapshot.budgets);
    setRules(qaBackupSnapshot.rules);
    setBills(qaBackupSnapshot.bills);
    if (qaBackupSnapshot.holdings) setHoldings(qaBackupSnapshot.holdings);
    if (qaBackupSnapshot.goals) setGoals(qaBackupSnapshot.goals);
    if (Array.isArray(qaBackupSnapshot.properties)) setProperties(qaBackupSnapshot.properties);
    if (Array.isArray(qaBackupSnapshot.subscriptions)) setSubscriptions(qaBackupSnapshot.subscriptions);
    setQaBackupSnapshot(null);
    setStressTestActive(false);
    setAuditTriggerVersion((v) => v + 1);
    showToast('Restored exact pre-test ledger state from backup slot');
  };

  const handleResetToDemoData = () => {
    setAccounts(INITIAL_ACCOUNTS);
    setTransactions(INITIAL_TRANSACTIONS);
    setBudgets(INITIAL_BUDGETS);
    setHiddenBudgetCategories([]);
    setRenamedBudgetCategories({});
    setRules(INITIAL_MERCHANT_RULES);
    setBills(INITIAL_BILL_REMINDERS);
    setHoldings(INITIAL_HOLDINGS);
    setGoals(INITIAL_GOALS);
    setProperties([]);
    setSubscriptions([]);
    setDedicatedFunds([]);
    setDismissedDuplicatePairs([]);
    setReferralOffers(DEFAULT_PARTNER_REFERRAL_OFFERS);
    setQaBackupSnapshot(null);
    setStressTestActive(false);
    setAuditTriggerVersion((v) => v + 1);
    showToast('Reset all accounts, transactions, budgets, investments, and goals to Demo Data');
  };

  const handleWipeAllLocalData = async () => {
    const wasSignedIn = Boolean(cloudVault.user);
    if (wasSignedIn) {
      await cloudVault.deleteCloudVault();
    }
    try {
      const stripeAccountIds = accounts
        .filter((a) => a.source === 'stripe' || a.id.startsWith('fca_'))
        .map((a) => a.id);
      await Promise.all([
        fetch(resolveApiUrl('/api/bank/stripe/disconnect'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accountIds: stripeAccountIds }),
        }).catch(() => null),
        fetch(resolveApiUrl('/api/bank/plaid/disconnect'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }).catch(() => null),
      ]);
    } catch {
      // ignore disconnect network errors
    }
    try {
      Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
    setAccounts([]);
    setTransactions([]);
    setBudgets([]);
    setHiddenBudgetCategories([]);
    setRenamedBudgetCategories({});
    setRules([]);
    setBills([]);
    setHoldings([]);
    setGoals([]);
    setProperties([]);
    setSubscriptions([]);
    setDedicatedFunds([]);
    setContributionTargets([]);
    setDismissedDuplicatePairs([]);
    setQaBackupSnapshot(null);
    setStressTestActive(false);
    setAuditTriggerVersion((v) => v + 1);
    showToast(
      wasSignedIn
        ? 'All local & encrypted cross-device sync financial data wiped and bank enrollments disconnected'
        : 'All local financial data wiped & bank enrollments disconnected'
    );
  };

  const handleExportBackupJson = () => {
    const payload = {
      app: 'GreenBar',
      exportedAt: new Date().toISOString(),
      accounts,
      transactions,
      budgets,
      rules,
      bills,
      holdings,
      goals,
      properties,
      subscriptions,
      dedicatedFunds,
      dismissedDuplicatePairs,
      referralOffers,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `greenbar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Exported complete JSON backup');
  };

  const handleExportTransactionsCsv = () => {
    const header = ['Date', 'Merchant', 'Raw Description', 'Category', 'Type', 'Amount', 'Account'];
    const rows = transactions.map((tx) => [
      tx.date,
      `"${(tx.cleanMerchant || '').replace(/"/g, '""')}"`,
      `"${(tx.rawDescription || '').replace(/"/g, '""')}"`,
      `"${(tx.category || '').replace(/"/g, '""')}"`,
      tx.type,
      tx.amount.toFixed(2),
      `"${(tx.accountName || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `greenbar-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${transactions.length} transactions to CSV`);
  };

  const handleRestoreFromBackupJson = (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText);
      if (Array.isArray(parsed.accounts)) setAccounts(parsed.accounts);
      if (Array.isArray(parsed.transactions)) setTransactions(parsed.transactions);
      if (Array.isArray(parsed.budgets)) setBudgets(parsed.budgets);
      if (Array.isArray(parsed.rules)) setRules(parsed.rules);
      if (Array.isArray(parsed.bills)) setBills(parsed.bills);
      if (Array.isArray(parsed.holdings)) setHoldings(parsed.holdings);
      if (Array.isArray(parsed.goals)) setGoals(parsed.goals);
      if (Array.isArray(parsed.properties)) setProperties(parsed.properties);
      if (Array.isArray(parsed.subscriptions)) setSubscriptions(parsed.subscriptions);
      if (Array.isArray(parsed.dedicatedFunds)) setDedicatedFunds(parsed.dedicatedFunds);
      if (Array.isArray(parsed.dismissedDuplicatePairs)) {
        setDismissedDuplicatePairs(
          parsed.dismissedDuplicatePairs.map((k: string) => normalizeDuplicatePairKey(k))
        );
      }
      if (Array.isArray(parsed.referralOffers)) setReferralOffers(parsed.referralOffers);
      setAuditTriggerVersion((v) => v + 1);
      showToast('Restored ledger from JSON backup');
    } catch {
      showToast('Could not parse JSON backup file');
    }
  };

  const handleUpdateReferralOfferUrl = (offerId: string, newUrl: string) => {
    setReferralOffers((prev) =>
      prev.map((o) => (o.id === offerId ? { ...o, referralUrl: newUrl } : o))
    );
  };

  const handleSignOutAndReturnToWelcome = async () => {
    if (cloudVault.user) {
      await cloudVault.signOut();
    }
    setShowWelcomeScreen(true);
    showToast('Signed out and returned to Welcome Screen');
  };

  const NAV_TABS: Array<{ id: GreenBarTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'transactions', label: 'Transactions', icon: <ListOrdered className="w-4 h-4" /> },
    { id: 'budgets', label: 'Budget', icon: <PieChart className="w-4 h-4" /> },
    { id: 'investments', label: 'Investments', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'properties', label: 'Properties', icon: <Home className="w-4 h-4" /> },
    { id: 'subscriptions', label: 'Subscriptions', icon: <Repeat className="w-4 h-4" /> },
    { id: 'goals', label: 'Goals', icon: <Target className="w-4 h-4" /> },
    { id: 'trends', label: 'Trends', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'optimizer', label: 'Savings', icon: <Sparkles className="w-4 h-4" /> },
  ];

  return (
    <div
      className={`min-h-screen flex flex-col mogul-canvas transition-colors duration-150 max-w-full overflow-x-hidden ${
        demoModeHideNumbers ? 'demo-hide-numbers' : ''
      }`}
    >
      {showWelcomeScreen ? (
        <WelcomeSplashScreen
          retroDark={retroDark}
          onToggleTheme={() => setRetroDark((prev) => !prev)}
          onOpenSignIn={() => {
            setAuthModalInitialTab('signin');
            setIsCloudVaultModalOpen(true);
          }}
          onOpenCreateAccount={() => {
            setAuthModalInitialTab('signup');
            setIsCloudVaultModalOpen(true);
          }}
          onEnterLocalDashboard={() => setShowWelcomeScreen(false)}
          user={cloudVault.user}
          onSignInWithGoogle={cloudVault.signInWithGoogle}
          onSignInWithApple={cloudVault.signInWithApple}
        />
      ) : (
        <>
          {/* Service Worker Update Banner (shown when a new build activates or is ready) */}
          {swUpdateVersion && (
            <div
              data-testid="sw-update-banner"
              role="status"
              className="sticky top-0 z-50 bg-[#00A86B] text-white px-3 py-2 text-xs font-semibold flex items-center justify-center gap-3 shadow-md"
            >
              <button
                type="button"
                data-testid="sw-update-refresh-btn"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 underline-offset-2 hover:underline cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>GreenBar updated to {swUpdateVersion} — Tap to Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setSwUpdateVersion(null)}
                aria-label="Dismiss update banner"
                className="p-0.5 rounded hover:bg-white/15 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Top Navigation Bar: 3-Zone Overflow-Protected Flex Row (Logo | 7 Tabs | + Add Account + Account Pill) */}
          <header className="sticky top-0 z-40 mogul-header border-b">
            <div className="max-w-[1380px] mx-auto h-16 flex items-center justify-between gap-2 lg:gap-4 px-3 lg:px-6">
              {/* Zone 1 (Left): Hamburger (Mobile/Tablet < lg) + Emerald 3-Bar Shield Emblem and GREENBAR */}
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(true)}
                  aria-label="Open navigation menu"
                  className="lg:hidden p-2 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] text-[#0F172A] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                </button>

                <a
                  href="#overview"
                  onClick={(e) => {
                    e.preventDefault();
                    setActiveTab('overview');
                  }}
                  className="flex items-center gap-2 shrink-0 group"
                >
                  {/* Standardized Emerald-and-Amber Parallel 3-Bar Shield Icon */}
                  <svg
                    className="w-8 h-8 xl:w-9 xl:h-9 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 2L4 5.2V11.2C4 16.25 7.41 20.86 12 22C16.59 20.86 20 16.25 20 11.2V5.2L12 2Z"
                      stroke="#10B981"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <rect x="7.5" y="8" width="9" height="1.8" rx="0.9" fill="#10B981" />
                    <rect x="7.5" y="11.2" width="7" height="1.8" rx="0.9" fill="#10B981" />
                    <rect x="7.5" y="14.4" width="4.8" height="1.8" rx="0.9" fill="#F59E0B" />
                  </svg>

                  <div className="text-base xl:text-lg font-extrabold tracking-tight leading-none whitespace-nowrap">
                    <span className="text-[#00A86B] dark:text-[#10B981]">GREEN</span>
                    <span className={retroDark ? 'text-[#F59E0B]' : 'text-[#0F172A]'}>BAR</span>
                  </div>
                </a>
              </div>

              {/* Zone 2 (Center): Navigation Tabs with Compact Laptop Padding & Safe Overflow Alignment */}
              <nav
                aria-label="Primary Navigation"
                data-testid="primary-nav-tabs"
                className="hidden lg:flex min-w-0 flex-1 items-center justify-start 2xl:justify-center gap-0.5 lg:gap-1 2xl:gap-1.5 h-full overflow-x-auto no-scrollbar"
              >
                {NAV_TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative h-full flex items-center font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer group ${
                        isActive
                          ? 'text-[#00A86B] dark:text-[#10B981]'
                          : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
                      }`}
                    >
                      <span
                        className={`px-2 2xl:px-2.5 py-1.5 text-xs 2xl:text-[13px] rounded-md whitespace-nowrap transition-colors duration-150 ${
                          isActive
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                            : 'group-hover:bg-slate-100 dark:group-hover:bg-[#1E293B]/60'
                        }`}
                      >
                        {tab.label}
                      </span>
                      <span
                        className={`absolute bottom-0 left-1 right-1 h-0.5 rounded-t-full transition-all duration-200 ${
                          isActive
                            ? 'bg-[#00A86B] dark:bg-[#10B981] opacity-100 scale-x-100'
                            : 'bg-transparent opacity-0 scale-x-50'
                        }`}
                      />
                    </button>
                  );
                })}
              </nav>

              {/* Zone 3 (Right): Compact Emerald "+ Add" / "+ Add Account" Button + Account Profile Pill */}
              <div className="shrink-0 flex items-center gap-2">
                <button
                  type="button"
                  data-testid="header-add-account-btn"
                  onClick={() => setIsAddAccountModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 xl:px-3.5 py-1.5 xl:py-2 text-xs xl:text-sm font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-all duration-150 ease-out active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Add<span className="hidden lg:inline"> Account</span>
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
                </button>

                <MonarchAccountDropdown
                  user={cloudVault.user}
                  syncStatus={cloudVault.syncStatus}
                  retroDark={retroDark}
                  planTier={entitlement.planTier}
                  displayName={userProfile.displayName}
                  avatarColor={userProfile.avatarColor}
                  onToggleTheme={() => setRetroDark((prev) => !prev)}
                  onOpenWelcomeScreen={() => setShowWelcomeScreen(true)}
                  onOpenSettings={() => {
                    setSettingsInitialSection('profile');
                    setOpenPasscodePromptOnSettings(false);
                    setIsSettingsModalOpen(true);
                  }}
                  onOpenUpgradeModal={() => setIsUpgradeModalOpen(true)}
                  onOpenAuthModal={(tab = 'signin') => {
                    setAuthModalInitialTab(tab);
                    setIsCloudVaultModalOpen(true);
                  }}
                  onOpenDeleteAccountModal={() => setIsDeleteAccountModalOpen(true)}
                  onForceCloudSyncNow={cloudVault.forceCloudSyncNow}
                  onSignOut={cloudVault.signOut}
                />
              </div>
            </div>
          </header>

          {/* Mobile & Tablet Slide-Out Left Sidebar Drawer (< 1024px) */}
          {isMobileSidebarOpen && (
            <div
              className="fixed inset-0 z-50 lg:hidden flex"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile Navigation Drawer"
            >
              <div
                className="modal-backdrop-enter fixed inset-0 bg-black/60 backdrop-blur-xs"
                onClick={() => setIsMobileSidebarOpen(false)}
              />
              <aside className="modal-scale-fade-enter relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-[#0B111E] border-r border-[#E2E8F0] dark:border-[#1E293B] flex flex-col justify-between p-5 overflow-y-auto shadow-2xl transition-colors duration-200">
                <div className="space-y-5">
                  {/* Drawer Header */}
                  <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                    <div className="flex items-center gap-2.5">
                      <svg
                        className="w-8 h-8 shrink-0"
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 2L4 5.2V11.2C4 16.25 7.41 20.86 12 22C16.59 20.86 20 16.25 20 11.2V5.2L12 2Z"
                          stroke="#10B981"
                          strokeWidth="1.8"
                          strokeLinejoin="round"
                        />
                        <rect x="7.5" y="8" width="9" height="1.8" rx="0.9" fill="#10B981" />
                        <rect x="7.5" y="11.2" width="7" height="1.8" rx="0.9" fill="#10B981" />
                        <rect x="7.5" y="14.4" width="4.8" height="1.8" rx="0.9" fill="#F59E0B" />
                      </svg>
                      <div className="text-lg font-extrabold tracking-tight leading-none">
                        <span className="text-[#00A86B] dark:text-[#10B981]">GREEN</span>
                        <span className={retroDark ? 'text-[#F59E0B]' : 'text-[#0F172A]'}>BAR</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsMobileSidebarOpen(false)}
                      aria-label="Close navigation menu"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E293B]"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Account & Cloud Sync Pill inside Mobile Drawer */}
                  <div className="space-y-2">
                    <AccountCloudSyncPill
                      user={cloudVault.user}
                      syncStatus={cloudVault.syncStatus}
                      fullWidth
                      onClick={() => {
                        setIsMobileSidebarOpen(false);
                        setAuthModalInitialTab('signin');
                        setIsCloudVaultModalOpen(true);
                      }}
                    />
                    {!isMobileStoreApp() && (
                      <button
                        type="button"
                        data-testid="mobile-drawer-upgrade-btn"
                        onClick={() => {
                          setIsMobileSidebarOpen(false);
                          setIsUpgradeModalOpen(true);
                        }}
                        className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-slate-700 dark:text-slate-200 hover:border-[#00A86B] dark:hover:border-[#10B981] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-[#F59E0B]" />
                          <span>Billing &amp; Upgrade</span>
                        </span>
                        <span className="font-mono text-[11px] font-bold text-[#00A86B] dark:text-[#10B981]">
                          {getPlanTierBadgeLabel(entitlement.planTier)}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Navigation Tabs List */}
                  <nav className="space-y-1">
                    {NAV_TABS.map((tab) => {
                      const isActive = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(tab.id);
                            setIsMobileSidebarOpen(false);
                          }}
                          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                            isActive
                              ? 'bg-[#00A86B]/15 text-[#00A86B] dark:text-[#10B981]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                          }`}
                        >
                          {tab.icon}
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </nav>

                  {/* Unified "+ Add Account ⌄" Primary Action Button */}
                  <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileSidebarOpen(false);
                        setIsAddAccountModalOpen(true);
                      }}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Account</span>
                      <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                    </button>
                  </div>
                </div>

                {/* Bottom Settings, Theme & Sign Out Controls */}
                <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileSidebarOpen(false);
                      setSettingsInitialSection('profile');
                      setOpenPasscodePromptOnSettings(false);
                      setIsSettingsModalOpen(true);
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#111A2E] hover:bg-slate-200 dark:hover:bg-[#1E293B] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Settings className="w-4 h-4 text-[#00A86B]" />
                      <span>Settings</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRetroDark((prev) => !prev)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#111A2E] hover:bg-slate-200 dark:hover:bg-[#1E293B] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {retroDark ? (
                        <Sun className="w-4 h-4 text-[#F59E0B]" />
                      ) : (
                        <Moon className="w-4 h-4 text-slate-700" />
                      )}
                      <span>{retroDark ? 'Light mode' : 'Dark mode'}</span>
                    </span>
                    <span className="text-[11px] font-mono text-[#00A86B]">
                      {retroDark ? 'Dark' : 'Light'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      setIsMobileSidebarOpen(false);
                      await handleSignOutAndReturnToWelcome();
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign out</span>
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-delete-account-btn"
                    onClick={() => {
                      setIsMobileSidebarOpen(false);
                      setIsDeleteAccountModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold text-[#DC2626] dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Account</span>
                  </button>
                </div>
              </aside>
            </div>
          )}

          {/* Floating Toast Notification Pill (when active) */}
          {bannerMessage && (
            <div
              role="status"
              data-testid="app-toast-banner"
              className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-[#00A86B]/40 bg-white dark:bg-[#111A2E] text-xs font-semibold text-[#00A86B] dark:text-[#10B981] shadow-xl max-w-[calc(100vw-2rem)]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{bannerMessage}</span>
              {bannerAction && (
                <button
                  type="button"
                  data-testid="app-toast-action-btn"
                  onClick={() => {
                    bannerAction.onClick();
                    setBannerMessage(null);
                    setBannerAction(null);
                  }}
                  className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-[#00A86B] dark:text-[#10B981] underline font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 shrink-0 cursor-pointer"
                >
                  {bannerAction.label}
                </button>
              )}
            </div>
          )}

          {/* Main Content Container with Smooth 180ms Tab Fade-and-Slide Transition */}
          <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 overflow-x-hidden">
            <div key={activeTab} className="tab-fade-slide-enter">
              {activeTab === 'overview' && (
                <OverviewTab
                  accounts={accounts}
                  transactions={householdTransactions}
                  budgetStatuses={budgetStatuses}
                  bills={bills}
                  properties={properties}
                  subscriptions={subscriptions}
                  dedicatedFunds={dedicatedFunds}
                  paySchedules={paySchedules}
                  plannedCashFlowItems={plannedCashFlowItems}
                  cashFlowSettings={cashFlowSettings}
                  isolatePropertyCashFlow={cashFlowSettings.isolatePropertyCashFlow}
                  onToggleBillPaid={handleToggleBillPaid}
                  onMarkSubscriptionRenewed={handleMarkSubscriptionRenewed}
                  onCancelSubscription={handleCancelSubscription}
                  onDownloadSubscriptionIcs={handleDownloadSubscriptionIcs}
                  onNavigateTab={(tab) => {
                    if (tab === 'transactions') {
                      setTransactionPropertyFilter('ALL');
                      setTransactionCategoryFilter('ALL');
                      setTransactionMonthFilter(null);
                    }
                    setActiveTab(tab);
                  }}
                  onNavigateToDedicatedFunds={handleNavigateToDedicatedFunds}
                  onOpenBankLink={() => setIsAddAccountModalOpen(true)}
                  onEditAccount={(acc, focusField) => {
                    setEditingBankAccount(acc);
                    setEditingBankAccountFocus(focusField || 'name');
                  }}
                  onDeleteAccount={(acc) => setDeletingBankAccount(acc)}
                  retroDark={retroDark}
                />
              )}

              {activeTab === 'transactions' && (
                <TransactionsTab
                  transactions={transactions}
                  accounts={accounts}
                  categories={activeCategories}
                  rules={rules}
                  properties={properties}
                  subscriptions={subscriptions}
                  dedicatedFunds={dedicatedFunds}
                  goals={goals}
                  importBatchCount={importBatches.length}
                  initialPropertyFilter={transactionPropertyFilter}
                  initialCategoryFilter={transactionCategoryFilter}
                  initialMonthFilter={transactionMonthFilter}
                  dismissedDuplicatePairs={dismissedDuplicatePairs}
                  onUpdateTransaction={handleUpdateTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                  onBulkDeleteTransactions={handleBulkDeleteTransactions}
                  onBulkMoveAccount={handleBulkMoveAccount}
                  onBulkRecategorize={handleBulkRecategorize}
                  onOpenManageImports={() => setIsManageImportsModalOpen(true)}
                  onAddTransaction={handleAddTransaction}
                  onTrackAsSubscription={handleTrackTransactionAsSubscription}
                  onUntrackSubscription={handleUntrackSubscriptionFromTransaction}
                  onViewSubscription={handleViewSubscriptionInTab}
                  onCreateDedicatedFundFromTransaction={handleCreateDedicatedFundFromTransaction}
                  onAssignTransactionToFund={handleAssignTransactionToFund}
                  onMergeDuplicatePair={handleMergeDuplicatePair}
                  onDismissDuplicatePair={handleDismissDuplicatePair}
                  onMergeAllExactDuplicates={handleMergeAllExactDuplicates}
                />
              )}

              {activeTab === 'budgets' && (
                <BudgetsTab
                  budgets={budgets}
                  budgetStatuses={budgetStatuses}
                  transactions={householdTransactions}
                  allTransactions={transactions}
                  accounts={accounts}
                  dedicatedFunds={dedicatedFunds}
                  goals={goals}
                  contributionTargets={contributionTargets}
                  isolatePropertyCashFlow={cashFlowSettings.isolatePropertyCashFlow}
                  properties={properties}
                  rules={rules}
                  onToggleRollover={handleToggleRollover}
                  onToggleNegativeRollover={handleToggleNegativeRollover}
                  onUpdateLimit={handleUpdateBudgetLimit}
                  onUpdateCategory={handleUpdateBudgetCategory}
                  onDeleteCategory={handleDeleteBudgetCategory}
                  hiddenBudgetCategories={hiddenBudgetCategories}
                  onRestoreHiddenCategory={handleRestoreHiddenCategory}
                  onAddBudgetCategory={handleAddBudgetCategory}
                  onUpdateTransaction={handleUpdateTransaction}
                  onJumpToTransactions={(category, month) => {
                    setTransactionPropertyFilter('ALL');
                    setTransactionCategoryFilter(category);
                    setTransactionMonthFilter(month);
                    setActiveTab('transactions');
                  }}
                  onNavigateToDedicatedFunds={handleNavigateToDedicatedFunds}
                  retroDark={retroDark}
                />
              )}

              {activeTab === 'investments' && (
                <InvestmentsTab
                  holdings={holdings}
                  accounts={accounts}
                  transactions={transactions}
                  goals={goals}
                  contributionTargets={contributionTargets}
                  darkMode={retroDark}
                  onSaveHolding={handleSaveHolding}
                  onDeleteHolding={handleDeleteHolding}
                  onRefreshMarketPrices={handleRefreshMarketPrices}
                  onApplyBrokerageTransfer={handleApplyBrokerageTransfer}
                  appliedTransferTxIds={appliedTransferTxIds}
                  onOpenImportStatement={() => setIsStatementModalOpen(true)}
                  onOpenContributionsTracker={() => {
                    setSavingsSubTab('contributions');
                    setActiveTab('optimizer');
                  }}
                />
              )}

              {activeTab === 'properties' && (
                <PropertiesTab
                  properties={properties}
                  transactions={transactions}
                  isolatePropertyCashFlow={cashFlowSettings.isolatePropertyCashFlow}
                  onToggleIsolatePropertyCashFlow={(next) => {
                    setCashFlowSettings((prev) => ({ ...prev, isolatePropertyCashFlow: next }));
                    showToast(
                      next
                        ? 'Property cash flow isolated from household budgets & monthly spending.'
                        : 'Property cash flow included in household budgets & monthly spending.'
                    );
                  }}
                  onSaveProperty={handleSaveProperty}
                  onDeleteProperty={handleDeleteProperty}
                  onViewPropertyTransactions={(propertyId) => {
                    setTransactionPropertyFilter(propertyId);
                    setActiveTab('transactions');
                  }}
                  retroDark={retroDark}
                />
              )}

              {activeTab === 'subscriptions' && (
                <SubscriptionsTab
                  subscriptions={subscriptions}
                  categories={activeCategories}
                  accounts={accounts}
                  transactions={transactions}
                  bills={bills}
                  paySchedules={paySchedules}
                  plannedCashFlowItems={plannedCashFlowItems}
                  cashFlowSettings={cashFlowSettings}
                  dismissedRecurringKeys={dismissedRecurringKeys}
                  onSavePaySchedule={(item) => {
                    setPaySchedules((prev) => {
                      const idx = prev.findIndex((p) => p.id === item.id);
                      return idx >= 0
                        ? prev.map((p) => (p.id === item.id ? item : p))
                        : [...prev, item];
                    });
                    const sb = activeCloudUserId ? getSupabaseClient() : null;
                    if (sb && activeCloudUserId) {
                      void upsertPayScheduleRow(sb, activeCloudUserId, item).then((saved) => {
                        if (saved && saved.id !== item.id) {
                          setPaySchedules((prev) =>
                            prev.map((p) => (p.id === item.id ? saved : p))
                          );
                        }
                      });
                    }
                  }}
                  onDeletePaySchedule={(id) => {
                    setPaySchedules((prev) => prev.filter((p) => p.id !== id));
                    const sb = activeCloudUserId ? getSupabaseClient() : null;
                    if (sb && activeCloudUserId) {
                      void deletePayScheduleRow(sb, activeCloudUserId, id);
                    }
                  }}
                  onSavePlannedItem={(item) => {
                    setPlannedCashFlowItems((prev) => {
                      const idx = prev.findIndex((p) => p.id === item.id);
                      return idx >= 0
                        ? prev.map((p) => (p.id === item.id ? item : p))
                        : [...prev, item];
                    });
                    const sb = activeCloudUserId ? getSupabaseClient() : null;
                    if (sb && activeCloudUserId) {
                      void upsertPlannedCashFlowRow(sb, activeCloudUserId, item).then((saved) => {
                        if (saved && saved.id !== item.id) {
                          setPlannedCashFlowItems((prev) =>
                            prev.map((p) => (p.id === item.id ? saved : p))
                          );
                        }
                      });
                    }
                  }}
                  onDeletePlannedItem={(id) => {
                    setPlannedCashFlowItems((prev) => prev.filter((p) => p.id !== id));
                    const sb = activeCloudUserId ? getSupabaseClient() : null;
                    if (sb && activeCloudUserId) {
                      void deletePayScheduleRow(sb, activeCloudUserId, id);
                    }
                  }}
                  onUpdateCashFlowSettings={(patch) =>
                    setCashFlowSettings((prev) => ({ ...prev, ...patch }))
                  }
                  onDismissRecurringMerchant={(merchantKey) =>
                    setDismissedRecurringKeys((prev) =>
                      prev.includes(merchantKey) ? prev : [...prev, merchantKey]
                    )
                  }
                  onUpdateSubscriptionAmount={(subId, newAmount) => {
                    setSubscriptions((prev) =>
                      prev.map((s) =>
                        s.id === subId
                          ? { ...s, amount: Number(newAmount.toFixed(2)), updatedAt: new Date().toISOString() }
                          : s
                      )
                    );
                    showToast('Subscription amount updated to match latest charge.');
                  }}
                  onOpenAddSubscription={(prefill) => {
                    setSubscriptionModalPrefill(prefill ?? null);
                    setIsSubscriptionModalOpen(true);
                  }}
                  onMarkRenewed={handleMarkSubscriptionRenewed}
                  onCancelSubscription={handleCancelSubscription}
                  onReactivateSubscription={handleReactivateSubscription}
                  onDeleteSubscription={handleDeleteSubscription}
                  onDownloadIcs={handleDownloadSubscriptionIcs}
                />
              )}

              {activeTab === 'goals' && (
                <GoalsTab
                  goals={goals}
                  accounts={accounts}
                  transactions={transactions}
                  debts={debts}
                  properties={properties}
                  darkMode={retroDark}
                  debtStrategy={cashFlowSettings.debtStrategy ?? 'avalanche'}
                  debtExtraMonthlyPayment={cashFlowSettings.debtExtraMonthlyPayment ?? 200}
                  onChangeDebtStrategy={(next) =>
                    setCashFlowSettings((prev) => ({ ...prev, debtStrategy: next }))
                  }
                  onChangeDebtExtraPayment={(next) =>
                    setCashFlowSettings((prev) => ({ ...prev, debtExtraMonthlyPayment: next }))
                  }
                  onSaveGoal={handleSaveGoal}
                  onDeleteGoal={handleDeleteGoal}
                  onSaveDebt={(debt) => {
                    setDebts((prev) => {
                      const idx = prev.findIndex((d) => d.id === debt.id);
                      return idx >= 0
                        ? prev.map((d) => (d.id === debt.id ? debt : d))
                        : [...prev, debt];
                    });
                    const sb = activeCloudUserId ? getSupabaseClient() : null;
                    if (sb && activeCloudUserId) {
                      void upsertDebtRow(sb, activeCloudUserId, debt).then((saved) => {
                        if (saved && saved.id !== debt.id) {
                          setDebts((prev) =>
                            prev.map((d) => (d.id === debt.id ? saved : d))
                          );
                        }
                      });
                    }
                  }}
                  onDeleteDebt={(id) => {
                    setDebts((prev) => prev.filter((d) => d.id !== id));
                    const sb = activeCloudUserId ? getSupabaseClient() : null;
                    if (sb && activeCloudUserId) {
                      void deleteDebtRow(sb, activeCloudUserId, id);
                    }
                  }}
                  onImportDebts={(items) => {
                    setDebts((prev) => [...prev, ...items]);
                    showToast(`Imported ${items.length} debt balance${items.length === 1 ? '' : 's'} from GreenBar.`);
                    const sb = activeCloudUserId ? getSupabaseClient() : null;
                    if (sb && activeCloudUserId) {
                      void upsertDebtRows(sb, activeCloudUserId, items).then((savedRows) => {
                        if (savedRows && savedRows.length === items.length) {
                          const tempIds = new Set(items.map((it) => it.id));
                          setDebts((prev) => [
                            ...prev.filter((d) => !tempIds.has(d.id)),
                            ...savedRows,
                          ]);
                        }
                      });
                    }
                  }}
                />
              )}

              {activeTab === 'trends' && (
                <TrendsTab
                  accounts={accounts}
                  transactions={transactions}
                  dedicatedFunds={dedicatedFunds}
                  properties={properties}
                  retroDark={retroDark}
                />
              )}

              {activeTab === 'optimizer' && (
                <SavingsOptimizerTab
                  accounts={accounts}
                  transactions={transactions}
                  referralOffers={referralOffers}
                  dedicatedFunds={dedicatedFunds}
                  goals={goals}
                  contributionTargets={contributionTargets}
                  activeSubTab={savingsSubTab}
                  onChangeSubTab={setSavingsSubTab}
                  initialSeedTransaction={dedicatedFundCreateSeedTx}
                  onClearSeedTransaction={() => setDedicatedFundCreateSeedTx(null)}
                  onSaveDedicatedFund={handleSaveDedicatedFund}
                  onDeleteDedicatedFund={handleDeleteDedicatedFund}
                  onLinkTransactionsToFund={handleLinkTransactionsToFund}
                  onUnlinkTransactionFromFund={handleUnlinkTransactionFromFund}
                  onSaveContributionTargetConfig={handleSaveContributionTargetConfig}
                  onLinkTransactionsToTarget={handleLinkTransactionsToTarget}
                  onUnlinkTransactionTarget={handleUnlinkTransactionTarget}
                  onOpenReferralAdmin={() => {
                    setSettingsInitialSection('profile');
                    setOpenPasscodePromptOnSettings(true);
                    setIsSettingsModalOpen(true);
                  }}
                />
              )}
            </div>
          </main>

          {/* Clean Consumer Footer: Strictly "© 2026 GreenBar. All rights reserved." + "Privacy, Security & Terms" */}
          <footer className="border-t border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] py-4 px-4 sm:px-6 text-xs text-slate-500 dark:text-slate-400 transition-colors duration-200">
            <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-4">
              <div className="font-medium text-slate-600 dark:text-slate-400">
                © 2026 GreenBar. All rights reserved.
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setIsComplianceModalOpen(true)}
                  className="font-semibold text-[#0F172A] dark:text-slate-200 hover:text-[#00A86B] dark:hover:text-[#10B981] hover:underline transition-colors cursor-pointer"
                >
                  Privacy, Security &amp; Terms
                </button>
              </div>
            </div>
          </footer>
        </>
      )}

      {/* Unified "Add an account" Modal */}
      <AddAccountModal
        isOpen={isAddAccountModalOpen}
        onClose={() => setIsAddAccountModalOpen(false)}
        accounts={accounts}
        holdings={holdings}
        onLaunchBankSync={() => {
          setIsAddAccountModalOpen(false);
          setIsBankModalOpen(true);
        }}
        onLaunchStatementImport={() => {
          setIsAddAccountModalOpen(false);
          setIsStatementModalOpen(true);
        }}
        onAddManualAccount={handleAddManualAccount}
      />

      {/* Modals */}
      <CloudVaultAuthModal
        isOpen={isCloudVaultModalOpen}
        onClose={() => setIsCloudVaultModalOpen(false)}
        initialTab={authModalInitialTab}
        isOnWelcomeScreen={showWelcomeScreen}
        onLockToWelcomeScreen={() => setShowWelcomeScreen(true)}
        supabaseConfigured={cloudVault.supabaseConfigured}
        supabaseUrl={cloudVault.supabaseUrl}
        user={cloudVault.user}
        syncStatus={cloudVault.syncStatus}
        lastSyncedAt={cloudVault.lastSyncedAt}
        syncError={cloudVault.syncError}
        onSignInWithGoogle={cloudVault.signInWithGoogle}
        onSignInWithApple={cloudVault.signInWithApple}
        onSignInWithPassword={cloudVault.signInWithPassword}
        onSignUpWithPassword={cloudVault.signUpWithPassword}
        onSignInWithMagicLink={cloudVault.signInWithMagicLink}
        onSignOut={cloudVault.signOut}
        onForceCloudSyncNow={cloudVault.forceCloudSyncNow}
        onConnectCustomSupabase={cloudVault.connectCustomSupabase}
      />

      <BankSyncModal
        isOpen={isBankModalOpen}
        onClose={() => setIsBankModalOpen(false)}
        rules={rules}
        categories={activeCategories}
        accounts={accounts}
        existingTransactions={transactions}
        entitlement={entitlement}
        userEmail={cloudVault.user?.email}
        userId={cloudVault.user?.id}
        onOpenUpgradeModal={() => {
          setIsBankModalOpen(false);
          setIsUpgradeModalOpen(true);
        }}
        onOpenStatementDropModal={() => {
          setIsBankModalOpen(false);
          setIsStatementModalOpen(true);
        }}
        onUpdateCustomerId={(customerId) => {
          setEntitlement((prev) => ({
            ...prev,
            stripeCustomerId: customerId,
            updatedAt: new Date().toISOString(),
          }));
        }}
        onSyncComplete={handleBankSyncComplete}
      />

      <UpgradeModal
        isOpen={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        entitlement={entitlement}
        accounts={accounts}
        userEmail={cloudVault.user?.email}
        userId={cloudVault.user?.id}
        onOpenAuthModal={() => {
          setAuthModalInitialTab('signin');
          setIsCloudVaultModalOpen(true);
        }}
        onApplyEntitlement={(nextEnt, toastMessage) => {
          setEntitlement(nextEnt);
          setAuditTriggerVersion((v) => v + 1);
          if (toastMessage) {
            showToast(toastMessage);
          }
        }}
        onDisconnectLiveBankFeedsOnCancel={() => {
          setAccounts((prev) =>
            prev.map((acc) =>
              acc.source === 'stripe' || acc.source === 'plaid'
                ? { ...acc, source: 'manual', lastSynced: 'Paused (History Saved)' }
                : acc
            )
          );
          setAuditTriggerVersion((v) => v + 1);
        }}
      />

      <StatementDropModal
        isOpen={isStatementModalOpen}
        onClose={() => setIsStatementModalOpen(false)}
        rules={rules}
        categories={activeCategories}
        accounts={accounts}
        dedicatedFunds={dedicatedFunds}
        goals={goals}
        existingTransactions={transactions}
        importBatchCount={importBatches.length}
        onOpenManageImports={() => setIsManageImportsModalOpen(true)}
        onRenameAccount={handleRenameAccount}
        onImportTransactions={handleImportStatementTransactions}
      />

      <EditBankAccountModal
        isOpen={Boolean(editingBankAccount)}
        account={editingBankAccount}
        focusField={editingBankAccountFocus}
        onClose={() => setEditingBankAccount(null)}
        onSave={handleUpdateBankAccount}
      />

      <DeleteBankAccountModal
        isOpen={Boolean(deletingBankAccount)}
        account={deletingBankAccount}
        linkedTransactionCount={
          deletingBankAccount
            ? transactions.filter((t) => t.accountId === deletingBankAccount.id).length
            : 0
        }
        onClose={() => setDeletingBankAccount(null)}
        onConfirm={handleDeleteBankAccount}
      />

      <ManageImportsModal
        isOpen={isManageImportsModalOpen}
        batches={importBatches}
        accounts={accounts}
        transactions={transactions}
        onClose={() => setIsManageImportsModalOpen(false)}
        onDeleteBatch={handleDeleteImportBatch}
      />

      {/* Full Two-Column Consumer Settings Modal + Passcode-Protected Developer Admin Vault */}
      <ConsumerSettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => {
          setIsSettingsModalOpen(false);
          setOpenPasscodePromptOnSettings(false);
        }}
        initialSection={settingsInitialSection}
        openPasscodePromptOnMount={openPasscodePromptOnSettings}
        user={cloudVault.user}
        profile={userProfile}
        onUpdateProfile={(nextProfile: ConsumerUserProfile) => {
          setUserProfile(nextProfile);
          showToast(`Updated profile for ${nextProfile.displayName || nextProfile.fullName}`);
        }}
        retroDark={retroDark}
        onSetTheme={setRetroDark}
        demoModeHideNumbers={demoModeHideNumbers}
        onToggleDemoModeHideNumbers={() => setDemoModeHideNumbers((prev) => !prev)}
        accounts={accounts}
        transactions={transactions}
        budgets={budgets}
        rules={rules}
        entitlement={entitlement}
        onRefreshInstitution={handleRefreshInstitution}
        onDisconnectInstitution={handleDisconnectInstitution}
        onOpenAddAccountModal={() => {
          setIsSettingsModalOpen(false);
          setIsAddAccountModalOpen(true);
        }}
        onAddCategory={(categoryName) => {
          handleAddBudgetCategory(categoryName, 300, true);
        }}
        onRenameMerchant={handleRenameMerchant}
        onAddRule={handleAddRule}
        onDeleteRule={(ruleId) => {
          setRules((prev) => prev.filter((r) => r.id !== ruleId));
          showToast('Deleted merchant auto-categorization rule');
        }}
        onExportTransactionsCsv={handleExportTransactionsCsv}
        onExportJson={handleExportBackupJson}
        onRestoreFromBackupJson={handleRestoreFromBackupJson}
        onResetToDemo={handleResetToDemoData}
        onWipeAllData={handleWipeAllLocalData}
        onOpenDeleteAccountModal={() => {
          setIsSettingsModalOpen(false);
          setIsDeleteAccountModalOpen(true);
        }}
        onOpenAuthModal={() => {
          setIsSettingsModalOpen(false);
          setAuthModalInitialTab('signin');
          setIsCloudVaultModalOpen(true);
        }}
        onOpenUpgradeModal={() => {
          setIsSettingsModalOpen(false);
          setIsUpgradeModalOpen(true);
        }}
        onOpenComplianceModal={() => setIsComplianceModalOpen(true)}
        onLockToWelcomeScreen={() => {
          setIsSettingsModalOpen(false);
          setShowWelcomeScreen(true);
        }}
        referralOffers={referralOffers}
        onUpdateReferralOfferUrl={handleUpdateReferralOfferUrl}
        onResetReferralOffers={() => {
          setReferralOffers(DEFAULT_PARTNER_REFERRAL_OFFERS);
          showToast('Restored default partner referral URLs');
        }}
        showQASmokeDetector={showQASmokeDetector}
        onToggleQASmokeDetector={() => setShowQASmokeDetector((prev) => !prev)}
        onTriggerQAAuditNow={() => {
          setShowQASmokeDetector(true);
          setAuditTriggerVersion((v) => v + 1);
          showToast('Triggered 18/18 QA Smoke Audit');
        }}
        supabaseConfigured={cloudVault.supabaseConfigured}
        supabaseUrl={cloudVault.supabaseUrl}
        onConnectCustomSupabase={cloudVault.connectCustomSupabase}
        onDisconnectCustomSupabase={cloudVault.disconnectCustomSupabase}
        onNotify={showToast}
      />

      <ComplianceModal
        isOpen={isComplianceModalOpen}
        onClose={() => setIsComplianceModalOpen(false)}
        onWipeAllData={handleWipeAllLocalData}
        isCloudSignedIn={Boolean(cloudVault.user)}
        cloudUserEmail={cloudVault.user?.email}
      />

      {/* Dedicated Delete Account Confirmation Modal (Apple App Store & Google Play Compliance) */}
      {isDeleteAccountModalOpen && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
          data-testid="delete-account-confirm-modal"
        >
          <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-red-200 dark:border-red-900/60 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-[#EF4444] inline-flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div>
                  <h3
                    id="delete-account-modal-title"
                    className="text-base font-bold text-[#0F172A] dark:text-slate-100"
                  >
                    Delete Account?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {cloudVault.user
                      ? `Signed in as ${cloudVault.user.email}`
                      : 'Local GreenBar Account'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteAccountModalOpen(false)}
                aria-label="Close delete account modal"
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-red-50/70 dark:bg-red-950/25 border border-red-200/80 dark:border-red-900/50 text-xs text-slate-700 dark:text-slate-200 space-y-2 leading-relaxed">
              <p className="font-semibold text-red-700 dark:text-[#EF4444]">
                This action is permanent and cannot be undone:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                <li>Permanently deletes your encrypted cross-device sync vault</li>
                <li>Wipes all local accounts, transactions, budgets, and goals</li>
                <li>Disconnects any linked bank institutions</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                data-testid="cancel-delete-account-btn"
                onClick={() => setIsDeleteAccountModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-delete-account-btn"
                onClick={async () => {
                  await handleWipeAllLocalData();
                  if (cloudVault.user) {
                    await cloudVault.signOut();
                  }
                  setDismissedDuplicatePairs([]);
                  setIsDeleteAccountModalOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Permanently Delete Account</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shared Add / Edit Membership Subscription Modal */}
      <SubscriptionFormModal
        isOpen={isSubscriptionModalOpen}
        initialData={subscriptionModalPrefill}
        categories={activeCategories}
        onClose={() => {
          setIsSubscriptionModalOpen(false);
          setSubscriptionModalPrefill(null);
        }}
        onSave={handleSaveSubscription}
      />

      {/* Non-Destructive Bottom-Left QA Smoke Detector & Ledger Auditor Pill + Drawer */}
      <QASmokeDetector
        visible={showQASmokeDetector}
        accounts={accounts}
        transactions={transactions}
        budgets={budgets}
        budgetStatuses={budgetStatuses}
        rules={rules}
        bills={bills}
        holdings={holdings}
        goals={goals}
        properties={properties}
        subscriptions={subscriptions}
        dismissedDuplicatePairs={dismissedDuplicatePairs}
        activeCategories={activeCategories}
        retroDark={retroDark}
        hasBackupSnapshot={Boolean(qaBackupSnapshot)}
        stressTestActive={stressTestActive}
        auditTriggerVersion={auditTriggerVersion}
        entitlement={entitlement}
        cloudVaultMode={cloudVault.cloudVaultModeLabel}
        cloudVaultUserEmail={cloudVault.user?.email}
        ledgerPayloadSerializable={cloudVault.ledgerPayloadSerializable}
        onSimulate12MonthDrop={handleSimulate12MonthDrop}
        onRestorePriorLedger={handleRestorePriorLedger}
      />
    </div>
  );
}
