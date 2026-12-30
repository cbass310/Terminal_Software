import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  Home,
  Link2,
  Palmtree,
  Plus,
  ShieldCheck,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  Account,
  DebtItem,
  DebtStrategy,
  FinancialGoal,
  GoalCategoryType,
  PropertyAsset,
  Transaction,
} from '../types/finance';
import { computeGoalProgressList } from '../utils/financeEngine';
import { DebtPayoffCenter } from './DebtPayoffCenter';

interface GoalsTabProps {
  goals: FinancialGoal[];
  accounts: Account[];
  transactions?: Transaction[];
  debts?: DebtItem[];
  properties?: PropertyAsset[];
  darkMode: boolean;
  debtStrategy?: DebtStrategy;
  debtExtraMonthlyPayment?: number;
  onChangeDebtStrategy?: (next: DebtStrategy) => void;
  onChangeDebtExtraPayment?: (next: number) => void;
  onSaveGoal: (goal: FinancialGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  onSaveDebt?: (debt: DebtItem) => void;
  onDeleteDebt?: (id: string) => void;
  onImportDebts?: (items: DebtItem[]) => void;
}

const GOAL_TYPES: GoalCategoryType[] = [
  'Emergency Fund',
  'Pay Off Debt',
  'Home/Auto Down Payment',
  'Vacation',
  'Custom',
];

export const GoalsTab: React.FC<GoalsTabProps> = ({
  goals,
  accounts,
  transactions = [],
  debts = [],
  properties = [],
  darkMode,
  debtStrategy,
  debtExtraMonthlyPayment,
  onChangeDebtStrategy,
  onChangeDebtExtraPayment,
  onSaveGoal,
  onDeleteGoal,
  onSaveDebt = () => {},
  onDeleteDebt = () => {},
  onImportDebts = () => {},
}) => {
  const [subView, setSubView] = useState<'savings' | 'debt'>('savings');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);

  // Form states
  const [nameInput, setNameInput] = useState('');
  const [categoryTypeInput, setCategoryTypeInput] = useState<GoalCategoryType>('Emergency Fund');
  const [targetAmountInput, setTargetAmountInput] = useState('10000');
  const [monthlyContributionInput, setMonthlyContributionInput] = useState('500');
  const [targetDateInput, setTargetDateInput] = useState('2027-06-01');
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [savedManualInput, setSavedManualInput] = useState('1500');
  const [includeLinkedTransfersInput, setIncludeLinkedTransfersInput] = useState(true);

  const computedGoals = useMemo(
    () => computeGoalProgressList(goals, accounts, transactions),
    [goals, accounts, transactions]
  );

  const totalMonthlyContributions = useMemo(
    () => goals.reduce((sum, g) => sum + g.monthlyContribution, 0),
    [goals]
  );

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(val);

  const openCreateModal = () => {
    setEditingGoal(null);
    setNameInput('');
    setCategoryTypeInput('Emergency Fund');
    setTargetAmountInput('15000');
    setMonthlyContributionInput('500');
    setTargetDateInput('2027-06-01');
    setSelectedAccountIds(['acc-hysa-savings']);
    setSavedManualInput('0');
    setIncludeLinkedTransfersInput(true);
    setIsModalOpen(true);
  };

  const openEditModal = (goal: FinancialGoal) => {
    setEditingGoal(goal);
    setNameInput(goal.name);
    setCategoryTypeInput(goal.categoryType);
    setTargetAmountInput(String(goal.targetAmount));
    setMonthlyContributionInput(String(goal.monthlyContribution));
    setTargetDateInput(goal.targetDate || '2027-06-01');
    setSelectedAccountIds(goal.linkedAccountIds);
    setSavedManualInput(String(goal.savedAmountManual ?? 0));
    setIncludeLinkedTransfersInput(goal.includeLinkedTransfersInProgress !== false);
    setIsModalOpen(true);
  };

  const toggleAccountSelection = (accId: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(accId) ? prev.filter((id) => id !== accId) : [...prev, accId]
    );
  };

  const handleSaveGoalForm = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmount =
      categoryTypeInput === 'Pay Off Debt' ? 0 : Math.max(0, parseFloat(targetAmountInput) || 0);
    const monthlyContribution = Math.max(1, parseFloat(monthlyContributionInput) || 250);
    const savedManual = Math.max(0, parseFloat(savedManualInput) || 0);

    const linkedCreditDebt = accounts
      .filter((a) => selectedAccountIds.includes(a.id) && a.type === 'credit')
      .reduce((s, a) => s + a.balance, 0);

    const newGoal: FinancialGoal = {
      id: editingGoal ? editingGoal.id : `goal-${Date.now()}`,
      name: nameInput.trim() || categoryTypeInput,
      categoryType: categoryTypeInput,
      targetAmount,
      linkedAccountIds: selectedAccountIds,
      monthlyContribution,
      targetDate: targetDateInput || '2027-06-01',
      startingDebtAmount:
        categoryTypeInput === 'Pay Off Debt'
          ? editingGoal?.startingDebtAmount || Math.max(linkedCreditDebt * 1.4, 5000)
          : undefined,
      savedAmountManual: selectedAccountIds.length === 0 ? savedManual : undefined,
      includeLinkedTransfersInProgress:
        categoryTypeInput !== 'Pay Off Debt' ? includeLinkedTransfersInput : undefined,
    };

    onSaveGoal(newGoal);
    setIsModalOpen(false);
  };

  const getGoalIcon = (type: GoalCategoryType) => {
    switch (type) {
      case 'Emergency Fund':
        return <ShieldCheck className="w-5 h-5 text-[#00A86B]" />;
      case 'Pay Off Debt':
        return <CreditCard className="w-5 h-5 text-[#F59E0B]" />;
      case 'Home/Auto Down Payment':
        return <Home className="w-5 h-5 text-blue-500" />;
      case 'Vacation':
        return <Palmtree className="w-5 h-5 text-purple-500" />;
      default:
        return <Target className="w-5 h-5 text-[#00A86B]" />;
    }
  };

  const cardBg = darkMode
    ? 'bg-[#121212] border-[#262626] text-slate-100'
    : 'bg-white border-slate-200 text-slate-800 shadow-xs';
  const subText = darkMode ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className="tab-fade-slide-enter space-y-6 max-w-full overflow-x-hidden">
      {/* Top Segmented Switcher: Savings Goals | Debt Payoff */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] p-1 bg-slate-100 dark:bg-[#0B111E]"
          role="tablist"
          aria-label="Goals sub-views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'savings'}
            data-testid="savings-goals-subview-btn"
            onClick={() => setSubView('savings')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              subView === 'savings'
                ? 'bg-[#00A86B] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>Savings Goals</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'debt'}
            data-testid="debt-payoff-subview-btn"
            onClick={() => setSubView('debt')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              subView === 'debt'
                ? 'bg-[#00A86B] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Debt Payoff</span>
          </button>
        </div>
      </div>

      {subView === 'debt' ? (
        <DebtPayoffCenter
          debts={debts}
          accounts={accounts}
          properties={properties}
          darkMode={darkMode}
          debtStrategy={debtStrategy}
          debtExtraMonthlyPayment={debtExtraMonthlyPayment}
          onChangeDebtStrategy={onChangeDebtStrategy}
          onChangeDebtExtraPayment={onChangeDebtExtraPayment}
          onSaveDebt={onSaveDebt}
          onDeleteDebt={onDeleteDebt}
          onImportDebts={onImportDebts}
        />
      ) : (
        <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Financial Goals</h1>
          <p className={`text-xs mt-0.5 ${subText}`}>
            Goals linked directly to your live Cash, Credit, and Investment accounts update automatically
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors duration-200 ${
              darkMode ? 'bg-[#171717] border-[#2E2E2E]' : 'bg-slate-50 border-slate-200'
            }`}
          >
            Monthly Goal Contributions:{' '}
            <span className="font-mono font-bold text-[#00A86B]">
              {formatCurrency(totalMonthlyContributions)}/mo
            </span>
          </div>

          <button
            onClick={openCreateModal}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white shadow-xs transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Goal</span>
          </button>
        </div>
      </div>

      {/* Goal Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {computedGoals.map((cg) => {
          const isDebtGoal = cg.goal.categoryType === 'Pay Off Debt';
          const barColor =
            cg.percentComplete >= 90
              ? 'bg-[#00A86B]'
              : isDebtGoal
              ? 'bg-[#F59E0B]'
              : 'bg-[#00A86B]';

          return (
            <div
              key={cg.goal.id}
              className={`rounded-xl border p-5 flex flex-col justify-between transition-all duration-150 ease-out ${cardBg}`}
            >
              <div>
                {/* Top row: Icon + Title + Status Badge */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        darkMode ? 'bg-[#1C1C1C]' : 'bg-slate-100'
                      }`}
                    >
                      {getGoalIcon(cg.goal.categoryType)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold leading-snug">{cg.goal.name}</h3>
                      <span className={`text-[11px] ${subText}`}>{cg.goal.categoryType}</span>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                      cg.statusLabel === 'On Track' || cg.statusLabel === 'Completed'
                        ? 'bg-[#00A86B]/15 text-[#00A86B]'
                        : 'bg-[#F59E0B]/15 text-[#F59E0B]'
                    }`}
                  >
                    {cg.statusLabel}
                  </span>
                </div>

                {/* Linked Account Pill */}
                <div
                  className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg mb-4 ${
                    darkMode ? 'bg-[#181818] text-slate-300' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5 text-[#00A86B] shrink-0" />
                  <span className="truncate font-medium">
                    {cg.linkedAccountNames.length > 0
                      ? `Linked to ${cg.linkedAccountNames.join(' + ')}`
                      : 'Custom Monthly Contribution Plan'}
                  </span>
                </div>

                {/* Progress Amounts */}
                {isDebtGoal ? (
                  <div className="mb-2.5">
                    <div className="flex items-baseline justify-between mb-1">
                      <div>
                        <div className={`text-[11px] uppercase font-semibold ${subText}`}>
                          Remaining Debt
                        </div>
                        <div className="text-xl sm:text-2xl font-bold font-mono text-[#F59E0B]">
                          {formatCurrency(cg.remainingAmount)} Remaining
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`text-[11px] uppercase font-semibold ${subText}`}>
                          Starting Debt
                        </div>
                        <div className="text-sm font-bold font-mono">
                          {formatCurrency(
                            cg.goal.startingDebt ?? cg.goal.startingDebtAmount ?? 6000
                          )}
                        </div>
                      </div>
                    </div>
                    <div className={`text-xs font-mono font-semibold ${subText}`}>
                      Paid off {formatCurrency(cg.currentAmount)} of{' '}
                      {formatCurrency(cg.goal.startingDebt ?? cg.goal.startingDebtAmount ?? 6000)}{' '}
                      · {cg.percentComplete.toFixed(1)}% Complete
                    </div>
                  </div>
                ) : (
                  <div className="flex items-baseline justify-between mb-2">
                    <div>
                      <div className={`text-[11px] uppercase font-semibold ${subText}`}>
                        Current Balance
                      </div>
                      <div className="text-2xl font-bold font-mono text-[#00A86B]">
                        {formatCurrency(cg.currentAmount)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`text-[11px] uppercase font-semibold ${subText}`}>
                        Target
                      </div>
                      <div className="text-sm font-bold font-mono">
                        {formatCurrency(cg.goal.targetAmount)}
                      </div>
                    </div>
                  </div>
                )}

                {/* Progress Bar */}
                <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-[#262626] overflow-hidden mb-1.5">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${barColor}`}
                    style={{ width: `${Math.min(100, Math.max(4, cg.percentComplete))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-bold">{cg.percentComplete.toFixed(1)}% Complete</span>
                  <span className={subText}>
                    {isDebtGoal
                      ? `${formatCurrency(cg.remainingAmount)} Remaining`
                      : `${formatCurrency(cg.remainingAmount)} to go`}
                  </span>
                </div>
              </div>

              {/* Footer: Monthly Contribution & Projected Completion Calculator */}
              <div
                className={`mt-5 pt-3.5 border-t flex items-center justify-between text-xs ${
                  darkMode ? 'border-[#262626]' : 'border-slate-200'
                }`}
              >
                <div>
                  <span className={subText}>Contribution: </span>
                  <span className="font-mono font-bold">
                    {formatCurrency(cg.goal.monthlyContribution)}/mo
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-medium text-[#00A86B]">
                    <Calendar className="w-3.5 h-3.5" />
                    Est. {cg.projectedCompletionDate}
                  </span>
                  <button
                    onClick={() => openEditModal(cg.goal)}
                    className={`underline font-semibold ml-1 cursor-pointer transition-all duration-150 ease-out ${subText} hover:text-[#00A86B]`}
                  >
                    Edit
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Goal Modal */}
      {isModalOpen && (
        <div className="modal-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div
            className={`modal-scale-fade-enter w-full max-w-lg rounded-2xl border p-6 shadow-2xl ${
              darkMode
                ? 'bg-[#121212] border-[#262626] text-slate-100'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">
                {editingGoal ? `Edit Goal: ${editingGoal.name}` : 'Create Financial Goal'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGoalForm} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Goal Type</label>
                  <select
                    value={categoryTypeInput}
                    onChange={(e) => {
                      const val = e.target.value as GoalCategoryType;
                      setCategoryTypeInput(val);
                      if (!nameInput) setNameInput(val);
                    }}
                    className={`w-full px-3 py-2 rounded-lg border ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  >
                    {GOAL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Goal Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Emergency Fund, Japan Trip"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {categoryTypeInput !== 'Pay Off Debt' && (
                  <div>
                    <label className="block font-semibold mb-1">Target Amount ($)</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={targetAmountInput}
                      onChange={(e) => setTargetAmountInput(e.target.value)}
                      className={`w-full px-3 py-2 rounded-lg border font-mono ${
                        darkMode
                          ? 'bg-[#171717] border-[#2E2E2E] text-white'
                          : 'bg-slate-50 border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold mb-1">Monthly Contribution ($)</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={monthlyContributionInput}
                    onChange={(e) => setMonthlyContributionInput(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border font-mono ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Target Date</label>
                  <input
                    type="date"
                    value={targetDateInput}
                    onChange={(e) => setTargetDateInput(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border font-mono ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
              </div>

              {/* Link Live Accounts */}
              <div>
                <label className="block font-semibold mb-1.5">
                  Link to Live Accounts (progress updates automatically on sync/import)
                </label>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {accounts.map((acc) => {
                    const checked = selectedAccountIds.includes(acc.id);
                    return (
                      <label
                        key={acc.id}
                        className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#00A86B] bg-[#00A86B]/10'
                            : darkMode
                            ? 'border-[#262626] bg-[#171717]'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAccountSelection(acc.id)}
                            className="rounded text-[#00A86B] focus:ring-[#00A86B]"
                          />
                          <div>
                            <div className="font-semibold">{acc.name}</div>
                            <div className={`text-[11px] ${subText}`}>
                              {acc.institution} · ••{acc.mask}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-bold">
                          {formatCurrency(acc.balance)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {selectedAccountIds.length === 0 && categoryTypeInput !== 'Pay Off Debt' && (
                <div>
                  <label className="block font-semibold mb-1">
                    Current Saved Amount ($) (when not linked to a dedicated account)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={savedManualInput}
                    onChange={(e) => setSavedManualInput(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border font-mono ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
              )}

              {categoryTypeInput !== 'Pay Off Debt' && (
                <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-[#262626] bg-slate-50/70 dark:bg-[#171717] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeLinkedTransfersInput}
                    onChange={(e) => setIncludeLinkedTransfersInput(e.target.checked)}
                    className="mt-0.5 rounded text-[#00A86B] focus:ring-[#00A86B]"
                  />
                  <div>
                    <div className="font-semibold text-xs">
                      Include linked transfers in goal progress
                    </div>
                    <div className={`text-[11px] ${subText}`}>
                      Adds transfers tagged to this goal from external accounts without double-counting linked account balances
                    </div>
                  </div>
                </label>
              )}

              <div className="flex items-center justify-between pt-3">
                {editingGoal ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteGoal(editingGoal.id);
                      setIsModalOpen(false);
                    }}
                    className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Goal
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white cursor-pointer"
                  >
                    Save Goal
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
