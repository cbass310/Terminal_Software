import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Wallet,
  CreditCard,
  TrendingUp,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Plus,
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
  PropertyAsset,
  Transaction,
} from '../types/finance';
import {
  calculateNetWorth,
  computeCircularHealthMetrics,
  computeMonthlySpendingComparison,
  getEffectiveBudgetMonth,
} from '../utils/financeEngine';
import { CURRENT_MONTH_PREFIX, PREVIOUS_MONTH_PREFIX } from '../utils/demoData';

interface OverviewTabProps {
  accounts: Account[];
  transactions: Transaction[];
  budgetStatuses: BudgetComputedStatus[];
  bills: BillReminder[];
  properties?: PropertyAsset[];
  onToggleBillPaid: (billId: string) => void;
  onNavigateTab: (tab: 'transactions' | 'budgets' | 'trends' | 'optimizer' | 'properties' | 'subscriptions') => void;
  onOpenBankLink: () => void;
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

const SAFE_Y_AXIS_DOMAIN: [number, (dataMax: number) => number] = [
  0,
  (dataMax: number) => (Number.isFinite(dataMax) && dataMax > 0 ? Math.ceil(dataMax * 1.1) : 100),
];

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
  const safePercent = Number.isFinite(percent) ? percent : 0;
  const clamped = Math.max(0, Math.min(100, safePercent));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-4 flex items-center justify-between gap-4 min-w-0 transition-all duration-150 ease-out">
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
  onToggleBillPaid,
  onNavigateTab,
  onOpenBankLink,
  retroDark,
}) => {
  const [openGroups, setOpenGroups] = useState<{
    cash: boolean;
    credit: boolean;
    investment: boolean;
  }>({
    cash: true,
    credit: true,
    investment: true,
  });

  const netWorthStats = calculateNetWorth(accounts, properties);
  const cashAccounts = accounts.filter((a) => a.type === 'cash');
  const creditAccounts = accounts.filter((a) => a.type === 'credit');
  const investmentAccounts = accounts.filter((a) => a.type === 'investment');

  const spendingCurve = computeMonthlySpendingComparison(
    transactions,
    CURRENT_MONTH_PREFIX,
    PREVIOUS_MONTH_PREFIX
  );

  const healthMetrics = computeCircularHealthMetrics(
    accounts,
    transactions,
    budgetStatuses,
    CURRENT_MONTH_PREFIX,
    properties
  );

  // Top 4 categories closest to or over their limit
  const top4Budgets = [...budgetStatuses]
    .sort((a, b) => b.percentUsed - a.percentUsed)
    .slice(0, 4);

  // Recent 7 transactions sorted by date desc
  const recentTransactions = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7);

  // Current month cashflow ("Transfer" neutral; reimbursements reduce spending without inflating income; respects budgetMonth)
  const currentMonthTx = transactions.filter(
    (t) => getEffectiveBudgetMonth(t) === CURRENT_MONTH_PREFIX && t.category !== 'Transfer'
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
  const currentMonthExpenses = Math.max(0, currentMonthGrossExpenses - currentMonthReimbursements);
  const netCashflow = currentMonthIncome - currentMonthExpenses;

  const toggleGroup = (group: 'cash' | 'credit' | 'investment') => {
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
    <div className="tab-fade-slide-enter space-y-6 min-w-0">
      {/* TOP ROW: 3 Compact Gridiron Mogul Circular Health Gauges */}
      <section
        aria-label="Financial Health Circular Gauges"
        className="grid grid-cols-1 md:grid-cols-3 gap-5 min-w-0"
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
          primaryValue={`${
            Number.isFinite(healthMetrics.cashToDebtRatio)
              ? healthMetrics.cashToDebtRatio.toFixed(1)
              : '0.0'
          }x`}
          subtitle={`${formatCurrency(netWorthStats.cashTotal, false)} cash vs. ${formatCurrency(
            netWorthStats.creditDebtTotal,
            false
          )} debt`}
          percent={healthMetrics.cashToDebtGaugePercent}
          strokeColor={retroDark ? '#10B981' : '#00A86B'}
          retroDark={retroDark}
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
        {/* LEFT SIDEBAR: Accounts & Net Worth (4 cols on lg) */}
        <aside className="lg:col-span-4 space-y-5 min-w-0" aria-label="Accounts and Net Worth">
          {/* Big Total Net Worth Summary Card */}
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5 min-w-0">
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
                  {netWorthStats.totalDebt > 0
                    ? `-${formatCurrency(netWorthStats.totalDebt)}`
                    : formatCurrency(0)}
                </div>
              </div>
            </div>

            {properties.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => onNavigateTab('properties')}
                  className="text-slate-500 dark:text-slate-400 hover:text-[#00A86B] dark:hover:text-[#10B981] font-medium cursor-pointer"
                >
                  Real Estate Equity ({properties.length}) →
                </button>
                <span className="font-semibold text-[#00A86B] dark:text-[#10B981] tabular-nums">
                  {formatCurrency(netWorthStats.propertyEquityTotal)}
                </span>
              </div>
            )}

            {accounts.length === 0 && (
              <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-[#1E293B] flex flex-col gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No accounts linked yet. Add your first account or upload a PDF/CSV bank statement to populate your dashboard.
                </p>
                <button
                  type="button"
                  onClick={onOpenBankLink}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add Account or Statement</span>
                </button>
              </div>
            )}
          </div>

          {/* Collapsible Account Groups */}
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg divide-y divide-[#E2E8F0] dark:divide-[#1E293B] min-w-0">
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
                  {cashAccounts.length > 0 ? (
                    cashAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="flex items-center justify-between py-1.5 text-sm"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {acc.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {acc.institution} · ••{acc.mask}
                          </div>
                        </div>
                        <div className="font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums shrink-0">
                          {formatCurrency(acc.balance)}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>No checking or savings accounts linked</span>
                      <button
                        type="button"
                        onClick={onOpenBankLink}
                        className="inline-flex items-center gap-1 font-medium text-[#00A86B] dark:text-[#10B981] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Account
                      </button>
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
                  {netWorthStats.creditDebtTotal > 0
                    ? `-${formatCurrency(netWorthStats.creditDebtTotal)}`
                    : formatCurrency(0)}
                </span>
              </button>

              {openGroups.credit && (
                <div className="px-4 pb-3 pt-1 space-y-2.5 bg-slate-50/50 dark:bg-[#0B111E]/50">
                  {creditAccounts.length > 0 ? (
                    creditAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="flex items-center justify-between py-1.5 text-sm"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {acc.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {acc.institution} · ••{acc.mask}
                          </div>
                        </div>
                        <div className="font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums shrink-0">
                          -{formatCurrency(acc.balance)}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>No credit cards linked</span>
                      <button
                        type="button"
                        onClick={onOpenBankLink}
                        className="inline-flex items-center gap-1 font-medium text-[#00A86B] dark:text-[#10B981] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Account
                      </button>
                    </div>
                  )}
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
                        className="flex items-center justify-between py-1.5 text-sm"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {acc.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {acc.institution} · ••{acc.mask}
                          </div>
                        </div>
                        <div className="font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums shrink-0">
                          {formatCurrency(acc.balance)}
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
          </div>
        </aside>

        {/* MAIN CONTENT (8 cols on lg) */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {/* Card 1: Monthly Spending vs. Last Month Comparison Curve Chart */}
          <section className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                  Monthly Spending vs. Last Month
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Cumulative daily spending comparison · December vs. November
                </p>
              </div>
              <div className="flex items-center gap-5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-0.5 bg-[#00A86B] dark:bg-[#10B981] inline-block" />
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    This Month ({formatCurrency(currentMonthExpenses, false)})
                  </span>
                </div>
                <div className="flex items-center gap-2">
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
            </div>

            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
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
                    domain={SAFE_Y_AXIS_DOMAIN}
                    tickFormatter={(v) => `$${v}`}
                    tick={{ fontSize: 11, fill: retroDark ? '#94a3b8' : '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={56}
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
              </ResponsiveContainer>
            </div>
          </section>

          {/* Middle Row: Budget Snapshot + Cashflow & Bill Reminders */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch min-w-0">
            {/* Card 2: Budget Snapshot (Top 4 categories closest to limit) */}
            <section className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5 flex flex-col justify-between min-w-0">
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
                  {top4Budgets.length > 0 ? (
                    top4Budgets.map((b) => {
                      const safePct = Number.isFinite(b.percentUsed) ? b.percentUsed : 0;
                      const clampedWidth = Math.min(100, Math.max(4, safePct));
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
                                  ({safePct}%)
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
                    })
                  ) : (
                    <div className="py-5 px-3 rounded-md bg-slate-50/70 dark:bg-[#0B111E]/60 border border-dashed border-[#E2E8F0] dark:border-[#1E293B] text-center space-y-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No budget categories created yet. Add an account or create your first rollover budget.
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('budgets')}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Set Up Budgets
                      </button>
                    </div>
                  )}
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
                  {bills.length > 0 ? (
                    bills.map((bill) => (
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
                    ))
                  ) : (
                    <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      No upcoming bill reminders yet. Click{' '}
                      <button
                        type="button"
                        onClick={onOpenBankLink}
                        className="font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                      >
                        + Add Account
                      </button>{' '}
                      to link an account or upload a statement.
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>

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
              {recentTransactions.length > 0 ? (
                recentTransactions.map((tx) => (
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
                ))
              ) : (
                <div className="py-6 text-center space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No transactions recorded yet. Click <strong>+ Add Account</strong> to link a bank or upload a PDF/CSV statement.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenBankLink}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Account or Statement</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
