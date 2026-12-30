import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  CheckCircle2,
  DollarSign,
  Edit3,
  FileUp,
  Layers,
  Plus,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  Account,
  AssetClass,
  ContributionTargetConfig,
  FinancialGoal,
  InvestmentHolding,
  Transaction,
} from '../types/finance';
import {
  ALL_ASSET_CLASSES,
  computePortfolioSummary,
  detectInvestmentTransferTransactions,
} from '../utils/financeEngine';
import { InvestmentContributionsSummary } from './ContributionsPanel';

interface InvestmentsTabProps {
  holdings: InvestmentHolding[];
  accounts: Account[];
  transactions: Transaction[];
  goals?: FinancialGoal[];
  contributionTargets?: ContributionTargetConfig[];
  darkMode: boolean;
  onSaveHolding: (holding: InvestmentHolding) => void;
  onDeleteHolding: (holdingId: string) => void;
  onRefreshMarketPrices: () => void;
  onApplyBrokerageTransfer: (transactionId: string, amount: number, targetAccountId: string) => void;
  appliedTransferTxIds: string[];
  onOpenImportStatement: () => void;
  onOpenContributionsTracker?: () => void;
}

const ALLOCATION_COLORS: Record<AssetClass, string> = {
  'U.S. Equities': '#00A86B',
  International: '#3B82F6',
  'Bonds/Treasuries': '#F59E0B',
  'Crypto/Digital Assets': '#8B5CF6',
  Cash: '#64748B',
};

export const InvestmentsTab: React.FC<InvestmentsTabProps> = ({
  holdings,
  accounts,
  transactions,
  goals = [],
  contributionTargets = [],
  darkMode,
  onSaveHolding,
  onDeleteHolding,
  onRefreshMarketPrices,
  onApplyBrokerageTransfer,
  appliedTransferTxIds,
  onOpenImportStatement,
  onOpenContributionsTracker,
}) => {
  const [showSp500Benchmark, setShowSp500Benchmark] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [assetClassFilter, setAssetClassFilter] = useState<string>('ALL');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [editingHolding, setEditingHolding] = useState<InvestmentHolding | null>(null);
  const [isHoldingModalOpen, setIsHoldingModalOpen] = useState(false);

  // Modal Form State
  const [tickerInput, setTickerInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [accountIdInput, setAccountIdInput] = useState('acc-invest-vanguard');
  const [sharesInput, setSharesInput] = useState('');
  const [costBasisInput, setCostBasisInput] = useState('');
  const [currentPriceInput, setCurrentPriceInput] = useState('');
  const [assetClassInput, setAssetClassInput] = useState<AssetClass>('U.S. Equities');

  const portfolio = useMemo(
    () => computePortfolioSummary(holdings, accounts),
    [holdings, accounts]
  );

  const transferSuggestions = useMemo(() => {
    const raw = detectInvestmentTransferTransactions(transactions, accounts);
    return raw.filter((item) => !appliedTransferTxIds.includes(item.transactionId));
  }, [transactions, accounts, appliedTransferTxIds]);

  const filteredHoldings = useMemo(() => {
    return holdings.filter((h) => {
      if (assetClassFilter !== 'ALL' && h.assetClass !== assetClassFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          h.ticker.toLowerCase().includes(q) ||
          h.name.toLowerCase().includes(q) ||
          h.accountName.toLowerCase().includes(q) ||
          h.assetClass.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [holdings, assetClassFilter, searchQuery]);

  const investmentAccounts = useMemo(
    () => accounts.filter((a) => a.type === 'investment'),
    [accounts]
  );

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(val);

  const openAddHoldingModal = () => {
    setEditingHolding(null);
    setTickerInput('');
    setNameInput('');
    setAccountIdInput(investmentAccounts[0]?.id || 'acc-invest-vanguard');
    setSharesInput('');
    setCostBasisInput('');
    setCurrentPriceInput('');
    setAssetClassInput('U.S. Equities');
    setIsHoldingModalOpen(true);
  };

  const openEditHoldingModal = (holding: InvestmentHolding) => {
    setEditingHolding(holding);
    setTickerInput(holding.ticker);
    setNameInput(holding.name);
    setAccountIdInput(holding.accountId);
    setSharesInput(String(holding.shares));
    setCostBasisInput(String(holding.costBasis));
    setCurrentPriceInput(String(holding.currentPrice));
    setAssetClassInput(holding.assetClass);
    setIsHoldingModalOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const shares = parseFloat(sharesInput);
    const costBasis = parseFloat(costBasisInput);
    const currentPrice = parseFloat(currentPriceInput);
    if (
      !tickerInput.trim() ||
      !Number.isFinite(shares) ||
      !Number.isFinite(costBasis) ||
      !Number.isFinite(currentPrice) ||
      shares <= 0 ||
      currentPrice <= 0
    ) {
      return;
    }

    const targetAccount =
      accounts.find((a) => a.id === accountIdInput) ||
      investmentAccounts[0] || {
        id: 'acc-invest-vanguard',
        name: 'Vanguard S&P 500 Index Brokerage',
      };

    const saved: InvestmentHolding = {
      id: editingHolding ? editingHolding.id : `hold-${Date.now()}`,
      ticker: tickerInput.trim().toUpperCase(),
      name: nameInput.trim() || tickerInput.trim().toUpperCase(),
      accountId: targetAccount.id,
      accountName: targetAccount.name,
      shares: Number(shares.toFixed(4)),
      costBasis: Number(costBasis.toFixed(2)),
      currentPrice: Number(currentPrice.toFixed(2)),
      assetClass: assetClassInput,
      dayChangePercent: editingHolding?.dayChangePercent ?? 0.75,
    };

    onSaveHolding(saved);
    setIsHoldingModalOpen(false);
  };

  const handleRefreshPricesClick = () => {
    setIsRefreshing(true);
    onRefreshMarketPrices();
    setTimeout(() => setIsRefreshing(false), 350);
  };

  const cardBg = darkMode
    ? 'bg-[#121212] border-[#262626] text-slate-100'
    : 'bg-white border-slate-200 text-slate-800 shadow-xs';
  const subText = darkMode ? 'text-slate-400' : 'text-slate-500';

  const isPositiveAllTime = portfolio.totalGainLossDollar >= 0;
  const isPositiveToday = portfolio.todaysChangeDollar >= 0;

  return (
    <div className="tab-fade-slide-enter space-y-6 max-w-full overflow-x-hidden">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Investments & Portfolio</h1>
          <p className={`text-xs mt-0.5 ${subText}`}>
            Track live brokerage holdings, asset allocation, and cost basis across linked accounts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenImportStatement}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer ${
              darkMode
                ? 'bg-[#171717] border-[#2E2E2E] text-slate-200 hover:bg-[#222]'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileUp className="w-3.5 h-3.5 text-[#00A86B]" />
            Import Brokerage CSV/PDF
          </button>

          <button
            onClick={handleRefreshPricesClick}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer ${
              darkMode
                ? 'bg-[#171717] border-[#2E2E2E] text-slate-200 hover:bg-[#222]'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#00A86B] ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh Live Market Prices
          </button>

          <button
            onClick={openAddHoldingModal}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white shadow-xs transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add / Edit Holding</span>
          </button>
        </div>
      </div>

      {/* Brokerage Transfer Bridge Banner (if brokerage transfer detected) */}
      {transferSuggestions.length > 0 && (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            darkMode
              ? 'bg-[#00A86B]/10 border-[#00A86B]/30 text-slate-100'
              : 'bg-emerald-50/90 border-emerald-200 text-slate-800'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#00A86B] text-white flex items-center justify-center shrink-0 mt-0.5">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#00A86B]">
                  Investment Contribution Detected
                </span>
              </div>
              <p className="text-xs font-medium mt-0.5">
                Found {transferSuggestions[0].brokerageName} transfer ({transferSuggestions[0].rawDescription}) of{' '}
                <span className="font-mono font-bold">
                  {formatCurrency(transferSuggestions[0].amount)}
                </span>{' '}
                on {transferSuggestions[0].date}. Credit this contribution to{' '}
                <span className="font-semibold">{transferSuggestions[0].targetAccountName}</span>?
              </p>
            </div>
          </div>
          <button
            onClick={() =>
              onApplyBrokerageTransfer(
                transferSuggestions[0].transactionId,
                transferSuggestions[0].amount,
                transferSuggestions[0].targetAccountId
              )
            }
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white shrink-0 cursor-pointer"
          >
            Add {formatCurrency(transferSuggestions[0].amount)} to Brokerage
          </button>
        </div>
      )}

      {/* 1. Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`rounded-xl border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${subText}`}>
              Total Portfolio Value
            </span>
            <Layers className="w-4 h-4 text-[#00A86B]" />
          </div>
          <div className="text-2xl font-bold font-mono mt-2">
            {formatCurrency(portfolio.totalPortfolioValue)}
          </div>
          <div className={`text-xs mt-1 ${subText}`}>
            Cost Basis: <span className="font-mono">{formatCurrency(portfolio.totalCostBasis)}</span>
          </div>
        </div>

        <div className={`rounded-xl border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${subText}`}>
              Total All-Time Gain/Loss
            </span>
            {isPositiveAllTime ? (
              <TrendingUp className="w-4 h-4 text-[#10B981]" />
            ) : (
              <TrendingDown className="w-4 h-4 text-[#EF4444]" />
            )}
          </div>
          <div
            className={`text-2xl font-bold font-mono mt-2 ${
              isPositiveAllTime ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {isPositiveAllTime ? '+' : ''}
            {formatCurrency(portfolio.totalGainLossDollar)}
          </div>
          <div
            className={`text-xs font-mono font-semibold mt-1 ${
              isPositiveAllTime ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {isPositiveAllTime ? '+' : ''}
            {portfolio.totalGainLossPercent.toFixed(2)}% All-Time Return
          </div>
        </div>

        <div className={`rounded-xl border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${subText}`}>
              Today&apos;s Change
            </span>
            <ArrowUpRight
              className={`w-4 h-4 ${isPositiveToday ? 'text-[#10B981]' : 'text-[#EF4444]'}`}
            />
          </div>
          <div
            className={`text-2xl font-bold font-mono mt-2 ${
              isPositiveToday ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {isPositiveToday ? '+' : ''}
            {formatCurrency(portfolio.todaysChangeDollar)}
          </div>
          <div
            className={`text-xs font-mono font-semibold mt-1 ${
              isPositiveToday ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {isPositiveToday ? '+' : ''}
            {portfolio.todaysChangePercent.toFixed(2)}% Today
          </div>
        </div>

        <div className={`rounded-xl border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${subText}`}>
              Cash / Uninvested Balance
            </span>
            <Wallet className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div className="text-2xl font-bold font-mono mt-2">
            {formatCurrency(portfolio.uninvestedCashBalance)}
          </div>
          <div className={`text-xs mt-1 ${subText}`}>
            5.15% APY Settlement Sweep (VMFXX)
          </div>
        </div>
      </div>

      {/* 2. Portfolio Value vs. Cost Basis & S&P 500 Benchmark + Asset Allocation Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Portfolio Performance & Benchmark Comparison Chart */}
        <div className={`lg:col-span-8 rounded-xl border p-5 ${cardBg}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold">Portfolio Value vs. Total Cost Basis</h2>
              <p className={`text-xs ${subText}`}>
                12-Month growth trajectory compared against invested principal
              </p>
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showSp500Benchmark}
                  onChange={(e) => setShowSp500Benchmark(e.target.checked)}
                  className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
                />
                <span>S&amp;P 500 Benchmark</span>
              </label>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={portfolio.benchmarkHistory}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="portfolioGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00A86B" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#00A86B" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={darkMode ? '#262626' : '#E2E8F0'}
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[
                    0,
                    (dataMax: number) =>
                      Math.max(1000, Math.ceil((Number.isFinite(dataMax) ? dataMax : 0) * 1.1)),
                  ]}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                  tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#171717' : '#FFFFFF',
                    borderColor: darkMode ? '#2E2E2E' : '#E2E8F0',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                  formatter={(value, name) => [
                    formatCurrency(Number(value ?? 0)),
                    name === 'portfolioValue'
                      ? 'Portfolio Value'
                      : name === 'costBasis'
                      ? 'Total Cost Basis'
                      : 'S&P 500 Benchmark',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="portfolioValue"
                  stroke="#00A86B"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#portfolioGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="costBasis"
                  stroke="#64748B"
                  strokeWidth={1.8}
                  strokeDasharray="4 4"
                  fill="none"
                />
                {showSp500Benchmark && (
                  <Area
                    type="monotone"
                    dataKey="sp500Benchmark"
                    stroke="#F59E0B"
                    strokeWidth={1.8}
                    fill="none"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Asset Allocation Donut */}
        <div className={`lg:col-span-4 rounded-xl border p-5 ${cardBg}`}>
          <h2 className="text-base font-bold">Asset Allocation</h2>
          <p className={`text-xs ${subText} mb-3`}>Diversification by asset class</p>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    portfolio.allocationBreakdown.some((a) => a.value > 0)
                      ? portfolio.allocationBreakdown.filter((a) => a.value > 0)
                      : [{ assetClass: 'Cash' as const, value: 1, sharePct: 0 }]
                  }
                  dataKey="value"
                  nameKey="assetClass"
                  innerRadius={45}
                  outerRadius={70}
                  paddingAngle={portfolio.allocationBreakdown.some((a) => a.value > 0) ? 2 : 0}
                  isAnimationActive={false}
                >
                  {portfolio.allocationBreakdown.some((a) => a.value > 0) ? (
                    portfolio.allocationBreakdown
                      .filter((a) => a.value > 0)
                      .map((entry) => (
                        <Cell
                          key={entry.assetClass}
                          fill={ALLOCATION_COLORS[entry.assetClass]}
                        />
                      ))
                  ) : (
                    <Cell
                      key="empty-allocation-pie"
                      fill={darkMode ? '#262626' : '#E2E8F0'}
                    />
                  )}
                </Pie>
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0))}
                  contentStyle={{
                    backgroundColor: darkMode ? '#171717' : '#FFFFFF',
                    borderColor: darkMode ? '#2E2E2E' : '#E2E8F0',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2 mt-2">
            {portfolio.allocationBreakdown.map((item) => (
              <div key={item.assetClass} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: ALLOCATION_COLORS[item.assetClass] }}
                  />
                  <span className="font-medium">{item.assetClass}</span>
                </div>
                <div className="font-mono flex items-center gap-2">
                  <span className={subText}>{formatCurrency(item.value)}</span>
                  <span className="font-bold w-11 text-right">{item.sharePct.toFixed(1)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Searchable Holdings Table */}
      <div className={`rounded-xl border p-5 ${cardBg}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold">Holdings ({filteredHoldings.length})</h2>
            <p className={`text-xs ${subText}`}>
              Synced positions across {investmentAccounts.map((a) => a.name).join(', ') || 'Brokerage'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${subText}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ticker or asset..."
                className={`pl-8 pr-3 py-1.5 rounded-lg text-xs border w-full sm:w-56 focus:outline-none focus:border-[#00A86B] ${
                  darkMode
                    ? 'bg-[#171717] border-[#2E2E2E] text-slate-100'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}
              />
            </div>

            <select
              value={assetClassFilter}
              onChange={(e) => setAssetClassFilter(e.target.value)}
              className={`px-2.5 py-1.5 rounded-lg text-xs border focus:outline-none focus:border-[#00A86B] ${
                darkMode
                  ? 'bg-[#171717] border-[#2E2E2E] text-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <option value="ALL">All Asset Classes</option>
              {ALL_ASSET_CLASSES.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className={`border-b text-[11px] uppercase tracking-wider font-semibold ${
                  darkMode ? 'border-[#262626] text-slate-400' : 'border-slate-200 text-slate-500'
                }`}
              >
                <th className="py-2.5 px-3">Ticker</th>
                <th className="py-2.5 px-3">Asset Name</th>
                <th className="py-2.5 px-3 hidden md:table-cell">Account</th>
                <th className="py-2.5 px-3 text-right">Shares/Units</th>
                <th className="py-2.5 px-3 text-right hidden sm:table-cell">Cost Basis</th>
                <th className="py-2.5 px-3 text-right hidden sm:table-cell">Current Price</th>
                <th className="py-2.5 px-3 text-right">Market Value</th>
                <th className="py-2.5 px-3 text-right">Unrealized Gain/Loss</th>
                <th className="py-2.5 px-2 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-[#262626] text-xs">
              {filteredHoldings.map((h) => {
                const marketValue = Number((h.shares * h.currentPrice).toFixed(2));
                const gainDollar = Number((marketValue - h.costBasis).toFixed(2));
                const gainPct =
                  h.costBasis > 0 ? Number(((gainDollar / h.costBasis) * 100).toFixed(2)) : 0;
                const isGain = gainDollar >= 0;

                return (
                  <tr
                    key={h.id}
                    className={`transition-colors ${
                      darkMode ? 'hover:bg-[#1A1A1A]' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="py-3 px-3 font-mono font-bold">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-[#00A86B]/15 text-[#00A86B]">
                        {h.ticker}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold">{h.name}</div>
                      <div className={`text-[11px] ${subText}`}>{h.assetClass}</div>
                    </td>
                    <td className={`py-3 px-3 hidden md:table-cell ${subText}`}>
                      {h.accountName}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">{h.shares}</td>
                    <td className="py-3 px-3 text-right font-mono hidden sm:table-cell">
                      {formatCurrency(h.costBasis)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono hidden sm:table-cell">
                      {formatCurrency(h.currentPrice)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold">
                      {formatCurrency(marketValue)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono font-semibold ${
                        isGain ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      <div>
                        {isGain ? '+' : ''}
                        {formatCurrency(gainDollar)}
                      </div>
                      <div className="text-[11px]">
                        ({isGain ? '+' : ''}
                        {gainPct.toFixed(2)}%)
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right">
                      <button
                        onClick={() => openEditHoldingModal(h)}
                        className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                          darkMode ? 'hover:bg-[#262626] text-slate-400' : 'hover:bg-slate-100 text-slate-500'
                        }`}
                        title="Edit Holding"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <InvestmentContributionsSummary
        transactions={transactions}
        accounts={accounts}
        goals={goals}
        contributionTargets={contributionTargets}
        onOpenContributionsTracker={onOpenContributionsTracker}
      />

      {/* Add / Edit Holding Modal */}
      {isHoldingModalOpen && (
        <div className="modal-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div
            className={`modal-scale-fade-enter w-full max-w-md rounded-2xl border p-6 shadow-2xl ${
              darkMode
                ? 'bg-[#121212] border-[#262626] text-slate-100'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">
                {editingHolding ? `Edit ${editingHolding.ticker} Holding` : 'Add Investment Holding'}
              </h3>
              <button
                onClick={() => setIsHoldingModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Ticker Symbol</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. VOO, AAPL, BTC"
                    value={tickerInput}
                    onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
                    className={`w-full px-3 py-2 rounded-lg border font-mono ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Asset Class</label>
                  <select
                    value={assetClassInput}
                    onChange={(e) => setAssetClassInput(e.target.value as AssetClass)}
                    className={`w-full px-3 py-2 rounded-lg border ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  >
                    {ALL_ASSET_CLASSES.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Asset Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Vanguard S&P 500 ETF"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border ${
                    darkMode
                      ? 'bg-[#171717] border-[#2E2E2E] text-white'
                      : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Shares / Units</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={sharesInput}
                    onChange={(e) => setSharesInput(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border font-mono ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Total Cost Basis ($)</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={costBasisInput}
                    onChange={(e) => setCostBasisInput(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border font-mono ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Current Price ($)</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={currentPriceInput}
                    onChange={(e) => setCurrentPriceInput(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border font-mono ${
                      darkMode
                        ? 'bg-[#171717] border-[#2E2E2E] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3">
                {editingHolding ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteHolding(editingHolding.id);
                      setIsHoldingModalOpen(false);
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-semibold text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    Delete Position
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsHoldingModalOpen(false)}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white cursor-pointer"
                  >
                    Save Holding
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
