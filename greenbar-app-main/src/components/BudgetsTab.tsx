import React, { useMemo, useState } from 'react';
import {
  Plus,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Download,
  Search,
  X,
  Wallet,
  DollarSign,
  Home,
  Landmark,
  Hammer,
  Fuel,
  Wrench,
  Car,
  Shield,
  Zap,
  Smartphone,
  Wifi,
  Droplets,
  ShoppingCart,
  Utensils,
  Coffee,
  Plane,
  Film,
  PawPrint,
  ShoppingBag,
  Laptop,
  Shirt,
  Dumbbell,
  HeartPulse,
  ShieldCheck,
  CreditCard,
  Code,
  Briefcase,
  Gift,
  Sparkles,
  Target,
  CheckCircle2,
  SlidersHorizontal,
  Pencil,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import {
  Account,
  BudgetCategory,
  BudgetComputedStatus,
  ContributionTargetConfig,
  DedicatedFund,
  FinancialGoal,
  MerchantRule,
  PropertyAsset,
  Transaction,
} from '../types/finance';
import { CURRENT_MONTH_PREFIX } from '../utils/demoData';
import {
  ALL_PREINSTALLED_SUBCATEGORIES,
  ALL_STANDARD_CATEGORY_NAMES,
  computeBudgetStatuses,
  computeCashAvailabilityBreakdown,
  computeContributionTrackerSummaries,
  computeIncomeCategoryVariance,
  computeLeftToBudgetSummary,
  computeMonthlyIncomeBudget,
  formatYearMonthLong,
  formatYearMonthShort,
  getActiveSelectableCategories,
  getBudgetCategoryMeta,
  getEffectiveBudgetMonth,
  getMatchingTransactionsForBudget,
  getUnbudgetedTransactionsForMonth,
  isBuiltinBudgetCategory,
  isTransactionExcludedByDedicatedFund,
  isTransactionNeutralTransferOrPayment,
  normalizeCategoryKey,
  PREINSTALLED_BUDGET_GROUPS,
  resolveTransactionKind,
  shiftYearMonth,
  UnbudgetedCategorySummary,
} from '../utils/financeEngine';
import { formatCurrency } from './OverviewTab';

export interface AddBudgetCategoryOptions {
  group?: string;
  icon?: string;
  kind?: 'income' | 'expense';
  negativeRolloverEnabled?: boolean;
  lastMonthCarryover?: number;
  createdAtMonth?: string;
}

interface BudgetsTabProps {
  budgets: BudgetCategory[];
  budgetStatuses: BudgetComputedStatus[];
  transactions: Transaction[];
  allTransactions?: Transaction[];
  accounts?: Account[];
  dedicatedFunds?: DedicatedFund[];
  goals?: FinancialGoal[];
  contributionTargets?: ContributionTargetConfig[];
  isolatePropertyCashFlow?: boolean;
  properties?: PropertyAsset[];
  rules?: MerchantRule[];
  onToggleRollover: (budgetId: string) => void;
  onToggleNegativeRollover?: (budgetId: string) => void;
  onUpdateLimit: (budgetId: string, newLimit: number) => void;
  onUpdateCategory?: (
    budgetId: string,
    nextCategory: string,
    nextLimit: number,
    rolloverEnabled: boolean,
    negativeRolloverEnabled: boolean,
    nextGroup?: string
  ) => { ok: boolean; error?: string } | void;
  onDeleteCategory?: (
    budgetId: string,
    optionsOrReassign?:
      | string
      | {
          reassignToCategory?: string;
          transactionAction?: 'keep' | 'reassign';
        }
  ) => void;
  hiddenBudgetCategories?: string[];
  onRestoreHiddenCategory?: (categoryKeyOrName: string) => void;
  onAddBudgetCategory: (
    category: string,
    monthlyLimit: number,
    rolloverEnabled: boolean,
    options?: AddBudgetCategoryOptions
  ) => void;
  onUpdateTransaction?: (updated: Transaction, createRule?: boolean) => void;
  onJumpToTransactions?: (category: string, month: string) => void;
  onNavigateToDedicatedFunds?: () => void;
  retroDark: boolean;
}

const DEFAULT_MONTH_PREFIXES = [
  '2027-01',
  '2026-12',
  '2026-11',
  '2026-10',
  '2026-09',
  '2026-08',
  '2026-07',
];

export const BUDGET_ICON_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'home', label: 'Home / Rent' },
  { key: 'landmark', label: 'Mortgage / Bank' },
  { key: 'hammer', label: 'Home Improvement' },
  { key: 'car', label: 'Auto & Transit' },
  { key: 'fuel', label: 'Gas & Fuel' },
  { key: 'wrench', label: 'Maintenance' },
  { key: 'zap', label: 'Gas & Electric' },
  { key: 'smartphone', label: 'Phone' },
  { key: 'wifi', label: 'Internet' },
  { key: 'droplets', label: 'Water & Trash' },
  { key: 'shopping-cart', label: 'Groceries' },
  { key: 'utensils', label: 'Restaurants' },
  { key: 'coffee', label: 'Coffee Shops' },
  { key: 'plane', label: 'Travel' },
  { key: 'film', label: 'Entertainment' },
  { key: 'paw', label: 'Pets' },
  { key: 'shopping-bag', label: 'Shopping' },
  { key: 'laptop', label: 'Electronics' },
  { key: 'shirt', label: 'Clothing' },
  { key: 'dumbbell', label: 'Fitness' },
  { key: 'heart-pulse', label: 'Medical' },
  { key: 'shield-check', label: 'Insurance' },
  { key: 'credit-card', label: 'Loan / Card' },
  { key: 'code', label: 'Software' },
  { key: 'briefcase', label: 'Business' },
  { key: 'gift', label: 'Gifts' },
  { key: 'wallet', label: 'Paychecks' },
  { key: 'dollar', label: 'Other Income' },
  { key: 'sparkles', label: 'Custom' },
];

export const BudgetCategoryIcon: React.FC<{
  iconKey?: string;
  className?: string;
}> = ({ iconKey = 'sparkles', className = 'w-4 h-4' }) => {
  switch (iconKey) {
    case 'wallet':
      return <Wallet className={className} />;
    case 'dollar':
      return <DollarSign className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'hammer':
      return <Hammer className={className} />;
    case 'fuel':
      return <Fuel className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    case 'wifi':
      return <Wifi className={className} />;
    case 'droplets':
      return <Droplets className={className} />;
    case 'shopping-cart':
      return <ShoppingCart className={className} />;
    case 'utensils':
      return <Utensils className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'plane':
      return <Plane className={className} />;
    case 'film':
      return <Film className={className} />;
    case 'paw':
      return <PawPrint className={className} />;
    case 'shopping-bag':
      return <ShoppingBag className={className} />;
    case 'laptop':
      return <Laptop className={className} />;
    case 'shirt':
      return <Shirt className={className} />;
    case 'dumbbell':
      return <Dumbbell className={className} />;
    case 'heart-pulse':
      return <HeartPulse className={className} />;
    case 'shield-check':
      return <ShieldCheck className={className} />;
    case 'credit-card':
      return <CreditCard className={className} />;
    case 'code':
      return <Code className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'gift':
      return <Gift className={className} />;
    default:
      return <Sparkles className={className} />;
  }
};

const EXPENSE_GROUP_ORDER = [
  'Housing',
  'Food & Dining',
  'Bills & Utilities',
  'Auto & Transport',
  'Shopping',
  'Travel & Lifestyle',
  'Health & Wellness',
  'Financial',
  'Business',
  'Other',
];

interface DrilldownTarget {
  type: 'budgeted' | 'unbudgeted';
  budgetId?: string;
  category: string;
  group: string;
  icon: string;
  kind: 'income' | 'expense';
  baseLimit?: number;
  planned: number;
  actual: number;
  grossSpent?: number;
  reimbursedAmount?: number;
  netCredit?: number;
  remaining: number;
  rolloverEnabled?: boolean;
  negativeRolloverEnabled?: boolean;
  rolloverAmount?: number;
  nextMonthCarryover?: number;
}

export const BudgetsTab: React.FC<BudgetsTabProps> = ({
  budgets,
  budgetStatuses,
  transactions,
  allTransactions,
  accounts = [],
  dedicatedFunds = [],
  goals = [],
  contributionTargets = [],
  isolatePropertyCashFlow = false,
  properties = [],
  onToggleRollover,
  onToggleNegativeRollover,
  onUpdateLimit,
  onUpdateCategory,
  onDeleteCategory,
  hiddenBudgetCategories = [],
  onRestoreHiddenCategory,
  onAddBudgetCategory,
  onUpdateTransaction,
  onJumpToTransactions,
  onNavigateToDedicatedFunds,
  retroDark,
}) => {
  const [selectedMonthPrefix, setSelectedMonthPrefix] = useState<string>(CURRENT_MONTH_PREFIX);

  // Dynamic month list including selectedMonthPrefix, next month, and any budgetMonth present on transactions
  const monthOptions = useMemo(() => {
    const set = new Set<string>([
      ...DEFAULT_MONTH_PREFIXES,
      CURRENT_MONTH_PREFIX,
      selectedMonthPrefix,
      shiftYearMonth(selectedMonthPrefix, -1),
      shiftYearMonth(selectedMonthPrefix, 1),
    ]);
    for (const tx of transactions) {
      const m = getEffectiveBudgetMonth(tx);
      if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
    }
    return Array.from(set)
      .sort((a, b) => b.localeCompare(a))
      .map((prefix) => ({
        prefix,
        prevPrefix: shiftYearMonth(prefix, -1),
        label: formatYearMonthLong(prefix),
      }));
  }, [transactions, selectedMonthPrefix]);

  // Collapsible sections state
  const [incomeSectionOpen, setIncomeSectionOpen] = useState(true);
  const [expensesSectionOpen, setExpensesSectionOpen] = useState(true);
  const [goalsSectionOpen, setGoalsSectionOpen] = useState(true);
  const [unbudgetedOpen, setUnbudgetedOpen] = useState(true);
  const [hiddenSectionOpen, setHiddenSectionOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Inline Planned amount editing state
  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [editLimitVal, setEditLimitVal] = useState('');

  // Budget category settings / rename / rollover edit modal state
  const [editSettingsBudgetId, setEditSettingsBudgetId] = useState<string | null>(null);
  const [editSettingsNameVal, setEditSettingsNameVal] = useState('');
  const [editSettingsLimitVal, setEditSettingsLimitVal] = useState('');
  const [editSettingsPosRollover, setEditSettingsPosRollover] = useState(true);
  const [editSettingsNegRollover, setEditSettingsNegRollover] = useState(false);
  const [editSettingsError, setEditSettingsError] = useState('');

  // Delete Budget Category confirmation modal state
  const [deleteBudgetTarget, setDeleteBudgetTarget] = useState<{
    id: string;
    category: string;
    affectedCount: number;
  } | null>(null);
  const [deleteReassignTo, setDeleteReassignTo] = useState('Uncategorized');

  // Add Budget Category Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [addMode, setAddMode] = useState<'preinstalled' | 'custom'>('preinstalled');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedPreinstalledName, setSelectedPreinstalledName] = useState('Rent');
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [customGroup, setCustomGroup] = useState('Housing');
  const [customIcon, setCustomIcon] = useState('home');
  const [newMonthlyLimit, setNewMonthlyLimit] = useState('');
  const [newRollover, setNewRollover] = useState(true);
  const [newNegativeRollover, setNewNegativeRollover] = useState(false);
  const [startingRolloverInput, setStartingRolloverInput] = useState('');
  const [formError, setFormError] = useState('');

  // Drill-down (Budget Category Detail) drawer & inline Rename/Remove state
  const [drilldownTargetId, setDrilldownTargetId] = useState<string | null>(null);
  const [drilldownUnbudgetedCat, setDrilldownUnbudgetedCat] = useState<string | null>(null);
  const [applyRuleByTxId, setApplyRuleByTxId] = useState<Record<string, boolean>>({});
  const [detailEditOpen, setDetailEditOpen] = useState(false);
  const [detailRenameName, setDetailRenameName] = useState('');
  const [detailRenameGroup, setDetailRenameGroup] = useState('Housing');
  const [detailRenameLimit, setDetailRenameLimit] = useState('');
  const [detailRenameError, setDetailRenameError] = useState('');
  const [detailRemoveConfirmOpen, setDetailRemoveConfirmOpen] = useState(false);
  const [detailDeleteStrategy, setDetailDeleteStrategy] = useState('__keep__');

  const activeMonthIdx = monthOptions.findIndex((m) => m.prefix === selectedMonthPrefix);
  const activeMonthOption =
    activeMonthIdx >= 0 ? monthOptions[activeMonthIdx] : monthOptions[0];

  // Today pace marker percentage using exact local days in the selected month
  const todayPacePercent = useMemo(() => {
    if (selectedMonthPrefix !== CURRENT_MONTH_PREFIX) return 100;
    const now = new Date();
    const match = /^(\d{4})-(\d{2})$/.exec(selectedMonthPrefix);
    const dim = match
      ? new Date(parseInt(match[1], 10), parseInt(match[2], 10), 0).getDate()
      : new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const clampedDay = Math.min(dim, Math.max(1, now.getDate()));
    return Math.round((clampedDay / Math.max(1, dim)) * 100);
  }, [selectedMonthPrefix]);

  const displayedBudgetStatuses = useMemo(() => {
    if (selectedMonthPrefix === CURRENT_MONTH_PREFIX && dedicatedFunds.length === 0) {
      return budgetStatuses;
    }
    return computeBudgetStatuses(
      budgets,
      transactions,
      selectedMonthPrefix,
      shiftYearMonth(selectedMonthPrefix, -1),
      dedicatedFunds
    );
  }, [selectedMonthPrefix, budgetStatuses, budgets, transactions, dedicatedFunds]);

  // Separate Income budgets vs Expense budgets
  const incomeBudgetStatuses = useMemo(
    () =>
      displayedBudgetStatuses.filter(
        (b) => (b.kind || getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind).kind) === 'income'
      ),
    [displayedBudgetStatuses]
  );

  const expenseBudgetStatuses = useMemo(
    () =>
      displayedBudgetStatuses.filter(
        (b) => (b.kind || getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind).kind) !== 'income'
      ),
    [displayedBudgetStatuses]
  );

  // Unbudgeted transactions in the selected month
  const unbudgetedSummary = useMemo(
    () =>
      getUnbudgetedTransactionsForMonth(
        budgets,
        transactions,
        selectedMonthPrefix,
        hiddenBudgetCategories,
        dedicatedFunds
      ),
    [budgets, transactions, selectedMonthPrefix, hiddenBudgetCategories]
  );

  const hiddenCategoryDisplayItems = useMemo(() => {
    const activeKeys = new Set(budgets.map((b) => normalizeCategoryKey(b.category)));
    return hiddenBudgetCategories
      .map((k) => normalizeCategoryKey(k))
      .filter((k) => Boolean(k) && !activeKeys.has(k))
      .map((key) => {
        const stdMatch = ALL_STANDARD_CATEGORY_NAMES.find(
          (c) => normalizeCategoryKey(c) === key
        );
        const label =
          stdMatch ||
          key
            .split(' ')
            .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
            .join(' ');
        const meta = getBudgetCategoryMeta(label);
        return {
          key,
          label,
          group: meta.group,
          icon: meta.icon,
          isBuiltin: isBuiltinBudgetCategory(label),
        };
      });
  }, [hiddenBudgetCategories, budgets]);

  // Group expense budgets by parent group
  const groupedExpenseBudgets = useMemo(() => {
    const map = new Map<
      string,
      {
        group: string;
        icon: string;
        items: BudgetComputedStatus[];
        totalPlanned: number;
        totalEffectivePlanned: number;
        rawTotalActual: number;
        totalActual: number;
        totalCredits: number;
        totalRemaining: number;
      }
    >();

    for (const b of expenseBudgetStatuses) {
      const meta = getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind);
      const groupName = meta.group === 'Income' ? 'Other' : meta.group;
      const groupDef = PREINSTALLED_BUDGET_GROUPS.find((g) => g.group === groupName);
      const groupIcon = groupDef?.icon || meta.icon || 'sparkles';
      const itemRawNet = b.rawNetSpent ?? b.spent;
      const itemSignedRemaining =
        b.signedRemaining ?? Number((b.effectiveLimit - itemRawNet).toFixed(2));
      const itemCredits = b.reimbursedAmount || 0;

      const existing = map.get(groupName);
      if (existing) {
        existing.items.push(b);
        existing.totalPlanned = Number((existing.totalPlanned + b.baseLimit).toFixed(2));
        existing.totalEffectivePlanned = Number(
          (existing.totalEffectivePlanned + b.effectiveLimit).toFixed(2)
        );
        existing.rawTotalActual = Number((existing.rawTotalActual + itemRawNet).toFixed(2));
        existing.totalActual = Math.max(0, existing.rawTotalActual);
        existing.totalCredits = Number((existing.totalCredits + itemCredits).toFixed(2));
        existing.totalRemaining = Number(
          (existing.totalRemaining + itemSignedRemaining).toFixed(2)
        );
      } else {
        map.set(groupName, {
          group: groupName,
          icon: groupIcon,
          items: [b],
          totalPlanned: b.baseLimit,
          totalEffectivePlanned: b.effectiveLimit,
          rawTotalActual: itemRawNet,
          totalActual: Math.max(0, itemRawNet),
          totalCredits: itemCredits,
          totalRemaining: itemSignedRemaining,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const idxA = EXPENSE_GROUP_ORDER.indexOf(a.group);
      const idxB = EXPENSE_GROUP_ORDER.indexOf(b.group);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });
  }, [expenseBudgetStatuses]);

  // Monthly Income & Expense totals — Single Source of Truth (excludes neutral CC payments/transfers, Dedicated Funds, and isolated rentals)
  const incomeBudget = useMemo(
    () =>
      computeMonthlyIncomeBudget({
        transactions: allTransactions ?? transactions,
        budgets,
        budgetStatuses: displayedBudgetStatuses,
        dedicatedFunds,
        monthKey: selectedMonthPrefix,
        isolateRentals: isolatePropertyCashFlow,
        properties,
        accounts,
        goals,
        contributionTargets,
      }),
    [
      allTransactions,
      transactions,
      budgets,
      displayedBudgetStatuses,
      dedicatedFunds,
      selectedMonthPrefix,
      isolatePropertyCashFlow,
      properties,
      accounts,
      goals,
      contributionTargets,
    ]
  );

  const contributionTracker = useMemo(
    () =>
      computeContributionTrackerSummaries({
        transactions: allTransactions ?? transactions,
        accounts,
        goals,
        contributionTargets,
        monthKey: selectedMonthPrefix,
      }),
    [allTransactions, transactions, accounts, goals, contributionTargets, selectedMonthPrefix]
  );

  const visibleBudgetGoalSummaries = useMemo(
    () =>
      contributionTracker.summaries.filter(
        (s) => s.targetType === 'goal' || s.monthlyTarget > 0 || s.linkedTransactionCount > 0
      ),
    [contributionTracker]
  );

  const leftToBudgetSummary = useMemo(
    () =>
      computeLeftToBudgetSummary({
        budgets,
        budgetStatuses: displayedBudgetStatuses,
        transactions: allTransactions ?? transactions,
        monthPrefix: selectedMonthPrefix,
        goals,
        dedicatedFunds,
        accounts,
        isolateRentals: isolatePropertyCashFlow,
        properties,
        contributionTargets,
      }),
    [
      budgets,
      displayedBudgetStatuses,
      allTransactions,
      transactions,
      selectedMonthPrefix,
      goals,
      dedicatedFunds,
      accounts,
      isolatePropertyCashFlow,
      properties,
      contributionTargets,
    ]
  );

  const actualMonthlyIncome = incomeBudget.totalActual;
  const budgetedPlannedIncome = incomeBudget.totalPlanned;
  const extraMonthlyIncome = incomeBudget.extraIncome;
  const effectivePlannedIncome = incomeBudget.effectiveIncome;
  const totalPlannedExpenses = incomeBudget.totalPlannedExpenses;

  const cashAvailability = useMemo(
    () => computeCashAvailabilityBreakdown(accounts, dedicatedFunds, transactions),
    [accounts, dedicatedFunds, transactions]
  );

  const totalEffectivePlannedExpenses = useMemo(
    () =>
      Number(
        expenseBudgetStatuses.reduce((sum, b) => sum + b.effectiveLimit, 0).toFixed(2)
      ),
    [expenseBudgetStatuses]
  );

  const budgetedRawNetExpenses = useMemo(
    () =>
      Number(
        expenseBudgetStatuses
          .reduce((sum, b) => sum + (b.rawNetSpent ?? b.spent), 0)
          .toFixed(2)
      ),
    [expenseBudgetStatuses]
  );

  const budgetedSignedRemainingSum = useMemo(
    () =>
      Number(
        expenseBudgetStatuses
          .reduce(
            (sum, b) =>
              sum +
              (b.signedRemaining ?? Number((b.effectiveLimit - (b.rawNetSpent ?? b.spent)).toFixed(2))),
            0
          )
          .toFixed(2)
      ),
    [expenseBudgetStatuses]
  );

  const totalActualExpenses = useMemo(
    () =>
      Math.max(
        0,
        Number(
          (budgetedRawNetExpenses + unbudgetedSummary.rawNetUnbudgetedExpenses).toFixed(2)
        )
      ),
    [budgetedRawNetExpenses, unbudgetedSummary.rawNetUnbudgetedExpenses]
  );

  const totalExpensesRemaining = useMemo(
    () =>
      Number(
        (budgetedSignedRemainingSum - unbudgetedSummary.rawNetUnbudgetedExpenses).toFixed(2)
      ),
    [budgetedSignedRemainingSum, unbudgetedSummary.rawNetUnbudgetedExpenses]
  );

  const totalMonthlyCredits = useMemo(
    () =>
      Number(
        (
          expenseBudgetStatuses.reduce((sum, b) => sum + (b.reimbursedAmount || 0), 0) +
          (unbudgetedSummary.totalUnbudgetedCredits || 0)
        ).toFixed(2)
      ),
    [expenseBudgetStatuses, unbudgetedSummary.totalUnbudgetedCredits]
  );

  const totalIncomingRollover = useMemo(
    () =>
      Number(
        expenseBudgetStatuses
          .reduce((sum, b) => sum + (b.rolloverAmount || 0), 0)
          .toFixed(2)
      ),
    [expenseBudgetStatuses]
  );

  const goalContributions = leftToBudgetSummary.goalContributions;
  const leftToBudgetAfterGoals = leftToBudgetSummary.leftToBudgetAfterGoals;
  const leftToBudgetBase = leftToBudgetSummary.leftToBudget;

  // All available categories for transaction recategorization dropdowns (excludes hidden defaults)
  const allSelectableCategories = useMemo(
    () => getActiveSelectableCategories(budgets, hiddenBudgetCategories, {}),
    [budgets, hiddenBudgetCategories]
  );

  // Active Drill-Down Target & Matching Transactions
  const activeDrilldown = useMemo((): {
    target: DrilldownTarget;
    transactions: Array<{ transaction: Transaction; matchedAmount: number }>;
  } | null => {
    if (drilldownTargetId) {
      const budgetObj = budgets.find((b) => b.id === drilldownTargetId);
      const statusObj = displayedBudgetStatuses.find((b) => b.id === drilldownTargetId);
      if (!budgetObj || !statusObj) return null;

      const meta = getBudgetCategoryMeta(
        budgetObj.category,
        budgetObj.group,
        budgetObj.icon,
        budgetObj.kind
      );
      const matchingTxs = getMatchingTransactionsForBudget(
        budgetObj,
        budgets,
        transactions,
        selectedMonthPrefix
      );
      return {
        target: {
          type: 'budgeted',
          budgetId: budgetObj.id,
          category: budgetObj.category,
          group: meta.group,
          icon: meta.icon,
          kind: meta.kind,
          baseLimit: statusObj.baseLimit,
          planned: statusObj.effectiveLimit,
          actual: statusObj.spent,
          grossSpent: statusObj.grossSpent,
          reimbursedAmount: statusObj.reimbursedAmount,
          netCredit: statusObj.netCredit,
          remaining:
            statusObj.signedRemaining ??
            Number((statusObj.effectiveLimit - (statusObj.rawNetSpent ?? statusObj.spent)).toFixed(2)),
          rolloverEnabled: statusObj.rolloverEnabled,
          negativeRolloverEnabled: statusObj.negativeRolloverEnabled,
          rolloverAmount: statusObj.rolloverAmount,
          nextMonthCarryover: statusObj.nextMonthCarryover,
        },
        transactions: matchingTxs,
      };
    }

    if (drilldownUnbudgetedCat) {
      if (drilldownUnbudgetedCat === 'Other / Uncategorized Income') {
        const catchAll = incomeBudget.rows.find((r) => r.isCatchAll);
        if (!catchAll) return null;
        return {
          target: {
            type: 'unbudgeted',
            category: catchAll.category,
            group: catchAll.group,
            icon: catchAll.icon,
            kind: 'income',
            planned: 0,
            actual: catchAll.actual,
            remaining: catchAll.variance,
          },
          transactions: catchAll.transactions.map((t) => ({
            transaction: t,
            matchedAmount: t.amount,
          })),
        };
      }
      const unb =
        unbudgetedSummary.unbudgetedExpenseCategories.find(
          (u) => normalizeCategoryKey(u.category) === normalizeCategoryKey(drilldownUnbudgetedCat)
        ) ||
        unbudgetedSummary.unbudgetedIncomeCategories.find(
          (u) => normalizeCategoryKey(u.category) === normalizeCategoryKey(drilldownUnbudgetedCat)
        );
      if (!unb) return null;
      return {
        target: {
          type: 'unbudgeted',
          category: unb.category,
          group: unb.group,
          icon: unb.icon,
          kind: unb.kind,
          planned: 0,
          actual: unb.actualAmount,
          grossSpent: unb.grossAmount,
          reimbursedAmount: unb.reimbursedAmount,
          remaining: -unb.actualAmount,
        },
        transactions: unb.transactions.map((t) => ({
          transaction: t,
          matchedAmount: t.amount,
        })),
      };
    }

    return null;
  }, [
    drilldownTargetId,
    drilldownUnbudgetedCat,
    budgets,
    displayedBudgetStatuses,
    transactions,
    selectedMonthPrefix,
    unbudgetedSummary,
    incomeBudget,
  ]);

  const handlePrevMonth = () => {
    setSelectedMonthPrefix((prev) => shiftYearMonth(prev, -1));
  };

  const handleNextMonth = () => {
    setSelectedMonthPrefix((prev) => shiftYearMonth(prev, 1));
  };

  const countCategoryTransactionsAllMonths = (categoryName: string): number => {
    const norm = normalizeCategoryKey(categoryName);
    let count = 0;
    for (const tx of transactions) {
      if (tx.isSplit && tx.splits) {
        if (tx.splits.some((s) => normalizeCategoryKey(s.category) === norm)) {
          count++;
        }
      } else if (normalizeCategoryKey(tx.category) === norm) {
        count++;
      }
    }
    return count;
  };

  const openCategorySettingsModal = (status: BudgetComputedStatus) => {
    setEditSettingsBudgetId(status.id);
    setEditSettingsNameVal(status.category);
    setEditSettingsLimitVal(String(status.baseLimit));
    setEditSettingsPosRollover(Boolean(status.rolloverEnabled));
    setEditSettingsNegRollover(
      Boolean(status.allowNegativeRollover ?? status.negativeRolloverEnabled)
    );
    setEditSettingsError('');
  };

  const openDeleteCategoryConfirm = (status: { id: string; category: string }) => {
    setDeleteBudgetTarget({
      id: status.id,
      category: status.category,
      affectedCount: countCategoryTransactionsAllMonths(status.category),
    });
    setDeleteReassignTo('__keep__');
  };

  const closeBudgetDrilldown = () => {
    setDrilldownTargetId(null);
    setDrilldownUnbudgetedCat(null);
    setDetailEditOpen(false);
    setDetailRenameError('');
    setDetailRemoveConfirmOpen(false);
  };

  const openBudgetDrilldown = (budgetId: string) => {
    setDrilldownUnbudgetedCat(null);
    setDrilldownTargetId(budgetId);
    setDetailEditOpen(false);
    setDetailRenameError('');
    setDetailRemoveConfirmOpen(false);
  };

  const openUnbudgetedDrilldown = (category: string) => {
    setDrilldownTargetId(null);
    setDrilldownUnbudgetedCat(category);
    setDetailEditOpen(false);
    setDetailRenameError('');
    setDetailRemoveConfirmOpen(false);
  };

  const openDetailRenamePanel = (target: DrilldownTarget) => {
    setDetailRemoveConfirmOpen(false);
    setDetailRenameName(target.category);
    setDetailRenameGroup(target.group || 'Housing');
    setDetailRenameLimit(String(target.baseLimit ?? target.planned));
    setDetailRenameError('');
    setDetailEditOpen(true);
  };

  const handleSaveDetailRename = (target: DrilldownTarget) => {
    if (!target.budgetId || !onUpdateCategory) return;
    const trimmed = detailRenameName.trim();
    if (!trimmed) {
      setDetailRenameError('Category name cannot be empty.');
      return;
    }
    const parsedLimit = parseFloat(detailRenameLimit);
    if (isNaN(parsedLimit) || parsedLimit < 0) {
      setDetailRenameError('Please enter a valid non-negative monthly limit.');
      return;
    }
    const res = onUpdateCategory(
      target.budgetId,
      trimmed,
      Number(parsedLimit.toFixed(2)),
      Boolean(target.rolloverEnabled),
      Boolean(target.negativeRolloverEnabled),
      detailRenameGroup
    );
    if (res && !res.ok) {
      setDetailRenameError(res.error || 'Could not update category.');
      return;
    }
    setDetailEditOpen(false);
    setDetailRenameError('');
  };

  const openDetailRemovePanel = () => {
    setDetailEditOpen(false);
    setDetailRenameError('');
    setDetailDeleteStrategy('__keep__');
    setDetailRemoveConfirmOpen(true);
  };

  const handleSaveInlineLimit = (budgetId: string) => {
    const parsed = parseFloat(editLimitVal);
    if (!isNaN(parsed) && parsed >= 0) {
      onUpdateLimit(budgetId, Number(parsed.toFixed(2)));
    }
    setEditingLimitId(null);
  };

  const handleDownloadBudgetCsv = () => {
    const rows: string[][] = [['Group', 'Category', 'Planned', 'Actual', 'Remaining']];

    // Income rows
    if (incomeBudget.rows.length > 0) {
      for (const inc of incomeBudget.rows) {
        rows.push([
          'Income',
          inc.category,
          inc.planned.toFixed(2),
          inc.actual.toFixed(2),
          inc.variance.toFixed(2),
        ]);
      }
    } else {
      rows.push([
        'Income',
        'Total Monthly Income',
        incomeBudget.totalPlanned.toFixed(2),
        incomeBudget.totalActual.toFixed(2),
        incomeBudget.totalVariance.toFixed(2),
      ]);
    }

    // Expense rows
    for (const grp of groupedExpenseBudgets) {
      for (const b of grp.items) {
        const signedRem =
          b.signedRemaining ??
          Number((b.effectiveLimit - (b.rawNetSpent ?? b.spent)).toFixed(2));
        rows.push([
          grp.group,
          b.category,
          b.effectiveLimit.toFixed(2),
          b.spent.toFixed(2),
          signedRem.toFixed(2),
        ]);
      }
    }

    // Unbudgeted expense rows
    for (const unb of unbudgetedSummary.unbudgetedExpenseCategories) {
      rows.push([
        `${unb.group} (Unbudgeted)`,
        unb.category,
        '0.00',
        unb.actualAmount.toFixed(2),
        (-unb.actualAmount).toFixed(2),
      ]);
    }

    // Goals rows
    for (const g of goals) {
      rows.push([
        'Goals & Contributions',
        g.name,
        g.monthlyContribution.toFixed(2),
        g.monthlyContribution.toFixed(2),
        '0.00',
      ]);
    }

    const csvContent = rows
      .map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `greenbar-budget-${selectedMonthPrefix}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openAddModalWithPreset = (preset?: {
    mode: 'preinstalled' | 'custom';
    categoryName?: string;
    group?: string;
    icon?: string;
  }) => {
    setFormError('');
    setNewMonthlyLimit('');
    setStartingRolloverInput('');
    setNewRollover(true);
    setNewNegativeRollover(false);
    if (preset) {
      setAddMode(preset.mode);
      if (preset.mode === 'preinstalled' && preset.categoryName) {
        setSelectedPreinstalledName(preset.categoryName);
      } else if (preset.mode === 'custom') {
        setCustomCategoryName(preset.categoryName || '');
        setCustomGroup(preset.group || 'Housing');
        setCustomIcon(preset.icon || 'sparkles');
      }
    } else {
      setAddMode('preinstalled');
    }
    setShowAddModal(true);
  };

  const handleCreateBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenName =
      addMode === 'preinstalled'
        ? selectedPreinstalledName.trim()
        : customCategoryName.trim();

    const limitNum = parseFloat(newMonthlyLimit);
    if (!chosenName) {
      setFormError('Please select or enter a budget category name.');
      return;
    }
    if (isNaN(limitNum) || limitNum <= 0) {
      setFormError('Please enter a positive monthly planned limit.');
      return;
    }
    if (
      budgets.some(
        (b) => normalizeCategoryKey(b.category) === normalizeCategoryKey(chosenName)
      )
    ) {
      setFormError(`"${chosenName}" is already in your budget.`);
      return;
    }

    const meta =
      addMode === 'preinstalled'
        ? getBudgetCategoryMeta(chosenName)
        : getBudgetCategoryMeta(chosenName, customGroup, customIcon);

    const parsedStartingRollover = parseFloat(startingRolloverInput);
    const startingCarryover =
      newRollover &&
      meta.kind === 'expense' &&
      !isNaN(parsedStartingRollover) &&
      parsedStartingRollover > 0
        ? Number(parsedStartingRollover.toFixed(2))
        : undefined;

    onAddBudgetCategory(
      chosenName,
      Number(limitNum.toFixed(2)),
      meta.kind === 'income' ? false : newRollover,
      {
        group: meta.group,
        icon: meta.icon,
        kind: meta.kind,
        negativeRolloverEnabled: meta.kind === 'income' ? false : newNegativeRollover,
        lastMonthCarryover: startingCarryover,
        createdAtMonth: selectedMonthPrefix,
      }
    );

    setCustomCategoryName('');
    setNewMonthlyLimit('');
    setStartingRolloverInput('');
    setNewRollover(true);
    setNewNegativeRollover(false);
    setFormError('');
    setShowAddModal(false);
  };

  // Filtered pre-installed catalog groups for the modal search
  const filteredCatalogGroups = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return PREINSTALLED_BUDGET_GROUPS;
    return PREINSTALLED_BUDGET_GROUPS.map((g) => ({
      ...g,
      subcategories: g.subcategories.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          g.group.toLowerCase().includes(q) ||
          s.aliases.some((a) => a.toLowerCase().includes(q))
      ),
    })).filter((g) => g.subcategories.length > 0);
  }, [catalogSearch]);

  const getBarFillClass = (colorState: 'emerald' | 'amber' | 'crimson') => {
    if (colorState === 'crimson') {
      return retroDark ? 'bg-[#EF4444]' : 'bg-red-600';
    }
    if (colorState === 'amber') {
      return 'bg-[#F59E0B]';
    }
    return retroDark ? 'bg-[#10B981]' : 'bg-[#00A86B]';
  };

  const fmtCompact = (val: number) => formatCurrency(val, Math.abs(val % 1) > 0.001);

  const DESKTOP_BUDGET_GRID =
    'hidden md:grid md:grid-cols-[minmax(180px,1.5fr)_minmax(140px,1.2fr)_110px_110px_110px] items-center gap-4 px-4';

  const renderExpenseBudgetRow = (b: BudgetComputedStatus) => {
    const meta = getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind);
    const isNegativeAvailable = b.effectiveLimit <= 0 && (b.effectiveLimit < 0 || b.spent > 0);
    const safePct = isNegativeAvailable
      ? 100
      : Number.isFinite(b.percentUsed)
      ? Math.max(0, b.percentUsed)
      : 0;
    const barWidth = Math.min(100, Math.max(0, safePct));
    const effectiveColorState: 'emerald' | 'amber' | 'crimson' = isNegativeAvailable
      ? 'crimson'
      : b.colorState;
    const isEditingLimit = editingLimitId === b.id;
    const rawNet = b.rawNetSpent ?? b.spent;
    const signedRemaining =
      b.signedRemaining ?? Number((b.effectiveLimit - rawNet).toFixed(2));
    const isOver = signedRemaining < -0.005 || b.effectiveLimit < 0;
    const reimbursedAmt = b.reimbursedAmount || 0;
    const grossAmt = b.grossSpent ?? b.spent;
    const negRolloverOn = Boolean(b.allowNegativeRollover ?? b.negativeRolloverEnabled);
    const prevMonthLabel = formatYearMonthShort(shiftYearMonth(selectedMonthPrefix, -1));
    const nextMonthLabel = formatYearMonthShort(shiftYearMonth(selectedMonthPrefix, 1));
    const nextCarryover = b.nextMonthCarryover ?? 0;

    const rolloverSubLabel =
      b.rolloverAmount < 0
        ? `Includes -${formatCurrency(Math.abs(b.rolloverAmount))} overage from ${prevMonthLabel} (${fmtCompact(b.baseLimit)} − ${fmtCompact(Math.abs(b.rolloverAmount))} = ${
            b.effectiveLimit <= 0 ? fmtCompact(0) : fmtCompact(b.effectiveLimit)
          } avail.)`
        : b.rolloverAmount > 0
        ? `Includes +${formatCurrency(b.rolloverAmount)} carryover from ${prevMonthLabel} (${fmtCompact(b.baseLimit)} + ${fmtCompact(b.rolloverAmount)} = ${fmtCompact(b.effectiveLimit)} avail.)`
        : null;

    const reimbursementSubLabel =
      reimbursedAmt > 0
        ? `+${formatCurrency(reimbursedAmt)} credit included in remaining${
            grossAmt > 0
              ? ` (${fmtCompact(grossAmt)} spent − ${fmtCompact(reimbursedAmt)} credited)`
              : ''
          }`
        : null;

    const nextCarryoverSubLabel =
      meta.kind === 'expense' && (b.rolloverEnabled || negRolloverOn)
        ? nextCarryover > 0
          ? `Carryover to ${nextMonthLabel}: +${formatCurrency(nextCarryover)}`
          : nextCarryover < 0
          ? `Carryover to ${nextMonthLabel}: -${formatCurrency(Math.abs(nextCarryover))}`
          : `Carryover to ${nextMonthLabel}: ${formatCurrency(0)}`
        : null;

    const remainingPillClass = isOver
      ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-[#EF4444]'
      : effectiveColorState === 'amber'
      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-[#F59E0B]'
      : 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/40 dark:text-[#10B981]';

    const remainingText = isOver
      ? `-${formatCurrency(Math.abs(signedRemaining))}`
      : formatCurrency(signedRemaining);

    return (
      <div
        key={b.id}
        data-testid={`budget-row-${normalizeCategoryKey(b.category).replace(/[^a-z0-9]+/g, '-')}`}
        onClick={() => {
          if (editingLimitId !== b.id) {
            openBudgetDrilldown(b.id);
          }
        }}
        className="hover:bg-slate-50/90 dark:hover:bg-[#1E293B]/40 transition-colors cursor-pointer group"
      >
        {/* DESKTOP ROW (md: and up) — identical 5-column grid & px-4 padding */}
        <div className={`${DESKTOP_BUDGET_GRID} py-3.5`}>
          {/* Col 1: [SVG Icon] Category Name + Rollover badge & sub-labels */}
          <div className="flex items-center gap-3 min-w-0 pl-3">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                isOver
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/50 text-red-600 dark:text-[#EF4444]'
                  : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-[#00A86B]/20 text-[#00A86B] dark:text-[#10B981]'
              }`}
            >
              <BudgetCategoryIcon iconKey={meta.icon} className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate group-hover:text-[#00A86B] dark:group-hover:text-[#10B981] transition-colors">
                  {b.category}
                </span>
                {b.rolloverAmount > 0 && (
                  <span
                    title={`Includes +${formatCurrency(b.rolloverAmount)} rollover from ${prevMonthLabel}`}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-[#00A86B] dark:text-[#10B981]"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />+{formatCurrency(b.rolloverAmount)}
                  </span>
                )}
                {b.rolloverAmount < 0 && (
                  <span
                    title={`Includes -${formatCurrency(Math.abs(b.rolloverAmount))} overspend carryover from ${prevMonthLabel}`}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-[#EF4444]"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />-{formatCurrency(Math.abs(b.rolloverAmount))}
                  </span>
                )}
                <div className="inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-testid={`edit-budget-category-btn-${normalizeCategoryKey(b.category).replace(/[^a-z0-9]+/g, '-')}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      openCategorySettingsModal(b);
                    }}
                    title="Edit category name, monthly limit & rollover settings"
                    aria-label={`Edit category ${b.category}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100/90 dark:bg-[#0B111E] hover:text-[#00A86B] dark:hover:text-[#10B981] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-200/80 dark:border-[#1E293B] transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  {onDeleteCategory && (
                    <button
                      type="button"
                      data-testid={`delete-budget-category-btn-${normalizeCategoryKey(b.category).replace(/[^a-z0-9]+/g, '-')}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteCategoryConfirm(b);
                      }}
                      title={`Delete ${b.category} category`}
                      aria-label={`Delete category ${b.category}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-red-600 dark:text-[#EF4444] bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 border border-red-200/70 dark:border-red-900/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-2 flex-wrap">
                <span>
                  {b.matchingTransactionCount || 0}{' '}
                  {(b.matchingTransactionCount || 0) === 1 ? 'transaction' : 'transactions'}
                </span>
                {b.rolloverEnabled && (
                  <span className="inline-flex items-center gap-0.5 text-emerald-600/80 dark:text-emerald-400/80">
                    · +Rollover on
                  </span>
                )}
                {negRolloverOn && (
                  <span className="inline-flex items-center gap-0.5 text-amber-600/80 dark:text-amber-400/80">
                    · −Neg. rollover
                  </span>
                )}
              </div>
              {rolloverSubLabel && (
                <div
                  data-testid={`rollover-sublabel-${normalizeCategoryKey(b.category).replace(/[^a-z0-9]+/g, '-')}`}
                  title={rolloverSubLabel}
                  className={`text-[11px] mt-0.5 truncate ${
                    b.rolloverAmount < 0
                      ? 'text-red-600/90 dark:text-[#EF4444]/90'
                      : 'text-[#00A86B]/90 dark:text-[#10B981]/90'
                  }`}
                >
                  {rolloverSubLabel}
                </div>
              )}
              {reimbursementSubLabel && (
                <div
                  data-testid={`reimbursement-sublabel-${normalizeCategoryKey(b.category).replace(/[^a-z0-9]+/g, '-')}`}
                  title={reimbursementSubLabel}
                  className="text-[11px] mt-0.5 text-sky-700 dark:text-sky-400 truncate"
                >
                  {reimbursementSubLabel}
                </div>
              )}
              {nextCarryoverSubLabel && (
                <div
                  data-testid={`next-carryover-sublabel-${normalizeCategoryKey(b.category).replace(/[^a-z0-9]+/g, '-')}`}
                  title={nextCarryoverSubLabel}
                  className={`text-[11px] mt-0.5 font-medium truncate ${
                    nextCarryover > 0
                      ? 'text-[#00A86B] dark:text-[#10B981]'
                      : nextCarryover < 0
                      ? 'text-amber-700 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {nextCarryoverSubLabel}
                </div>
              )}
            </div>
          </div>

          {/* Col 2: Progress Bar with vertical "Today" pace marker */}
          <div className="flex flex-col justify-center min-w-0">
            <div className="w-full h-2.5 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden relative">
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out ${getBarFillClass(
                  effectiveColorState
                )}`}
                style={{ width: `${barWidth}%` }}
              />
              {/* Vertical "Today" pace marker */}
              <div
                title={`Today's month pace (${todayPacePercent}%)`}
                className="absolute top-0 bottom-0 w-0.5 bg-slate-900/50 dark:bg-white/60 pointer-events-none"
                style={{ left: `${todayPacePercent}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
              <span>{safePct}% used</span>
              <span>Today</span>
            </div>
          </div>

          {/* Col 3: Planned (Inline click-to-edit) */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="text-right tabular-nums whitespace-nowrap flex justify-end"
          >
            <div className="flex flex-col items-end justify-center">
              {isEditingLimit ? (
                <div className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    step="1"
                    autoFocus
                    value={editLimitVal}
                    onChange={(e) => setEditLimitVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveInlineLimit(b.id);
                      if (e.key === 'Escape') setEditingLimitId(null);
                    }}
                    aria-label={`Edit monthly limit for ${b.category}`}
                    className="w-20 px-2 py-1 text-xs text-right font-mono bg-white dark:bg-[#0B111E] border border-[#00A86B] rounded text-[#0F172A] dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveInlineLimit(b.id)}
                    className="px-2 py-1 text-[11px] font-semibold text-white bg-[#00A86B] rounded cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLimitId(b.id);
                    setEditLimitVal(String(b.baseLimit));
                  }}
                  title="Click to edit Planned monthly amount"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#00A86B] dark:hover:text-[#10B981] underline decoration-dotted underline-offset-2 cursor-pointer text-right tabular-nums whitespace-nowrap"
                >
                  {formatCurrency(Math.max(0, b.effectiveLimit))}
                </button>
              )}
              {b.rolloverAmount !== 0 && !isEditingLimit && (
                <span className="text-[10px] text-slate-400 whitespace-nowrap">
                  Base {formatCurrency(b.baseLimit)}
                </span>
              )}
            </div>
          </div>

          {/* Col 4: Actual */}
          <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 text-right tabular-nums whitespace-nowrap flex justify-end">
            {formatCurrency(b.spent)}
          </div>

          {/* Col 5: Remaining Pill (right edge flush with column right edge) */}
          <div className="text-right tabular-nums whitespace-nowrap flex justify-end">
            <span
              className={`inline-flex items-center justify-end px-2 py-0.5 rounded-md text-xs font-bold whitespace-nowrap ${remainingPillClass}`}
            >
              {remainingText}
            </span>
          </div>
        </div>

        {/* MOBILE STACKED ROW (< 768px, md:hidden) */}
        <div className="md:hidden px-4 py-3.5 space-y-2.5">
          {/* Row 1: [SVG Icon] Full Category Name on left + Remaining pill on right */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                  isOver
                    ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/50 text-red-600 dark:text-[#EF4444]'
                    : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-[#00A86B]/20 text-[#00A86B] dark:text-[#10B981]'
                }`}
              >
                <BudgetCategoryIcon iconKey={meta.icon} className="w-3.5 h-3.5" />
              </div>
              <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                {b.category}
              </span>
              {b.rolloverAmount > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-[#00A86B] dark:text-[#10B981] shrink-0">
                  <RotateCcw className="w-2.5 h-2.5" />+{formatCurrency(b.rolloverAmount)}
                </span>
              )}
              {b.rolloverAmount < 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-[#EF4444] shrink-0">
                  <RotateCcw className="w-2.5 h-2.5" />-{formatCurrency(Math.abs(b.rolloverAmount))}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${remainingPillClass}`}
              >
                {remainingText}
              </span>
            </div>
          </div>

          {/* Row 2: Full-width progress bar */}
          <div className="w-full h-2 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden relative">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${getBarFillClass(
                effectiveColorState
              )}`}
              style={{ width: `${barWidth}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-slate-900/50 dark:bg-white/60 pointer-events-none"
              style={{ left: `${todayPacePercent}%` }}
            />
          </div>

          {/* Row 3: Compact 2-column meta line underneath (Planned on left, Actual on right) */}
          <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1 text-slate-500 dark:text-slate-400"
            >
              <span>Planned:</span>
              {isEditingLimit ? (
                <span className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    step="1"
                    value={editLimitVal}
                    onChange={(e) => setEditLimitVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveInlineLimit(b.id);
                      if (e.key === 'Escape') setEditingLimitId(null);
                    }}
                    className="w-20 px-1.5 py-0.5 text-xs text-right font-mono bg-white dark:bg-[#0B111E] border border-[#00A86B] rounded text-[#0F172A] dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveInlineLimit(b.id)}
                    className="px-2 py-0.5 text-[11px] font-semibold text-white bg-[#00A86B] rounded"
                  >
                    Save
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLimitId(b.id);
                    setEditLimitVal(String(b.baseLimit));
                  }}
                  className="font-semibold text-slate-700 dark:text-slate-200 underline decoration-dotted underline-offset-2"
                >
                  {formatCurrency(Math.max(0, b.effectiveLimit))}
                </button>
              )}
            </div>
            <div className="text-slate-500 dark:text-slate-400">
              <span>Actual: </span>
              <strong className="font-bold text-[#0F172A] dark:text-slate-100">
                {formatCurrency(b.spent)}
              </strong>
            </div>
          </div>

          {(rolloverSubLabel || reimbursementSubLabel || nextCarryoverSubLabel) && (
            <div className="space-y-0.5 text-[11px] leading-snug">
              {rolloverSubLabel && (
                <div
                  className={
                    b.rolloverAmount < 0
                      ? 'text-red-600/90 dark:text-[#EF4444]/90'
                      : 'text-[#00A86B]/90 dark:text-[#10B981]/90'
                  }
                >
                  {rolloverSubLabel}
                </div>
              )}
              {reimbursementSubLabel && (
                <div className="text-sky-700 dark:text-sky-400">
                  {reimbursementSubLabel}
                </div>
              )}
              {nextCarryoverSubLabel && (
                <div
                  className={`font-medium ${
                    nextCarryover > 0
                      ? 'text-[#00A86B] dark:text-[#10B981]'
                      : nextCarryover < 0
                      ? 'text-amber-700 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {nextCarryoverSubLabel}
                </div>
              )}
            </div>
          )}

          {/* Row 4: Always-visible mobile Edit / Delete controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1E293B]"
          >
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {b.matchingTransactionCount || 0}{' '}
              {(b.matchingTransactionCount || 0) === 1 ? 'transaction' : 'transactions'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid={`mobile-edit-budget-category-btn-${normalizeCategoryKey(b.category).replace(/[^a-z0-9]+/g, '-')}`}
                onClick={() => openCategorySettingsModal(b)}
                aria-label={`Edit category ${b.category}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:text-[#00A86B] border border-slate-200 dark:border-[#1E293B] cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit</span>
              </button>
              {onDeleteCategory && (
                <button
                  type="button"
                  data-testid={`mobile-delete-budget-category-btn-${normalizeCategoryKey(b.category).replace(/[^a-z0-9]+/g, '-')}`}
                  onClick={() => openDeleteCategoryConfirm(b)}
                  aria-label={`Delete category ${b.category}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-red-600 dark:text-[#EF4444] bg-red-50 dark:bg-red-950/30 border border-red-200/80 dark:border-red-900/40 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="tab-fade-slide-enter space-y-5 min-w-0">
      {/* Top Action & Month Navigation Header */}
      <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
            Budget
          </h2>

          {/* Monarch-Style Month Selector: ← December 2026 → + Today */}
          <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] p-0.5">
            <button
              type="button"
              data-testid="budget-prev-month-btn"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 text-slate-500 hover:text-[#0F172A] dark:hover:text-slate-100 rounded-md transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              aria-label="Select budget month"
              value={selectedMonthPrefix}
              onChange={(e) => setSelectedMonthPrefix(e.target.value)}
              className="px-2.5 py-1 text-xs font-bold bg-transparent text-[#0F172A] dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              {monthOptions.map((m) => (
                <option
                  key={m.prefix}
                  value={m.prefix}
                  className="bg-white dark:bg-[#111A2E]"
                >
                  {m.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              data-testid="budget-next-month-btn"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-1.5 text-slate-500 hover:text-[#0F172A] dark:hover:text-slate-100 rounded-md transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            data-testid="budget-today-btn"
            onClick={() => setSelectedMonthPrefix(CURRENT_MONTH_PREFIX)}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              selectedMonthPrefix === CURRENT_MONTH_PREFIX
                ? 'border-[#00A86B]/30 bg-emerald-50/70 dark:bg-emerald-950/30 text-[#00A86B] dark:text-[#10B981]'
                : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E] text-slate-600 dark:text-slate-300 hover:border-[#00A86B]'
            }`}
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-testid="open-add-budget-modal-btn"
            onClick={() => openAddModalWithPreset()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-all duration-150 ease-out active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Monarch-Inspired Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
        {/* MAIN LEFT COLUMN (8 Cols) */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {/* 1. Collapsible INCOME Section */}
          <section
            aria-label="Income budget section"
            className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl overflow-hidden min-w-0"
          >
            {/* Desktop Column Header Row (hidden on mobile < 768px) */}
            <div className={`${DESKTOP_BUDGET_GRID} py-3.5 bg-slate-50/70 dark:bg-[#0B111E]/60 border-b border-[#E2E8F0] dark:border-[#1E293B]`}>
              <button
                type="button"
                onClick={() => setIncomeSectionOpen((prev) => !prev)}
                className="flex items-center gap-2 text-left cursor-pointer min-w-0"
              >
                {incomeSectionOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                  Income
                </span>
                <span className="text-xs text-slate-400 font-medium truncate">
                  · Total Income
                </span>
              </button>

              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Progress
              </div>
              <div className="text-right tabular-nums whitespace-nowrap flex justify-end text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Planned
              </div>
              <div className="text-right tabular-nums whitespace-nowrap flex justify-end text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Actual
              </div>
              <div className="text-right tabular-nums whitespace-nowrap flex justify-end text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span className="px-2">Remaining</span>
              </div>
            </div>

            {/* Mobile Section Title Bar (md:hidden — hides PLANNED | ACTUAL | REMAINING headers on mobile) */}
            <div className="flex md:hidden items-center justify-between px-4 py-3 bg-slate-50/70 dark:bg-[#0B111E]/60 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setIncomeSectionOpen((prev) => !prev)}
                className="flex items-center gap-2 text-left cursor-pointer min-w-0"
              >
                {incomeSectionOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                  Income
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  · Total Income
                </span>
              </button>
            </div>

            {incomeSectionOpen && (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {incomeBudget.rows.map((row) => {
                  const isEditingLimit = !row.isCatchAll && editingLimitId === row.id;
                  const remLabel = row.isOverage
                    ? `+${formatCurrency(row.extraAmount)} extra`
                    : row.expectedRemaining > 0
                    ? `${formatCurrency(row.expectedRemaining)} expected`
                    : formatCurrency(0);
                  const b = row.budgetStatus;
                  const rowSlug = normalizeCategoryKey(row.category).replace(/[^a-z0-9]+/g, '-');

                  return (
                    <div
                      key={row.id}
                      onClick={() => {
                        if (row.isCatchAll) {
                          openUnbudgetedDrilldown(row.category);
                        } else if (editingLimitId !== row.id) {
                          openBudgetDrilldown(row.id);
                        }
                      }}
                      data-testid={row.isCatchAll ? 'budget-income-catchall-row' : `budget-income-row-${rowSlug}`}
                      className="hover:bg-slate-50/90 dark:hover:bg-[#1E293B]/40 transition-colors cursor-pointer group"
                    >
                      {/* Desktop Income Subcategory Row */}
                      <div className={`${DESKTOP_BUDGET_GRID} py-3.5`}>
                        <div className="flex items-center gap-3 min-w-0 pl-3">
                          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-[#00A86B]/20 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center shrink-0">
                            <BudgetCategoryIcon iconKey={row.icon} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate group-hover:text-[#00A86B] dark:group-hover:text-[#10B981]">
                                {row.category}
                              </span>
                              {!row.isCatchAll && b && (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`edit-budget-category-btn-${rowSlug}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openCategorySettingsModal(b);
                                    }}
                                    aria-label={`Edit category ${row.category}`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100/90 dark:bg-[#0B111E] hover:text-[#00A86B] border border-slate-200/80 dark:border-[#1E293B] cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  {onDeleteCategory && (
                                    <button
                                      type="button"
                                      data-testid={`delete-budget-category-btn-${rowSlug}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openDeleteCategoryConfirm(b);
                                      }}
                                      aria-label={`Delete category ${row.category}`}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-red-600 dark:text-[#EF4444] bg-red-50/70 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900/40 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Delete</span>
                                    </button>
                                  )}
                                </>
                              )}
                              {row.isCatchAll && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500 dark:bg-[#0B111E] dark:text-slate-400">
                                  Unmatched Income
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {row.matchingTransactionCount}{' '}
                              {row.matchingTransactionCount === 1 ? 'deposit' : 'deposits'}
                            </div>
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="w-full h-2.5 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden relative">
                            <div
                              className="h-full bg-[#00A86B] dark:bg-[#10B981] rounded-full transition-all duration-500 ease-out"
                              style={{ width: `${row.progressPercent}%` }}
                            />
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-slate-900/50 dark:bg-white/60 pointer-events-none"
                              style={{ left: `${todayPacePercent}%` }}
                            />
                          </div>
                        </div>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="text-right tabular-nums whitespace-nowrap flex justify-end"
                        >
                          {row.isCatchAll ? (
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                              {formatCurrency(0)}
                            </span>
                          ) : isEditingLimit ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                step="1"
                                autoFocus
                                value={editLimitVal}
                                onChange={(e) => setEditLimitVal(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveInlineLimit(row.id);
                                  if (e.key === 'Escape') setEditingLimitId(null);
                                }}
                                className="w-20 px-2 py-1 text-xs text-right font-mono bg-white dark:bg-[#0B111E] border border-[#00A86B] rounded"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveInlineLimit(row.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-[#00A86B] rounded cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLimitId(row.id);
                                setEditLimitVal(String(row.planned));
                              }}
                              className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#00A86B] underline decoration-dotted cursor-pointer text-right tabular-nums whitespace-nowrap"
                            >
                              {formatCurrency(row.planned)}
                            </button>
                          )}
                        </div>

                        <div className="text-xs font-bold text-[#00A86B] dark:text-[#10B981] text-right tabular-nums whitespace-nowrap flex justify-end">
                          {formatCurrency(row.actual)}
                        </div>

                        <div className="text-right tabular-nums whitespace-nowrap flex justify-end">
                          <span
                            data-testid={`income-variance-${rowSlug}`}
                            className={`inline-flex items-center justify-end px-2 py-0.5 rounded-md text-xs font-bold whitespace-nowrap ${
                              row.isOverage
                                ? 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/50 dark:text-[#10B981]'
                                : 'bg-slate-100 text-slate-600 dark:bg-[#0B111E] dark:text-slate-300'
                            }`}
                          >
                            {remLabel}
                          </span>
                        </div>
                      </div>

                      {/* Mobile Stacked Income Subcategory Row (< 768px) */}
                      <div className="md:hidden px-4 py-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-[#00A86B]/20 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center shrink-0">
                              <BudgetCategoryIcon iconKey={row.icon} className="w-3.5 h-3.5" />
                            </div>
                            <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                              {row.category}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                              row.isOverage
                                ? 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/40 dark:text-[#10B981]'
                                : 'bg-slate-100 text-slate-600 dark:bg-[#0B111E] dark:text-slate-300'
                            }`}
                          >
                            {remLabel}
                          </span>
                        </div>

                        <div className="w-full h-2 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden relative">
                          <div
                            className="h-full bg-[#00A86B] dark:bg-[#10B981] rounded-full transition-all duration-500 ease-out"
                            style={{ width: `${row.progressPercent}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          <div onClick={(e) => e.stopPropagation()}>
                            <span>Planned: </span>
                            {row.isCatchAll ? (
                              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                                {formatCurrency(0)}
                              </strong>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLimitId(row.id);
                                  setEditLimitVal(String(row.planned));
                                }}
                                className="font-semibold text-slate-700 dark:text-slate-200 underline decoration-dotted"
                              >
                                {formatCurrency(row.planned)}
                              </button>
                            )}
                          </div>
                          <div>
                            <span>Actual: </span>
                            <strong className="font-bold text-[#00A86B] dark:text-[#10B981]">
                              {formatCurrency(row.actual)}
                            </strong>
                          </div>
                        </div>

                        {!row.isCatchAll && b && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-[#1E293B]"
                          >
                            <button
                              type="button"
                              onClick={() => openCategorySettingsModal(b)}
                              aria-label={`Edit category ${row.category}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            {onDeleteCategory && (
                              <button
                                type="button"
                                onClick={() => openDeleteCategoryConfirm(b)}
                                aria-label={`Delete category ${row.category}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-red-600 dark:text-[#EF4444] bg-red-50 dark:bg-red-950/30 border border-red-200/80 dark:border-red-900/40 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {incomeBudget.rows.length === 0 && (
                  <div className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                    <span>No income recorded for {activeMonthOption.label} yet.</span>
                    <button
                      type="button"
                      onClick={() =>
                        openAddModalWithPreset({
                          mode: 'preinstalled',
                          categoryName: 'Paychecks',
                        })
                      }
                      className="font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                    >
                      + Add Paychecks Budget
                    </button>
                  </div>
                )}

                {/* Total Income Footer Row — Desktop 5-col grid */}
                <div
                  data-testid="total-income-footer-desktop"
                  className={`${DESKTOP_BUDGET_GRID} py-3 bg-slate-50/50 dark:bg-[#0B111E]/40 text-xs font-bold`}
                >
                  <div className="text-[#0F172A] dark:text-slate-100">
                    Total Income
                  </div>
                  <div aria-hidden="true" />
                  <div
                    data-testid="total-income-planned"
                    className="text-slate-700 dark:text-slate-200 text-right tabular-nums whitespace-nowrap flex justify-end"
                  >
                    {formatCurrency(incomeBudget.totalPlanned)}
                  </div>
                  <div
                    data-testid="total-income-actual"
                    className="text-[#00A86B] dark:text-[#10B981] text-right tabular-nums whitespace-nowrap flex justify-end"
                  >
                    {formatCurrency(incomeBudget.totalActual)}
                  </div>
                  <div
                    data-testid="total-income-variance"
                    className={`text-right tabular-nums whitespace-nowrap flex justify-end ${
                      incomeBudget.totalVariance >= 0
                        ? 'text-[#00A86B] dark:text-[#10B981]'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="px-2">
                      {incomeBudget.totalVariance > 0
                        ? `+${formatCurrency(incomeBudget.totalVariance)} extra`
                        : incomeBudget.totalVariance < 0
                        ? `${formatCurrency(Math.abs(incomeBudget.totalVariance))} expected`
                        : formatCurrency(0)}
                    </span>
                  </div>
                </div>

                {/* Total Income Footer Row — Mobile stacked 3-column grid (< 768px) */}
                <div className="md:hidden px-4 py-3.5 bg-slate-50/60 dark:bg-[#0B111E]/50 space-y-2">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                    Total Income
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Planned
                      </span>
                      <span className="font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {formatCurrency(incomeBudget.totalPlanned)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Actual
                      </span>
                      <span className="font-bold text-[#00A86B] dark:text-[#10B981] whitespace-nowrap">
                        {formatCurrency(incomeBudget.totalActual)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Variance
                      </span>
                      <span className="font-bold text-[#00A86B] dark:text-[#10B981] whitespace-nowrap">
                        {incomeBudget.totalVariance > 0
                          ? `+${formatCurrency(incomeBudget.totalVariance)} extra`
                          : incomeBudget.totalVariance < 0
                          ? `${formatCurrency(Math.abs(incomeBudget.totalVariance))} expected`
                          : formatCurrency(0)}
                      </span>
                    </div>
                  </div>
                </div>

                {(incomeBudget.excludedDedicatedFundIncome > 0 ||
                  incomeBudget.excludedRentalIncome > 0) && (
                  <div
                    data-testid="income-exclusion-footnotes"
                    className="px-4 py-2 bg-slate-50/40 dark:bg-[#0B111E]/30 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1"
                  >
                    {incomeBudget.excludedDedicatedFundIncome > 0 && (
                      <span>
                        Excludes {formatCurrency(incomeBudget.excludedDedicatedFundIncome)} reserved in Dedicated Funds
                      </span>
                    )}
                    {incomeBudget.excludedRentalIncome > 0 && (
                      <span>
                        Excludes {formatCurrency(incomeBudget.excludedRentalIncome)} rental income (Isolate Rental P&amp;L on)
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 2. Collapsible EXPENSES Section Grouped by Parent Category */}
          <section
            aria-label="Expenses budget section"
            className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl overflow-hidden min-w-0"
          >
            {/* Desktop Column Header Row (hidden on mobile < 768px) */}
            <div className={`${DESKTOP_BUDGET_GRID} py-3.5 bg-slate-50/70 dark:bg-[#0B111E]/60 border-b border-[#E2E8F0] dark:border-[#1E293B]`}>
              <button
                type="button"
                onClick={() => setExpensesSectionOpen((prev) => !prev)}
                className="flex items-center gap-2 text-left cursor-pointer min-w-0"
              >
                {expensesSectionOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                  Expenses
                </span>
                <span className="text-xs text-slate-400 font-medium truncate">
                  · Grouped by Category
                </span>
              </button>

              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Progress
              </div>
              <div className="text-right tabular-nums whitespace-nowrap flex justify-end text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Planned
              </div>
              <div className="text-right tabular-nums whitespace-nowrap flex justify-end text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Actual
              </div>
              <div className="text-right tabular-nums whitespace-nowrap flex justify-end text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span className="px-2">Remaining</span>
              </div>
            </div>

            {/* Mobile Section Title Bar (md:hidden — hides PLANNED | ACTUAL | REMAINING headers on mobile) */}
            <div className="flex md:hidden items-center justify-between px-4 py-3 bg-slate-50/70 dark:bg-[#0B111E]/60 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setExpensesSectionOpen((prev) => !prev)}
                className="flex items-center gap-2 text-left cursor-pointer min-w-0"
              >
                {expensesSectionOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                  Expenses
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  · Grouped by Category
                </span>
              </button>
            </div>

            {expensesSectionOpen && (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {groupedExpenseBudgets.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <p className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                      No expense budgets configured yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Add pre-installed categories like Rent, Groceries, or Restaurants &amp; Bars to track your monthly spending pace.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAddModalWithPreset()}
                      className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add First Budget Category
                    </button>
                  </div>
                ) : (
                  groupedExpenseBudgets.map((grp) => {
                    const isGroupCollapsed = Boolean(collapsedGroups[grp.group]);
                    const groupOver = grp.totalRemaining < -0.005;
                    const groupPct =
                      grp.totalEffectivePlanned > 0
                        ? Math.min(100, Math.round((grp.totalActual / grp.totalEffectivePlanned) * 100))
                        : grp.totalActual > 0
                        ? 100
                        : 0;
                    const groupRemainingStr = groupOver
                      ? `-${formatCurrency(Math.abs(grp.totalRemaining))}`
                      : formatCurrency(grp.totalRemaining);

                    return (
                      <div key={grp.group}>
                        {/* Parent Group Header Row — Desktop 5-col grid */}
                        <div className={`${DESKTOP_BUDGET_GRID} py-2.5 bg-slate-50/50 dark:bg-[#0B111E]/30`}>
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedGroups((prev) => ({
                                ...prev,
                                [grp.group]: !prev[grp.group],
                              }))
                            }
                            className="flex items-center gap-2 text-left cursor-pointer min-w-0"
                          >
                            {isGroupCollapsed ? (
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 truncate">
                              {grp.group}
                            </span>
                            <span className="text-[11px] text-slate-400 shrink-0">
                              ({grp.items.length})
                            </span>
                          </button>

                          <div aria-hidden="true" />

                          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 text-right tabular-nums whitespace-nowrap flex justify-end">
                            {formatCurrency(grp.totalEffectivePlanned)}
                          </div>
                          <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-100 text-right tabular-nums whitespace-nowrap flex justify-end">
                            {formatCurrency(grp.totalActual)}
                          </div>
                          <div
                            className={`text-xs font-semibold text-right tabular-nums whitespace-nowrap flex justify-end ${
                              groupOver
                                ? 'text-red-600 dark:text-[#EF4444]'
                                : 'text-[#00A86B] dark:text-[#10B981]'
                            }`}
                          >
                            <span className="px-2">{groupRemainingStr}</span>
                          </div>
                        </div>

                        {/* Parent Group Header Row — Mobile stacked 2-line layout (< 768px) */}
                        <div className="md:hidden px-4 py-3 bg-slate-50/60 dark:bg-[#0B111E]/40 space-y-2">
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedGroups((prev) => ({
                                  ...prev,
                                  [grp.group]: !prev[grp.group],
                                }))
                              }
                              className="flex items-center gap-2 text-left cursor-pointer min-w-0 flex-1"
                            >
                              {isGroupCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <BudgetCategoryIcon iconKey={grp.icon} className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981] shrink-0" />
                              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 truncate">
                                {grp.group}
                              </span>
                              <span className="text-[11px] text-slate-400 shrink-0">
                                ({grp.items.length})
                              </span>
                            </button>

                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                                groupOver
                                  ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-[#EF4444]'
                                  : 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/40 dark:text-[#10B981]'
                              }`}
                            >
                              {groupRemainingStr}
                            </span>
                          </div>

                          <div className="w-full h-1.5 bg-slate-200/80 dark:bg-[#0B111E] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                groupOver
                                  ? 'bg-red-600 dark:bg-[#EF4444]'
                                  : 'bg-[#00A86B] dark:bg-[#10B981]'
                              }`}
                              style={{ width: `${groupPct}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            <span>
                              Planned:{' '}
                              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                                {formatCurrency(grp.totalEffectivePlanned)}
                              </strong>
                            </span>
                            <span>
                              Actual:{' '}
                              <strong className="font-bold text-[#0F172A] dark:text-slate-100">
                                {formatCurrency(grp.totalActual)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        {/* Subcategory Rows inside Parent Group */}
                        {!isGroupCollapsed && (
                          <div className="divide-y divide-slate-100 dark:divide-[#1E293B]/60">
                            {grp.items.map((b) => renderExpenseBudgetRow(b))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Collapsible "Show X unbudgeted" Row */}
                {unbudgetedSummary.unbudgetedExpenseCategories.length > 0 && (
                  <div className="bg-amber-50/30 dark:bg-amber-950/10">
                    <button
                      type="button"
                      data-testid="toggle-unbudgeted-btn"
                      onClick={() => setUnbudgetedOpen((prev) => !prev)}
                      className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-amber-700 dark:text-[#F59E0B] hover:bg-amber-50/60 dark:hover:bg-amber-950/20 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        {unbudgetedOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {unbudgetedOpen ? 'Hide' : 'Show'}{' '}
                          {unbudgetedSummary.unbudgetedExpenseCategories.length} unbudgeted{' '}
                          {unbudgetedSummary.unbudgetedExpenseCategories.length === 1
                            ? 'category'
                            : 'categories'}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums whitespace-nowrap">
                        {formatCurrency(unbudgetedSummary.totalUnbudgetedExpenses)} unbudgeted spend
                      </span>
                    </button>

                    {unbudgetedOpen && (
                      <div className="divide-y divide-amber-200/40 dark:divide-[#1E293B]">
                        {unbudgetedSummary.unbudgetedExpenseCategories.map(
                          (unb: UnbudgetedCategorySummary) => (
                            <div
                              key={unb.category}
                              onClick={() => openUnbudgetedDrilldown(unb.category)}
                              className="hover:bg-amber-50/50 dark:hover:bg-[#1E293B]/40 transition-colors cursor-pointer"
                            >
                              {/* Desktop Unbudgeted Expense Row */}
                              <div className={`${DESKTOP_BUDGET_GRID} py-3`}>
                                <div className="flex items-center gap-3 min-w-0 pl-3">
                                  <div className="w-8 h-8 rounded-lg bg-amber-100/80 dark:bg-amber-950/50 text-amber-700 dark:text-[#F59E0B] flex items-center justify-center shrink-0">
                                    <BudgetCategoryIcon iconKey={unb.icon} className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                                      {unb.category}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                                      <span>{unb.group} ·</span>
                                      {onJumpToTransactions ? (
                                        <button
                                          type="button"
                                          data-testid={`unbudgeted-jump-tx-${unb.category}`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onJumpToTransactions(unb.category, selectedMonthPrefix);
                                          }}
                                          className="font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                                        >
                                          {unb.transactions.length}{' '}
                                          {unb.transactions.length === 1 ? 'tx' : 'txs'} →
                                        </button>
                                      ) : (
                                        <span>
                                          {unb.transactions.length}{' '}
                                          {unb.transactions.length === 1 ? 'tx' : 'txs'}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="min-w-0">
                                  <div className="w-full h-2 bg-red-100 dark:bg-red-950/50 rounded-full overflow-hidden">
                                    <div className="h-full w-full bg-red-500 rounded-full" />
                                  </div>
                                </div>

                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-right tabular-nums whitespace-nowrap flex justify-end"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const isPreinstalled = ALL_PREINSTALLED_SUBCATEGORIES.some(
                                        (s) =>
                                          normalizeCategoryKey(s.name) ===
                                          normalizeCategoryKey(unb.category)
                                      );
                                      openAddModalWithPreset({
                                        mode: isPreinstalled ? 'preinstalled' : 'custom',
                                        categoryName: unb.category,
                                        group: unb.group,
                                        icon: unb.icon,
                                      });
                                    }}
                                    className="text-[11px] font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer whitespace-nowrap"
                                  >
                                    + Set Budget
                                  </button>
                                </div>

                                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 text-right tabular-nums whitespace-nowrap flex justify-end">
                                  {formatCurrency(unb.actualAmount)}
                                </div>

                                <div className="text-right tabular-nums whitespace-nowrap flex justify-end">
                                  <span className="inline-flex items-center justify-end px-2 py-0.5 rounded-md text-xs font-bold bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-[#EF4444] whitespace-nowrap">
                                    -{formatCurrency(unb.actualAmount)}
                                  </span>
                                </div>
                              </div>

                              {/* Mobile Stacked Unbudgeted Expense Row (< 768px) */}
                              <div className="md:hidden px-4 py-3 space-y-2">
                                <div className="flex items-center justify-between gap-2 min-w-0">
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <div className="w-7 h-7 rounded-lg bg-amber-100/80 dark:bg-amber-950/50 text-amber-700 dark:text-[#F59E0B] flex items-center justify-center shrink-0">
                                      <BudgetCategoryIcon iconKey={unb.icon} className="w-3.5 h-3.5" />
                                    </div>
                                    <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                                      {unb.category}
                                    </span>
                                  </div>
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-[#EF4444] tabular-nums whitespace-nowrap shrink-0">
                                    -{formatCurrency(unb.actualAmount)}
                                  </span>
                                </div>

                                <div className="w-full h-2 bg-red-100 dark:bg-red-950/50 rounded-full overflow-hidden">
                                  <div className="h-full w-full bg-red-500 rounded-full" />
                                </div>

                                <div className="flex items-center justify-between gap-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const isPreinstalled = ALL_PREINSTALLED_SUBCATEGORIES.some(
                                          (s) =>
                                            normalizeCategoryKey(s.name) ===
                                            normalizeCategoryKey(unb.category)
                                        );
                                        openAddModalWithPreset({
                                          mode: isPreinstalled ? 'preinstalled' : 'custom',
                                          categoryName: unb.category,
                                          group: unb.group,
                                          icon: unb.icon,
                                        });
                                      }}
                                      className="font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline"
                                    >
                                      + Set Budget
                                    </button>
                                    {onJumpToTransactions && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onJumpToTransactions(unb.category, selectedMonthPrefix)
                                        }
                                        className="font-semibold text-slate-600 dark:text-slate-300 hover:text-[#00A86B] hover:underline"
                                      >
                                        {unb.transactions.length} txs →
                                      </button>
                                    )}
                                  </div>
                                  <div>
                                    <span>Actual: </span>
                                    <strong className="font-bold text-[#0F172A] dark:text-slate-100">
                                      {formatCurrency(unb.actualAmount)}
                                    </strong>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Total Expenses Footer Row — Desktop 5-col grid */}
                <div className={`${DESKTOP_BUDGET_GRID} py-3.5 bg-slate-50/70 dark:bg-[#0B111E]/50 text-xs font-bold`}>
                  <div className="text-[#0F172A] dark:text-slate-100">
                    Total Expenses
                  </div>
                  <div aria-hidden="true" />
                  <div className="text-slate-700 dark:text-slate-200 text-right tabular-nums whitespace-nowrap flex justify-end">
                    {formatCurrency(totalEffectivePlannedExpenses)}
                  </div>
                  <div className="text-[#0F172A] dark:text-slate-100 text-right tabular-nums whitespace-nowrap flex justify-end">
                    {formatCurrency(totalActualExpenses)}
                  </div>
                  <div
                    className={`text-right tabular-nums whitespace-nowrap flex justify-end ${
                      totalExpensesRemaining < -0.005
                        ? 'text-red-600 dark:text-[#EF4444]'
                        : 'text-[#00A86B] dark:text-[#10B981]'
                    }`}
                  >
                    <span className="px-2">
                      {totalExpensesRemaining < -0.005
                        ? `-${formatCurrency(Math.abs(totalExpensesRemaining))}`
                        : formatCurrency(totalExpensesRemaining)}
                    </span>
                  </div>
                </div>

                {/* Total Expenses Footer Row — Mobile stacked 3-column grid (< 768px) */}
                <div className="md:hidden px-4 py-3.5 bg-slate-50/70 dark:bg-[#0B111E]/50 space-y-2">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                    Total Expenses
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Planned
                      </span>
                      <span className="font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {formatCurrency(totalEffectivePlannedExpenses)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Actual
                      </span>
                      <span className="font-bold text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
                        {formatCurrency(totalActualExpenses)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Remaining
                      </span>
                      <span
                        className={`font-bold whitespace-nowrap ${
                          totalExpensesRemaining < -0.005
                            ? 'text-red-600 dark:text-[#EF4444]'
                            : 'text-[#00A86B] dark:text-[#10B981]'
                        }`}
                      >
                        {totalExpensesRemaining < -0.005
                          ? `-${formatCurrency(Math.abs(totalExpensesRemaining))}`
                          : formatCurrency(totalExpensesRemaining)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 3. Collapsible GOALS / CONTRIBUTIONS Section */}
          <section
            aria-label="Goals and contributions section"
            className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl overflow-hidden min-w-0"
          >
            {/* Desktop Column Header Row (hidden on mobile < 768px) */}
            <div className={`${DESKTOP_BUDGET_GRID} py-3.5 bg-slate-50/70 dark:bg-[#0B111E]/60 border-b border-[#E2E8F0] dark:border-[#1E293B]`}>
              <button
                type="button"
                onClick={() => setGoalsSectionOpen((prev) => !prev)}
                className="flex items-center gap-2 text-left cursor-pointer min-w-0"
              >
                {goalsSectionOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  Goals &amp; Contributions
                </span>
              </button>

              <div aria-hidden="true" />
              <div className="text-right tabular-nums whitespace-nowrap flex justify-end text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Planned
              </div>
              <div className="text-right tabular-nums whitespace-nowrap flex justify-end text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Allocated
              </div>
              <div className="text-right tabular-nums whitespace-nowrap flex justify-end text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span className="px-2">Status</span>
              </div>
            </div>

            {/* Mobile Section Title Bar (< 768px) */}
            <div className="flex md:hidden items-center justify-between px-4 py-3 bg-slate-50/70 dark:bg-[#0B111E]/60 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setGoalsSectionOpen((prev) => !prev)}
                className="flex items-center gap-2 text-left cursor-pointer min-w-0"
              >
                {goalsSectionOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  Goals &amp; Contributions
                </span>
              </button>
            </div>

            {goalsSectionOpen && (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {visibleBudgetGoalSummaries.length === 0 ? (
                  <div className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
                    No monthly goal or investment contributions configured yet.
                  </div>
                ) : (
                  visibleBudgetGoalSummaries.map((item) => {
                    const statusBadgeClass =
                      item.budgetStatusLabel === 'Target Met' ||
                      item.budgetStatusLabel === 'On Track' ||
                      item.budgetStatusLabel === 'Active'
                        ? 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/40 dark:text-[#10B981]'
                        : item.budgetStatusLabel === 'Net Withdrawal'
                        ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-[#EF4444]'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
                    const actualValueClass =
                      item.monthlyNet < 0
                        ? 'text-red-600 dark:text-[#EF4444]'
                        : 'text-[#00A86B] dark:text-[#10B981]';
                    const formattedNet =
                      item.monthlyNet < 0
                        ? `-${formatCurrency(Math.abs(item.monthlyNet))}`
                        : formatCurrency(item.monthlyNet);

                    return (
                      <div key={item.key} data-testid={`budget-contribution-row-${item.targetId}`}>
                        {/* Desktop Goal / Investment Row */}
                        <div className={`${DESKTOP_BUDGET_GRID} py-3 text-xs`}>
                          <div className="flex items-center gap-3 min-w-0 pl-3">
                            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center shrink-0">
                              <Target className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                                {item.name}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {item.targetType === 'investment' ? 'Investment' : item.subtitle}
                                {item.linkedTransactionCount > 0
                                  ? ` · ${item.linkedTransactionCount} linked tx`
                                  : ''}
                              </div>
                            </div>
                          </div>
                          <div className="min-w-0">
                            {item.monthlyProgressPercent !== null && (
                              <div className="w-full h-2 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#00A86B] dark:bg-[#10B981] rounded-full transition-all duration-500"
                                  style={{ width: `${item.monthlyProgressPercent}%` }}
                                />
                              </div>
                            )}
                          </div>
                          <div className="font-semibold text-slate-700 dark:text-slate-200 text-right tabular-nums whitespace-nowrap flex justify-end">
                            {formatCurrency(item.monthlyTarget)}
                          </div>
                          <div
                            className={`font-bold text-right tabular-nums whitespace-nowrap flex justify-end ${actualValueClass}`}
                          >
                            {formattedNet}
                          </div>
                          <div className="text-right tabular-nums whitespace-nowrap flex justify-end">
                            <span
                              className={`inline-flex items-center justify-end px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${statusBadgeClass}`}
                            >
                              {item.budgetStatusLabel}
                            </span>
                          </div>
                        </div>

                        {/* Mobile Stacked Goal / Investment Row (< 768px) */}
                        <div className="md:hidden px-4 py-3 space-y-2">
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center shrink-0">
                                <Target className="w-3.5 h-3.5" />
                              </div>
                              <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                                {item.name}
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${statusBadgeClass}`}
                            >
                              {item.budgetStatusLabel}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            <span>
                              Planned:{' '}
                              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                                {formatCurrency(item.monthlyTarget)}
                              </strong>
                            </span>
                            <span>
                              Allocated:{' '}
                              <strong className={`font-bold ${actualValueClass}`}>
                                {formattedNet}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}

                {/* Total Goal Contributions Footer Row — Desktop */}
                <div
                  data-testid="total-goal-contributions-footer"
                  className={`${DESKTOP_BUDGET_GRID} py-3 bg-slate-50/50 dark:bg-[#0B111E]/40 text-xs font-bold`}
                >
                  <div className="text-[#0F172A] dark:text-slate-100">
                    Total Goal Contributions
                  </div>
                  <div aria-hidden="true" />
                  <div className="text-right tabular-nums whitespace-nowrap flex justify-end">
                    {formatCurrency(contributionTracker.totalMonthlyPlanned)}/mo
                  </div>
                  <div
                    className={`text-right tabular-nums whitespace-nowrap flex justify-end ${
                      contributionTracker.totalMonthlyNet < 0
                        ? 'text-red-600 dark:text-[#EF4444]'
                        : 'text-[#00A86B] dark:text-[#10B981]'
                    }`}
                  >
                    {contributionTracker.totalMonthlyNet < 0
                      ? `-${formatCurrency(Math.abs(contributionTracker.totalMonthlyNet))}`
                      : formatCurrency(contributionTracker.totalMonthlyNet)}
                    /mo
                  </div>
                  <div className="text-slate-400 text-right tabular-nums whitespace-nowrap flex justify-end">
                    <span className="px-2">—</span>
                  </div>
                </div>

                {/* Total Goal Contributions Footer Row — Mobile stacked 3-column grid (< 768px) */}
                <div className="md:hidden px-4 py-3.5 bg-slate-50/60 dark:bg-[#0B111E]/50 space-y-2">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                    Total Goal Contributions
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Planned
                      </span>
                      <span className="font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {formatCurrency(contributionTracker.totalMonthlyPlanned)}/mo
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Allocated
                      </span>
                      <span
                        className={`font-bold whitespace-nowrap ${
                          contributionTracker.totalMonthlyNet < 0
                            ? 'text-red-600 dark:text-[#EF4444]'
                            : 'text-[#00A86B] dark:text-[#10B981]'
                        }`}
                      >
                        {contributionTracker.totalMonthlyNet < 0
                          ? `-${formatCurrency(Math.abs(contributionTracker.totalMonthlyNet))}`
                          : formatCurrency(contributionTracker.totalMonthlyNet)}
                        /mo
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Status
                      </span>
                      <span className="font-bold text-slate-400 whitespace-nowrap">
                        —
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* REMOVED / HIDDEN CATEGORIES SECTION */}
          {hiddenCategoryDisplayItems.length > 0 && onRestoreHiddenCategory && (
            <section
              data-testid="removed-hidden-categories-section"
              className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl overflow-hidden"
            >
              <button
                type="button"
                data-testid="toggle-hidden-categories-btn"
                onClick={() => setHiddenSectionOpen((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-[#0B111E]/60 hover:bg-slate-100/70 dark:hover:bg-[#1E293B]/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {hiddenSectionOpen ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 truncate">
                    Removed / Hidden Categories
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200/80 dark:bg-[#1E293B] text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                    {hiddenCategoryDisplayItems.length}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-400 shrink-0">
                  {hiddenSectionOpen ? 'Hide' : 'Manage'}
                </span>
              </button>

              {hiddenSectionOpen && (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B] border-t border-[#E2E8F0] dark:border-[#1E293B]">
                  {hiddenCategoryDisplayItems.map((item) => (
                    <div
                      key={item.key}
                      data-testid={`hidden-category-row-${item.key.replace(/[^a-z0-9]+/g, '-')}`}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0">
                          <BudgetCategoryIcon iconKey={item.icon} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {item.group} · {item.isBuiltin ? 'Built-in default' : 'Hidden category'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`restore-hidden-cat-${item.key.replace(/[^a-z0-9]+/g, '-')}`}
                        onClick={() => onRestoreHiddenCategory(item.key)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#00A86B] dark:text-[#10B981] bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 border border-[#00A86B]/25 shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* STICKY RIGHT SUMMARY SIDEBAR (4 Cols) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          {/* Top Highlight Card: Left to Budget */}
          <div
            data-testid="left-to-budget-card"
            className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Left to Budget
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {activeMonthOption.label}
              </span>
            </div>

            <div
              data-testid="left-to-budget-value"
              className={`text-3xl font-extrabold tabular-nums ${
                leftToBudgetBase >= 0
                  ? 'text-[#00A86B] dark:text-[#10B981]'
                  : 'text-red-600 dark:text-[#EF4444]'
              }`}
            >
              {formatCurrency(leftToBudgetBase)}
            </div>

            {extraMonthlyIncome > 0 && (
              <div
                data-testid="left-to-budget-extra-income-pill"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/50 dark:text-[#10B981] border border-emerald-200 dark:border-emerald-800/60 tabular-nums"
              >
                Includes +{formatCurrency(extraMonthlyIncome)} extra income
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-[#1E293B] space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>
                  {extraMonthlyIncome > 0 ? 'Effective Income' : 'Planned Income'}
                </span>
                <span className="font-bold text-[#00A86B] dark:text-[#10B981]">
                  +{formatCurrency(effectivePlannedIncome)}
                </span>
              </div>
              {extraMonthlyIncome > 0 && (
                <div className="flex items-center justify-between text-[11px] text-[#00A86B] dark:text-[#10B981]">
                  <span>Includes extra earned over {formatCurrency(budgetedPlannedIncome)}</span>
                  <span className="font-semibold">+{formatCurrency(extraMonthlyIncome)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>Planned Expenses (Base)</span>
                <span className="font-bold text-[#0F172A] dark:text-slate-100">
                  -{formatCurrency(totalPlannedExpenses)}
                </span>
              </div>
              {goalContributions > 0 && (
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Goal Contributions</span>
                  <span className="font-semibold">
                    -{formatCurrency(goalContributions)} ({formatCurrency(leftToBudgetAfterGoals)} net)
                  </span>
                </div>
              )}
              {(totalIncomingRollover !== 0 || totalMonthlyCredits > 0) && (
                <div className="pt-1.5 mt-1.5 border-t border-slate-100 dark:border-[#1E293B] space-y-1 text-[11px]">
                  {totalIncomingRollover !== 0 && (
                    <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                      <span>Prior-Mo. Carryover</span>
                      <span
                        className={`font-semibold ${
                          totalIncomingRollover > 0
                            ? 'text-[#00A86B] dark:text-[#10B981]'
                            : 'text-red-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {totalIncomingRollover > 0 ? '+' : ''}
                        {formatCurrency(totalIncomingRollover)}
                      </span>
                    </div>
                  )}
                  {totalMonthlyCredits > 0 && (
                    <div className="flex items-center justify-between text-sky-700 dark:text-sky-400">
                      <span>Credits / Paybacks Applied</span>
                      <span className="font-semibold">+{formatCurrency(totalMonthlyCredits)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 font-semibold">
                    <span>Expense Budget Remaining</span>
                    <span
                      className={
                        totalExpensesRemaining < -0.005
                          ? 'text-red-600 dark:text-[#EF4444]'
                          : 'text-[#00A86B] dark:text-[#10B981]'
                      }
                    >
                      {totalExpensesRemaining < -0.005
                        ? `-${formatCurrency(Math.abs(totalExpensesRemaining))}`
                        : formatCurrency(totalExpensesRemaining)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {cashAvailability.totalReservedFunds > 0 && (
            <div
              data-testid="budget-cash-availability-card"
              className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 space-y-2 text-xs tabular-nums"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Cash Availability
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>Total Cash</span>
                <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                  {formatCurrency(cashAvailability.totalCash)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#00A86B] dark:text-[#10B981]">
                <button
                  type="button"
                  onClick={() => onNavigateToDedicatedFunds?.()}
                  className="underline decoration-dotted hover:opacity-80 text-left cursor-pointer"
                >
                  − Reserved in Dedicated Funds
                </button>
                <span className="font-semibold">
                  -{formatCurrency(cashAvailability.totalReservedFunds)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-[#1E293B] font-bold text-[#0F172A] dark:text-slate-100">
                <span>Available for General Spending</span>
                <span>{formatCurrency(cashAvailability.availableForGeneralSpending)}</span>
              </div>
            </div>
          )}

          {/* Summary Card: Income & Expenses Progress Bars */}
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                {activeMonthOption.label} Summary
              </h3>
              <span className="text-[11px] text-slate-400 tabular-nums">
                Pace: {todayPacePercent}% of mo
              </span>
            </div>

            {/* Income Progress Summary */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0F172A] dark:text-slate-100">
                  Income
                </span>
                <span
                  className={`tabular-nums font-semibold ${
                    extraMonthlyIncome > 0
                      ? 'text-[#00A86B] dark:text-[#10B981]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {extraMonthlyIncome > 0
                    ? `+${formatCurrency(extraMonthlyIncome)} extra`
                    : `${formatCurrency(
                        Math.max(0, Number((budgetedPlannedIncome - actualMonthlyIncome).toFixed(2)))
                      )} expected`}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#00A86B] dark:bg-[#10B981] rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${
                      computeIncomeCategoryVariance(budgetedPlannedIncome, actualMonthlyIncome)
                        .progressPercent
                    }%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  <strong className="text-[#0F172A] dark:text-slate-100">
                    {formatCurrency(actualMonthlyIncome)}
                  </strong>{' '}
                  earned
                </span>
                <span>{formatCurrency(budgetedPlannedIncome)} planned</span>
              </div>
            </div>

            {/* Expenses Progress Summary */}
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-[#1E293B]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0F172A] dark:text-slate-100">
                  Expenses
                </span>
                <span
                  data-testid="summary-expenses-remaining"
                  className={`font-semibold tabular-nums ${
                    totalExpensesRemaining < -0.005
                      ? 'text-red-600 dark:text-[#EF4444]'
                      : 'text-[#00A86B] dark:text-[#10B981]'
                  }`}
                >
                  {totalExpensesRemaining < -0.005
                    ? `${formatCurrency(Math.abs(totalExpensesRemaining))} over`
                    : `${formatCurrency(totalExpensesRemaining)} remaining`}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden relative">
                <div
                  className={`h-full rounded-full transition-all duration-500 ease-out ${
                    totalExpensesRemaining < -0.005
                      ? 'bg-red-600 dark:bg-[#EF4444]'
                      : 'bg-[#00A86B] dark:bg-[#10B981]'
                  }`}
                  style={{
                    width: `${
                      totalEffectivePlannedExpenses > 0
                        ? Math.max(
                            0,
                            Math.min(
                              100,
                              Math.round(
                                (totalActualExpenses / totalEffectivePlannedExpenses) * 100
                              )
                            )
                          )
                        : totalActualExpenses > 0
                        ? 100
                        : 0
                    }%`,
                  }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-900/50 dark:bg-white/60 pointer-events-none"
                  style={{ left: `${todayPacePercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  <strong className="text-[#0F172A] dark:text-slate-100">
                    {formatCurrency(totalActualExpenses)}
                  </strong>{' '}
                  spent
                </span>
                <span>{formatCurrency(totalEffectivePlannedExpenses)} planned</span>
              </div>
              {totalMonthlyCredits > 0 && (
                <div className="text-[11px] font-medium text-sky-700 dark:text-sky-400 tabular-nums">
                  +{formatCurrency(totalMonthlyCredits)} credit included in remaining
                </div>
              )}
            </div>

            {/* Download CSV Button */}
            <div className="pt-3 border-t border-slate-100 dark:border-[#1E293B]">
              <button
                type="button"
                data-testid="download-budget-csv-btn"
                onClick={handleDownloadBudgetCsv}
                className="w-full py-2.5 px-4 text-xs font-semibold text-[#0F172A] dark:text-slate-100 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                <span>Download CSV</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* SLIDE-OVER TRANSACTION DRILL-DOWN DRAWER */}
      {activeDrilldown && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="budget-drilldown-title"
          data-testid="budget-category-drilldown-drawer"
          onClick={closeBudgetDrilldown}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111A2E] border-l border-[#E2E8F0] dark:border-[#1E293B] w-full max-w-xl h-full flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="p-4 sm:p-5 border-b border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-[#00A86B]/20 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center shrink-0">
                    <BudgetCategoryIcon iconKey={activeDrilldown.target.icon} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                      {activeDrilldown.target.group} · {activeMonthOption.label}
                    </div>
                    <h3
                      id="budget-drilldown-title"
                      className="text-lg font-bold text-[#0F172A] dark:text-slate-100 truncate"
                    >
                      {activeDrilldown.target.category}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close category transactions drawer"
                  onClick={closeBudgetDrilldown}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E293B] shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {activeDrilldown.target.type === 'budgeted' &&
                activeDrilldown.target.budgetId && (() => {
                  const targetStatus = displayedBudgetStatuses.find(
                    (s) => s.id === activeDrilldown.target.budgetId
                  );
                  if (!targetStatus) return null;
                  const isBuiltin = isBuiltinBudgetCategory(targetStatus.category);
                  return (
                    <div className="flex flex-wrap items-center gap-2">
                      {onUpdateCategory && (
                        <button
                          type="button"
                          data-testid="detail-rename-btn"
                          onClick={() =>
                            detailEditOpen
                              ? setDetailEditOpen(false)
                              : openDetailRenamePanel(activeDrilldown.target)
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                            detailEditOpen
                              ? 'bg-[#00A86B]/10 text-[#00A86B] dark:text-[#10B981] border-[#00A86B]/40'
                              : 'text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:text-[#00A86B] border-slate-200 dark:border-[#1E293B]'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Rename</span>
                        </button>
                      )}
                      {onDeleteCategory && (
                        <button
                          type="button"
                          data-testid="detail-remove-btn"
                          onClick={() =>
                            detailRemoveConfirmOpen
                              ? setDetailRemoveConfirmOpen(false)
                              : openDetailRemovePanel()
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                            detailRemoveConfirmOpen
                              ? 'bg-red-600 text-white border-red-600'
                              : 'text-red-600 dark:text-[#EF4444] bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 border-red-200 dark:border-red-900/40'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isBuiltin ? 'Remove from Budget' : 'Delete Category'}</span>
                        </button>
                      )}
                    </div>
                  );
                })()}
            </div>

            {/* Inline Rename & Group/Limit Editor inside Detail Modal */}
            {detailEditOpen &&
              activeDrilldown.target.type === 'budgeted' &&
              activeDrilldown.target.budgetId &&
              onUpdateCategory && (
                <form
                  data-testid="detail-rename-panel"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveDetailRename(activeDrilldown.target);
                  }}
                  className="px-4 sm:px-5 py-3.5 bg-emerald-50/50 dark:bg-emerald-950/20 border-b border-[#E2E8F0] dark:border-[#1E293B] space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-1">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Category Name
                      </label>
                      <input
                        type="text"
                        data-testid="detail-rename-name-input"
                        value={detailRenameName}
                        onChange={(e) => {
                          setDetailRenameName(e.target.value);
                          setDetailRenameError('');
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Group
                      </label>
                      <select
                        data-testid="detail-rename-group-select"
                        value={detailRenameGroup}
                        onChange={(e) => setDetailRenameGroup(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                      >
                        {Array.from(
                          new Set([
                            ...PREINSTALLED_BUDGET_GROUPS.map((g) => g.group),
                            detailRenameGroup || 'Other',
                          ])
                        ).map((grpName) => (
                          <option key={grpName} value={grpName}>
                            {grpName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Planned Limit ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        data-testid="detail-rename-limit-input"
                        value={detailRenameLimit}
                        onChange={(e) => {
                          setDetailRenameLimit(e.target.value);
                          setDetailRenameError('');
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 tabular-nums"
                        required
                      />
                    </div>
                  </div>
                  {detailRenameError && (
                    <div
                      data-testid="detail-rename-error"
                      className="text-xs font-medium text-red-600 dark:text-[#EF4444]"
                    >
                      {detailRenameError}
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDetailEditOpen(false);
                        setDetailRenameError('');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      data-testid="detail-rename-save-btn"
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}

            {/* Inline Remove / Delete Confirmation inside Detail Modal */}
            {detailRemoveConfirmOpen &&
              activeDrilldown.target.type === 'budgeted' &&
              activeDrilldown.target.budgetId &&
              onDeleteCategory && (() => {
                const matchedCountAllMonths = countCategoryTransactionsAllMonths(
                  activeDrilldown.target.category
                );
                const isBuiltin = isBuiltinBudgetCategory(activeDrilldown.target.category);
                return (
                  <div
                    data-testid="detail-remove-confirm-panel"
                    className="px-4 sm:px-5 py-3.5 bg-red-50/70 dark:bg-red-950/20 border-b border-red-200 dark:border-red-900/40 space-y-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-red-600 dark:text-[#EF4444] shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                          {isBuiltin
                            ? `Remove "${activeDrilldown.target.category}" from Budget?`
                            : `Delete "${activeDrilldown.target.category}"?`}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {matchedCountAllMonths === 0
                            ? '0 matching transactions across your ledger.'
                            : `${matchedCountAllMonths} existing ${
                                matchedCountAllMonths === 1 ? 'transaction' : 'transactions'
                              } matched across your ledger.`}
                        </p>
                      </div>
                    </div>

                    {matchedCountAllMonths > 0 && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Existing transactions:
                        </label>
                        <select
                          data-testid="detail-remove-strategy-select"
                          value={detailDeleteStrategy}
                          onChange={(e) => setDetailDeleteStrategy(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B111E] border border-red-200 dark:border-red-900/50 rounded-lg text-[#0F172A] dark:text-slate-100"
                        >
                          <option value="__keep__">
                            Keep existing transactions as-is (hide from budget)
                          </option>
                          <option value="Uncategorized">
                            Reassign existing transactions to: Uncategorized
                          </option>
                          {allSelectableCategories
                            .filter(
                              (c) =>
                                normalizeCategoryKey(c) !==
                                  normalizeCategoryKey(activeDrilldown.target.category) &&
                                normalizeCategoryKey(c) !== 'uncategorized'
                            )
                            .map((c) => (
                              <option key={c} value={c}>
                                Reassign existing transactions to: {c}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailRemoveConfirmOpen(false)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        data-testid="detail-confirm-remove-btn"
                        onClick={() => {
                          if (matchedCountAllMonths === 0 || detailDeleteStrategy === '__keep__') {
                            onDeleteCategory(activeDrilldown.target.budgetId!, {
                              transactionAction: 'keep',
                            });
                          } else {
                            onDeleteCategory(activeDrilldown.target.budgetId!, {
                              transactionAction: 'reassign',
                              reassignToCategory: detailDeleteStrategy,
                            });
                          }
                          closeBudgetDrilldown();
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                      >
                        {isBuiltin ? 'Confirm Remove' : 'Confirm Delete'}
                      </button>
                    </div>
                  </div>
                );
              })()}

            {/* Category Metrics & Rollover Toggle Bar */}
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-5 tabular-nums">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Planned</span>
                    <span className="font-bold text-[#0F172A] dark:text-slate-100">
                      {formatCurrency(activeDrilldown.target.planned)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      {activeDrilldown.target.reimbursedAmount ? 'Net Actual' : 'Actual'}
                    </span>
                    <span className="font-bold text-[#0F172A] dark:text-slate-100">
                      {formatCurrency(activeDrilldown.target.actual)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      {activeDrilldown.target.kind === 'income' ? 'Variance' : 'Remaining'}
                    </span>
                    {activeDrilldown.target.kind === 'income' ? (
                      (() => {
                        const incVar = computeIncomeCategoryVariance(
                          activeDrilldown.target.planned,
                          activeDrilldown.target.actual
                        );
                        return (
                          <span className="font-bold text-[#00A86B] dark:text-[#10B981]">
                            {incVar.isOverage
                              ? `+${formatCurrency(incVar.extraAmount)} extra`
                              : incVar.expectedRemaining > 0
                              ? `${formatCurrency(incVar.expectedRemaining)} expected`
                              : formatCurrency(0)}
                          </span>
                        );
                      })()
                    ) : (
                      <span
                        className={`font-bold ${
                          activeDrilldown.target.remaining < 0
                            ? 'text-red-600 dark:text-[#EF4444]'
                            : 'text-[#00A86B] dark:text-[#10B981]'
                        }`}
                      >
                        {activeDrilldown.target.remaining < 0
                          ? `-${formatCurrency(Math.abs(activeDrilldown.target.remaining))}`
                          : formatCurrency(activeDrilldown.target.remaining)}
                      </span>
                    )}
                  </div>
                </div>

                {activeDrilldown.target.budgetId && activeDrilldown.target.kind === 'expense' && (
                  <div className="flex flex-col gap-1.5">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(activeDrilldown.target.rolloverEnabled)}
                        onChange={() => onToggleRollover(activeDrilldown.target.budgetId!)}
                        className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                      />
                      <RotateCcw className="w-3.5 h-3.5 text-[#00A86B]" />
                      <span>Rollover unused budget</span>
                    </label>
                    {onToggleNegativeRollover && (
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="drawer-negative-rollover-toggle"
                          checked={Boolean(activeDrilldown.target.negativeRolloverEnabled)}
                          onChange={() =>
                            onToggleNegativeRollover(activeDrilldown.target.budgetId!)
                          }
                          className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                        />
                        <span>Roll over overspending (Negative Rollover)</span>
                      </label>
                    )}
                  </div>
                )}
              </div>

              {Boolean(activeDrilldown.target.rolloverAmount) && (() => {
                const prevMo = formatYearMonthShort(shiftYearMonth(selectedMonthPrefix, -1));
                const rAmt = activeDrilldown.target.rolloverAmount || 0;
                return (
                  <div
                    className={`text-[11px] font-medium ${
                      rAmt < 0
                        ? 'text-red-600 dark:text-[#EF4444]'
                        : 'text-[#00A86B] dark:text-[#10B981]'
                    }`}
                  >
                    {rAmt < 0
                      ? `Includes -${formatCurrency(Math.abs(rAmt))} overage from ${prevMo} (Base ${fmtCompact(activeDrilldown.target.baseLimit ?? activeDrilldown.target.planned)} − ${fmtCompact(Math.abs(rAmt))} = ${fmtCompact(activeDrilldown.target.planned)} avail.)`
                      : `Includes +${formatCurrency(rAmt)} carryover from ${prevMo} (Base ${fmtCompact(activeDrilldown.target.baseLimit ?? activeDrilldown.target.planned)} + ${fmtCompact(rAmt)} = ${fmtCompact(activeDrilldown.target.planned)} avail.)`}
                  </div>
                );
              })()}

              {(activeDrilldown.target.reimbursedAmount || 0) > 0 && (
                <div className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
                  +{formatCurrency(activeDrilldown.target.reimbursedAmount || 0)} credit included in remaining
                  {(activeDrilldown.target.grossSpent ?? 0) > 0
                    ? ` (${fmtCompact(activeDrilldown.target.grossSpent || 0)} spent − ${fmtCompact(activeDrilldown.target.reimbursedAmount || 0)} credited)`
                    : ''}
                </div>
              )}

              {activeDrilldown.target.kind === 'expense' &&
                (activeDrilldown.target.rolloverEnabled || activeDrilldown.target.negativeRolloverEnabled) && (() => {
                  const nextMo = formatYearMonthShort(shiftYearMonth(selectedMonthPrefix, 1));
                  const nextCarry = activeDrilldown.target.nextMonthCarryover ?? 0;
                  return (
                    <div
                      data-testid="drawer-next-carryover-preview"
                      className={`text-[11px] font-semibold ${
                        nextCarry > 0
                          ? 'text-[#00A86B] dark:text-[#10B981]'
                          : nextCarry < 0
                          ? 'text-amber-700 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Carryover to {nextMo}:{' '}
                      {nextCarry > 0
                        ? `+${formatCurrency(nextCarry)}`
                        : nextCarry < 0
                        ? `-${formatCurrency(Math.abs(nextCarry))}`
                        : formatCurrency(0)}
                    </div>
                  );
                })()}
            </div>

            {/* Matching Transactions List with Instant Recategorization & Merchant Rule Option */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>
                  {activeDrilldown.transactions.length} matching{' '}
                  {activeDrilldown.transactions.length === 1 ? 'transaction' : 'transactions'} in{' '}
                  {activeMonthOption.label}
                </span>
                <div className="flex items-center gap-3">
                  {onJumpToTransactions && (
                    <button
                      type="button"
                      data-testid="drilldown-jump-to-transactions-btn"
                      onClick={() => {
                        const targetCat = activeDrilldown.target.category;
                        closeBudgetDrilldown();
                        onJumpToTransactions(targetCat, selectedMonthPrefix);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                    >
                      View in Transactions →
                    </button>
                  )}
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <SlidersHorizontal className="w-3 h-3" />
                    Instant recategorize &amp; rule builder
                  </span>
                </div>
              </div>

              {activeDrilldown.transactions.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 text-xs text-slate-500 dark:text-slate-400">
                  No transactions matched <strong>{activeDrilldown.target.category}</strong> in{' '}
                  {activeMonthOption.label}.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeDrilldown.transactions.map(({ transaction: tx, matchedAmount }) => {
                    const applyToFuture =
                      applyRuleByTxId[tx.id] !== undefined ? applyRuleByTxId[tx.id] : true;
                    const isRolledMonth =
                      Boolean(tx.budgetMonth) && tx.budgetMonth !== (tx.date || '').slice(0, 7);

                    return (
                      <div
                        key={tx.id}
                        className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/60 dark:bg-[#0B111E]/60 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                                {tx.cleanMerchant}
                              </span>
                              {tx.isReimbursement && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60">
                                  Reimbursement / Payback
                                </span>
                              )}
                              {isRolledMonth && tx.budgetMonth && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                  Budgeted: {formatYearMonthShort(tx.budgetMonth)}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono truncate">
                              {tx.date} · {tx.accountName} · {tx.rawDescription}
                              {tx.reimbursementNote ? ` · ${tx.reimbursementNote}` : ''}
                            </div>
                          </div>
                          <div
                            className={`text-sm font-bold tabular-nums shrink-0 ${
                              tx.isReimbursement
                                ? 'text-sky-700 dark:text-sky-400'
                                : tx.type === 'income'
                                ? 'text-[#00A86B] dark:text-[#10B981]'
                                : 'text-[#0F172A] dark:text-slate-100'
                            }`}
                          >
                            {tx.isReimbursement
                              ? `-${formatCurrency(matchedAmount)} payback`
                              : `${tx.type === 'income' ? '+' : ''}${formatCurrency(matchedAmount)}`}
                          </div>
                        </div>

                        {onUpdateTransaction && (
                          <div className="pt-2 border-t border-slate-200/70 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-medium text-slate-500">
                                Category:
                              </span>
                              <select
                                aria-label={`Recategorize ${tx.cleanMerchant}`}
                                value={
                                  allSelectableCategories.some(
                                    (c) =>
                                      normalizeCategoryKey(c) ===
                                      normalizeCategoryKey(tx.category)
                                  )
                                    ? allSelectableCategories.find(
                                        (c) =>
                                          normalizeCategoryKey(c) ===
                                          normalizeCategoryKey(tx.category)
                                      )
                                    : tx.category
                                }
                                onChange={(e) => {
                                  const nextCat = e.target.value;
                                  onUpdateTransaction(
                                    {
                                      ...tx,
                                      category: nextCat,
                                      isSplit: false,
                                      splits: undefined,
                                    },
                                    applyToFuture
                                  );
                                }}
                                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-[#0F172A] dark:text-slate-100"
                              >
                                {!allSelectableCategories.some(
                                  (c) =>
                                    normalizeCategoryKey(c) ===
                                    normalizeCategoryKey(tx.category)
                                ) && <option value={tx.category}>{tx.category}</option>}
                                {allSelectableCategories.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={applyToFuture}
                                onChange={(e) =>
                                  setApplyRuleByTxId((prev) => ({
                                    ...prev,
                                    [tx.id]: e.target.checked,
                                  }))
                                }
                                className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                              />
                              <span>Apply to all future transactions from this merchant</span>
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* UPGRADED "+ ADD BUDGET CATEGORY" MODAL (Pre-Installed Catalog OR Custom Category with SVG Icons) */}
      {showAddModal && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-budget-modal-title"
        >
          <form
            onSubmit={handleCreateBudget}
            className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl max-w-lg w-full p-6 space-y-4 my-8 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3
                  id="add-budget-modal-title"
                  className="text-base font-bold text-[#0F172A] dark:text-slate-100"
                >
                  Add Budget Category
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pick from pre-installed categories or create a custom category with your own SVG icon
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close add budget modal"
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Removed / Hidden Categories quick-restore strip */}
            {hiddenCategoryDisplayItems.length > 0 && onRestoreHiddenCategory && (
              <div
                data-testid="add-modal-hidden-categories"
                className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Removed / Hidden Categories ({hiddenCategoryDisplayItems.length})
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {hiddenCategoryDisplayItems.map((item) => (
                    <div
                      key={item.key}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-lg bg-white dark:bg-[#0B111E] border border-amber-200 dark:border-amber-900/50 text-xs"
                    >
                      <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                        {item.label}
                      </span>
                      <button
                        type="button"
                        data-testid={`add-modal-restore-${item.key.replace(/[^a-z0-9]+/g, '-')}`}
                        onClick={() => onRestoreHiddenCategory(item.key)}
                        className="px-2 py-0.5 rounded-md text-[11px] font-bold text-[#00A86B] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Mode Switcher Tabs: Pre-Installed vs. Custom Category */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                data-testid="add-budget-tab-preinstalled"
                onClick={() => {
                  setAddMode('preinstalled');
                  setFormError('');
                }}
                className={`py-2 px-3 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  addMode === 'preinstalled'
                    ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Pre-Installed Categories
              </button>
              <button
                type="button"
                data-testid="add-budget-tab-custom"
                onClick={() => {
                  setAddMode('custom');
                  setFormError('');
                }}
                className={`py-2 px-3 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  addMode === 'custom'
                    ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Create Custom Category
              </button>
            </div>

            {addMode === 'preinstalled' ? (
              <div className="space-y-3">
                {/* Search pre-installed catalog */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search pre-installed categories (e.g. Rent, Coffee, Gas, Paychecks)..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                  />
                </div>

                {/* Grouped Pre-Installed Categories List */}
                <div className="max-h-56 overflow-y-auto border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {filteredCatalogGroups.map((grp) => (
                    <div key={grp.group} className="p-2.5 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1.5">
                        {grp.group}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {grp.subcategories.map((sub) => {
                          const isSelected =
                            normalizeCategoryKey(selectedPreinstalledName) ===
                            normalizeCategoryKey(sub.name);
                          const alreadyAdded = budgets.some(
                            (b) =>
                              normalizeCategoryKey(b.category) ===
                              normalizeCategoryKey(sub.name)
                          );

                          return (
                            <button
                              key={sub.name}
                              type="button"
                              disabled={alreadyAdded}
                              onClick={() => setSelectedPreinstalledName(sub.name)}
                              className={`px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-[#00A86B] bg-emerald-50/70 dark:bg-emerald-950/40 text-[#0F172A] dark:text-slate-100'
                                  : alreadyAdded
                                  ? 'border-slate-100 dark:border-[#1E293B]/40 opacity-45 cursor-not-allowed'
                                  : 'border-slate-200/80 dark:border-[#1E293B] hover:border-[#00A86B]/60'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                <span className="w-6 h-6 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-[#00A86B] dark:text-[#10B981] inline-flex items-center justify-center shrink-0">
                                  <BudgetCategoryIcon
                                    iconKey={sub.icon}
                                    className="w-3.5 h-3.5"
                                  />
                                </span>
                                <span className="text-xs font-semibold truncate">
                                  {sub.name}
                                </span>
                              </span>
                              {alreadyAdded ? (
                                <span className="text-[10px] font-medium text-slate-400">
                                  Added
                                </span>
                              ) : (
                                isSelected && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#00A86B] shrink-0" />
                                )
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Category Name
                    </label>
                    <input
                      type="text"
                      value={customCategoryName}
                      onChange={(e) => setCustomCategoryName(e.target.value)}
                      placeholder="e.g. Childcare, HOA Dues, Music Lessons"
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Parent Group
                    </label>
                    <select
                      value={customGroup}
                      onChange={(e) => setCustomGroup(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                    >
                      {PREINSTALLED_BUDGET_GROUPS.map((g) => (
                        <option key={g.group} value={g.group}>
                          {g.group}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Compact SVG Icon Grid Picker */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Choose Icon
                  </label>
                  <div className="grid grid-cols-8 sm:grid-cols-10 gap-1.5 p-2 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/60 dark:bg-[#0B111E]">
                    {BUDGET_ICON_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        title={opt.label}
                        onClick={() => setCustomIcon(opt.key)}
                        className={`p-2 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                          customIcon === opt.key
                            ? 'bg-[#00A86B] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E293B]'
                        }`}
                      >
                        <BudgetCategoryIcon iconKey={opt.key} className="w-4 h-4" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Monthly Planned Limit ($) */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Monthly Budget Limit ($)
              </label>
              <input
                type="number"
                step="1"
                value={newMonthlyLimit}
                onChange={(e) => setNewMonthlyLimit(e.target.value)}
                placeholder="250"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 tabular-nums"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newRollover}
                  onChange={(e) => setNewRollover(e.target.checked)}
                  className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                />
                <span>
                  Rollover unused budget to next month (starts at $0.00 prior rollover)
                </span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="add-budget-negative-rollover-checkbox"
                  checked={newNegativeRollover}
                  onChange={(e) => setNewNegativeRollover(e.target.checked)}
                  className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                />
                <span>Roll over overspending (Negative Rollover)</span>
              </label>
            </div>

            {formError && (
              <div className="text-xs text-red-600 dark:text-[#EF4444] font-medium">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="submit-create-budget-btn"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
              >
                Create Budget
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT BUDGET CATEGORY MODAL (Rename + Limit + Rollover + Delete Trigger) */}
      {editSettingsBudgetId && (() => {
        const targetStatus = displayedBudgetStatuses.find((s) => s.id === editSettingsBudgetId);
        if (!targetStatus) return null;
        const parsedPreviewLimit = parseFloat(editSettingsLimitVal);
        const liveBaseLimit =
          !isNaN(parsedPreviewLimit) && parsedPreviewLimit >= 0
            ? parsedPreviewLimit
            : targetStatus.baseLimit;
        const liveAvailable = Number((liveBaseLimit + targetStatus.rolloverAmount).toFixed(2));
        return (
          <div
            data-testid="budget-category-edit-modal"
            className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-budget-settings-title"
            onClick={() => setEditSettingsBudgetId(null)}
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                const trimmedName = editSettingsNameVal.trim();
                if (!trimmedName) {
                  setEditSettingsError('Category name cannot be empty.');
                  return;
                }
                const dup = budgets.some(
                  (b) =>
                    b.id !== targetStatus.id &&
                    normalizeCategoryKey(b.category) === normalizeCategoryKey(trimmedName)
                );
                if (dup) {
                  setEditSettingsError(`A budget category named "${trimmedName}" already exists.`);
                  return;
                }
                const parsedLimit = parseFloat(editSettingsLimitVal);
                if (isNaN(parsedLimit) || parsedLimit < 0) {
                  setEditSettingsError('Enter a valid non-negative monthly limit.');
                  return;
                }
                const cleanLimit = Number(parsedLimit.toFixed(2));
                if (onUpdateCategory) {
                  const res = onUpdateCategory(
                    targetStatus.id,
                    trimmedName,
                    cleanLimit,
                    editSettingsPosRollover,
                    editSettingsNegRollover
                  );
                  if (res && res.ok === false) {
                    setEditSettingsError(res.error || 'Could not update category.');
                    return;
                  }
                } else {
                  onUpdateLimit(targetStatus.id, cleanLimit);
                }
                setEditSettingsBudgetId(null);
              }}
              className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3
                    id="edit-budget-settings-title"
                    className="text-base font-bold text-[#0F172A] dark:text-slate-100"
                  >
                    Edit Budget Category
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Renaming updates all matching transactions &amp; {activeMonthOption.label} immediately
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditSettingsBudgetId(null)}
                  aria-label="Close budget settings modal"
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {editSettingsError && (
                <div className="px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-xs font-medium text-red-700 dark:text-red-300">
                  {editSettingsError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  data-testid="edit-budget-category-name-input"
                  value={editSettingsNameVal}
                  onChange={(e) => {
                    setEditSettingsNameVal(e.target.value);
                    if (editSettingsError) setEditSettingsError('');
                  }}
                  placeholder="e.g., Restaurants & Cafes"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Monthly Base Limit ($)
                </label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  data-testid="edit-budget-limit-input"
                  value={editSettingsLimitVal}
                  onChange={(e) => setEditSettingsLimitVal(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 tabular-nums"
                />
              </div>

              {targetStatus.kind !== 'income' && (
                <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B]">
                  <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="edit-modal-positive-rollover-toggle"
                      checked={editSettingsPosRollover}
                      onChange={(e) => {
                        setEditSettingsPosRollover(e.target.checked);
                        if (!onUpdateCategory) onToggleRollover(targetStatus.id);
                      }}
                      className="mt-0.5 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                    />
                    <span>
                      <strong className="block font-semibold">Positive Rollover (Carry Surplus)</strong>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Adds unspent money from prior months into next month&apos;s available budget.
                      </span>
                    </span>
                  </label>

                  {onToggleNegativeRollover && (
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer pt-2 border-t border-slate-200/70 dark:border-[#1E293B]">
                      <input
                        type="checkbox"
                        data-testid="edit-modal-negative-rollover-toggle"
                        checked={editSettingsNegRollover}
                        onChange={(e) => {
                          setEditSettingsNegRollover(e.target.checked);
                          if (!onUpdateCategory) onToggleNegativeRollover(targetStatus.id);
                        }}
                        className="mt-0.5 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                      />
                      <span>
                        <strong className="block font-semibold">Negative Rollover (Carry Overspending)</strong>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Subtracts prior-month overspending deficit from next month&apos;s available budget.
                        </span>
                      </span>
                    </label>
                  )}
                </div>
              )}

              {/* Live Rollover Preview */}
              <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-[#00A86B]/25 text-xs space-y-1 tabular-nums">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Base Monthly Limit</span>
                  <span className="font-semibold">{formatCurrency(liveBaseLimit)}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Prior-Month Carryover</span>
                  <span
                    className={`font-bold ${
                      targetStatus.rolloverAmount < 0
                        ? 'text-red-600 dark:text-[#EF4444]'
                        : targetStatus.rolloverAmount > 0
                        ? 'text-[#00A86B] dark:text-[#10B981]'
                        : 'text-slate-500'
                    }`}
                  >
                    {targetStatus.rolloverAmount > 0 ? '+' : targetStatus.rolloverAmount < 0 ? '-' : ''}
                    {formatCurrency(Math.abs(targetStatus.rolloverAmount))}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[#00A86B]/20 font-bold text-[#0F172A] dark:text-slate-100">
                  <span>{activeMonthOption.label} Available</span>
                  <span>
                    {liveAvailable < 0
                      ? `-${formatCurrency(Math.abs(liveAvailable))}`
                      : formatCurrency(liveAvailable)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
                {onDeleteCategory ? (
                  <button
                    type="button"
                    data-testid="edit-modal-delete-category-btn"
                    onClick={() => {
                      setEditSettingsBudgetId(null);
                      openDeleteCategoryConfirm(targetStatus);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Category</span>
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditSettingsBudgetId(null)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="save-budget-settings-btn"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}

      {/* DELETE BUDGET CATEGORY CONFIRMATION MODAL */}
      {deleteBudgetTarget && onDeleteCategory && (() => {
        const isBuiltin = isBuiltinBudgetCategory(deleteBudgetTarget.category);
        return (
          <div
            data-testid="delete-budget-category-modal"
            className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-budget-category-title"
            onClick={() => setDeleteBudgetTarget(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-[#EF4444] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3
                    id="delete-budget-category-title"
                    className="text-base font-bold text-[#0F172A] dark:text-slate-100"
                  >
                    {isBuiltin
                      ? `Remove "${deleteBudgetTarget.category}" from Budget?`
                      : `Delete "${deleteBudgetTarget.category}"?`}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    <strong>{deleteBudgetTarget.affectedCount}</strong> existing{' '}
                    {deleteBudgetTarget.affectedCount === 1 ? 'transaction' : 'transactions'} currently use
                    this category. Your transactions will NOT be deleted.
                  </p>
                </div>
              </div>

              {deleteBudgetTarget.affectedCount > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    What should happen to existing transactions?
                  </label>
                  <select
                    data-testid="delete-category-reassign-select"
                    value={deleteReassignTo}
                    onChange={(e) => setDeleteReassignTo(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                  >
                    <option value="__keep__">Keep existing transactions as-is (hide from budget)</option>
                    <option value="Uncategorized">Reassign existing transactions to: Uncategorized</option>
                    {allSelectableCategories
                      .filter(
                        (c) =>
                          normalizeCategoryKey(c) !== normalizeCategoryKey(deleteBudgetTarget.category) &&
                          normalizeCategoryKey(c) !== 'uncategorized'
                      )
                      .map((c) => (
                        <option key={c} value={c}>
                          Reassign existing transactions to: {c}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => setDeleteBudgetTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="confirm-delete-budget-category-btn"
                  onClick={() => {
                    if (deleteBudgetTarget.affectedCount === 0 || deleteReassignTo === '__keep__') {
                      onDeleteCategory(deleteBudgetTarget.id, { transactionAction: 'keep' });
                    } else {
                      onDeleteCategory(deleteBudgetTarget.id, {
                        transactionAction: 'reassign',
                        reassignToCategory: deleteReassignTo,
                      });
                    }
                    if (drilldownTargetId === deleteBudgetTarget.id) {
                      setDrilldownTargetId(null);
                      setDetailEditOpen(false);
                      setDetailRemoveConfirmOpen(false);
                    }
                    setDeleteBudgetTarget(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                >
                  {isBuiltin ? 'Remove from Budget' : 'Delete Category'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
