import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import { Account, PropertyAsset, Transaction } from '../types/finance';
import {
  calculateNetWorth,
  compute12MonthNetWorthTimeline,
  formatAxisCurrencyTick,
  getEffectiveBudgetMonth,
  getTransactionCategoryAmounts,
} from '../utils/financeEngine';
import { CURRENT_MONTH_PREFIX } from '../utils/demoData';
import { formatCurrency } from './OverviewTab';

interface TrendsTabProps {
  accounts: Account[];
  transactions: Transaction[];
  properties?: PropertyAsset[];
  retroDark: boolean;
}

const CHART_COLORS_LIGHT = [
  '#00A86B',
  '#0284C7',
  '#D97706',
  '#7C3AED',
  '#DC2626',
  '#0D9488',
  '#4F46E5',
  '#EA580C',
];

const CHART_COLORS_RETRO = [
  '#00FF88',
  '#00E5FF',
  '#FFB800',
  '#B388FF',
  '#FF3355',
  '#1DE9B6',
  '#82B1FF',
  '#FF6E40',
];

const CASHFLOW_Y_DOMAIN: [(dataMin: number) => number, (dataMax: number) => number] = [
  (dataMin: number) => (Number.isFinite(dataMin) && dataMin < 0 ? Math.floor(dataMin * 1.1) : 0),
  (dataMax: number) => (Number.isFinite(dataMax) && dataMax > 0 ? Math.ceil(dataMax * 1.1) : 100),
];

const NET_WORTH_Y_DOMAIN: [(dataMin: number) => number, (dataMax: number) => number] = [
  (dataMin: number) => (Number.isFinite(dataMin) && dataMin < 0 ? Math.floor(dataMin * 1.1) : 0),
  (dataMax: number) => (Number.isFinite(dataMax) && dataMax > 0 ? Math.ceil(dataMax * 1.1) : 1000),
];

export const TrendsTab: React.FC<TrendsTabProps> = ({
  accounts,
  transactions,
  properties = [],
  retroDark,
}) => {
  const [netWorthHorizon, setNetWorthHorizon] = useState<'6M' | '12M'>('6M');
  const [spendMonthFilter, setSpendMonthFilter] = useState<'2026-12' | '2026-11' | 'ALL'>(
    CURRENT_MONTH_PREFIX
  );

  const palette = retroDark ? CHART_COLORS_RETRO : CHART_COLORS_LIGHT;

  // 1. Spending by Category (Donut chart) — groups by budgetMonth and subtracts reimbursements
  const categoryBreakdown = useMemo(() => {
    const totals: Record<string, number> = {};

    for (const tx of transactions) {
      if (tx.category === 'Transfer') continue;
      const isSpendingOutflow = tx.type === 'expense';
      const isReimb = Boolean(tx.isReimbursement);
      if (!isSpendingOutflow && !isReimb) continue;
      if (spendMonthFilter !== 'ALL' && getEffectiveBudgetMonth(tx) !== spendMonthFilter) continue;

      const entries = getTransactionCategoryAmounts(tx);
      for (const e of entries) {
        if (e.category === 'Transfer') continue;
        totals[e.category] = (totals[e.category] || 0) + (isReimb ? -e.amount : e.amount);
      }
    }

    const positiveEntries = Object.entries(totals)
      .map(([name, val]) => [name, Math.max(0, Number(val.toFixed(2)))] as const)
      .filter(([, val]) => val > 0);
    const grandTotal = positiveEntries.reduce((sum, [, val]) => sum + val, 0);

    return positiveEntries
      .map(([name, value]) => ({
        name,
        value,
        share: grandTotal > 0 ? Number(((value / grandTotal) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [transactions, spendMonthFilter]);

  const totalCategorySpend = categoryBreakdown.reduce((s, c) => s + c.value, 0);

  // 2. Income vs. Expenses Over Time (Bar chart with net surplus line)
  const incomeVsExpensesHistory = useMemo(() => {
    const calcMonth = (prefix: string) => {
      let inc = 0;
      let exp = 0;
      for (const tx of transactions) {
        if (getEffectiveBudgetMonth(tx) !== prefix || tx.category === 'Transfer') continue;
        if (tx.isReimbursement) {
          exp = Math.max(0, exp - tx.amount);
        } else if (tx.type === 'income') {
          inc += tx.amount;
        } else {
          exp += tx.amount;
        }
      }
      return {
        income: Number(inc.toFixed(2)),
        expenses: Number(exp.toFixed(2)),
        surplus: Number((inc - exp).toFixed(2)),
      };
    };

    const jul = calcMonth('2026-07');
    const aug = calcMonth('2026-08');
    const sep = calcMonth('2026-09');
    const oct = calcMonth('2026-10');
    const nov = calcMonth('2026-11');
    const dec = calcMonth('2026-12');

    if (transactions.length === 0) {
      return [
        { month: 'Jul 2026', income: 0, expenses: 0, surplus: 0 },
        { month: 'Aug 2026', income: 0, expenses: 0, surplus: 0 },
        { month: 'Sep 2026', income: 0, expenses: 0, surplus: 0 },
        { month: 'Oct 2026', income: 0, expenses: 0, surplus: 0 },
        { month: 'Nov 2026', income: 0, expenses: 0, surplus: 0 },
        { month: 'Dec 2026', income: 0, expenses: 0, surplus: 0 },
      ];
    }

    const isSeededDemo = transactions.some((t) => t.id === 'tx-01' || t.id === 'tx-16');

    return [
      {
        month: 'Jul 2026',
        income: jul.income || (isSeededDemo ? 8900 : 0),
        expenses: jul.expenses || (isSeededDemo ? 3820 : 0),
        surplus: jul.income || jul.expenses ? jul.surplus : isSeededDemo ? 5080 : 0,
      },
      {
        month: 'Aug 2026',
        income: aug.income || (isSeededDemo ? 8900 : 0),
        expenses: aug.expenses || (isSeededDemo ? 4150 : 0),
        surplus: aug.income || aug.expenses ? aug.surplus : isSeededDemo ? 4750 : 0,
      },
      {
        month: 'Sep 2026',
        income: sep.income || (isSeededDemo ? 9300 : 0),
        expenses: sep.expenses || (isSeededDemo ? 3940 : 0),
        surplus: sep.income || sep.expenses ? sep.surplus : isSeededDemo ? 5360 : 0,
      },
      {
        month: 'Oct 2026',
        income: oct.income || (isSeededDemo ? 9300 : 0),
        expenses: oct.expenses || (isSeededDemo ? 4290 : 0),
        surplus: oct.income || oct.expenses ? oct.surplus : isSeededDemo ? 5010 : 0,
      },
      {
        month: 'Nov 2026',
        income: nov.income,
        expenses: nov.expenses,
        surplus: nov.surplus,
      },
      {
        month: 'Dec 2026',
        income: dec.income,
        expenses: dec.expenses,
        surplus: dec.surplus,
      },
    ];
  }, [transactions]);

  // 3. Net Worth History over 6 / 12 months anchored to live net worth & statement timeline
  const netWorthHistory = useMemo(() => {
    const all12 = compute12MonthNetWorthTimeline(accounts, transactions, properties);
    return netWorthHorizon === '6M' ? all12.slice(6) : all12;
  }, [accounts, transactions, properties, netWorthHorizon]);

  return (
    <div className="tab-fade-slide-enter space-y-6 min-w-0 max-w-full overflow-x-hidden">
      {/* Row 1: Spending by Category (Donut Chart + Table) & Income vs. Expenses Over Time */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch min-w-0">
        {/* Spending by Category Donut (5 cols) */}
        <section className="lg:col-span-5 min-w-0 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg p-5 flex flex-col justify-between transition-colors duration-200">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">
                  Spending by Category
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  Total: {formatCurrency(totalCategorySpend)}
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-zinc-900 rounded-md">
                {(
                  [
                    { id: '2026-12', label: 'Dec' },
                    { id: '2026-11', label: 'Nov' },
                    { id: 'ALL', label: 'All' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSpendMonthFilter(opt.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      spendMonthFilter === opt.id
                        ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-[#00FF88] shadow-xs'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-56 w-full min-w-0 flex items-center justify-center">
              {categoryBreakdown.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {categoryBreakdown.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={palette[index % palette.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: retroDark ? '#09090b' : '#ffffff',
                        borderColor: retroDark ? '#27272a' : '#e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => formatCurrency(Number(val ?? 0))}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-xs text-slate-400 dark:text-zinc-500 text-center px-4">
                  No category spending recorded for this period yet.
                </p>
              )}
            </div>

            <div className="mt-3 divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
              {categoryBreakdown.map((item, idx) => (
                <div
                  key={item.name}
                  className="py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: palette[idx % palette.length] }}
                    />
                    <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">
                      {item.name}
                    </span>
                  </div>
                  <div className="tabular-nums text-slate-600 dark:text-zinc-300 shrink-0">
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">
                      {formatCurrency(item.value)}
                    </span>{' '}
                    · {item.share}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Income vs. Expenses Over Time (7 cols) */}
        <section className="lg:col-span-7 min-w-0 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg p-5 flex flex-col justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">
                  Income vs. Expenses Over Time
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Monthly cashflow bars with Net Surplus trend line
                </p>
              </div>
            </div>

            <div className="h-80 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={incomeVsExpensesHistory}
                  margin={{ top: 12, right: 16, left: 4, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={retroDark ? '#27272a' : '#e2e8f0'}
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: retroDark ? '#a1a1aa' : '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={CASHFLOW_Y_DOMAIN}
                    tickFormatter={(v) => formatAxisCurrencyTick(Number(v), false)}
                    tick={{ fontSize: 11, fill: retroDark ? '#a1a1aa' : '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={68}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: retroDark ? '#09090b' : '#ffffff',
                      borderColor: retroDark ? '#27272a' : '#e2e8f0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown, name: unknown) => [
                      formatCurrency(Number(val ?? 0)),
                      name === 'income' || name === 'Income'
                        ? 'Income'
                        : name === 'expenses' || name === 'Expenses'
                        ? 'Expenses'
                        : 'Net Surplus',
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="income"
                    name="Income"
                    fill={retroDark ? '#00FF88' : '#00A86B'}
                    radius={[4, 4, 0, 0]}
                    barSize={22}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill={retroDark ? '#FF3355' : '#64748b'}
                    radius={[4, 4, 0, 0]}
                    barSize={22}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="surplus"
                    name="Net Surplus"
                    stroke={retroDark ? '#FFB800' : '#D97706'}
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
            <span>
              Nov 2026 Net Surplus:{' '}
              <strong className="text-[#00A86B] dark:text-[#00FF88]">
                {formatCurrency(incomeVsExpensesHistory[4]?.surplus || 0)}
              </strong>
            </span>
            <span>
              Dec 2026 Month-to-Date Surplus:{' '}
              <strong className="text-[#00A86B] dark:text-[#00FF88]">
                {formatCurrency(incomeVsExpensesHistory[5]?.surplus || 0)}
              </strong>
            </span>
          </div>
        </section>
      </div>

      {/* Row 2: Net Worth History over 6/12 Months */}
      <section className="min-w-0 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">
              Net Worth History
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Historical progression of Total Assets, Credit Card Debt, and Net Worth
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-zinc-900 rounded-md">
            <button
              type="button"
              onClick={() => setNetWorthHorizon('6M')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                netWorthHorizon === '6M'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-[#00FF88] shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900'
              }`}
            >
              6 Months
            </button>
            <button
              type="button"
              onClick={() => setNetWorthHorizon('12M')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                netWorthHorizon === '12M'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-[#00FF88] shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900'
              }`}
            >
              12 Months
            </button>
          </div>
        </div>

        <div className="h-72 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={netWorthHistory}
              margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
            >
              <defs>
                <linearGradient id="nwGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor={retroDark ? '#00FF88' : '#00A86B'}
                    stopOpacity={0.25}
                  />
                  <stop
                    offset="95%"
                    stopColor={retroDark ? '#00FF88' : '#00A86B'}
                    stopOpacity={0.0}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={retroDark ? '#27272a' : '#e2e8f0'}
              />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: retroDark ? '#a1a1aa' : '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={NET_WORTH_Y_DOMAIN}
                tickFormatter={(v) => formatAxisCurrencyTick(Number(v), true)}
                tick={{ fontSize: 11, fill: retroDark ? '#a1a1aa' : '#64748b' }}
                axisLine={false}
                tickLine={false}
                width={62}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: retroDark ? '#09090b' : '#ffffff',
                  borderColor: retroDark ? '#27272a' : '#e2e8f0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
                formatter={(val: unknown, name: unknown) => [
                  formatCurrency(Number(val ?? 0)),
                  name === 'netWorth'
                    ? 'Net Worth'
                    : name === 'assets'
                    ? 'Total Assets'
                    : 'Total Debt',
                ]}
              />
              <Area
                type="monotone"
                dataKey="netWorth"
                name="netWorth"
                stroke={retroDark ? '#00FF88' : '#00A86B'}
                strokeWidth={2.5}
                fill="url(#nwGradient)"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="debt"
                name="debt"
                stroke={retroDark ? '#FF3355' : '#DC2626'}
                strokeWidth={1.5}
                fill="none"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
