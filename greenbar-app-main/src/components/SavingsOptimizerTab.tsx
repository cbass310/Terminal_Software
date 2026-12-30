import React, { useEffect, useState } from 'react';
import {
  Landmark,
  CreditCard,
  ShieldCheck,
  Calculator,
  TrendingUp,
  ExternalLink,
  Sliders,
  Lock,
} from 'lucide-react';
import {
  Account,
  ContributionTargetConfig,
  DedicatedFund,
  FinancialGoal,
  PartnerReferralOffer,
  Transaction,
} from '../types/finance';
import { calculateSavingsOptimization } from '../utils/financeEngine';
import { sanitizeReferralUrl } from '../utils/referralOffers';
import { formatCurrency } from './OverviewTab';
import { DedicatedFundsPanel } from './DedicatedFundsPanel';
import { ContributionsPanel } from './ContributionsPanel';

interface SavingsOptimizerTabProps {
  accounts: Account[];
  transactions: Transaction[];
  referralOffers: PartnerReferralOffer[];
  onOpenReferralAdmin: () => void;
  dedicatedFunds?: DedicatedFund[];
  goals?: FinancialGoal[];
  contributionTargets?: ContributionTargetConfig[];
  activeSubTab?: 'savings' | 'dedicated_funds' | 'contributions';
  onChangeSubTab?: (sub: 'savings' | 'dedicated_funds' | 'contributions') => void;
  initialSeedTransaction?: Transaction | null;
  onClearSeedTransaction?: () => void;
  onSaveDedicatedFund?: (fund: DedicatedFund, linkTransactionIds?: string[]) => void;
  onDeleteDedicatedFund?: (fundId: string) => void;
  onLinkTransactionsToFund?: (fundId: string, txIds: string[]) => void;
  onUnlinkTransactionFromFund?: (txId: string) => void;
  onSaveContributionTargetConfig?: (config: ContributionTargetConfig) => void;
  onLinkTransactionsToTarget?: (
    txLinks: Array<{ txId: string; direction: 'contribution' | 'withdrawal' }>,
    targetType: 'goal' | 'investment',
    targetId: string
  ) => void;
  onUnlinkTransactionTarget?: (txId: string) => void;
}

export const SavingsOptimizerTab: React.FC<SavingsOptimizerTabProps> = ({
  accounts,
  transactions,
  referralOffers,
  onOpenReferralAdmin,
  dedicatedFunds = [],
  goals = [],
  contributionTargets = [],
  activeSubTab,
  onChangeSubTab,
  initialSeedTransaction = null,
  onClearSeedTransaction,
  onSaveDedicatedFund,
  onDeleteDedicatedFund,
  onLinkTransactionsToFund,
  onUnlinkTransactionFromFund,
  onSaveContributionTargetConfig,
  onLinkTransactionsToTarget,
  onUnlinkTransactionTarget,
}) => {
  const [selectedApy, setSelectedApy] = useState<number>(4.75);
  const [allocationAmount, setAllocationAmount] = useState<number>(15000);
  const [internalSubTab, setInternalSubTab] = useState<
    'savings' | 'dedicated_funds' | 'contributions'
  >(activeSubTab || 'savings');

  useEffect(() => {
    if (activeSubTab) {
      setInternalSubTab(activeSubTab);
    }
  }, [activeSubTab]);

  useEffect(() => {
    if (initialSeedTransaction) {
      setInternalSubTab('dedicated_funds');
      onChangeSubTab?.('dedicated_funds');
    }
  }, [initialSeedTransaction, onChangeSubTab]);

  const currentSubTab = activeSubTab ?? internalSubTab;
  const setSubTab = (next: 'savings' | 'dedicated_funds' | 'contributions') => {
    setInternalSubTab(next);
    onChangeSubTab?.(next);
  };

  const opt = calculateSavingsOptimization(accounts, transactions, selectedApy);

  const hysaOffers = referralOffers.filter((o) => o.category === 'hysa');
  const cashbackOffers = referralOffers.filter((o) => o.category === 'cashback');
  const brokerageOffers = referralOffers.filter((o) => o.category === 'brokerage');

  const activeFundsCount = dedicatedFunds.filter((f) => !f.isArchived).length;
  const linkedContributionsCount = transactions.filter((t) => Boolean(t.contributionTargetId)).length;

  return (
    <div className="tab-fade-slide-enter space-y-6">
      {/* Sub-view Segmented Switcher: Savings | Dedicated Funds | Contributions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Savings, Dedicated Funds, and Contributions view"
          className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={currentSubTab === 'savings'}
            data-testid="savings-subtab-btn"
            onClick={() => setSubTab('savings')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              currentSubTab === 'savings'
                ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>Savings</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentSubTab === 'dedicated_funds'}
            data-testid="dedicated-funds-subtab-btn"
            onClick={() => setSubTab('dedicated_funds')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              currentSubTab === 'dedicated_funds'
                ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Dedicated Funds</span>
            {activeFundsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-100 text-[#00A86B] dark:bg-emerald-950 dark:text-[#10B981]">
                {activeFundsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentSubTab === 'contributions'}
            data-testid="contributions-subtab-btn"
            onClick={() => setSubTab('contributions')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              currentSubTab === 'contributions'
                ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Contributions</span>
            {linkedContributionsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-100 text-[#00A86B] dark:bg-emerald-950 dark:text-[#10B981]">
                {linkedContributionsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {currentSubTab === 'dedicated_funds' ? (
        <DedicatedFundsPanel
          dedicatedFunds={dedicatedFunds}
          transactions={transactions}
          accounts={accounts}
          initialSeedTransaction={initialSeedTransaction}
          onClearSeedTransaction={onClearSeedTransaction}
          onSaveDedicatedFund={onSaveDedicatedFund || (() => {})}
          onDeleteDedicatedFund={onDeleteDedicatedFund || (() => {})}
          onLinkTransactionsToFund={onLinkTransactionsToFund || (() => {})}
          onUnlinkTransactionFromFund={onUnlinkTransactionFromFund || (() => {})}
        />
      ) : currentSubTab === 'contributions' ? (
        <ContributionsPanel
          transactions={transactions}
          accounts={accounts}
          goals={goals}
          contributionTargets={contributionTargets}
          onSaveContributionTargetConfig={onSaveContributionTargetConfig || (() => {})}
          onLinkTransactionsToTarget={onLinkTransactionsToTarget || (() => {})}
          onUnlinkTransactionTarget={onUnlinkTransactionTarget || (() => {})}
        />
      ) : (
        <>
      {/* Permanent FTC & Financial Disclaimer Banner */}
      <div
        role="region"
        aria-label="FTC and Financial Disclaimer"
        className="bg-amber-50/90 dark:bg-[#111A2E] border border-[#F59E0B]/40 dark:border-[#F59E0B]/50 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4 transition-colors duration-200"
      >
        <div className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 max-w-4xl">
          <ShieldCheck className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <p>
            <strong className="font-semibold text-[#0F172A] dark:text-[#F59E0B]">
              Disclosure:
            </strong>{' '}
            GreenBar is an informational budgeting calculator, not a certified financial advisor.
            Some offers below contain partner or referral links, which may earn a referral reward at
            zero extra cost to you.
          </p>
        </div>
      </div>

      {/* Top Summary Banner: Annual Optimization Potential */}
      <section className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-xs font-bold uppercase tracking-wider text-[#00A86B] dark:text-[#10B981] mb-1">
              Savings Optimizer
            </h1>
            <h2 className="text-xl font-bold text-[#0F172A] dark:text-slate-100">
              You could earn an extra{' '}
              <span className="text-[#00A86B] dark:text-[#10B981] tabular-nums">
                +{formatCurrency(opt.totalCombinedAnnualGain)} / year
              </span>{' '}
              from your existing cash &amp; card spend
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Calculated directly from your {formatCurrency(opt.totalCashBalance)} in linked
              checking/savings balances and {formatCurrency(opt.annualizedCardSpend)} in
              annualized Dining, Groceries, and Shopping spend.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-3.5 text-right">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Extra HYSA Yield</div>
              <div className="text-base font-bold text-[#00A86B] dark:text-[#10B981] tabular-nums">
                +{formatCurrency(opt.totalExtraInterest)}/yr
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Extra Cashback</div>
              <div className="text-base font-bold text-[#F59E0B] tabular-nums">
                +{formatCurrency(opt.extraCashback3Percent)}/yr
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Section 1: High-Yield Savings Offers (6 cols) */}
        <section className="lg:col-span-6 bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Landmark className="w-5 h-5 text-[#00A86B] dark:text-[#10B981]" />
              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                  High-Yield Savings Offers
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Comparing your idle checking/savings cash against {selectedApy.toFixed(2)}% APY
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B111E] rounded-md">
              {[4.75, 4.6, 4.5].map((apy) => (
                <button
                  key={apy}
                  type="button"
                  onClick={() => setSelectedApy(apy)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors tabular-nums whitespace-nowrap shrink-0 ${
                    selectedApy === apy
                      ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {apy.toFixed(2)}% APY
                </button>
              ))}
            </div>
          </div>

          {/* Account-by-Account Yield Breakdown Table */}
          <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#1E293B] rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] text-slate-500 dark:text-slate-400 font-semibold">
                  <th className="py-2.5 px-3">Account</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-3 text-right">Current APY</th>
                  <th className="py-2.5 px-3 text-right">Current Yield</th>
                  <th className="py-2.5 px-3 text-right">Extra at {selectedApy}%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B] tabular-nums">
                {opt.cashAccounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="py-2.5 px-3 font-medium text-[#0F172A] dark:text-slate-100">
                      {acc.name}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                      {formatCurrency(acc.balance)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">
                      {acc.currentApy.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-300">
                      {formatCurrency(acc.currentAnnualInterest)}/yr
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#00A86B] dark:text-[#10B981]">
                      +{formatCurrency(acc.extraAnnualInterest)}/yr
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/80 dark:bg-[#0B111E] border-t border-[#E2E8F0] dark:border-[#1E293B] font-bold tabular-nums">
                  <td className="py-2.5 px-3 text-[#0F172A] dark:text-slate-100">Total Cash</td>
                  <td className="py-2.5 px-3 text-right text-[#0F172A] dark:text-slate-100">
                    {formatCurrency(opt.totalCashBalance)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-500">—</td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                    {formatCurrency(opt.totalCurrentInterest)}/yr
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#00A86B] dark:text-[#10B981]">
                    +{formatCurrency(opt.totalExtraInterest)}/yr
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Partner HYSA Referral Cards */}
          <div className="space-y-3">
            {hysaOffers.map((offer) => {
              const apy = offer.apy || 4.5;
              const projected = Number(((opt.totalCashBalance * apy) / 100).toFixed(2));
              const netGain = Math.max(
                0,
                Number((projected - opt.totalCurrentInterest).toFixed(2))
              );
              const safeHref = sanitizeReferralUrl(offer.referralUrl, offer.id);

              return (
                <div
                  key={offer.id}
                  className="p-4 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/40 dark:bg-[#0B111E]/60 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                      {offer.title} ·{' '}
                      <span className="text-[#00A86B] dark:text-[#10B981] tabular-nums">
                        {apy.toFixed(2)}% APY
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {offer.highlight} · {offer.fee}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-bold text-[#00A86B] dark:text-[#10B981]">
                        +{formatCurrency(netGain)}/yr
                      </div>
                      <div className="text-[11px] text-slate-400">net extra interest</div>
                    </div>

                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>{offer.ctaLabel}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 2: Cashback Credit Card Matches (6 cols) */}
        <section className="lg:col-span-6 bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5 space-y-5">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-[#F59E0B]" />
            <div>
              <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                Cashback Credit Card Matches
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Annual 2%–3% cashback gains based on your Dining, Groceries &amp; Shopping spend
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 p-3.5 bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md tabular-nums">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Annualized Card Spend
              </div>
              <div className="mt-0.5 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                {formatCurrency(opt.annualizedCardSpend)}/yr
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Dining, Grocery &amp; Ent.
              </div>
              <div className="mt-0.5 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                {formatCurrency(opt.annualizedDiningGrocerySpend)}/yr
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Baseline 1% Rewards
              </div>
              <div className="mt-0.5 text-sm font-bold text-slate-600 dark:text-slate-300">
                {formatCurrency(opt.currentEstimatedCashback)}/yr
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {cashbackOffers.map((card) => {
              const extra =
                card.cashbackTier === 'smart3'
                  ? opt.extraCashback3Percent
                  : opt.extraCashback2Percent;
              const welcomeBonus = card.bonusValue || 0;
              const firstYearTotal = Number((extra + welcomeBonus).toFixed(2));
              const safeHref = sanitizeReferralUrl(card.referralUrl, card.id);

              return (
                <div
                  key={card.id}
                  className="p-4 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/40 dark:bg-[#0B111E]/60 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                      {card.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {card.highlight} · {card.fee}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-bold text-[#00A86B] dark:text-[#10B981]">
                        +{formatCurrency(extra)}/yr
                      </div>
                      <div className="text-[11px] text-[#F59E0B] font-semibold">
                        +{formatCurrency(firstYearTotal)} Yr 1 w/ bonus
                      </div>
                    </div>

                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F172A] bg-[#F59E0B] hover:bg-[#d97706] rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>{card.ctaLabel}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3.5 rounded-md bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <Calculator className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
            <span>
              Calculated directly from your imported Dining Out, Groceries, Entertainment,
              Shopping, and Auto/Transport transactions, excluding rent/ACH housing payments.
            </span>
          </div>
        </section>
      </div>

      {/* Section 3: Brokerage & Treasury Offers */}
      <section className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-5 h-5 text-[#00A86B] dark:text-[#10B981]" />
            <div>
              <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                Brokerage &amp; Treasury Offers
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Simulate transfer match bonuses and core treasury sweep yields on idle capital
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <label
              htmlFor="allocation-slider"
              className="font-semibold text-slate-700 dark:text-slate-300"
            >
              Simulated Allocation:{' '}
              <span className="text-[#00A86B] dark:text-[#10B981] font-mono font-bold">
                {formatCurrency(allocationAmount, false)}
              </span>
            </label>
            <input
              id="allocation-slider"
              type="range"
              min={5000}
              max={100000}
              step={5000}
              value={allocationAmount}
              onChange={(e) => setAllocationAmount(Number(e.target.value))}
              className="w-36 accent-[#00A86B]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {brokerageOffers.map((offer) => {
            const annualSweepYield = Number(
              ((allocationAmount * (offer.apy || 4.9)) / 100).toFixed(2)
            );
            const matchBonus = Number(
              (
                (allocationAmount * (offer.bonusRatePct || 1.0)) / 100 +
                (offer.bonusValue || 0)
              ).toFixed(2)
            );
            const totalFirstYearValue = Number((annualSweepYield + matchBonus).toFixed(2));
            const safeHref = sanitizeReferralUrl(offer.referralUrl, offer.id);

            return (
              <div
                key={offer.id}
                className="p-4 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/40 dark:bg-[#0B111E]/60 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F59E0B]">
                      {offer.provider}
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {offer.fee}
                    </span>
                  </div>
                  <h4 className="mt-1 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                    {offer.title}
                  </h4>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {offer.highlight}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200/70 dark:border-[#1E293B] flex items-center justify-between gap-3">
                  <div className="tabular-nums">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Est. Year-1 Yield + Match Bonus
                    </div>
                    <div className="text-base font-bold text-[#00A86B] dark:text-[#10B981]">
                      +{formatCurrency(totalFirstYearValue)}
                    </div>
                  </div>

                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{offer.ctaLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subtle 1-Line Partner Referral Disclosure at the Bottom of the Savings Tab */}
      <p
        data-testid="savings-bottom-referral-disclosure"
        className="text-center text-xs text-slate-400 dark:text-slate-500 pt-1"
      >
        Some links on this page may be partner referral links that support GreenBar at no extra cost to you.
      </p>
        </>
      )}
    </div>
  );
};
