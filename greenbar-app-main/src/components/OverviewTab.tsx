import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Wallet,
  CreditCard,
  TrendingUp,
  ArrowUpRight,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Plus,
  Home,
  Bell,
  XCircle,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Account,
  BillReminder,
  BudgetComputedStatus,
  CashFlowSettings,
  DedicatedFund,
  MembershipSubscription,
  PayScheduleItem,
  PlannedCashFlowItem,
  PropertyAsset,
  Transaction,
} from '../types/finance';
import {
  calculateNetWorth,
  computeCashAvailabilityBreakdown,
  computeCircularHealthMetrics,
  computeMonthlyEquivalentSubscriptionCost,
  computeMonthlySpendingComparison,
  formatTrendsAxisCurrency,
  getEffectiveBudgetMonth,
  getUpcomingRenewalAlerts,
  isTransactionExcludedByDedicatedFund,
  isTransactionNeutralTransferOrPayment,
  normalizeCategoryKey,
  resolveTransactionKind,
} from '../utils/financeEngine';
import {
  buildCashFlowForecast,
  computeDashboardPacing,
  formatShortLocalDate,
  getLocalTodayIso,
} from '../utils/v12Engine';
import { CURRENT_MONTH_PREFIX, PREVIOUS_MONTH_PREFIX } from '../utils/demoData';
import { InstitutionLogo } from './InstitutionLogo';

interface OverviewTabProps {
  accounts: Account[];
  transactions: Transaction[];
  budgetStatuses: BudgetComputedStatus[];
  bills: BillReminder[];
  properties?: PropertyAsset[];
  subscriptions?: MembershipSubscription[];
  dedicatedFunds?: DedicatedFund[];
  paySchedules?: PayScheduleItem[];
  plannedCashFlowItems?: PlannedCashFlowItem[];
  cashFlowSettings?: CashFlowSettings;
  isolatePropertyCashFlow?: boolean;
  onToggleBillPaid: (billId: string) => void;
  onMarkSubscriptionRenewed?: (subId: string) => void;
  onCancelSubscription?: (subId: string) => void;
  onDownloadSubscriptionIcs?: (sub: MembershipSubscription) => void;
  onNavigateTab: (
    tab: 'transactions' | 'budgets' | 'trends' | 'optimizer' | 'properties' | 'subscriptions'
  ) => void;
  onNavigateToDedicatedFunds?: () => void;
  onOpenBankLink: () => void;
  onEditAccount?: (account: Account, focusField?: 'balance' | 'name') => void;
  onDeleteAccount?: (account: Account) => void;
  retroDark: boolean;
}

export function formatCurrency(amount: number, showCents = true): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  });
  return amount < 0 ? `-$${formatted}` : `$${formatted}`;
}

interface CircularGaugeCardProps {
  title: string;
  primaryValue: string;
  subtitle: string;
  percent: number;
  strokeColor: string;
  retroDark: boolean;
}

const CircularGaugeCard: React.FC<CircularGaugeCardProps> = ({
  title,
  primaryValue,
  subtitle,
  percent,
  strokeColor,
  retroDark,
}) => {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-4 flex items-center justify-between gap-4 transition-all duration-150 ease-out">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {title}
        </div>
        <div className="mt-1 text-2xl font-bold text-[#0F172A] dark:text-slate-100 tabular-nums">
          {primaryValue}
        </div>
        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
          {subtitle}
        </div>
      </div>

      {/* Compact SVG Circular Progress Meter */}
      <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
        <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke={retroDark ? '#1E293B' : '#E2E8F0'}
            strokeWidth="6"
            className="transition-colors duration-200"
          />
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="gauge-ring-progress transition-all duration-500 ease-out"
          />
        </svg>
        <span className="absolute text-[11px] font-bold font-mono text-[#0F172A] dark:text-slate-100 tabular-nums">
          {Math.round(clamped)}%
        </span>
      </div>
    </div>
  );
};

export const OverviewTab: React.FC<OverviewTabProps> = ({
  accounts,
  transactions,
  budgetStatuses,
  bills,
  properties = [],
  subscriptions = [],
  dedicatedFunds = [],
  paySchedules = [],
  plannedCashFlowItems = [],
  cashFlowSettings = { lowBalanceThreshold: 300, isolatePropertyCashFlow: false },
  isolatePropertyCashFlow = false,
  onToggleBillPaid,
  onMarkSubscriptionRenewed,
  onCancelSubscription,
  onDownloadSubscriptionIcs,
  onNavigateTab,
  onNavigateToDedicatedFunds,
  onOpenBankLink,
  onEditAccount,
  onDeleteAccount,
  retroDark,
}) => {
  const [chartRange, setChartRange] = useState<'month' | 'quarter' | 'year'>('month');
  const [openGroups, setOpenGroups] = useState<{
    cash: boolean;
    credit: boolean;
    investment: boolean;
    properties: boolean;
  }>({
    cash: true,
    credit: true,
    investment: true,
    properties: true,
  });

  const netWorthStats = calculateNetWorth(accounts, properties);
  const cashAccounts = accounts.filter((a) => a.type === 'cash');
  const creditAccounts = accounts.filter((a) => a.type === 'credit');
  const investmentAccounts = accounts.filter((a) => a.type === 'investment');

  const upcomingRenewals = useMemo(
    () => getUpcomingRenewalAlerts(subscriptions),
    [subscriptions]
  );
  const monthlySubEquiv = useMemo(
    () => computeMonthlyEquivalentSubscriptionCost(subscriptions),
    [subscriptions]
  );

  const spendingCurve = computeMonthlySpendingComparison(
    transactions,
    CURRENT_MONTH_PREFIX,
    PREVIOUS_MONTH_PREFIX,
    dedicatedFunds
  );

  const multiPeriodSpending = useMemo(() => {
    const todayIso = getLocalTodayIso();
    const curYear = parseInt(CURRENT_MONTH_PREFIX.slice(0, 4), 10);
    const curMonth = parseInt(CURRENT_MONTH_PREFIX.slice(5, 7), 10);
    const monthsBack = chartRange === 'quarter' ? 3 : 12;
    const labels: Array<{ ym: string; label: string }> = [];
    const shortNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (let i = monthsBack - 1; i >= 0; i--) {
      const total = curYear * 12 + (curMonth - 1) - i;
      const y = Math.floor(total / 12);
      const m = ((total % 12) + 12) % 12 + 1;
      const ym = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
      labels.push({ ym, label: `${shortNames[m - 1]} '${String(y).slice(-2)}` });
    }
    return labels.map(({ ym, label }) => {
      const monthTx = transactions.filter(
        (t) =>
          getEffectiveBudgetMonth(t) === ym &&
          !isTransactionNeutralTransferOrPayment(t, accounts) &&
          !isTransactionExcludedByDedicatedFund(t, dedicatedFunds)
      );
      const gross = monthTx
        .filter((t) => resolveTransactionKind(t, accounts) === 'expense')
        .reduce((s, t) => s + t.amount, 0);
      const reimb = monthTx
        .filter((t) => resolveTransactionKind(t, accounts) === 'refund' || Boolean(t.isReimbursement))
        .reduce((s, t) => s + t.amount, 0);
      return {
        label,
        ym,
        spent: Math.max(0, Number((gross - reimb).toFixed(2))),
        isTodayMonth: ym === todayIso.slice(0, 7),
      };
    });
  }, [transactions, chartRange, accounts, dedicatedFunds]);

  const pacing = useMemo(
    () =>
      computeDashboardPacing({
        budgetStatuses,
        transactions,
        yearMonth: CURRENT_MONTH_PREFIX,
      }),
    [budgetStatuses, transactions]
  );

  const cashFlowOutlook = useMemo(
    () =>
      buildCashFlowForecast({
        accounts,
        paySchedules,
        plannedItems: plannedCashFlowItems,
        subscriptions,
        bills,
        settings: cashFlowSettings,
        horizonDays: 60,
      }),
    [accounts, paySchedules, plannedCashFlowItems, subscriptions, bills, cashFlowSettings]
  );

  const healthMetrics = computeCircularHealthMetrics(
    accounts,
    transactions,
    budgetStatuses,
    CURRENT_MONTH_PREFIX,
    dedicatedFunds
  );

  const cashAvailability = useMemo(
    () => computeCashAvailabilityBreakdown(accounts, dedicatedFunds, transactions),
    [accounts, dedicatedFunds, transactions]
  );

  // Top 4 categories closest to or over their limit
  const top4Budgets = [...budgetStatuses]
    .sort((a, b) => b.percentUsed - a.percentUsed)
    .slice(0, 4);

  // Recent 7 transactions sorted by date desc
  const recentTransactions = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7);

  // Current month cashflow ("Transfer" is neutral; Reimbursements reduce Spending rather than adding earned Income)
  const currentMonthTx = transactions.filter(
    (t) =>
      getEffectiveBudgetMonth(t) === CURRENT_MONTH_PREFIX &&
      normalizeCategoryKey(t.category) !== 'transfer'
  );
  const currentMonthIncome = currentMonthTx
    .filter((t) => t.type === 'income' && !t.isReimbursement)
    .reduce((sum, t) => sum + t.amount, 0);
  const currentMonthGrossExpenses = currentMonthTx
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const currentMonthReimbursements = currentMonthTx
    .filter((t) => Boolean(t.isReimbursement))
    .reduce((sum, t) => sum + t.amount, 0);
  const currentMonthExpenses = Math.max(
    0,
    Number((currentMonthGrossExpenses - currentMonthReimbursements).toFixed(2))
  );
  const netCashflow = currentMonthIncome - currentMonthExpenses;

  const toggleGroup = (group: 'cash' | 'credit' | 'investment' | 'properties') => {
    setOpenGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const getBarColorClass = (state: 'emerald' | 'amber' | 'crimson') => {
    if (state === 'crimson') {
      return retroDark ? 'bg-[#EF4444]' : 'bg-red-600';
    }
    if (state === 'amber') {
      return 'bg-[#F59E0B]';
    }
    return retroDark ? 'bg-[#10B981]' : 'bg-[#00A86B]';
  };

  return (
    <div className="tab-fade-slide-enter space-y-6">
      {/* TOP ROW: 3 Compact Gridiron Mogul Circular Health Gauges */}
      <section
        aria-label="Financial Health Circular Gauges"
        className="grid grid-cols-1 md:grid-cols-3 gap-5"
      >
        <CircularGaugeCard
          title="Budget Health %"
          primaryValue={`${healthMetrics.budgetHealthPercent}%`}
          subtitle={`${healthMetrics.categoriesUnderLimit} of ${healthMetrics.totalBudgetCategories} categories within limit`}
          percent={healthMetrics.budgetHealthPercent}
          strokeColor={
            healthMetrics.budgetHealthPercent >= 80
              ? retroDark
                ? '#10B981'
                : '#00A86B'
              : '#F59E0B'
          }
          retroDark={retroDark}
        />

        <CircularGaugeCard
          title="Monthly Savings Rate %"
          primaryValue={`${healthMetrics.monthlySavingsRatePercent}%`}
          subtitle={`+${formatCurrency(
            Math.max(0, healthMetrics.monthlyNetSavings),
            false
          )} net saved of ${formatCurrency(healthMetrics.monthlyIncome, false)} income`}
          percent={healthMetrics.monthlySavingsRatePercent}
          strokeColor="#F59E0B"
          retroDark={retroDark}
        />

        <CircularGaugeCard
          title="Cash-to-Debt Ratio"
          primaryValue={`${healthMetrics.cashToDebtRatio}x`}
          subtitle={`${formatCurrency(netWorthStats.cashTotal, false)} cash vs. ${formatCurrency(
            netWorthStats.creditDebtTotal,
            false
          )} debt`}
          percent={healthMetrics.cashToDebtGaugePercent}
          strokeColor={retroDark ? '#10B981' : '#00A86B'}
          retroDark={retroDark}
        />
      </section>

      {/* UPGRADE 1: Actionable Monthly Pace & Outlook Card */}
      <section
        aria-label="Monthly Pace and Outlook"
        data-testid="dashboard-pacing-card"
        className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
              Monthly Pace &amp; Outlook
            </h2>
            <span
              data-testid="pacing-status-pill"
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                pacing.status === 'over_pace'
                  ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                  : pacing.status === 'tight_pace'
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {pacing.statusLabel}
            </span>
            {isolatePropertyCashFlow && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                Rental P&amp;L Isolated
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Day {pacing.dayOfMonth} of {pacing.daysInMonth} ({pacing.percentMonthElapsed}% elapsed vs {pacing.percentBudgetSpent}% spent)
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Remaining Budget
            </div>
            <div
              className={`mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums truncate ${
                pacing.remainingAllowance < 0
                  ? 'text-red-600 dark:text-[#EF4444]'
                  : 'text-[#00A86B] dark:text-[#10B981]'
              }`}
            >
              {formatCurrency(pacing.remainingAllowance, false)}
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Daily Safe Spend
            </div>
            <div className="mt-0.5 text-sm sm:text-base font-bold font-mono text-[#0F172A] dark:text-slate-100 tabular-nums truncate">
              {formatCurrency(pacing.dailySafeSpend)}/day
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Projected EOM Spend
            </div>
            <div
              className={`mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums truncate ${
                pacing.hasBudget && pacing.projectedEndOfMonthSpend > pacing.totalEffectiveBudget
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[#0F172A] dark:text-slate-100'
              }`}
            >
              {formatCurrency(pacing.projectedEndOfMonthSpend, false)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('subscriptions')}
            className="text-left p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#00A86B]/50 transition-colors cursor-pointer min-w-0"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Next Payday
            </div>
            <div className="mt-0.5 text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
              {cashFlowOutlook.nextPayday
                ? `${formatShortLocalDate(cashFlowOutlook.nextPayday.date)} (in ${cashFlowOutlook.nextPayday.daysAway}d)`
                : 'Set in Calendar'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('subscriptions')}
            className="col-span-2 lg:col-span-1 text-left p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#00A86B]/50 transition-colors cursor-pointer min-w-0"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Projected EOM Cash
            </div>
            <div
              className={`mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums truncate ${
                cashFlowOutlook.projectedEndOfMonthCash < cashFlowSettings.lowBalanceThreshold
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[#00A86B] dark:text-[#10B981]'
              }`}
            >
              {formatCurrency(cashFlowOutlook.projectedEndOfMonthCash, false)}
            </div>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT SIDEBAR: Accounts & Net Worth (4 cols on lg) */}
        <aside className="lg:col-span-4 space-y-5" aria-label="Accounts and Net Worth">
          {/* Big Total Net Worth Summary Card */}
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Net Worth
              </span>
              <span className="text-xs text-[#00A86B] dark:text-[#10B981] font-medium">
                Assets minus Debt
              </span>
            </div>
            <div
              className="mt-2 text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#10B981] tabular-nums"
              data-testid="total-net-worth"
            >
              {formatCurrency(netWorthStats.netWorth)}
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#1E293B] grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Assets</div>
                <div className="mt-0.5 text-sm font-semibold text-[#00A86B] dark:text-[#10B981] tabular-nums">
                  {formatCurrency(netWorthStats.totalAssets)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Total Debt</div>
                <div className="mt-0.5 text-sm font-semibold text-red-600 dark:text-[#EF4444] tabular-nums">
                  -{formatCurrency(netWorthStats.totalDebt)}
                </div>
              </div>
            </div>
          </div>

          {/* Collapsible Account Groups */}
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
            {/* Group 1: Cash (Checking / Savings) */}
            <div>
              <button
                type="button"
                onClick={() => toggleGroup('cash')}
                aria-expanded={openGroups.cash}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-[#1E293B]/50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  {openGroups.cash ? (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  )}
                  <Wallet className="w-4 h-4 text-[#00A86B] dark:text-[#10B981]" />
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Cash
                  </span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    · {cashAccounts.length}
                  </span>
                </div>
                <span className="text-sm font-semibold text-[#0F172A] dark:text-[#10B981] tabular-nums">
                  {formatCurrency(netWorthStats.cashTotal)}
                </span>
              </button>

              {openGroups.cash && (
                <div className="px-4 pb-3 pt-1 space-y-2.5 bg-slate-50/50 dark:bg-[#0B111E]/50">
                  {cashAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      data-testid={`account-row-${acc.id}`}
                      className="flex items-center justify-between gap-2 py-1.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <InstitutionLogo
                          institutionId={acc.institutionId}
                          institutionName={acc.institution}
                          accountName={acc.name}
                          accountType={acc.type}
                          accountSubtype={acc.subtype}
                          size={26}
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {acc.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {acc.institution}
                            {acc.mask && acc.mask !== '0000' ? ` · ••${acc.mask}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums mr-1">
                          {formatCurrency(acc.balance)}
                        </div>
                        {onEditAccount && (
                          <button
                            type="button"
                            data-testid={`edit-account-btn-${acc.id}`}
                            aria-label={`Edit account ${acc.name}`}
                            title="Edit account"
                            onClick={() => onEditAccount(acc)}
                            className="p-1.5 rounded text-slate-500 hover:text-[#00A86B] hover:bg-slate-200/70 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteAccount && (
                          <button
                            type="button"
                            data-testid={`delete-account-btn-${acc.id}`}
                            aria-label={`Delete account ${acc.name}`}
                            title="Delete account"
                            onClick={() => onDeleteAccount(acc)}
                            className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {cashAvailability.totalReservedFunds > 0 && (
                    <div
                      data-testid="overview-cash-availability-breakdown"
                      className="mt-2 pt-2.5 border-t border-slate-200/80 dark:border-[#1E293B] space-y-1.5 text-xs tabular-nums"
                    >
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                        <span>Total Liquid Cash</span>
                        <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                          {formatCurrency(cashAvailability.totalCash)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-emerald-700 dark:text-[#10B981]">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateToDedicatedFunds
                              ? onNavigateToDedicatedFunds()
                              : onNavigateTab('optimizer')
                          }
                          className="underline decoration-dotted hover:text-[#00A86B] text-left cursor-pointer"
                        >
                          − Reserved in Dedicated Funds
                        </button>
                        <span className="font-semibold">
                          -{formatCurrency(cashAvailability.totalReservedFunds)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-[#1E293B] font-bold text-[#0F172A] dark:text-slate-100">
                        <span>Available for General Spending</span>
                        <span
                          data-testid="overview-general-cash-available"
                          className={
                            cashAvailability.availableForGeneralSpending < 0
                              ? 'text-red-600 dark:text-[#EF4444]'
                              : 'text-[#00A86B] dark:text-[#10B981]'
                          }
                        >
                          {formatCurrency(cashAvailability.availableForGeneralSpending)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Group 2: Credit Cards (Debt) */}
            <div>
              <button
                type="button"
                onClick={() => toggleGroup('credit')}
                aria-expanded={openGroups.credit}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-[#1E293B]/50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  {openGroups.credit ? (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  )}
                  <CreditCard className="w-4 h-4 text-[#F59E0B]" />
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Credit Cards
                  </span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    · {creditAccounts.length}
                  </span>
                </div>
                <span className="text-sm font-semibold text-red-600 dark:text-[#EF4444] tabular-nums">
                  -{formatCurrency(netWorthStats.creditDebtTotal)}
                </span>
              </button>

              {openGroups.credit && (
                <div className="px-4 pb-3 pt-1 space-y-2.5 bg-slate-50/50 dark:bg-[#0B111E]/50">
                  {creditAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      data-testid={`account-row-${acc.id}`}
                      className="flex items-center justify-between gap-2 py-1.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <InstitutionLogo
                          institutionId={acc.institutionId}
                          institutionName={acc.institution}
                          accountName={acc.name}
                          accountType={acc.type}
                          accountSubtype={acc.subtype}
                          size={26}
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {acc.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {acc.institution}
                            {acc.mask && acc.mask !== '0000' ? ` · ••${acc.mask}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onEditAccount ? (
                          <button
                            type="button"
                            data-testid={`credit-balance-btn-${acc.id}`}
                            title="Click to edit current balance owed"
                            onClick={() => (onEditAccount as (acc: Account, focusField?: 'balance') => void)(acc, 'balance')}
                            className="font-semibold text-[#0F172A] dark:text-slate-100 hover:text-[#00A86B] dark:hover:text-[#10B981] hover:underline decoration-dotted tabular-nums mr-1 cursor-pointer"
                          >
                            -{formatCurrency(acc.balance)}
                          </button>
                        ) : (
                          <div className="font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums mr-1">
                            -{formatCurrency(acc.balance)}
                          </div>
                        )}
                        {onEditAccount && (
                          <button
                            type="button"
                            data-testid={`edit-account-btn-${acc.id}`}
                            aria-label={`Edit account ${acc.name}`}
                            title="Edit account"
                            onClick={() => onEditAccount(acc)}
                            className="p-1.5 rounded text-slate-500 hover:text-[#00A86B] hover:bg-slate-200/70 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteAccount && (
                          <button
                            type="button"
                            data-testid={`delete-account-btn-${acc.id}`}
                            aria-label={`Delete account ${acc.name}`}
                            title="Delete account"
                            onClick={() => onDeleteAccount(acc)}
                            className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Group 3: Investments */}
            <div>
              <button
                type="button"
                onClick={() => toggleGroup('investment')}
                aria-expanded={openGroups.investment}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-[#1E293B]/50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  {openGroups.investment ? (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  )}
                  <TrendingUp className="w-4 h-4 text-[#00A86B] dark:text-[#10B981]" />
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Investments
                  </span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    · {investmentAccounts.length}
                  </span>
                </div>
                <span className="text-sm font-semibold text-[#0F172A] dark:text-[#10B981] tabular-nums">
                  {formatCurrency(netWorthStats.investmentTotal)}
                </span>
              </button>

              {openGroups.investment && (
                <div className="px-4 pb-3 pt-1 space-y-2.5 bg-slate-50/50 dark:bg-[#0B111E]/50">
                  {investmentAccounts.length > 0 ? (
                    investmentAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        data-testid={`account-row-${acc.id}`}
                        className="flex items-center justify-between gap-2 py-1.5 text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <InstitutionLogo
                            institutionId={acc.institutionId}
                            institutionName={acc.institution}
                            accountName={acc.name}
                            accountType={acc.type}
                            accountSubtype={acc.subtype}
                            size={26}
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {acc.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {acc.institution}
                              {acc.mask && acc.mask !== '0000' ? ` · ••${acc.mask}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums mr-1">
                            {formatCurrency(acc.balance)}
                          </div>
                          {onEditAccount && (
                            <button
                              type="button"
                              data-testid={`edit-account-btn-${acc.id}`}
                              aria-label={`Edit account ${acc.name}`}
                              title="Edit account"
                              onClick={() => onEditAccount(acc)}
                              className="p-1.5 rounded text-slate-500 hover:text-[#00A86B] hover:bg-slate-200/70 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteAccount && (
                            <button
                              type="button"
                              data-testid={`delete-account-btn-${acc.id}`}
                              aria-label={`Delete account ${acc.name}`}
                              title="Delete account"
                              onClick={() => onDeleteAccount(acc)}
                              className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Link brokerage or retirement account</span>
                      <button
                        type="button"
                        onClick={onOpenBankLink}
                        className="inline-flex items-center gap-1 font-medium text-[#00A86B] dark:text-[#10B981] hover:underline whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Link Now
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Group 4: Real Estate & Properties */}
            <div>
              <button
                type="button"
                onClick={() => toggleGroup('properties')}
                aria-expanded={openGroups.properties}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-[#1E293B]/50 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {openGroups.properties ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <Home className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0" />
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                    Properties
                  </span>
                  <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0">
                    · {properties.length}
                  </span>
                </div>
                <span className="text-sm font-semibold text-[#0F172A] dark:text-[#10B981] tabular-nums shrink-0">
                  {formatCurrency(netWorthStats.propertyEquityTotal)}
                </span>
              </button>

              {openGroups.properties && (
                <div className="px-4 pb-3 pt-1 space-y-2.5 bg-slate-50/50 dark:bg-[#0B111E]/50">
                  {properties.length > 0 ? (
                    <>
                      {properties.map((prop) => {
                        const equity = (prop.estimatedValue || 0) - (prop.mortgageBalance || 0);
                        return (
                          <div
                            key={prop.id}
                            className="flex items-center justify-between py-1.5 text-sm gap-2"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                {prop.name}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                                Val {formatCurrency(prop.estimatedValue, false)} · Loan{' '}
                                {formatCurrency(prop.mortgageBalance, false)}
                              </div>
                            </div>
                            <div
                              className={`font-semibold tabular-nums shrink-0 ${
                                equity >= 0
                                  ? 'text-[#0F172A] dark:text-[#10B981]'
                                  : 'text-red-600 dark:text-[#EF4444]'
                              }`}
                            >
                              {formatCurrency(equity)}
                            </div>
                          </div>
                        );
                      })}
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onNavigateTab('properties')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                        >
                          <span>Manage Properties</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="py-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 gap-2">
                      <span>Track home equity &amp; rentals</span>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('properties')}
                        className="inline-flex items-center gap-1 font-medium text-[#00A86B] dark:text-[#10B981] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Property
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* MAIN CONTENT (8 cols on lg) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Card 1: Monthly Spending vs. Last Month Comparison Curve Chart */}
          <section className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                  {chartRange === 'month'
                    ? 'Monthly Spending vs. Last Month'
                    : chartRange === 'quarter'
                    ? 'Quarterly Spending (Last 3 Months)'
                    : 'Yearly Spending (Last 12 Months)'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {chartRange === 'month'
                    ? 'Cumulative daily spending comparison · December vs. November'
                    : 'Net monthly spending totals (excluding transfers)'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div
                  className="inline-flex rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] p-0.5 bg-slate-50 dark:bg-[#0B111E]"
                  role="group"
                  aria-label="Spending chart range"
                >
                  {(['month', 'quarter', 'year'] as const).map((range) => (
                    <button
                      key={range}
                      type="button"
                      data-testid={`overview-chart-range-${range}`}
                      onClick={() => setChartRange(range)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                        chartRange === range
                          ? 'bg-[#00A86B] text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {range}
                    </button>
                  ))}
                </div>
                {chartRange === 'month' && (
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-[#00A86B] dark:bg-[#10B981] inline-block" />
                      <span className="text-slate-600 dark:text-slate-300 font-medium">
                        This Month ({formatCurrency(currentMonthExpenses, false)})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-slate-400 dark:bg-slate-500 inline-block" />
                      <span className="text-slate-500 dark:text-slate-400">
                        Last Month (
                        {formatCurrency(
                          spendingCurve[spendingCurve.length - 1]?.lastMonth || 0,
                          false
                        )}
                        )
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartRange === 'month' ? (
                <AreaChart
                  data={spendingCurve}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="mintSpendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={retroDark ? '#10B981' : '#00A86B'}
                        stopOpacity={0.25}
                      />
                      <stop
                        offset="95%"
                        stopColor={retroDark ? '#10B981' : '#00A86B'}
                        stopOpacity={0.0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={retroDark ? '#1E293B' : '#E2E8F0'}
                  />
                  <XAxis
                    dataKey="dayNum"
                    tickFormatter={(v) => `Day ${v}`}
                    tick={{ fontSize: 11, fill: retroDark ? '#94a3b8' : '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[
                      0,
                      (dataMax: number) =>
                        Math.max(100, Math.ceil((Number.isFinite(dataMax) ? dataMax : 0) * 1.1)),
                    ]}
                    tickFormatter={(v) => formatTrendsAxisCurrency(Number(v))}
                    tick={{ fontSize: 11, fill: retroDark ? '#94a3b8' : '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: retroDark ? '#0B111E' : '#ffffff',
                      borderColor: retroDark ? '#1E293B' : '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      formatCurrency(Number(value ?? 0)),
                      name === 'thisMonth' ? 'This Month' : 'Last Month',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="lastMonth"
                    stroke={retroDark ? '#64748b' : '#94a3b8'}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fill="none"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="thisMonth"
                    stroke={retroDark ? '#10B981' : '#00A86B'}
                    strokeWidth={2.5}
                    fill="url(#mintSpendFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
                ) : (
                <AreaChart
                  data={multiPeriodSpending}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="mintPeriodFill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={retroDark ? '#10B981' : '#00A86B'}
                        stopOpacity={0.25}
                      />
                      <stop
                        offset="95%"
                        stopColor={retroDark ? '#10B981' : '#00A86B'}
                        stopOpacity={0.0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={retroDark ? '#1E293B' : '#E2E8F0'}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: retroDark ? '#94a3b8' : '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[
                      0,
                      (dataMax: number) =>
                        Math.max(100, Math.ceil((Number.isFinite(dataMax) ? dataMax : 0) * 1.1)),
                    ]}
                    tickFormatter={(v) => formatTrendsAxisCurrency(Number(v))}
                    tick={{ fontSize: 11, fill: retroDark ? '#94a3b8' : '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: retroDark ? '#0B111E' : '#ffffff',
                      borderColor: retroDark ? '#1E293B' : '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => [
                      formatCurrency(Number(value ?? 0)),
                      'Net Spending',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="spent"
                    stroke={retroDark ? '#10B981' : '#00A86B'}
                    strokeWidth={2.5}
                    fill="url(#mintPeriodFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          </section>

          {/* Middle Row: Budget Snapshot + Cashflow & Bill Reminders */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Card 2: Budget Snapshot (Top 4 categories closest to limit) */}
            <section className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                      Budget Snapshot
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Top 4 categories closest to monthly limit
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('budgets')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline whitespace-nowrap shrink-0"
                  >
                    All Budgets
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-4">
                  {top4Budgets.map((b) => {
                    const safePct = Number.isFinite(b.percentUsed) ? Math.max(0, b.percentUsed) : 0;
                    const clampedWidth = safePct === 0 ? 0 : Math.min(100, Math.max(4, safePct));
                    return (
                      <div key={b.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {b.category}
                          </span>
                          <div className="tabular-nums text-slate-600 dark:text-slate-300">
                            <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                              {formatCurrency(b.spent, false)}
                            </span>{' '}
                            of {formatCurrency(b.effectiveLimit, false)}
                            {b.overBy > 0 ? (
                              <span className="ml-2 font-semibold text-red-600 dark:text-[#EF4444]">
                                · Over by {formatCurrency(b.overBy)}
                              </span>
                            ) : (
                              <span className="ml-1.5 text-slate-400 dark:text-slate-500">
                                ({b.percentUsed}%)
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 dark:bg-[#0B111E] rounded overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ease-out ${getBarColorClass(
                              b.colorState
                            )}`}
                            style={{ width: `${clampedWidth}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Monthly rollover tracking enabled</span>
                <span>Rollovers active</span>
              </div>
            </section>

            {/* Card 3: Cashflow & Bill Reminders */}
            <section className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                      Cashflow &amp; Bill Reminders
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      December net cashflow &amp; upcoming statements
                    </p>
                  </div>
                  <Calendar className="w-4 h-4 text-slate-400" />
                </div>

                {/* Mini Cashflow Strip */}
                <div className="grid grid-cols-3 gap-2 p-3 rounded-md bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] mb-4">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Earned</div>
                    <div className="text-sm font-bold text-[#00A86B] dark:text-[#10B981] tabular-nums">
                      +{formatCurrency(currentMonthIncome, false)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Spent</div>
                    <div className="text-sm font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                      {formatCurrency(currentMonthExpenses, false)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Net Cashflow</div>
                    <div
                      className={`text-sm font-bold tabular-nums ${
                        netCashflow >= 0
                          ? 'text-[#00A86B] dark:text-[#10B981]'
                          : 'text-red-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {netCashflow >= 0 ? '+' : ''}
                      {formatCurrency(netCashflow, false)}
                    </div>
                  </div>
                </div>

                {/* Upcoming Bills List */}
                <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {bills.map((bill) => (
                    <div
                      key={bill.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleBillPaid(bill.id)}
                          aria-label={`Mark ${bill.title} as ${bill.isPaid ? 'unpaid' : 'paid'}`}
                          className={`w-4 h-4 rounded flex items-center justify-center transition-colors shrink-0 ${
                            bill.isPaid
                              ? 'text-[#00A86B] dark:text-[#10B981]'
                              : 'text-slate-300 dark:text-slate-600 hover:text-slate-500'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <div className="min-w-0">
                          <div
                            className={`font-medium truncate ${
                              bill.isPaid
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {bill.title}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">
                            Due {bill.dueDate} · {bill.autopay ? 'Autopay On' : 'Manual Pay'}
                          </div>
                        </div>
                      </div>
                      <div className="font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums shrink-0">
                        {formatCurrency(bill.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Card 3b: Upcoming Renewals Widget */}
          <section
            data-testid="upcoming-renewals-widget"
            className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                    Upcoming Renewals
                  </h2>
                  {upcomingRenewals.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-[#F59E0B]">
                      {upcomingRenewals.length}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Monthly subscription equivalent: {formatCurrency(monthlySubEquiv)}/mo
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('subscriptions')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Manage Subscriptions</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {upcomingRenewals.length === 0 ? (
              <div className="py-3 px-3.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {subscriptions.length === 0
                    ? 'No membership subscriptions tracked yet.'
                    : 'No active subscriptions within their reminder window right now.'}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('subscriptions')}
                  className="font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                >
                  {subscriptions.length === 0 ? 'Add Subscription →' : 'View All →'}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {upcomingRenewals.map(({ subscription: sub, daysUntilRenewal, isOverdue }) => (
                  <div
                    key={sub.id}
                    data-testid="upcoming-renewal-item"
                    className="py-3 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                          {sub.name}
                        </span>
                        <span className="text-xs font-bold text-[#0F172A] dark:text-[#10B981] tabular-nums">
                          {formatCurrency(sub.amount)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isOverdue
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-[#EF4444]'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-[#F59E0B]'
                          }`}
                        >
                          {isOverdue
                            ? `Overdue ${Math.abs(daysUntilRenewal)}d`
                            : daysUntilRenewal === 0
                              ? 'Due Today'
                              : `In ${daysUntilRenewal}d`}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Renews {sub.nextRenewalDate} · {sub.billingCycle} ·{' '}
                        {sub.autoRenew ? 'Auto-Renew' : 'Manual'}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMarkSubscriptionRenewed?.(sub.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#00A86B] dark:text-[#10B981] bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 rounded-md transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Renewed</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onCancelSubscription?.(sub.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-[#F59E0B] bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 rounded-md transition-colors cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDownloadSubscriptionIcs?.(sub)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                        <span>Add to Calendar (.ics)</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Card 4: Recent Transactions Quick Feed */}
          <section className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                  Recent Transactions
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Latest synced activity across all linked accounts
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('transactions')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline whitespace-nowrap shrink-0"
              >
                View All ({transactions.length})
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              {recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="py-2.5 flex items-center justify-between gap-4 text-sm hover:bg-slate-50/70 dark:hover:bg-[#1E293B]/40 px-2 -mx-2 rounded transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0 w-20">
                      {tx.date}
                    </span>
                    <div className="min-w-0">
                      <div
                        className="font-medium text-[#0F172A] dark:text-slate-100 truncate"
                        title={`Raw bank text: ${tx.rawDescription}`}
                      >
                        {tx.cleanMerchant}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {tx.category} · {tx.accountName}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`font-semibold tabular-nums shrink-0 ${
                      tx.type === 'income'
                        ? 'text-[#00A86B] dark:text-[#10B981]'
                        : 'text-[#0F172A] dark:text-slate-100'
                    }`}
                  >
                    {tx.type === 'income'
                      ? '+'
                      : tx.category === 'Transfer'
                      ? '-'
                      : ''}
                    {formatCurrency(tx.amount)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
