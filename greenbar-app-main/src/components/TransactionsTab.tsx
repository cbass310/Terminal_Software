import React, { useState, useMemo } from 'react';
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
  Repeat,
  SlidersHorizontal,
  Building2,
} from 'lucide-react';
import {
  Account,
  MerchantRule,
  PropertyAsset,
  SplitItem,
  Transaction,
} from '../types/finance';
import {
  detectPotentialDuplicatePairs,
  DuplicateTransactionPair,
  getEffectiveBudgetMonth,
  shiftYearMonth,
} from '../utils/financeEngine';
import { formatCurrency } from './OverviewTab';

interface TransactionsTabProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: string[];
  rules: MerchantRule[];
  properties?: PropertyAsset[];
  onUpdateTransaction: (updated: Transaction, createRule?: boolean) => void;
  onBulkRecategorize: (txIds: string[], newCategory: string, createRules: boolean) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id'>, adjustAccountBalance?: boolean) => void;
  onTrackAsSubscription?: (tx: Transaction) => void;
  onMergeDuplicatePair?: (keepTx: Transaction, removeTxId: string) => void;
  onMergeAllExactDuplicates?: (pairs: DuplicateTransactionPair[]) => void;
  dismissedDuplicatePairs?: string[];
  onDismissDuplicatePair?: (pairKey: string) => void;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortMonthLabel(ym: string): string {
  const parts = (ym || '').split('-');
  if (parts.length !== 2) return ym;
  const idx = parseInt(parts[1], 10) - 1;
  if (idx < 0 || idx > 11) return ym;
  return `${MONTH_SHORT[idx]} ${parts[0]}`;
}

export const TransactionsTab: React.FC<TransactionsTabProps> = ({
  transactions,
  accounts,
  categories,
  rules,
  properties = [],
  onUpdateTransaction,
  onBulkRecategorize,
  onAddTransaction,
  onTrackAsSubscription,
  onMergeDuplicatePair,
  onMergeAllExactDuplicates,
  dismissedDuplicatePairs,
  onDismissDuplicatePair,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState(categories[0] || 'Dining Out');
  const [bulkCreateRules, setBulkCreateRules] = useState(false);

  // Local fallback for dismissed duplicate pair keys if parent doesn't supply controlled state
  const [localDismissedPairs, setLocalDismissedPairs] = useState<string[]>(() => {
    try {
      const merged = new Set<string>();
      for (const k of ['greenbar_dismissed_duplicates', 'greenbar_dismissed_duplicate_pairs_v1']) {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach((item) => {
              if (typeof item === 'string') merged.add(item);
            });
          }
        }
      }
      return Array.from(merged);
    } catch {
      // ignore
    }
    return [];
  });

  const activeDismissedPairKeys = dismissedDuplicatePairs ?? localDismissedPairs;

  // Duplicate review modal state
  const [isReviewDuplicatesOpen, setIsReviewDuplicatesOpen] = useState(false);
  const [focusedPairKey, setFocusedPairKey] = useState<string | null>(null);
  const [pairCategoryOverrides, setPairCategoryOverrides] = useState<Record<string, string>>({});
  const [pairNoteOverrides, setPairNoteOverrides] = useState<Record<string, string>>({});
  const [pairPreferredSide, setPairPreferredSide] = useState<Record<string, 'primary' | 'duplicate'>>({});

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMerchant, setEditMerchant] = useState('');
  const [editAmount, setEditAmount] = useState('');

  // Full Edit Details Modal state (budgetMonth, isReimbursement, propertyId)
  const [editDetailsTx, setEditDetailsTx] = useState<Transaction | null>(null);
  const [detailDate, setDetailDate] = useState('');
  const [detailMerchant, setDetailMerchant] = useState('');
  const [detailAmount, setDetailAmount] = useState('');
  const [detailType, setDetailType] = useState<'expense' | 'income'>('expense');
  const [detailCategory, setDetailCategory] = useState('');
  const [detailBudgetMonth, setDetailBudgetMonth] = useState('');
  const [detailIsReimbursement, setDetailIsReimbursement] = useState(false);
  const [detailPropertyId, setDetailPropertyId] = useState('');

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
  const [newTxIsReimbursement, setNewTxIsReimbursement] = useState(false);
  const [newTxBudgetMonth, setNewTxBudgetMonth] = useState('');
  const [newTxPropertyId, setNewTxPropertyId] = useState('');
  const [newTxAdjustBalance, setNewTxAdjustBalance] = useState(true);
  const [newTxError, setNewTxError] = useState('');

  // Detect potential duplicate transaction pairs across the ledger
  const duplicatePairs = useMemo(
    () => detectPotentialDuplicatePairs(transactions, activeDismissedPairKeys),
    [transactions, activeDismissedPairKeys]
  );

  const duplicatePairByTxId = useMemo(() => {
    const map = new Map<string, DuplicateTransactionPair>();
    for (const pair of duplicatePairs) {
      map.set(pair.primaryTx.id, pair);
      map.set(pair.duplicateTx.id, pair);
    }
    return map;
  }, [duplicatePairs]);

  const exactDuplicatePairs = useMemo(
    () => duplicatePairs.filter((p) => p.isExactDuplicate),
    [duplicatePairs]
  );

  const orderedModalDuplicatePairs = useMemo(() => {
    if (!focusedPairKey) return duplicatePairs;
    return [...duplicatePairs].sort((a, b) => {
      if (a.pairKey === focusedPairKey) return -1;
      if (b.pairKey === focusedPairKey) return 1;
      return 0;
    });
  }, [duplicatePairs, focusedPairKey]);

  const handleDismissPair = (pairKey: string) => {
    if (onDismissDuplicatePair) {
      onDismissDuplicatePair(pairKey);
      return;
    }
    setLocalDismissedPairs((prev) => {
      const next = prev.includes(pairKey) ? prev : [...prev, pairKey];
      try {
        localStorage.setItem('greenbar_dismissed_duplicates', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleMergeSinglePair = (pair: DuplicateTransactionPair) => {
    const preferred = pairPreferredSide[pair.pairKey] || 'primary';
    const baseKeep = preferred === 'duplicate' ? pair.duplicateTx : pair.primaryTx;
    const removeTx = preferred === 'duplicate' ? pair.primaryTx : pair.duplicateTx;

    const chosenCategory = pairCategoryOverrides[pair.pairKey] || baseKeep.category;
    const customMerchantOrNote = pairNoteOverrides[pair.pairKey]?.trim();

    const mergedKeepTx: Transaction = {
      ...baseKeep,
      category: chosenCategory,
      cleanMerchant: customMerchantOrNote || baseKeep.cleanMerchant,
    };

    if (onMergeDuplicatePair) {
      onMergeDuplicatePair(mergedKeepTx, removeTx.id);
    }
  };

  const handleMergeAllExactShortcut = () => {
    const targets = exactDuplicatePairs.length > 0 ? exactDuplicatePairs : duplicatePairs;
    if (targets.length === 0) return;
    if (onMergeAllExactDuplicates) {
      onMergeAllExactDuplicates(targets);
    } else if (onMergeDuplicatePair) {
      for (const pair of targets) {
        onMergeDuplicatePair(pair.primaryTx, pair.duplicateTx.id);
      }
    }
    if (targets.length === duplicatePairs.length) {
      setIsReviewDuplicatesOpen(false);
    }
  };

  const filteredTransactions = useMemo(() => {
    return [...transactions]
      .filter((tx) => {
        if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) return false;
        if (accountFilter !== 'ALL' && tx.accountId !== accountFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchMerchant = tx.cleanMerchant.toLowerCase().includes(q);
          const matchRaw = tx.rawDescription.toLowerCase().includes(q);
          const matchCat = tx.category.toLowerCase().includes(q);
          if (!matchMerchant && !matchRaw && !matchCat) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, categoryFilter, accountFilter, searchQuery]);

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

  const openEditDetailsModal = (tx: Transaction) => {
    setEditDetailsTx(tx);
    setDetailDate(tx.date);
    setDetailMerchant(tx.cleanMerchant);
    setDetailAmount(String(tx.amount));
    setDetailType(tx.type);
    setDetailCategory(tx.category);
    setDetailBudgetMonth(getEffectiveBudgetMonth(tx));
    setDetailIsReimbursement(Boolean(tx.isReimbursement));
    setDetailPropertyId(tx.propertyId || '');
  };

  const handleSaveDetailsModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDetailsTx) return;
    const parsedAmt = parseFloat(detailAmount);
    if (!detailMerchant.trim() || isNaN(parsedAmt) || parsedAmt <= 0) return;

    const txMonth = detailDate.slice(0, 7);
    const cleanedBudgetMonth =
      detailBudgetMonth && detailBudgetMonth !== txMonth ? detailBudgetMonth : undefined;

    onUpdateTransaction({
      ...editDetailsTx,
      date: detailDate,
      cleanMerchant: detailMerchant.trim(),
      amount: Number(parsedAmt.toFixed(2)),
      type: detailIsReimbursement ? 'income' : detailType,
      category: detailCategory,
      budgetMonth: cleanedBudgetMonth,
      isReimbursement: detailType === 'income' || detailIsReimbursement ? detailIsReimbursement : false,
      propertyId: detailPropertyId || undefined,
    });
    setEditDetailsTx(null);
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
    const targetAcc =
      accounts.find((a) => a.id === newTxAccountId) ||
      accounts[0] || {
        id: 'acc-manual-general',
        name: 'General Cash Account',
      };
    const txMonth = newTxDate.slice(0, 7);
    const cleanBudgetMonth =
      newTxBudgetMonth && newTxBudgetMonth !== txMonth ? newTxBudgetMonth : undefined;
    const isReimb = newTxType === 'income' && newTxIsReimbursement;

    onAddTransaction(
      {
        date: newTxDate,
        cleanMerchant: newTxMerchant.trim(),
        rawDescription: newTxRaw.trim() || newTxMerchant.trim().toUpperCase(),
        amount: Number(amt.toFixed(2)),
        type: newTxType,
        category:
          newTxCategory === 'Transfer'
            ? 'Transfer'
            : isReimb
            ? newTxCategory
            : newTxType === 'income' && !categories.includes(newTxCategory)
            ? 'Income'
            : newTxType === 'income' && newTxCategory !== 'Rental Income' && newTxCategory !== 'Paychecks' && newTxCategory !== 'Other Income'
            ? 'Income'
            : newTxCategory,
        accountId: targetAcc.id,
        accountName: targetAcc.name,
        budgetMonth: cleanBudgetMonth,
        isReimbursement: isReimb,
        propertyId: newTxPropertyId || undefined,
      },
      newTxAdjustBalance
    );
    setNewTxMerchant('');
    setNewTxRaw('');
    setNewTxAmount('');
    setNewTxIsReimbursement(false);
    setNewTxBudgetMonth('');
    setNewTxPropertyId('');
    setNewTxError('');
    setShowAddModal(false);
  };

  return (
    <div className="tab-fade-slide-enter space-y-4 min-w-0">
      {/* Top Duplicate Transactions Notification Banner */}
      {duplicatePairs.length > 0 && (
        <div
          role="region"
          aria-label="Potential duplicate transactions detected"
          data-testid="duplicate-transactions-banner"
          className="bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/70 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                {duplicatePairs.length} potential duplicate{' '}
                {duplicatePairs.length === 1 ? 'transaction' : 'transactions'} detected — Review &amp; Merge
              </p>
              <p className="text-[11px] text-amber-700/90 dark:text-amber-300/80">
                Matched on same account, exact amount, date within ±1 day, and similar merchant description.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {exactDuplicatePairs.length > 0 && (
              <button
                type="button"
                onClick={handleMergeAllExactShortcut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-400/70 dark:border-amber-600/70 bg-white dark:bg-zinc-900 text-amber-800 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition-colors cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5" />
                Merge All Exact Duplicates ({exactDuplicatePairs.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFocusedPairKey(null);
                setIsReviewDuplicatesOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-amber-600 hover:bg-amber-500 text-white shadow-2xs transition-colors cursor-pointer"
            >
              <GitMerge className="w-3.5 h-3.5" />
              Review &amp; Merge
            </button>
          </div>
        </div>
      )}

      {/* Search, Filter & Action Bar */}
      <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 transition-colors duration-200">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search merchants, categories, or notes..."
              aria-label="Search transactions"
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by account"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            >
              <option value="ALL">All Accounts</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Transaction
        </button>
      </div>

      {/* Bulk Recategorization Bar when items are selected */}
      {selectedIds.length > 0 && (
        <div className="bg-emerald-50/90 dark:bg-zinc-900 border border-[#00A86B]/40 dark:border-[#00FF88]/40 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-zinc-100">
            <CheckSquare className="w-4 h-4 text-[#00A86B] dark:text-[#00FF88]" />
            <span>{selectedIds.length} transactions selected</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs text-slate-600 dark:text-zinc-300 flex items-center gap-2">
              <span>Bulk set category:</span>
              <select
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 rounded text-slate-900 dark:text-zinc-100"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={bulkCreateRules}
                onChange={(e) => setBulkCreateRules(e.target.checked)}
                className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
              />
              <span>Create Merchant Rules for selected</span>
            </label>

            <button
              type="button"
              onClick={handleApplyBulkRecategorize}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded transition-colors whitespace-nowrap shrink-0"
            >
              Apply to {selectedIds.length}
            </button>
          </div>
        </div>
      )}

      {/* Transactions Table */}
      <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/60 text-xs font-semibold text-slate-600 dark:text-zinc-400">
                <th className="py-3 px-3 w-10">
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
                <th className="py-3 px-3 w-28">Date</th>
                <th className="py-3 px-3">Merchant</th>
                <th className="py-3 px-3 w-48">Category</th>
                <th className="py-3 px-3 w-48">Account</th>
                <th className="py-3 px-3 w-32 text-right">Amount</th>
                <th className="py-3 px-3 w-56">Create Rule &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-sm">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-zinc-400">
                    {transactions.length === 0
                      ? 'No transactions recorded yet. Click + Add Account in the top bar to link an account or upload a PDF/CSV statement, or click + Add Transaction.'
                      : 'No transactions match your current filter. Try clearing your search query.'}
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const isEditing = editingId === tx.id;
                  const ruleActive = hasRuleForMerchant(tx.cleanMerchant, tx.category);
                  const duplicatePair = duplicatePairByTxId.get(tx.id);

                  return (
                    <tr
                      key={tx.id}
                      className={`transition-colors group ${
                        duplicatePair
                          ? 'bg-amber-50/75 dark:bg-amber-950/25 hover:bg-amber-100/70 dark:hover:bg-amber-950/40'
                          : 'hover:bg-slate-50/80 dark:hover:bg-zinc-900/40'
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          aria-label={`Select transaction ${tx.cleanMerchant} on ${tx.date}`}
                          checked={selectedIds.includes(tx.id)}
                          onChange={() => toggleSelectOne(tx.id)}
                          className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        <div>{tx.date}</div>
                        {tx.budgetMonth && tx.budgetMonth !== (tx.date || '').slice(0, 7) && (
                          <div className="mt-0.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                            Budgeted: {formatShortMonthLabel(tx.budgetMonth)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editMerchant}
                              onChange={(e) => setEditMerchant(e.target.value)}
                              aria-label="Edit merchant name"
                              className="px-2 py-1 text-xs bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded text-slate-900 dark:text-zinc-100"
                            />
                            <button
                              type="button"
                              onClick={() => saveInlineEdit(tx)}
                              className="px-2 py-1 text-xs font-semibold text-white bg-[#00A86B] rounded"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2 py-1 text-xs text-slate-500 hover:text-slate-700"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap">
                            <div className="relative group/tooltip">
                              <button
                                type="button"
                                onClick={() => startInlineEdit(tx)}
                                title={`Raw Bank String: ${tx.rawDescription} (Click to edit)`}
                                className="font-medium text-slate-900 dark:text-zinc-100 hover:text-[#00A86B] dark:hover:text-[#00FF88] text-left flex items-center gap-1.5"
                              >
                                <span>{tx.cleanMerchant}</span>
                                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              </button>
                              {/* Hover tooltip showing raw bank string */}
                              <div className="invisible group-hover/tooltip:visible opacity-0 group-hover/tooltip:opacity-100 transition-opacity absolute left-0 bottom-full mb-1.5 z-20 px-2.5 py-1.5 text-xs font-mono bg-slate-900 text-white dark:bg-zinc-800 dark:text-[#00FF88] rounded shadow-md whitespace-nowrap pointer-events-none">
                                Raw: {tx.rawDescription}
                              </div>
                            </div>
                            {duplicatePair && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFocusedPairKey(duplicatePair.pairKey);
                                  setIsReviewDuplicatesOpen(true);
                                }}
                                title="Potential duplicate transaction detected — Click to Review & Merge"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/70 hover:bg-amber-200 dark:hover:bg-amber-800/70 transition-colors cursor-pointer"
                              >
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                Duplicate?
                              </button>
                            )}
                            {tx.isReimbursement && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-[#00A86B] dark:text-[#10B981]">
                                Reimbursement / Payback
                              </span>
                            )}
                            {tx.propertyId && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300">
                                <Building2 className="w-2.5 h-2.5" />
                                {properties.find((p) => p.id === tx.propertyId)?.name || 'Property'}
                              </span>
                            )}
                            {tx.isSplit && tx.splits && (
                              <span className="text-xs text-[#00A86B] dark:text-[#00FF88] font-medium">
                                · Split ({tx.splits.length})
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`Category for ${tx.cleanMerchant}`}
                          value={
                            categories.find(
                              (c) => c.trim().toLowerCase() === (tx.category || '').trim().toLowerCase()
                            ) ||
                            tx.category ||
                            categories[0]
                          }
                          onChange={(e) =>
                            onUpdateTransaction(
                              {
                                ...tx,
                                category: e.target.value,
                                isSplit: false,
                                splits: undefined,
                              },
                              ruleActive
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-[#00A86B]"
                        >
                          {!categories.some(
                            (c) => c.trim().toLowerCase() === (tx.category || '').trim().toLowerCase()
                          ) &&
                            tx.category && <option value={tx.category}>{tx.category}</option>}
                          {categories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                        {tx.accountName}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.01"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            aria-label="Edit amount"
                            className="w-24 px-2 py-1 text-xs text-right bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded"
                          />
                        ) : (
                          <span
                            onClick={() => startInlineEdit(tx)}
                            className={`font-semibold cursor-pointer ${
                              tx.type === 'income'
                                ? 'text-[#00A86B] dark:text-[#00FF88]'
                                : 'text-slate-900 dark:text-zinc-100'
                            }`}
                          >
                            {tx.type === 'income'
                              ? '+'
                              : tx.category === 'Transfer'
                              ? '-'
                              : ''}
                            {formatCurrency(tx.amount)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <label
                            className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-400 cursor-pointer"
                            title={`Apply "${tx.category}" to all future transactions from ${tx.cleanMerchant}`}
                          >
                            <input
                              type="checkbox"
                              checked={ruleActive}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  onUpdateTransaction(tx, true);
                                }
                              }}
                              className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                            />
                            <span className="truncate max-w-[125px]">
                              {ruleActive ? 'Rule active' : 'Apply to future'}
                            </span>
                          </label>

                          <div className="flex items-center gap-1 shrink-0">
                            {tx.type === 'expense' && onTrackAsSubscription && (
                              <button
                                type="button"
                                onClick={() => onTrackAsSubscription(tx)}
                                title="Track as Subscription"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-[#00A86B] dark:hover:text-[#00FF88] bg-slate-100 dark:bg-zinc-900 rounded transition-colors cursor-pointer"
                              >
                                <Repeat className="w-3 h-3" />
                                <span className="hidden xl:inline">Sub</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditDetailsModal(tx)}
                              title="Edit budget month, payback/reimbursement, or property link"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-[#00A86B] dark:hover:text-[#00FF88] bg-slate-100 dark:bg-zinc-900 rounded transition-colors cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openSplitModal(tx)}
                              title="Split transaction across multiple categories"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-[#00A86B] dark:hover:text-[#00FF88] bg-slate-100 dark:bg-zinc-900 rounded transition-colors shrink-0 cursor-pointer"
                            >
                              <Split className="w-3 h-3" />
                              Split
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review & Merge Duplicate Transactions Modal */}
      {isReviewDuplicatesOpen && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-duplicates-modal-title"
          onClick={() => setIsReviewDuplicatesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-scale-fade-enter bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/70 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/70">
                    <AlertTriangle className="w-3 h-3" />
                    {duplicatePairs.length} {duplicatePairs.length === 1 ? 'Pair' : 'Pairs'} Found
                  </span>
                  <h3
                    id="review-duplicates-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-zinc-100"
                  >
                    Review &amp; Merge Duplicate Transactions
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  Merge duplicates into a single transaction (immediately recalculating Net Worth, Budget, and Trends) or keep both if they are separate purchases.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {duplicatePairs.length > 0 && (
                  <button
                    type="button"
                    onClick={handleMergeAllExactShortcut}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white shadow-2xs transition-colors cursor-pointer"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    Merge All Exact Duplicates
                    {exactDuplicatePairs.length > 0 ? ` (${exactDuplicatePairs.length})` : ''}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsReviewDuplicatesOpen(false)}
                  aria-label="Close duplicate review modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body: Side-by-Side Comparison Cards */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {orderedModalDuplicatePairs.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <Check className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                    All duplicate transactions resolved!
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Your transaction ledger, Monthly Budget, and Trends are cleanly synchronized.
                  </p>
                </div>
              ) : (
                orderedModalDuplicatePairs.map((pair) => {
                  const preferredSide = pairPreferredSide[pair.pairKey] || 'primary';
                  const activeBaseTx =
                    preferredSide === 'duplicate' ? pair.duplicateTx : pair.primaryTx;
                  const selectedCategory =
                    pairCategoryOverrides[pair.pairKey] || activeBaseTx.category;
                  const customMerchantNote =
                    pairNoteOverrides[pair.pairKey] ?? activeBaseTx.cleanMerchant;

                  return (
                    <div
                      key={pair.pairKey}
                      className={`rounded-xl border p-4 sm:p-5 space-y-4 transition-colors ${
                        pair.pairKey === focusedPairKey
                          ? 'border-amber-400 dark:border-amber-600 bg-amber-50/40 dark:bg-amber-950/20'
                          : 'border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-zinc-800">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                            {pair.primaryTx.accountName}
                          </span>
                          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 tabular-nums">
                            {formatCurrency(pair.primaryTx.amount)}
                          </span>
                          {pair.isExactDuplicate ? (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300">
                              Exact Match (Same Date &amp; Merchant)
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100/70 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                              Date within ±{pair.dayDifference} day
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDismissPair(pair.pairKey)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            Keep Both (Not a Duplicate)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMergeSinglePair(pair)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#00A86B] hover:bg-[#008f5a] text-white shadow-2xs transition-colors cursor-pointer"
                          >
                            <GitMerge className="w-3.5 h-3.5" />
                            Merge into One
                          </button>
                        </div>
                      </div>

                      {/* Side-by-Side Comparison Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Left Card: Transaction 1 */}
                        <div
                          onClick={() =>
                            setPairPreferredSide((prev) => ({
                              ...prev,
                              [pair.pairKey]: 'primary',
                            }))
                          }
                          className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                            preferredSide === 'primary'
                              ? 'border-[#00A86B] dark:border-[#10B981] bg-white dark:bg-zinc-950 ring-1 ring-[#00A86B]/30'
                              : 'border-slate-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-950/50 opacity-80'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs mb-2">
                            <span className="font-bold text-[#00A86B] dark:text-[#10B981]">
                              Transaction A {preferredSide === 'primary' ? '(Keeping)' : ''}
                            </span>
                            <span className="font-mono text-slate-500 dark:text-zinc-400 tabular-nums">
                              {pair.primaryTx.date}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-zinc-100 truncate">
                            {pair.primaryTx.cleanMerchant}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                            Raw: {pair.primaryTx.rawDescription}
                          </p>
                          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between text-xs">
                            <span className="text-slate-500 dark:text-zinc-400">
                              Category: <strong className="text-slate-800 dark:text-zinc-200">{pair.primaryTx.category}</strong>
                            </span>
                            <span className="font-mono font-bold tabular-nums">
                              {formatCurrency(pair.primaryTx.amount)}
                            </span>
                          </div>
                        </div>

                        {/* Right Card: Transaction 2 */}
                        <div
                          onClick={() =>
                            setPairPreferredSide((prev) => ({
                              ...prev,
                              [pair.pairKey]: 'duplicate',
                            }))
                          }
                          className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                            preferredSide === 'duplicate'
                              ? 'border-[#00A86B] dark:border-[#10B981] bg-white dark:bg-zinc-950 ring-1 ring-[#00A86B]/30'
                              : 'border-slate-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-950/50 opacity-80'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs mb-2">
                            <span className="font-bold text-amber-600 dark:text-amber-400">
                              Transaction B {preferredSide === 'duplicate' ? '(Keeping)' : '(Duplicate to Remove)'}
                            </span>
                            <span className="font-mono text-slate-500 dark:text-zinc-400 tabular-nums">
                              {pair.duplicateTx.date}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-zinc-100 truncate">
                            {pair.duplicateTx.cleanMerchant}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                            Raw: {pair.duplicateTx.rawDescription}
                          </p>
                          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between text-xs">
                            <span className="text-slate-500 dark:text-zinc-400">
                              Category: <strong className="text-slate-800 dark:text-zinc-200">{pair.duplicateTx.category}</strong>
                            </span>
                            <span className="font-mono font-bold tabular-nums">
                              {formatCurrency(pair.duplicateTx.amount)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Merged Output Customization (Category & Merchant/Note Preservation) */}
                      <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex flex-wrap items-center gap-3 flex-1">
                          <label className="flex items-center gap-2">
                            <span className="font-semibold text-slate-600 dark:text-zinc-400">
                              Merged Category:
                            </span>
                            <select
                              value={selectedCategory}
                              onChange={(e) =>
                                setPairCategoryOverrides((prev) => ({
                                  ...prev,
                                  [pair.pairKey]: e.target.value,
                                }))
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100"
                            >
                              {!categories.includes(selectedCategory) && (
                                <option value={selectedCategory}>{selectedCategory}</option>
                              )}
                              {categories.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="flex items-center gap-2 flex-1 min-w-[200px]">
                            <span className="font-semibold text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                              Merchant / Note:
                            </span>
                            <input
                              type="text"
                              value={customMerchantNote}
                              onChange={(e) =>
                                setPairNoteOverrides((prev) => ({
                                  ...prev,
                                  [pair.pairKey]: e.target.value,
                                }))
                              }
                              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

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
      {showAddModal &&
        createPortal(
          <div
            className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-tx-modal-title"
          >
          <form
            onSubmit={handleAddManualTransaction}
            className="modal-scale-fade-enter bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg max-w-md w-full p-6 space-y-4"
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
                className="p-1 text-slate-400 hover:text-slate-600"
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
                  onChange={(e) => setNewTxDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Type
                </label>
                <select
                  value={newTxType}
                  onChange={(e) => setNewTxType(e.target.value as 'expense' | 'income')}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>
            </div>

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
                  Category
                </label>
                <select
                  value={newTxCategory}
                  onChange={(e) => setNewTxCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                >
                  {categories.map((c) => (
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

            <div className="grid grid-cols-2 gap-3">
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
                  Apply to Budget Month
                </label>
                <input
                  type="month"
                  value={newTxBudgetMonth || newTxDate.slice(0, 7)}
                  onChange={(e) => setNewTxBudgetMonth(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                />
              </div>
            </div>

            {newTxType === 'income' && (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newTxIsReimbursement}
                    onChange={(e) => setNewTxIsReimbursement(e.target.checked)}
                    className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                  />
                  <span>Reimbursement / Payback (rolls back expense budget)</span>
                </label>
                {newTxIsReimbursement && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-300">
                    <span>
                      Reduces <strong>{newTxCategory}</strong> spending without inflating income.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewTxBudgetMonth(shiftYearMonth(newTxDate.slice(0, 7), -1))
                      }
                      className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 font-semibold text-[#00A86B] dark:text-[#10B981] shrink-0 cursor-pointer"
                    >
                      Previous Month
                    </button>
                  </div>
                )}
              </div>
            )}

            {properties.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Link Property (optional — Rental / Property Cash Flow)
                </label>
                <select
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
            )}

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400 cursor-pointer">
              <input
                type="checkbox"
                checked={newTxAdjustBalance}
                onChange={(e) => setNewTxAdjustBalance(e.target.checked)}
                className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
              />
              <span>Update account balance with this transaction</span>
            </label>

            {newTxError && (
              <div className="text-xs text-red-600 dark:text-[#FF3355] font-medium">
                {newTxError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-zinc-400"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md"
              >
                Save Transaction
              </button>
            </div>
          </form>
        </div>,
          document.body
        )}

      {/* Full Edit Transaction Details Modal (Rollover Month, Reimbursement, Property) */}
      {editDetailsTx &&
        createPortal(
          <div
            className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-tx-details-title"
            onClick={() => setEditDetailsTx(null)}
          >
          <form
            onSubmit={handleSaveDetailsModal}
            onClick={(e) => e.stopPropagation()}
            className="modal-scale-fade-enter bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3
                id="edit-tx-details-title"
                className="text-base font-bold text-slate-900 dark:text-zinc-100"
              >
                Edit Transaction Details
              </h3>
              <button
                type="button"
                onClick={() => setEditDetailsTx(null)}
                aria-label="Close edit details modal"
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Bank Date
                </label>
                <input
                  type="date"
                  value={detailDate}
                  onChange={(e) => setDetailDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Budget Month
                </label>
                <input
                  type="month"
                  value={detailBudgetMonth}
                  onChange={(e) => setDetailBudgetMonth(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setDetailBudgetMonth(shiftYearMonth(detailBudgetMonth || detailDate.slice(0, 7), 1))
                }
                className="px-2.5 py-1 rounded text-[11px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 cursor-pointer"
              >
                Roll to Next Month
              </button>
              <button
                type="button"
                onClick={() =>
                  setDetailBudgetMonth(shiftYearMonth(detailDate.slice(0, 7), -1))
                }
                className="px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
              >
                Apply to Previous Month
              </button>
              <button
                type="button"
                onClick={() => setDetailBudgetMonth(detailDate.slice(0, 7))}
                className="px-2.5 py-1 rounded text-[11px] font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 cursor-pointer"
              >
                Reset to Transaction Month
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Merchant
                </label>
                <input
                  type="text"
                  value={detailMerchant}
                  onChange={(e) => setDetailMerchant(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Amount ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={detailAmount}
                  onChange={(e) => setDetailAmount(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100 tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Type
                </label>
                <select
                  value={detailType}
                  onChange={(e) => {
                    const t = e.target.value as 'expense' | 'income';
                    setDetailType(t);
                    if (t === 'expense') setDetailIsReimbursement(false);
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Category
                </label>
                <select
                  value={detailCategory}
                  onChange={(e) => setDetailCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {detailType === 'income' && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={detailIsReimbursement}
                  onChange={(e) => setDetailIsReimbursement(e.target.checked)}
                  className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                />
                <span>Reimbursement / Payback (apply credit to {detailCategory})</span>
              </label>
            )}

            {properties.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Property (optional)
                </label>
                <select
                  value={detailPropertyId}
                  onChange={(e) => setDetailPropertyId(e.target.value)}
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
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setEditDetailsTx(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-zinc-400"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>,
          document.body
        )}
    </div>
  );
};
