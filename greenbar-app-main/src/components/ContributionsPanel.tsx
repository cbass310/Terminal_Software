import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Edit3,
  Link2,
  Plus,
  Search,
  Target,
  TrendingUp,
  Unlink,
  X,
} from 'lucide-react';
import type {
  Account,
  ContributionTargetConfig,
  ContributionTargetSummary,
  FinancialGoal,
  Transaction,
} from '../types/finance';
import { CURRENT_MONTH_PREFIX } from '../utils/demoData';
import {
  computeContributionTrackerSummaries,
  formatYearMonthShort,
  resolveDefaultContributionDirection,
  resolveTransactionKind,
} from '../utils/financeEngine';
import { InstitutionLogo } from './InstitutionLogo';
import { formatCurrency } from './OverviewTab';

interface ContributionsPanelProps {
  transactions: Transaction[];
  accounts: Account[];
  goals: FinancialGoal[];
  contributionTargets: ContributionTargetConfig[];
  selectedMonthPrefix?: string;
  onSaveContributionTargetConfig: (config: ContributionTargetConfig) => void;
  onLinkTransactionsToTarget: (
    txLinks: Array<{
      txId: string;
      direction: 'contribution' | 'withdrawal';
    }>,
    targetType: 'goal' | 'investment',
    targetId: string
  ) => void;
  onUnlinkTransactionTarget: (txId: string) => void;
}

export const ContributionsPanel: React.FC<ContributionsPanelProps> = ({
  transactions,
  accounts,
  goals,
  contributionTargets,
  selectedMonthPrefix = CURRENT_MONTH_PREFIX,
  onSaveContributionTargetConfig,
  onLinkTransactionsToTarget,
  onUnlinkTransactionTarget,
}) => {
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [editingTarget, setEditingTarget] = useState<ContributionTargetSummary | null>(null);
  const [monthlyInput, setMonthlyInput] = useState('');
  const [annualInput, setAnnualInput] = useState('');

  // Bulk "+ Link Transfers" modal state
  const [bulkLinkTarget, setBulkLinkTarget] = useState<ContributionTargetSummary | null>(null);
  const [bulkSearch, setBulkSearch] = useState('');
  const [selectedDirections, setSelectedDirections] = useState<
    Record<string, 'contribution' | 'withdrawal'>
  >({});

  const tracker = useMemo(
    () =>
      computeContributionTrackerSummaries({
        transactions,
        accounts,
        goals,
        contributionTargets,
        monthKey: selectedMonthPrefix,
      }),
    [transactions, accounts, goals, contributionTargets, selectedMonthPrefix]
  );

  const unlinkedTransferCandidates = useMemo(() => {
    const q = bulkSearch.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (tx.contributionTargetId) return false;
        const kind = resolveTransactionKind(tx, accounts);
        if (kind !== 'transfer_in' && kind !== 'transfer_out') return false;
        if (!q) return true;
        return (
          tx.cleanMerchant.toLowerCase().includes(q) ||
          tx.rawDescription.toLowerCase().includes(q) ||
          tx.accountName.toLowerCase().includes(q) ||
          tx.date.includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, accounts, bulkSearch]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const openEditTargetModal = (summary: ContributionTargetSummary) => {
    setEditingTarget(summary);
    setMonthlyInput(summary.monthlyTarget > 0 ? String(summary.monthlyTarget) : '');
    setAnnualInput(summary.annualLimit > 0 ? String(summary.annualLimit) : '');
  };

  const handleSaveTargetTargets = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTarget) return;
    const m = Math.max(0, Number((parseFloat(monthlyInput) || 0).toFixed(2)));
    const a = Math.max(0, Number((parseFloat(annualInput) || 0).toFixed(2)));
    onSaveContributionTargetConfig({
      id: editingTarget.key,
      targetType: editingTarget.targetType,
      targetId: editingTarget.targetId,
      monthlyTarget: m,
      annualLimit: a,
      updatedAt: new Date().toISOString(),
    });
    setEditingTarget(null);
  };

  const openBulkLinkModal = (summary: ContributionTargetSummary) => {
    setBulkLinkTarget(summary);
    setBulkSearch('');
    setSelectedDirections({});
  };

  const toggleCandidateSelection = (tx: Transaction) => {
    setSelectedDirections((prev) => {
      if (prev[tx.id]) {
        const next = { ...prev };
        delete next[tx.id];
        return next;
      }
      const acc = accounts.find((a) => a.id === tx.accountId);
      const kind = resolveTransactionKind(tx, accounts);
      return {
        ...prev,
        [tx.id]: resolveDefaultContributionDirection(acc, kind),
      };
    });
  };

  const flipCandidateDirection = (txId: string) => {
    setSelectedDirections((prev) => {
      const curr = prev[txId];
      if (!curr) return prev;
      return {
        ...prev,
        [txId]: curr === 'contribution' ? 'withdrawal' : 'contribution',
      };
    });
  };

  const handleConfirmBulkLink = () => {
    if (!bulkLinkTarget) return;
    const links = Object.entries(selectedDirections).map(([txId, direction]) => ({
      txId,
      direction,
    }));
    if (links.length === 0) return;
    onLinkTransactionsToTarget(links, bulkLinkTarget.targetType, bulkLinkTarget.targetId);
    setBulkLinkTarget(null);
    setSelectedDirections({});
  };

  const goalSummaries = tracker.summaries.filter((s) => s.targetType === 'goal');
  const investmentSummaries = tracker.summaries.filter((s) => s.targetType === 'investment');

  const renderCard = (summary: ContributionTargetSummary) => {
    const isExpanded = Boolean(expandedKeys[summary.key]);
    const statusBadgeClass =
      summary.budgetStatusLabel === 'Target Met' ||
      summary.budgetStatusLabel === 'On Track' ||
      summary.budgetStatusLabel === 'Active'
        ? 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/50 dark:text-[#10B981]'
        : summary.budgetStatusLabel === 'Net Withdrawal'
        ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-[#EF4444]'
        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';

    return (
      <div
        key={summary.key}
        data-testid={`contribution-card-${summary.targetType}-${summary.targetId}`}
        className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {summary.targetType === 'investment' ? (
              <InstitutionLogo
                institutionId={summary.institutionId}
                institutionName={summary.subtitle}
                accountName={summary.name}
                accountType={summary.accountType || 'investment'}
                accountSubtype={summary.accountSubtype || 'brokerage'}
                size={36}
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-[#00A86B]/20 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center shrink-0">
                <Target className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  {summary.name}
                </h4>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadgeClass}`}
                >
                  {summary.budgetStatusLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {summary.targetType === 'investment' ? 'Investment Account' : 'Savings Goal'} ·{' '}
                {summary.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              data-testid={`edit-contribution-target-btn-${summary.targetId}`}
              onClick={() => openEditTargetModal(summary)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:border-[#00A86B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Targets</span>
            </button>
            <button
              type="button"
              data-testid={`bulk-link-transfers-btn-${summary.targetId}`}
              onClick={() => openBulkLinkModal(summary)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Link Transfers</span>
            </button>
          </div>
        </div>

        {/* 3 Metrics Strip */}
        <div className="grid grid-cols-3 gap-2.5 pt-1 text-xs tabular-nums">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0]/70 dark:border-[#1E293B]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {formatYearMonthShort(selectedMonthPrefix)} Net
            </div>
            <div
              className={`mt-0.5 text-sm font-extrabold ${
                summary.monthlyNet < 0
                  ? 'text-red-600 dark:text-[#EF4444]'
                  : 'text-[#00A86B] dark:text-[#10B981]'
              }`}
            >
              {summary.monthlyNet < 0 ? '-' : '+'}
              {formatCurrency(Math.abs(summary.monthlyNet))}
            </div>
            {summary.monthlyTarget > 0 && (
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                of {formatCurrency(summary.monthlyTarget)}/mo
              </div>
            )}
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0]/70 dark:border-[#1E293B]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {selectedMonthPrefix.slice(0, 4)} YTD Net
            </div>
            <div
              className={`mt-0.5 text-sm font-extrabold ${
                summary.ytdNet < 0
                  ? 'text-red-600 dark:text-[#EF4444]'
                  : 'text-[#0F172A] dark:text-slate-100'
              }`}
            >
              {summary.ytdNet < 0 ? '-' : '+'}
              {formatCurrency(Math.abs(summary.ytdNet))}
            </div>
            {summary.annualLimit > 0 && (
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                of {formatCurrency(summary.annualLimit)}/yr
              </div>
            )}
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0]/70 dark:border-[#1E293B]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              All-Time Net
            </div>
            <div
              className={`mt-0.5 text-sm font-extrabold ${
                summary.allTimeNet < 0
                  ? 'text-red-600 dark:text-[#EF4444]'
                  : 'text-[#0F172A] dark:text-slate-100'
              }`}
            >
              {summary.allTimeNet < 0 ? '-' : '+'}
              {formatCurrency(Math.abs(summary.allTimeNet))}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              {summary.linkedTransactionCount} linked tx
            </div>
          </div>
        </div>

        {/* Progress Bars */}
        {(summary.monthlyProgressPercent !== null || summary.annualProgressPercent !== null) && (
          <div className="space-y-2 pt-1">
            {summary.monthlyProgressPercent !== null && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Monthly Target Progress</span>
                  <span className="font-semibold text-[#0F172A] dark:text-slate-200">
                    {summary.monthlyProgressPercent}%
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#00A86B] dark:bg-[#10B981] rounded-full transition-all duration-500"
                    style={{ width: `${summary.monthlyProgressPercent}%` }}
                  />
                </div>
              </div>
            )}
            {summary.annualProgressPercent !== null && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Annual Contribution Goal</span>
                  <span className="font-semibold text-[#0F172A] dark:text-slate-200">
                    {summary.annualProgressPercent}%
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-500 dark:bg-teal-400 rounded-full transition-all duration-500"
                    style={{ width: `${summary.annualProgressPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Expandable Linked Transfers Ledger */}
        <div className="pt-2 border-t border-slate-100 dark:border-[#1E293B]">
          <button
            type="button"
            data-testid={`toggle-contribution-ledger-${summary.targetId}`}
            onClick={() => toggleExpand(summary.key)}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#00A86B] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />
              Linked Transfers Ledger ({summary.linkedTransactionCount})
            </span>
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {isExpanded && (
            <div className="mt-3 space-y-2 max-h-60 overflow-y-auto pr-1">
              {summary.linkedTransactions.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  No transfers linked yet. Click <strong>+ Link Transfers</strong> to attach past checking or brokerage transfers.
                </div>
              ) : (
                summary.linkedTransactions.map((tx) => {
                  const txAcc = accounts.find((a) => a.id === tx.accountId);
                  const dir =
                    tx.contributionDirection ||
                    resolveDefaultContributionDirection(
                      txAcc,
                      resolveTransactionKind(tx, accounts)
                    );
                  const isWithdrawal = dir === 'withdrawal';
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0]/70 dark:border-[#1E293B] text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                            {tx.cleanMerchant}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                              isWithdrawal
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/50 dark:text-[#10B981]'
                            }`}
                          >
                            {isWithdrawal ? (
                              <ArrowDownLeft className="w-2.5 h-2.5" />
                            ) : (
                              <ArrowUpRight className="w-2.5 h-2.5" />
                            )}
                            {isWithdrawal ? 'Withdrawal' : 'Contribution'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {tx.date} · {tx.accountName}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-bold tabular-nums ${
                            isWithdrawal
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-[#00A86B] dark:text-[#10B981]'
                          }`}
                        >
                          {isWithdrawal ? '-' : '+'}
                          {formatCurrency(tx.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUnlinkTransactionTarget(tx.id)}
                          title="Unlink transfer from target"
                          aria-label={`Unlink ${tx.cleanMerchant}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div data-testid="contributions-tracker-panel" className="space-y-6">
      {/* KPI Header Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {formatYearMonthShort(selectedMonthPrefix)} Net Contributed
          </div>
          <div
            data-testid="contributions-kpi-monthly-net"
            className="mt-1 text-xl font-extrabold text-[#00A86B] dark:text-[#10B981] tabular-nums"
          >
            {tracker.totalMonthlyNet < 0 ? '-' : '+'}
            {formatCurrency(Math.abs(tracker.totalMonthlyNet))}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Planned {formatCurrency(tracker.totalMonthlyPlanned)}/mo
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {selectedMonthPrefix.slice(0, 4)} YTD Net
          </div>
          <div
            data-testid="contributions-kpi-ytd-net"
            className="mt-1 text-xl font-extrabold text-[#0F172A] dark:text-slate-100 tabular-nums"
          >
            {tracker.totalYtdNet < 0 ? '-' : '+'}
            {formatCurrency(Math.abs(tracker.totalYtdNet))}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Year-to-date net inflows
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            All-Time Net Contributed
          </div>
          <div
            data-testid="contributions-kpi-alltime-net"
            className="mt-1 text-xl font-extrabold text-[#0F172A] dark:text-slate-100 tabular-nums"
          >
            {tracker.totalAllTimeNet < 0 ? '-' : '+'}
            {formatCurrency(Math.abs(tracker.totalAllTimeNet))}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Excluded from Expense &amp; Wage totals
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Linked Transfers
          </div>
          <div className="mt-1 text-xl font-extrabold text-[#0F172A] dark:text-slate-100 tabular-nums">
            {tracker.totalLinkedTransactions}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Across {tracker.summaries.length} goals &amp; accounts
          </div>
        </div>
      </div>

      {/* Investment Accounts */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#00A86B]" />
            <span>Investment Accounts ({investmentSummaries.length})</span>
          </h3>
        </div>
        {investmentSummaries.length === 0 ? (
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 text-xs text-slate-500 dark:text-slate-400">
            Add an Investment / Brokerage account (Roth IRA, 401k, Brokerage) to track monthly and annual contributions here.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {investmentSummaries.map(renderCard)}
          </div>
        )}
      </section>

      {/* Savings Goals */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
            <Target className="w-4 h-4 text-[#00A86B]" />
            <span>Savings Goals ({goalSummaries.length})</span>
          </h3>
        </div>
        {goalSummaries.length === 0 ? (
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 text-xs text-slate-500 dark:text-slate-400">
            Create a Savings Goal in the Goals tab to track linked transfers against monthly &amp; annual contribution targets.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {goalSummaries.map(renderCard)}
          </div>
        )}
      </section>

      {/* Edit Monthly / Annual Target Modal */}
      {editingTarget && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-[#0F172A] dark:text-slate-100 truncate">
                Contribution Targets · {editingTarget.name}
              </h4>
              <button
                type="button"
                onClick={() => setEditingTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTargetTargets} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Monthly Target ($)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  data-testid="contribution-monthly-target-input"
                  value={monthlyInput}
                  onChange={(e) => setMonthlyInput(e.target.value)}
                  placeholder="e.g., 583.33"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Syncs with Budget → Goals &amp; Contributions automatically
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Annual Limit / Goal ($)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  data-testid="contribution-annual-limit-input"
                  value={annualInput}
                  onChange={(e) => setAnnualInput(e.target.value)}
                  placeholder="e.g., 7000.00 (IRA limit)"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTarget(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-contribution-target-btn"
                  className="px-4 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
                >
                  Save Targets
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk "+ Link Transfers" Modal */}
      {bulkLinkTarget && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          data-testid="bulk-link-transfers-modal"
        >
          <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-xl w-full p-5 space-y-4 shadow-2xl max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-base font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  Link Transfers to {bulkLinkTarget.name}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Attach unlinked Transfer In / Transfer Out transactions without affecting Expenses or Wages
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkLinkTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={bulkSearch}
                onChange={(e) => setBulkSearch(e.target.value)}
                placeholder="Search merchant, account, or YYYY-MM-DD..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[160px]">
              {unlinkedTransferCandidates.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No unlinked Transfer In / Transfer Out transactions match your filter.
                </div>
              ) : (
                unlinkedTransferCandidates.map((tx) => {
                  const selectedDir = selectedDirections[tx.id];
                  const isChecked = Boolean(selectedDir);
                  const txAcc = accounts.find((a) => a.id === tx.accountId);
                  const defaultDir = resolveDefaultContributionDirection(
                    txAcc,
                    resolveTransactionKind(tx, accounts)
                  );
                  const activeDir = selectedDir || defaultDir;

                  return (
                    <div
                      key={tx.id}
                      onClick={() => toggleCandidateSelection(tx)}
                      className={`p-3 rounded-lg border cursor-pointer transition-colors flex flex-wrap items-center justify-between gap-2 text-xs ${
                        isChecked
                          ? 'border-[#00A86B] bg-emerald-50/60 dark:bg-emerald-950/30'
                          : 'border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/60 dark:bg-[#0B111E]/60 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="rounded text-[#00A86B] focus:ring-[#00A86B]"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                            {tx.cleanMerchant}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {tx.date} · {tx.accountName}
                          </div>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isChecked && (
                          <button
                            type="button"
                            onClick={() => flipCandidateDirection(tx.id)}
                            className={`px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer border ${
                              activeDir === 'withdrawal'
                                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60'
                                : 'bg-emerald-50 text-[#00A86B] border-emerald-200 dark:bg-emerald-950/50 dark:text-[#10B981] dark:border-emerald-800/60'
                            }`}
                          >
                            {activeDir === 'withdrawal' ? '− Withdrawal' : '+ Contribution'}
                          </button>
                        )}
                        <span className="font-bold tabular-nums text-[#0F172A] dark:text-slate-100">
                          {formatCurrency(tx.amount)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-[#1E293B]">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {Object.keys(selectedDirections).length} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkLinkTarget(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Object.keys(selectedDirections).length === 0}
                  data-testid="confirm-bulk-link-transfers-btn"
                  onClick={handleConfirmBulkLink}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] disabled:opacity-40 rounded-lg cursor-pointer"
                >
                  Link Selected
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface InvestmentContributionsSummaryProps {
  transactions: Transaction[];
  accounts: Account[];
  goals: FinancialGoal[];
  contributionTargets: ContributionTargetConfig[];
  selectedMonthPrefix?: string;
  onOpenContributionsTracker?: () => void;
}

export const InvestmentContributionsSummary: React.FC<
  InvestmentContributionsSummaryProps
> = ({
  transactions,
  accounts,
  goals,
  contributionTargets,
  selectedMonthPrefix = CURRENT_MONTH_PREFIX,
  onOpenContributionsTracker,
}) => {
  const investmentSummaries = useMemo(() => {
    const tracker = computeContributionTrackerSummaries({
      transactions,
      accounts,
      goals,
      contributionTargets,
      monthKey: selectedMonthPrefix,
    });
    return tracker.summaries.filter((s) => s.targetType === 'investment');
  }, [transactions, accounts, goals, contributionTargets, selectedMonthPrefix]);

  if (investmentSummaries.length === 0) return null;

  return (
    <div
      data-testid="investment-contributions-summary-card"
      className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#00A86B]" />
            <span>Investment Contributions Summary</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Net linked transfers across your investment accounts ({formatYearMonthShort(selectedMonthPrefix)} &amp; YTD)
          </p>
        </div>
        {onOpenContributionsTracker && (
          <button
            type="button"
            data-testid="open-contributions-from-investments-btn"
            onClick={onOpenContributionsTracker}
            className="text-xs font-bold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
          >
            Manage in Savings → Contributions
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {investmentSummaries.map((s) => (
          <div
            key={s.key}
            className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0]/80 dark:border-[#1E293B] space-y-2 text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <InstitutionLogo
                institutionId={s.institutionId}
                institutionName={s.subtitle}
                accountName={s.name}
                accountType={s.accountType || 'investment'}
                accountSubtype={s.accountSubtype || 'brokerage'}
                size={24}
              />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  {s.name}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {s.linkedTransactionCount} linked tx
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 tabular-nums pt-1 border-t border-slate-200/70 dark:border-[#1E293B]">
              <div>
                <div className="text-[10px] text-slate-400">Month</div>
                <div className="font-bold text-[#00A86B] dark:text-[#10B981]">
                  {s.monthlyNet < 0 ? '-' : '+'}
                  {formatCurrency(Math.abs(s.monthlyNet))}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">YTD</div>
                <div className="font-bold text-[#0F172A] dark:text-slate-100">
                  {s.ytdNet < 0 ? '-' : '+'}
                  {formatCurrency(Math.abs(s.ytdNet))}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">All-Time</div>
                <div className="font-bold text-[#0F172A] dark:text-slate-100">
                  {s.allTimeNet < 0 ? '-' : '+'}
                  {formatCurrency(Math.abs(s.allTimeNet))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
