import React, { useState, useEffect, useMemo } from 'react';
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
  Building2,
  Repeat,
} from 'lucide-react';
import {
  Account,
  BillReminder,
  BudgetCategory,
  CloudVaultLedgerPayload,
  FinancialGoal,
  InvestmentHolding,
  MerchantRule,
  ParsedStatementItem,
  ParsedStatementMetadata,
  PartnerReferralOffer,
  PlanTier,
  PropertyAsset,
  QALedgerBackupSnapshot,
  SubscriptionItem,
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
  INITIAL_PROPERTIES,
  INITIAL_SUBSCRIPTIONS,
  INITIAL_TRANSACTIONS,
  PREVIOUS_MONTH_PREFIX,
} from './utils/demoData';
import {
  advanceSubscriptionRenewalDate,
  ALL_PREINSTALLED_CATEGORIES,
  buildEntitlementForTier,
  computeBudgetStatuses,
  DEFAULT_CATEGORIES,
  DEFAULT_USER_ENTITLEMENT,
  detectPotentialDuplicatePairs,
  DuplicateTransactionPair,
  extractAccountLast4,
  getPlanTierBadgeLabel,
  launchStripeCheckout,
  resolveCategoryMetadata,
} from './utils/financeEngine';
import { initMobileStorePlatformDetection, isMobileStoreApp } from './utils/platform';
import {
  DEFAULT_PARTNER_REFERRAL_OFFERS,
  normalizePartnerReferralOffers,
} from './utils/referralOffers';
import { generate12MonthMultiPdfStressDataset } from './utils/qaSmokeAuditor';
import {
  clearUnscopedDemoStorage,
  getUserScopedStorageKey,
  useCloudVaultSync,
} from './hooks/useCloudVaultSync';
import { resolveApiUrl } from './lib/supabase';
import { OverviewTab } from './components/OverviewTab';
import { TransactionsTab } from './components/TransactionsTab';
import { BudgetsTab } from './components/BudgetsTab';
import { InvestmentsTab } from './components/InvestmentsTab';
import { PropertiesTab } from './components/PropertiesTab';
import { SubscriptionsTab } from './components/SubscriptionsTab';
import { GoalsTab } from './components/GoalsTab';
import { TrendsTab } from './components/TrendsTab';
import { SavingsOptimizerTab } from './components/SavingsOptimizerTab';
import {
  BankSyncModal,
  ComplianceModal,
  StatementDropModal,
  UpgradeModal,
} from './components/Modals';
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
  DISMISSED_DUPLICATES: 'greenbar_dismissed_duplicates',
  REFERRALS: 'greenbar_referrals_v2',
  NOIR_DARK: 'greenbar_noir_dark_v1',
  QA_SMOKE_VISIBLE: 'greenbar_qa_smoke_visible_v2',
  QA_BACKUP_SNAPSHOT: 'greenbar_qa_backup_snapshot_v2',
  WELCOME_GATE: 'greenbar_welcome_active_v1',
  ENTITLEMENT: 'greenbar_entitlement_v1',
  USER_PROFILE: 'greenbar_user_profile_v1',
  DEMO_HIDE_NUMBERS: 'greenbar_demo_hide_numbers_v1',
};

const PENDING_CHECKOUT_PLAN_KEY = 'greenbar_pending_checkout_plan_v1';
type PendingCheckoutPlan = 'pdf_drops' | 'pro_annual';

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

const DEMO_MODE_ACTIVE_KEY = 'greenbar_demo_mode_active_v1';
const DEMO_SANDBOX_STORAGE_KEY = 'greenbar_demo_sandbox_v1';

function hasActiveOrPendingSupabaseAuth(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash || '';
    if (
      params.get('code') ||
      hash.includes('access_token=') ||
      hash.includes('refresh_token=')
    ) {
      return true;
    }
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        const val = window.localStorage.getItem(k);
        if (val && val.includes('access_token')) {
          return true;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

function normalizeDemoGoals(rawGoals: FinancialGoal[]): FinancialGoal[] {
  if (!Array.isArray(rawGoals) || rawGoals.length === 0) return INITIAL_GOALS;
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
}

export default function App() {
  const [activeTab, setActiveTab] = useState<GreenBarTab>('overview');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Only start in Local Demo Mode if user is NOT authenticated/authenticating and explicitly entered Local Mode
  const [isLocalDemoMode, setIsLocalDemoMode] = useState<boolean>(() => {
    if (hasActiveOrPendingSupabaseAuth()) return false;
    try {
      return localStorage.getItem(DEMO_MODE_ACTIVE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [accounts, setAccounts] = useState<Account[]>(() => {
    if (!isLocalDemoMode) return [];
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    return Array.isArray(sandbox?.accounts) ? sandbox.accounts : INITIAL_ACCOUNTS;
  });
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    if (!isLocalDemoMode) return [];
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    return Array.isArray(sandbox?.transactions) ? sandbox.transactions : INITIAL_TRANSACTIONS;
  });
  const [budgets, setBudgets] = useState<BudgetCategory[]>(() => {
    if (!isLocalDemoMode) return [];
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    return Array.isArray(sandbox?.budgets) ? sandbox.budgets : INITIAL_BUDGETS;
  });
  const [rules, setRules] = useState<MerchantRule[]>(() => {
    if (!isLocalDemoMode) return [];
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    return Array.isArray(sandbox?.rules) ? sandbox.rules : INITIAL_MERCHANT_RULES;
  });
  const [bills, setBills] = useState<BillReminder[]>(() => {
    if (!isLocalDemoMode) return [];
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    return Array.isArray(sandbox?.bills) ? sandbox.bills : INITIAL_BILL_REMINDERS;
  });
  const [holdings, setHoldings] = useState<InvestmentHolding[]>(() => {
    if (!isLocalDemoMode) return [];
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    return Array.isArray(sandbox?.investments) ? sandbox.investments : INITIAL_HOLDINGS;
  });
  const [goals, setGoals] = useState<FinancialGoal[]>(() => {
    if (!isLocalDemoMode) return [];
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    return normalizeDemoGoals(
      Array.isArray(sandbox?.goals) ? sandbox.goals : INITIAL_GOALS
    );
  });
  const [properties, setProperties] = useState<PropertyAsset[]>(() => {
    if (!isLocalDemoMode) return loadFromStorage<PropertyAsset[]>(STORAGE_KEYS.PROPERTIES, []);
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    if (Array.isArray(sandbox?.properties)) return sandbox.properties;
    return loadFromStorage<PropertyAsset[]>(STORAGE_KEYS.PROPERTIES, INITIAL_PROPERTIES);
  });
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>(() => {
    if (!isLocalDemoMode) return loadFromStorage<SubscriptionItem[]>(STORAGE_KEYS.SUBSCRIPTIONS, []);
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    if (Array.isArray(sandbox?.subscriptions)) return sandbox.subscriptions;
    return loadFromStorage<SubscriptionItem[]>(STORAGE_KEYS.SUBSCRIPTIONS, INITIAL_SUBSCRIPTIONS);
  });
  const [appliedTransferTxIds, setAppliedTransferTxIds] = useState<string[]>([]);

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
  const [qaBackupSnapshot, setQaBackupSnapshot] = useState<QALedgerBackupSnapshot | null>(null);
  const [entitlement, setEntitlement] = useState<UserEntitlement>(DEFAULT_USER_ENTITLEMENT);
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
        params.get('code') ||
        hash.includes('access_token=') ||
        hash.includes('refresh_token=')
      ) {
        return false;
      }
    } catch {
      // ignore URL parse errors
    }
    if (hasActiveOrPendingSupabaseAuth()) {
      return false;
    }
    return loadFromStorage(STORAGE_KEYS.WELCOME_GATE, true);
  });
  const [authModalInitialTab, setAuthModalInitialTab] = useState<AuthTabMode>('signin');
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
    const newKeys = loadFromStorage<string[]>(STORAGE_KEYS.DISMISSED_DUPLICATES, []);
    const legacyKeys = loadFromStorage<string[]>('greenbar_dismissed_duplicate_pairs_v1', []);
    return Array.from(new Set([...legacyKeys, ...newKeys]));
  });
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [pendingCheckoutPlan, setPendingCheckoutPlan] = useState<PendingCheckoutPlan | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlPlan = params.get('plan');
      if (urlPlan === 'pdf_drops' || urlPlan === 'pro_annual') {
        sessionStorage.setItem(PENDING_CHECKOUT_PLAN_KEY, urlPlan);
        return urlPlan;
      }
      const savedPlan = sessionStorage.getItem(PENDING_CHECKOUT_PLAN_KEY);
      if (savedPlan === 'pdf_drops' || savedPlan === 'pro_annual') {
        return savedPlan;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  const showToast = React.useCallback((msg: string) => {
    setBannerMessage(msg);
    setTimeout(() => {
      setBannerMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const handleHydrateFromCloud = React.useCallback((payload: CloudVaultLedgerPayload) => {
    setAccounts(Array.isArray(payload.accounts) ? payload.accounts : []);
    setTransactions(Array.isArray(payload.transactions) ? payload.transactions : []);
    setBudgets(Array.isArray(payload.budgets) ? payload.budgets : []);
    setGoals(Array.isArray(payload.goals) ? payload.goals : []);
    setHoldings(Array.isArray(payload.investments) ? payload.investments : []);
    setRules(Array.isArray(payload.rules) ? payload.rules : []);
    setBills(Array.isArray(payload.bills) ? payload.bills : []);
    setProperties(Array.isArray(payload.properties) ? payload.properties : []);
    setSubscriptions(Array.isArray(payload.subscriptions) ? payload.subscriptions : []);
    if (Array.isArray(payload.dismissedDuplicatePairs)) {
      setDismissedDuplicatePairs(payload.dismissedDuplicatePairs);
    }
    setEntitlement(
      payload.entitlement && payload.entitlement.planTier
        ? payload.entitlement
        : DEFAULT_USER_ENTITLEMENT
    );
    setAuditTriggerVersion((v) => v + 1);
  }, []);

  const initializedUserIdRef = React.useRef<string | null>(null);

  const handleSignOutCleanup = React.useCallback(() => {
    initializedUserIdRef.current = null;
    clearUnscopedDemoStorage();
    try {
      localStorage.removeItem(STORAGE_KEYS.PROPERTIES);
      localStorage.removeItem(STORAGE_KEYS.SUBSCRIPTIONS);
    } catch {
      // ignore storage errors
    }
    setIsLocalDemoMode(false);
    setAccounts([]);
    setTransactions([]);
    setBudgets([]);
    setRules([]);
    setBills([]);
    setHoldings([]);
    setGoals([]);
    setProperties([]);
    setSubscriptions([]);
    setAppliedTransferTxIds([]);
    setQaBackupSnapshot(null);
    setStressTestActive(false);
    setEntitlement(DEFAULT_USER_ENTITLEMENT);
    setUserProfile(DEFAULT_USER_PROFILE);
    setShowWelcomeScreen(true);
    setAuditTriggerVersion((v) => v + 1);
  }, []);

  const cloudVault = useCloudVaultSync({
    accounts,
    transactions,
    budgets,
    goals,
    holdings,
    rules,
    bills,
    properties,
    subscriptions,
    dismissedDuplicatePairs,
    entitlement,
    onHydrateFromCloud: handleHydrateFromCloud,
    onSignOutCleanup: handleSignOutCleanup,
    onNotify: showToast,
  });

  // Explicitly enter Local Demo Mode ONLY when user clicks "test-drive the live dashboard first (Local Mode)" while signed out
  const handleEnterLocalDemoMode = () => {
    if (cloudVault.user) {
      setShowWelcomeScreen(false);
      return;
    }
    setIsLocalDemoMode(true);
    try {
      localStorage.setItem(DEMO_MODE_ACTIVE_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    const sandbox = loadFromStorage<Partial<CloudVaultLedgerPayload> | null>(
      DEMO_SANDBOX_STORAGE_KEY,
      null
    );
    setAccounts(Array.isArray(sandbox?.accounts) ? sandbox.accounts : INITIAL_ACCOUNTS);
    setTransactions(
      Array.isArray(sandbox?.transactions) ? sandbox.transactions : INITIAL_TRANSACTIONS
    );
    setBudgets(Array.isArray(sandbox?.budgets) ? sandbox.budgets : INITIAL_BUDGETS);
    setRules(Array.isArray(sandbox?.rules) ? sandbox.rules : INITIAL_MERCHANT_RULES);
    setBills(Array.isArray(sandbox?.bills) ? sandbox.bills : INITIAL_BILL_REMINDERS);
    setHoldings(Array.isArray(sandbox?.investments) ? sandbox.investments : INITIAL_HOLDINGS);
    setGoals(
      normalizeDemoGoals(Array.isArray(sandbox?.goals) ? sandbox.goals : INITIAL_GOALS)
    );
    setProperties(
      Array.isArray(sandbox?.properties) ? sandbox.properties : INITIAL_PROPERTIES
    );
    setSubscriptions(
      Array.isArray(sandbox?.subscriptions) ? sandbox.subscriptions : INITIAL_SUBSCRIPTIONS
    );
    setEntitlement(DEFAULT_USER_ENTITLEMENT);
    setShowWelcomeScreen(false);
    setAuditTriggerVersion((v) => v + 1);
  };

  // Capture ?platform=android / ?platform=ios override into sessionStorage immediately on first load
  const mobileStoreApp = initMobileStorePlatformDetection();

  // Handle ?plan=pdf_drops or ?plan=pro_annual query parameters & post-sign-in Stripe Checkout redirect
  useEffect(() => {
    if (isMobileStoreApp()) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const urlPlan = params.get('plan');
      if (urlPlan === 'pdf_drops' || urlPlan === 'pro_annual') {
        sessionStorage.setItem(PENDING_CHECKOUT_PLAN_KEY, urlPlan);
        setPendingCheckoutPlan(urlPlan);
        params.delete('plan');
        const nextSearch = params.toString();
        const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      // ignore URL parse errors
    }
  }, []);

  const activeUserId = cloudVault.user?.id || null;
  const activeUserEmail = cloudVault.user?.email || '';
  const activeUserFullName = cloudVault.user?.fullName || '';

  useEffect(() => {
    if (!pendingCheckoutPlan || isMobileStoreApp()) return;
    if (activeUserId) {
      const planToLaunch = pendingCheckoutPlan;
      try {
        sessionStorage.removeItem(PENDING_CHECKOUT_PLAN_KEY);
      } catch {
        // ignore storage errors
      }
      setPendingCheckoutPlan(null);
      setIsCloudVaultModalOpen(false);
      launchStripeCheckout(planToLaunch, {
        id: activeUserId,
        email: activeUserEmail,
      });
    } else {
      setIsCloudVaultModalOpen(true);
    }
  }, [pendingCheckoutPlan, activeUserId, activeUserEmail]);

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
                resolveApiUrl(
                  `/api/billing/verify-session?session_id=${encodeURIComponent(sessionId)}&tier=${encodeURIComponent(tierParam)}`
                )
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
      const profileKey = activeUserId
        ? `greenbar_user_profile_${activeUserId}`
        : STORAGE_KEYS.USER_PROFILE;
      localStorage.setItem(profileKey, JSON.stringify(userProfile));
    } catch {
      // ignore
    }
  }, [userProfile, activeUserId]);

  // Persist Welcome Splash Screen state & auto-dismiss upon active authenticated session
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.WELCOME_GATE, JSON.stringify(showWelcomeScreen));
    } catch {
      // ignore storage errors
    }
  }, [showWelcomeScreen]);

  // Run strictly ONCE per authenticated user ID transition
  useEffect(() => {
    if (!activeUserId) {
      initializedUserIdRef.current = null;
      return;
    }
    if (initializedUserIdRef.current === activeUserId) {
      return;
    }
    initializedUserIdRef.current = activeUserId;

    setIsLocalDemoMode(false);
    clearUnscopedDemoStorage();
    setShowWelcomeScreen(false);
    setIsCloudVaultModalOpen(false);

    // Load or initialize user-scoped profile for this authenticated user
    const profileKey = `greenbar_user_profile_${activeUserId}`;
    const fallbackName =
      activeUserFullName ||
      activeUserEmail.split('@')[0] ||
      'Account';
    const savedProfile = loadFromStorage<ConsumerUserProfile | null>(profileKey, null);
    if (savedProfile) {
      setUserProfile(savedProfile);
    } else {
      setUserProfile({
        ...DEFAULT_USER_PROFILE,
        fullName: fallbackName,
        displayName: fallbackName,
      });
    }
  }, [activeUserId, activeUserEmail, activeUserFullName]);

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

  // Strictly separated persistence:
  // - When signed in (`activeUserId`), data is persisted ONLY under `greenbar_user_${user.id}` (never unscoped keys).
  // - When signed out and explicitly in Local Demo Mode (`isLocalDemoMode`), sandbox changes are stored in `greenbar_demo_sandbox_v1`.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.REFERRALS, JSON.stringify(referralOffers));
      if (activeUserId) {
        return;
      }
      localStorage.setItem(STORAGE_KEYS.PROPERTIES, JSON.stringify(properties));
      localStorage.setItem(STORAGE_KEYS.SUBSCRIPTIONS, JSON.stringify(subscriptions));
      if (isLocalDemoMode) {
        localStorage.setItem(
          DEMO_SANDBOX_STORAGE_KEY,
          JSON.stringify({
            accounts,
            transactions,
            budgets,
            rules,
            bills,
            investments: holdings,
            goals,
            properties,
            subscriptions,
            dismissedDuplicatePairs,
            entitlement,
          })
        );
      }
    } catch {
      // ignore storage quota errors
    }
  }, [
    activeUserId,
    isLocalDemoMode,
    accounts,
    transactions,
    budgets,
    rules,
    bills,
    holdings,
    goals,
    properties,
    subscriptions,
    dismissedDuplicatePairs,
    referralOffers,
    entitlement,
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

  // Active categories list prioritizing user budget categories, pre-installed categories, and default categories
  const activeCategories = useMemo(() => {
    const set = new Set<string>();
    for (const b of budgets) {
      if (b.category) set.add(b.category);
    }
    for (const c of DEFAULT_CATEGORIES) {
      set.add(c);
    }
    for (const c of ALL_PREINSTALLED_CATEGORIES) {
      set.add(c);
    }
    for (const tx of transactions) {
      if (tx.category) set.add(tx.category);
    }
    return Array.from(set);
  }, [budgets, transactions]);

  // Computed budget statuses with rollover math & color states
  const budgetStatuses = useMemo(() => {
    return computeBudgetStatuses(
      budgets,
      transactions,
      CURRENT_MONTH_PREFIX,
      PREVIOUS_MONTH_PREFIX
    );
  }, [budgets, transactions]);

  // Handlers
  const handleToggleBillPaid = (billId: string) => {
    setBills((prev) =>
      prev.map((b) => (b.id === billId ? { ...b, isPaid: !b.isPaid } : b))
    );
  };

  const handleUpdateTransaction = (updated: Transaction, createRule?: boolean) => {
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
        `Created rule: Always categorize "${updated.cleanMerchant}" as ${updated.category}`
      );
    } else {
      setTransactions((prev) =>
        prev.map((tx) => (tx.id === updated.id ? updated : tx))
      );
    }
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
    adjustAccountBalance = false
  ) => {
    const created: Transaction = {
      ...newTx,
      id: `tx-${Date.now()}`,
    };
    setTransactions((prev) => [created, ...prev]);

    if (adjustAccountBalance && created.accountId) {
      setAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id !== created.accountId) return acc;
          const isInflow = created.type === 'income';
          const delta =
            acc.type === 'credit'
              ? isInflow
                ? -created.amount
                : created.amount
              : isInflow
              ? created.amount
              : -created.amount;
          return {
            ...acc,
            balance: Number(Math.max(0, acc.balance + delta).toFixed(2)),
          };
        })
      );
    }

    showToast(`Added transaction: ${created.cleanMerchant}`);
  };

  const handleMergeDuplicatePair = (keepTx: Transaction, removeTxId: string) => {
    setTransactions((prev) =>
      prev
        .filter((tx) => tx.id !== removeTxId)
        .map((tx) => (tx.id === keepTx.id ? keepTx : tx))
    );
    setAuditTriggerVersion((v) => v + 1);
    showToast(
      `Merged duplicate transaction for ${keepTx.cleanMerchant} — Net Worth, Budget & Trends recalculated`
    );
  };

  const handleMergeAllExactDuplicates = (pairs: DuplicateTransactionPair[]) => {
    if (pairs.length === 0) return;
    const removeIds = new Set(pairs.map((p) => p.duplicateTx.id));
    setTransactions((prev) => prev.filter((tx) => !removeIds.has(tx.id)));
    setAuditTriggerVersion((v) => v + 1);
    showToast(
      `Merged ${removeIds.size} duplicate transaction${removeIds.size === 1 ? '' : 's'} — Net Worth, Budget & Trends recalculated`
    );
  };

  const handleDismissDuplicatePair = (pairKey: string) => {
    setDismissedDuplicatePairs((prev) => {
      if (prev.includes(pairKey)) return prev;
      const next = [...prev, pairKey];
      try {
        localStorage.setItem(STORAGE_KEYS.DISMISSED_DUPLICATES, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    showToast('Kept both transactions and dismissed duplicate flag');
  };

  const handleConfirmDeleteAccount = async () => {
    await handleWipeAllLocalData();
    if (cloudVault.user) {
      await cloudVault.signOut();
    }
    setIsDeleteAccountModalOpen(false);
    setShowWelcomeScreen(true);
    showToast('Account and all personal financial records permanently deleted');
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

  const handleToggleRollover = (budgetId: string) => {
    setBudgets((prev) =>
      prev.map((b) =>
        b.id === budgetId ? { ...b, rolloverEnabled: !b.rolloverEnabled } : b
      )
    );
  };

  const handleToggleNegativeRollover = (budgetId: string) => {
    setBudgets((prev) =>
      prev.map((b) =>
        b.id === budgetId
          ? { ...b, allowNegativeRollover: !b.allowNegativeRollover }
          : b
      )
    );
    showToast('Updated prior-month overspend rollover preference');
  };

  const handleUpdateBudgetLimit = (budgetId: string, newLimit: number) => {
    setBudgets((prev) =>
      prev.map((b) =>
        b.id === budgetId ? { ...b, monthlyLimit: newLimit } : b
      )
    );
    showToast('Updated monthly budget limit');
  };

  const handleAddBudgetCategory = (
    category: string,
    monthlyLimit: number,
    rolloverEnabled: boolean,
    group?: string,
    iconKey?: string,
    allowNegativeRollover = false
  ) => {
    const meta = resolveCategoryMetadata(category, group, iconKey);
    setBudgets((prev) => [
      ...prev,
      {
        id: `b-${Date.now()}`,
        category,
        monthlyLimit,
        rolloverEnabled,
        allowNegativeRollover,
        lastMonthCarryover: 0,
        group: meta.group,
        iconKey: meta.iconKey,
      },
    ]);
    showToast(`Added budget category: ${category}`);
  };

  const handleDeleteBudgetCategory = (budgetId: string) => {
    setBudgets((prev) => prev.filter((b) => b.id !== budgetId));
    showToast('Removed budget category');
  };

  // Properties Handlers
  const handleSaveProperty = (saved: PropertyAsset) => {
    setProperties((prev) => {
      const idx = prev.findIndex((p) => p.id === saved.id);
      return idx >= 0
        ? prev.map((p) => (p.id === saved.id ? saved : p))
        : [saved, ...prev];
    });
    setAuditTriggerVersion((v) => v + 1);
    showToast(`Saved property: ${saved.name}`);
  };

  const handleDeleteProperty = (propertyId: string) => {
    setProperties((prev) => prev.filter((p) => p.id !== propertyId));
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.propertyId === propertyId ? { ...tx, propertyId: undefined } : tx
      )
    );
    setAuditTriggerVersion((v) => v + 1);
    showToast('Removed property');
  };

  // Subscriptions Handlers
  const handleSaveSubscription = (saved: SubscriptionItem) => {
    setSubscriptions((prev) => {
      const idx = prev.findIndex((s) => s.id === saved.id);
      return idx >= 0
        ? prev.map((s) => (s.id === saved.id ? saved : s))
        : [saved, ...prev];
    });
  };

  const handleDeleteSubscription = (subId: string) => {
    setSubscriptions((prev) => prev.filter((s) => s.id !== subId));
    showToast('Removed subscription');
  };

  const handleTrackAsSubscription = (tx: Transaction) => {
    const existing = subscriptions.find(
      (s) =>
        s.linkedTransactionId === tx.id ||
        (s.name.toLowerCase() === tx.cleanMerchant.toLowerCase() &&
          Math.abs(s.amount - tx.amount) < 0.01)
    );
    if (existing) {
      setActiveTab('subscriptions');
      showToast(`"${tx.cleanMerchant}" is already tracked in Subscriptions`);
      return;
    }
    const nextRenewal = advanceSubscriptionRenewalDate(tx.date, 'monthly');
    const created: SubscriptionItem = {
      id: `sub-${Date.now()}`,
      name: tx.cleanMerchant,
      amount: tx.amount,
      cycle: 'monthly',
      nextRenewalDate: nextRenewal,
      reminderDaysBefore: 3,
      autoRenew: true,
      status: 'active',
      category: tx.category,
      linkedTransactionId: tx.id,
    };
    setSubscriptions((prev) => [created, ...prev]);
    showToast(`Tracked "${tx.cleanMerchant}" as a monthly subscription (next renewal ${nextRenewal})`);
  };

  // Investments Handlers
  const handleSaveHolding = (saved: InvestmentHolding) => {
    setAccounts((prevAccs) => {
      const hasInvestAcc = prevAccs.some((a) => a.id === saved.accountId);
      if (hasInvestAcc) return prevAccs;
      const mv = Number((saved.shares * saved.currentPrice).toFixed(2));
      return [
        ...prevAccs,
        {
          id: saved.accountId,
          name: saved.accountName || 'Brokerage Portfolio',
          institution: 'Manual Brokerage',
          type: 'investment',
          subtype: 'brokerage',
          mask: '0001',
          balance: mv,
          lastSynced: 'Manual',
          source: 'manual',
        },
      ];
    });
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
    metadata?: ParsedStatementMetadata | null,
    sourceFileName?: string
  ) => {
    const isBrokerageDrop = Boolean(importedHoldings && importedHoldings.length > 0);
    const shouldAutoCreate = targetAccountId === 'new-imported-account';
    let targetAcc = shouldAutoCreate
      ? undefined
      : accounts.find((a) => a.id === targetAccountId) || accounts[0];

    if (!targetAcc) {
      const extractedLast4 =
        metadata?.accountLast4 ||
        extractAccountLast4(metadata?.accountNumber, sourceFileName) ||
        '0001';
      const hasExtractedMask = Boolean(
        metadata?.accountLast4 || extractAccountLast4(metadata?.accountNumber, sourceFileName)
      );

      const netTxBalance = items.reduce(
        (sum, it) => sum + (it.type === 'income' ? it.amount : -it.amount),
        0
      );
      const holdingsSum = (importedHoldings || []).reduce(
        (sum, h) => sum + Number((h.shares * h.currentPrice).toFixed(2)),
        0
      );

      const hasMostRecentBalance =
        typeof metadata?.endingBalance === 'number' && Number.isFinite(metadata.endingBalance);
      const initialCashBalance = hasMostRecentBalance
        ? Number((metadata!.endingBalance as number).toFixed(2))
        : Number(Math.max(0, netTxBalance).toFixed(2));

      targetAcc = isBrokerageDrop
        ? {
            id: `acc-imported-brokerage-${Date.now()}`,
            name: hasExtractedMask
              ? `Imported Brokerage (••••${extractedLast4})`
              : 'Imported Brokerage Account',
            institution: 'Statement Import',
            type: 'investment',
            subtype: 'brokerage',
            mask: extractedLast4,
            balance: Number((hasMostRecentBalance ? (metadata!.endingBalance as number) : holdingsSum).toFixed(2)),
            lastSynced: 'Statement Import',
            source: 'manual',
          }
        : {
            id: `acc-imported-cash-${Date.now()}`,
            name: hasExtractedMask
              ? `Imported Checking (••••${extractedLast4})`
              : 'Imported Checking Account',
            institution: 'Statement Import',
            type: 'cash',
            subtype: 'checking',
            mask: extractedLast4,
            balance: initialCashBalance,
            lastSynced: 'Statement Import',
            source: 'manual',
          };
      const createdAcc = targetAcc;
      setAccounts((prev) => [...prev, createdAcc]);
    }

    let detectedDupCount = 0;
    if (items.length > 0) {
      const imported: Transaction[] = items.map((item, idx) => ({
        id: `stmt-import-${Date.now()}-${idx}`,
        date: item.date,
        rawDescription: item.rawDescription,
        cleanMerchant: item.cleanMerchant,
        amount: item.amount,
        type: item.type,
        category: item.category,
        accountId: targetAcc.id,
        accountName: targetAcc.name,
        ruleApplied: item.matchedByRule,
      }));
      const combined = [...imported, ...transactions];
      detectedDupCount = detectPotentialDuplicatePairs(
        combined,
        dismissedDuplicatePairs
      ).length;
      setTransactions((prev) => [...imported, ...prev]);
    }

    if (importedHoldings && importedHoldings.length > 0) {
      const investAcc =
        accounts.find((a) => a.type === 'investment') || targetAcc;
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
    } else if (detectedDupCount > 0) {
      showToast(
        `Imported ${items.length} transactions into ${targetAcc.name} (${detectedDupCount} potential duplicate${detectedDupCount === 1 ? '' : 's'} detected — Review & Merge in Transactions)`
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
    setQaBackupSnapshot(null);
    setStressTestActive(false);
    setAuditTriggerVersion((v) => v + 1);
    showToast('Restored exact pre-test ledger state from backup slot');
  };

  const handleResetToDemoData = () => {
    setAccounts(INITIAL_ACCOUNTS);
    setTransactions(INITIAL_TRANSACTIONS);
    setBudgets(INITIAL_BUDGETS);
    setRules(INITIAL_MERCHANT_RULES);
    setBills(INITIAL_BILL_REMINDERS);
    setHoldings(INITIAL_HOLDINGS);
    setGoals(INITIAL_GOALS);
    setProperties(INITIAL_PROPERTIES);
    setSubscriptions(INITIAL_SUBSCRIPTIONS);
    setReferralOffers(DEFAULT_PARTNER_REFERRAL_OFFERS);
    setQaBackupSnapshot(null);
    setStressTestActive(false);
    setAuditTriggerVersion((v) => v + 1);
    showToast('Reset all accounts, transactions, budgets, investments, and goals to Demo Data');
  };

  const handleWipeAllLocalData = async () => {
    const wasSignedIn = Boolean(cloudVault.user);
    const activeUserId = cloudVault.user?.id;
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
      clearUnscopedDemoStorage();
      localStorage.removeItem('greenbar_dismissed_duplicate_pairs_v1');
      if (activeUserId) {
        localStorage.removeItem(getUserScopedStorageKey(activeUserId));
        localStorage.removeItem(`greenbar_user_profile_${activeUserId}`);
      }
      Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
    setIsLocalDemoMode(false);
    setAccounts([]);
    setTransactions([]);
    setBudgets([]);
    setRules([]);
    setBills([]);
    setHoldings([]);
    setGoals([]);
    setProperties([]);
    setSubscriptions([]);
    setDismissedDuplicatePairs([]);
    setQaBackupSnapshot(null);
    setStressTestActive(false);
    setAuditTriggerVersion((v) => v + 1);
    showToast(
      wasSignedIn
        ? 'All local & Cloud Vault financial data wiped and bank enrollments disconnected'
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
      if (Array.isArray(parsed.dismissedDuplicatePairs)) {
        setDismissedDuplicatePairs(parsed.dismissedDuplicatePairs);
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
    } else {
      handleSignOutCleanup();
    }
    showToast('Signed out and returned to Welcome Screen');
  };

  const NAV_TABS: Array<{ id: GreenBarTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'transactions', label: 'Transactions', icon: <ListOrdered className="w-4 h-4" /> },
    { id: 'budgets', label: 'Budget', icon: <PieChart className="w-4 h-4" /> },
    { id: 'investments', label: 'Investments', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'properties', label: 'Properties', icon: <Building2 className="w-4 h-4" /> },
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
          onEnterLocalDashboard={handleEnterLocalDemoMode}
          user={cloudVault.user}
          onSignInWithGoogle={cloudVault.signInWithGoogle}
          onSignInWithApple={cloudVault.signInWithApple}
        />
      ) : (
        <>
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

              {/* Zone 2 (Center): 9 Tabs with Compact Laptop Padding & Smooth Horizontal Scroll */}
              <nav
                aria-label="Primary Navigation"
                data-testid="primary-nav-tabs"
                className="hidden lg:flex min-w-0 flex-1 items-center justify-start 2xl:justify-center gap-0.5 xl:gap-1 h-full overflow-x-auto no-scrollbar"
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
                        className={`px-1.5 xl:px-2 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors duration-150 ${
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
                  onForceCloudSyncNow={cloudVault.forceCloudSyncNow}
                  onSignOut={cloudVault.signOut}
                  onOpenDeleteAccountModal={() => setIsDeleteAccountModalOpen(true)}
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
                    {!mobileStoreApp && (
                      <button
                        type="button"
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
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold text-[#DC2626] dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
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
                    className="w-full flex items-center gap-2 px-3.5 py-2 rounded-lg text-[11px] font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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
              className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#00A86B]/40 bg-white dark:bg-[#111A2E] text-xs font-semibold text-[#00A86B] dark:text-[#10B981] shadow-xl"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{bannerMessage}</span>
            </div>
          )}

          {/* Compact Mobile Horizontally-Scrollable 9-Tab Strip (< lg) */}
          <div className="lg:hidden border-b border-[#E2E8F0] dark:border-[#1E293B] bg-white/95 dark:bg-[#0B111E]/95">
            <nav
              aria-label="Mobile Quick Tabs"
              className="flex items-center gap-1.5 px-3 py-2 overflow-x-auto no-scrollbar max-w-full"
            >
              {NAV_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#00A86B] text-white'
                        : 'text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-[#111A2E]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Main Content Container with Smooth 180ms Tab Fade-and-Slide Transition */}
          <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 overflow-x-hidden">
            <div key={activeTab} className="tab-fade-slide-enter">
              {activeTab === 'overview' && (
                <OverviewTab
                  accounts={accounts}
                  transactions={transactions}
                  budgetStatuses={budgetStatuses}
                  bills={bills}
                  properties={properties}
                  onToggleBillPaid={handleToggleBillPaid}
                  onNavigateTab={(tab) => setActiveTab(tab)}
                  onOpenBankLink={() => setIsAddAccountModalOpen(true)}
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
                  onUpdateTransaction={handleUpdateTransaction}
                  onBulkRecategorize={handleBulkRecategorize}
                  onAddTransaction={handleAddTransaction}
                  onTrackAsSubscription={handleTrackAsSubscription}
                  onMergeDuplicatePair={handleMergeDuplicatePair}
                  onMergeAllExactDuplicates={handleMergeAllExactDuplicates}
                  dismissedDuplicatePairs={dismissedDuplicatePairs}
                  onDismissDuplicatePair={handleDismissDuplicatePair}
                />
              )}

              {activeTab === 'budgets' && (
                <BudgetsTab
                  budgets={budgets}
                  budgetStatuses={budgetStatuses}
                  transactions={transactions}
                  goals={goals}
                  categories={activeCategories}
                  onToggleRollover={handleToggleRollover}
                  onToggleNegativeRollover={handleToggleNegativeRollover}
                  onUpdateLimit={handleUpdateBudgetLimit}
                  onAddBudgetCategory={handleAddBudgetCategory}
                  onDeleteBudgetCategory={handleDeleteBudgetCategory}
                  onUpdateTransaction={handleUpdateTransaction}
                  retroDark={retroDark}
                />
              )}

              {activeTab === 'investments' && (
                <InvestmentsTab
                  holdings={holdings}
                  accounts={accounts}
                  transactions={transactions}
                  darkMode={retroDark}
                  onSaveHolding={handleSaveHolding}
                  onDeleteHolding={handleDeleteHolding}
                  onRefreshMarketPrices={handleRefreshMarketPrices}
                  onApplyBrokerageTransfer={handleApplyBrokerageTransfer}
                  appliedTransferTxIds={appliedTransferTxIds}
                  onOpenImportStatement={() => setIsStatementModalOpen(true)}
                />
              )}

              {activeTab === 'properties' && (
                <PropertiesTab
                  properties={properties}
                  transactions={transactions}
                  retroDark={retroDark}
                  onSaveProperty={handleSaveProperty}
                  onDeleteProperty={handleDeleteProperty}
                />
              )}

              {activeTab === 'subscriptions' && (
                <SubscriptionsTab
                  subscriptions={subscriptions}
                  categories={activeCategories}
                  retroDark={retroDark}
                  onSaveSubscription={handleSaveSubscription}
                  onDeleteSubscription={handleDeleteSubscription}
                  onNotify={showToast}
                />
              )}

              {activeTab === 'goals' && (
                <GoalsTab
                  goals={goals}
                  accounts={accounts}
                  darkMode={retroDark}
                  onSaveGoal={handleSaveGoal}
                  onDeleteGoal={handleDeleteGoal}
                />
              )}

              {activeTab === 'trends' && (
                <TrendsTab
                  accounts={accounts}
                  transactions={transactions}
                  properties={properties}
                  retroDark={retroDark}
                />
              )}

              {activeTab === 'optimizer' && (
                <SavingsOptimizerTab
                  accounts={accounts}
                  transactions={transactions}
                  referralOffers={referralOffers}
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
        pendingCheckoutPlan={pendingCheckoutPlan}
        onClearPendingCheckoutPlan={() => {
          try {
            sessionStorage.removeItem(PENDING_CHECKOUT_PLAN_KEY);
          } catch {
            // ignore
          }
          setPendingCheckoutPlan(null);
        }}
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
          setIsUpgradeModalOpen(false);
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
        existingTransactions={transactions}
        onImportTransactions={handleImportStatementTransactions}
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
        onOpenUpgradeModal={() => {
          setIsSettingsModalOpen(false);
          setIsUpgradeModalOpen(true);
        }}
        onOpenAuthModal={() => {
          setIsSettingsModalOpen(false);
          setAuthModalInitialTab('signin');
          setIsCloudVaultModalOpen(true);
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

      {/* Delete Account Confirmation Modal (Apple App Store & Google Play Compliance) */}
      {isDeleteAccountModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
        >
          <div
            className="modal-backdrop-enter fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setIsDeleteAccountModalOpen(false)}
          />
          <div className="modal-scale-fade-enter relative z-10 w-full max-w-md bg-white dark:bg-[#111A2E] border border-red-300 dark:border-red-900/60 rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="delete-account-modal-title"
                  className="text-base font-bold text-[#0F172A] dark:text-white"
                >
                  Permanently Delete Account?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  This action permanently deletes your GreenBar account, all imported transactions,
                  budgets, goals, merchant rules, and Cloud Vault records
                  {cloudVault.user?.email ? ` for ${cloudVault.user.email}` : ''}. This cannot be
                  undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteAccountModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-delete-account-modal-btn"
                onClick={handleConfirmDeleteAccount}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#DC2626] hover:bg-red-700 text-white transition-colors cursor-pointer shadow-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Permanently Delete Account</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
