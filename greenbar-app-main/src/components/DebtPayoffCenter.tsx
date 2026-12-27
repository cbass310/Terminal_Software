import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Download,
  Edit3,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Account,
  DebtItem,
  DebtStrategy,
  DebtType,
  PropertyAsset,
} from '../types/finance';
import {
  compareDebtStrategies,
  formatShortLocalMonthYear,
} from '../utils/v12Engine';
import { formatTrendsAxisCurrency } from '../utils/financeEngine';
import { formatCurrency } from './OverviewTab';
import { InstitutionLogo } from './InstitutionLogo';

interface DebtPayoffCenterProps {
  debts: DebtItem[];
  accounts: Account[];
  properties: PropertyAsset[];
  darkMode: boolean;
  debtStrategy?: DebtStrategy;
  debtExtraMonthlyPayment?: number;
  onChangeDebtStrategy?: (next: DebtStrategy) => void;
  onChangeDebtExtraPayment?: (next: number) => void;
  onSaveDebt: (debt: DebtItem) => void;
  onDeleteDebt: (id: string) => void;
  onImportDebts: (items: DebtItem[]) => void;
}

const DEBT_TYPES: DebtType[] = [
  'Credit Card',
  'Auto Loan',
  'Student Loan',
  'Mortgage',
  'Personal Loan',
];

export const DebtPayoffCenter: React.FC<DebtPayoffCenterProps> = ({
  debts,
  accounts,
  properties,
  darkMode,
  debtStrategy,
  debtExtraMonthlyPayment,
  onChangeDebtStrategy,
  onChangeDebtExtraPayment,
  onSaveDebt,
  onDeleteDebt,
  onImportDebts,
}) => {
  const [localStrategy, setLocalStrategy] = useState<DebtStrategy>('avalanche');
  const [localExtraPayment, setLocalExtraPayment] = useState<number>(200);
  const strategy = debtStrategy ?? localStrategy;
  const extraPayment = debtExtraMonthlyPayment ?? localExtraPayment;
  const setStrategy = (next: DebtStrategy) => {
    setLocalStrategy(next);
    onChangeDebtStrategy?.(next);
  };
  const setExtraPayment = (next: number) => {
    const safe = Math.max(0, Number.isFinite(next) ? next : 0);
    setLocalExtraPayment(safe);
    onChangeDebtExtraPayment?.(safe);
  };
  const [timelineExpanded, setTimelineExpanded] = useState<boolean>(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);

  const [nameInput, setNameInput] = useState('');
  const [typeInput, setTypeInput] = useState<DebtType>('Credit Card');
  const [balanceInput, setBalanceInput] = useState('');
  const [aprInput, setAprInput] = useState('19.99');
  const [minPayInput, setMinPayInput] = useState('');

  const comparison = useMemo(
    () => compareDebtStrategies(debts, extraPayment),
    [debts, extraPayment]
  );

  const activeResult = strategy === 'avalanche' ? comparison.avalanche : comparison.snowball;
  const activeInterestSaved =
    strategy === 'avalanche' ? comparison.avalancheInterestSaved : comparison.snowballInterestSaved;
  const activeMonthsSaved =
    strategy === 'avalanche' ? comparison.avalancheMonthsSaved : comparison.snowballMonthsSaved;

  const totalDebtBalance = useMemo(
    () => Number(debts.reduce((s, d) => s + Math.max(0, d.currentBalance), 0).toFixed(2)),
    [debts]
  );

  const negAmortSet = useMemo(
    () => new Set(activeResult.negativeAmortizationDebtIds),
    [activeResult]
  );

  // Merge minimums vs selected strategy trajectories for Recharts
  const chartData = useMemo(() => {
    const maxLen = Math.max(
      comparison.minimums.trajectory.length,
      activeResult.trajectory.length
    );
    const step = maxLen > 72 ? Math.ceil(maxLen / 60) : 1;
    const rows: Array<{
      month: number;
      label: string;
      minimums: number;
      selected: number;
    }> = [];
    for (let i = 0; i < maxLen; i += step) {
      const mPt = comparison.minimums.trajectory[i];
      const sPt = activeResult.trajectory[i];
      rows.push({
        month: i,
        label: (sPt || mPt)?.label || `M${i}`,
        minimums: mPt ? mPt.remainingBalance : 0,
        selected: sPt ? sPt.remainingBalance : 0,
      });
    }
    const lastIdx = maxLen - 1;
    if (lastIdx > 0 && rows[rows.length - 1]?.month !== lastIdx) {
      const mPt = comparison.minimums.trajectory[lastIdx];
      const sPt = activeResult.trajectory[lastIdx];
      rows.push({
        month: lastIdx,
        label: (sPt || mPt)?.label || `M${lastIdx}`,
        minimums: mPt ? mPt.remainingBalance : 0,
        selected: sPt ? sPt.remainingBalance : 0,
      });
    }
    return rows;
  }, [comparison.minimums.trajectory, activeResult.trajectory]);

  const openModal = (debt?: DebtItem) => {
    if (debt) {
      setEditingDebt(debt);
      setNameInput(debt.name);
      setTypeInput(debt.type);
      setBalanceInput(String(debt.currentBalance));
      setAprInput(String(debt.apr));
      setMinPayInput(String(debt.minimumPayment));
    } else {
      setEditingDebt(null);
      setNameInput('');
      setTypeInput('Credit Card');
      setBalanceInput('');
      setAprInput('21.99');
      setMinPayInput('');
    }
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const bal = parseFloat(balanceInput);
    const apr = parseFloat(aprInput);
    const minPay = parseFloat(minPayInput);
    if (!nameInput.trim() || !Number.isFinite(bal) || bal <= 0) return;
    onSaveDebt({
      id: editingDebt?.id || `debt-${Date.now()}`,
      name: nameInput.trim(),
      type: typeInput,
      currentBalance: Number(bal.toFixed(2)),
      apr: Number.isFinite(apr) && apr >= 0 ? Number(apr.toFixed(2)) : 0,
      minimumPayment: Number.isFinite(minPay) && minPay >= 0 ? Number(minPay.toFixed(2)) : 0,
      linkedAccountId: editingDebt?.linkedAccountId,
      linkedPropertyId: editingDebt?.linkedPropertyId,
    });
    setModalOpen(false);
  };

  const handleImportExisting = () => {
    const existingAcctIds = new Set(debts.map((d) => d.linkedAccountId).filter(Boolean));
    const existingPropIds = new Set(debts.map((d) => d.linkedPropertyId).filter(Boolean));
    const imported: DebtItem[] = [];

    for (const acc of accounts) {
      if (acc.type === 'credit' && acc.balance > 0 && !existingAcctIds.has(acc.id)) {
        imported.push({
          id: `debt-acc-${acc.id}`,
          name: acc.name,
          type: 'Credit Card',
          currentBalance: Number(acc.balance.toFixed(2)),
          apr: 21.99,
          minimumPayment: Number(Math.max(25, acc.balance * 0.025).toFixed(2)),
          linkedAccountId: acc.id,
        });
      }
    }
    for (const prop of properties) {
      if (prop.mortgageBalance > 0 && !existingPropIds.has(prop.id)) {
        imported.push({
          id: `debt-prop-${prop.id}`,
          name: `${prop.name} Mortgage`,
          type: 'Mortgage',
          currentBalance: Number(prop.mortgageBalance.toFixed(2)),
          apr: 6.5,
          minimumPayment: Number(Math.max(200, prop.mortgageBalance * 0.0063).toFixed(2)),
          linkedPropertyId: prop.id,
        });
      }
    }
    if (imported.length > 0) onImportDebts(imported);
  };

  const importableCount = useMemo(() => {
    const existingAcctIds = new Set(debts.map((d) => d.linkedAccountId).filter(Boolean));
    const existingPropIds = new Set(debts.map((d) => d.linkedPropertyId).filter(Boolean));
    const cc = accounts.filter(
      (a) => a.type === 'credit' && a.balance > 0 && !existingAcctIds.has(a.id)
    ).length;
    const mp = properties.filter(
      (p) => p.mortgageBalance > 0 && !existingPropIds.has(p.id)
    ).length;
    return cc + mp;
  }, [accounts, properties, debts]);

  const cardClass = darkMode
    ? 'bg-[#111A2E] border-[#1E293B] text-slate-100'
    : 'bg-white border-[#E2E8F0] text-[#0F172A] shadow-xs';

  return (
    <div className="space-y-5" data-testid="debt-payoff-center">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Debt Payoff Center</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compare Debt Avalanche (lowest interest) vs. Debt Snowball (fastest first win)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {importableCount > 0 && (
            <button
              type="button"
              data-testid="import-greenbar-debts-btn"
              onClick={handleImportExisting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#00A86B]" />
              <span>Import {importableCount} from GreenBar</span>
            </button>
          )}
          <button
            type="button"
            data-testid="add-debt-btn"
            onClick={() => openModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Debt</span>
          </button>
        </div>
      </div>

      {/* Extra Monthly Payment + Strategy Switcher */}
      <div className={`rounded-xl border p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center ${cardClass}`}>
        <div className="md:col-span-7 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="extra-debt-payment" className="text-xs font-bold">
              Extra Monthly Payment
            </label>
            <div className="flex items-center gap-1">
              <span className="text-xs text-slate-400">$</span>
              <input
                id="extra-debt-payment"
                type="number"
                min="0"
                step="25"
                value={extraPayment}
                onChange={(e) => setExtraPayment(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-24 px-2 py-1 text-xs font-mono font-bold bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded tabular-nums text-right"
              />
              <span className="text-xs text-slate-400">/mo</span>
            </div>
          </div>
          <input
            type="range"
            min="0"
            max="2000"
            step="25"
            value={Math.min(2000, extraPayment)}
            onChange={(e) => setExtraPayment(Number(e.target.value))}
            className="w-full accent-[#00A86B] cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-mono">
            <span>$0</span>
            <span>$500</span>
            <span>$1,000</span>
            <span>$1,500</span>
            <span>$2,000+</span>
          </div>
        </div>

        <div className="md:col-span-5 flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Active Strategy
          </span>
          <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B]">
            <button
              type="button"
              data-testid="strategy-avalanche-btn"
              onClick={() => setStrategy('avalanche')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                strategy === 'avalanche'
                  ? 'bg-[#00A86B] text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Avalanche (APR)
            </button>
            <button
              type="button"
              data-testid="strategy-snowball-btn"
              onClick={() => setStrategy('snowball')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                strategy === 'snowball'
                  ? 'bg-[#00A86B] text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Snowball (Balance)
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {debts.length === 0 ? (
        <div className={`rounded-xl border border-dashed p-8 text-center space-y-3 ${cardClass}`}>
          <CreditCard className="w-8 h-8 mx-auto text-[#00A86B]" />
          <div className="text-sm font-bold">No Debts Added Yet</div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Add credit cards, auto loans, student loans, or import existing balances from your GreenBar accounts to compare Avalanche vs. Snowball payoff timelines.
          </p>
        </div>
      ) : (
        <>
          {/* Side-by-Side Comparison KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={`rounded-xl border p-4 ${cardClass}`}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Estimated Debt-Free Date
              </div>
              <div className="mt-1 text-xl font-bold text-[#00A86B] dark:text-[#10B981]">
                {activeResult.estimatedDebtFreeDate
                  ? formatShortLocalMonthYear(activeResult.estimatedDebtFreeDate)
                  : activeResult.hitCap
                  ? '50+ Years'
                  : '—'}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {activeResult.monthsToPayoff} months
                {activeMonthsSaved > 0 && (
                  <span className="font-semibold text-[#00A86B]">
                    {' '}({activeMonthsSaved} mo saved vs. minimums)
                  </span>
                )}
              </div>
            </div>

            <div className={`rounded-xl border p-4 ${cardClass}`}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Total Interest Paid
              </div>
              <div className="mt-1 text-xl font-bold tabular-nums">
                {formatCurrency(activeResult.totalInterestPaid, false)}
              </div>
              <div className="mt-1 text-xs text-[#00A86B] font-semibold">
                {activeInterestSaved > 0
                  ? `Saves ${formatCurrency(activeInterestSaved, false)} vs. minimums`
                  : `Total balance: ${formatCurrency(totalDebtBalance, false)}`}
              </div>
            </div>

            <div className={`rounded-xl border p-4 ${cardClass}`}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5 text-amber-500" />
                <span>First Win Comparison</span>
              </div>
              <div className="mt-1.5 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Avalanche:</span>
                  <span className="font-semibold truncate">
                    {comparison.avalanche.firstWinDebtName
                      ? `${comparison.avalanche.firstWinDebtName} (mo ${comparison.avalanche.firstWinMonth})`
                      : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Snowball:</span>
                  <span className="font-semibold truncate">
                    {comparison.snowball.firstWinDebtName
                      ? `${comparison.snowball.firstWinDebtName} (mo ${comparison.snowball.firstWinMonth})`
                      : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Payoff Trajectory Chart */}
          <div className={`rounded-xl border p-4 ${cardClass}`}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#00A86B]" />
                <span>Payoff Trajectory: Minimums Only vs. {strategy === 'avalanche' ? 'Avalanche' : 'Snowball'}</span>
              </h3>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#1E293B' : '#E2E8F0'} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: darkMode ? '#94A3B8' : '#64748B' }}
                    minTickGap={24}
                  />
                  <YAxis
                    tickFormatter={(v) => formatTrendsAxisCurrency(Number(v))}
                    tick={{ fontSize: 10, fill: darkMode ? '#94A3B8' : '#64748B' }}
                    width={58}
                  />
                  <Tooltip
                    formatter={(value: unknown) => formatCurrency(Number(value), false)}
                    contentStyle={{
                      backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                      borderColor: darkMode ? '#1E293B' : '#E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area
                    type="monotone"
                    dataKey="minimums"
                    name="Minimums Only"
                    stroke="#94A3B8"
                    fill="#94A3B8"
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="selected"
                    name={strategy === 'avalanche' ? 'Avalanche Plan' : 'Snowball Plan'}
                    stroke="#00A86B"
                    fill="#00A86B"
                    fillOpacity={0.22}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Debt Roster */}
          <div className={`rounded-xl border p-4 space-y-3 ${cardClass}`}>
            <h3 className="text-sm font-bold">Your Debts ({debts.length})</h3>
            <div className="space-y-2.5">
              {debts.map((debt) => {
                const isNegAmort = negAmortSet.has(debt.id);
                const linkedAcc = debt.linkedAccountId
                  ? accounts.find((a) => a.id === debt.linkedAccountId)
                  : undefined;
                return (
                  <div
                    key={debt.id}
                    className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      isNegAmort
                        ? 'border-red-400/70 bg-red-50/40 dark:bg-red-950/20'
                        : 'border-[#E2E8F0] dark:border-[#1E293B]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <InstitutionLogo
                          institutionId={linkedAcc?.institutionId}
                          institutionName={linkedAcc?.institution}
                          accountName={linkedAcc?.name || debt.name}
                          accountType={debt.type === 'Credit Card' ? 'credit' : 'cash'}
                          accountSubtype={debt.type === 'Credit Card' ? 'credit_card' : undefined}
                          size={22}
                        />
                        <span className="text-sm font-bold truncate">{debt.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0B111E] text-slate-500 dark:text-slate-400 font-semibold">
                          {debt.type}
                        </span>
                        {isNegAmort && (
                          <span
                            data-testid={`neg-amort-warning-${debt.id}`}
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            Minimum payment does not cover monthly interest
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {debt.apr.toFixed(2)}% APR · Min {formatCurrency(debt.minimumPayment)}/mo
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-mono font-bold tabular-nums">
                        {formatCurrency(debt.currentBalance)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openModal(debt)}
                        aria-label={`Edit ${debt.name}`}
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDebt(debt.id)}
                        aria-label={`Delete ${debt.name}`}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collapsible Payoff Order Timeline */}
          <div className={`rounded-xl border p-4 ${cardClass}`}>
            <button
              type="button"
              onClick={() => setTimelineExpanded((p) => !p)}
              className="w-full flex items-center justify-between text-sm font-bold cursor-pointer"
            >
              <span>Per-Debt Payoff Order Timeline ({strategy === 'avalanche' ? 'Avalanche' : 'Snowball'})</span>
              {timelineExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {timelineExpanded && (
              <div className="mt-3 space-y-2">
                {activeResult.timeline.map((entry, idx) => (
                  <div
                    key={entry.debtId}
                    className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B]"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-[#00A86B] mr-2">#{idx + 1}</span>
                      <span className="font-semibold">{entry.name}</span>
                      <span className="ml-2 text-slate-400">
                        ({entry.apr.toFixed(2)}% APR · {formatCurrency(entry.totalInterestPaid, false)} interest)
                      </span>
                    </div>
                    <div className="font-mono font-bold shrink-0">
                      {entry.payoffDate
                        ? `${formatShortLocalMonthYear(entry.payoffDate)} (mo ${entry.payoffMonth})`
                        : 'Uncovered'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Add / Edit Debt Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{editingDebt ? 'Edit Debt' : 'Add Debt'}</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Debt Name</label>
              <input
                type="text"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Chase Sapphire, Auto Loan"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Type</label>
                <select
                  value={typeInput}
                  onChange={(e) => setTypeInput(e.target.value as DebtType)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
                >
                  {DEBT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Current Balance ($)</label>
                <input
                  type="number"
                  required
                  step="0.01"
                  min="0.01"
                  value={balanceInput}
                  onChange={(e) => setBalanceInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">APR (%)</label>
                <input
                  type="number"
                  required
                  step="0.01"
                  min="0"
                  max="99"
                  value={aprInput}
                  onChange={(e) => setAprInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Minimum Payment ($/mo)</label>
                <input
                  type="number"
                  required
                  step="0.01"
                  min="0"
                  value={minPayInput}
                  onChange={(e) => setMinPayInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#00A86B] hover:bg-[#008f5a] text-white cursor-pointer"
              >
                Save Debt
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
