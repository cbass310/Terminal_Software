import React, { useMemo, useState } from 'react';
import {
  Building2,
  Home,
  Plus,
  Edit3,
  Trash2,
  X,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
} from 'lucide-react';
import { PropertyAsset, Transaction } from '../types/finance';
import { computePropertyMonthlyMetrics } from '../utils/financeEngine';
import { CURRENT_MONTH_PREFIX } from '../utils/demoData';
import { formatCurrency } from './OverviewTab';

interface PropertiesTabProps {
  properties: PropertyAsset[];
  transactions: Transaction[];
  isolatePropertyCashFlow?: boolean;
  onToggleIsolatePropertyCashFlow?: (next: boolean) => void;
  onSaveProperty: (property: PropertyAsset) => void;
  onDeleteProperty: (propertyId: string) => void;
  onViewPropertyTransactions?: (propertyId: string) => void;
  retroDark: boolean;
}

export const PropertiesTab: React.FC<PropertiesTabProps> = ({
  properties,
  transactions,
  isolatePropertyCashFlow = false,
  onToggleIsolatePropertyCashFlow,
  onSaveProperty,
  onDeleteProperty,
  onViewPropertyTransactions,
  retroDark,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<PropertyAsset | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [estimatedValueInput, setEstimatedValueInput] = useState('');
  const [mortgageBalanceInput, setMortgageBalanceInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [formError, setFormError] = useState('');

  const currentMonthPrefix = CURRENT_MONTH_PREFIX;

  const propertyMetricsList = useMemo(() => {
    return properties.map((prop) => ({
      property: prop,
      metrics: computePropertyMonthlyMetrics(prop, transactions, currentMonthPrefix),
    }));
  }, [properties, transactions, currentMonthPrefix]);

  const portfolioTotals = useMemo(() => {
    let totalMarketValue = 0;
    let totalMortgage = 0;
    let totalEquity = 0;
    let totalMonthlyCashFlow = 0;

    for (const item of propertyMetricsList) {
      totalMarketValue += item.metrics.marketValue;
      totalMortgage += item.metrics.mortgageBalance;
      totalEquity += item.metrics.equity;
      totalMonthlyCashFlow += item.metrics.monthlyNetCashFlow;
    }

    return {
      totalMarketValue: Number(totalMarketValue.toFixed(2)),
      totalMortgage: Number(totalMortgage.toFixed(2)),
      totalEquity: Number(totalEquity.toFixed(2)),
      totalMonthlyCashFlow: Number(totalMonthlyCashFlow.toFixed(2)),
    };
  }, [propertyMetricsList]);

  const openAddModal = () => {
    setEditingProperty(null);
    setNameInput('');
    setEstimatedValueInput('');
    setMortgageBalanceInput('0');
    setNotesInput('');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (prop: PropertyAsset) => {
    setEditingProperty(prop);
    setNameInput(prop.name);
    setEstimatedValueInput(String(prop.estimatedValue));
    setMortgageBalanceInput(String(prop.mortgageBalance ?? 0));
    setNotesInput(prop.notes || '');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const estVal = parseFloat(estimatedValueInput);
    const mortVal = mortgageBalanceInput.trim() === '' ? 0 : parseFloat(mortgageBalanceInput);

    if (!cleanName) {
      setFormError('Please enter a property name (e.g. "123 Oak St Rental").');
      return;
    }
    if (!Number.isFinite(estVal) || estVal < 0) {
      setFormError('Please enter a valid estimated market value ($0 or greater).');
      return;
    }
    if (!Number.isFinite(mortVal) || mortVal < 0) {
      setFormError('Please enter a valid mortgage / loan balance ($0 or greater).');
      return;
    }

    const nowIso = new Date().toISOString();
    const saved: PropertyAsset = {
      id: editingProperty ? editingProperty.id : `prop-${Date.now()}`,
      name: cleanName,
      estimatedValue: Number(estVal.toFixed(2)),
      mortgageBalance: Number(mortVal.toFixed(2)),
      notes: notesInput.trim() || undefined,
      createdAt: editingProperty?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    onSaveProperty(saved);
    setIsModalOpen(false);
  };

  const previewEquity = (() => {
    const val = parseFloat(estimatedValueInput);
    const mort = mortgageBalanceInput.trim() === '' ? 0 : parseFloat(mortgageBalanceInput);
    const safeVal = Number.isFinite(val) ? val : 0;
    const safeMort = Number.isFinite(mort) ? mort : 0;
    return Number((safeVal - safeMort).toFixed(2));
  })();

  return (
    <div className="tab-fade-slide-enter space-y-6 max-w-full overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
            Properties &amp; Rental Income
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track real estate market values, mortgages, equity included in Net Worth, and monthly rental cash flow.
          </p>
        </div>

        <button
          type="button"
          data-testid="add-property-btn"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white shadow-xs transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Property</span>
        </button>
      </div>

      {/* UPGRADE 4: Rental Property P&L Isolation Toggle */}
      <label className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 flex items-center justify-between gap-4 cursor-pointer">
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-slate-100">
            Isolate Property Cash Flow from Personal Household Budgets
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            When enabled, tagged rental income and property expenses stay visible in Transactions, Net Worth, and P&amp;L cards below, while being excluded from personal Monthly Spending, Household Budgets, and Savings Rate.
          </p>
        </div>
        <input
          type="checkbox"
          data-testid="isolate-property-cashflow-toggle"
          checked={isolatePropertyCashFlow}
          onChange={(e) => onToggleIsolatePropertyCashFlow?.(e.target.checked)}
          className="w-5 h-5 accent-[#00A86B] shrink-0 cursor-pointer"
        />
      </label>

      {/* Portfolio Summary KPIs */}
      <section
        aria-label="Real Estate Portfolio Summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
      >
        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-4 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Market Value
          </div>
          <div className="mt-1.5 text-lg sm:text-xl font-bold text-[#0F172A] dark:text-slate-100 tabular-nums truncate">
            {formatCurrency(portfolioTotals.totalMarketValue)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {properties.length} {properties.length === 1 ? 'property' : 'properties'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-4 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Mortgage Balance
          </div>
          <div className="mt-1.5 text-lg sm:text-xl font-bold text-red-600 dark:text-[#EF4444] tabular-nums truncate">
            {portfolioTotals.totalMortgage > 0 ? '-' : ''}
            {formatCurrency(portfolioTotals.totalMortgage)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Included in Total Debt
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-4 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Total Property Equity
          </div>
          <div
            data-testid="total-property-equity"
            className={`mt-1.5 text-lg sm:text-xl font-bold tabular-nums truncate ${
              portfolioTotals.totalEquity >= 0
                ? 'text-[#00A86B] dark:text-[#10B981]'
                : 'text-red-600 dark:text-[#EF4444]'
            }`}
          >
            {formatCurrency(portfolioTotals.totalEquity)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Included in Net Worth
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-4 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Monthly Net Cash Flow
          </div>
          <div
            className={`mt-1.5 text-lg sm:text-xl font-bold tabular-nums truncate ${
              portfolioTotals.totalMonthlyCashFlow >= 0
                ? 'text-[#00A86B] dark:text-[#10B981]'
                : 'text-red-600 dark:text-[#EF4444]'
            }`}
          >
            {portfolioTotals.totalMonthlyCashFlow > 0 ? '+' : ''}
            {formatCurrency(portfolioTotals.totalMonthlyCashFlow)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Current month tagged net
          </div>
        </div>
      </section>

      {/* Property Cards Grid */}
      {propertyMetricsList.length === 0 ? (
        <div className="bg-white dark:bg-[#111A2E] border border-dashed border-slate-300 dark:border-[#1E293B] rounded-xl p-8 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center">
            <Home className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
            No Real Estate Properties Added Yet
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Add your home or rental properties to automatically include property equity in your Total Net Worth and track monthly net rental cash flow from tagged transactions.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add First Property</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {propertyMetricsList.map(({ property, metrics }) => {
            const isPositiveCashFlow = metrics.monthlyNetCashFlow >= 0;
            const isPositiveEquity = metrics.equity >= 0;

            return (
              <article
                key={property.id}
                data-testid="property-summary-card"
                className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-5 space-y-4 min-w-0"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        retroDark
                          ? 'bg-emerald-950/50 text-[#10B981]'
                          : 'bg-emerald-50 text-[#00A86B]'
                      }`}
                    >
                      <Building2 className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100 truncate">
                        {property.name}
                      </h2>
                      {property.notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {property.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(property)}
                      aria-label={`Edit ${property.name}`}
                      className="p-1.5 rounded-md text-slate-500 hover:text-[#00A86B] dark:text-slate-400 dark:hover:text-[#10B981] hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProperty(property.id)}
                      aria-label={`Delete ${property.name}`}
                      className="p-1.5 rounded-md text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 4 Key Property Summary Metrics */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Market Value
                    </div>
                    <div className="mt-0.5 text-sm sm:text-base font-bold text-[#0F172A] dark:text-slate-100 tabular-nums truncate">
                      {formatCurrency(metrics.marketValue)}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Mortgage
                    </div>
                    <div className="mt-0.5 text-sm sm:text-base font-bold text-slate-800 dark:text-slate-200 tabular-nums truncate">
                      {formatCurrency(metrics.mortgageBalance)}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Equity
                    </div>
                    <div
                      className={`mt-0.5 text-sm sm:text-base font-bold tabular-nums truncate ${
                        isPositiveEquity
                          ? 'text-[#00A86B] dark:text-[#10B981]'
                          : 'text-red-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {formatCurrency(metrics.equity)}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Monthly Net Cash Flow
                    </div>
                    <div
                      className={`mt-0.5 text-sm sm:text-base font-bold tabular-nums flex items-center gap-1 truncate ${
                        isPositiveCashFlow
                          ? 'text-[#00A86B] dark:text-[#10B981]'
                          : 'text-red-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {isPositiveCashFlow ? (
                        <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {metrics.monthlyNetCashFlow > 0 ? '+' : ''}
                        {formatCurrency(metrics.monthlyNetCashFlow)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Current Month Tagged Income vs Expenses Footer (P&L) */}
                <div className="pt-3 border-t border-slate-100 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    <span className="text-[#00A86B] dark:text-[#10B981] font-medium">
                      Gross Rent: +{formatCurrency(metrics.monthlyRentalIncome)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Expenses: -{formatCurrency(metrics.monthlyPropertyExpenses)}
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Annualized: {metrics.monthlyNetCashFlow >= 0 ? '+' : ''}
                      {formatCurrency(metrics.monthlyNetCashFlow * 12, false)}/yr
                    </span>
                  </div>

                  {onViewPropertyTransactions && (
                    <button
                      type="button"
                      onClick={() => onViewPropertyTransactions(property.id)}
                      className="inline-flex items-center gap-1 font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                    >
                      <span>{metrics.taggedTransactionCount} tagged tx</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Property Modal */}
      {isModalOpen && (
        <div
          className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="property-modal-title"
          data-testid="property-form-modal"
        >
          <form
            onSubmit={handleSubmit}
            className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3
                id="property-modal-title"
                className="text-base font-bold text-[#0F172A] dark:text-slate-100"
              >
                {editingProperty ? 'Edit Property' : 'Add Real Estate Property'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close property modal"
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Property Name
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. 123 Oak St Rental"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Estimated Market Value ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={estimatedValueInput}
                  onChange={(e) => setEstimatedValueInput(e.target.value)}
                  placeholder="450000"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mortgage / Loan Balance ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={mortgageBalanceInput}
                  onChange={(e) => setMortgageBalanceInput(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Auto-Calculated Equity
              </span>
              <span
                className={`font-bold tabular-nums ${
                  previewEquity >= 0
                    ? 'text-[#00A86B] dark:text-[#10B981]'
                    : 'text-red-600 dark:text-[#EF4444]'
                }`}
              >
                {formatCurrency(previewEquity)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="e.g. Duplex unit A+B, 30-yr fixed 4.25%"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
              />
            </div>

            {formError && (
              <div className="text-xs font-medium text-red-600 dark:text-[#EF4444]">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="save-property-btn"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
              >
                {editingProperty ? 'Save Changes' : 'Save Property'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
