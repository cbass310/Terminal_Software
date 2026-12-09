import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  Split,
  Plus,
  CheckSquare,
  Info,
  X,
} from 'lucide-react';
import {
  Account,
  MerchantRule,
  SplitItem,
  Transaction,
} from '../types/finance';
import { formatCurrency } from './OverviewTab';

interface TransactionsTabProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: string[];
  rules: MerchantRule[];
  onUpdateTransaction: (updated: Transaction, createRule?: boolean) => void;
  onBulkRecategorize: (txIds: string[], newCategory: string, createRules: boolean) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
}

export const TransactionsTab: React.FC<TransactionsTabProps> = ({
  transactions,
  accounts,
  categories,
  rules,
  onUpdateTransaction,
  onBulkRecategorize,
  onAddTransaction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState(categories[0] || 'Dining Out');
  const [bulkCreateRules, setBulkCreateRules] = useState(false);

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMerchant, setEditMerchant] = useState('');
  const [editAmount, setEditAmount] = useState('');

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
  const [newTxError, setNewTxError] = useState('');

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
    onAddTransaction({
      date: newTxDate,
      cleanMerchant: newTxMerchant.trim(),
      rawDescription: newTxRaw.trim() || newTxMerchant.trim().toUpperCase(),
      amount: Number(amt.toFixed(2)),
      type: newTxType,
      category:
        newTxCategory === 'Transfer'
          ? 'Transfer'
          : newTxType === 'income'
          ? 'Income'
          : newTxCategory,
      accountId: targetAcc.id,
      accountName: targetAcc.name,
    });
    setNewTxMerchant('');
    setNewTxRaw('');
    setNewTxAmount('');
    setNewTxError('');
    setShowAddModal(false);
  };

  return (
    <div className="tab-fade-slide-enter space-y-4">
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

          <div className="flex items-center gap-2">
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

                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-zinc-900/40 transition-colors group"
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
                        {tx.date}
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
                          <div className="flex items-center gap-2">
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
                        <div className="flex items-center justify-between gap-2">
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
                            <span className="truncate max-w-[155px]">
                              {ruleActive ? 'Rule active (all future)' : 'Apply to all future'}
                            </span>
                          </label>

                          <button
                            type="button"
                            onClick={() => openSplitModal(tx)}
                            title="Split transaction across multiple categories"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-[#00A86B] dark:hover:text-[#00FF88] bg-slate-100 dark:bg-zinc-900 rounded transition-colors shrink-0"
                          >
                            <Split className="w-3 h-3" />
                            Split
                          </button>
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
        </div>
      )}
    </div>
  );
};
