import React, { useMemo, useState } from 'react';
import {
  Plus,
  RotateCcw,
  AlertTriangle,
  CheckCircle,
  X,
} from 'lucide-react';
import {
  BudgetCategory,
  BudgetComputedStatus,
  FinancialGoal,
  Transaction,
} from '../types/finance';
import { CURRENT_MONTH_PREFIX } from '../utils/demoData';
import { computeBudgetStatuses } from '../utils/financeEngine';
import { formatCurrency } from './OverviewTab';

interface BudgetsTabProps {
  budgets: BudgetCategory[];
  budgetStatuses: BudgetComputedStatus[];
  transactions: Transaction[];
  goals?: FinancialGoal[];
  onToggleRollover: (budgetId: string) => void;
  onUpdateLimit: (budgetId: string, newLimit: number) => void;
  onAddBudgetCategory: (category: string, monthlyLimit: number, rolloverEnabled: boolean) => void;
  retroDark: boolean;
}

const MONTH_OPTIONS = [
  { prefix: '2026-12', prevPrefix: '2026-11', label: 'December 2026' },
  { prefix: '2026-11', prevPrefix: '2026-10', label: 'November 2026' },
  { prefix: '2026-10', prevPrefix: '2026-09', label: 'October 2026' },
  { prefix: '2026-09', prevPrefix: '2026-08', label: 'September 2026' },
  { prefix: '2026-08', prevPrefix: '2026-07', label: 'August 2026' },
  { prefix: '2026-07', prevPrefix: '2026-06', label: 'July 2026' },
];

export const BudgetsTab: React.FC<BudgetsTabProps> = ({
  budgets,
  budgetStatuses,
  transactions,
  goals = [],
  onToggleRollover,
  onUpdateLimit,
  onAddBudgetCategory,
  retroDark,
}) => {
  const [selectedMonthPrefix, setSelectedMonthPrefix] = useState<string>(CURRENT_MONTH_PREFIX);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newMonthlyLimit, setNewMonthlyLimit] = useState('');
  const [newRollover, setNewRollover] = useState(true);
  const [formError, setFormError] = useState('');

  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [editLimitVal, setEditLimitVal] = useState('');

  const activeMonthOption =
    MONTH_OPTIONS.find((m) => m.prefix === selectedMonthPrefix) || MONTH_OPTIONS[0];

  const displayedBudgetStatuses = useMemo(() => {
    if (selectedMonthPrefix === CURRENT_MONTH_PREFIX) {
      return budgetStatuses;
    }
    return computeBudgetStatuses(
      budgets,
      transactions,
      activeMonthOption.prefix,
      activeMonthOption.prevPrefix
    );
  }, [selectedMonthPrefix, budgetStatuses, budgets, transactions, activeMonthOption]);

  // Top summary banner math: Total Monthly Income vs. Total Budgeted vs. Goal Contributions vs. Left to Budget ("Transfer" is neutral)
  const monthlyIncome = transactions
    .filter(
      (t) =>
        t.date.startsWith(selectedMonthPrefix) &&
        t.type === 'income' &&
        t.category !== 'Transfer'
    )
    .reduce((sum, t) => sum + t.amount, 0);

  const totalBudgeted = displayedBudgetStatuses.reduce((sum, b) => sum + b.baseLimit, 0);
  const totalEffectiveBudget = displayedBudgetStatuses.reduce((sum, b) => sum + b.effectiveLimit, 0);
  const totalSpent = displayedBudgetStatuses.reduce((sum, b) => sum + b.spent, 0);
  const goalContributions = goals.reduce((sum, g) => sum + g.monthlyContribution, 0);
  const leftToBudget = monthlyIncome - totalBudgeted;

  const getBarFillClass = (colorState: 'emerald' | 'amber' | 'crimson') => {
    if (colorState === 'crimson') {
      return retroDark ? 'bg-[#EF4444]' : 'bg-red-600';
    }
    if (colorState === 'amber') {
      return 'bg-[#F59E0B]';
    }
    return retroDark ? 'bg-[#10B981]' : 'bg-[#00A86B]';
  };

  const getStatusLabel = (b: BudgetComputedStatus) => {
    if (b.colorState === 'crimson') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-[#EF4444]">
          <AlertTriangle className="w-3.5 h-3.5" />
          Over by {formatCurrency(b.overBy)}
        </span>
      );
    }
    if (b.colorState === 'amber') {
      return (
        <span className="font-semibold text-amber-600 dark:text-[#F59E0B]">
          {formatCurrency(b.remaining)} left ({b.percentUsed}%)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[#00A86B] dark:text-[#10B981]">
        <CheckCircle className="w-3.5 h-3.5" />
        {formatCurrency(b.remaining)} left ({b.percentUsed}%)
      </span>
    );
  };

  const handleCreateBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const limitNum = parseFloat(newMonthlyLimit);
    if (!newCategoryName.trim()) {
      setFormError('Please enter a budget category name.');
      return;
    }
    if (isNaN(limitNum) || limitNum <= 0) {
      setFormError('Please enter a positive monthly dollar limit.');
      return;
    }
    if (
      budgetStatuses.some(
        (b) => b.category.toLowerCase() === newCategoryName.trim().toLowerCase()
      )
    ) {
      setFormError('That budget category already exists.');
      return;
    }

    onAddBudgetCategory(newCategoryName.trim(), Number(limitNum.toFixed(2)), newRollover);
    setNewCategoryName('');
    setNewMonthlyLimit('');
    setNewRollover(true);
    setFormError('');
    setShowAddModal(false);
  };

  return (
    <div className="tab-fade-slide-enter space-y-6">
      {/* Top Summary Banner: Total Monthly Income vs. Total Budgeted vs. Goal Contributions vs. Left to Budget */}
      <section
        aria-label="Budget summary banner"
        className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5 transition-all duration-150 ease-out"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-[#1E293B]">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-bold text-[#0F172A] dark:text-slate-100">
              Budget
            </h2>
            <select
              aria-label="Select budget month"
              value={selectedMonthPrefix}
              onChange={(e) => setSelectedMonthPrefix(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B] transition-colors duration-150"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.prefix} value={m.prefix}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-all duration-150 ease-out active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Budget Category
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 pt-4">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Monthly Income
            </div>
            <div className="mt-1 text-2xl font-bold text-[#00A86B] dark:text-[#10B981] tabular-nums">
              {formatCurrency(monthlyIncome)}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Budgeted (Base)
            </div>
            <div className="mt-1 text-2xl font-bold text-[#0F172A] dark:text-slate-100 tabular-nums">
              {formatCurrency(totalBudgeted)}
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 tabular-nums mt-0.5">
              {formatCurrency(totalEffectiveBudget)} incl. rollovers
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Spent This Month
            </div>
            <div className="mt-1 text-2xl font-bold text-[#0F172A] dark:text-slate-100 tabular-nums">
              {formatCurrency(totalSpent)}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Goal Contributions
            </div>
            <div className="mt-1 text-2xl font-bold text-[#00A86B] dark:text-[#10B981] tabular-nums">
              {formatCurrency(goalContributions)}/mo
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Left to Budget
            </div>
            <div
              className={`mt-1 text-2xl font-bold tabular-nums ${
                leftToBudget >= 0
                  ? 'text-[#00A86B] dark:text-[#10B981]'
                  : 'text-red-600 dark:text-[#EF4444]'
              }`}
            >
              {formatCurrency(leftToBudget)}
            </div>
          </div>
        </div>
      </section>

      {/* Horizontal Progress Bars for Every Budgeted Category */}
      <section className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
        {displayedBudgetStatuses.length === 0 && (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              No budget categories created yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Create your first monthly rollover budget category or click <strong>+ Add Account</strong> in the top bar to link a bank or upload a PDF/CSV statement.
            </p>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Budget Category
            </button>
          </div>
        )}
        {displayedBudgetStatuses.map((b) => {
          const barWidth = Math.min(100, Math.max(2, b.percentUsed));
          const isEditingLimit = editingLimitId === b.id;

          return (
            <div key={b.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                    {b.category}
                  </h3>
                  {b.rolloverEnabled && b.rolloverAmount > 0 && (
                    <span className="text-xs text-[#00A86B] dark:text-[#00FF88] font-medium">
                      · +{formatCurrency(b.rolloverAmount)} rollover from Nov
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-5 text-xs">
                  {/* Rollover unused budget toggle */}
                  <label className="inline-flex items-center gap-2 text-slate-600 dark:text-zinc-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={b.rolloverEnabled}
                      onChange={() => onToggleRollover(b.id)}
                      className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                    />
                    <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                    <span>Rollover unused budget to next month</span>
                  </label>

                  {/* Status label */}
                  <div className="tabular-nums">{getStatusLabel(b)}</div>
                </div>
              </div>

              {/* Classic Mint Horizontal Rollover Progress Bar */}
              <div className="w-full h-4 bg-slate-100 dark:bg-zinc-900 rounded overflow-hidden relative">
                <div
                  className={`h-full transition-all duration-500 ease-out ${getBarFillClass(
                    b.colorState
                  )}`}
                  style={{ width: `${barWidth}%` }}
                />
              </div>

              {/* Bottom metric line with editable limit */}
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                <div>
                  Spent:{' '}
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                    {formatCurrency(b.spent)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span>Monthly Budget:</span>
                  {isEditingLimit ? (
                    <span className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        value={editLimitVal}
                        onChange={(e) => setEditLimitVal(e.target.value)}
                        aria-label={`Edit monthly limit for ${b.category}`}
                        className="w-20 px-2 py-0.5 text-xs bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded text-slate-900 dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = parseFloat(editLimitVal);
                          if (!isNaN(parsed) && parsed > 0) {
                            onUpdateLimit(b.id, Number(parsed.toFixed(2)));
                          }
                          setEditingLimitId(null);
                        }}
                        className="px-2 py-0.5 text-xs font-semibold text-white bg-[#00A86B] rounded"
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
                      className="font-semibold text-slate-900 dark:text-zinc-100 hover:text-[#00A86B] dark:hover:text-[#00FF88] underline decoration-dotted"
                    >
                      {formatCurrency(b.baseLimit)}
                    </button>
                  )}
                  {b.rolloverEnabled && b.rolloverAmount > 0 && (
                    <span>
                      (Effective limit: {formatCurrency(b.effectiveLimit)})
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Add Budget Category Modal */}
      {showAddModal && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-budget-modal-title"
        >
          <form
            onSubmit={handleCreateBudget}
            className="modal-scale-fade-enter bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3
                id="add-budget-modal-title"
                className="text-base font-bold text-slate-900 dark:text-zinc-100"
              >
                Add Budget Category
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close add budget modal"
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Category Name
              </label>
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Health & Fitness, Travel, Pet Care"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Monthly Budget Limit ($)
              </label>
              <input
                type="number"
                step="1"
                value={newMonthlyLimit}
                onChange={(e) => setNewMonthlyLimit(e.target.value)}
                placeholder="250"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded text-slate-900 dark:text-zinc-100 tabular-nums"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newRollover}
                onChange={(e) => setNewRollover(e.target.checked)}
                className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
              />
              <span>Rollover unused budget to next month</span>
            </label>

            {formError && (
              <div className="text-xs text-red-600 dark:text-[#FF3355] font-medium">
                {formError}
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
                Create Budget
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
