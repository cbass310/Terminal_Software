import React, { useMemo, useState } from 'react';
import {
  Plus,
  RotateCcw,
  CheckCircle,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Download,
  Search,
  Sparkles,
  DollarSign,
  Wallet,
  Key,
  Home,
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
  Landmark,
  CreditCard,
  Briefcase,
  Code,
  Gift,
  Tag,
  Target,
  Trash2,
  Check,
  Edit3,
  ListFilter,
} from 'lucide-react';
import {
  BudgetCategory,
  BudgetComputedStatus,
  FinancialGoal,
  Transaction,
} from '../types/finance';
import { CURRENT_MONTH_PREFIX } from '../utils/demoData';
import {
  ALL_PREINSTALLED_CATEGORIES,
  AVAILABLE_BUDGET_ICON_KEYS,
  BUDGET_CATEGORY_GROUPS,
  computeBudgetStatuses,
  getEffectiveBudgetMonth,
  getMatchingTransactionsForBudget,
  getUnbudgetedTransactionsForMonth,
  resolveCategoryMetadata,
  shiftYearMonth,
} from '../utils/financeEngine';
import { formatCurrency } from './OverviewTab';

interface BudgetsTabProps {
  budgets: BudgetCategory[];
  budgetStatuses: BudgetComputedStatus[];
  transactions: Transaction[];
  goals?: FinancialGoal[];
  categories?: string[];
  onToggleRollover: (budgetId: string) => void;
  onToggleNegativeRollover?: (budgetId: string) => void;
  onUpdateLimit: (budgetId: string, newLimit: number) => void;
  onAddBudgetCategory: (
    category: string,
    monthlyLimit: number,
    rolloverEnabled: boolean,
    group?: string,
    iconKey?: string,
    allowNegativeRollover?: boolean
  ) => void;
  onDeleteBudgetCategory?: (budgetId: string) => void;
  onUpdateTransaction?: (updatedTx: Transaction, createRule: boolean) => void;
  retroDark: boolean;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatMonthLabel(monthPrefix: string): string {
  const parts = monthPrefix.split('-');
  if (parts.length !== 2) return monthPrefix;
  const year = parseInt(parts[0], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11) return monthPrefix;
  return `${MONTH_NAMES[monthIdx]} ${year}`;
}

function shiftMonthPrefix(monthPrefix: string, deltaMonths: number): string {
  const parts = monthPrefix.split('-');
  const year = parseInt(parts[0], 10) || 2026;
  const month = parseInt(parts[1], 10) || 12;
  const d = new Date(year, month - 1 + deltaMonths, 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getTodayPacePercent(monthPrefix: string): number {
  const parts = monthPrefix.split('-');
  const year = parseInt(parts[0], 10) || 2026;
  const month = parseInt(parts[1], 10) || 12;
  const daysInMonth = new Date(year, month, 0).getDate() || 31;

  const now = new Date();
  const nowPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (monthPrefix === nowPrefix) {
    return Math.min(100, Math.max(3, Math.round((now.getDate() / daysInMonth) * 100)));
  }
  if (monthPrefix === CURRENT_MONTH_PREFIX) {
    // Default current simulation month pace marker (~Day 8 of 31 = 26%)
    return Math.min(100, Math.max(3, Math.round((8 / daysInMonth) * 100)));
  }
  return monthPrefix < CURRENT_MONTH_PREFIX ? 100 : 0;
}

export const BudgetCategoryIcon: React.FC<{
  iconKey?: string;
  categoryName?: string;
  groupName?: string;
  className?: string;
}> = ({ iconKey, categoryName = '', groupName, className = 'w-4 h-4' }) => {
  const resolvedKey =
    iconKey || resolveCategoryMetadata(categoryName, groupName).iconKey || 'tag';

  switch (resolvedKey) {
    case 'dollar-sign':
      return <DollarSign className={className} />;
    case 'wallet':
      return <Wallet className={className} />;
    case 'key':
      return <Key className={className} />;
    case 'home':
      return <Home className={className} />;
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
    case 'paw-print':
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
    case 'landmark':
      return <Landmark className={className} />;
    case 'credit-card':
      return <CreditCard className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'code':
      return <Code className={className} />;
    case 'gift':
      return <Gift className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    default:
      return <Tag className={className} />;
  }
};

interface DrillDownTarget {
  type: 'budgeted' | 'unbudgeted';
  budgetId?: string;
  category: string;
  group: string;
  iconKey: string;
  isIncome: boolean;
  planned: number;
  actual: number;
}

export const BudgetsTab: React.FC<BudgetsTabProps> = ({
  budgets,
  budgetStatuses,
  transactions,
  goals = [],
  categories = [],
  onToggleRollover,
  onToggleNegativeRollover,
  onUpdateLimit,
  onAddBudgetCategory,
  onDeleteBudgetCategory,
  onUpdateTransaction,
  retroDark,
}) => {
  const [selectedMonthPrefix, setSelectedMonthPrefix] = useState<string>(CURRENT_MONTH_PREFIX);

  // Collapsible sections
  const [incomeCollapsed, setIncomeCollapsed] = useState(false);
  const [expensesCollapsed, setExpensesCollapsed] = useState(false);
  const [goalsCollapsed, setGoalsCollapsed] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [showUnbudgetedExpenses, setShowUnbudgetedExpenses] = useState(false);
  const [showUnbudgetedIncome, setShowUnbudgetedIncome] = useState(false);

  // Inline Planned Limit editing
  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [editLimitVal, setEditLimitVal] = useState('');

  // Drill-down slide-over state
  const [drillDownTarget, setDrillDownTarget] = useState<DrillDownTarget | null>(null);
  const [applyRuleByTxId, setApplyRuleByTxId] = useState<Record<string, boolean>>({});
  const [recentRuleBanner, setRecentRuleBanner] = useState<string | null>(null);

  // Add Category Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [addModalMode, setAddModalMode] = useState<'preinstalled' | 'custom'>('preinstalled');
  const [preinstalledSearch, setPreinstalledSearch] = useState('');
  const [selectedPreinstalled, setSelectedPreinstalled] = useState<{
    name: string;
    group: string;
    iconKey: string;
    isIncome: boolean;
  } | null>(null);

  const [customCategoryName, setCustomCategoryName] = useState('');
  const [customGroup, setCustomGroup] = useState<string>('Housing');
  const [customIconKey, setCustomIconKey] = useState<string>('key');
  const [newMonthlyLimit, setNewMonthlyLimit] = useState('');
  const [newRollover, setNewRollover] = useState(true);
  const [newAllowNegativeRollover, setNewAllowNegativeRollover] = useState(false);
  const [formError, setFormError] = useState('');

  const previousMonthPrefix = useMemo(
    () => shiftMonthPrefix(selectedMonthPrefix, -1),
    [selectedMonthPrefix]
  );

  const displayedBudgetStatuses = useMemo(() => {
    if (selectedMonthPrefix === CURRENT_MONTH_PREFIX) {
      return budgetStatuses;
    }
    return computeBudgetStatuses(
      budgets,
      transactions,
      selectedMonthPrefix,
      previousMonthPrefix
    );
  }, [budgets, budgetStatuses, transactions, selectedMonthPrefix, previousMonthPrefix]);

  const unbudgetedData = useMemo(
    () => getUnbudgetedTransactionsForMonth(transactions, budgets, selectedMonthPrefix),
    [transactions, budgets, selectedMonthPrefix]
  );

  // Split displayedBudgetStatuses into Income and Expense groups
  const { incomeStatuses, expenseGroupsList, allExpenseStatuses } = useMemo(() => {
    const inc: BudgetComputedStatus[] = [];
    const exp: BudgetComputedStatus[] = [];
    const groupMap = new Map<string, BudgetComputedStatus[]>();

    // Preserve canonical group order from BUDGET_CATEGORY_GROUPS
    for (const grpDef of BUDGET_CATEGORY_GROUPS) {
      if (!grpDef.isIncome) {
        groupMap.set(grpDef.group, []);
      }
    }

    for (const status of displayedBudgetStatuses) {
      const meta = resolveCategoryMetadata(status.category, status.group, status.iconKey);
      const enriched: BudgetComputedStatus = {
        ...status,
        group: meta.group,
        iconKey: meta.iconKey,
        isIncome: meta.isIncome,
      };
      if (meta.isIncome) {
        inc.push(enriched);
      } else {
        exp.push(enriched);
        const list = groupMap.get(meta.group) || [];
        list.push(enriched);
        groupMap.set(meta.group, list);
      }
    }

    const groups = Array.from(groupMap.entries())
      .filter(([, items]) => items.length > 0)
      .map(([groupName, items]) => {
        const grpDef = BUDGET_CATEGORY_GROUPS.find((g) => g.group === groupName);
        const planned = Number(
          items.reduce((sum, item) => sum + item.effectiveLimit, 0).toFixed(2)
        );
        const actual = Number(items.reduce((sum, item) => sum + item.spent, 0).toFixed(2));
        const netRemaining = Number((planned - actual).toFixed(2));
        return {
          group: groupName,
          iconKey: grpDef?.iconKey || items[0]?.iconKey || 'tag',
          items,
          planned,
          actual,
          netRemaining,
        };
      });

    return {
      incomeStatuses: inc,
      expenseGroupsList: groups,
      allExpenseStatuses: exp,
    };
  }, [displayedBudgetStatuses]);

  // Compute totals for Income, Expenses, Goals, and Left to Budget
  const summaryTotals = useMemo(() => {
    const plannedIncome = Number(
      incomeStatuses.reduce((sum, s) => sum + s.effectiveLimit, 0).toFixed(2)
    );
    const budgetedActualIncome = Number(
      incomeStatuses.reduce((sum, s) => sum + s.spent, 0).toFixed(2)
    );
    const actualIncome = Number(
      (budgetedActualIncome + unbudgetedData.totalUnbudgetedIncome).toFixed(2)
    );

    const plannedExpenses = Number(
      allExpenseStatuses.reduce((sum, s) => sum + s.effectiveLimit, 0).toFixed(2)
    );
    const budgetedActualExpenses = Number(
      allExpenseStatuses.reduce((sum, s) => sum + s.spent, 0).toFixed(2)
    );
    const totalActualExpenses = Number(
      (budgetedActualExpenses + unbudgetedData.totalUnbudgetedExpenses).toFixed(2)
    );

    const plannedGoalContributions = Number(
      goals.reduce((sum, g) => sum + (Number(g.monthlyContribution) || 0), 0).toFixed(2)
    );

    const effectiveIncomeBasis = plannedIncome > 0 ? plannedIncome : actualIncome;
    const leftToBudget = Number(
      (effectiveIncomeBasis - plannedExpenses - plannedGoalContributions).toFixed(2)
    );

    const incomeRemaining = Number((plannedIncome - actualIncome).toFixed(2));
    const expenseNetRemaining = Number((plannedExpenses - totalActualExpenses).toFixed(2));

    return {
      plannedIncome,
      budgetedActualIncome,
      actualIncome,
      incomeRemaining,
      plannedExpenses,
      budgetedActualExpenses,
      totalActualExpenses,
      expenseNetRemaining,
      plannedGoalContributions,
      leftToBudget,
      usingActualIncomeAsBasis: plannedIncome === 0 && actualIncome > 0,
    };
  }, [incomeStatuses, allExpenseStatuses, unbudgetedData, goals]);

  const todayPacePct = useMemo(
    () => getTodayPacePercent(selectedMonthPrefix),
    [selectedMonthPrefix]
  );

  // Available categories for recategorizing transactions inside the drill-down
  const allCategoryOptions = useMemo(() => {
    return Array.from(
      new Set([
        ...budgets.map((b) => b.category),
        ...ALL_PREINSTALLED_CATEGORIES,
        ...categories,
      ])
    );
  }, [budgets, categories]);

  // Transactions matching the currently open DrillDownTarget
  const drillDownTransactions = useMemo(() => {
    if (!drillDownTarget) return [];
    if (drillDownTarget.type === 'budgeted' && drillDownTarget.budgetId) {
      const targetBudget = budgets.find((b) => b.id === drillDownTarget.budgetId);
      if (!targetBudget) return [];
      return getMatchingTransactionsForBudget(
        transactions,
        targetBudget,
        budgets,
        selectedMonthPrefix
      );
    }
    // Unbudgeted category drill-down
    const groupList = drillDownTarget.isIncome
      ? unbudgetedData.unbudgetedIncomeGroups
      : unbudgetedData.unbudgetedExpenseGroups;
    const found = groupList.find(
      (g) => g.category.trim().toLowerCase() === drillDownTarget.category.trim().toLowerCase()
    );
    if (!found) return [];
    return found.transactions.map((tx) => ({
      transaction: tx,
      matchedAmount: tx.amount,
      isReimbursement: Boolean(tx.isReimbursement),
    }));
  }, [drillDownTarget, budgets, transactions, selectedMonthPrefix, unbudgetedData]);

  const handleSaveInlineLimit = (budgetId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const parsed = parseFloat(editLimitVal);
    if (!isNaN(parsed) && parsed >= 0) {
      onUpdateLimit(budgetId, Number(parsed.toFixed(2)));
    }
    setEditingLimitId(null);
  };

  const openAddModalWithPreset = (preset?: {
    name: string;
    group: string;
    iconKey: string;
    isIncome: boolean;
    suggestedLimit?: number;
  }) => {
    setFormError('');
    if (preset) {
      setAddModalMode('preinstalled');
      setSelectedPreinstalled({
        name: preset.name,
        group: preset.group,
        iconKey: preset.iconKey,
        isIncome: preset.isIncome,
      });
      setNewMonthlyLimit(
        preset.suggestedLimit && preset.suggestedLimit > 0
          ? String(Math.ceil(preset.suggestedLimit))
          : ''
      );
      setNewRollover(!preset.isIncome);
      setNewAllowNegativeRollover(false);
    } else {
      setAddModalMode('preinstalled');
      setSelectedPreinstalled(null);
      setNewMonthlyLimit('');
      setNewRollover(true);
      setNewAllowNegativeRollover(false);
    }
    setPreinstalledSearch('');
    setCustomCategoryName('');
    setShowAddModal(true);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const chosenName =
      addModalMode === 'preinstalled'
        ? selectedPreinstalled?.name.trim() || ''
        : customCategoryName.trim();
    const chosenGroup =
      addModalMode === 'preinstalled'
        ? selectedPreinstalled?.group || 'Other'
        : customGroup;
    const chosenIcon =
      addModalMode === 'preinstalled'
        ? selectedPreinstalled?.iconKey || 'tag'
        : customIconKey;

    if (!chosenName) {
      setFormError(
        addModalMode === 'preinstalled'
          ? 'Please select a pre-installed category from the list.'
          : 'Please enter a custom category name.'
      );
      return;
    }

    const parsedLimit = parseFloat(newMonthlyLimit);
    if (isNaN(parsedLimit) || parsedLimit < 0) {
      setFormError('Please enter a valid monthly planned amount ($0 or greater).');
      return;
    }

    const exists = budgets.some(
      (b) => b.category.trim().toLowerCase() === chosenName.toLowerCase()
    );
    if (exists) {
      setFormError(`"${chosenName}" is already in your budget. Click its Planned amount to edit.`);
      return;
    }

    onAddBudgetCategory(
      chosenName,
      Number(parsedLimit.toFixed(2)),
      chosenGroup === 'Income' ? false : newRollover,
      chosenGroup,
      chosenIcon,
      chosenGroup === 'Income' ? false : newAllowNegativeRollover
    );
    setShowAddModal(false);
  };

  const handleDownloadBudgetCsv = () => {
    const rows: string[][] = [
      ['Month', 'Group', 'Category', 'Planned', 'Actual', 'Remaining'],
    ];

    for (const s of incomeStatuses) {
      const rem = Number((s.effectiveLimit - s.spent).toFixed(2));
      rows.push([
        selectedMonthPrefix,
        'Income',
        s.category,
        s.effectiveLimit.toFixed(2),
        s.spent.toFixed(2),
        rem.toFixed(2),
      ]);
    }

    for (const grp of expenseGroupsList) {
      for (const s of grp.items) {
        const netRem = Number((s.effectiveLimit - s.spent).toFixed(2));
        rows.push([
          selectedMonthPrefix,
          grp.group,
          s.category,
          s.effectiveLimit.toFixed(2),
          s.spent.toFixed(2),
          netRem.toFixed(2),
        ]);
      }
    }

    for (const u of unbudgetedData.unbudgetedExpenseGroups) {
      rows.push([
        selectedMonthPrefix,
        `${u.group} (Unbudgeted)`,
        u.category,
        '0.00',
        u.spent.toFixed(2),
        (-u.spent).toFixed(2),
      ]);
    }

    const csvContent = rows
      .map((r) =>
        r
          .map((cell) =>
            cell.includes(',') || cell.includes('"')
              ? `"${cell.replace(/"/g, '""')}"`
              : cell
          )
          .join(',')
      )
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `greenbar_budget_${selectedMonthPrefix}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const toggleGroupCollapse = (groupName: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  const DESKTOP_BUDGET_GRID_CLASS =
    'hidden md:grid grid-cols-[minmax(180px,1.5fr)_minmax(140px,1.2fr)_110px_110px_110px] items-center gap-4 px-4';

  const renderBudgetRow = (b: BudgetComputedStatus, isSubcategory = false) => {
    const isIncome = Boolean(b.isIncome);
    const isEditing = editingLimitId === b.id;
    const netRemaining = Number((b.effectiveLimit - b.spent).toFixed(2));
    const isOver = !isIncome && b.spent > b.effectiveLimit && b.effectiveLimit >= 0;
    const barWidthPct = Math.min(
      100,
      b.effectiveLimit > 0 ? (b.spent / b.effectiveLimit) * 100 : b.spent > 0 ? 100 : 0
    );

    const barColorClass = isIncome
      ? 'bg-emerald-500'
      : isOver
      ? 'bg-rose-500'
      : b.percentUsed >= 85
      ? 'bg-amber-500'
      : 'bg-emerald-500';

    const isSelectedDrillDown =
      drillDownTarget?.type === 'budgeted' && drillDownTarget?.budgetId === b.id;

    const remainingPillClass = `inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold tabular-nums whitespace-nowrap ${
      isIncome
        ? b.spent >= b.effectiveLimit && b.effectiveLimit > 0
          ? retroDark
            ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
          : retroDark
          ? 'bg-slate-800 text-slate-300'
          : 'bg-slate-100 text-slate-700'
        : netRemaining < 0
        ? retroDark
          ? 'bg-rose-950/90 text-rose-300 border border-rose-800/70'
          : 'bg-rose-50 text-rose-700 border border-rose-200'
        : retroDark
        ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/50'
        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
    }`;

    const remainingDisplayValue = isIncome
      ? b.spent >= b.effectiveLimit
        ? `+${formatCurrency(b.spent - b.effectiveLimit)}`
        : `${formatCurrency(b.effectiveLimit - b.spent)} left`
      : netRemaining < 0
      ? `-${formatCurrency(Math.abs(netRemaining))}`
      : formatCurrency(netRemaining);

    const iconBoxClass = `w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
      isIncome
        ? retroDark
          ? 'bg-emerald-950/60 border-emerald-800/60 text-emerald-400'
          : 'bg-emerald-50 border-emerald-200 text-emerald-700'
        : isOver
        ? retroDark
          ? 'bg-rose-950/60 border-rose-800/60 text-rose-400'
          : 'bg-rose-50 border-rose-200 text-rose-600'
        : retroDark
        ? 'bg-slate-800 border-slate-700 text-slate-300'
        : 'bg-slate-100 border-slate-200/80 text-slate-700'
    }`;

    const handleRowClick = () =>
      setDrillDownTarget({
        type: 'budgeted',
        budgetId: b.id,
        category: b.category,
        group: b.group || 'Other',
        iconKey: b.iconKey || 'tag',
        isIncome,
        planned: b.effectiveLimit,
        actual: b.spent,
      });

    const rowStateClass = isSelectedDrillDown
      ? retroDark
        ? 'bg-emerald-950/30 border-slate-800'
        : 'bg-emerald-50/70 border-slate-100'
      : retroDark
      ? 'border-slate-800/80 hover:bg-slate-800/40'
      : 'border-slate-100 hover:bg-slate-50/90';

    return (
      <div
        key={b.id}
        onClick={handleRowClick}
        className={`group border-b last:border-b-0 cursor-pointer transition-colors ${rowStateClass}`}
      >
        {/* MOBILE STACKED LAYOUT (< 768px, md:hidden) */}
        <div className="md:hidden px-4 py-3 space-y-2">
          {/* Row 1: [SVG Icon] Full Category Name on left + Remaining Pill on right */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className={`flex items-center gap-2.5 min-w-0 flex-1 ${isSubcategory ? 'pl-2' : ''}`}>
              <div className={iconBoxClass}>
                <BudgetCategoryIcon
                  iconKey={b.iconKey}
                  categoryName={b.category}
                  groupName={b.group}
                  className="w-4 h-4"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <span className="font-semibold text-sm truncate">{b.category}</span>
                  {!isIncome && (b.rolloverEnabled || b.allowNegativeRollover) && (
                    <span
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                        b.rolloverAmount < 0
                          ? retroDark
                            ? 'bg-rose-950/80 text-rose-300 border border-rose-800/60'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                          : retroDark
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      {b.rolloverAmount > 0
                        ? `+${formatCurrency(b.rolloverAmount)}`
                        : b.rolloverAmount < 0
                        ? `-${formatCurrency(Math.abs(b.rolloverAmount))}`
                        : 'Rollover'}
                    </span>
                  )}
                </div>
                {!isIncome && b.rolloverAmount !== 0 && (
                  <p
                    className={`text-[10px] truncate mt-0.5 ${
                      b.rolloverAmount < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatCurrency(b.baseLimit)}{' '}
                    {b.rolloverAmount >= 0
                      ? `+ ${formatCurrency(b.rolloverAmount)} rollover`
                      : `− ${formatCurrency(Math.abs(b.rolloverAmount))} overspend`}{' '}
                    = {formatCurrency(b.effectiveLimit)}
                  </p>
                )}
                {!isIncome && (b.reimbursementTotal || 0) > 0 && (
                  <p className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate mt-0.5">
                    {formatCurrency(b.grossSpent ?? b.spent)} spent −{' '}
                    {formatCurrency(b.reimbursementTotal || 0)} reimbursed ={' '}
                    {formatCurrency(b.spent)} net
                  </p>
                )}
              </div>
            </div>
            <div className="shrink-0">
              <span className={remainingPillClass}>{remainingDisplayValue}</span>
            </div>
          </div>

          {/* Row 2: Full-width progress bar */}
          <div
            className={`relative h-2 w-full rounded-full overflow-hidden ${
              retroDark ? 'bg-slate-800' : 'bg-slate-100'
            }`}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
              style={{ width: `${barWidthPct}%` }}
            />
          </div>

          {/* Row 3: Compact meta line (Planned on left, Actual on right) */}
          <div
            className="flex items-center justify-between gap-2 text-xs tabular-nums"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <span>Planned:</span>
              {isEditing ? (
                <span className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    step="10"
                    value={editLimitVal}
                    onChange={(e) => setEditLimitVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveInlineLimit(b.id);
                      if (e.key === 'Escape') setEditingLimitId(null);
                    }}
                    autoFocus
                    className={`w-20 px-1.5 py-0.5 rounded text-xs font-mono text-right tabular-nums border ${
                      retroDark
                        ? 'bg-slate-950 border-emerald-600 text-white'
                        : 'bg-white border-emerald-500 text-slate-900'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={(e) => handleSaveInlineLimit(b.id, e)}
                    className="p-0.5 rounded bg-emerald-600 text-white hover:bg-emerald-500"
                    title="Save Planned Amount"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLimitId(b.id);
                    setEditLimitVal(String(b.baseLimit));
                  }}
                  className="font-mono font-semibold text-slate-700 dark:text-slate-200 underline decoration-dotted underline-offset-2"
                >
                  {formatCurrency(b.effectiveLimit)}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              {!isIncome && onToggleNegativeRollover && (
                <button
                  type="button"
                  onClick={() => onToggleNegativeRollover(b.id)}
                  title="Roll over prior-month overspending into next month"
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                    b.allowNegativeRollover
                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-400'
                  }`}
                >
                  Overspend Carry
                </button>
              )}
              <span>
                Actual:{' '}
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                  {formatCurrency(b.spent)}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* DESKTOP 5-COLUMN GRID LAYOUT (md:grid) */}
        <div className={`${DESKTOP_BUDGET_GRID_CLASS} py-3`}>
          {/* Col 1: Category Icon + Name + Rollover Badge + Hover Delete */}
          <div className={`flex items-center gap-2.5 min-w-0 ${isSubcategory ? 'pl-3' : ''}`}>
            <div className={iconBoxClass}>
              <BudgetCategoryIcon
                iconKey={b.iconKey}
                categoryName={b.category}
                groupName={b.group}
                className="w-4 h-4"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-sm truncate">{b.category}</span>
                {!isIncome && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleRollover(b.id);
                    }}
                    title={
                      b.rolloverEnabled
                        ? 'Rollover enabled (carries over unused budget when prior month had history). Click to toggle.'
                        : 'Rollover disabled. Click to enable.'
                    }
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold transition-opacity shrink-0 ${
                      b.rolloverEnabled
                        ? b.rolloverAmount < 0
                          ? retroDark
                            ? 'bg-rose-950/80 text-rose-300 border border-rose-800/60'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                          : retroDark
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    {b.rolloverAmount > 0
                      ? `+${formatCurrency(b.rolloverAmount)}`
                      : b.rolloverAmount < 0
                      ? `-${formatCurrency(Math.abs(b.rolloverAmount))}`
                      : 'Rollover'}
                  </button>
                )}
                {!isIncome && onToggleNegativeRollover && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleNegativeRollover(b.id);
                    }}
                    title={
                      b.allowNegativeRollover
                        ? 'Roll over overspending ON: prior-month overages reduce next month limit. Click to disable.'
                        : 'Roll over overspending OFF (clamped >= $0). Click to carry over overages.'
                    }
                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold transition-opacity shrink-0 border ${
                      b.allowNegativeRollover
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'opacity-0 group-hover:opacity-100 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    {b.allowNegativeRollover ? 'Roll Overspend: ON' : 'Roll Overspend'}
                  </button>
                )}
                {onDeleteBudgetCategory && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteBudgetCategory(b.id);
                      if (drillDownTarget?.budgetId === b.id) {
                        setDrillDownTarget(null);
                      }
                    }}
                    title={`Remove ${b.category} from budget`}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-rose-500 transition-opacity shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {b.rolloverAmount > 0 && (
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate">
                  {formatCurrency(b.baseLimit)} + {formatCurrency(b.rolloverAmount)} prior-month rollover ={' '}
                  {formatCurrency(b.effectiveLimit)}
                </p>
              )}
              {b.rolloverAmount < 0 && (
                <p className="text-[10px] text-rose-600 dark:text-rose-400 truncate">
                  {formatCurrency(b.baseLimit)} − {formatCurrency(Math.abs(b.rolloverAmount))} overspend carryover ={' '}
                  {formatCurrency(b.effectiveLimit)}
                </p>
              )}
              {!isIncome && (b.reimbursementTotal || 0) > 0 && (
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate">
                  {formatCurrency(b.grossSpent ?? b.spent)} spent −{' '}
                  {formatCurrency(b.reimbursementTotal || 0)} reimbursed = {formatCurrency(b.spent)} net
                </p>
              )}
            </div>
          </div>

          {/* Col 2: Progress Bar with vertical "Today" pace marker */}
          <div className="min-w-0 px-1">
            <div
              className={`relative h-2.5 w-full rounded-full overflow-hidden ${
                retroDark ? 'bg-slate-800' : 'bg-slate-100'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
                style={{ width: `${barWidthPct}%` }}
              />
              {todayPacePct > 0 && todayPacePct < 100 && (
                <div
                  title={`Today's month pace (${todayPacePct}%)`}
                  className={`absolute top-0 bottom-0 w-0.5 ${
                    retroDark ? 'bg-white/70' : 'bg-slate-900/60'
                  }`}
                  style={{ left: `${todayPacePct}%` }}
                />
              )}
            </div>
            <div className="flex items-center justify-between mt-1 text-[10px] text-slate-400">
              <span className="tabular-nums">{b.percentUsed}%</span>
              <span className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-600 dark:text-emerald-400 font-medium truncate">
                Transactions →
              </span>
            </div>
          </div>

          {/* Col 3: Planned (Click-to-Edit Inline, right-aligned flush with column edge) */}
          <div
            className="text-right tabular-nums whitespace-nowrap flex justify-end"
            onClick={(e) => e.stopPropagation()}
          >
            {isEditing ? (
              <div className="inline-flex items-center justify-end gap-1">
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={editLimitVal}
                  onChange={(e) => setEditLimitVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveInlineLimit(b.id);
                    if (e.key === 'Escape') setEditingLimitId(null);
                  }}
                  autoFocus
                  className={`w-20 px-2 py-1 rounded text-xs font-mono text-right tabular-nums border ${
                    retroDark
                      ? 'bg-slate-950 border-emerald-600 text-white'
                      : 'bg-white border-emerald-500 text-slate-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={(e) => handleSaveInlineLimit(b.id, e)}
                  className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-500"
                  title="Save Planned Amount"
                >
                  <Check className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingLimitId(b.id);
                  setEditLimitVal(String(b.baseLimit));
                }}
                className={`inline-flex items-center justify-end gap-1 pl-1.5 pr-0 py-1 rounded text-xs font-mono font-semibold tabular-nums whitespace-nowrap transition-colors ${
                  retroDark
                    ? 'hover:bg-slate-800 text-slate-200'
                    : 'hover:bg-slate-100 text-slate-800'
                }`}
                title="Click to edit Planned monthly amount"
              >
                <Edit3 className="w-3 h-3 opacity-0 group-hover:opacity-70 text-slate-400 shrink-0" />
                <span>{formatCurrency(b.effectiveLimit)}</span>
              </button>
            )}
          </div>

          {/* Col 4: Actual */}
          <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-xs font-semibold">
            {formatCurrency(b.spent)}
          </div>

          {/* Col 5: Remaining Pill (Flush right edge) */}
          <div className="text-right tabular-nums whitespace-nowrap flex justify-end">
            <span className={remainingPillClass}>{remainingDisplayValue}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 min-w-0">
      {/* Top Month Navigation & Actions Bar */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
          retroDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
        }`}
      >
        <div className="flex items-center gap-3 flex-wrap">
          <div
            className={`inline-flex items-center rounded-xl border p-1 ${
              retroDark
                ? 'bg-slate-950 border-slate-800'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                setSelectedMonthPrefix((prev) => shiftMonthPrefix(prev, -1))
              }
              className={`p-1.5 rounded-lg transition-colors ${
                retroDark
                  ? 'hover:bg-slate-800 text-slate-300'
                  : 'hover:bg-white text-slate-700 shadow-2xs'
              }`}
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-4 text-sm sm:text-base font-bold tracking-tight min-w-[148px] text-center">
              {formatMonthLabel(selectedMonthPrefix)}
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedMonthPrefix((prev) => shiftMonthPrefix(prev, 1))
              }
              className={`p-1.5 rounded-lg transition-colors ${
                retroDark
                  ? 'hover:bg-slate-800 text-slate-300'
                  : 'hover:bg-white text-slate-700 shadow-2xs'
              }`}
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSelectedMonthPrefix(CURRENT_MONTH_PREFIX)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              selectedMonthPrefix === CURRENT_MONTH_PREFIX
                ? retroDark
                  ? 'bg-emerald-950/60 border-emerald-800/70 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : retroDark
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Today
          </button>

          {todayPacePct > 0 && todayPacePct < 100 && (
            <span className="text-xs text-slate-500 hidden md:inline-flex items-center gap-1.5">
              <span className="inline-block w-0.5 h-3 bg-slate-500" />
              Today pace marker: {todayPacePct}% through month
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadBudgetCsv}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              retroDark
                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>

          <button
            type="button"
            onClick={() => openAddModalWithPreset()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Category
          </button>
        </div>
      </div>

      {/* Monarch-Inspired Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
        {/* LEFT MAIN COLUMN (lg:col-span-8) */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {/* 1. COLLAPSIBLE INCOME SECTION */}
          <div
            className={`rounded-2xl border overflow-hidden min-w-0 ${
              retroDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            {/* Mobile Section Header (md:hidden) */}
            <div
              onClick={() => setIncomeCollapsed((prev) => !prev)}
              className={`flex md:hidden items-center justify-between px-4 py-3.5 cursor-pointer select-none border-b ${
                retroDark
                  ? 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                  : 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100/60'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {incomeCollapsed ? (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold tracking-tight">Income</span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                    retroDark
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  Inflows
                </span>
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(summaryTotals.actualIncome)}
              </span>
            </div>

            {/* Desktop 5-Column Section Header (hidden md:grid) */}
            <div
              onClick={() => setIncomeCollapsed((prev) => !prev)}
              className={`${DESKTOP_BUDGET_GRID_CLASS} py-3.5 cursor-pointer select-none border-b ${
                retroDark
                  ? 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                  : 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100/60'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {incomeCollapsed ? (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold tracking-tight">Income</span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  · Category
                </span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                    retroDark
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  Inflows
                </span>
              </div>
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

            {!incomeCollapsed && (
              <div>
                {incomeStatuses.length === 0 ? (
                  <div className="px-4 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">No income budget categories configured yet</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Add <strong>Paychecks</strong> or <strong>Other Income</strong> to track monthly inflows and calculate Left to Budget.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openAddModalWithPreset({
                          name: 'Paychecks',
                          group: 'Income',
                          iconKey: 'dollar-sign',
                          isIncome: true,
                          suggestedLimit: unbudgetedData.totalUnbudgetedIncome || undefined,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Paychecks Budget
                    </button>
                  </div>
                ) : (
                  incomeStatuses.map((b) => renderBudgetRow(b, false))
                )}

                {/* Unbudgeted Income Row if inflows exist outside planned Income categories */}
                {unbudgetedData.unbudgetedIncomeGroups.length > 0 && (
                  <div
                    className={`border-t ${
                      retroDark ? 'border-slate-800 bg-slate-950/30' : 'border-slate-100 bg-slate-50/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setShowUnbudgetedIncome((prev) => !prev)}
                      className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {showUnbudgetedIncome ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        Show {unbudgetedData.unbudgetedIncomeGroups.length} unbudgeted income{' '}
                        {unbudgetedData.unbudgetedIncomeGroups.length === 1 ? 'category' : 'categories'} (
                        {formatCurrency(unbudgetedData.totalUnbudgetedIncome)} earned)
                      </span>
                      <span className="hidden sm:inline">Click to view or set budget</span>
                    </button>

                    {showUnbudgetedIncome && (
                      <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                        {unbudgetedData.unbudgetedIncomeGroups.map((u) => (
                          <div
                            key={u.category}
                            onClick={() =>
                              setDrillDownTarget({
                                type: 'unbudgeted',
                                category: u.category,
                                group: 'Income',
                                iconKey: u.iconKey,
                                isIncome: true,
                                planned: 0,
                                actual: u.earned,
                              })
                            }
                            className={`cursor-pointer ${
                              retroDark ? 'hover:bg-slate-800/50' : 'hover:bg-white'
                            }`}
                          >
                            {/* Mobile stacked unbudgeted income row */}
                            <div className="md:hidden px-4 py-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 min-w-0">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-emerald-500/10 text-emerald-500 shrink-0">
                                    <BudgetCategoryIcon
                                      iconKey={u.iconKey}
                                      categoryName={u.category}
                                      groupName="Income"
                                      className="w-3.5 h-3.5"
                                    />
                                  </div>
                                  <span className="text-xs font-semibold truncate">{u.category}</span>
                                </div>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold tabular-nums whitespace-nowrap bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                                  +{formatCurrency(u.earned)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-xs tabular-nums text-slate-500">
                                <span>Planned: $0.00</span>
                                <span>
                                  Actual:{' '}
                                  <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                                    {formatCurrency(u.earned)}
                                  </strong>
                                </span>
                              </div>
                            </div>

                            {/* Desktop 5-col unbudgeted income row */}
                            <div className={`${DESKTOP_BUDGET_GRID_CLASS} py-2.5`}>
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-emerald-500/10 text-emerald-500 shrink-0">
                                  <BudgetCategoryIcon
                                    iconKey={u.iconKey}
                                    categoryName={u.category}
                                    groupName="Income"
                                    className="w-3.5 h-3.5"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <span className="text-xs font-semibold truncate">{u.category}</span>
                                  <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                                    Unbudgeted ({u.transactions.length} tx)
                                  </span>
                                </div>
                              </div>
                              <div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openAddModalWithPreset({
                                      name: u.category === 'Income' ? 'Paychecks' : u.category,
                                      group: 'Income',
                                      iconKey: u.iconKey,
                                      isIncome: true,
                                      suggestedLimit: u.earned,
                                    });
                                  }}
                                  className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                                >
                                  + Set Planned Budget
                                </button>
                              </div>
                              <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-xs text-slate-400">
                                $0.00
                              </div>
                              <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                {formatCurrency(u.earned)}
                              </div>
                              <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                <span className="px-2">+{formatCurrency(u.earned)}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Total Income Footer Row (Mobile 3-Col + Desktop 5-Col) */}
                <div
                  className={`border-t text-xs font-bold ${
                    retroDark
                      ? 'bg-slate-950/50 border-slate-800 text-slate-200'
                      : 'bg-slate-50/90 border-slate-200/80 text-slate-800'
                  }`}
                >
                  {/* Mobile Total Income */}
                  <div className="md:hidden px-4 py-3 space-y-2">
                    <div className="text-xs font-bold">Total Income</div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Planned
                        </div>
                        <div className="font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                          {formatCurrency(summaryTotals.plannedIncome)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Actual
                        </div>
                        <div className="font-mono text-xs font-bold tabular-nums whitespace-nowrap text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(summaryTotals.actualIncome)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Remaining
                        </div>
                        <div className="font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                          {formatCurrency(
                            Math.max(0, summaryTotals.plannedIncome - summaryTotals.actualIncome)
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Desktop Total Income */}
                  <div className={`${DESKTOP_BUDGET_GRID_CLASS} py-3`}>
                    <div className="min-w-0 truncate">Total Income</div>
                    <div />
                    <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono">
                      {formatCurrency(summaryTotals.plannedIncome)}
                    </div>
                    <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(summaryTotals.actualIncome)}
                    </div>
                    <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono">
                      <span className="px-2">
                        {formatCurrency(
                          Math.max(0, summaryTotals.plannedIncome - summaryTotals.actualIncome)
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. COLLAPSIBLE EXPENSES SECTION (Grouped by Parent Category) */}
          <div
            className={`rounded-2xl border overflow-hidden min-w-0 ${
              retroDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            {/* Mobile Section Header (md:hidden) */}
            <div
              onClick={() => setExpensesCollapsed((prev) => !prev)}
              className={`flex md:hidden items-center justify-between px-4 py-3.5 cursor-pointer select-none border-b ${
                retroDark
                  ? 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                  : 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100/60'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {expensesCollapsed ? (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold tracking-tight">Expenses</span>
                <span className="text-xs text-slate-400 font-medium truncate">
                  ({allExpenseStatuses.length}{' '}
                  {allExpenseStatuses.length === 1 ? 'category' : 'categories'})
                </span>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-300">
                {formatCurrency(summaryTotals.totalActualExpenses)}
              </span>
            </div>

            {/* Desktop 5-Column Section Header (hidden md:grid) */}
            <div
              onClick={() => setExpensesCollapsed((prev) => !prev)}
              className={`${DESKTOP_BUDGET_GRID_CLASS} py-3.5 cursor-pointer select-none border-b ${
                retroDark
                  ? 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                  : 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100/60'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {expensesCollapsed ? (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-sm font-bold tracking-tight">Expenses</span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  · Category
                </span>
                <span className="text-xs text-slate-400 font-medium truncate">
                  ({allExpenseStatuses.length}{' '}
                  {allExpenseStatuses.length === 1 ? 'category' : 'categories'})
                </span>
              </div>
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

            {!expensesCollapsed && (
              <div>
                {expenseGroupsList.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-sm font-semibold">No expense budget categories yet</p>
                    <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                      Pick from pre-installed categories like <strong>Rent</strong>,{' '}
                      <strong>Groceries</strong>, <strong>Restaurants & Bars</strong>, or{' '}
                      <strong>Loan Repayment</strong>, or create your own custom category.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAddModalWithPreset()}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white"
                    >
                      <Plus className="w-4 h-4" />
                      Add First Budget Category
                    </button>
                  </div>
                ) : (
                  expenseGroupsList.map((grp) => {
                    const isGrpCollapsed = Boolean(collapsedGroups[grp.group]);
                    const grpPct =
                      grp.planned > 0
                        ? Math.min(100, Math.round((grp.actual / grp.planned) * 100))
                        : grp.actual > 0
                        ? 100
                        : 0;
                    const grpIsOver = grp.netRemaining < 0;
                    const grpRemainingFormatted = grpIsOver
                      ? `-${formatCurrency(Math.abs(grp.netRemaining))}`
                      : formatCurrency(grp.netRemaining);

                    const grpRemainingPillClass = `inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold tabular-nums whitespace-nowrap ${
                      grpIsOver
                        ? retroDark
                          ? 'bg-rose-950/90 text-rose-300 border border-rose-800/70'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                        : retroDark
                        ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/50'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`;

                    return (
                      <div
                        key={grp.group}
                        className={`border-b last:border-b-0 ${
                          retroDark ? 'border-slate-800' : 'border-slate-200/70'
                        }`}
                      >
                        {/* Parent Group Header Row (Mobile Stacked + Desktop 5-Col Grid) */}
                        <div
                          onClick={() => toggleGroupCollapse(grp.group)}
                          className={`cursor-pointer select-none ${
                            retroDark
                              ? 'bg-slate-900/90 hover:bg-slate-800/60 text-slate-200'
                              : 'bg-slate-50/70 hover:bg-slate-100/70 text-slate-800'
                          }`}
                        >
                          {/* Mobile Parent Group Row (< 768px) */}
                          <div className="md:hidden px-4 py-3 space-y-2">
                            {/* Row 1: Group Icon + Full Group Name on left, Remaining pill on right */}
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {isGrpCollapsed ? (
                                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                <BudgetCategoryIcon
                                  iconKey={grp.iconKey}
                                  groupName={grp.group}
                                  className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                                />
                                <span className="text-xs font-bold uppercase tracking-wider truncate">
                                  {grp.group}
                                </span>
                                <span className="text-[11px] text-slate-400 shrink-0">
                                  ({grp.items.length})
                                </span>
                              </div>
                              <div className="shrink-0">
                                <span className={grpRemainingPillClass}>{grpRemainingFormatted}</span>
                              </div>
                            </div>

                            {/* Row 2: Full-width progress bar */}
                            <div
                              className={`h-1.5 w-full rounded-full overflow-hidden ${
                                retroDark ? 'bg-slate-800' : 'bg-slate-200'
                              }`}
                            >
                              <div
                                className={`h-full rounded-full ${
                                  grpIsOver ? 'bg-rose-500' : 'bg-emerald-500'
                                }`}
                                style={{ width: `${grpPct}%` }}
                              />
                            </div>

                            {/* Row 3: Planned on left, Actual on right */}
                            <div className="flex items-center justify-between gap-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              <span>
                                Planned:{' '}
                                <strong className="font-mono text-slate-700 dark:text-slate-200">
                                  {formatCurrency(grp.planned)}
                                </strong>
                              </span>
                              <span>
                                Actual:{' '}
                                <strong className="font-mono text-slate-700 dark:text-slate-200">
                                  {formatCurrency(grp.actual)}
                                </strong>
                              </span>
                            </div>
                          </div>

                          {/* Desktop 5-Column Parent Group Row (md:grid) */}
                          <div className={`${DESKTOP_BUDGET_GRID_CLASS} py-2.5`}>
                            <div className="flex items-center gap-2 min-w-0">
                              {isGrpCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <BudgetCategoryIcon
                                iconKey={grp.iconKey}
                                groupName={grp.group}
                                className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                              />
                              <span className="text-xs font-bold uppercase tracking-wider truncate">
                                {grp.group}
                              </span>
                              <span className="text-[11px] text-slate-400 shrink-0">
                                ({grp.items.length})
                              </span>
                            </div>

                            <div className="px-1">
                              <div
                                className={`h-1.5 w-full rounded-full overflow-hidden ${
                                  retroDark ? 'bg-slate-800' : 'bg-slate-200'
                                }`}
                              >
                                <div
                                  className={`h-full rounded-full ${
                                    grpIsOver ? 'bg-rose-500' : 'bg-emerald-500'
                                  }`}
                                  style={{ width: `${grpPct}%` }}
                                />
                              </div>
                            </div>

                            <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-xs font-semibold text-slate-500">
                              {formatCurrency(grp.planned)}
                            </div>
                            <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-xs font-semibold text-slate-500">
                              {formatCurrency(grp.actual)}
                            </div>
                            <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-xs font-bold">
                              <span
                                className={`px-2 ${
                                  grpIsOver
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {grpRemainingFormatted}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Subcategory Rows inside Parent Group */}
                        {!isGrpCollapsed && (
                          <div>{grp.items.map((item) => renderBudgetRow(item, true))}</div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Collapsible "Show X unbudgeted" Row under Expenses */}
                {unbudgetedData.unbudgetedExpenseGroups.length > 0 && (
                  <div
                    className={`border-t ${
                      retroDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-amber-50/30'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setShowUnbudgetedExpenses((prev) => !prev)}
                      className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 text-left">
                        {showUnbudgetedExpenses ? (
                          <ChevronUp className="w-4 h-4 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          Show {unbudgetedData.unbudgetedExpenseGroups.length} unbudgeted{' '}
                          {unbudgetedData.unbudgetedExpenseGroups.length === 1
                            ? 'category'
                            : 'categories'}{' '}
                          ({formatCurrency(unbudgetedData.totalUnbudgetedExpenses)} spent with $0 planned)
                        </span>
                      </span>
                      <span className="hidden sm:inline shrink-0">
                        {showUnbudgetedExpenses ? 'Hide unbudgeted' : 'Expand unbudgeted →'}
                      </span>
                    </button>

                    {showUnbudgetedExpenses && (
                      <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                        {unbudgetedData.unbudgetedExpenseGroups.map((u) => {
                          const unbudgetedPillClass = `inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold tabular-nums whitespace-nowrap ${
                            retroDark
                              ? 'bg-rose-950/90 text-rose-300 border border-rose-800/70'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`;

                          return (
                            <div
                              key={u.category}
                              onClick={() =>
                                setDrillDownTarget({
                                  type: 'unbudgeted',
                                  category: u.category,
                                  group: u.group,
                                  iconKey: u.iconKey,
                                  isIncome: false,
                                  planned: 0,
                                  actual: u.spent,
                                })
                              }
                              className={`cursor-pointer transition-colors ${
                                retroDark ? 'hover:bg-slate-800/50' : 'hover:bg-white'
                              }`}
                            >
                              {/* Mobile Stacked Unbudgeted Expense Row */}
                              <div className="md:hidden px-4 py-3 space-y-2">
                                <div className="flex items-center justify-between gap-2 min-w-0">
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <div
                                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                                        retroDark
                                          ? 'bg-rose-950/50 border-rose-800/60 text-rose-400'
                                          : 'bg-rose-50 border-rose-200 text-rose-600'
                                      }`}
                                    >
                                      <BudgetCategoryIcon
                                        iconKey={u.iconKey}
                                        categoryName={u.category}
                                        groupName={u.group}
                                        className="w-4 h-4"
                                      />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-semibold text-sm truncate">
                                          {u.category}
                                        </span>
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold shrink-0">
                                          Unbudgeted
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="shrink-0">
                                    <span className={unbudgetedPillClass}>
                                      -{formatCurrency(u.spent)}
                                    </span>
                                  </div>
                                </div>

                                <div
                                  className={`h-1.5 w-full rounded-full overflow-hidden ${
                                    retroDark ? 'bg-slate-800' : 'bg-slate-200'
                                  }`}
                                >
                                  <div className="h-full w-full bg-rose-500 rounded-full" />
                                </div>

                                <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openAddModalWithPreset({
                                        name: u.category,
                                        group: u.group,
                                        iconKey: u.iconKey,
                                        isIncome: false,
                                        suggestedLimit: u.spent,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-600 text-white"
                                  >
                                    <Plus className="w-3 h-3" /> Set Budget
                                  </button>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    Actual:{' '}
                                    <strong className="font-mono text-slate-800 dark:text-slate-100">
                                      {formatCurrency(u.spent)}
                                    </strong>
                                  </span>
                                </div>
                              </div>

                              {/* Desktop 5-Column Unbudgeted Expense Row */}
                              <div className={`${DESKTOP_BUDGET_GRID_CLASS} py-3`}>
                                <div className="flex items-center gap-2.5 min-w-0 pl-3">
                                  <div
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                                      retroDark
                                        ? 'bg-rose-950/50 border-rose-800/60 text-rose-400'
                                        : 'bg-rose-50 border-rose-200 text-rose-600'
                                    }`}
                                  >
                                    <BudgetCategoryIcon
                                      iconKey={u.iconKey}
                                      categoryName={u.category}
                                      groupName={u.group}
                                      className="w-4 h-4"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-sm truncate">
                                        {u.category}
                                      </span>
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold shrink-0">
                                        Unbudgeted
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 truncate">
                                      {u.group} · {u.transactions.length}{' '}
                                      {u.transactions.length === 1 ? 'transaction' : 'transactions'}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openAddModalWithPreset({
                                        name: u.category,
                                        group: u.group,
                                        iconKey: u.iconKey,
                                        isIncome: false,
                                        suggestedLimit: u.spent,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white"
                                  >
                                    <Plus className="w-3 h-3" /> Set Budget
                                  </button>
                                </div>

                                <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-xs text-slate-400">
                                  $0.00
                                </div>
                                <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono text-xs font-semibold">
                                  {formatCurrency(u.spent)}
                                </div>
                                <div className="text-right tabular-nums whitespace-nowrap flex justify-end">
                                  <span className={unbudgetedPillClass}>
                                    -{formatCurrency(u.spent)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Total Expenses Footer Row (Mobile 3-Col + Desktop 5-Col) */}
                <div
                  className={`border-t text-xs font-bold ${
                    retroDark
                      ? 'bg-slate-950/50 border-slate-800 text-slate-200'
                      : 'bg-slate-50/90 border-slate-200/80 text-slate-800'
                  }`}
                >
                  {/* Mobile Total Expenses */}
                  <div className="md:hidden px-4 py-3 space-y-2">
                    <div className="text-xs font-bold">
                      Total Expenses
                      {unbudgetedData.totalUnbudgetedExpenses > 0 && (
                        <span className="ml-1.5 font-normal text-[11px] text-slate-400">
                          (incl. {formatCurrency(unbudgetedData.totalUnbudgetedExpenses)} unbudgeted)
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Planned
                        </div>
                        <div className="font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                          {formatCurrency(summaryTotals.plannedExpenses)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Actual
                        </div>
                        <div className="font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                          {formatCurrency(summaryTotals.totalActualExpenses)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Remaining
                        </div>
                        <div
                          className={`font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                            summaryTotals.expenseNetRemaining < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {summaryTotals.expenseNetRemaining < 0
                            ? `-${formatCurrency(Math.abs(summaryTotals.expenseNetRemaining))}`
                            : formatCurrency(summaryTotals.expenseNetRemaining)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Desktop Total Expenses */}
                  <div className={`${DESKTOP_BUDGET_GRID_CLASS} py-3`}>
                    <div className="min-w-0 truncate">
                      Total Expenses
                      {unbudgetedData.totalUnbudgetedExpenses > 0 && (
                        <span className="ml-2 font-normal text-[11px] text-slate-400">
                          (incl. {formatCurrency(unbudgetedData.totalUnbudgetedExpenses)} unbudgeted)
                        </span>
                      )}
                    </div>
                    <div />
                    <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono">
                      {formatCurrency(summaryTotals.plannedExpenses)}
                    </div>
                    <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono">
                      {formatCurrency(summaryTotals.totalActualExpenses)}
                    </div>
                    <div className="text-right tabular-nums whitespace-nowrap flex justify-end font-mono">
                      <span
                        className={`px-2 ${
                          summaryTotals.expenseNetRemaining < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {summaryTotals.expenseNetRemaining < 0
                          ? `-${formatCurrency(Math.abs(summaryTotals.expenseNetRemaining))}`
                          : formatCurrency(summaryTotals.expenseNetRemaining)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3. COLLAPSIBLE GOALS / CONTRIBUTIONS SECTION */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              retroDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            <div
              onClick={() => setGoalsCollapsed((prev) => !prev)}
              className={`grid grid-cols-12 items-center gap-2 px-4 py-3.5 cursor-pointer select-none border-b ${
                retroDark
                  ? 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                  : 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100/60'
              }`}
            >
              <div className="col-span-8 flex items-center gap-2">
                {goalsCollapsed ? (
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
                <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-sm font-bold tracking-tight">Goals & Contributions</span>
              </div>
              <div className="col-span-4 text-right text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(summaryTotals.plannedGoalContributions)}/mo
              </div>
            </div>

            {!goalsCollapsed && (
              <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                {goals.length === 0 ? (
                  <div className="px-4 py-4 text-xs text-slate-500">
                    No active monthly goal contributions configured in the Goals tab.
                  </div>
                ) : (
                  goals.map((g) => (
                    <div
                      key={g.id}
                      className="grid grid-cols-12 items-center gap-2 px-4 py-3 text-xs"
                    >
                      <div className="col-span-8 flex items-center gap-2.5">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                            retroDark
                              ? 'bg-emerald-950/60 text-emerald-400'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <Target className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm">{g.name}</p>
                          <p className="text-[11px] text-slate-400">{g.categoryType}</p>
                        </div>
                      </div>
                      <div className="col-span-4 text-right font-mono font-semibold">
                        {formatCurrency(g.monthlyContribution)}/mo
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT STICKY SUMMARY SIDEBAR (lg:col-span-4) */}
        <div className="lg:col-span-4 lg:sticky lg:top-6 space-y-5">
          {/* Top Highlight Card: Left to Budget */}
          <div
            className={`rounded-2xl border p-5 ${
              summaryTotals.leftToBudget < 0
                ? retroDark
                  ? 'bg-rose-950/30 border-rose-800/70'
                  : 'bg-rose-50/70 border-rose-200'
                : retroDark
                ? 'bg-emerald-950/30 border-emerald-800/70'
                : 'bg-emerald-50/70 border-emerald-200'
            }`}
          >
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Left to Budget · {formatMonthLabel(selectedMonthPrefix)}
            </p>
            <p
              className={`text-3xl font-extrabold font-mono tracking-tight mt-1 ${
                summaryTotals.leftToBudget < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {summaryTotals.leftToBudget < 0
                ? `-${formatCurrency(Math.abs(summaryTotals.leftToBudget))}`
                : formatCurrency(summaryTotals.leftToBudget)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              {summaryTotals.usingActualIncomeAsBasis
                ? 'Calculated from Actual Income minus Planned Expenses & Goal Contributions.'
                : 'Planned Income minus Planned Expenses & Goal Contributions.'}
            </p>

            <div
              className={`mt-4 pt-3 border-t space-y-1.5 text-xs ${
                retroDark ? 'border-slate-800' : 'border-emerald-200/70'
              }`}
            >
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {summaryTotals.usingActualIncomeAsBasis ? 'Actual Income' : 'Planned Income'}
                </span>
                <span className="font-mono font-semibold">
                  {formatCurrency(
                    summaryTotals.usingActualIncomeAsBasis
                      ? summaryTotals.actualIncome
                      : summaryTotals.plannedIncome
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Planned Expenses</span>
                <span className="font-mono font-semibold">
                  -{formatCurrency(summaryTotals.plannedExpenses)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Goal Contributions</span>
                <span className="font-mono font-semibold">
                  -{formatCurrency(summaryTotals.plannedGoalContributions)}
                </span>
              </div>
            </div>
          </div>

          {/* Monthly Summary Card (Income & Expenses Progress Bars) */}
          <div
            className={`rounded-2xl border p-5 space-y-5 ${
              retroDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold tracking-tight">Summary</h3>
              <span className="text-xs text-slate-400">
                {formatMonthLabel(selectedMonthPrefix)}
              </span>
            </div>

            {/* Income Progress Summary */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Income</span>
                <span className="font-mono">
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(summaryTotals.actualIncome)}
                  </strong>{' '}
                  earned of {formatCurrency(summaryTotals.plannedIncome)} planned
                </span>
              </div>
              <div
                className={`h-2.5 w-full rounded-full overflow-hidden ${
                  retroDark ? 'bg-slate-800' : 'bg-slate-100'
                }`}
              >
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{
                    width: `${
                      summaryTotals.plannedIncome > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (summaryTotals.actualIncome / summaryTotals.plannedIncome) * 100
                            )
                          )
                        : summaryTotals.actualIncome > 0
                        ? 100
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>
                  {summaryTotals.plannedIncome > 0
                    ? `${Math.round(
                        (summaryTotals.actualIncome / summaryTotals.plannedIncome) * 100
                      )}% earned`
                    : 'No planned income target set'}
                </span>
                <span>
                  {summaryTotals.incomeRemaining > 0
                    ? `${formatCurrency(summaryTotals.incomeRemaining)} remaining`
                    : `+${formatCurrency(Math.abs(summaryTotals.incomeRemaining))} above plan`}
                </span>
              </div>
            </div>

            {/* Expenses Progress Summary */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Expenses</span>
                <span className="font-mono">
                  <strong
                    className={
                      summaryTotals.expenseNetRemaining < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : ''
                    }
                  >
                    {formatCurrency(summaryTotals.totalActualExpenses)}
                  </strong>{' '}
                  spent of {formatCurrency(summaryTotals.plannedExpenses)} planned
                </span>
              </div>
              <div
                className={`relative h-2.5 w-full rounded-full overflow-hidden ${
                  retroDark ? 'bg-slate-800' : 'bg-slate-100'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all ${
                    summaryTotals.expenseNetRemaining < 0 ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                  style={{
                    width: `${
                      summaryTotals.plannedExpenses > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (summaryTotals.totalActualExpenses /
                                summaryTotals.plannedExpenses) *
                                100
                            )
                          )
                        : summaryTotals.totalActualExpenses > 0
                        ? 100
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>
                  Budgeted: {formatCurrency(summaryTotals.budgetedActualExpenses)}
                  {unbudgetedData.totalUnbudgetedExpenses > 0
                    ? ` · Unbudgeted: ${formatCurrency(unbudgetedData.totalUnbudgetedExpenses)}`
                    : ''}
                </span>
                <span
                  className={`font-semibold ${
                    summaryTotals.expenseNetRemaining < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {summaryTotals.expenseNetRemaining < 0
                    ? `-${formatCurrency(Math.abs(summaryTotals.expenseNetRemaining))} over`
                    : `${formatCurrency(summaryTotals.expenseNetRemaining)} remaining`}
                </span>
              </div>
            </div>

            {/* Download CSV button inside Summary Card */}
            <button
              type="button"
              onClick={handleDownloadBudgetCsv}
              className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                retroDark
                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV ({formatMonthLabel(selectedMonthPrefix)})
            </button>
          </div>
        </div>
      </div>

      {/* SLIDE-OVER TRANSACTION DRILL-DOWN DRAWER */}
      {drillDownTarget && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
          onClick={() => {
            setDrillDownTarget(null);
            setRecentRuleBanner(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xl h-full flex flex-col border-l shadow-2xl overflow-hidden ${
              retroDark
                ? 'bg-slate-900 border-slate-800 text-slate-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            {/* Drawer Header */}
            <div
              className={`px-6 py-4 border-b flex items-center justify-between ${
                retroDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                    retroDark
                      ? 'bg-slate-800 border-slate-700 text-emerald-400'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  <BudgetCategoryIcon
                    iconKey={drillDownTarget.iconKey}
                    categoryName={drillDownTarget.category}
                    groupName={drillDownTarget.group}
                    className="w-5 h-5"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold">{drillDownTarget.category}</h3>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-500 dark:text-slate-400 font-semibold">
                      {drillDownTarget.group}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {formatMonthLabel(selectedMonthPrefix)} · {drillDownTransactions.length}{' '}
                    {drillDownTransactions.length === 1 ? 'transaction' : 'transactions'} ·{' '}
                    <strong className="font-mono">
                      {formatCurrency(
                        Math.max(
                          0,
                          drillDownTransactions.reduce(
                            (s, item) =>
                              s + (item.isReimbursement ? -item.matchedAmount : item.matchedAmount),
                            0
                          )
                        )
                      )}
                    </strong>{' '}
                    {drillDownTarget.isIncome ? 'earned' : 'net spent'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrillDownTarget(null);
                  setRecentRuleBanner(null);
                }}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {recentRuleBanner && (
              <div className="px-6 py-2.5 bg-emerald-600 text-white text-xs font-medium flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  {recentRuleBanner}
                </span>
                <button
                  type="button"
                  onClick={() => setRecentRuleBanner(null)}
                  className="text-white/80 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Drawer Body: Matching Transactions */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {drillDownTransactions.length === 0 ? (
                <div className="text-center py-12">
                  <ListFilter className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-semibold">
                    No matching transactions in {formatMonthLabel(selectedMonthPrefix)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Transactions categorized under <strong>{drillDownTarget.category}</strong> (or matching its merchant keywords) in {formatMonthLabel(selectedMonthPrefix)} will appear here automatically.
                  </p>
                </div>
              ) : (
                drillDownTransactions.map(({ transaction: tx, matchedAmount, isReimbursement }) => {
                  const applyToFuture = applyRuleByTxId[tx.id] ?? true;
                  const txMonth = (tx.date || '').slice(0, 7);
                  const effMonth = getEffectiveBudgetMonth(tx);
                  const hasMonthOverride = Boolean(tx.budgetMonth && tx.budgetMonth !== txMonth);
                  const nextMonth = shiftYearMonth(effMonth, 1);

                  return (
                    <div
                      key={tx.id}
                      className={`rounded-xl border p-4 space-y-3 ${
                        retroDark
                          ? 'bg-slate-950/60 border-slate-800'
                          : 'bg-slate-50/70 border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-bold truncate">{tx.cleanMerchant}</p>
                            {isReimbursement && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                Reimbursement / Payback
                              </span>
                            )}
                            {hasMonthOverride && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-400">
                                Budgeted: {formatMonthLabel(effMonth)}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate font-mono mt-0.5">
                            {tx.date} · {tx.accountName} · {tx.rawDescription}
                          </p>
                        </div>
                        <span
                          className={`font-mono text-sm font-bold shrink-0 ${
                            tx.type === 'income' || isReimbursement
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : ''
                          }`}
                        >
                          {tx.type === 'income' || isReimbursement ? '+' : '-'}
                          {formatCurrency(matchedAmount)}
                        </span>
                      </div>

                      {/* Quick Recategorize + Month Rollover + "Apply to all future transactions from this merchant" */}
                      {onUpdateTransaction && (
                        <div
                          className={`pt-2.5 border-t space-y-2 ${
                            retroDark ? 'border-slate-800' : 'border-slate-200/70'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-semibold text-slate-400">
                                Category:
                              </span>
                              <select
                                value={tx.category}
                                onChange={(e) => {
                                  const nextCategory = e.target.value;
                                  const nextMeta = resolveCategoryMetadata(nextCategory);
                                  const updatedTx: Transaction = {
                                    ...tx,
                                    category: nextCategory,
                                    type: tx.isReimbursement
                                      ? 'income'
                                      : nextMeta.isIncome
                                      ? 'income'
                                      : tx.type,
                                    ruleApplied: applyToFuture ? true : tx.ruleApplied,
                                  };
                                  onUpdateTransaction(updatedTx, applyToFuture);
                                  setRecentRuleBanner(
                                    applyToFuture
                                      ? `Moved "${tx.cleanMerchant}" to ${nextCategory} and saved rule for all future transactions.`
                                      : `Moved "${tx.cleanMerchant}" to ${nextCategory}.`
                                  );
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                                  retroDark
                                    ? 'bg-slate-900 border-slate-700 text-slate-100'
                                    : 'bg-white border-slate-300 text-slate-800'
                                }`}
                              >
                                {BUDGET_CATEGORY_GROUPS.map((grp) => (
                                  <optgroup key={grp.group} label={grp.group}>
                                    {grp.subcategories.map((sub) => (
                                      <option key={sub.name} value={sub.name}>
                                        {sub.name}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                                <optgroup label="Other & Legacy Categories">
                                  {allCategoryOptions
                                    .filter(
                                      (c) =>
                                        !BUDGET_CATEGORY_GROUPS.some((g) =>
                                          g.subcategories.some((s) => s.name === c)
                                        )
                                    )
                                    .map((c) => (
                                      <option key={c} value={c}>
                                        {c}
                                      </option>
                                    ))}
                                </optgroup>
                              </select>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateTransaction(
                                    { ...tx, budgetMonth: nextMonth },
                                    false
                                  );
                                  setRecentRuleBanner(
                                    `Rolled "${tx.cleanMerchant}" to ${formatMonthLabel(nextMonth)} budget.`
                                  );
                                }}
                                className="px-2 py-1 rounded-md text-[11px] font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-400 hover:bg-sky-500/25"
                              >
                                Roll to Next Month
                              </button>
                              {hasMonthOverride && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdateTransaction(
                                      { ...tx, budgetMonth: undefined },
                                      false
                                    );
                                    setRecentRuleBanner(
                                      `Reset "${tx.cleanMerchant}" back to ${formatMonthLabel(txMonth)}.`
                                    );
                                  }}
                                  className="px-2 py-1 rounded-md text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                                >
                                  Reset to Transaction Month
                                </button>
                              )}
                            </div>
                          </div>

                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={applyToFuture}
                              onChange={(e) =>
                                setApplyRuleByTxId((prev) => ({
                                  ...prev,
                                  [tx.id]: e.target.checked,
                                }))
                              }
                              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span>Apply to all future transactions from this merchant</span>
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* UPGRADED + ADD BUDGET CATEGORY MODAL */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          onClick={() => setShowAddModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden ${
              retroDark
                ? 'bg-slate-900 border-slate-800 text-slate-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`px-6 py-4 border-b flex items-center justify-between ${
                retroDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-100 bg-slate-50'
              }`}
            >
              <div>
                <h3 className="text-base font-bold">Add Budget Category</h3>
                <p className="text-xs text-slate-500">
                  Pick from 11 pre-installed category groups with SVG icons or create a custom category.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCategory} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {/* Mode Switcher Tabs */}
              <div
                className={`grid grid-cols-2 p-1 rounded-xl border ${
                  retroDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAddModalMode('preinstalled');
                    setFormError('');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                    addModalMode === 'preinstalled'
                      ? retroDark
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Pick Pre-Installed Category
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddModalMode('custom');
                    setFormError('');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                    addModalMode === 'custom'
                      ? retroDark
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Create Custom Category
                </button>
              </div>

              {addModalMode === 'preinstalled' ? (
                <div className="space-y-3">
                  {/* Search input */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={preinstalledSearch}
                      onChange={(e) => setPreinstalledSearch(e.target.value)}
                      placeholder="Search pre-installed categories (e.g., Rent, Groceries, Coffee Shops, Paychecks, Loan Repayment)..."
                      className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs border ${
                        retroDark
                          ? 'bg-slate-950 border-slate-800 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`}
                    />
                  </div>

                  {/* Grouped Pre-installed Catalog */}
                  <div
                    className={`max-h-60 overflow-y-auto rounded-xl border p-3 space-y-4 ${
                      retroDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50/60 border-slate-200'
                    }`}
                  >
                    {BUDGET_CATEGORY_GROUPS.map((grp) => {
                      const filteredSubs = grp.subcategories.filter((sub) => {
                        if (!preinstalledSearch.trim()) return true;
                        const q = preinstalledSearch.trim().toLowerCase();
                        return (
                          sub.name.toLowerCase().includes(q) ||
                          grp.group.toLowerCase().includes(q) ||
                          sub.aliases.some((a) => a.includes(q))
                        );
                      });
                      if (filteredSubs.length === 0) return null;

                      return (
                        <div key={grp.group} className="space-y-1.5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                            {grp.group}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {filteredSubs.map((sub) => {
                              const alreadyAdded = budgets.some(
                                (b) => b.category.trim().toLowerCase() === sub.name.toLowerCase()
                              );
                              const isSelected = selectedPreinstalled?.name === sub.name;

                              return (
                                <button
                                  key={sub.name}
                                  type="button"
                                  disabled={alreadyAdded}
                                  onClick={() => {
                                    setSelectedPreinstalled({
                                      name: sub.name,
                                      group: sub.group,
                                      iconKey: sub.iconKey,
                                      isIncome: sub.isIncome,
                                    });
                                    if (sub.isIncome) setNewRollover(false);
                                  }}
                                  className={`flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs border transition-all ${
                                    alreadyAdded
                                      ? 'opacity-45 cursor-not-allowed border-transparent'
                                      : isSelected
                                      ? retroDark
                                        ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300 font-bold'
                                        : 'bg-emerald-50 border-emerald-600 text-emerald-900 font-bold shadow-2xs'
                                      : retroDark
                                      ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                                      : 'bg-white border-slate-200/80 hover:border-slate-300'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 truncate">
                                    <BudgetCategoryIcon
                                      iconKey={sub.iconKey}
                                      categoryName={sub.name}
                                      groupName={sub.group}
                                      className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                                    />
                                    <span className="truncate">{sub.name}</span>
                                  </span>
                                  {alreadyAdded ? (
                                    <span className="text-[10px] text-slate-400">Added</span>
                                  ) : isSelected ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">
                        Custom Category Name
                      </label>
                      <input
                        type="text"
                        value={customCategoryName}
                        onChange={(e) => setCustomCategoryName(e.target.value)}
                        placeholder="e.g., Daycare, HOA Dues, Side Hustle"
                        className={`w-full px-3 py-2 rounded-xl text-xs border ${
                          retroDark
                            ? 'bg-slate-950 border-slate-800 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1.5">Parent Group</label>
                      <select
                        value={customGroup}
                        onChange={(e) => {
                          setCustomGroup(e.target.value);
                          if (e.target.value === 'Income') setNewRollover(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-xs border ${
                          retroDark
                            ? 'bg-slate-950 border-slate-800 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      >
                        {BUDGET_CATEGORY_GROUPS.map((g) => (
                          <option key={g.group} value={g.group}>
                            {g.group}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Compact SVG Icon Picker Grid */}
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Choose SVG Icon</label>
                    <div className="grid grid-cols-8 sm:grid-cols-11 gap-1.5">
                      {AVAILABLE_BUDGET_ICON_KEYS.map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setCustomIconKey(key)}
                          className={`p-2 rounded-lg flex items-center justify-center border transition-colors ${
                            customIconKey === key
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : retroDark
                              ? 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                          title={key}
                        >
                          <BudgetCategoryIcon iconKey={key} className="w-4 h-4" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Monthly Planned Limit & Rollover Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Monthly Planned Limit ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={newMonthlyLimit}
                    onChange={(e) => setNewMonthlyLimit(e.target.value)}
                    placeholder="e.g., 2150"
                    required
                    className={`w-full px-3 py-2 rounded-xl text-sm font-mono border ${
                      retroDark
                        ? 'bg-slate-950 border-slate-800 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  />
                </div>

                <div className="flex flex-col justify-end space-y-2">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none py-1">
                    <input
                      type="checkbox"
                      checked={newRollover}
                      disabled={
                        (addModalMode === 'preinstalled' && selectedPreinstalled?.isIncome) ||
                        (addModalMode === 'custom' && customGroup === 'Income')
                      }
                      onChange={(e) => setNewRollover(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="text-xs font-semibold block">
                        Rollover unused budget to next month
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        Starts at $0.00 rollover for new categories (no phantom prior-month carryover).
                      </span>
                    </div>
                  </label>
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none py-1">
                    <input
                      type="checkbox"
                      checked={newAllowNegativeRollover}
                      disabled={
                        (addModalMode === 'preinstalled' && selectedPreinstalled?.isIncome) ||
                        (addModalMode === 'custom' && customGroup === 'Income')
                      }
                      onChange={(e) => setNewAllowNegativeRollover(e.target.checked)}
                      className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                    />
                    <div>
                      <span className="text-xs font-semibold block">Roll over overspending</span>
                      <span className="text-[11px] text-slate-400 block">
                        Carry prior-month overages forward instead of clamping at $0.
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                    retroDark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white shadow-xs cursor-pointer"
                >
                  Save Budget Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
