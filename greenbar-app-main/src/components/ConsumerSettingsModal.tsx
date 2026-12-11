import React, { useState, useEffect, useMemo } from 'react';
import {
  User,
  Monitor,
  Bell,
  ShieldCheck,
  Landmark,
  Tags,
  Store,
  Wand2,
  Database,
  CreditCard,
  Gift,
  Share2,
  Lock,
  X,
  Check,
  Copy,
  RefreshCw,
  Trash2,
  Plus,
  Download,
  Upload,
  RotateCcw,
  AlertTriangle,
  Search,
  ChevronDown,
  Sparkles,
  ExternalLink,
  Sliders,
  Activity,
  Edit3,
  Bug,
  Mail,
} from 'lucide-react';
import {
  Account,
  BankSyncProvider,
  BudgetCategory,
  CloudVaultUser,
  MerchantRule,
  PartnerReferralOffer,
  Transaction,
  UserEntitlement,
} from '../types/finance';
import {
  buildStripePaymentLinkUrl,
  evaluateLiveBankMarginGuardrail,
  getPlanTierBadgeLabel,
  launchStripeCheckout,
} from '../utils/financeEngine';
import { resolveApiUrl, submitBugReportToSupabase } from '../lib/supabase';
import { isMobileStoreApp, MOBILE_STORE_SYNC_MESSAGE } from '../utils/platform';

export type ConsumerSettingsSection =
  | 'profile'
  | 'display'
  | 'notifications'
  | 'security'
  | 'institutions'
  | 'categories'
  | 'merchants'
  | 'rules'
  | 'data'
  | 'billing'
  | 'gift'
  | 'referrals'
  | 'report_bug'
  | 'developer_admin';

/**
 * Renders the standardized GreenBar parallel 3-bar shield logo (with amber bottom bar)
 * onto a solid dark obsidian (#0B1220) square canvas with zero transparency (Apple App Store compliant).
 */
function renderGreenBarObsidianIconToCanvas(canvas: HTMLCanvasElement, size: number): void {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Solid dark obsidian (#0B1220) background — zero alpha/transparency
  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, size, size);

  // 2. Scale 24x24 viewBox centered with generous safe-area padding
  const padding = size * 0.14;
  const drawSize = size - padding * 2;
  const scale = drawSize / 24;

  ctx.save();
  ctx.translate(padding, padding);
  ctx.scale(scale, scale);

  // Shield outline: M12 2L4 5.2V11.2C4 16.25 7.41 20.86 12 22C16.59 20.86 20 16.25 20 11.2V5.2L12 2Z
  const shieldPath = new Path2D(
    'M12 2L4 5.2V11.2C4 16.25 7.41 20.86 12 22C16.59 20.86 20 16.25 20 11.2V5.2L12 2Z'
  );
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke(shieldPath);

  const drawRoundedBar = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string
  ) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  };

  // Parallel 3 bars: Top & Middle in #10B981, Bottom in #F59E0B
  drawRoundedBar(7.5, 8, 9, 1.8, 0.9, '#10B981');
  drawRoundedBar(7.5, 11.2, 7, 1.8, 0.9, '#10B981');
  drawRoundedBar(7.5, 14.4, 4.8, 1.8, 0.9, '#F59E0B');

  ctx.restore();
}

export interface ConsumerUserProfile {
  fullName: string;
  displayName: string;
  birthday: string;
  timezone: string;
  avatarColor: string;
}

export interface NotificationPreferenceItem {
  id: string;
  group:
    | 'Accounts'
    | 'Transactions'
    | 'Investments & Budget'
    | 'Bill Sync & Recurring'
    | 'Goals & Other';
  label: string;
  subtitle?: string;
  inApp: boolean;
  email: boolean;
  hasThresholdInput?: boolean;
  thresholdAmount?: number;
}

export interface GiftOrderRecord {
  id: string;
  code: string;
  tierLabel: string;
  amount: string;
  recipientEmail: string;
  purchasedAt: string;
  status: 'Active · Ready to Redeem' | 'Redeemed';
}

const DEFAULT_NOTIFICATION_ITEMS: NotificationPreferenceItem[] = [
  {
    id: 'acc_disconnected',
    group: 'Accounts',
    label: 'Account disconnected',
    subtitle: 'Notify me if a linked bank connection needs re-authentication',
    inApp: true,
    email: true,
  },
  {
    id: 'tx_deposit_alert',
    group: 'Transactions',
    label: 'Deposit alert',
    subtitle: 'Alert me when a deposit exceeds the minimum dollar threshold',
    inApp: true,
    email: true,
    hasThresholdInput: true,
    thresholdAmount: 500,
  },
  {
    id: 'tx_expense_alert',
    group: 'Transactions',
    label: 'Expense alert',
    subtitle: 'Alert me when a single charge exceeds the minimum dollar threshold',
    inApp: true,
    email: true,
    hasThresholdInput: true,
    thresholdAmount: 500,
  },
  {
    id: 'tx_needs_review',
    group: 'Transactions',
    label: 'Transactions that need review',
    subtitle: 'Highlight uncategorized or unusual merchant activity',
    inApp: true,
    email: false,
  },
  {
    id: 'inv_top_movers',
    group: 'Investments & Budget',
    label: 'Daily top movers',
    subtitle: 'Summary of notable portfolio gainers and market shifts',
    inApp: true,
    email: false,
  },
  {
    id: 'bud_exceeded',
    group: 'Investments & Budget',
    label: 'Budget exceeded',
    subtitle: 'Alert when any monthly category crosses 100% of its effective limit',
    inApp: true,
    email: true,
  },
  {
    id: 'bill_balance_received',
    group: 'Bill Sync & Recurring',
    label: 'Account balance received',
    subtitle: 'Notify when a new statement balance is posted',
    inApp: true,
    email: false,
  },
  {
    id: 'bill_upcoming_due',
    group: 'Bill Sync & Recurring',
    label: 'Upcoming payment (3 days before statement balance is due)',
    subtitle: 'Reminder before credit card and utility due dates',
    inApp: true,
    email: true,
  },
  {
    id: 'bill_new_recurring',
    group: 'Bill Sync & Recurring',
    label: 'New recurring transaction found',
    subtitle: 'Detect new subscriptions or recurring monthly charges',
    inApp: true,
    email: true,
  },
  {
    id: 'goal_milestones',
    group: 'Goals & Other',
    label: 'Goal milestones',
    subtitle: 'Celebrate 25%, 50%, 75%, and 100% goal completion milestones',
    inApp: true,
    email: true,
  },
  {
    id: 'goal_monthly_checkin',
    group: 'Goals & Other',
    label: 'Monthly goal balance check-in',
    subtitle: 'Monthly progress digest across your savings and debt-payoff goals',
    inApp: true,
    email: false,
  },
  {
    id: 'nw_all_time_high',
    group: 'Goals & Other',
    label: 'Net worth insights (new all-time high)',
    subtitle: 'Notify when your total Net Worth reaches a new record milestone',
    inApp: true,
    email: true,
  },
];

interface ConsumerSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: ConsumerSettingsSection;
  openPasscodePromptOnMount?: boolean;
  user: CloudVaultUser | null;
  profile: ConsumerUserProfile;
  onUpdateProfile: (next: ConsumerUserProfile) => void;
  retroDark: boolean;
  onSetTheme: (dark: boolean) => void;
  demoModeHideNumbers: boolean;
  onToggleDemoModeHideNumbers: () => void;
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  rules: MerchantRule[];
  entitlement: UserEntitlement;
  onRefreshInstitution: (institutionName: string) => void;
  onDisconnectInstitution: (institutionName: string) => void;
  onOpenAddAccountModal: () => void;
  onAddCategory: (categoryName: string, group: 'Income' | 'Expenses', emoji: string) => void;
  onRenameMerchant: (oldMerchant: string, newMerchant: string) => void;
  onAddRule: (pattern: string, cleanMerchant: string, category: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onExportTransactionsCsv: () => void;
  onExportJson: () => void;
  onRestoreFromBackupJson: (rawJson: string) => void;
  onResetToDemo: () => void;
  onWipeAllData: () => void;
  onOpenUpgradeModal: () => void;
  onOpenAuthModal?: () => void;
  onOpenComplianceModal: () => void;
  onLockToWelcomeScreen: () => void;
  referralOffers: PartnerReferralOffer[];
  onUpdateReferralOfferUrl: (offerId: string, newUrl: string) => void;
  onResetReferralOffers: () => void;
  showQASmokeDetector: boolean;
  onToggleQASmokeDetector: () => void;
  onTriggerQAAuditNow: () => void;
  supabaseConfigured?: boolean;
  supabaseUrl?: string;
  onConnectCustomSupabase?: (
    url: string,
    anonKey: string
  ) => { ok: boolean; error?: string };
  onDisconnectCustomSupabase?: () => void;
  onNotify: (msg: string) => void;
}

const INCOME_CATEGORY_DEFAULTS = [
  { name: 'Paychecks', emoji: '💵' },
  { name: 'Interest', emoji: '🏦' },
  { name: 'Side Hustle', emoji: '⚡' },
  { name: 'Income', emoji: '💰' },
];

const EXPENSE_CATEGORY_EMOJI_MAP: Record<string, string> = {
  Housing: '🏠',
  Groceries: '🛒',
  'Dining Out': '🍽️',
  Utilities: '💡',
  'Auto/Transport': '🚗',
  'Auto & Transport': '🚗',
  Entertainment: '🎬',
  Shopping: '🛍️',
  'Health & Fitness': '💪',
  Travel: '✈️',
};

export const ConsumerSettingsModal: React.FC<ConsumerSettingsModalProps> = ({
  isOpen,
  onClose,
  initialSection = 'profile',
  openPasscodePromptOnMount = false,
  user,
  profile,
  onUpdateProfile,
  retroDark,
  onSetTheme,
  demoModeHideNumbers,
  onToggleDemoModeHideNumbers,
  accounts,
  transactions,
  budgets,
  rules,
  entitlement,
  onRefreshInstitution,
  onDisconnectInstitution,
  onOpenAddAccountModal,
  onAddCategory,
  onRenameMerchant,
  onAddRule,
  onDeleteRule,
  onExportTransactionsCsv,
  onExportJson,
  onRestoreFromBackupJson,
  onResetToDemo,
  onWipeAllData,
  onOpenUpgradeModal,
  onOpenAuthModal,
  onOpenComplianceModal,
  onLockToWelcomeScreen,
  referralOffers,
  onUpdateReferralOfferUrl,
  onResetReferralOffers,
  showQASmokeDetector,
  onToggleQASmokeDetector,
  onTriggerQAAuditNow,
  supabaseConfigured = false,
  supabaseUrl = '',
  onConnectCustomSupabase,
  onDisconnectCustomSupabase,
  onNotify,
}) => {
  const [activeSection, setActiveSection] = useState<ConsumerSettingsSection>(initialSection);

  // Developer Admin Vault Unlock state (persisted in sessionStorage/localStorage)
  const [devAdminUnlocked, setDevAdminUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('greenbar_dev_admin_unlocked_v1') === 'true';
    } catch {
      return false;
    }
  });
  // V1.0 Launch Flag: Customer Referrals Tab hidden by default until enabled in Developer Admin
  const [enableCustomerReferralsTab, setEnableCustomerReferralsTab] = useState<boolean>(() => {
    try {
      return localStorage.getItem('greenbar_enable_customer_referrals_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [isPasscodePromptOpen, setIsPasscodePromptOpen] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState('');

  // Profile form state
  const [fullNameInput, setFullNameInput] = useState(profile.fullName);
  const [displayNameInput, setDisplayNameInput] = useState(profile.displayName);
  const [birthdayInput, setBirthdayInput] = useState(profile.birthday);
  const [timezoneInput, setTimezoneInput] = useState(profile.timezone);
  const [avatarColorInput, setAvatarColorInput] = useState(profile.avatarColor);
  const [showAvatarColorMenu, setShowAvatarColorMenu] = useState(false);

  // Notifications state
  const [notifications, setNotifications] = useState<NotificationPreferenceItem[]>(() => {
    try {
      const saved = localStorage.getItem('greenbar_notifications_v1');
      if (saved) return JSON.parse(saved) as NotificationPreferenceItem[];
    } catch {
      // ignore
    }
    return DEFAULT_NOTIFICATION_ITEMS;
  });

  // Security PIN lock state
  const [pinLockEnabled, setPinLockEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('greenbar_pin_lock_enabled_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [pinCode, setPinCode] = useState('2026');

  // Categories form state
  const [customIncomeCats, setCustomIncomeCats] = useState<Array<{ name: string; emoji: string }>>(
    INCOME_CATEGORY_DEFAULTS
  );
  const [newIncomeCatName, setNewIncomeCatName] = useState('');
  const [newExpenseCatName, setNewExpenseCatName] = useState('');
  const [showNewIncomeForm, setShowNewIncomeForm] = useState(false);
  const [showNewExpenseForm, setShowNewExpenseForm] = useState(false);

  // Merchants search/sort/edit state
  const [merchantSearch, setMerchantSearch] = useState('');
  const [merchantSort, setMerchantSort] = useState<'count' | 'alpha'>('count');
  const [editingMerchant, setEditingMerchant] = useState<string | null>(null);
  const [editingMerchantValue, setEditingMerchantValue] = useState('');

  // Rules form state
  const [showAddRuleForm, setShowAddRuleForm] = useState(false);
  const [rulePatternInput, setRulePatternInput] = useState('');
  const [ruleCleanMerchantInput, setRuleCleanMerchantInput] = useState('');
  const [ruleCategoryInput, setRuleCategoryInput] = useState(budgets[0]?.category || 'Dining Out');

  // Data wipe confirmation state
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  // Gift GreenBar state
  const [selectedGiftTier, setSelectedGiftTier] = useState<'classic_pro' | 'live_sync_pass'>(
    'classic_pro'
  );
  const [giftRecipientEmail, setGiftRecipientEmail] = useState('');
  const [giftMessage, setGiftMessage] = useState('');
  const [showGiftOrders, setShowGiftOrders] = useState(false);
  const [giftOrders, setGiftOrders] = useState<GiftOrderRecord[]>([
    {
      id: 'gift-ord-101',
      code: 'GB-GIFT-PRO-9482',
      tierLabel: 'GreenBar Classic Pro — Lifetime Gift',
      amount: '$4.99',
      recipientEmail: 'jordan.taylor@example.com',
      purchasedAt: '2026-11-28',
      status: 'Active · Ready to Redeem',
    },
  ]);

  // Referrals state
  const [copiedReferralLink, setCopiedReferralLink] = useState(false);

  // Report a Bug state
  const [bugIssueType, setBugIssueType] = useState<string>('UI / Visual Bug');
  const [bugDescription, setBugDescription] = useState<string>('');
  const [bugSteps, setBugSteps] = useState<string>('');
  const [bugContactEmail, setBugContactEmail] = useState<string>(user?.email || '');
  const [bugIncludeDiagnostics, setBugIncludeDiagnostics] = useState<boolean>(true);
  const [bugSubmitting, setBugSubmitting] = useState<boolean>(false);
  const [bugSubmissionNotice, setBugSubmissionNotice] = useState<string | null>(null);

  // Developer Admin config state
  const [defaultBankProvider, setDefaultBankProvider] = useState<BankSyncProvider>('stripe');
  const [stripePubKeyInput, setStripePubKeyInput] = useState('');
  const [stripeSecretKeyInput, setStripeSecretKeyInput] = useState('');
  const [plaidClientIdInput, setPlaidClientIdInput] = useState('');
  const [plaidSecretInput, setPlaidSecretInput] = useState('');
  const [plaidEnvInput, setPlaidEnvInput] = useState<'sandbox' | 'development' | 'production'>(
    'production'
  );
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [plaidConfigured, setPlaidConfigured] = useState(false);
  const [bankConfigFeedback, setBankConfigFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [sbUrlInput, setSbUrlInput] = useState(supabaseUrl);
  const [sbAnonKeyInput, setSbAnonKeyInput] = useState('');
  const [sbFeedback, setSbFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lastExportedIconLabel, setLastExportedIconLabel] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveSection(initialSection);
      setFullNameInput(profile.fullName);
      setDisplayNameInput(profile.displayName);
      setBirthdayInput(profile.birthday);
      setTimezoneInput(profile.timezone);
      setAvatarColorInput(profile.avatarColor);
      setSbUrlInput(supabaseUrl);
      if (user?.email) {
        setBugContactEmail(user.email);
      }

      if (openPasscodePromptOnMount) {
        setIsPasscodePromptOpen(true);
      }

      fetch(resolveApiUrl('/api/config'))
        .then((r) => r.json())
        .then((data) => {
          setDefaultBankProvider(data.defaultBankProvider === 'plaid' ? 'plaid' : 'stripe');
          setStripePubKeyInput(data.stripePublishableKey || '');
          setStripeConfigured(Boolean(data.stripeConfigured));
          setPlaidConfigured(Boolean(data.plaidConfigured));
          if (
            data.plaidEnv === 'sandbox' ||
            data.plaidEnv === 'development' ||
            data.plaidEnv === 'production'
          ) {
            setPlaidEnvInput(data.plaidEnv);
          }
        })
        .catch(() => {
          // ignore network errors
        });
    }
  }, [isOpen, initialSection, openPasscodePromptOnMount, profile, supabaseUrl]);

  useEffect(() => {
    try {
      localStorage.setItem('greenbar_notifications_v1', JSON.stringify(notifications));
    } catch {
      // ignore
    }
  }, [notifications]);

  // Group accounts by institution for Household -> Institutions
  const groupedInstitutions = useMemo(() => {
    const map = new Map<
      string,
      {
        institution: string;
        displayTitle: string;
        connectionBadge: string;
        lastSynced: string;
        subAccounts: Account[];
      }
    >();

    for (const acc of accounts) {
      const rawInst = acc.institution || 'Manual Account';
      const displayTitle =
        rawInst === 'Goldman Sachs' ? 'Marcus by Goldman Sachs' : rawInst;
      const existing = map.get(displayTitle);
      const badge =
        acc.source === 'stripe'
          ? 'Stripe Financial Connections · Active'
          : acc.source === 'plaid'
          ? 'Plaid Link · Active'
          : 'Active Connection';

      if (!existing) {
        map.set(displayTitle, {
          institution: rawInst,
          displayTitle,
          connectionBadge: badge,
          lastSynced:
            acc.lastSynced === 'Just now' || acc.lastSynced === 'Synced'
              ? 'Updated today'
              : acc.lastSynced || 'Updated today',
          subAccounts: [acc],
        });
      } else {
        existing.subAccounts.push(acc);
        if (acc.source === 'stripe') {
          existing.connectionBadge = 'Stripe Financial Connections · Active';
        }
      }
    }

    return Array.from(map.values());
  }, [accounts]);

  // Unique merchants list for Household -> Merchants
  const uniqueMerchants = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        count: number;
        totalAmount: number;
        category: string;
      }
    >();

    for (const tx of transactions) {
      const name = tx.cleanMerchant || 'Unknown Merchant';
      const cur = map.get(name);
      if (!cur) {
        map.set(name, {
          name,
          count: 1,
          totalAmount: tx.amount,
          category: tx.category,
        });
      } else {
        cur.count += 1;
        cur.totalAmount = Number((cur.totalAmount + tx.amount).toFixed(2));
      }
    }

    let list = Array.from(map.values());
    if (merchantSearch.trim()) {
      const q = merchantSearch.trim().toLowerCase();
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
      );
    }

    if (merchantSort === 'count') {
      list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }

    return list;
  }, [transactions, merchantSearch, merchantSort]);

  if (!isOpen) return null;

  const guardrail = evaluateLiveBankMarginGuardrail({ entitlement, accounts });
  const planBadgeLabel = getPlanTierBadgeLabel(entitlement.planTier);

  const handlePasscodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcodeInput.trim().toUpperCase() === 'CBASS2026') {
      setDevAdminUnlocked(true);
      try {
        localStorage.setItem('greenbar_dev_admin_unlocked_v1', 'true');
      } catch {
        // ignore
      }
      setIsPasscodePromptOpen(false);
      setPasscodeInput('');
      setPasscodeError('');
      setActiveSection('developer_admin');
      onNotify('Developer Admin Vault unlocked');
    } else {
      setPasscodeError('Invalid developer passcode. Enter CBASS2026 to unlock.');
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      fullName: fullNameInput.trim() || 'Alex Morgan',
      displayName: displayNameInput.trim() || 'Alex',
      birthday: birthdayInput || '1992-06-15',
      timezone: timezoneInput || 'America/Denver',
      avatarColor: avatarColorInput || '#00A86B',
    });
    onNotify(`Profile updated · Addressing you as "${displayNameInput.trim() || 'Alex'}"`);
  };

  const handleToggleNotification = (id: string, field: 'inApp' | 'email') => {
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, [field]: !item[field] } : item
      )
    );
  };

  const handleUpdateThreshold = (id: string, amount: number) => {
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, thresholdAmount: amount } : item
      )
    );
  };

  const handleSaveBankSyncConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankConfigFeedback(null);
    try {
      const response = await fetch(resolveApiUrl('/api/bank/configure'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultBankProvider,
          stripePublishableKey: stripePubKeyInput.trim() || undefined,
          stripeSecretKey: stripeSecretKeyInput.trim() || undefined,
          plaidClientId: plaidClientIdInput.trim() || undefined,
          plaidSecret: plaidSecretInput.trim() || undefined,
          plaidEnv: plaidEnvInput,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to save bank sync configuration');
      }
      setStripeConfigured(Boolean(data.stripeConfigured));
      setPlaidConfigured(Boolean(data.plaidConfigured));
      setStripeSecretKeyInput('');
      setPlaidSecretInput('');
      setBankConfigFeedback({
        type: 'ok',
        text: `Bank Sync Router updated (Primary: ${
          defaultBankProvider === 'stripe' ? 'Stripe Financial Connections' : 'Plaid Link'
        }).`,
      });
    } catch (err: unknown) {
      setBankConfigFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save bank configuration',
      });
    }
  };

  const handleSaveSupabaseQuickConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onConnectCustomSupabase) return;
    const res = onConnectCustomSupabase(sbUrlInput, sbAnonKeyInput);
    if (!res.ok) {
      setSbFeedback({
        type: 'err',
        text: res.error || 'Could not connect Supabase project.',
      });
    } else {
      setSbFeedback({
        type: 'ok',
        text: 'Supabase Cloud Vault connected!',
      });
    }
  };

  const handlePurchaseGift = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = giftRecipientEmail.trim() || 'friend@example.com';
    const newCode = `GB-GIFT-${
      selectedGiftTier === 'live_sync_pass' ? 'SYNC' : 'PRO'
    }-${Math.floor(1000 + Math.random() * 9000)}`;

    const newOrder: GiftOrderRecord = {
      id: `gift-${Date.now()}`,
      code: newCode,
      tierLabel:
        selectedGiftTier === 'live_sync_pass'
          ? 'GreenBar Live Sync Pass — 1-Year Gift'
          : 'GreenBar Classic Pro — Lifetime Gift',
      amount: selectedGiftTier === 'live_sync_pass' ? '$19.99' : '$4.99',
      recipientEmail: cleanEmail,
      purchasedAt: new Date().toISOString().slice(0, 10),
      status: 'Active · Ready to Redeem',
    };

    setGiftOrders((prev) => [newOrder, ...prev]);
    setGiftRecipientEmail('');
    setGiftMessage('');
    setShowGiftOrders(true);
    onNotify(`Gift code ${newCode} created via Stripe Checkout + Link for ${cleanEmail}`);
  };

  const ACCOUNT_NAV: Array<{
    id: ConsumerSettingsSection;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
    { id: 'display', label: 'Display', icon: <Monitor className="w-4 h-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'security', label: 'Security', icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  const mobileStoreApp = isMobileStoreApp();

  const HOUSEHOLD_NAV: Array<{
    id: ConsumerSettingsSection;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'institutions', label: 'Institutions', icon: <Landmark className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <Tags className="w-4 h-4" /> },
    { id: 'merchants', label: 'Merchants', icon: <Store className="w-4 h-4" /> },
    { id: 'rules', label: 'Rules', icon: <Wand2 className="w-4 h-4" /> },
    { id: 'data', label: 'Data', icon: <Database className="w-4 h-4" /> },
    {
      id: 'billing',
      label: mobileStoreApp ? 'Account Plan' : 'Billing',
      icon: <CreditCard className="w-4 h-4" />,
    },
    ...(!mobileStoreApp
      ? [{ id: 'gift' as ConsumerSettingsSection, label: 'Gift GreenBar', icon: <Gift className="w-4 h-4" /> }]
      : []),
    ...(enableCustomerReferralsTab
      ? [{ id: 'referrals' as ConsumerSettingsSection, label: 'Referrals', icon: <Share2 className="w-4 h-4" /> }]
      : []),
  ];

  const avatarInitial = (displayNameInput || fullNameInput || 'A')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consumer-settings-title"
      data-testid="consumer-settings-modal"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl max-w-[1160px] w-full h-[88vh] max-h-[860px] flex flex-col overflow-hidden shadow-2xl transition-colors duration-200">
        {/* Top Bar inside Settings */}
        <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="consumer-settings-title"
              className="text-base font-bold text-[#0F172A] dark:text-slate-100"
            >
              Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mobileStoreApp
                ? 'Manage your account profile, household institutions, categories, merchant rules, and account sync'
                : 'Manage your account profile, household institutions, categories, merchant rules, and billing'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            data-testid="close-consumer-settings-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            <span>Done</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-Column Body: Left Navigation Sidebar + Right Content Panel */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* LEFT NAVIGATION SIDEBAR */}
          <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/50 dark:bg-[#0B111E]/70 flex flex-col justify-between overflow-x-auto md:overflow-y-auto p-3 sm:p-4">
            <div className="flex md:flex-col gap-4 md:gap-5 min-w-max md:min-w-0">
              {/* ACCOUNT GROUP */}
              <div className="space-y-1">
                <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Account
                </div>
                <div className="flex md:flex-col gap-1">
                  {ACCOUNT_NAV.map((item) => {
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`settings-nav-${item.id}`}
                        onClick={() => setActiveSection(item.id)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-[#00A86B]/15 text-[#00A86B] dark:text-[#10B981]'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#1E293B]/60'
                        }`}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* HOUSEHOLD GROUP */}
              <div className="space-y-1">
                <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Household
                </div>
                <div className="flex md:flex-col gap-1">
                  {HOUSEHOLD_NAV.map((item) => {
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`settings-nav-${item.id}`}
                        onClick={() => setActiveSection(item.id)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-[#00A86B]/15 text-[#00A86B] dark:text-[#10B981]'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#1E293B]/60'
                        }`}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SUPPORT GROUP */}
              <div className="space-y-1">
                <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Support
                </div>
                <div className="flex md:flex-col gap-1">
                  <button
                    type="button"
                    data-testid="settings-nav-report_bug"
                    onClick={() => setActiveSection('report_bug')}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      activeSection === 'report_bug'
                        ? 'bg-[#00A86B]/15 text-[#00A86B] dark:text-[#10B981]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#1E293B]/60'
                    }`}
                  >
                    <Bug className="w-4 h-4" />
                    <span>Report a Bug</span>
                  </button>
                </div>
              </div>

              {/* HIDDEN DEVELOPER ADMIN TAB (Revealed ONLY after CBASS2026 unlock) */}
              {devAdminUnlocked && (
                <div className="space-y-1 pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                  <button
                    type="button"
                    data-testid="settings-nav-developer-admin"
                    onClick={() => setActiveSection('developer_admin')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      activeSection === 'developer_admin'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-[#F59E0B]'
                        : 'text-amber-700 dark:text-[#F59E0B] hover:bg-amber-500/10'
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                    <span>🔒 Developer Admin</span>
                  </button>
                </div>
              )}
            </div>

            {/* Subtle Footer Text at Bottom of Left Sidebar: "GreenBar v1.0" */}
            <div className="hidden md:flex items-center justify-between pt-4 mt-4 border-t border-[#E2E8F0] dark:border-[#1E293B] px-2">
              <button
                type="button"
                data-testid="greenbar-version-unlock-trigger"
                onClick={() => {
                  if (devAdminUnlocked) {
                    setActiveSection('developer_admin');
                  } else {
                    setPasscodeError('');
                    setPasscodeInput('');
                    setIsPasscodePromptOpen(true);
                  }
                }}
                title="GreenBar Release Version"
                className="text-[11px] font-mono text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
              >
                GreenBar v1.0
              </button>
              {devAdminUnlocked && (
                <span className="text-[10px] font-mono text-[#00A86B] dark:text-[#10B981]">
                  Admin Unlocked
                </span>
              )}
            </div>
          </aside>

          {/* RIGHT CONTENT PANEL */}
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-white dark:bg-[#111A2E] transition-colors duration-200">
            <div key={activeSection} className="tab-fade-slide-enter space-y-6">
            {/* 1. PROFILE SECTION */}
            {activeSection === 'profile' && (
              <div className="max-w-xl space-y-6" data-testid="settings-panel-profile">
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                    Profile
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Personalize how your name, avatar, and timezone appear across GreenBar
                  </p>
                </div>

                {/* Avatar Circle with Edit ⌄ */}
                <div className="flex items-center gap-4">
                  <div
                    className="w-16 h-16 rounded-full text-white text-xl font-bold flex items-center justify-center shrink-0 shadow-sm"
                    style={{ backgroundColor: avatarColorInput }}
                  >
                    {avatarInitial}
                  </div>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowAvatarColorMenu((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 hover:border-[#00A86B] cursor-pointer"
                    >
                      <span>Edit</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                    {showAvatarColorMenu && (
                      <div className="mt-2 flex items-center gap-2 p-2 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E] shadow-lg">
                        {['#00A86B', '#0284C7', '#7C3AED', '#D97706', '#E11D48', '#0F172A'].map(
                          (hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => {
                                setAvatarColorInput(hex);
                                setShowAvatarColorMenu(false);
                              }}
                              className="w-6 h-6 rounded-full border-2 border-white dark:border-slate-800 cursor-pointer"
                              style={{ backgroundColor: hex }}
                              aria-label={`Select avatar color ${hex}`}
                            />
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      data-testid="profile-full-name-input"
                      value={fullNameInput}
                      onChange={(e) => setFullNameInput(e.target.value)}
                      placeholder="Alex Morgan"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Display Name
                    </label>
                    <input
                      type="text"
                      data-testid="profile-display-name-input"
                      value={displayNameInput}
                      onChange={(e) => setDisplayNameInput(e.target.value)}
                      placeholder="Alex"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
                    />
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      We&apos;ll address you by this name in the app and emails
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Birthday
                      </label>
                      <input
                        type="date"
                        data-testid="profile-birthday-input"
                        value={birthdayInput}
                        onChange={(e) => setBirthdayInput(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Timezone
                      </label>
                      <select
                        data-testid="profile-timezone-select"
                        value={timezoneInput}
                        onChange={(e) => setTimezoneInput(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
                      >
                        <option value="America/Denver">America/Denver (Mountain)</option>
                        <option value="America/Los_Angeles">America/Los_Angeles (Pacific)</option>
                        <option value="America/Chicago">America/Chicago (Central)</option>
                        <option value="America/New_York">America/New_York (Eastern)</option>
                        <option value="America/Phoenix">America/Phoenix (Arizona)</option>
                        <option value="Europe/London">Europe/London (GMT/BST)</option>
                        <option value="UTC">UTC</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      data-testid="update-profile-btn"
                      className="px-5 py-2.5 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-colors cursor-pointer"
                    >
                      Update Profile
                    </button>
                  </div>
                </form>

                {/* Delete Account (Required for Apple App Store & Google Play Compliance) */}
                <div className="pt-6 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                  <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/20 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-red-700 dark:text-[#EF4444]">
                        Delete Account
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Permanently delete your GreenBar account, Cloud Vault data, and linked bank connections.
                      </p>
                    </div>
                    {!confirmDeleteAccount ? (
                      <button
                        type="button"
                        data-testid="profile-delete-account-btn"
                        onClick={() => setConfirmDeleteAccount(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Account</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAccount(false)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          data-testid="profile-confirm-delete-account-btn"
                          onClick={() => {
                            onWipeAllData();
                            setConfirmDeleteAccount(false);
                            onClose();
                            onLockToWelcomeScreen();
                          }}
                          className="px-3.5 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                        >
                          Confirm Account Deletion
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 2. DISPLAY SECTION */}
            {activeSection === 'display' && (
              <div className="max-w-xl space-y-6" data-testid="settings-panel-display">
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                    Display
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Configure your visual theme and screen-sharing privacy mode
                  </p>
                </div>

                {/* Visual Appearance Selector */}
                <div className="space-y-3">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-slate-200">
                    Visual Appearance
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <button
                      type="button"
                      data-testid="appearance-classic-light-btn"
                      onClick={() => onSetTheme(false)}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                        !retroDark
                          ? 'border-2 border-[#00A86B] bg-emerald-50/30 dark:bg-[#0B111E]'
                          : 'border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                          ☀️ Classic Light
                        </span>
                        {!retroDark && (
                          <span className="text-xs font-bold text-[#00A86B]">Active</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Crisp white surfaces with classic emerald and amber accents
                      </p>
                    </button>

                    <button
                      type="button"
                      data-testid="appearance-noir-dark-btn"
                      onClick={() => onSetTheme(true)}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                        retroDark
                          ? 'border-2 border-[#10B981] bg-emerald-950/30'
                          : 'border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                          🌙 Noir Mogul Dark
                        </span>
                        {retroDark && (
                          <span className="text-xs font-bold text-[#10B981]">Active</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Deep navy slate canvas with glowing emerald and tabular readouts
                      </p>
                    </button>
                  </div>
                </div>

                {/* Demo Mode — Hide your numbers Toggle Switch */}
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E] flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                      Demo Mode — Hide your numbers
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Mask balances and amounts so you can show GreenBar to others
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={demoModeHideNumbers}
                    data-testid="toggle-demo-mode-hide-numbers"
                    onClick={onToggleDemoModeHideNumbers}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 cursor-pointer ${
                      demoModeHideNumbers ? 'bg-[#00A86B]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                        demoModeHideNumbers ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            )}

            {/* 3. NOTIFICATIONS SECTION */}
            {activeSection === 'notifications' && (
              <div className="max-w-2xl space-y-6" data-testid="settings-panel-notifications">
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                    Notifications
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Choose which alerts you receive in-app and by email
                  </p>
                </div>

                {(
                  [
                    'Accounts',
                    'Transactions',
                    'Investments & Budget',
                    'Bill Sync & Recurring',
                    'Goals & Other',
                  ] as const
                ).map((groupName) => {
                  const groupItems = notifications.filter((n) => n.group === groupName);
                  return (
                    <div
                      key={groupName}
                      className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between">
                        <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                          {groupName}
                        </span>
                        <div className="flex items-center gap-6 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          <span>In-App</span>
                          <span>Email</span>
                        </div>
                      </div>

                      <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                        {groupItems.map((item) => (
                          <div
                            key={item.id}
                            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#111A2E]"
                          >
                            <div className="space-y-1.5">
                              <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                                {item.label}
                              </div>
                              {item.subtitle && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.subtitle}
                                </div>
                              )}
                              {item.hasThresholdInput && (
                                <div className="flex items-center gap-2 pt-1">
                                  <span className="text-[11px] font-semibold text-slate-500">
                                    Minimum amount ($):
                                  </span>
                                  <input
                                    type="number"
                                    value={item.thresholdAmount ?? 500}
                                    onChange={(e) =>
                                      handleUpdateThreshold(
                                        item.id,
                                        Math.max(1, parseFloat(e.target.value) || 0)
                                      )
                                    }
                                    className="w-24 px-2.5 py-1 text-xs font-mono rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onNotify(
                                        `Saved $${item.thresholdAmount ?? 500} threshold for ${item.label}`
                                      )
                                    }
                                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded cursor-pointer"
                                  >
                                    Save
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-6 shrink-0 self-end sm:self-center">
                              {/* In-App Switch */}
                              <button
                                type="button"
                                role="switch"
                                aria-checked={item.inApp}
                                aria-label={`${item.label} In-App notification`}
                                onClick={() => handleToggleNotification(item.id, 'inApp')}
                                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                                  item.inApp ? 'bg-[#00A86B]' : 'bg-slate-300 dark:bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                                    item.inApp ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                                />
                              </button>

                              {/* Email Switch */}
                              <button
                                type="button"
                                role="switch"
                                aria-checked={item.email}
                                aria-label={`${item.label} Email notification`}
                                onClick={() => handleToggleNotification(item.id, 'email')}
                                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                                  item.email ? 'bg-[#00A86B]' : 'bg-slate-300 dark:bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                                    item.email ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 4. SECURITY SECTION */}
            {activeSection === 'security' && (
              <div className="max-w-xl space-y-6" data-testid="settings-panel-security">
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                    Security
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Cloud Vault encryption, optional app PIN lock, and active session status
                  </p>
                </div>

                {/* Cloud Vault Encryption Status */}
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#00A86B] dark:text-[#10B981]">
                      256-Bit Cloud Vault &amp; Local-First Protection
                    </span>
                    <span className="text-xs font-mono font-bold text-[#00A86B] dark:text-[#10B981]">
                      {user ? 'Cloud Synced' : 'Local Vault Active'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Your financial ledger is stored locally with zero third-party ad tracking. When
                    signed into GreenBar Cloud Vault, your data is protected by row-level security.
                  </p>
                </div>

                {/* Optional 4-Digit App PIN Lock */}
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E] space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                        4-Digit App PIN Lock
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Require a 4-digit PIN when unlocking GreenBar on this device
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={pinLockEnabled}
                      onClick={() => {
                        const next = !pinLockEnabled;
                        setPinLockEnabled(next);
                        try {
                          localStorage.setItem('greenbar_pin_lock_enabled_v1', String(next));
                        } catch {
                          // ignore
                        }
                        onNotify(next ? '4-Digit App PIN Lock enabled' : 'App PIN Lock disabled');
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                        pinLockEnabled ? 'bg-[#00A86B]' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                          pinLockEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {pinLockEnabled && (
                    <div className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Active 4-Digit PIN:
                      </label>
                      <input
                        type="password"
                        maxLength={4}
                        value={pinCode}
                        onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="w-20 px-2.5 py-1 text-xs font-mono text-center rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#111A2E]"
                      />
                      <button
                        type="button"
                        onClick={() => onNotify('Updated 4-digit security PIN')}
                        className="px-3 py-1 text-xs font-bold text-white bg-[#00A86B] rounded cursor-pointer"
                      >
                        Update PIN
                      </button>
                    </div>
                  )}
                </div>

                {/* Active Device Session Info */}
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      Current Device Session · {profile.timezone}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {user ? `Signed in as ${user.email}` : 'Local browser session'} · Active now
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLockToWelcomeScreen();
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#111A2E] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-lg cursor-pointer"
                  >
                    Lock Session
                  </button>
                </div>
              </div>
            )}

            {/* 5. INSTITUTIONS SECTION */}
            {activeSection === 'institutions' && (
              <div className="max-w-2xl space-y-5" data-testid="settings-panel-institutions">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                      Institutions
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {groupedInstitutions.length} linked financial institutions ·{' '}
                      {accounts.length} total accounts
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAddAccountModal();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Institution</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {groupedInstitutions.map((group) => (
                    <div
                      key={group.displayTitle}
                      className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden bg-white dark:bg-[#0B111E]"
                    >
                      <div className="px-4 py-3 bg-slate-50 dark:bg-[#111A2E] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                              {group.displayTitle}
                            </span>
                            <span className="text-[11px] font-semibold text-[#00A86B] dark:text-[#10B981]">
                              · {group.connectionBadge}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {group.lastSynced}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onRefreshInstitution(group.institution)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#00A86B] rounded-md cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3 text-[#00A86B]" />
                            <span>Refresh</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDisconnectInstitution(group.institution)}
                            className="px-2.5 py-1 text-xs font-semibold text-red-600 dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md cursor-pointer"
                          >
                            Disconnect
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                        {group.subAccounts.map((acc) => (
                          <div
                            key={acc.id}
                            className="px-4 py-2.5 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                                {acc.name}
                              </span>
                              <span className="ml-2 font-mono text-slate-400">
                                ••{acc.mask}
                              </span>
                            </div>
                            <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-slate-100">
                              {acc.type === 'credit' ? '-' : ''}$
                              {acc.balance.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                              })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 6. CATEGORIES SECTION */}
            {activeSection === 'categories' && (
              <div className="max-w-2xl space-y-6" data-testid="settings-panel-categories">
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                    Categories
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Organize your income and expense categories with custom icons
                  </p>
                </div>

                {/* Income Categories Group */}
                <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      Income
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNewIncomeForm((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Create Category</span>
                    </button>
                  </div>

                  {showNewIncomeForm && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = newIncomeCatName.trim();
                        if (!clean) return;
                        setCustomIncomeCats((prev) => [...prev, { name: clean, emoji: '💵' }]);
                        onAddCategory(clean, 'Income', '💵');
                        setNewIncomeCatName('');
                        setShowNewIncomeForm(false);
                      }}
                      className="p-3 bg-emerald-50/40 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-2"
                    >
                      <input
                        type="text"
                        required
                        value={newIncomeCatName}
                        onChange={(e) => setNewIncomeCatName(e.target.value)}
                        placeholder="New income category name (e.g. Dividends)"
                        className="flex-1 px-3 py-1.5 text-xs rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-bold text-white bg-[#00A86B] rounded cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                  )}

                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {customIncomeCats.map((cat) => (
                      <div
                        key={cat.name}
                        className="px-4 py-2.5 flex items-center justify-between text-xs bg-white dark:bg-[#111A2E]"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-base">{cat.emoji}</span>
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                            {cat.name}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">Income</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Expenses Categories Group */}
                <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      Expenses
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNewExpenseForm((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Create Category</span>
                    </button>
                  </div>

                  {showNewExpenseForm && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = newExpenseCatName.trim();
                        if (!clean) return;
                        onAddCategory(clean, 'Expenses', '🏷️');
                        setNewExpenseCatName('');
                        setShowNewExpenseForm(false);
                      }}
                      className="p-3 bg-emerald-50/40 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-2"
                    >
                      <input
                        type="text"
                        required
                        value={newExpenseCatName}
                        onChange={(e) => setNewExpenseCatName(e.target.value)}
                        placeholder="New expense category name (e.g. Pet Care)"
                        className="flex-1 px-3 py-1.5 text-xs rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-bold text-white bg-[#00A86B] rounded cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                  )}

                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {budgets.map((b) => (
                      <div
                        key={b.id}
                        className="px-4 py-2.5 flex items-center justify-between text-xs bg-white dark:bg-[#111A2E]"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-base">
                            {EXPENSE_CATEGORY_EMOJI_MAP[b.category] || '🏷️'}
                          </span>
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                            {b.category === 'Auto/Transport' ? 'Auto & Transport' : b.category}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">
                          ${b.monthlyLimit.toLocaleString('en-US')}/mo
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 7. MERCHANTS SECTION */}
            {activeSection === 'merchants' && (
              <div className="max-w-2xl space-y-5" data-testid="settings-panel-merchants">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                      {uniqueMerchants.length} Merchants
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Search and edit clean merchant display names across your ledger
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={merchantSearch}
                        onChange={(e) => setMerchantSearch(e.target.value)}
                        placeholder="Search merchants..."
                        className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                      />
                    </div>

                    <select
                      value={merchantSort}
                      onChange={(e) => setMerchantSort(e.target.value as 'count' | 'alpha')}
                      aria-label="Sort merchants"
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                    >
                      <option value="count">Transaction count ⌄</option>
                      <option value="alpha">Alphabetical</option>
                    </select>
                  </div>
                </div>

                <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#E2E8F0] dark:divide-[#1E293B] overflow-hidden">
                  {uniqueMerchants.map((m) => {
                    const isEditing = editingMerchant === m.name;
                    const initials = m.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w.charAt(0))
                      .join('')
                      .toUpperCase();

                    return (
                      <div
                        key={m.name}
                        className="px-4 py-3 flex items-center justify-between gap-3 bg-white dark:bg-[#111A2E]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] text-xs font-bold text-[#00A86B] dark:text-[#10B981] inline-flex items-center justify-center shrink-0">
                            {initials}
                          </span>

                          {isEditing ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={editingMerchantValue}
                                onChange={(e) => setEditingMerchantValue(e.target.value)}
                                className="px-2.5 py-1 text-xs rounded border border-[#00A86B] bg-slate-50 dark:bg-[#0B111E]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const nextName = editingMerchantValue.trim();
                                  if (nextName && nextName !== m.name) {
                                    onRenameMerchant(m.name, nextName);
                                  }
                                  setEditingMerchant(null);
                                }}
                                className="px-2.5 py-1 text-xs font-bold text-white bg-[#00A86B] rounded cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                                {m.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {m.count} {m.count === 1 ? 'transaction' : 'transactions'} ·{' '}
                                {m.category}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                            ${m.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMerchant(m.name);
                                setEditingMerchantValue(m.name);
                              }}
                              aria-label={`Edit merchant ${m.name}`}
                              className="p-1.5 text-slate-400 hover:text-[#00A86B] rounded cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 8. RULES SECTION */}
            {activeSection === 'rules' && (
              <div className="max-w-2xl space-y-5" data-testid="settings-panel-rules">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                      Rules ({rules.length})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Automatic merchant categorization rules applied to every statement and bank sync
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddRuleForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Rule</span>
                  </button>
                </div>

                {showAddRuleForm && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!rulePatternInput.trim() || !ruleCleanMerchantInput.trim()) return;
                      onAddRule(
                        rulePatternInput.trim().toUpperCase(),
                        ruleCleanMerchantInput.trim(),
                        ruleCategoryInput
                      );
                      setRulePatternInput('');
                      setRuleCleanMerchantInput('');
                      setShowAddRuleForm(false);
                    }}
                    className="p-4 rounded-xl border border-[#00A86B]/40 bg-emerald-50/30 dark:bg-[#0B111E] space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          If merchant contains
                        </label>
                        <input
                          type="text"
                          required
                          value={rulePatternInput}
                          onChange={(e) => setRulePatternInput(e.target.value)}
                          placeholder="e.g. WHOLEFDS"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Rename to
                        </label>
                        <input
                          type="text"
                          required
                          value={ruleCleanMerchantInput}
                          onChange={(e) => setRuleCleanMerchantInput(e.target.value)}
                          placeholder="e.g. Whole Foods Market"
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Categorize as
                        </label>
                        <select
                          value={ruleCategoryInput}
                          onChange={(e) => setRuleCategoryInput(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                        >
                          {budgets.map((b) => (
                            <option key={b.id} value={b.category}>
                              {b.category}
                            </option>
                          ))}
                          <option value="Income">Income</option>
                          <option value="Transfer">Transfer</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddRuleForm(false)}
                        className="px-3 py-1.5 text-xs text-slate-500 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 text-xs font-bold text-white bg-[#00A86B] rounded cursor-pointer"
                      >
                        Save Rule
                      </button>
                    </div>
                  </form>
                )}

                <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#E2E8F0] dark:divide-[#1E293B] overflow-hidden">
                  {rules.map((rule) => (
                    <div
                      key={rule.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs bg-white dark:bg-[#111A2E]"
                    >
                      <div className="space-y-0.5">
                        <div>
                          <span className="text-slate-500">If merchant contains </span>
                          <span className="font-mono font-bold text-[#0F172A] dark:text-slate-100">
                            &ldquo;{rule.merchantPattern}&rdquo;
                          </span>
                          <span className="text-slate-500"> → Categorize as </span>
                          <span className="font-bold text-[#00A86B] dark:text-[#10B981]">
                            {rule.category}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Clean Merchant Name: {rule.cleanMerchant}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteRule(rule.id)}
                        aria-label={`Delete rule ${rule.cleanMerchant}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 9. DATA SECTION */}
            {activeSection === 'data' && (
              <div className="max-w-xl space-y-5" data-testid="settings-panel-data">
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                    Data
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Export your ledger to CSV or JSON, restore from a backup, or reset your data
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    data-testid="data-export-csv-btn"
                    onClick={onExportTransactionsCsv}
                    className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] hover:border-[#00A86B] text-left space-y-1 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      <Download className="w-4 h-4 text-[#00A86B]" />
                      <span>Export Transactions to CSV</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Download all {transactions.length} transactions in standard spreadsheet format
                    </p>
                  </button>

                  <button
                    type="button"
                    data-testid="data-export-json-btn"
                    onClick={onExportJson}
                    className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] hover:border-[#00A86B] text-left space-y-1 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      <Download className="w-4 h-4 text-[#00A86B]" />
                      <span>Download Encrypted JSON Backup</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Save a complete portable snapshot of accounts, budgets, goals &amp; rules
                    </p>
                  </button>

                  <label className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] hover:border-[#00A86B] text-left space-y-1 transition-colors cursor-pointer">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      <Upload className="w-4 h-4 text-[#00A86B]" />
                      <span>Restore from Backup</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Import a previously downloaded GreenBar .json backup file
                    </p>
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          onRestoreFromBackupJson(String(reader.result || ''));
                        };
                        reader.readAsText(file);
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    data-testid="data-reset-demo-btn"
                    onClick={() => {
                      onResetToDemo();
                      onClose();
                    }}
                    className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] hover:border-[#F59E0B] text-left space-y-1 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      <RotateCcw className="w-4 h-4 text-[#F59E0B]" />
                      <span>Clear Demo Data / Start Fresh</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Restore baseline demo accounts or reset your local ledger state
                    </p>
                  </button>
                </div>

                {/* Delete Account & Wipe All Data */}
                <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/20 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-red-700 dark:text-[#EF4444]">
                        Delete Account &amp; Wipe All Data
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Permanently erase all local accounts, Cloud Vault rows, and disconnect linked
                        bank feeds
                      </p>
                    </div>
                    {!confirmDeleteAccount ? (
                      <button
                        type="button"
                        data-testid="data-delete-account-wipe-btn"
                        onClick={() => setConfirmDeleteAccount(true)}
                        className="px-3.5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg shrink-0 cursor-pointer"
                      >
                        Delete Account &amp; Wipe All Data
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAccount(false)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onWipeAllData();
                            setConfirmDeleteAccount(false);
                            onClose();
                          }}
                          className="px-3.5 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                        >
                          Confirm Permanent Wipe
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 10. BILLING SECTION */}
            {activeSection === 'billing' && (
              <div className="max-w-2xl space-y-6" data-testid="settings-panel-billing">
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                    {mobileStoreApp ? 'Account Plan & Sync' : 'Billing'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {mobileStoreApp
                      ? 'View your synced GreenBar account tier and unlocked features'
                      : 'Manage your GreenBar plan, payment method, and Stripe receipts'}
                  </p>
                </div>

                {mobileStoreApp ? (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E]">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Current Plan
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#00A86B] dark:text-[#10B981]">
                        {entitlement.planTier === 'live_sync_pass'
                          ? 'Live Bank Sync Pass — Active'
                          : entitlement.planTier === 'classic_pro'
                          ? 'Classic Pro Lifetime — Active'
                          : 'Free Tier'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {entitlement.planTier === 'live_sync_pass'
                          ? `${guardrail.usedInstitutionsCount} of 3 Live Banks Used`
                          : 'Synced via your GreenBar Cloud Vault account'}
                      </div>
                    </div>

                    <div
                      data-testid="settings-mobile-store-compliance-notice"
                      className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E] space-y-3"
                    >
                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {MOBILE_STORE_SYNC_MESSAGE}
                      </p>
                      {user?.email ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Signed in as{' '}
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                            {user.email}
                          </span>
                        </div>
                      ) : onOpenAuthModal ? (
                        <button
                          type="button"
                          data-testid="settings-mobile-store-signin-btn"
                          onClick={onOpenAuthModal}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-colors cursor-pointer"
                        >
                          Sign In to Sync Account
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Plan Summary Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E]">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Current Plan
                        </div>
                        <div className="mt-1 text-sm font-bold text-[#00A86B] dark:text-[#10B981]">
                          {entitlement.planTier === 'live_sync_pass'
                            ? 'Live Bank Sync Pass — Active'
                            : entitlement.planTier === 'classic_pro'
                            ? 'Classic Pro Lifetime — Active'
                            : 'Free Tier'}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {entitlement.planTier === 'live_sync_pass'
                            ? `${guardrail.usedInstitutionsCount} of 3 Live Banks Used`
                            : 'Unlimited PDF/CSV drops'}
                        </div>
                      </div>

                      <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E]">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Payment Method
                        </div>
                        <div className="mt-1 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                          {entitlement.planTier === 'free'
                            ? 'No card required'
                            : 'Card ending in •••• 4242'}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          Secured via Stripe Checkout &amp; Link
                        </div>
                      </div>

                      <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E]">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Next Payment
                        </div>
                        <div className="mt-1 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                          {entitlement.planTier === 'live_sync_pass'
                            ? 'Dec 7, 2027 ($19.99)'
                            : entitlement.planTier === 'classic_pro'
                            ? 'None (Owned Forever)'
                            : '$0.00'}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          Zero bloated monthly fees
                        </div>
                      </div>
                    </div>

                    {/* Upgrade / Manage Subscription (Stripe Portal) Action */}
                    <div className="p-4 rounded-xl border border-[#00A86B]/30 bg-emerald-50/40 dark:bg-[#0B111E] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                            Upgrade or Manage Your GreenBar Plan
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Unlock Classic Pro ($4.99 One-Time) or Live Bank Sync Pass ($19.99/Year — 80%
                            cheaper than Monarch)
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid="billing-open-upgrade-portal-btn"
                          onClick={() => {
                            onClose();
                            onOpenUpgradeModal();
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] active:scale-[0.98] rounded-lg transition-all cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>Compare Plans &amp; Manage Subscription</span>
                        </button>
                      </div>

                      <div className="pt-2 border-t border-[#00A86B]/20 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          data-testid="billing-checkout-classic-pro-btn"
                          data-payment-link={buildStripePaymentLinkUrl('classic_pro', user)}
                          onClick={() => launchStripeCheckout('classic_pro', user)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0F172A] bg-[#F59E0B] hover:bg-[#d97706] active:scale-[0.98] rounded-lg transition-all cursor-pointer"
                        >
                          <span>Unlock $4.99 One-Time (Unlimited PDF Drops)</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          data-testid="billing-checkout-live-sync-pass-btn"
                          data-payment-link={buildStripePaymentLinkUrl('live_sync_pass', user)}
                          onClick={() => launchStripeCheckout('live_sync_pass', user)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] active:scale-[0.98] rounded-lg transition-all cursor-pointer"
                        >
                          <span>Unlock $19.99/yr (GreenBar Pro Annual)</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Receipts History Card */}
                    <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
                      <div className="px-4 py-3 bg-slate-50 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between">
                        <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                          Receipts
                        </span>
                        <span className="text-[11px] text-slate-400">Stripe Verified Invoices</span>
                      </div>
                      <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                        <div className="px-4 py-3 flex items-center justify-between text-xs bg-white dark:bg-[#111A2E]">
                          <div>
                            <div className="font-bold text-[#0F172A] dark:text-slate-100">
                              {entitlement.planTier === 'live_sync_pass'
                                ? 'GreenBar Live Bank Sync Pass (Annual)'
                                : 'GreenBar Classic Pro — Lifetime Unlock'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              2026-12-07 · Invoice #GB-2026-8841
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-[#0F172A] dark:text-slate-100">
                              {entitlement.planTier === 'live_sync_pass' ? '$19.99' : '$4.99'}
                            </span>
                            <span className="text-[11px] font-semibold text-[#00A86B] dark:text-[#10B981]">
                              Paid
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 11. GIFT GREENBAR SECTION (Hidden in native mobile store apps) */}
            {activeSection === 'gift' && !mobileStoreApp && (
              <div className="max-w-xl space-y-6" data-testid="settings-panel-gift">
                <div className="p-6 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/60 dark:bg-[#0B111E] space-y-5">
                  <div className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 border border-[#00A86B]/30 flex items-center justify-center shrink-0">
                      <Gift className="w-7 h-7 text-[#00A86B] dark:text-[#10B981]" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                        Gift GreenBar Pro
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        Give a friend or family member financial clarity without bloated monthly
                        subscriptions. Instant gift code checkout via Stripe Checkout + Stripe Link.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handlePurchaseGift} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedGiftTier('classic_pro')}
                        className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          selectedGiftTier === 'classic_pro'
                            ? 'border-2 border-[#F59E0B] bg-amber-50/40 dark:bg-[#111A2E]'
                            : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E]'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                          $4.99 Classic Pro Gift
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Pay once, lifetime unlock
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedGiftTier('live_sync_pass')}
                        className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          selectedGiftTier === 'live_sync_pass'
                            ? 'border-2 border-[#00A86B] bg-emerald-50/40 dark:bg-[#111A2E]'
                            : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E]'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                          $19.99/yr Live Sync Pass Gift
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          1 full year of automated bank sync
                        </div>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Recipient Email
                      </label>
                      <input
                        type="email"
                        required
                        value={giftRecipientEmail}
                        onChange={(e) => setGiftRecipientEmail(e.target.value)}
                        placeholder="friend@example.com"
                        className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Personal Note (Optional)
                      </label>
                      <input
                        type="text"
                        value={giftMessage}
                        onChange={(e) => setGiftMessage(e.target.value)}
                        placeholder="Here's to crushing your 2026 savings goals!"
                        className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                      />
                    </div>

                    <button
                      type="submit"
                      data-testid="purchase-gift-btn"
                      className="w-full py-2.5 px-4 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-xl transition-colors cursor-pointer"
                    >
                      Buy Gift with Stripe Checkout ({selectedGiftTier === 'live_sync_pass' ? '$19.99' : '$4.99'})
                    </button>
                  </form>
                </div>

                {/* Bought a gift? View your gift orders */}
                <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowGiftOrders((prev) => !prev)}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-[#0B111E] flex items-center justify-between text-xs font-bold text-[#0F172A] dark:text-slate-100 cursor-pointer"
                  >
                    <span>Bought a gift? View your gift orders ({giftOrders.length})</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${
                        showGiftOrders ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showGiftOrders && (
                    <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                      {giftOrders.map((ord) => (
                        <div
                          key={ord.id}
                          className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs bg-white dark:bg-[#111A2E]"
                        >
                          <div>
                            <div className="font-bold text-[#0F172A] dark:text-slate-100">
                              {ord.tierLabel} ({ord.amount})
                            </div>
                            <div className="text-[11px] text-slate-500">
                              To: {ord.recipientEmail} · {ord.purchasedAt}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono font-bold text-[#00A86B] dark:text-[#10B981]">
                              {ord.code}
                            </div>
                            <div className="text-[11px] text-slate-400">{ord.status}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 12. REFERRALS SECTION */}
            {activeSection === 'referrals' && (
              <div className="max-w-xl space-y-6" data-testid="settings-panel-referrals">
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                    Give 20% off, Get $5
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Invite friends to GreenBar. They get 20% off Live Bank Sync Pass and you earn $5
                    in credit.
                  </p>
                </div>

                {/* Copy Referral Link + Share Buttons */}
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] space-y-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={`https://greenbar.app/r/${(displayNameInput || 'alex')
                        .toLowerCase()
                        .replace(/[^a-z0-9]/g, '')}-2026`}
                      className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-[#0F172A] dark:text-slate-100"
                    />
                    <button
                      type="button"
                      data-testid="copy-referral-link-btn"
                      onClick={() => {
                        setCopiedReferralLink(true);
                        onNotify('Referral link copied to clipboard');
                        setTimeout(() => setCopiedReferralLink(false), 2500);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg shrink-0 cursor-pointer"
                    >
                      {copiedReferralLink ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy referral link</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onNotify('Prepared SMS referral invite')}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-slate-700 dark:text-slate-200 hover:border-[#00A86B] cursor-pointer"
                    >
                      Share via text
                    </button>
                    <button
                      type="button"
                      onClick={() => onNotify('Prepared email referral invite')}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-slate-700 dark:text-slate-200 hover:border-[#00A86B] cursor-pointer"
                    >
                      Share via email
                    </button>
                    <button
                      type="button"
                      onClick={() => onNotify('Shared referral link')}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-slate-700 dark:text-slate-200 hover:border-[#00A86B] cursor-pointer"
                    >
                      X / Social
                    </button>
                  </div>
                </div>

                {/* 3-Column Stats Bar */}
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E]">
                    <div className="text-base font-extrabold font-mono text-[#00A86B] dark:text-[#10B981]">
                      $0
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Earned in 2026</div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E]">
                    <div className="text-base font-extrabold font-mono text-[#0F172A] dark:text-slate-100">
                      0
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Pending</div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E]">
                    <div className="text-base font-extrabold font-mono text-[#0F172A] dark:text-slate-100">
                      0
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Completed</div>
                  </div>
                </div>

                {/* 3-Step "How it works" Card */}
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/60 dark:bg-[#0B111E] space-y-2.5">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                    How it works
                  </div>
                  <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <li>
                      <strong className="text-[#0F172A] dark:text-slate-100">1. Share your link:</strong>{' '}
                      Send your unique invite link to friends tired of $100/yr budgeting apps.
                    </li>
                    <li>
                      <strong className="text-[#0F172A] dark:text-slate-100">2. They save 20%:</strong>{' '}
                      Your friend gets 20% off their first year of GreenBar Live Bank Sync Pass.
                    </li>
                    <li>
                      <strong className="text-[#0F172A] dark:text-slate-100">3. You get $5:</strong>{' '}
                      Receive a $5 reward credit for every completed referral.
                    </li>
                  </ol>
                </div>
              </div>
            )}

            {/* 13. SUPPORT -> REPORT A BUG */}
            {activeSection === 'report_bug' && (
              <div className="max-w-xl space-y-6" data-testid="settings-panel-report-bug">
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                    Report a Bug
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Spotted a bug or have a feature suggestion? Send a report directly to the GreenBar team.
                  </p>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const cleanDesc = bugDescription.trim();
                    if (!cleanDesc) return;
                    setBugSubmitting(true);
                    setBugSubmissionNotice(null);

                    const diagnosticsPayload = bugIncludeDiagnostics
                      ? {
                          app_version: 'GreenBar v1.0',
                          active_theme: retroDark ? 'Noir Mogul Dark' : 'Classic Light',
                          screen_size:
                            typeof window !== 'undefined'
                              ? `${window.innerWidth}x${window.innerHeight}`
                              : 'unknown',
                          browser_user_agent:
                            typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
                        }
                      : null;

                    const res = await submitBugReportToSupabase({
                      issue_type: bugIssueType,
                      description: cleanDesc,
                      steps_to_reproduce: bugSteps.trim() || undefined,
                      contact_email: bugContactEmail.trim() || undefined,
                      include_diagnostics: bugIncludeDiagnostics,
                      diagnostics_payload: diagnosticsPayload,
                      user_id: user?.id || null,
                    });

                    setBugSubmitting(false);
                    setBugDescription('');
                    setBugSteps('');
                    const confirmText = res.savedToSupabase
                      ? `Bug report (${res.reportId}) saved to GreenBar Cloud Vault — thank you!`
                      : `Bug report (${res.reportId}) logged and queued — thank you!`;
                    setBugSubmissionNotice(confirmText);
                    onNotify(confirmText);
                  }}
                  className="p-5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/50 dark:bg-[#0B111E]/70 space-y-4"
                >
                  {/* Issue Type Dropdown */}
                  <div>
                    <label
                      htmlFor="bug-issue-type"
                      className="block text-xs font-bold text-[#0F172A] dark:text-slate-200 mb-1.5"
                    >
                      Issue Type
                    </label>
                    <select
                      id="bug-issue-type"
                      data-testid="bug-report-issue-type"
                      value={bugIssueType}
                      onChange={(e) => setBugIssueType(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
                    >
                      <option value="UI / Visual Bug">UI / Visual Bug</option>
                      <option value="Bank Sync Issue">Bank Sync Issue</option>
                      <option value="PDF / CSV Import Issue">PDF / CSV Import Issue</option>
                      <option value="Calculation / Budget Math">Calculation / Budget Math</option>
                      <option value="Feature Request">Feature Request</option>
                    </select>
                  </div>

                  {/* What happened? Textarea */}
                  <div>
                    <label
                      htmlFor="bug-description"
                      className="block text-xs font-bold text-[#0F172A] dark:text-slate-200 mb-1.5"
                    >
                      What happened?
                    </label>
                    <textarea
                      id="bug-description"
                      required
                      rows={4}
                      data-testid="bug-report-description"
                      value={bugDescription}
                      onChange={(e) => setBugDescription(e.target.value)}
                      placeholder="Describe what you expected to happen and what occurred instead..."
                      className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
                    />
                  </div>

                  {/* Steps to reproduce (optional) */}
                  <div>
                    <label
                      htmlFor="bug-steps"
                      className="block text-xs font-bold text-[#0F172A] dark:text-slate-200 mb-1.5"
                    >
                      Steps to reproduce <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <textarea
                      id="bug-steps"
                      rows={2}
                      data-testid="bug-report-steps"
                      value={bugSteps}
                      onChange={(e) => setBugSteps(e.target.value)}
                      placeholder="1. Open Transactions tab -> 2. Click..."
                      className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
                    />
                  </div>

                  {/* Contact Email (auto-filled if signed in, optional) */}
                  <div>
                    <label
                      htmlFor="bug-contact-email"
                      className="block text-xs font-bold text-[#0F172A] dark:text-slate-200 mb-1.5"
                    >
                      Contact Email <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      id="bug-contact-email"
                      type="email"
                      data-testid="bug-report-email"
                      value={bugContactEmail}
                      onChange={(e) => setBugContactEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
                    />
                  </div>

                  {/* Diagnostic Info Checkbox (checked by default) */}
                  <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      data-testid="bug-report-diagnostics-checkbox"
                      checked={bugIncludeDiagnostics}
                      onChange={(e) => setBugIncludeDiagnostics(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Include anonymous diagnostic info (App v1.0, active theme, screen size, browser — never includes account balances or transactions)
                    </span>
                  </label>

                  {bugSubmissionNotice && (
                    <div
                      data-testid="bug-report-confirmation"
                      className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-[#00A86B]/40 text-xs font-semibold text-[#00A86B] dark:text-[#10B981] flex items-center gap-2"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{bugSubmissionNotice}</span>
                    </div>
                  )}

                  {/* Submit Bug Report + Email Support mailto fallback */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="submit"
                      disabled={bugSubmitting || !bugDescription.trim()}
                      data-testid="bug-report-submit-btn"
                      className="px-5 py-2.5 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                    >
                      {bugSubmitting ? 'Submitting Report...' : 'Submit Bug Report'}
                    </button>

                    <a
                      href={`mailto:support@greenbar.app?subject=${encodeURIComponent(
                        `[GreenBar Bug Report] ${bugIssueType}`
                      )}&body=${encodeURIComponent(
                        `${bugDescription || 'Describe issue here...'}\n\nSteps to reproduce:\n${
                          bugSteps || 'N/A'
                        }\n\nDiagnostics: GreenBar v1.0 (${
                          retroDark ? 'Noir Dark' : 'Classic Light'
                        })`
                      )}`}
                      data-testid="bug-report-email-fallback"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#00A86B] dark:hover:text-[#10B981] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email Support</span>
                    </a>
                  </div>
                </form>
              </div>
            )}

            {/* 14. PASSCODE-PROTECTED DEVELOPER ADMIN VAULT (CBASS2026) */}
            {activeSection === 'developer_admin' && devAdminUnlocked && (
              <div className="max-w-2xl space-y-6" data-testid="settings-panel-developer-admin">
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                  <div>
                    <div className="text-xs font-mono font-bold text-[#F59E0B]">
                      PASSCODE VERIFIED (CBASS2026)
                    </div>
                    <h3 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
                      🔒 Developer Admin Vault
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDevAdminUnlocked(false);
                      try {
                        localStorage.removeItem('greenbar_dev_admin_unlocked_v1');
                      } catch {
                        // ignore
                      }
                      setActiveSection('profile');
                      onNotify('Developer Admin Vault locked');
                    }}
                    className="px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#0B111E] rounded-lg cursor-pointer"
                  >
                    Lock Vault
                  </button>
                </div>

                {/* 1. Stripe & Plaid Bank Sync API Configuration */}
                <form
                  onSubmit={handleSaveBankSyncConfig}
                  className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      1. Stripe Financial Connections &amp; Plaid Link Configuration
                    </span>
                    <span className="text-[11px] font-mono text-[#00A86B]">
                      Primary: {defaultBankProvider.toUpperCase()}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDefaultBankProvider('stripe')}
                      className={`px-3 py-1.5 text-xs font-bold rounded border cursor-pointer ${
                        defaultBankProvider === 'stripe'
                          ? 'bg-[#00A86B] text-white border-[#00A86B]'
                          : 'bg-white dark:bg-[#111A2E] text-slate-600 dark:text-slate-300 border-slate-300 dark:border-[#1E293B]'
                      }`}
                    >
                      Stripe (Frontrunner)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDefaultBankProvider('plaid')}
                      className={`px-3 py-1.5 text-xs font-bold rounded border cursor-pointer ${
                        defaultBankProvider === 'plaid'
                          ? 'bg-[#00A86B] text-white border-[#00A86B]'
                          : 'bg-white dark:bg-[#111A2E] text-slate-600 dark:text-slate-300 border-slate-300 dark:border-[#1E293B]'
                      }`}
                    >
                      Plaid (Fallback)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        STRIPE_PUBLISHABLE_KEY
                      </label>
                      <input
                        type="text"
                        value={stripePubKeyInput}
                        onChange={(e) => setStripePubKeyInput(e.target.value)}
                        placeholder="pk_live_... or pk_test_..."
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        STRIPE_SECRET_KEY (Server-Only)
                      </label>
                      <input
                        type="password"
                        value={stripeSecretKeyInput}
                        onChange={(e) => setStripeSecretKeyInput(e.target.value)}
                        placeholder={stripeConfigured ? '•••••••• (Configured)' : 'sk_live_...'}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        PLAID_CLIENT_ID
                      </label>
                      <input
                        type="text"
                        value={plaidClientIdInput}
                        onChange={(e) => setPlaidClientIdInput(e.target.value)}
                        placeholder={plaidConfigured ? 'Configured on server' : 'Plaid client_id'}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        PLAID_SECRET (Server-Only)
                      </label>
                      <input
                        type="password"
                        value={plaidSecretInput}
                        onChange={(e) => setPlaidSecretInput(e.target.value)}
                        placeholder={plaidConfigured ? '•••••••• (Configured)' : 'Plaid secret'}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                      />
                    </div>
                  </div>

                  {bankConfigFeedback && (
                    <div className="text-xs font-semibold text-[#00A86B]">
                      {bankConfigFeedback.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded cursor-pointer"
                  >
                    Save Bank Router Configuration
                  </button>
                </form>

                {/* 2. Supabase Cloud Vault Configuration */}
                <form
                  onSubmit={handleSaveSupabaseQuickConnect}
                  className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      2. Supabase Cloud Vault (VITE_SUPABASE_URL &amp; VITE_SUPABASE_ANON_KEY)
                    </span>
                    <span className="text-[11px] font-mono text-[#00A86B]">
                      {supabaseConfigured ? 'Connected' : 'Local Mode'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="url"
                      required
                      value={sbUrlInput}
                      onChange={(e) => setSbUrlInput(e.target.value)}
                      placeholder="https://xyzcompany.supabase.co"
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                    />
                    <input
                      type="password"
                      required
                      value={sbAnonKeyInput}
                      onChange={(e) => setSbAnonKeyInput(e.target.value)}
                      placeholder="eyJhbGciOiJIUzI1NiIs..."
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                    />
                  </div>
                  {sbFeedback && (
                    <div className="text-xs font-semibold text-[#00A86B]">{sbFeedback.text}</div>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-bold text-white bg-[#00A86B] rounded cursor-pointer"
                    >
                      Save &amp; Connect Supabase
                    </button>
                    {supabaseConfigured && onDisconnectCustomSupabase && (
                      <button
                        type="button"
                        onClick={onDisconnectCustomSupabase}
                        className="px-3 py-1.5 text-xs text-red-600 cursor-pointer"
                      >
                        Disconnect Override
                      </button>
                    )}
                  </div>
                </form>

                {/* 3. Savings Optimizer Partner Referral Link Editor */}
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      3. Savings Optimizer Partner Referral Link Editor
                    </span>
                    <button
                      type="button"
                      onClick={onResetReferralOffers}
                      className="text-xs font-semibold text-[#F59E0B] hover:underline cursor-pointer"
                    >
                      Restore Default Links
                    </button>
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-2.5 pr-1">
                    {referralOffers.map((offer) => (
                      <div key={offer.id} className="space-y-1">
                        <div className="text-[11px] font-bold text-[#0F172A] dark:text-slate-200">
                          {offer.title} ({offer.provider})
                        </div>
                        <input
                          type="url"
                          value={offer.referralUrl}
                          onChange={(e) => onUpdateReferralOfferUrl(offer.id, e.target.value)}
                          className="w-full px-2.5 py-1 text-xs font-mono rounded border border-slate-300 dark:border-[#1E293B] bg-white dark:bg-[#111A2E]"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. QA Smoke Detector Visibility Toggle & 1-Click Audit Runner */}
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      4. QA Smoke Detector &amp; 18-Assertion Ledger Auditor (Ctrl+Shift+D)
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Toggle floating QA diagnostic pill or trigger a live 18-assertion audit now
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="dev-admin-toggle-qa-btn"
                      onClick={onToggleQASmokeDetector}
                      className={`px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                        showQASmokeDetector
                          ? 'bg-[#00A86B] text-white'
                          : 'bg-slate-200 dark:bg-[#1E293B] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {showQASmokeDetector ? 'QA Pill: Visible' : 'QA Pill: Hidden'}
                    </button>
                    <button
                      type="button"
                      data-testid="dev-admin-run-audit-btn"
                      onClick={() => {
                        if (!showQASmokeDetector) onToggleQASmokeDetector();
                        onTriggerQAAuditNow();
                        onNotify('Executed 18/18 QA Smoke Audit');
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-bold text-[#0F172A] bg-[#F59E0B] hover:bg-[#d97706] rounded-lg cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Run 1-Click Audit</span>
                    </button>
                  </div>
                </div>

                {/* 5. V1.0 Feature Flag: Enable Customer Referrals Tab */}
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      5. Enable Customer Referrals Tab (&ldquo;Give 20% off, Get $5&rdquo;)
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Hidden by default for V1.0 launch. Toggle ON to reveal the Referrals tab under Household Settings.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enableCustomerReferralsTab}
                    data-testid="dev-admin-toggle-referrals-btn"
                    onClick={() => {
                      const next = !enableCustomerReferralsTab;
                      setEnableCustomerReferralsTab(next);
                      try {
                        localStorage.setItem(
                          'greenbar_enable_customer_referrals_v1',
                          next ? 'true' : 'false'
                        );
                      } catch {
                        // ignore storage errors
                      }
                      onNotify(
                        next
                          ? 'Customer Referrals tab enabled in Household Settings'
                          : 'Customer Referrals tab hidden for V1.0'
                      );
                    }}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                      enableCustomerReferralsTab
                        ? 'bg-[#00A86B] text-white'
                        : 'bg-slate-200 dark:bg-[#1E293B] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {enableCustomerReferralsTab
                      ? 'Customer Referrals Tab: Enabled'
                      : 'Customer Referrals Tab: Hidden (V1.0)'}
                  </button>
                </div>

                {/* 6. Mobile & Web Icon Exporter (Solid #0B1220 Obsidian Canvas · Apple App Store & Google Play Compliant) */}
                <div
                  data-testid="dev-admin-icon-exporter"
                  className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E] space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 max-w-md">
                      <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                        6. Mobile &amp; Web Icon Exporter (Solid #0B1220 Obsidian Canvas)
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Renders the standardized GreenBar parallel 3-bar shield logo onto a solid
                        dark obsidian (<code className="font-mono">#0B1220</code>) square canvas with
                        zero alpha transparency (Apple App Store &amp; Google Play Store compliant).
                      </p>
                    </div>

                    {/* Live Solid #0B1220 Obsidian Preview Tile */}
                    <div className="flex items-center gap-3">
                      <div
                        className="w-16 h-16 rounded-2xl border border-slate-700 flex items-center justify-center shadow-md shrink-0"
                        style={{ backgroundColor: '#0B1220' }}
                        title="Solid #0B1220 Obsidian App Icon Preview"
                      >
                        <svg
                          className="w-11 h-11"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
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
                      </div>
                    </div>
                  </div>

                  {/* 1-Click PNG Download Buttons: 1024x1024, 512x512, 192x192, 180x180 */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      {
                        size: 1024,
                        filename: 'greenbar-icon-1024x1024.png',
                        label: '1024x1024 PNG',
                        subtitle: 'Apple App Store & Capacitor master icon',
                      },
                      {
                        size: 512,
                        filename: 'greenbar-icon-512x512.png',
                        label: '512x512 PNG',
                        subtitle: 'Google Play Store & PWA manifest',
                      },
                      {
                        size: 192,
                        filename: 'greenbar-icon-192x192.png',
                        label: '192x192 PNG',
                        subtitle: 'Android / PWA home screen icon',
                      },
                      {
                        size: 180,
                        filename: 'apple-touch-icon.png',
                        label: '180x180 PNG',
                        subtitle: 'iOS apple-touch-icon.png',
                      },
                    ].map((preset) => (
                      <button
                        key={preset.size}
                        type="button"
                        data-testid={`export-icon-${preset.size}-btn`}
                        onClick={() => {
                          const offscreen = document.createElement('canvas');
                          renderGreenBarObsidianIconToCanvas(offscreen, preset.size);
                          const dataUrl = offscreen.toDataURL('image/png');
                          const link = document.createElement('a');
                          link.href = dataUrl;
                          link.download = preset.filename;
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                          setLastExportedIconLabel(
                            `Exported ${preset.filename} (${preset.size}x${preset.size} solid #0B1220 PNG)`
                          );
                          onNotify(`Downloaded ${preset.filename} (${preset.size}×${preset.size})`);
                        }}
                        className="flex items-center justify-between p-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] hover:border-[#00A86B] dark:hover:border-[#10B981] text-left transition-colors cursor-pointer group"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 group-hover:text-[#00A86B] dark:group-hover:text-[#10B981]">
                            {preset.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {preset.subtitle}
                          </div>
                        </div>
                        <Download className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0" />
                      </button>
                    ))}
                  </div>

                  {lastExportedIconLabel && (
                    <div
                      data-testid="icon-exporter-status"
                      className="text-xs font-semibold text-[#00A86B] dark:text-[#10B981] flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{lastExportedIconLabel}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      </div>

      {/* Small "Developer Admin Unlock" Passcode Prompt Modal (Triggered by clicking "GreenBar v1.0" or Ctrl+Shift+K) */}
      {isPasscodePromptOpen && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dev-admin-unlock-title"
          data-testid="developer-passcode-modal"
        >
          <form
            onSubmit={handlePasscodeSubmit}
            className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#F59E0B]" />
                <h3
                  id="dev-admin-unlock-title"
                  className="text-sm font-bold text-[#0F172A] dark:text-slate-100"
                >
                  Developer Admin Unlock
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPasscodePromptOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter the developer admin passcode to unlock API key configuration, referral link
              management, and the QA Smoke Detector:
            </p>

            <input
              type="password"
              autoFocus
              data-testid="developer-passcode-input"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Enter passcode..."
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
            />

            {passcodeError && (
              <div className="text-xs font-semibold text-red-600 dark:text-[#EF4444]">
                {passcodeError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPasscodePromptOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="developer-passcode-submit-btn"
                className="px-4 py-1.5 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
              >
                Unlock Admin
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
