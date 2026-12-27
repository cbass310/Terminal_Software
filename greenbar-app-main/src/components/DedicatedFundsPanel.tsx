import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  DollarSign,
  GraduationCap,
  Heart,
  Home,
  Lock,
  Pencil,
  Plane,
  Plus,
  Receipt,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Account,
  DedicatedFund,
  DedicatedFundActivityEntry,
  DedicatedFundComputedLedger,
  DedicatedFundIconKey,
  Transaction,
} from '../types/finance';
import {
  computeCashAvailabilityBreakdown,
  computeDedicatedFundLedgers,
  resolveTransactionKind,
} from '../utils/financeEngine';
import { formatCurrency } from './OverviewTab';

interface DedicatedFundsPanelProps {
  dedicatedFunds: DedicatedFund[];
  transactions: Transaction[];
  accounts: Account[];
  initialSeedTransaction?: Transaction | null;
  onClearSeedTransaction?: () => void;
  onSaveDedicatedFund: (fund: DedicatedFund, linkTransactionIds?: string[]) => void;
  onDeleteDedicatedFund: (fundId: string) => void;
  onLinkTransactionsToFund: (fundId: string, txIds: string[]) => void;
  onUnlinkTransactionFromFund: (txId: string) => void;
}

const FUND_COLOR_OPTIONS = [
  '#10b981',
  '#0ea5e9',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#14b8a6',
];

const FUND_ICON_OPTIONS: Array<{ key: DedicatedFundIconKey; label: string }> = [
  { key: 'vault', label: 'Vault' },
  { key: 'shield', label: 'Shield' },
  { key: 'home', label: 'Home' },
  { key: 'car', label: 'Auto' },
  { key: 'plane', label: 'Travel' },
  { key: 'heart', label: 'Health / Family' },
  { key: 'graduation', label: 'Tuition' },
  { key: 'sparkles', label: 'Custom Goal' },
];

const FundIconBadge: React.FC<{
  iconKey: string;
  color: string;
  className?: string;
}> = ({ iconKey, color, className = 'w-4 h-4' }) => {
  const IconComp =
    iconKey === 'shield'
      ? Shield
      : iconKey === 'home'
      ? Home
      : iconKey === 'car'
      ? Car
      : iconKey === 'plane'
      ? Plane
      : iconKey === 'heart'
      ? Heart
      : iconKey === 'graduation'
      ? GraduationCap
      : iconKey === 'sparkles'
      ? Sparkles
      : Lock;

  return (
    <div
      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border"
      style={{
        backgroundColor: `${color}18`,
        borderColor: `${color}45`,
        color,
      }}
    >
      <IconComp className={className} />
    </div>
  );
};

export const DedicatedFundsPanel: React.FC<DedicatedFundsPanelProps> = ({
  dedicatedFunds,
  transactions,
  accounts,
  initialSeedTransaction = null,
  onClearSeedTransaction,
  onSaveDedicatedFund,
  onDeleteDedicatedFund,
  onLinkTransactionsToFund,
  onUnlinkTransactionFromFund,
}) => {
  const [showArchived, setShowArchived] = useState(false);
  const [expandedLedgers, setExpandedLedgers] = useState<Record<string, boolean>>({});

  // Create / Edit Modal State
  const [showFundModal, setShowFundModal] = useState(false);
  const [editingFund, setEditingFund] = useState<DedicatedFund | null>(null);
  const [fundName, setFundName] = useState('');
  const [fundDescription, setFundDescription] = useState('');
  const [fundColor, setFundColor] = useState(FUND_COLOR_OPTIONS[0]);
  const [fundIcon, setFundIcon] = useState<DedicatedFundIconKey>('vault');
  const [fundTarget, setFundTarget] = useState('');
  const [fundExcludeFromGeneral, setFundExcludeFromGeneral] = useState(true);
  const [seedTxIds, setSeedTxIds] = useState<string[]>([]);
  const [seedSearch, setSeedSearch] = useState('');
  const [fundError, setFundError] = useState('');

  // Link Existing Transactions Modal State ('income' | 'expense' | 'refund')
  const [linkModalState, setLinkModalState] = useState<{
    fundId: string;
    fundName: string;
    mode: 'income' | 'expense' | 'refund';
  } | null>(null);
  const [selectedLinkTxIds, setSelectedLinkTxIds] = useState<string[]>([]);
  const [linkSearch, setLinkSearch] = useState('');

  // Delete confirmation modal state
  const [deleteTargetFund, setDeleteTargetFund] = useState<DedicatedFundComputedLedger | null>(null);

  const ledgers = useMemo(
    () => computeDedicatedFundLedgers(dedicatedFunds, transactions, accounts),
    [dedicatedFunds, transactions, accounts]
  );

  const cashBreakdown = useMemo(
    () => computeCashAvailabilityBreakdown(accounts, dedicatedFunds, transactions),
    [accounts, dedicatedFunds, transactions]
  );

  const activeLedgers = useMemo(
    () => ledgers.filter((l) => !l.fund.isArchived),
    [ledgers]
  );
  const archivedLedgers = useMemo(
    () => ledgers.filter((l) => Boolean(l.fund.isArchived)),
    [ledgers]
  );

  const unlinkedIncomeTxs = useMemo(
    () =>
      transactions
        .filter((tx) => {
          if (tx.dedicatedFundId) return false;
          const k = resolveTransactionKind(tx, accounts);
          return k === 'income' || k === 'transfer_in';
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions, accounts]
  );

  const unlinkedExpenseTxs = useMemo(
    () =>
      transactions
        .filter((tx) => {
          if (tx.dedicatedFundId) return false;
          const k = resolveTransactionKind(tx, accounts);
          return k === 'expense' || k === 'transfer_out';
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions, accounts]
  );

  const unlinkedRefundTxs = useMemo(
    () =>
      transactions
        .filter((tx) => {
          if (tx.dedicatedFundId) return false;
          const k = resolveTransactionKind(tx, accounts);
          return k === 'refund' || Boolean(tx.isReimbursement);
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions, accounts]
  );

  const openCreateModal = (seedTx?: Transaction | null) => {
    setEditingFund(null);
    setFundName(seedTx ? `${seedTx.cleanMerchant} Fund` : '');
    setFundDescription(seedTx ? `Ring-fenced from ${seedTx.date} deposit` : '');
    setFundColor(FUND_COLOR_OPTIONS[0]);
    setFundIcon('vault');
    setFundTarget(seedTx ? String(seedTx.amount) : '');
    setFundExcludeFromGeneral(true);
    setSeedTxIds(seedTx ? [seedTx.id] : []);
    setSeedSearch('');
    setFundError('');
    setShowFundModal(true);
  };

  const openEditModal = (fund: DedicatedFund) => {
    setEditingFund(fund);
    setFundName(fund.name);
    setFundDescription(fund.description || '');
    setFundColor(fund.color || FUND_COLOR_OPTIONS[0]);
    setFundIcon((fund.icon as DedicatedFundIconKey) || 'vault');
    setFundTarget(
      typeof fund.targetAmount === 'number' && fund.targetAmount > 0
        ? String(fund.targetAmount)
        : ''
    );
    setFundExcludeFromGeneral(fund.excludeFromGeneralBudget !== false);
    setSeedTxIds([]);
    setSeedSearch('');
    setFundError('');
    setShowFundModal(true);
  };

  useEffect(() => {
    if (initialSeedTransaction) {
      openCreateModal(initialSeedTransaction);
      onClearSeedTransaction?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSeedTransaction?.id]);

  const handleSubmitFundModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fundName.trim();
    if (!trimmedName) {
      setFundError('Please enter a fund name.');
      return;
    }
    const parsedTarget = fundTarget.trim() ? parseFloat(fundTarget) : null;
    if (parsedTarget !== null && (isNaN(parsedTarget) || parsedTarget < 0)) {
      setFundError('Target amount must be a valid non-negative number.');
      return;
    }
    const nowIso = new Date().toISOString();
    const nextFund: DedicatedFund = editingFund
      ? {
          ...editingFund,
          name: trimmedName,
          description: fundDescription.trim() || undefined,
          color: fundColor,
          icon: fundIcon,
          targetAmount: parsedTarget,
          excludeFromGeneralBudget: fundExcludeFromGeneral,
          updatedAt: nowIso,
        }
      : {
          id: `df-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: trimmedName,
          description: fundDescription.trim() || undefined,
          color: fundColor,
          icon: fundIcon,
          targetAmount: parsedTarget,
          excludeFromGeneralBudget: fundExcludeFromGeneral,
          isArchived: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

    onSaveDedicatedFund(nextFund, !editingFund ? seedTxIds : undefined);
    setShowFundModal(false);
  };

  const openLinkModal = (
    fundId: string,
    fundNameLabel: string,
    mode: 'income' | 'expense' | 'refund'
  ) => {
    setLinkModalState({ fundId, fundName: fundNameLabel, mode });
    setSelectedLinkTxIds([]);
    setLinkSearch('');
  };

  const handleConfirmLinkTxs = () => {
    if (!linkModalState || selectedLinkTxIds.length === 0) return;
    onLinkTransactionsToFund(linkModalState.fundId, selectedLinkTxIds);
    setLinkModalState(null);
    setSelectedLinkTxIds([]);
  };

  const displayedLedgers = showArchived ? archivedLedgers : activeLedgers;

  const candidateSeedIncomeList = useMemo(() => {
    const q = seedSearch.trim().toLowerCase();
    return unlinkedIncomeTxs.filter(
      (tx) =>
        !q ||
        tx.cleanMerchant.toLowerCase().includes(q) ||
        tx.rawDescription.toLowerCase().includes(q) ||
        tx.date.includes(q)
    );
  }, [unlinkedIncomeTxs, seedSearch]);

  const linkModalCandidates = useMemo(() => {
    if (!linkModalState) return [];
    const base =
      linkModalState.mode === 'income'
        ? unlinkedIncomeTxs
        : linkModalState.mode === 'refund'
        ? unlinkedRefundTxs
        : unlinkedExpenseTxs;
    const q = linkSearch.trim().toLowerCase();
    return base.filter(
      (tx) =>
        !q ||
        tx.cleanMerchant.toLowerCase().includes(q) ||
        tx.rawDescription.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.date.includes(q)
    );
  }, [linkModalState, unlinkedIncomeTxs, unlinkedExpenseTxs, unlinkedRefundTxs, linkSearch]);

  const renderActivityRoleBadge = (entry: DedicatedFundActivityEntry) => {
    if (entry.role === 'deposit') {
      return (
        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/60 dark:text-[#10B981]">
          Deposit
        </span>
      );
    }
    if (entry.role === 'refund') {
      return (
        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
          Refund
        </span>
      );
    }
    return (
      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
        Expense
      </span>
    );
  };

  return (
    <div className="space-y-5 min-w-0" data-testid="dedicated-funds-panel">
      {/* Header + Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 sm:p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-slate-100">
              Dedicated Funds (Sinking Vaults)
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/50 dark:text-[#10B981] border border-emerald-200 dark:border-emerald-800/60">
              All-Time Running Ledger
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Ring-fence specific deposits (rebates, bonuses, reimbursements) and draw down against them across months &amp; years without inflating your monthly general budget.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {archivedLedgers.length > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((prev) => !prev)}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-slate-700 dark:text-slate-300 hover:border-[#00A86B] transition-colors cursor-pointer"
            >
              {showArchived
                ? `Active Funds (${activeLedgers.length})`
                : `Archived (${archivedLedgers.length})`}
            </button>
          )}
          <button
            type="button"
            data-testid="new-dedicated-fund-btn"
            onClick={() => openCreateModal(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Dedicated Fund</span>
          </button>
        </div>
      </div>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Reserved in Dedicated Funds
          </div>
          <div
            data-testid="funds-total-reserved-value"
            className="mt-1 text-2xl font-extrabold text-[#00A86B] dark:text-[#10B981] tabular-nums"
          >
            {formatCurrency(cashBreakdown.totalReservedFunds)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Across {activeLedgers.length} active {activeLedgers.length === 1 ? 'fund' : 'funds'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Total Liquid Cash
          </div>
          <div className="mt-1 text-2xl font-bold text-[#0F172A] dark:text-slate-100 tabular-nums">
            {formatCurrency(cashBreakdown.totalCash)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Checking &amp; Savings combined
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Available for General Spending
          </div>
          <div
            data-testid="funds-general-cash-available"
            className={`mt-1 text-2xl font-bold tabular-nums ${
              cashBreakdown.availableForGeneralSpending >= 0
                ? 'text-[#0F172A] dark:text-slate-100'
                : 'text-red-600 dark:text-[#EF4444]'
            }`}
          >
            {formatCurrency(cashBreakdown.availableForGeneralSpending)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Total Cash minus Reserved Funds
          </div>
        </div>
      </div>

      {/* Dedicated Fund Cards */}
      {displayedLedgers.length === 0 ? (
        <div className="bg-white dark:bg-[#111A2E] border border-dashed border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
              {showArchived ? 'No Archived Funds' : 'No Dedicated Funds Yet'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {showArchived
                ? 'Archived sinking funds will appear here.'
                : 'Create a Dedicated Fund for things like a Tuition Escrow, Home Repair Reserve, or Vacation Pot so earmarked money stays separated from your monthly general budget.'}
            </p>
          </div>
          {!showArchived && (
            <button
              type="button"
              onClick={() => openCreateModal(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Dedicated Fund</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {displayedLedgers.map((ledger) => {
            const { fund } = ledger;
            const isExpanded = expandedLedgers[fund.id] ?? ledger.activity.length <= 4;
            const isIsolated = fund.excludeFromGeneralBudget !== false;

            return (
              <div
                key={fund.id}
                data-testid={`dedicated-fund-card-${fund.id}`}
                className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl overflow-hidden min-w-0"
              >
                <div className="p-4 sm:p-5 space-y-3.5">
                  {/* Top Row: Icon, Name, Balance */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <FundIconBadge iconKey={fund.icon} color={fund.color || '#10b981'} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-100 truncate">
                            {fund.name}
                          </h3>
                          {isIsolated && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/60 dark:text-[#10B981] border border-emerald-200 dark:border-emerald-800/60">
                              General Budget Isolated
                            </span>
                          )}
                        </div>
                        {fund.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {fund.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Available
                      </div>
                      <div
                        data-testid={`fund-available-balance-${fund.id}`}
                        className={`text-xl sm:text-2xl font-extrabold tabular-nums ${
                          ledger.availableBalance >= 0
                            ? 'text-[#00A86B] dark:text-[#10B981]'
                            : 'text-red-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatCurrency(ledger.availableBalance)}
                      </div>
                    </div>
                  </div>

                  {/* Funded / Spent / Refunded Metrics */}
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] text-xs tabular-nums">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                        Funded
                      </span>
                      <span className="font-bold text-[#00A86B] dark:text-[#10B981]">
                        +{formatCurrency(ledger.totalFunded)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                        Spent
                      </span>
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        -{formatCurrency(ledger.totalSpent)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                        Refunds
                      </span>
                      <span className="font-bold text-sky-600 dark:text-sky-400">
                        +{formatCurrency(ledger.totalRefunded)}
                      </span>
                    </div>
                  </div>

                  {/* Optional Target Progress */}
                  {typeof fund.targetAmount === 'number' &&
                    fund.targetAmount > 0 &&
                    ledger.targetProgressPercent !== null && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          <span>Target Progress</span>
                          <span className="font-semibold text-[#0F172A] dark:text-slate-200">
                            {formatCurrency(ledger.availableBalance)} /{' '}
                            {formatCurrency(fund.targetAmount)} ({ledger.targetProgressPercent}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-[#0B111E] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${ledger.targetProgressPercent}%`,
                              backgroundColor: fund.color || '#10b981',
                            }}
                          />
                        </div>
                      </div>
                    )}

                  {/* Quick Actions Row */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      data-testid={`fund-replenish-btn-${fund.id}`}
                      onClick={() => openLinkModal(fund.id, fund.name, 'income')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-[#00A86B] dark:bg-emerald-950/50 dark:hover:bg-emerald-950/80 dark:text-[#10B981] border border-emerald-200/80 dark:border-emerald-800/60 cursor-pointer"
                    >
                      <DollarSign className="w-3 h-3" />
                      <span>+ Replenish</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`fund-link-expense-btn-${fund.id}`}
                      onClick={() => openLinkModal(fund.id, fund.name, 'expense')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#0B111E] dark:hover:bg-[#1E293B] dark:text-slate-200 border border-[#E2E8F0] dark:border-[#1E293B] cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      <span>+ Link Expense</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`fund-link-refund-btn-${fund.id}`}
                      onClick={() => openLinkModal(fund.id, fund.name, 'refund')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-sky-50 hover:bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:hover:bg-sky-950/70 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/60 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>+ Link Refund</span>
                    </button>

                    <div className="ml-auto flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(fund)}
                        aria-label={`Edit fund ${fund.name}`}
                        title="Edit fund"
                        className="p-1.5 rounded-md text-slate-500 hover:text-[#00A86B] hover:bg-slate-100 dark:hover:bg-[#1E293B] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveDedicatedFund({
                            ...fund,
                            isArchived: !fund.isArchived,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        aria-label={fund.isArchived ? `Restore ${fund.name}` : `Archive ${fund.name}`}
                        title={fund.isArchived ? 'Restore fund' : 'Archive fund'}
                        className="p-1.5 rounded-md text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`delete-fund-btn-${fund.id}`}
                        onClick={() => setDeleteTargetFund(ledger)}
                        aria-label={`Delete fund ${fund.name}`}
                        title="Delete fund (unlinks transactions safely)"
                        className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Activity Ledger */}
                <div className="border-t border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B111E]/70">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedLedgers((prev) => ({ ...prev, [fund.id]: !isExpanded }))
                    }
                    className="w-full px-4 sm:px-5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-[#1E293B]/40 cursor-pointer"
                  >
                    <span>All-Time Activity Ledger ({ledger.linkedTransactionCount})</span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="px-4 sm:px-5 pb-3.5 space-y-1.5 max-h-64 overflow-y-auto">
                      {ledger.activity.length === 0 ? (
                        <p className="text-xs text-slate-400 py-2">
                          No transactions linked yet. Click <strong>+ Replenish</strong> or{' '}
                          <strong>+ Link Expense</strong> above.
                        </p>
                      ) : (
                        ledger.activity.map((entry) => (
                          <div
                            key={entry.transaction.id}
                            className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-white dark:bg-[#111A2E] border border-slate-200/70 dark:border-[#1E293B] text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                                  {entry.transaction.cleanMerchant}
                                </span>
                                {renderActivityRoleBadge(entry)}
                              </div>
                              <div className="text-[11px] text-slate-400 tabular-nums truncate">
                                {entry.transaction.date} · {entry.transaction.accountName}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`font-bold tabular-nums ${
                                  entry.signedDelta >= 0
                                    ? 'text-[#00A86B] dark:text-[#10B981]'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {entry.signedDelta >= 0 ? '+' : '-'}
                                {formatCurrency(Math.abs(entry.signedDelta))}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUnlinkTransactionFromFund(entry.transaction.id)}
                                title="Unlink from this fund"
                                aria-label={`Unlink ${entry.transaction.cleanMerchant}`}
                                className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Dedicated Fund Modal */}
      {showFundModal && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dedicated-fund-modal-title"
        >
          <form
            onSubmit={handleSubmitFundModal}
            className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 my-8 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3
                  id="dedicated-fund-modal-title"
                  className="text-base font-bold text-[#0F172A] dark:text-slate-100"
                >
                  {editingFund ? 'Edit Dedicated Fund' : 'Create Dedicated Fund'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Transaction-backed vault that tracks cumulative inflows &amp; expenses across months
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFundModal(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Fund Name
                </label>
                <input
                  type="text"
                  data-testid="dedicated-fund-name-input"
                  value={fundName}
                  onChange={(e) => {
                    setFundName(e.target.value);
                    setFundError('');
                  }}
                  placeholder="e.g. Vacation Fund, Tuition Reserve, Property Repairs"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={fundDescription}
                    onChange={(e) => setFundDescription(e.target.value)}
                    placeholder="Notes or purpose"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Amount (Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={fundTarget}
                    onChange={(e) => setFundTarget(e.target.value)}
                    placeholder="e.g. 2500"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Color Accent
                  </label>
                  <div className="flex items-center gap-2 py-1">
                    {FUND_COLOR_OPTIONS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setFundColor(c)}
                        aria-label={`Select color ${c}`}
                        className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-transform ${
                          fundColor === c ? 'ring-2 ring-offset-2 ring-[#00A86B] scale-110' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      >
                        {fundColor === c && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Icon
                  </label>
                  <select
                    value={fundIcon}
                    onChange={(e) => setFundIcon(e.target.value as DedicatedFundIconKey)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
                  >
                    {FUND_ICON_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/50 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fundExcludeFromGeneral}
                  onChange={(e) => setFundExcludeFromGeneral(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                />
                <span>
                  <strong className="block text-[#0F172A] dark:text-slate-100">
                    Exclude from General Monthly Budget
                  </strong>
                  Keep linked income &amp; expenses separated so earmarked deposits don&apos;t distort your monthly Left to Budget or general category limits.
                </span>
              </label>

              {!editingFund && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                      Seed from Existing Income Deposits (Optional)
                    </label>
                    <span className="text-[11px] text-[#00A86B] dark:text-[#10B981] font-semibold">
                      {seedTxIds.length} selected
                    </span>
                  </div>
                  <input
                    type="text"
                    value={seedSearch}
                    onChange={(e) => setSeedSearch(e.target.value)}
                    placeholder="Filter deposits..."
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-slate-100"
                  />
                  <div className="max-h-40 overflow-y-auto border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {candidateSeedIncomeList.length === 0 ? (
                      <div className="p-3 text-xs text-slate-400 text-center">
                        No unlinked income transactions available.
                      </div>
                    ) : (
                      candidateSeedIncomeList.slice(0, 40).map((tx) => {
                        const checked = seedTxIds.includes(tx.id);
                        return (
                          <label
                            key={tx.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-[#0B111E] cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setSeedTxIds((prev) =>
                                    e.target.checked
                                      ? [...prev, tx.id]
                                      : prev.filter((id) => id !== tx.id)
                                  );
                                }}
                                className="rounded border-slate-300 text-[#00A86B]"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                                  {tx.cleanMerchant}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {tx.date} · {tx.accountName}
                                </div>
                              </div>
                            </div>
                            <span className="font-bold text-[#00A86B] dark:text-[#10B981] tabular-nums shrink-0">
                              +{formatCurrency(tx.amount)}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {fundError && (
                <p className="text-xs font-medium text-red-600 dark:text-[#EF4444]">
                  {fundError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setShowFundModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="save-dedicated-fund-btn"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
              >
                {editingFund ? 'Save Changes' : 'Create Dedicated Fund'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Link Existing Income / Expense / Refund Modal */}
      {linkModalState && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 my-8 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                  {linkModalState.mode === 'income'
                    ? `Replenish "${linkModalState.fundName}"`
                    : linkModalState.mode === 'refund'
                    ? `Link Refund to "${linkModalState.fundName}"`
                    : `Link Expenses to "${linkModalState.fundName}"`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select transactions across any month to assign to this fund
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLinkModalState(null)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={linkSearch}
              onChange={(e) => setLinkSearch(e.target.value)}
              placeholder="Search merchant, category, or date..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100"
            />

            <div className="max-h-64 overflow-y-auto border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg divide-y divide-slate-100 dark:divide-[#1E293B]">
              {linkModalCandidates.length === 0 ? (
                <div className="p-4 text-xs text-slate-400 text-center">
                  No unlinked matching transactions found.
                </div>
              ) : (
                linkModalCandidates.slice(0, 60).map((tx) => {
                  const checked = selectedLinkTxIds.includes(tx.id);
                  const isPos = linkModalState.mode !== 'expense';
                  return (
                    <label
                      key={tx.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-[#0B111E] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setSelectedLinkTxIds((prev) =>
                              e.target.checked
                                ? [...prev, tx.id]
                                : prev.filter((id) => id !== tx.id)
                            );
                          }}
                          className="rounded border-slate-300 text-[#00A86B]"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                            {tx.cleanMerchant}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {tx.date} · {tx.category} · {tx.accountName}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          isPos
                            ? 'text-[#00A86B] dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isPos ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-[#1E293B]">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {selectedLinkTxIds.length} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLinkModalState(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedLinkTxIds.length === 0}
                  onClick={handleConfirmLinkTxs}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  Link Selected ({selectedLinkTxIds.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Fund Confirmation Modal */}
      {deleteTargetFund && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
              Delete &ldquo;{deleteTargetFund.fund.name}&rdquo;?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This will delete the Dedicated Fund container and cleanly unlink its{' '}
              <strong>{deleteTargetFund.linkedTransactionCount}</strong>{' '}
              {deleteTargetFund.linkedTransactionCount === 1 ? 'transaction' : 'transactions'}. None of your underlying bank transactions will be deleted.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setDeleteTargetFund(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-delete-fund-btn"
                onClick={() => {
                  onDeleteDedicatedFund(deleteTargetFund.fund.id);
                  setDeleteTargetFund(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                Delete Fund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
