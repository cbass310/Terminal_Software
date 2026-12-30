import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Filter,
  Split,
  Plus,
  CheckSquare,
  Info,
  X,
  AlertTriangle,
  GitMerge,
  Check,
  Home,
  Edit3,
  Repeat,
  ArrowRight,
  RotateCcw,
  Receipt,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Calendar,
  MoreHorizontal,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import {
  Account,
  DedicatedFund,
  DetailedTransactionKind,
  FinancialGoal,
  MembershipSubscription,
  MerchantRule,
  PropertyAsset,
  SplitItem,
  SubscriptionBillingCycle,
  Transaction,
} from '../types/finance';
import {
  advanceRenewalDate,
  computeTransactionsMonthlySummary,
  detectPotentialDuplicatePairs,
  findMatchingSubscriptionForTransaction,
  formatTransactionDateGroupLabel,
  formatYearMonthLong,
  formatYearMonthShort,
  getBudgetCategoryMeta,
  isCreditCardAccountLike,
  isCreditCardPaymentDescription,
  normalizeCategoryKey,
  resolveDefaultContributionDirection,
  resolveTransactionKind,
  shiftYearMonth,
  type DuplicateTransactionPair,
} from '../utils/financeEngine';
import { CURRENT_MONTH_PREFIX } from '../utils/demoData';
import { formatCurrency } from './OverviewTab';
import { InstitutionLogo } from './InstitutionLogo';

function resolveDefaultTransactionsMonth(transactions: Transaction[]): string {
  const hasCurrent = transactions.some(
    (t) => (t.date || '').slice(0, 7) === CURRENT_MONTH_PREFIX
  );
  if (hasCurrent || transactions.length === 0) {
    return CURRENT_MONTH_PREFIX;
  }
  const sortedMonths = Array.from(
    new Set(
      transactions
        .map((t) => (t.date || '').slice(0, 7))
        .filter((m) => /^\d{4}-\d{2}$/.test(m))
    )
  ).sort((a, b) => b.localeCompare(a));
  return sortedMonths[0] || CURRENT_MONTH_PREFIX;
}

type TransactionTypeFilter =
  | 'ALL'
  | 'expense'
  | 'income'
  | 'refund'
  | 'cc_payment'
  | 'transfers'
  | 'transfer_in'
  | 'transfer_out';

interface TransactionsTabProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: string[];
  rules: MerchantRule[];
  properties?: PropertyAsset[];
  subscriptions?: MembershipSubscription[];
  dedicatedFunds?: DedicatedFund[];
  goals?: FinancialGoal[];
  importBatchCount?: number;
  initialPropertyFilter?: string;
  initialCategoryFilter?: string;
  initialMonthFilter?: string | null;
  dismissedDuplicatePairs?: string[];
  onUpdateTransaction: (
    updated: Transaction,
    createRule?: boolean,
    subscriptionOpts?: { billingCycle: SubscriptionBillingCycle; nextRenewalDate: string }
  ) => void;
  onDeleteTransaction?: (txId: string) => void;
  onBulkDeleteTransactions?: (txIds: string[]) => void;
  onBulkMoveAccount?: (txIds: string[], targetAccountId: string) => void;
  onBulkRecategorize: (txIds: string[], newCategory: string, createRules: boolean) => void;
  onOpenManageImports?: () => void;
  onAddTransaction: (
    tx: Omit<Transaction, 'id'>,
    subscriptionOpts?: { billingCycle: SubscriptionBillingCycle; nextRenewalDate: string }
  ) => void;
  onTrackAsSubscription?: (tx: Transaction) => void;
  onUntrackSubscription?: (tx: Transaction) => void;
  onViewSubscription?: (sub?: MembershipSubscription) => void;
  onCreateDedicatedFundFromTransaction?: (tx: Transaction) => void;
  onAssignTransactionToFund?: (txId: string, fundId: string | undefined) => void;
  onMergeDuplicatePair?: (
    keepTxId: string,
    removeTxId: string,
    overrides?: Partial<Pick<Transaction, 'category' | 'cleanMerchant' | 'rawDescription'>>
  ) => void;
  onDismissDuplicatePair?: (pairKey: string) => void;
  onMergeAllExactDuplicates?: () => void;
}

export const TransactionsTab: React.FC<TransactionsTabProps> = ({
  transactions,
  accounts,
  categories,
  rules,
  properties = [],
  subscriptions = [],
  dedicatedFunds = [],
  goals = [],
  importBatchCount = 0,
  initialPropertyFilter = 'ALL',
  initialCategoryFilter = 'ALL',
  initialMonthFilter = null,
  dismissedDuplicatePairs = [],
  onUpdateTransaction,
  onDeleteTransaction,
  onBulkDeleteTransactions,
  onBulkMoveAccount,
  onBulkRecategorize,
  onOpenManageImports,
  onAddTransaction,
  onTrackAsSubscription,
  onUntrackSubscription,
  onViewSubscription,
  onCreateDedicatedFundFromTransaction,
  onAssignTransactionToFund,
  onMergeDuplicatePair,
  onDismissDuplicatePair,
  onMergeAllExactDuplicates,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter || 'ALL');
  const [typeFilter, setTypeFilter] = useState<TransactionTypeFilter>('ALL');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [propertyFilter, setPropertyFilter] = useState(initialPropertyFilter || 'ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState(categories[0] || 'Dining Out');
  const [bulkCreateRules, setBulkCreateRules] = useState(false);
  const [bulkMoveAccountId, setBulkMoveAccountId] = useState(accounts[0]?.id || '');
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  // Month-by-Month View state (defaults to CURRENT_MONTH_PREFIX if populated, else latest month with transactions)
  const userHasManuallySelectedMonthRef = useRef(false);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    initialMonthFilter && /^\d{4}-\d{2}$/.test(initialMonthFilter)
      ? initialMonthFilter
      : resolveDefaultTransactionsMonth(transactions)
  );
  const [viewAllMonths, setViewAllMonths] = useState(false);
  const [searchAcrossAllMonths, setSearchAcrossAllMonths] = useState(false);

  // If transactions hydrate asynchronously (e.g. Cloud Vault restore) and the user hasn't manually picked a month yet,
  // snap to the current month (or latest month with transactions) if the selected month currently has 0 items.
  useEffect(() => {
    if (userHasManuallySelectedMonthRef.current || transactions.length === 0) return;
    const hasSelected = transactions.some(
      (t) => (t.date || '').slice(0, 7) === selectedMonth
    );
    if (!hasSelected) {
      const nextDefault = resolveDefaultTransactionsMonth(transactions);
      if (nextDefault !== selectedMonth) {
        setSelectedMonth(nextDefault);
      }
    }
  }, [transactions, selectedMonth]);

  // Delete confirmation modal target
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<Transaction | null>(null);

  useEffect(() => {
    if (initialPropertyFilter) {
      setPropertyFilter(initialPropertyFilter);
    }
  }, [initialPropertyFilter]);

  useEffect(() => {
    if (initialCategoryFilter) {
      setCategoryFilter(initialCategoryFilter);
    }
  }, [initialCategoryFilter]);

  useEffect(() => {
    if (initialMonthFilter && /^\d{4}-\d{2}$/.test(initialMonthFilter)) {
      userHasManuallySelectedMonthRef.current = true;
      setSelectedMonth(initialMonthFilter);
      setViewAllMonths(false);
    }
  }, [initialMonthFilter]);

  // Duplicate Review & Merge modal state
  const [showDuplicateReviewModal, setShowDuplicateReviewModal] = useState(false);
  const [focusedPairKey, setFocusedPairKey] = useState<string | null>(null);
  const [pairCategoryOverrides, setPairCategoryOverrides] = useState<Record<string, string>>({});
  const [pairNotesOverrides, setPairNotesOverrides] = useState<Record<string, string>>({});

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMerchant, setEditMerchant] = useState('');
  const [editAmount, setEditAmount] = useState('');

  // Transaction detail / edit modal state
  const [detailTarget, setDetailTarget] = useState<Transaction | null>(null);
  const [detailDate, setDetailDate] = useState('');
  const [detailMerchant, setDetailMerchant] = useState('');
  const [detailRaw, setDetailRaw] = useState('');
  const [detailCategory, setDetailCategory] = useState('');
  const [detailAccountId, setDetailAccountId] = useState('');
  const [detailAmount, setDetailAmount] = useState('');
  const [detailType, setDetailType] = useState<'expense' | 'income'>('expense');
  const [detailTransactionKind, setDetailTransactionKind] =
    useState<DetailedTransactionKind>('expense');
  const [detailPropertyId, setDetailPropertyId] = useState('');
  const [detailFundId, setDetailFundId] = useState('');
  const [detailContributionKey, setDetailContributionKey] = useState('');
  const [detailContributionDirection, setDetailContributionDirection] = useState<
    'contribution' | 'withdrawal'
  >('contribution');
  const [detailBudgetMonth, setDetailBudgetMonth] = useState('');
  const [detailIsReimbursement, setDetailIsReimbursement] = useState(false);
  const [detailReimbursementNote, setDetailReimbursementNote] = useState('');
  const [detailIsSubscription, setDetailIsSubscription] = useState(false);
  const [detailSubCycle, setDetailSubCycle] = useState<SubscriptionBillingCycle>('monthly');
  const [detailSubNextDate, setDetailSubNextDate] = useState('');
  const [detailSubDateManual, setDetailSubDateManual] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Split modal state
  const [splitTarget, setSplitTarget] = useState<Transaction | null>(null);
  const [splitRows, setSplitRows] = useState<SplitItem[]>([]);
  const [splitError, setSplitError] = useState('');

  // Add transaction modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTxDate, setNewTxDate] = useState('2026-12-06');
  const [newTxMerchant, setNewTxMerchant] = useState('');
  const [newTxRaw, setNewTxRaw] = useState('');
  const [newTxCategory, setNewTxCategory] = useState('Dining Out');
  const [newTxAccountId, setNewTxAccountId] = useState(accounts[0]?.id || '');
  const [newTxAmount, setNewTxAmount] = useState('');
  const [newTxType, setNewTxType] = useState<'expense' | 'income'>('expense');
  const [newTxKind, setNewTxKind] = useState<DetailedTransactionKind>('expense');
  const [newTxPropertyId, setNewTxPropertyId] = useState('');
  const [newTxFundId, setNewTxFundId] = useState('');
  const [newTxContributionKey, setNewTxContributionKey] = useState('');
  const [newTxContributionDirection, setNewTxContributionDirection] = useState<
    'contribution' | 'withdrawal'
  >('contribution');
  const [newTxBudgetMonth, setNewTxBudgetMonth] = useState('');
  const [newTxIsReimbursement, setNewTxIsReimbursement] = useState(false);
  const [newTxReimbursementNote, setNewTxReimbursementNote] = useState('');
  const [newTxIsSubscription, setNewTxIsSubscription] = useState(false);
  const [newTxSubCycle, setNewTxSubCycle] = useState<SubscriptionBillingCycle>('monthly');
  const [newTxSubNextDate, setNewTxSubNextDate] = useState(() =>
    advanceRenewalDate('2026-12-06', 'monthly')
  );
  const [newTxSubDateManual, setNewTxSubDateManual] = useState(false);
  const [newTxError, setNewTxError] = useState('');

  // Compact row action popover menu (portalized to body so never clipped by table overflow)
  const [openActionMenu, setOpenActionMenu] = useState<{
    tx: Transaction;
    top?: number;
    bottom?: number;
    right: number;
    flipUp: boolean;
  } | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);
  const [recentRulePrompt, setRecentRulePrompt] = useState<{
    txId: string;
    category: string;
  } | null>(null);
  const rulePromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openRowActionMenu = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>, tx: Transaction) => {
      e.stopPropagation();
      if (openActionMenu?.tx.id === tx.id) {
        setOpenActionMenu(null);
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const estimatedMenuHeight = 250;
      const spaceBelow = window.innerHeight - rect.bottom;
      const flipUp = spaceBelow < estimatedMenuHeight && rect.top > estimatedMenuHeight;
      setOpenActionMenu({
        tx,
        top: flipUp ? undefined : Math.round(rect.bottom + 4),
        bottom: flipUp ? Math.round(window.innerHeight - rect.top + 4) : undefined,
        right: Math.max(8, Math.round(window.innerWidth - rect.right)),
        flipUp,
      });
    },
    [openActionMenu]
  );

  useEffect(() => {
    if (!openActionMenu) return;
    const handlePointerDown = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        actionMenuRef.current &&
        target &&
        actionMenuRef.current.contains(target)
      ) {
        return;
      }
      if (target?.closest('[data-tx-action-menu-trigger="true"]')) {
        return;
      }
      setOpenActionMenu(null);
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpenActionMenu(null);
    };
    const handleScrollOrResize = () => setOpenActionMenu(null);

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [openActionMenu]);

  useEffect(() => {
    return () => {
      if (rulePromptTimerRef.current) clearTimeout(rulePromptTimerRef.current);
    };
  }, []);

  const triggerRulePrompt = useCallback((txId: string, category: string) => {
    if (rulePromptTimerRef.current) clearTimeout(rulePromptTimerRef.current);
    setRecentRulePrompt({ txId, category });
    rulePromptTimerRef.current = setTimeout(() => {
      setRecentRulePrompt((prev) => (prev?.txId === txId ? null : prev));
    }, 6000);
  }, []);

  const formatCompactShortDate = (isoDate: string): string => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || '').trim());
    if (!match) return isoDate;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const m = parseInt(match[2], 10);
    const d = parseInt(match[3], 10);
    if (m < 1 || m > 12 || d < 1 || d > 31) return isoDate;
    return `${months[m - 1]} ${d}`;
  };

  const expenseCategories = useMemo(
    () =>
      categories.filter(
        (c) =>
          normalizeCategoryKey(c) !== 'transfer' &&
          getBudgetCategoryMeta(c).kind !== 'income'
      ),
    [categories]
  );

  const propertyById = useMemo(() => {
    const map = new Map<string, PropertyAsset>();
    for (const p of properties) {
      map.set(p.id, p);
    }
    return map;
  }, [properties]);

  // Dynamic sorted list of YYYY-MM months present in transactions (plus current month)
  const monthOptions = useMemo(() => {
    const set = new Set<string>([CURRENT_MONTH_PREFIX, selectedMonth]);
    for (const tx of transactions) {
      const m = (tx.date || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
    }
    return Array.from(set)
      .sort((a, b) => b.localeCompare(a))
      .map((prefix) => ({
        prefix,
        label: formatYearMonthLong(prefix),
      }));
  }, [transactions, selectedMonth]);

  const activeMonthIdx = monthOptions.findIndex((m) => m.prefix === selectedMonth);

  const handlePrevMonth = () => {
    setViewAllMonths(false);
    setSearchAcrossAllMonths(false);
    if (activeMonthIdx < monthOptions.length - 1) {
      setSelectedMonth(monthOptions[activeMonthIdx + 1].prefix);
    }
  };

  const handleNextMonth = () => {
    setViewAllMonths(false);
    setSearchAcrossAllMonths(false);
    if (activeMonthIdx > 0) {
      setSelectedMonth(monthOptions[activeMonthIdx - 1].prefix);
    }
  };

  // Automatically scan for potential duplicate pairs (±1 day, exact amount, same account, similar merchant)
  const duplicatePairs = useMemo(
    () => detectPotentialDuplicatePairs(transactions, dismissedDuplicatePairs),
    [transactions, dismissedDuplicatePairs]
  );

  // Map every transaction ID involved in a duplicate pair to its pair object for instant row lookup
  const duplicatePairByTxId = useMemo(() => {
    const map = new Map<string, DuplicateTransactionPair>();
    for (const pair of duplicatePairs) {
      map.set(pair.primary.id, pair);
      map.set(pair.duplicate.id, pair);
    }
    return map;
  }, [duplicatePairs]);

  const matchesNonMonthFilters = useCallback(
    (tx: Transaction) => {
      if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) return false;
      if (typeFilter !== 'ALL') {
        const kind = resolveTransactionKind(tx, accounts);
        if (typeFilter === 'transfers') {
          if (kind !== 'transfer_in' && kind !== 'transfer_out') return false;
        } else if (kind !== typeFilter) {
          return false;
        }
      }
      if (accountFilter !== 'ALL' && tx.accountId !== accountFilter) return false;
      if (propertyFilter !== 'ALL' && tx.propertyId !== propertyFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchMerchant = tx.cleanMerchant.toLowerCase().includes(q);
        const matchRaw = tx.rawDescription.toLowerCase().includes(q);
        const matchCat = tx.category.toLowerCase().includes(q);
        const matchNote = (tx.reimbursementNote || '').toLowerCase().includes(q);
        const propName = tx.propertyId ? propertyById.get(tx.propertyId)?.name || '' : '';
        const matchProp = propName.toLowerCase().includes(q);
        const fundName = tx.dedicatedFundId
          ? dedicatedFunds.find((f) => f.id === tx.dedicatedFundId)?.name || ''
          : '';
        const matchFund = fundName.toLowerCase().includes(q);
        if (!matchMerchant && !matchRaw && !matchCat && !matchProp && !matchNote && !matchFund)
          return false;
      }
      return true;
    },
    [
      categoryFilter,
      typeFilter,
      accounts,
      accountFilter,
      propertyFilter,
      searchQuery,
      propertyById,
      dedicatedFunds,
    ]
  );

  const allMatchingTransactions = useMemo(
    () =>
      transactions
        .filter(matchesNonMonthFilters)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions, matchesNonMonthFilters]
  );

  const monthMatchingTransactions = useMemo(
    () =>
      allMatchingTransactions.filter(
        (tx) => (tx.date || '').slice(0, 7) === selectedMonth
      ),
    [allMatchingTransactions, selectedMonth]
  );

  const isEffectiveAllMonths =
    viewAllMonths || (Boolean(searchQuery.trim()) && searchAcrossAllMonths);

  const filteredTransactions = isEffectiveAllMonths
    ? allMatchingTransactions
    : monthMatchingTransactions;

  const monthlySummary = useMemo(
    () => computeTransactionsMonthlySummary(filteredTransactions),
    [filteredTransactions]
  );

  const dateGroupedTransactions = useMemo(() => {
    const groups: Array<{
      date: string;
      label: string;
      items: Transaction[];
      summary: ReturnType<typeof computeTransactionsMonthlySummary>;
    }> = [];
    for (const tx of filteredTransactions) {
      const last = groups[groups.length - 1];
      if (last && last.date === tx.date) {
        last.items.push(tx);
      } else {
        groups.push({
          date: tx.date,
          label: formatTransactionDateGroupLabel(tx.date),
          items: [tx],
          summary: {
            count: 0,
            totalInflow: 0,
            grossOutflow: 0,
            reimbursements: 0,
            totalOutflow: 0,
            netChange: 0,
          },
        });
      }
    }
    for (const g of groups) {
      g.summary = computeTransactionsMonthlySummary(g.items);
    }
    return groups;
  }, [filteredTransactions]);

  const hasRuleForMerchant = (cleanMerchant: string, category: string) => {
    return rules.some(
      (r) =>
        r.cleanMerchant.toLowerCase() === cleanMerchant.toLowerCase() &&
        r.category === category
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredTransactions.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredTransactions.map((t) => t.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplyBulkRecategorize = () => {
    if (selectedIds.length === 0) return;
    onBulkRecategorize(selectedIds, bulkCategory, bulkCreateRules);
    setSelectedIds([]);
  };

  const startInlineEdit = (tx: Transaction) => {
    setEditingId(tx.id);
    setEditMerchant(tx.cleanMerchant);
    setEditAmount(String(tx.amount));
  };

  const saveInlineEdit = (tx: Transaction) => {
    const parsedAmt = parseFloat(editAmount);
    if (!editMerchant.trim() || isNaN(parsedAmt) || parsedAmt <= 0) {
      return;
    }
    onUpdateTransaction({
      ...tx,
      cleanMerchant: editMerchant.trim(),
      amount: Number(parsedAmt.toFixed(2)),
    });
    setEditingId(null);
  };

  const openSplitModal = (tx: Transaction) => {
    setSplitTarget(tx);
    setSplitError('');
    if (tx.isSplit && tx.splits && tx.splits.length >= 2) {
      setSplitRows(tx.splits);
    } else {
      const half1 = Number((tx.amount / 2).toFixed(2));
      const half2 = Number((tx.amount - half1).toFixed(2));
      setSplitRows([
        { id: `sp-1-${Date.now()}`, category: tx.category, amount: half1, note: 'Part 1' },
        {
          id: `sp-2-${Date.now()}`,
          category: categories.find((c) => c !== tx.category) || 'Shopping',
          amount: half2,
          note: 'Part 2',
        },
      ]);
    }
  };

  const handleSaveSplit = () => {
    if (!splitTarget) return;
    const sum = Number(splitRows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0).toFixed(2));
    if (Math.abs(sum - splitTarget.amount) > 0.01) {
      setSplitError(
        `Split amounts total ${formatCurrency(sum)} but must equal ${formatCurrency(
          splitTarget.amount
        )}.`
      );
      return;
    }
    onUpdateTransaction({
      ...splitTarget,
      isSplit: true,
      splits: splitRows,
      category: `${splitRows[0].category} + ${splitRows.length - 1} split`,
    });
    setSplitTarget(null);
  };

  const openDetailModal = (tx: Transaction, options?: { presetReimbursement?: boolean }) => {
    const resolvedKind: DetailedTransactionKind = options?.presetReimbursement
      ? 'refund'
      : resolveTransactionKind(tx, accounts);
    const startAsReimbursement =
      resolvedKind === 'refund' ||
      (tx.type === 'income' &&
        (Boolean(tx.isReimbursement) || Boolean(options?.presetReimbursement)));
    const txDateMonth = (tx.date || '').slice(0, 7);
    const defaultCategory =
      startAsReimbursement && getBudgetCategoryMeta(tx.category).kind === 'income'
        ? expenseCategories[0] || 'Dining Out'
        : tx.category;
    const matchedSub = findMatchingSubscriptionForTransaction(tx, subscriptions);
    const initialCycle: SubscriptionBillingCycle = matchedSub?.billingCycle || 'monthly';

    setDetailTarget(tx);
    setDetailDate(tx.date);
    setDetailMerchant(tx.cleanMerchant);
    setDetailRaw(tx.rawDescription);
    setDetailCategory(defaultCategory);
    setDetailAccountId(tx.accountId);
    setDetailAmount(String(tx.amount));
    setDetailType(tx.type);
    setDetailTransactionKind(resolvedKind);
    setDetailPropertyId(tx.propertyId || '');
    setDetailFundId(tx.dedicatedFundId || '');
    setDetailContributionKey(
      tx.contributionTargetType && tx.contributionTargetId
        ? `${tx.contributionTargetType}:${tx.contributionTargetId}`
        : ''
    );
    const txAcc = accounts.find((a) => a.id === tx.accountId);
    setDetailContributionDirection(
      tx.contributionDirection || resolveDefaultContributionDirection(txAcc, resolvedKind)
    );
    setDetailBudgetMonth(tx.budgetMonth || txDateMonth);
    setDetailIsReimbursement(startAsReimbursement);
    setDetailReimbursementNote(tx.reimbursementNote || '');
    setDetailIsSubscription(
      tx.isSubscription === true || (tx.isSubscription !== false && Boolean(matchedSub))
    );
    setDetailSubCycle(initialCycle);
    setDetailSubNextDate(
      matchedSub?.nextRenewalDate || advanceRenewalDate(tx.date, initialCycle)
    );
    setDetailSubDateManual(Boolean(matchedSub?.nextRenewalDate));
    setDetailError('');
  };

  const handleSaveDetailModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTarget) return;
    const amt = parseFloat(detailAmount);
    if (!detailMerchant.trim()) {
      setDetailError('Please enter a merchant name.');
      return;
    }
    if (isNaN(amt) || amt <= 0) {
      setDetailError('Please enter a valid positive amount.');
      return;
    }
    const targetAcc = accounts.find((a) => a.id === detailAccountId) || accounts[0];
    const effectiveDate = detailDate || detailTarget.date;
    const dateMonth = (effectiveDate || '').slice(0, 7);
    const cleanedBudgetMonth =
      detailBudgetMonth && /^\d{4}-\d{2}$/.test(detailBudgetMonth) && detailBudgetMonth !== dateMonth
        ? detailBudgetMonth
        : undefined;
    const isReimb = detailTransactionKind === 'refund' || (detailType === 'income' && detailIsReimbursement);
    const normalizedKind: DetailedTransactionKind = isReimb
      ? 'refund'
      : detailTransactionKind;
    const finalType: 'expense' | 'income' =
      normalizedKind === 'income' || normalizedKind === 'refund' || normalizedKind === 'transfer_in'
        ? 'income'
        : normalizedKind === 'cc_payment'
        ? detailType
        : 'expense';
    const finalCategory =
      normalizedKind === 'cc_payment' ||
      normalizedKind === 'transfer_in' ||
      normalizedKind === 'transfer_out'
        ? 'Transfer'
        : detailCategory || detailTarget.category;
    const resolvedSubNext =
      detailSubNextDate || advanceRenewalDate(effectiveDate, detailSubCycle);
    const isSubActive =
      detailIsSubscription &&
      finalType === 'expense' &&
      normalizeCategoryKey(finalCategory) !== 'transfer';

    const [parsedTargetType, parsedTargetId] = detailContributionKey
      ? (detailContributionKey.split(':') as ['goal' | 'investment', string])
      : [undefined, undefined];

    onUpdateTransaction(
      {
        ...detailTarget,
        date: effectiveDate,
        cleanMerchant: detailMerchant.trim(),
        rawDescription: detailRaw.trim() || detailMerchant.trim().toUpperCase(),
        category: finalCategory,
        type: finalType,
        transactionKind: normalizedKind,
        amount: Number(amt.toFixed(2)),
        accountId: targetAcc ? targetAcc.id : detailTarget.accountId,
        accountName: targetAcc ? targetAcc.name : detailTarget.accountName,
        propertyId: detailPropertyId || undefined,
        dedicatedFundId: detailFundId || undefined,
        contributionTargetType: parsedTargetId ? parsedTargetType : undefined,
        contributionTargetId: parsedTargetId || undefined,
        contributionDirection: parsedTargetId ? detailContributionDirection : undefined,
        budgetMonth: cleanedBudgetMonth,
        isReimbursement: isReimb ? true : undefined,
        reimbursementNote: isReimb && detailReimbursementNote.trim() ? detailReimbursementNote.trim() : undefined,
        isSubscription: isSubActive ? true : false,
        subscriptionId: isSubActive ? detailTarget.subscriptionId : undefined,
      },
      undefined,
      isSubActive
        ? { billingCycle: detailSubCycle, nextRenewalDate: resolvedSubNext }
        : undefined
    );
    setDetailTarget(null);
  };

  const handleAddManualTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(newTxAmount);
    if (!newTxMerchant.trim()) {
      setNewTxError('Please enter a merchant name.');
      return;
    }
    if (isNaN(amt) || amt <= 0) {
      setNewTxError('Please enter a valid positive dollar amount.');
      return;
    }
    const targetAcc = accounts.find((a) => a.id === newTxAccountId) || accounts[0];
    const isReimb = newTxKind === 'refund' || (newTxType === 'income' && newTxIsReimbursement);
    const normalizedKind: DetailedTransactionKind = isReimb ? 'refund' : newTxKind;
    const finalType: 'expense' | 'income' =
      normalizedKind === 'income' || normalizedKind === 'refund' || normalizedKind === 'transfer_in'
        ? 'income'
        : normalizedKind === 'cc_payment'
        ? isCreditCardAccountLike(targetAcc)
          ? 'income'
          : 'expense'
        : 'expense';
    const isNeutralTransfer =
      normalizedKind === 'cc_payment' ||
      normalizedKind === 'transfer_in' ||
      normalizedKind === 'transfer_out';
    const resolvedCategory = isNeutralTransfer
      ? 'Transfer'
      : newTxCategory || (finalType === 'income' && !isReimb ? 'Income' : 'Dining Out');
    const dateMonth = (newTxDate || '').slice(0, 7);
    const cleanedBudgetMonth =
      newTxBudgetMonth && /^\d{4}-\d{2}$/.test(newTxBudgetMonth) && newTxBudgetMonth !== dateMonth
        ? newTxBudgetMonth
        : undefined;
    const isSubActive =
      newTxIsSubscription &&
      finalType === 'expense' &&
      normalizeCategoryKey(resolvedCategory) !== 'transfer';
    const resolvedSubNext =
      newTxSubNextDate || advanceRenewalDate(newTxDate, newTxSubCycle);

    const [parsedTargetType, parsedTargetId] = newTxContributionKey
      ? (newTxContributionKey.split(':') as ['goal' | 'investment', string])
      : [undefined, undefined];

    onAddTransaction(
      {
        date: newTxDate,
        cleanMerchant: newTxMerchant.trim(),
        rawDescription: newTxRaw.trim() || newTxMerchant.trim().toUpperCase(),
        amount: Number(amt.toFixed(2)),
        type: finalType,
        transactionKind: normalizedKind,
        category: resolvedCategory,
        accountId: targetAcc.id,
        accountName: targetAcc.name,
        propertyId: newTxPropertyId || undefined,
        dedicatedFundId: newTxFundId || undefined,
        contributionTargetType: parsedTargetId ? parsedTargetType : undefined,
        contributionTargetId: parsedTargetId || undefined,
        contributionDirection: parsedTargetId ? newTxContributionDirection : undefined,
        budgetMonth: cleanedBudgetMonth,
        isReimbursement: isReimb ? true : undefined,
        reimbursementNote: isReimb && newTxReimbursementNote.trim() ? newTxReimbursementNote.trim() : undefined,
        isSubscription: isSubActive ? true : undefined,
      },
      isSubActive
        ? { billingCycle: newTxSubCycle, nextRenewalDate: resolvedSubNext }
        : undefined
    );
    setNewTxMerchant('');
    setNewTxRaw('');
    setNewTxAmount('');
    setNewTxKind('expense');
    setNewTxType('expense');
    setNewTxPropertyId('');
    setNewTxFundId('');
    setNewTxContributionKey('');
    setNewTxContributionDirection('contribution');
    setNewTxBudgetMonth('');
    setNewTxIsReimbursement(false);
    setNewTxReimbursementNote('');
    setNewTxIsSubscription(false);
    setNewTxSubCycle('monthly');
    setNewTxSubDateManual(false);
    setNewTxSubNextDate(advanceRenewalDate(newTxDate, 'monthly'));
    setNewTxError('');
    setShowAddModal(false);
  };

  return (
    <div className="tab-fade-slide-enter space-y-4 min-w-0">
      {/* Top Month Navigation & Monthly / All Months Segmented Toggle Bar (matching Budget tab style) */}
      <div
        data-testid="tx-month-selector-bar"
        className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors duration-200 min-w-0"
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-slate-100 mr-0.5">
            Transactions
          </h2>

          {/* < Month YYYY > Stepper */}
          <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] p-0.5">
            <button
              type="button"
              data-testid="tx-prev-month-btn"
              onClick={() => {
                userHasManuallySelectedMonthRef.current = true;
                setSelectedMonth((prev) => shiftYearMonth(prev, -1));
                setViewAllMonths(false);
                setSearchAcrossAllMonths(false);
              }}
              aria-label="Previous month"
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-[#00A86B] dark:hover:text-[#10B981] hover:bg-white dark:hover:bg-[#111A2E] rounded-md transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              data-testid="tx-month-select"
              aria-label="Select transactions month"
              value={selectedMonth}
              onChange={(e) => {
                userHasManuallySelectedMonthRef.current = true;
                setSelectedMonth(e.target.value);
                setViewAllMonths(false);
                setSearchAcrossAllMonths(false);
              }}
              className="bg-transparent px-2 py-1 text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              {monthOptions.map((m) => (
                <option key={m.prefix} value={m.prefix} className="bg-white dark:bg-[#111A2E]">
                  {m.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              data-testid="tx-next-month-btn"
              onClick={() => {
                userHasManuallySelectedMonthRef.current = true;
                setSelectedMonth((prev) => shiftYearMonth(prev, 1));
                setViewAllMonths(false);
                setSearchAcrossAllMonths(false);
              }}
              aria-label="Next month"
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-[#00A86B] dark:hover:text-[#10B981] hover:bg-white dark:hover:bg-[#111A2E] rounded-md transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Explicit Monthly / All Months Segmented Toggle */}
          <div
            role="group"
            aria-label="Transactions view mode"
            data-testid="tx-view-mode-toggle"
            className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-100/90 dark:bg-[#0B111E] p-0.5"
          >
            <button
              type="button"
              data-testid="tx-monthly-view-btn"
              aria-pressed={!viewAllMonths}
              onClick={() => {
                userHasManuallySelectedMonthRef.current = true;
                setViewAllMonths(false);
                setSearchAcrossAllMonths(false);
              }}
              className={`px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                !viewAllMonths
                  ? 'bg-[#00A86B] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-slate-100'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              data-testid="tx-all-months-btn"
              aria-pressed={viewAllMonths}
              onClick={() => {
                userHasManuallySelectedMonthRef.current = true;
                setViewAllMonths(true);
                setSearchAcrossAllMonths(false);
              }}
              className={`px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewAllMonths
                  ? 'bg-[#00A86B] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-slate-100'
              }`}
            >
              All Months
            </button>
          </div>

          {(viewAllMonths || selectedMonth !== CURRENT_MONTH_PREFIX || searchAcrossAllMonths) && (
            <button
              type="button"
              data-testid="tx-jump-current-month-btn"
              onClick={() => {
                userHasManuallySelectedMonthRef.current = true;
                setSelectedMonth(CURRENT_MONTH_PREFIX);
                setViewAllMonths(false);
                setSearchAcrossAllMonths(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#00A86B] dark:text-[#10B981] bg-emerald-50 dark:bg-emerald-950/40 border border-[#00A86B]/25 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Today</span>
            </button>
          )}
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400">
          {viewAllMonths ? (
            <span>Showing all {allMatchingTransactions.length} matching transaction(s)</span>
          ) : searchAcrossAllMonths && searchQuery.trim() ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-medium border border-sky-200 dark:border-sky-800">
              Searching across all months ({filteredTransactions.length})
            </span>
          ) : (
            <span>
              Viewing <strong className="text-[#0F172A] dark:text-slate-200">{formatYearMonthLong(selectedMonth)}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Compact Monthly Summary Strip (Count, Inflow, Outflow, Net — shown in Monthly view) */}
      {!viewAllMonths && !(searchAcrossAllMonths && searchQuery.trim()) && (
        <div
          data-testid="tx-monthly-summary-strip"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3"
        >
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Count
            </div>
            <div className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-100 tabular-nums mt-0.5">
              {monthlySummary.count}
            </div>
          </div>
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Inflow
            </div>
            <div className="text-sm sm:text-base font-bold text-[#00A86B] dark:text-[#10B981] tabular-nums mt-0.5">
              +{formatCurrency(monthlySummary.totalInflow)}
            </div>
          </div>
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Outflow
            </div>
            <div className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-100 tabular-nums mt-0.5">
              -{formatCurrency(monthlySummary.totalOutflow)}
            </div>
            {monthlySummary.reimbursements > 0 && (
              <div className="text-[10px] text-sky-700 dark:text-sky-300 mt-0.5 truncate">
                Net after {formatCurrency(monthlySummary.reimbursements)} credit/payback
              </div>
            )}
          </div>
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Net
            </div>
            <div
              className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 ${
                monthlySummary.netChange >= 0
                  ? 'text-[#00A86B] dark:text-[#10B981]'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {monthlySummary.netChange >= 0 ? '+' : '-'}
              {formatCurrency(Math.abs(monthlySummary.netChange))}
            </div>
          </div>
        </div>
      )}

      {/* Potential Duplicate Transactions Notification Banner */}
      {duplicatePairs.length > 0 && (
        <div
          data-testid="duplicate-detection-banner"
          className="bg-amber-50/95 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/70 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-[#F59E0B] shrink-0" />
            <span>
              {duplicatePairs.length} potential duplicate{' '}
              {duplicatePairs.length === 1 ? 'transaction' : 'transactions'} detected — Review &amp; Merge
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {duplicatePairs.length === 1 && onDismissDuplicatePair && (
              <button
                type="button"
                data-testid="banner-keep-both-btn"
                onClick={() => onDismissDuplicatePair(duplicatePairs[0].pairKey)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
              >
                <span>Keep Both (Not a Duplicate)</span>
              </button>
            )}
            {onMergeAllExactDuplicates && (
              <button
                type="button"
                data-testid="banner-merge-all-exact-duplicates-btn"
                onClick={() => onMergeAllExactDuplicates()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-100 bg-amber-200/80 dark:bg-amber-900/60 hover:bg-amber-300/80 dark:hover:bg-amber-800/70 rounded-md transition-colors cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5" />
                <span>Merge All Exact Duplicates</span>
              </button>
            )}
            <button
              type="button"
              data-testid="open-duplicate-review-modal-btn"
              onClick={() => {
                setFocusedPairKey(null);
                setShowDuplicateReviewModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 dark:bg-[#F59E0B] dark:text-slate-950 dark:hover:bg-amber-400 rounded-md transition-colors cursor-pointer"
            >
              <GitMerge className="w-3.5 h-3.5" />
              <span>Review &amp; Merge</span>
            </button>
          </div>
        </div>
      )}

      {/* Search, Filter & Action Bar */}
      <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg p-3.5 sm:p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 transition-colors duration-200">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                if (!val.trim()) setSearchAcrossAllMonths(false);
              }}
              placeholder="Search merchants, categories, or notes..."
              aria-label="Search transactions"
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-w-0 flex-1 sm:flex-initial max-w-full px-2.5 py-2 text-xs font-medium bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by transaction type"
              data-testid="tx-type-filter-select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TransactionTypeFilter)}
              className="min-w-0 flex-1 sm:flex-initial max-w-full px-2.5 py-2 text-xs font-medium bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            >
              <option value="ALL">All Types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
              <option value="refund">Refunds / Credits</option>
              <option value="cc_payment">CC Payments</option>
              <option value="transfers">Transfers (In &amp; Out)</option>
              <option value="transfer_in">Transfers In</option>
              <option value="transfer_out">Transfers Out</option>
            </select>

            <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial max-w-full">
              {accountFilter !== 'ALL' && (() => {
                const filterAcc = accounts.find((a) => a.id === accountFilter);
                return filterAcc ? (
                  <InstitutionLogo
                    institutionId={filterAcc.institutionId}
                    institutionName={filterAcc.institution}
                    accountName={filterAcc.name}
                    accountType={filterAcc.type}
                    accountSubtype={filterAcc.subtype}
                    size={18}
                  />
                ) : null;
              })()}
              <select
                aria-label="Filter by account"
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="min-w-0 flex-1 sm:flex-initial max-w-full px-2.5 py-2 text-xs font-medium bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
              >
                <option value="ALL">All Accounts</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            {properties.length > 0 && (
              <select
                aria-label="Filter by property"
                value={propertyFilter}
                onChange={(e) => setPropertyFilter(e.target.value)}
                className="min-w-0 flex-1 sm:flex-initial max-w-full px-2.5 py-2 text-xs font-medium bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
              >
                <option value="ALL">All Properties</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {onOpenManageImports && (
            <button
              type="button"
              data-testid="tx-manage-imports-btn"
              onClick={onOpenManageImports}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-[#00A86B] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-[#00A86B]" />
              <span>Manage Imports{importBatchCount > 0 ? ` (${importBatchCount})` : ''}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Transaction
          </button>
        </div>
      </div>

      {/* Bulk Actions Bar when 1+ items are selected */}
      {selectedIds.length > 0 && (
        <div
          data-testid="tx-bulk-actions-bar"
          className="bg-emerald-50/90 dark:bg-zinc-900 border border-[#00A86B]/40 dark:border-[#00FF88]/40 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-zinc-100">
            <CheckSquare className="w-4 h-4 text-[#00A86B] dark:text-[#00FF88]" />
            <span>{selectedIds.length} selected</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onBulkDeleteTransactions && (
              <button
                type="button"
                data-testid="tx-bulk-delete-btn"
                onClick={() => setShowBulkDeleteConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected ({selectedIds.length})</span>
              </button>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Bulk change category"
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value)}
                className="px-2 py-1.5 text-xs font-medium bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 rounded text-slate-900 dark:text-zinc-100"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <label className="text-xs text-slate-700 dark:text-zinc-300 flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkCreateRules}
                  onChange={(e) => setBulkCreateRules(e.target.checked)}
                  className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                />
                <span>Rule</span>
              </label>

              <button
                type="button"
                onClick={handleApplyBulkRecategorize}
                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Change Category
              </button>
            </div>

            {onBulkMoveAccount && accounts.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Bulk move account"
                  value={bulkMoveAccountId || accounts[0].id}
                  onChange={(e) => setBulkMoveAccountId(e.target.value)}
                  className="px-2 py-1.5 text-xs font-medium bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 rounded text-slate-900 dark:text-zinc-100 max-w-[160px]"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  data-testid="tx-bulk-move-account-btn"
                  onClick={() => {
                    const targetId = bulkMoveAccountId || accounts[0]?.id;
                    if (!targetId) return;
                    onBulkMoveAccount(selectedIds, targetId);
                    setSelectedIds([]);
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 hover:border-[#00A86B] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Move to Account
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Smart Search Across All Months Prompt / Active Pill */}
      {!viewAllMonths &&
        searchQuery.trim().length > 0 &&
        !searchAcrossAllMonths &&
        monthMatchingTransactions.length === 0 && (
          <div
            data-testid="smart-search-empty-month-banner"
            className="bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <p className="text-xs sm:text-sm text-sky-900 dark:text-sky-200">
              No matches in <strong>{formatYearMonthLong(selectedMonth)}</strong> for &ldquo;{searchQuery.trim()}&rdquo;
              {allMatchingTransactions.length > 0
                ? ` — found ${allMatchingTransactions.length} match${
                    allMatchingTransactions.length === 1 ? '' : 'es'
                  } across other months.`
                : '.'}
            </p>
            {allMatchingTransactions.length > 0 && (
              <button
                type="button"
                data-testid="search-across-all-months-btn"
                onClick={() => setSearchAcrossAllMonths(true)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors cursor-pointer shrink-0"
              >
                Search across all months ({allMatchingTransactions.length})
              </button>
            )}
          </div>
        )}

      {!viewAllMonths && searchQuery.trim().length > 0 && searchAcrossAllMonths && (
        <div
          data-testid="smart-search-all-months-pill-bar"
          className="bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2 text-xs font-medium text-sky-900 dark:text-sky-200">
            <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900 text-sky-800 dark:text-sky-200 font-semibold">
              All Months Search
            </span>
            <span>
              Showing {filteredTransactions.length} match{filteredTransactions.length === 1 ? '' : 'es'} across all months
            </span>
          </span>
          <button
            type="button"
            onClick={() => setSearchAcrossAllMonths(false)}
            className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
          >
            Back to {formatYearMonthLong(selectedMonth)}
          </button>
        </div>
      )}

      {/* Transactions Table (Desktop >= 768px) */}
      <div className="hidden md:block bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/60 text-xs font-semibold text-slate-600 dark:text-zinc-400">
                <th className="py-3 px-2.5 w-9">
                  <input
                    type="checkbox"
                    aria-label="Select all visible transactions"
                    checked={
                      filteredTransactions.length > 0 &&
                      selectedIds.length === filteredTransactions.length
                    }
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                  />
                </th>
                <th className="py-3 px-2.5 w-20">Date</th>
                <th className="py-3 px-2.5">Merchant</th>
                <th className="py-3 px-2.5 w-[160px]">Category</th>
                <th className="py-3 px-2.5 w-[152px]">Account</th>
                <th className="py-3 px-2.5 w-[104px] text-right">Amount</th>
                <th className="py-3 px-2.5 w-[88px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-sm">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-zinc-400">
                    {!viewAllMonths &&
                    !searchAcrossAllMonths &&
                    searchQuery.trim() &&
                    allMatchingTransactions.length > 0 ? (
                      <div className="space-y-2">
                        <p>No matches in {formatYearMonthLong(selectedMonth)}.</p>
                        <button
                          type="button"
                          onClick={() => setSearchAcrossAllMonths(true)}
                          className="inline-flex items-center px-3 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md cursor-pointer"
                        >
                          Search across all months ({allMatchingTransactions.length})
                        </button>
                      </div>
                    ) : (
                      'No transactions match your current filter. Try clearing your search query or switching months.'
                    )}
                  </td>
                </tr>
              ) : (
                dateGroupedTransactions.map((group) => (
                  <React.Fragment key={`group-${group.date}`}>
                    <tr
                      data-testid="tx-date-group-header"
                      className="bg-slate-50/90 dark:bg-zinc-900/70 border-y border-slate-200/80 dark:border-zinc-800"
                    >
                      <td colSpan={7} className="py-1.5 px-3">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-zinc-300">
                          <span>{group.label}</span>
                          <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 tabular-nums">
                            {group.items.length} transaction{group.items.length === 1 ? '' : 's'}
                          </span>
                        </div>
                      </td>
                    </tr>
                    {group.items.map((tx) => {
                  const isEditing = editingId === tx.id;
                  const ruleActive = hasRuleForMerchant(tx.cleanMerchant, tx.category);
                  const dupPair = duplicatePairByTxId.get(tx.id);

                  return (
                    <tr
                      key={tx.id}
                      data-testid={dupPair ? 'duplicate-transaction-row' : undefined}
                      className={
                        dupPair
                          ? 'bg-amber-50/75 dark:bg-amber-950/30 hover:bg-amber-100/75 dark:hover:bg-amber-950/45 transition-colors group'
                          : 'hover:bg-slate-50/80 dark:hover:bg-zinc-900/40 transition-colors group'
                      }
                    >
                      <td className="py-2.5 px-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Select transaction ${tx.cleanMerchant} on ${tx.date}`}
                          checked={selectedIds.includes(tx.id)}
                          onChange={() => toggleSelectOne(tx.id)}
                          className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                        />
                      </td>
                      <td
                        className="py-2.5 px-2.5 text-xs text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap"
                        title={tx.date}
                      >
                        {formatCompactShortDate(tx.date)}
                      </td>
                      <td className="py-2.5 px-2.5 min-w-0 overflow-hidden">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <input
                              type="text"
                              value={editMerchant}
                              onChange={(e) => setEditMerchant(e.target.value)}
                              aria-label="Edit merchant name"
                              className="min-w-0 flex-1 px-2 py-1 text-xs bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded text-slate-900 dark:text-zinc-100"
                            />
                            <button
                              type="button"
                              onClick={() => saveInlineEdit(tx)}
                              className="px-2 py-1 text-xs font-semibold text-white bg-[#00A86B] rounded shrink-0"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-1.5 py-1 text-xs text-slate-500 hover:text-slate-700 shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => startInlineEdit(tx)}
                              title={`Raw Bank String: ${tx.rawDescription} (Click to edit)`}
                              className="font-medium text-slate-900 dark:text-zinc-100 hover:text-[#00A86B] dark:hover:text-[#00FF88] text-left flex items-center gap-1 min-w-0 max-w-full cursor-pointer"
                            >
                              <span className="truncate">{tx.cleanMerchant}</span>
                              <Info className="w-3 h-3 text-slate-400 shrink-0" />
                            </button>
                            {ruleActive && (
                              <span
                                title="Auto-categorization rule active for this merchant"
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/60 dark:text-[#10B981] shrink-0"
                              >
                                Rule
                              </span>
                            )}
                            {dupPair && (
                              <button
                                type="button"
                                data-testid="duplicate-pill-badge"
                                onClick={() => {
                                  setFocusedPairKey(dupPair.pairKey);
                                  setShowDuplicateReviewModal(true);
                                }}
                                title="Potential duplicate transaction — click to review & merge"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/90 dark:text-[#F59E0B] border border-amber-300 dark:border-amber-700/70 hover:bg-amber-200 dark:hover:bg-amber-900 transition-colors cursor-pointer shrink-0"
                              >
                                <AlertTriangle className="w-2.5 h-2.5" />
                                <span>Duplicate?</span>
                              </button>
                            )}
                            {tx.isSplit && tx.splits && (
                              <span className="text-[11px] text-[#00A86B] dark:text-[#00FF88] font-medium shrink-0">
                                · Split ({tx.splits.length})
                              </span>
                            )}
                            {tx.propertyId && propertyById.get(tx.propertyId) && (
                              <button
                                type="button"
                                onClick={() => openDetailModal(tx)}
                                title="Tagged property — click to edit transaction details"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/60 dark:text-[#10B981] border border-emerald-200 dark:border-emerald-800/60 cursor-pointer max-w-[140px] shrink-0"
                              >
                                <Home className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate">{propertyById.get(tx.propertyId)!.name}</span>
                              </button>
                            )}
                            {tx.budgetMonth && tx.budgetMonth !== (tx.date || '').slice(0, 7) && (
                              <button
                                type="button"
                                data-testid="budgeted-month-pill"
                                onClick={() => openDetailModal(tx)}
                                title="Budgeted in a different month — click to edit"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 cursor-pointer shrink-0"
                              >
                                <span>Budgeted: {formatYearMonthShort(tx.budgetMonth)}</span>
                              </button>
                            )}
                            {tx.isReimbursement && (() => {
                              const linkedAcc = accounts.find((a) => a.id === tx.accountId);
                              const isCcRefund =
                                isCreditCardAccountLike(linkedAcc) ||
                                /refund/i.test(tx.reimbursementNote || '');
                              return (
                                <button
                                  type="button"
                                  data-testid={isCcRefund ? 'refund-credit-pill' : 'reimbursement-pill'}
                                  onClick={() => openDetailModal(tx)}
                                  title={
                                    tx.reimbursementNote
                                      ? tx.reimbursementNote
                                      : isCcRefund
                                      ? 'Credit card refund / credit offsetting category spending'
                                      : 'Reimbursement / Payback offsetting expense budget'
                                  }
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer shrink-0 max-w-[160px] ${
                                    isCcRefund
                                      ? 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/60 dark:text-[#10B981] border-emerald-200 dark:border-emerald-800/60'
                                      : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-800/60'
                                  }`}
                                >
                                  <Receipt className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate">
                                    {isCcRefund
                                      ? 'Refund / Credit'
                                      : `Reimbursement${tx.reimbursementNote ? `: ${tx.reimbursementNote}` : ''}`}
                                  </span>
                                </button>
                              );
                            })()}
                            {(() => {
                              const matchedSub = findMatchingSubscriptionForTransaction(tx, subscriptions);
                              const showSubBadge =
                                tx.isSubscription === true ||
                                (tx.isSubscription !== false && Boolean(matchedSub));
                              return showSubBadge ? (
                                <span
                                  data-testid="tx-subscription-badge"
                                  title={
                                    matchedSub
                                      ? `Subscription (${matchedSub.billingCycle}) · Next renewal ${matchedSub.nextRenewalDate}`
                                      : 'Marked as Subscription'
                                  }
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60 shrink-0"
                                >
                                  <Repeat className="w-2.5 h-2.5 shrink-0" />
                                  <span>Subscription</span>
                                </span>
                              ) : null;
                            })()}
                            {(() => {
                              const kind = resolveTransactionKind(tx, accounts);
                              const linkedFund = tx.dedicatedFundId
                                ? dedicatedFunds.find((f) => f.id === tx.dedicatedFundId)
                                : undefined;
                              const contributionTargetName =
                                tx.contributionTargetType === 'goal' && tx.contributionTargetId
                                  ? goals.find((g) => g.id === tx.contributionTargetId)?.name
                                  : tx.contributionTargetType === 'investment' &&
                                      tx.contributionTargetId
                                    ? accounts.find((a) => a.id === tx.contributionTargetId)?.name
                                    : undefined;
                              const txAcc = accounts.find((a) => a.id === tx.accountId);
                              const contributionDir =
                                tx.contributionDirection ||
                                resolveDefaultContributionDirection(txAcc, kind);
                              return (
                                <>
                                  {kind === 'cc_payment' && (
                                    <span
                                      data-testid="cc-payment-pill"
                                      className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 shrink-0"
                                    >
                                      CC Payment
                                    </span>
                                  )}
                                  {kind === 'transfer_in' && (
                                    <span
                                      data-testid="transfer-in-pill"
                                      className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60 shrink-0"
                                    >
                                      ↙ Transfer In
                                    </span>
                                  )}
                                  {kind === 'transfer_out' && (
                                    <span
                                      data-testid="transfer-out-pill"
                                      className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 shrink-0"
                                    >
                                      ↗ Transfer Out
                                    </span>
                                  )}
                                  {linkedFund && (
                                    <span
                                      data-testid="tx-dedicated-fund-pill"
                                      title={`Dedicated Fund: ${linkedFund.name}`}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/60 dark:text-[#10B981] border border-emerald-200 dark:border-emerald-800/60 max-w-[125px] shrink-0"
                                    >
                                      <span className="truncate">Fund: {linkedFund.name}</span>
                                    </span>
                                  )}
                                  {contributionTargetName && (
                                    <span
                                      data-testid="tx-contribution-target-pill"
                                      title={`${contributionDir === 'withdrawal' ? 'Withdrawal from' : 'Contribution to'} ${contributionTargetName}`}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border max-w-[130px] shrink-0 ${
                                        contributionDir === 'withdrawal'
                                          ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60'
                                          : 'bg-emerald-50 text-[#00A86B] border-emerald-200 dark:bg-emerald-950/60 dark:text-[#10B981] dark:border-emerald-800/60'
                                      }`}
                                    >
                                      <span className="truncate">
                                        {contributionDir === 'withdrawal' ? '↙ -' : '↗ +'}
                                        {contributionTargetName}
                                      </span>
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 min-w-0">
                        <div className="space-y-1">
                          <select
                            aria-label={`Category for ${tx.cleanMerchant}`}
                            value={
                              categories.find(
                                (c) => c.trim().toLowerCase() === tx.category.trim().toLowerCase()
                              ) || tx.category
                            }
                            onChange={(e) => {
                              const nextCat = e.target.value;
                              const nextRuleActive = hasRuleForMerchant(tx.cleanMerchant, nextCat);
                              onUpdateTransaction(
                                {
                                  ...tx,
                                  category: nextCat,
                                  isSplit: false,
                                  splits: undefined,
                                },
                                nextRuleActive
                              );
                              if (!nextRuleActive) {
                                triggerRulePrompt(tx.id, nextCat);
                              } else {
                                setRecentRulePrompt((prev) => (prev?.txId === tx.id ? null : prev));
                              }
                            }}
                            className="w-full px-2 py-1.5 text-xs font-medium bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-[#00A86B] truncate"
                          >
                            {!categories.some(
                              (c) => c.trim().toLowerCase() === tx.category.trim().toLowerCase()
                            ) && <option value={tx.category}>{tx.category}</option>}
                            {categories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                          {recentRulePrompt?.txId === tx.id && (
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateTransaction(
                                  {
                                    ...tx,
                                    category: recentRulePrompt.category,
                                  },
                                  true
                                );
                                setRecentRulePrompt(null);
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#00A86B] dark:text-[#00FF88] bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                            >
                              <span>Apply to future?</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td
                        className="py-2.5 px-2.5 text-xs text-slate-600 dark:text-zinc-400 min-w-0"
                        title={tx.accountName}
                      >
                        {(() => {
                          const acc = accounts.find((a) => a.id === tx.accountId);
                          return (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <InstitutionLogo
                                institutionId={acc?.institutionId}
                                institutionName={acc?.institution}
                                accountName={acc?.name || tx.accountName}
                                accountType={acc?.type}
                                accountSubtype={acc?.subtype}
                                size={16}
                              />
                              <span className="truncate">{tx.accountName}</span>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.01"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            aria-label="Edit amount"
                            className="w-20 px-1.5 py-1 text-xs text-right bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded"
                          />
                        ) : (
                          (() => {
                            const kind = resolveTransactionKind(tx, accounts);
                            const linkedAcc = accounts.find((a) => a.id === tx.accountId);
                            const isCcRefund =
                              kind === 'refund' &&
                              (isCreditCardAccountLike(linkedAcc) ||
                                /refund/i.test(tx.reimbursementNote || ''));
                            const colorCls =
                              kind === 'cc_payment'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : kind === 'transfer_in'
                                ? 'text-teal-600 dark:text-teal-400'
                                : kind === 'transfer_out'
                                ? 'text-amber-600 dark:text-amber-400'
                                : isCcRefund
                                ? 'text-[#00A86B] dark:text-[#10B981]'
                                : kind === 'refund'
                                ? 'text-sky-700 dark:text-sky-400'
                                : kind === 'income'
                                ? 'text-[#00A86B] dark:text-[#00FF88]'
                                : 'text-rose-600 dark:text-rose-400';
                            const prefix =
                              kind === 'transfer_in'
                                ? '+'
                                : kind === 'transfer_out'
                                ? '-'
                                : kind === 'cc_payment'
                                ? tx.type === 'expense'
                                  ? '-'
                                  : ''
                                : tx.type === 'income'
                                ? '+'
                                : '-';
                            return (
                              <span
                                onClick={() => startInlineEdit(tx)}
                                className={`font-semibold cursor-pointer ${colorCls}`}
                              >
                                {prefix}
                                {formatCurrency(tx.amount)}
                              </span>
                            );
                          })()
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openDetailModal(tx)}
                            title="Edit transaction"
                            aria-label={`Edit transaction ${tx.cleanMerchant}`}
                            className="inline-flex items-center justify-center w-7 h-7 text-slate-500 dark:text-zinc-400 hover:text-[#00A86B] dark:hover:text-[#00FF88] hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-md transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            data-tx-action-menu-trigger="true"
                            data-testid="tx-more-actions-btn"
                            aria-label={`More actions for ${tx.cleanMerchant}`}
                            aria-haspopup="menu"
                            aria-expanded={openActionMenu?.tx.id === tx.id}
                            title="More actions"
                            onClick={(e) => openRowActionMenu(e, tx)}
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-md transition-colors cursor-pointer ${
                              openActionMenu?.tx.id === tx.id
                                ? 'bg-slate-200 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100'
                                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-900'
                            }`}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transactions Card List (Mobile < 768px, responsive down to 390px) */}
      <div className="md:hidden space-y-3" data-testid="mobile-transactions-list">
        {filteredTransactions.length === 0 ? (
          <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg p-6 text-center text-sm text-slate-500 dark:text-zinc-400 space-y-2">
            {!viewAllMonths &&
            !searchAcrossAllMonths &&
            searchQuery.trim() &&
            allMatchingTransactions.length > 0 ? (
              <>
                <p>No matches in {formatYearMonthLong(selectedMonth)}.</p>
                <button
                  type="button"
                  onClick={() => setSearchAcrossAllMonths(true)}
                  className="inline-flex items-center px-3 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md cursor-pointer"
                >
                  Search across all months ({allMatchingTransactions.length})
                </button>
              </>
            ) : (
              <p>No transactions match your current filter. Try clearing your search query or switching months.</p>
            )}
          </div>
        ) : (
          dateGroupedTransactions.map((group) => (
            <div key={`m-group-${group.date}`} className="space-y-2">
              <div
                data-testid="mobile-tx-date-group-header"
                className="px-2 py-1 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-zinc-300 bg-slate-100/90 dark:bg-zinc-900/80 rounded-md"
              >
                <span>{group.label}</span>
                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 tabular-nums">
                  {group.items.length} tx
                </span>
              </div>
              {group.items.map((tx) => {
                const dupPair = duplicatePairByTxId.get(tx.id);
                const linkedProperty = tx.propertyId
                  ? properties.find((p) => p.id === tx.propertyId)
                  : undefined;
                const txDateMonth = (tx.date || '').slice(0, 7);
                const hasBudgetOverride = Boolean(tx.budgetMonth && tx.budgetMonth !== txDateMonth);

                return (
                  <div
                    key={`m-${tx.id}`}
                    data-testid={dupPair ? 'mobile-duplicate-transaction-card' : 'mobile-transaction-card'}
                    className={`rounded-lg border p-3.5 space-y-2.5 transition-colors ${
                      dupPair
                        ? 'bg-amber-50/75 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800/70'
                        : 'bg-white dark:bg-zinc-950 border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-slate-900 dark:text-zinc-100 truncate">
                          {tx.cleanMerchant}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-zinc-400 min-w-0 mt-0.5">
                          <span>{tx.date}</span>
                          <span>•</span>
                          {(() => {
                            const acc = accounts.find((a) => a.id === tx.accountId);
                            return (
                              <InstitutionLogo
                                institutionId={acc?.institutionId}
                                institutionName={acc?.institution}
                                accountName={acc?.name || tx.accountName}
                                accountType={acc?.type}
                                accountSubtype={acc?.subtype}
                                size={14}
                              />
                            );
                          })()}
                          <span className="truncate">{tx.accountName}</span>
                        </div>
                      </div>
                      <div
                        className={`text-sm font-bold tabular-nums shrink-0 ${(() => {
                          const kind = resolveTransactionKind(tx, accounts);
                          if (kind === 'cc_payment') return 'text-indigo-600 dark:text-indigo-400';
                          if (kind === 'transfer_in') return 'text-teal-600 dark:text-teal-400';
                          if (kind === 'transfer_out') return 'text-amber-600 dark:text-amber-400';
                          if (kind === 'refund') {
                            const isCcRefund =
                              isCreditCardAccountLike(accounts.find((a) => a.id === tx.accountId)) ||
                              /refund/i.test(tx.reimbursementNote || '');
                            return isCcRefund
                              ? 'text-[#00A86B] dark:text-[#10B981]'
                              : 'text-sky-600 dark:text-sky-400';
                          }
                          return kind === 'income'
                            ? 'text-[#00A86B] dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-rose-400';
                        })()}`}
                      >
                        {(() => {
                          const kind = resolveTransactionKind(tx, accounts);
                          if (kind === 'transfer_in') return '+';
                          if (kind === 'transfer_out') return '-';
                          if (kind === 'cc_payment') return tx.type === 'expense' ? '-' : '';
                          return tx.type === 'income' ? '+' : '-';
                        })()}
                        {formatCurrency(tx.amount)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 font-medium">
                        {tx.category}
                      </span>
                      {tx.isReimbursement &&
                        (() => {
                          const linkedAcc = accounts.find((a) => a.id === tx.accountId);
                          const isCcRefund =
                            isCreditCardAccountLike(linkedAcc) ||
                            /refund/i.test(tx.reimbursementNote || '');
                          return (
                            <span
                              className={`px-2 py-0.5 rounded font-semibold ${
                                isCcRefund
                                  ? 'bg-emerald-100 dark:bg-emerald-950/80 text-[#00A86B] dark:text-[#10B981]'
                                  : 'bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300'
                              }`}
                            >
                              {isCcRefund ? 'Refund / Credit' : 'Payback'}
                            </span>
                          );
                        })()}
                      {(() => {
                        const kind = resolveTransactionKind(tx, accounts);
                        const linkedFund = tx.dedicatedFundId
                          ? dedicatedFunds.find((f) => f.id === tx.dedicatedFundId)
                          : undefined;
                        const contributionTargetName =
                          tx.contributionTargetType === 'goal' && tx.contributionTargetId
                            ? goals.find((g) => g.id === tx.contributionTargetId)?.name
                            : tx.contributionTargetType === 'investment' &&
                                tx.contributionTargetId
                              ? accounts.find((a) => a.id === tx.contributionTargetId)?.name
                              : undefined;
                        const txAcc = accounts.find((a) => a.id === tx.accountId);
                        const contributionDir =
                          tx.contributionDirection ||
                          resolveDefaultContributionDirection(txAcc, kind);
                        return (
                          <>
                            {kind === 'cc_payment' && (
                              <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-semibold">
                                CC Payment
                              </span>
                            )}
                            {kind === 'transfer_in' && (
                              <span className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 font-semibold">
                                ↙ Transfer In
                              </span>
                            )}
                            {kind === 'transfer_out' && (
                              <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 font-semibold">
                                ↗ Transfer Out
                              </span>
                            )}
                            {linkedFund && (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-[#00A86B] dark:text-[#10B981] font-medium truncate max-w-[140px]">
                                Fund: {linkedFund.name}
                              </span>
                            )}
                            {contributionTargetName && (
                              <span
                                className={`px-2 py-0.5 rounded font-semibold truncate max-w-[145px] ${
                                  contributionDir === 'withdrawal'
                                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/60 dark:text-[#10B981]'
                                }`}
                              >
                                {contributionDir === 'withdrawal' ? '↙ -' : '↗ +'}
                                {contributionTargetName}
                              </span>
                            )}
                          </>
                        );
                      })()}
                      {hasBudgetOverride && tx.budgetMonth && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-medium">
                          Budgeted: {formatYearMonthShort(tx.budgetMonth)}
                        </span>
                      )}
                      {linkedProperty && (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-medium">
                          {linkedProperty.name}
                        </span>
                      )}
                      {(() => {
                        const matchedSub = findMatchingSubscriptionForTransaction(tx, subscriptions);
                        const showSubBadge =
                          tx.isSubscription === true ||
                          (tx.isSubscription !== false && Boolean(matchedSub));
                        return showSubBadge ? (
                          <span
                            data-testid="mobile-tx-subscription-badge"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-semibold border border-teal-200/70 dark:border-teal-800/60"
                          >
                            <Repeat className="w-2.5 h-2.5 shrink-0" />
                            <span>Subscription</span>
                          </span>
                        ) : null;
                      })()}
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-zinc-800/80">
                      <button
                        type="button"
                        data-testid="mobile-edit-transaction-btn"
                        onClick={() => openDetailModal(tx)}
                        title="Edit transaction"
                        aria-label={`Edit transaction ${tx.cleanMerchant}`}
                        className="inline-flex items-center justify-center gap-1 px-2.5 h-8 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-900 hover:text-[#00A86B] rounded-md transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        data-tx-action-menu-trigger="true"
                        data-testid="mobile-more-actions-btn"
                        aria-label={`More actions for ${tx.cleanMerchant}`}
                        aria-haspopup="menu"
                        aria-expanded={openActionMenu?.tx.id === tx.id}
                        title="More actions"
                        onClick={(e) => openRowActionMenu(e, tx)}
                        className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors cursor-pointer ${
                          openActionMenu?.tx.id === tx.id
                            ? 'bg-slate-200 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100'
                            : 'bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Split Transaction Modal */}
      {splitTarget && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="split-modal-title"
        >
          <div className="modal-scale-fade-enter bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3
                  id="split-modal-title"
                  className="text-base font-bold text-slate-900 dark:text-zinc-100"
                >
                  Split Transaction · {splitTarget.cleanMerchant}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Original total: {formatCurrency(splitTarget.amount)} on {splitTarget.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSplitTarget(null)}
                aria-label="Close split modal"
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {splitRows.map((row, idx) => (
                <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6">
                    <select
                      aria-label={`Split item ${idx + 1} category`}
                      value={row.category}
                      onChange={(e) => {
                        const updated = [...splitRows];
                        updated[idx] = { ...row, category: e.target.value };
                        setSplitRows(updated);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-4">
                    <input
                      type="number"
                      step="0.01"
                      aria-label={`Split item ${idx + 1} amount`}
                      value={row.amount}
                      onChange={(e) => {
                        const updated = [...splitRows];
                        updated[idx] = { ...row, amount: parseFloat(e.target.value) || 0 };
                        setSplitRows(updated);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs text-right bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100 tabular-nums"
                    />
                  </div>
                  <div className="col-span-2 text-right">
                    {splitRows.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setSplitRows(splitRows.filter((_, i) => i !== idx))}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() =>
                  setSplitRows([
                    ...splitRows,
                    {
                      id: `sp-${Date.now()}`,
                      category: categories[0] || 'Shopping',
                      amount: 0,
                    },
                  ])
                }
                className="text-xs font-semibold text-[#00A86B] dark:text-[#00FF88] hover:underline"
              >
                + Add Split Line
              </button>
              <div className="text-xs text-slate-600 dark:text-zinc-300 tabular-nums">
                Split Total:{' '}
                <span className="font-bold">
                  {formatCurrency(splitRows.reduce((s, r) => s + (Number(r.amount) || 0), 0))}
                </span>{' '}
                / {formatCurrency(splitTarget.amount)}
              </div>
            </div>

            {splitError && (
              <div className="text-xs text-red-600 dark:text-[#FF3355] font-medium">
                {splitError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setSplitTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-zinc-400 hover:text-slate-900"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSplit}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md"
              >
                Save Split Transaction
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Manual Transaction Modal */}
      {showAddModal && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-tx-modal-title"
        >
          <form
            onSubmit={handleAddManualTransaction}
            className="modal-scale-fade-enter bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg max-w-md w-full p-5 sm:p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3
                id="add-tx-modal-title"
                className="text-base font-bold text-slate-900 dark:text-zinc-100"
              >
                Add Transaction
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close add transaction modal"
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={newTxDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    const prevDateMonth = (newTxDate || '').slice(0, 7);
                    const nextDateMonth = (nextDate || '').slice(0, 7);
                    setNewTxDate(nextDate);
                    if (
                      nextDateMonth &&
                      (!newTxBudgetMonth || newTxBudgetMonth === prevDateMonth)
                    ) {
                      setNewTxBudgetMonth(nextDateMonth);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Type
                </label>
                <select
                  data-testid="add-tx-type-select"
                  value={newTxKind}
                  onChange={(e) => {
                    const val = e.target.value as DetailedTransactionKind;
                    setNewTxKind(val);
                    if (val === 'refund') {
                      setNewTxType('income');
                      setNewTxIsReimbursement(true);
                      if (
                        normalizeCategoryKey(newTxCategory) === 'transfer' ||
                        getBudgetCategoryMeta(newTxCategory).kind === 'income'
                      ) {
                        setNewTxCategory(expenseCategories[0] || 'Shopping');
                      }
                    } else if (
                      val === 'cc_payment' ||
                      val === 'transfer_in' ||
                      val === 'transfer_out'
                    ) {
                      setNewTxType(val === 'transfer_in' ? 'income' : 'expense');
                      setNewTxIsReimbursement(false);
                      setNewTxCategory('Transfer');
                    } else if (val === 'expense') {
                      setNewTxType('expense');
                      setNewTxIsReimbursement(false);
                      if (
                        normalizeCategoryKey(newTxCategory) === 'transfer' ||
                        ['Income', 'Rental Income', 'Paychecks', 'Other Income'].includes(newTxCategory)
                      ) {
                        setNewTxCategory('Dining Out');
                      }
                    } else {
                      setNewTxType('income');
                      setNewTxIsReimbursement(false);
                      if (!['Income', 'Rental Income', 'Paychecks', 'Other Income'].includes(newTxCategory)) {
                        setNewTxCategory('Income');
                      }
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                >
                  <option value="expense">Expense</option>
                  <option value="refund">Refund / Credit (Offsets Category)</option>
                  <option value="income">Income</option>
                  <option value="cc_payment">CC Payment</option>
                  <option value="transfer_in">Transfer In</option>
                  <option value="transfer_out">Transfer Out</option>
                </select>
              </div>
            </div>

            {newTxType === 'income' && normalizeCategoryKey(newTxCategory) !== 'transfer' && (
              <div className="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 space-y-2">
                <label className="flex items-start gap-2 text-xs font-semibold text-sky-900 dark:text-sky-200 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="add-tx-reimbursement-checkbox"
                    checked={newTxIsReimbursement}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setNewTxIsReimbursement(checked);
                      if (checked && getBudgetCategoryMeta(newTxCategory).kind === 'income') {
                        setNewTxCategory(expenseCategories[0] || 'Dining Out');
                      } else if (!checked && getBudgetCategoryMeta(newTxCategory).kind !== 'income') {
                        setNewTxCategory('Income');
                      }
                    }}
                    className="mt-0.5 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                  />
                  <span>
                    Refund / Credit or Reimbursement / Payback
                    <span className="block text-[11px] font-normal text-sky-700 dark:text-sky-300">
                      Credits back an expense budget without counting as earned Monthly Income.
                    </span>
                  </span>
                </label>

                {newTxIsReimbursement && (
                  <div>
                    <label className="block text-[11px] font-medium text-sky-900 dark:text-sky-200 mb-1">
                      Note / Source (Optional)
                    </label>
                    <input
                      type="text"
                      value={newTxReimbursementNote}
                      onChange={(e) => setNewTxReimbursementNote(e.target.value)}
                      placeholder="e.g. Amazon return or Mom - phone share"
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-sky-200 dark:border-sky-800 rounded text-slate-900 dark:text-zinc-100"
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Clean Merchant Name
              </label>
              <input
                type="text"
                value={newTxMerchant}
                onChange={(e) => setNewTxMerchant(e.target.value)}
                placeholder="e.g. Blue Bottle Coffee"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  {newTxIsReimbursement ? 'Expense Category to Credit Back' : 'Category'}
                </label>
                <select
                  value={newTxCategory}
                  onChange={(e) => setNewTxCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                >
                  {(newTxIsReimbursement ? expenseCategories : categories).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Amount ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={newTxAmount}
                  onChange={(e) => setNewTxAmount(e.target.value)}
                  placeholder="24.50"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100 tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Account
                </label>
                <select
                  value={newTxAccountId}
                  onChange={(e) => setNewTxAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Property (Optional)
                </label>
                <select
                  aria-label="Property (Optional)"
                  value={newTxPropertyId}
                  onChange={(e) => setNewTxPropertyId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                >
                  <option value="">None</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(newTxKind === 'transfer_in' ||
              newTxKind === 'transfer_out' ||
              Boolean(newTxContributionKey)) && (
              <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                <label className="block text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Link to Goal / Investment
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Link to Goal or Investment"
                    data-testid="add-tx-contribution-target-select"
                    value={newTxContributionKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewTxContributionKey(val);
                      if (val) {
                        const acc = accounts.find((a) => a.id === newTxAccountId);
                        setNewTxContributionDirection(
                          resolveDefaultContributionDirection(acc, newTxKind)
                        );
                      }
                    }}
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded text-slate-900 dark:text-zinc-100"
                  >
                    <option value="">None (Unlinked Transfer)</option>
                    {goals.length > 0 && (
                      <optgroup label="Savings Goals">
                        {goals.map((g) => (
                          <option key={g.id} value={`goal:${g.id}`}>
                            {g.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {accounts.some((a) => a.type === 'investment') && (
                      <optgroup label="Investment Accounts">
                        {accounts
                          .filter((a) => a.type === 'investment')
                          .map((a) => (
                            <option key={a.id} value={`investment:${a.id}`}>
                              {a.name}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                  {newTxContributionKey && (
                    <div className="inline-flex rounded-md border border-slate-200 dark:border-zinc-700 overflow-hidden text-[11px] font-bold">
                      <button
                        type="button"
                        data-testid="add-tx-dir-contribution-btn"
                        onClick={() => setNewTxContributionDirection('contribution')}
                        className={`px-2.5 py-1 cursor-pointer ${
                          newTxContributionDirection === 'contribution'
                            ? 'bg-[#00A86B] text-white'
                            : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300'
                        }`}
                      >
                        + Contribution
                      </button>
                      <button
                        type="button"
                        data-testid="add-tx-dir-withdrawal-btn"
                        onClick={() => setNewTxContributionDirection('withdrawal')}
                        className={`px-2.5 py-1 cursor-pointer ${
                          newTxContributionDirection === 'withdrawal'
                            ? 'bg-amber-600 text-white'
                            : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300'
                        }`}
                      >
                        − Withdrawal
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {dedicatedFunds.filter((f) => !f.isArchived).length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Dedicated Fund (Optional)
                </label>
                <select
                  aria-label="Dedicated Fund (Optional)"
                  data-testid="add-tx-dedicated-fund-select"
                  value={newTxFundId}
                  onChange={(e) => setNewTxFundId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                >
                  <option value="">None (General Budget)</option>
                  {dedicatedFunds
                    .filter((f) => !f.isArchived)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  {newTxIsReimbursement ? 'Apply to Budget Month' : 'Budget Month (Optional)'}
                </label>
                <div className="flex items-center gap-1.5">
                  {newTxIsReimbursement ? (
                    <button
                      type="button"
                      data-testid="add-tx-prev-month-btn"
                      onClick={() =>
                        setNewTxBudgetMonth(shiftYearMonth((newTxDate || '').slice(0, 7), -1))
                      }
                      className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Previous Month
                    </button>
                  ) : (
                    newTxType === 'expense' && (
                      <button
                        type="button"
                        onClick={() =>
                          setNewTxBudgetMonth(shiftYearMonth((newTxDate || '').slice(0, 7), 1))
                        }
                        className="text-[11px] font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                      >
                        Next Month
                      </button>
                    )
                  )}
                  {newTxBudgetMonth && newTxBudgetMonth !== (newTxDate || '').slice(0, 7) && (
                    <button
                      type="button"
                      onClick={() => setNewTxBudgetMonth('')}
                      className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                type="month"
                aria-label="Budget Month"
                value={newTxBudgetMonth || (newTxDate || '').slice(0, 7)}
                onChange={(e) => setNewTxBudgetMonth(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
              />
            </div>

            {newTxType === 'expense' && normalizeCategoryKey(newTxCategory) !== 'transfer' && (
              <div className="p-3 rounded-lg bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-800/60 space-y-2.5">
                <label className="flex items-start gap-2 text-xs font-semibold text-teal-900 dark:text-teal-200 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="add-tx-subscription-checkbox"
                    checked={newTxIsSubscription}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setNewTxIsSubscription(checked);
                      if (checked && !newTxSubDateManual) {
                        setNewTxSubNextDate(advanceRenewalDate(newTxDate, newTxSubCycle));
                      }
                    }}
                    className="mt-0.5 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                  />
                  <span>
                    Mark as Subscription (auto-add to Subscriptions tab)
                  </span>
                </label>

                {newTxIsSubscription && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-teal-900 dark:text-teal-200 mb-1">
                        Billing Cycle
                      </label>
                      <select
                        data-testid="add-tx-sub-cycle-select"
                        value={newTxSubCycle}
                        onChange={(e) => {
                          const nextCycle = e.target.value as SubscriptionBillingCycle;
                          setNewTxSubCycle(nextCycle);
                          if (!newTxSubDateManual) {
                            setNewTxSubNextDate(advanceRenewalDate(newTxDate, nextCycle));
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-teal-200 dark:border-teal-800 rounded text-slate-900 dark:text-zinc-100"
                      >
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly</option>
                        <option value="annual">Annual</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-teal-900 dark:text-teal-200 mb-1">
                        Next Renewal Date
                      </label>
                      <input
                        type="date"
                        data-testid="add-tx-sub-next-date-input"
                        value={newTxSubNextDate}
                        onChange={(e) => {
                          setNewTxSubNextDate(e.target.value);
                          setNewTxSubDateManual(true);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-teal-200 dark:border-teal-800 rounded text-slate-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {newTxError && (
              <div className="text-xs text-red-600 dark:text-[#FF3355] font-medium">
                {newTxError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-zinc-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md cursor-pointer"
              >
                Save Transaction
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transaction Details & Edit Modal (with Property Tagging, Budget Month & Reimbursement) */}
      {detailTarget && (
        <div
          data-testid="transaction-detail-modal"
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-tx-modal-title"
        >
          <form
            onSubmit={handleSaveDetailModal}
            className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-md w-full p-5 sm:p-6 space-y-4 my-8 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3
                id="detail-tx-modal-title"
                className="text-base font-bold text-[#0F172A] dark:text-slate-100"
              >
                Transaction Details
              </h3>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                aria-label="Close transaction details modal"
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  data-testid="edit-transaction-date-input"
                  value={detailDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    const prevDateMonth = (detailDate || '').slice(0, 7);
                    const nextDateMonth = (nextDate || '').slice(0, 7);
                    setDetailDate(nextDate);
                    if (
                      nextDateMonth &&
                      (!detailBudgetMonth || detailBudgetMonth === prevDateMonth)
                    ) {
                      setDetailBudgetMonth(nextDateMonth);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Type
                </label>
                <select
                  data-testid="edit-transaction-type-select"
                  value={detailTransactionKind}
                  onChange={(e) => {
                    const val = e.target.value as DetailedTransactionKind;
                    setDetailTransactionKind(val);
                    if (val === 'refund') {
                      setDetailType('income');
                      setDetailIsReimbursement(true);
                      if (
                        normalizeCategoryKey(detailCategory) === 'transfer' ||
                        getBudgetCategoryMeta(detailCategory).kind === 'income'
                      ) {
                        setDetailCategory(expenseCategories[0] || 'Shopping');
                      }
                    } else if (
                      val === 'cc_payment' ||
                      val === 'transfer_in' ||
                      val === 'transfer_out'
                    ) {
                      setDetailType(val === 'transfer_in' ? 'income' : 'expense');
                      setDetailIsReimbursement(false);
                      setDetailCategory('Transfer');
                    } else if (val === 'expense') {
                      setDetailType('expense');
                      setDetailIsReimbursement(false);
                      if (
                        normalizeCategoryKey(detailCategory) === 'transfer' ||
                        getBudgetCategoryMeta(detailCategory).kind === 'income'
                      ) {
                        setDetailCategory(expenseCategories[0] || 'Dining Out');
                      }
                    } else {
                      setDetailType('income');
                      setDetailIsReimbursement(false);
                      if (
                        normalizeCategoryKey(detailCategory) === 'transfer' ||
                        getBudgetCategoryMeta(detailCategory).kind !== 'income'
                      ) {
                        setDetailCategory('Income');
                      }
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                >
                  <option value="expense">Expense</option>
                  <option value="refund">Refund / Credit (Offsets Category)</option>
                  <option value="income">Income</option>
                  <option value="cc_payment">CC Payment</option>
                  <option value="transfer_in">Transfer In</option>
                  <option value="transfer_out">Transfer Out</option>
                </select>
              </div>
            </div>

            {detailType === 'income' && normalizeCategoryKey(detailCategory) !== 'transfer' && (
              <div className="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 space-y-2">
                <label className="flex items-start gap-2 text-xs font-semibold text-sky-900 dark:text-sky-200 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="detail-tx-reimbursement-checkbox"
                    checked={detailIsReimbursement}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setDetailIsReimbursement(checked);
                      if (checked && getBudgetCategoryMeta(detailCategory).kind === 'income') {
                        setDetailCategory(expenseCategories[0] || 'Dining Out');
                      }
                    }}
                    className="mt-0.5 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                  />
                  <span>
                    Refund / Credit or Reimbursement / Payback
                    <span className="block text-[11px] font-normal text-sky-700 dark:text-sky-300">
                      Credits back an expense category without inflating Monthly Income.
                    </span>
                  </span>
                </label>

                {detailIsReimbursement && (
                  <div>
                    <label className="block text-[11px] font-medium text-sky-900 dark:text-sky-200 mb-1">
                      Note / Source (Optional)
                    </label>
                    <input
                      type="text"
                      value={detailReimbursementNote}
                      onChange={(e) => setDetailReimbursementNote(e.target.value)}
                      placeholder="e.g. Amazon return or Mom - phone share"
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B111E] border border-sky-200 dark:border-sky-800 rounded text-[#0F172A] dark:text-slate-100"
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Clean Merchant Name
              </label>
              <input
                type="text"
                value={detailMerchant}
                onChange={(e) => setDetailMerchant(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Raw Bank Description / Note
              </label>
              <input
                type="text"
                value={detailRaw}
                onChange={(e) => setDetailRaw(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {detailIsReimbursement ? 'Category to Credit Back' : 'Category'}
                </label>
                <select
                  value={detailCategory}
                  onChange={(e) => setDetailCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                >
                  {!(detailIsReimbursement ? expenseCategories : categories).includes(detailCategory) && (
                    <option value={detailCategory}>{detailCategory}</option>
                  )}
                  {(detailIsReimbursement ? expenseCategories : categories).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Amount ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={detailAmount}
                  onChange={(e) => setDetailAmount(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100 tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Account
                </label>
                <select
                  value={detailAccountId}
                  onChange={(e) => setDetailAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Property (Optional)
                </label>
                <select
                  aria-label="Tag transaction to property"
                  value={detailPropertyId}
                  onChange={(e) => setDetailPropertyId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                >
                  <option value="">None</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(detailTransactionKind === 'transfer_in' ||
              detailTransactionKind === 'transfer_out' ||
              Boolean(detailContributionKey)) && (
              <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                <label className="block text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Link to Goal / Investment
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Link to Goal or Investment"
                    data-testid="edit-tx-contribution-target-select"
                    value={detailContributionKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDetailContributionKey(val);
                      if (val) {
                        const acc = accounts.find((a) => a.id === detailAccountId);
                        setDetailContributionDirection(
                          resolveDefaultContributionDirection(acc, detailTransactionKind)
                        );
                      }
                    }}
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                  >
                    <option value="">None (Unlinked Transfer)</option>
                    {goals.length > 0 && (
                      <optgroup label="Savings Goals">
                        {goals.map((g) => (
                          <option key={g.id} value={`goal:${g.id}`}>
                            {g.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {accounts.some((a) => a.type === 'investment') && (
                      <optgroup label="Investment Accounts">
                        {accounts
                          .filter((a) => a.type === 'investment')
                          .map((a) => (
                            <option key={a.id} value={`investment:${a.id}`}>
                              {a.name}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                  {detailContributionKey && (
                    <div className="inline-flex rounded-md border border-[#E2E8F0] dark:border-[#1E293B] overflow-hidden text-[11px] font-bold">
                      <button
                        type="button"
                        data-testid="edit-tx-dir-contribution-btn"
                        onClick={() => setDetailContributionDirection('contribution')}
                        className={`px-2.5 py-1 cursor-pointer ${
                          detailContributionDirection === 'contribution'
                            ? 'bg-[#00A86B] text-white'
                            : 'bg-white dark:bg-[#0B111E] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        + Contribution
                      </button>
                      <button
                        type="button"
                        data-testid="edit-tx-dir-withdrawal-btn"
                        onClick={() => setDetailContributionDirection('withdrawal')}
                        className={`px-2.5 py-1 cursor-pointer ${
                          detailContributionDirection === 'withdrawal'
                            ? 'bg-amber-600 text-white'
                            : 'bg-white dark:bg-[#0B111E] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        − Withdrawal
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {dedicatedFunds.filter((f) => !f.isArchived || f.id === detailFundId).length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Dedicated Fund (Optional)
                </label>
                <select
                  aria-label="Tag transaction to dedicated fund"
                  data-testid="edit-tx-dedicated-fund-select"
                  value={detailFundId}
                  onChange={(e) => setDetailFundId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                >
                  <option value="">None (General Budget)</option>
                  {dedicatedFunds
                    .filter((f) => !f.isArchived || f.id === detailFundId)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {detailIsReimbursement ? 'Apply to Budget Month' : 'Budget Month (Optional)'}
                </label>
                <div className="flex items-center gap-2">
                  {detailIsReimbursement ? (
                    <button
                      type="button"
                      data-testid="detail-tx-prev-month-btn"
                      onClick={() =>
                        setDetailBudgetMonth(shiftYearMonth((detailDate || '').slice(0, 7), -1))
                      }
                      className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Previous Month
                    </button>
                  ) : (
                    detailType === 'expense' && (
                      <button
                        type="button"
                        data-testid="detail-tx-next-month-btn"
                        onClick={() =>
                          setDetailBudgetMonth(shiftYearMonth((detailDate || '').slice(0, 7), 1))
                        }
                        className="text-[11px] font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                      >
                        Next Month
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailBudgetMonth((detailDate || '').slice(0, 7))}
                    className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                  >
                    Tx Month
                  </button>
                </div>
              </div>
              <input
                type="month"
                aria-label="Edit Budget Month"
                value={detailBudgetMonth || (detailDate || '').slice(0, 7)}
                onChange={(e) => setDetailBudgetMonth(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
              />
            </div>

            {(detailType === 'expense' || detailIsSubscription) &&
              normalizeCategoryKey(detailCategory) !== 'transfer' && (
                <div className="p-3 rounded-lg bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-800/60 space-y-2.5">
                  <label className="flex items-start gap-2 text-xs font-semibold text-teal-900 dark:text-teal-200 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="detail-tx-subscription-checkbox"
                      checked={detailIsSubscription}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setDetailIsSubscription(checked);
                        if (checked && !detailSubDateManual) {
                          setDetailSubNextDate(
                            advanceRenewalDate(detailDate || detailTarget.date, detailSubCycle)
                          );
                        }
                      }}
                      className="mt-0.5 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                    />
                    <span>
                      Mark as Subscription (auto-add to Subscriptions tab)
                    </span>
                  </label>

                  {detailIsSubscription && (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <div>
                        <label className="block text-[11px] font-medium text-teal-900 dark:text-teal-200 mb-1">
                          Billing Cycle
                        </label>
                        <select
                          data-testid="detail-tx-sub-cycle-select"
                          value={detailSubCycle}
                          onChange={(e) => {
                            const nextCycle = e.target.value as SubscriptionBillingCycle;
                            setDetailSubCycle(nextCycle);
                            if (!detailSubDateManual) {
                              setDetailSubNextDate(
                                advanceRenewalDate(detailDate || detailTarget.date, nextCycle)
                              );
                            }
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B111E] border border-teal-200 dark:border-teal-800 rounded text-[#0F172A] dark:text-slate-100"
                        >
                          <option value="monthly">Monthly</option>
                          <option value="quarterly">Quarterly</option>
                          <option value="annual">Annual</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-teal-900 dark:text-teal-200 mb-1">
                          Next Renewal Date
                        </label>
                        <input
                          type="date"
                          data-testid="detail-tx-sub-next-date-input"
                          value={detailSubNextDate}
                          onChange={(e) => {
                            setDetailSubNextDate(e.target.value);
                            setDetailSubDateManual(true);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B111E] border border-teal-200 dark:border-teal-800 rounded text-[#0F172A] dark:text-slate-100"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

            {detailError && (
              <div className="text-xs text-red-600 dark:text-[#EF4444] font-medium">
                {detailError}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-[#1E293B]">
              {onDeleteTransaction ? (
                <button
                  type="button"
                  data-testid="edit-modal-delete-tx-btn"
                  onClick={() => {
                    const target = detailTarget;
                    setDetailTarget(null);
                    if (target) setDeleteConfirmTarget(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDetailTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-transaction-detail-btn"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Side-by-Side Duplicate Transaction Review & Merge Modal */}
      {showDuplicateReviewModal && duplicatePairs.length > 0 && (
        <div
          data-testid="duplicate-review-modal"
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="duplicate-review-modal-title"
        >
          <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-slate-200 dark:border-[#1E293B] rounded-xl max-w-4xl w-full p-5 sm:p-6 space-y-5 my-8 shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-[#1E293B] pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/90 dark:text-[#F59E0B] border border-amber-300 dark:border-amber-700/70 mb-2">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{duplicatePairs.length} Potential Duplicate Pair(s)</span>
                </div>
                <h3
                  id="duplicate-review-modal-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100"
                >
                  Review &amp; Merge Potential Duplicate Transactions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Matched on same account, exact amount, date within ±1 day, and similar merchant description. Merging keeps one clean record and automatically recalculates Net Worth, Budget, and Trends.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {onMergeAllExactDuplicates && (
                  <button
                    type="button"
                    data-testid="merge-all-exact-duplicates-btn"
                    onClick={() => {
                      onMergeAllExactDuplicates();
                      setShowDuplicateReviewModal(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors cursor-pointer"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    <span>Merge All Exact Duplicates</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowDuplicateReviewModal(false)}
                  aria-label="Close duplicate review modal"
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="max-h-[62vh] overflow-y-auto space-y-4 pr-1">
              {[...duplicatePairs]
                .sort((a, b) =>
                  a.pairKey === focusedPairKey ? -1 : b.pairKey === focusedPairKey ? 1 : 0
                )
                .map((pair) => {
                  const chosenCategory =
                    pairCategoryOverrides[pair.pairKey] ?? pair.primary.category;
                  const chosenMerchant =
                    pairNotesOverrides[pair.pairKey] ?? pair.primary.cleanMerchant;

                  return (
                    <div
                      key={pair.pairKey}
                      data-testid="duplicate-pair-card"
                      className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-[#0B111E] p-4 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                          <span>{pair.primary.cleanMerchant}</span>
                          <span className="font-mono text-amber-700 dark:text-[#F59E0B]">
                            {formatCurrency(pair.primary.amount)}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-semibold text-[11px]">
                            {pair.daysApart === 0 ? 'Same Date' : '±1 Day Apart'}
                          </span>
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Account: <strong className="text-slate-700 dark:text-slate-200">{pair.primary.accountName}</strong>
                        </span>
                      </div>

                      {/* Side-by-side comparison */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-md border border-emerald-300/80 dark:border-emerald-800/60 bg-white dark:bg-[#111A2E] p-3 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 font-bold text-[#00A86B] dark:text-[#10B981]">
                              <Check className="w-3.5 h-3.5" />
                              Primary Transaction (Keep)
                            </span>
                            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {pair.primary.date}
                            </span>
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {pair.primary.cleanMerchant}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            Raw: {pair.primary.rawDescription}
                          </div>
                          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Category: {pair.primary.category}</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                              {formatCurrency(pair.primary.amount)}
                            </span>
                          </div>
                        </div>

                        <div className="rounded-md border border-amber-300/80 dark:border-amber-800/60 bg-white dark:bg-[#111A2E] p-3 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-[#F59E0B]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Duplicate Candidate (Merge / Remove)
                            </span>
                            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {pair.duplicate.date}
                            </span>
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {pair.duplicate.cleanMerchant}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            Raw: {pair.duplicate.rawDescription}
                          </div>
                          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Category: {pair.duplicate.category}</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                              {formatCurrency(pair.duplicate.amount)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Category & Merchant preservation controls + Merge / Keep Both actions */}
                      <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-amber-200/70 dark:border-slate-800">
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Preserve Category
                            <select
                              value={chosenCategory}
                              onChange={(e) =>
                                setPairCategoryOverrides((prev) => ({
                                  ...prev,
                                  [pair.pairKey]: e.target.value,
                                }))
                              }
                              className="mt-1 block px-2.5 py-1.5 text-xs bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                            >
                              {categories.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Clean Merchant / Note
                            <input
                              type="text"
                              value={chosenMerchant}
                              onChange={(e) =>
                                setPairNotesOverrides((prev) => ({
                                  ...prev,
                                  [pair.pairKey]: e.target.value,
                                }))
                              }
                              className="mt-1 block px-2.5 py-1.5 text-xs bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid="keep-both-btn"
                            onClick={() => {
                              const willBeEmpty = duplicatePairs.length <= 1;
                              onDismissDuplicatePair?.(pair.pairKey);
                              if (willBeEmpty) setShowDuplicateReviewModal(false);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                          >
                            Keep Both (Not a Duplicate)
                          </button>

                          <button
                            type="button"
                            data-testid="merge-into-one-btn"
                            onClick={() => {
                              const willBeEmpty = duplicatePairs.length <= 1;
                              onMergeDuplicatePair?.(pair.primary.id, pair.duplicate.id, {
                                category: chosenCategory,
                                cleanMerchant: chosenMerchant.trim() || pair.primary.cleanMerchant,
                              });
                              if (willBeEmpty) setShowDuplicateReviewModal(false);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors cursor-pointer"
                          >
                            <GitMerge className="w-3.5 h-3.5" />
                            <span>Merge into One</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Delete Transaction Confirmation Modal */}
      {deleteConfirmTarget && (
        <div
          data-testid="delete-transaction-confirm-modal"
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-tx-confirm-title"
        >
          <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-slate-200 dark:border-[#1E293B] rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3
                    id="delete-tx-confirm-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    Delete Transaction
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Delete this transaction? This will also update your account balance and budgets.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                aria-label="Close delete confirmation modal"
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {deleteConfirmTarget.cleanMerchant}
                </span>
                <span className="font-bold tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                  {deleteConfirmTarget.type === 'income' ? '+' : '-'}
                  {formatCurrency(deleteConfirmTarget.amount)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {deleteConfirmTarget.date} • {deleteConfirmTarget.category} • {deleteConfirmTarget.accountName}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-delete-tx-btn"
                onClick={() => {
                  const txId = deleteConfirmTarget.id;
                  onDeleteTransaction?.(txId);
                  setSelectedIds((prev) => prev.filter((id) => id !== txId));
                  setDeleteConfirmTarget(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md transition-colors cursor-pointer"
              >
                Delete Transaction
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Selected Transactions Confirmation Modal */}
      {showBulkDeleteConfirm && selectedIds.length > 0 && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          data-testid="bulk-delete-tx-confirm-modal"
        >
          <div className="modal-scale-fade-enter bg-white dark:bg-zinc-950 border border-rose-200 dark:border-rose-900/60 rounded-lg max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                    Delete {selectedIds.length} Selected{' '}
                    {selectedIds.length === 1 ? 'Transaction' : 'Transactions'}?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Account balances and budgets will immediately recalculate.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkDeleteConfirm(false)}
                aria-label="Close bulk delete confirmation"
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowBulkDeleteConfirm(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-bulk-delete-tx-btn"
                onClick={() => {
                  onBulkDeleteTransactions?.(selectedIds);
                  setSelectedIds([]);
                  setShowBulkDeleteConfirm(false);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md transition-colors cursor-pointer"
              >
                Delete {selectedIds.length} Transactions
              </button>
            </div>
          </div>
        </div>
      )}
      {openActionMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const tx = openActionMenu.tx;
            const isTransfer = normalizeCategoryKey(tx.category) === 'transfer';
            const txDateMonth = (tx.date || '').slice(0, 7);
            const hasBudgetOverride = Boolean(tx.budgetMonth && tx.budgetMonth !== txDateMonth);
            const ruleActive = hasRuleForMerchant(tx.cleanMerchant, tx.category);
            const matchedSub = findMatchingSubscriptionForTransaction(tx, subscriptions);
            const isTrackedSub =
              tx.isSubscription === true ||
              (tx.isSubscription !== false && Boolean(matchedSub));

            return (
              <div
                ref={actionMenuRef}
                role="menu"
                aria-label={`Actions for ${tx.cleanMerchant}`}
                data-testid="tx-actions-popover"
                style={{
                  position: 'fixed',
                  top: openActionMenu.top,
                  bottom: openActionMenu.bottom,
                  right: openActionMenu.right,
                  zIndex: 80,
                }}
                className="w-60 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl py-1.5 text-xs"
              >
                {tx.type === 'expense' && !isTransfer && (
                  <>
                    {hasBudgetOverride ? (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="reset-budget-month-btn"
                        onClick={() => {
                          onUpdateTransaction({ ...tx, budgetMonth: undefined });
                          setOpenActionMenu(null);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>Reset to Transaction Month</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="roll-next-month-btn"
                        onClick={() => {
                          onUpdateTransaction({
                            ...tx,
                            budgetMonth: shiftYearMonth(txDateMonth, 1),
                          });
                          setOpenActionMenu(null);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        <span>Roll to Next Month</span>
                      </button>
                    )}

                    {isTrackedSub ? (
                      <>
                        {onViewSubscription && (
                          <button
                            type="button"
                            role="menuitem"
                            data-testid="view-subscription-btn"
                            onClick={() => {
                              onViewSubscription(matchedSub);
                              setOpenActionMenu(null);
                            }}
                            className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
                          >
                            <Repeat className="w-3.5 h-3.5 shrink-0" />
                            <span>View in Subscriptions</span>
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="remove-subscription-tag-btn"
                          onClick={() => {
                            if (onUntrackSubscription) {
                              onUntrackSubscription(tx);
                            } else {
                              onUpdateTransaction({
                                ...tx,
                                isSubscription: false,
                                subscriptionId: undefined,
                              });
                            }
                            setOpenActionMenu(null);
                          }}
                          className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                          <span>Remove Subscription Tag</span>
                        </button>
                      </>
                    ) : (
                      onTrackAsSubscription && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="track-subscription-btn"
                          onClick={() => {
                            onTrackAsSubscription(tx);
                            setOpenActionMenu(null);
                          }}
                          className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          <Repeat className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                          <span>Track as Subscription</span>
                        </button>
                      )
                    )}
                  </>
                )}

                {tx.type === 'income' && !isTransfer && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="mark-reimbursement-btn"
                      onClick={() => {
                        if (tx.isReimbursement) {
                          onUpdateTransaction({
                            ...tx,
                            isReimbursement: false,
                            reimbursementNote: undefined,
                          });
                        } else {
                          openDetailModal(tx, { presetReimbursement: true });
                        }
                        setOpenActionMenu(null);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {tx.isReimbursement ? 'Unmark Payback' : 'Mark as Payback / Reimbursement'}
                      </span>
                    </button>
                    {!tx.isReimbursement && onCreateDedicatedFundFromTransaction && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="create-dedicated-fund-from-tx-btn"
                        onClick={() => {
                          onCreateDedicatedFundFromTransaction(tx);
                          setOpenActionMenu(null);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-[#00A86B] dark:text-[#10B981] hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer font-medium"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Create Dedicated Fund</span>
                      </button>
                    )}
                  </>
                )}

                {(resolveTransactionKind(tx, accounts) === 'transfer_in' ||
                  resolveTransactionKind(tx, accounts) === 'transfer_out' ||
                  Boolean(tx.contributionTargetId)) && (
                  <div className="px-3 py-1.5 border-y border-slate-100 dark:border-zinc-800/80 my-1 space-y-1.5">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Link to Goal / Investment
                    </label>
                    <select
                      aria-label="Link to Goal or Investment"
                      data-testid="tx-menu-contribution-target-select"
                      value={
                        tx.contributionTargetType && tx.contributionTargetId
                          ? `${tx.contributionTargetType}:${tx.contributionTargetId}`
                          : ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          onUpdateTransaction({
                            ...tx,
                            contributionTargetType: undefined,
                            contributionTargetId: undefined,
                            contributionDirection: undefined,
                          });
                        } else {
                          const [tType, tId] = val.split(':') as ['goal' | 'investment', string];
                          const acc = accounts.find((a) => a.id === tx.accountId);
                          const dir =
                            tx.contributionDirection ||
                            resolveDefaultContributionDirection(
                              acc,
                              resolveTransactionKind(tx, accounts)
                            );
                          onUpdateTransaction({
                            ...tx,
                            contributionTargetType: tType,
                            contributionTargetId: tId,
                            contributionDirection: dir,
                          });
                        }
                        setOpenActionMenu(null);
                      }}
                      className="w-full px-2 py-1 text-[11px] bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded text-slate-800 dark:text-zinc-100"
                    >
                      <option value="">None (Unlinked)</option>
                      {goals.length > 0 && (
                        <optgroup label="Savings Goals">
                          {goals.map((g) => (
                            <option key={g.id} value={`goal:${g.id}`}>
                              {g.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {accounts.some((a) => a.type === 'investment') && (
                        <optgroup label="Investment Accounts">
                          {accounts
                            .filter((a) => a.type === 'investment')
                            .map((a) => (
                              <option key={a.id} value={`investment:${a.id}`}>
                                {a.name}
                              </option>
                            ))}
                        </optgroup>
                      )}
                    </select>
                    {tx.contributionTargetId && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="tx-menu-unlink-contribution-btn"
                        onClick={() => {
                          onUpdateTransaction({
                            ...tx,
                            contributionTargetType: undefined,
                            contributionTargetId: undefined,
                            contributionDirection: undefined,
                          });
                          setOpenActionMenu(null);
                        }}
                        className="w-full px-2 py-1 text-left text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded cursor-pointer"
                      >
                        Unlink Contribution
                      </button>
                    )}
                  </div>
                )}

                {dedicatedFunds.filter((f) => !f.isArchived).length > 0 &&
                  !isTransfer && (
                    <div className="px-3 py-1.5 border-y border-slate-100 dark:border-zinc-800/80 my-1">
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Dedicated Fund
                      </label>
                      <select
                        aria-label="Assign to Dedicated Fund"
                        data-testid="tx-menu-assign-fund-select"
                        value={tx.dedicatedFundId || ''}
                        onChange={(e) => {
                          const nextFundId = e.target.value || undefined;
                          if (onAssignTransactionToFund) {
                            onAssignTransactionToFund(tx.id, nextFundId);
                          } else {
                            onUpdateTransaction({ ...tx, dedicatedFundId: nextFundId });
                          }
                          setOpenActionMenu(null);
                        }}
                        className="w-full px-2 py-1 text-[11px] bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded text-slate-800 dark:text-zinc-100"
                      >
                        <option value="">None (General Budget)</option>
                        {dedicatedFunds
                          .filter((f) => !f.isArchived)
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    openSplitModal(tx);
                    setOpenActionMenu(null);
                  }}
                  className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <Split className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span>Split Transaction</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onUpdateTransaction(tx, true);
                    setOpenActionMenu(null);
                  }}
                  className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      ruleActive ? 'text-[#00A86B]' : 'text-slate-400'
                    }`}
                  />
                  <span>
                    {ruleActive
                      ? 'Update Future Rule'
                      : 'Apply Category to All Future'}
                  </span>
                </button>

                {onDeleteTransaction && (
                  <>
                    <div className="my-1.5 border-t border-slate-200 dark:border-zinc-800" />
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="delete-transaction-btn"
                      onClick={() => {
                        setDeleteConfirmTarget(tx);
                        setOpenActionMenu(null);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Delete Transaction</span>
                    </button>
                  </>
                )}
              </div>
            );
          })(),
          document.body
        )}
    </div>
  );
};
