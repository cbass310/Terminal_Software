import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Home,
  Plus,
  Edit3,
  Trash2,
  X,
  TrendingUp,
  TrendingDown,
  DollarSign,
} from 'lucide-react';
import type { PropertyAsset, Transaction } from '../types/finance';
import { getEffectiveBudgetMonth } from '../utils/financeEngine';
import { CURRENT_MONTH_PREFIX } from '../utils/demoData';
import { formatCurrency } from './OverviewTab';

interface PropertiesTabProps {
  properties: PropertyAsset[];
  transactions: Transaction[];
  retroDark: boolean;
  onSaveProperty: (property: PropertyAsset) => void;
  onDeleteProperty: (propertyId: string) => void;
}

export const PropertiesTab: React.FC<PropertiesTabProps> = ({
  properties,
  transactions,
  retroDark,
  onSaveProperty,
  onDeleteProperty,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(CURRENT_MONTH_PREFIX);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [marketValue, setMarketValue] = useState('');
  const [mortgageBalance, setMortgageBalance] = useState('');
  const [addressOrNote, setAddressOrNote] = useState('');
  const [formError, setFormError] = useState('');

  const availableMonths = useMemo(() => {
    const months = new Set<string>([CURRENT_MONTH_PREFIX]);
    for (const tx of transactions) {
      const m = getEffectiveBudgetMonth(tx);
      if (/^\d{4}-\d{2}$/.test(m)) months.add(m);
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const propertyMetrics = useMemo(() => {
    return properties.map((prop) => {
      const equity = Number((prop.marketValue - prop.mortgageBalance).toFixed(2));
      const taggedTxs = transactions.filter(
        (tx) => tx.propertyId === prop.id && getEffectiveBudgetMonth(tx) === selectedMonth
      );
      let rentalIncome = 0;
      let propertyExpenses = 0;
      for (const tx of taggedTxs) {
        if (tx.category === 'Transfer') continue;
        if (tx.isReimbursement) {
          propertyExpenses = Math.max(0, propertyExpenses - tx.amount);
        } else if (tx.type === 'income') {
          rentalIncome += tx.amount;
        } else {
          propertyExpenses += tx.amount;
        }
      }
      const monthlyNetCashFlow = Number((rentalIncome - propertyExpenses).toFixed(2));
      return {
        property: prop,
        equity,
        rentalIncome: Number(rentalIncome.toFixed(2)),
        propertyExpenses: Number(propertyExpenses.toFixed(2)),
        monthlyNetCashFlow,
        txCount: taggedTxs.length,
      };
    });
  }, [properties, transactions, selectedMonth]);

  const totals = useMemo(() => {
    const totalMarketValue = propertyMetrics.reduce(
      (sum, item) => sum + item.property.marketValue,
      0
    );
    const totalMortgage = propertyMetrics.reduce(
      (sum, item) => sum + item.property.mortgageBalance,
      0
    );
    const totalEquity = propertyMetrics.reduce((sum, item) => sum + item.equity, 0);
    const totalMonthlyCashFlow = propertyMetrics.reduce(
      (sum, item) => sum + item.monthlyNetCashFlow,
      0
    );
    return {
      totalMarketValue: Number(totalMarketValue.toFixed(2)),
      totalMortgage: Number(totalMortgage.toFixed(2)),
      totalEquity: Number(totalEquity.toFixed(2)),
      totalMonthlyCashFlow: Number(totalMonthlyCashFlow.toFixed(2)),
    };
  }, [propertyMetrics]);

  const openAddModal = () => {
    setEditingId(null);
    setName('');
    setMarketValue('');
    setMortgageBalance('0');
    setAddressOrNote('');
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (prop: PropertyAsset) => {
    setEditingId(prop.id);
    setName(prop.name);
    setMarketValue(String(prop.marketValue));
    setMortgageBalance(String(prop.mortgageBalance));
    setAddressOrNote(prop.addressOrNote || '');
    setFormError('');
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const parsedValue = parseFloat(marketValue);
    const parsedMortgage = parseFloat(mortgageBalance || '0');

    if (!cleanName) {
      setFormError('Please enter a property name.');
      return;
    }
    if (isNaN(parsedValue) || parsedValue < 0) {
      setFormError('Please enter a valid non-negative market value.');
      return;
    }
    if (isNaN(parsedMortgage) || parsedMortgage < 0) {
      setFormError('Please enter a valid non-negative mortgage balance.');
      return;
    }

    onSaveProperty({
      id: editingId || `prop-${Date.now()}`,
      name: cleanName,
      marketValue: Number(parsedValue.toFixed(2)),
      mortgageBalance: Number(parsedMortgage.toFixed(2)),
      addressOrNote: addressOrNote.trim() || undefined,
      updatedAt: new Date().toISOString(),
    });
    setShowModal(false);
  };

  const cardSurface = retroDark
    ? 'bg-[#111A2E] border-[#1E293B] text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  return (
    <div className="tab-fade-slide-enter space-y-6 min-w-0">
      {/* Header & Actions */}
      <div className={`border rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 ${cardSurface}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#00A86B] dark:text-[#10B981] shrink-0" />
            <h1 className="text-lg font-bold tracking-tight">Properties &amp; Rental Cash Flow</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Track real estate market values, mortgages, and equity (automatically included in Total Net Worth), plus monthly rental income and property expenses.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>Cash Flow Month:</span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Filter property cash flow month"
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border ${
                retroDark
                  ? 'bg-[#0B111E] border-[#1E293B] text-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Property
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className={`border rounded-xl p-3.5 sm:p-4 ${cardSurface}`}>
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Market Value
          </div>
          <div className="mt-1.5 text-base sm:text-xl font-bold tabular-nums">
            {formatCurrency(totals.totalMarketValue)}
          </div>
        </div>

        <div className={`border rounded-xl p-3.5 sm:p-4 ${cardSurface}`}>
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Mortgage Debt
          </div>
          <div className="mt-1.5 text-base sm:text-xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {totals.totalMortgage > 0 ? `-${formatCurrency(totals.totalMortgage)}` : formatCurrency(0)}
          </div>
        </div>

        <div className={`border rounded-xl p-3.5 sm:p-4 ${cardSurface}`}>
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            Net Property Equity
          </div>
          <div
            className={`mt-1.5 text-base sm:text-xl font-bold tabular-nums ${
              totals.totalEquity >= 0
                ? 'text-[#00A86B] dark:text-[#10B981]'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(totals.totalEquity)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Synced into Total Net Worth</div>
        </div>

        <div className={`border rounded-xl p-3.5 sm:p-4 ${cardSurface}`}>
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            Monthly Net Cash Flow ({selectedMonth})
          </div>
          <div
            className={`mt-1.5 text-base sm:text-xl font-bold tabular-nums ${
              totals.totalMonthlyCashFlow >= 0
                ? 'text-[#00A86B] dark:text-[#10B981]'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {totals.totalMonthlyCashFlow >= 0 ? '+' : '-'}
            {formatCurrency(Math.abs(totals.totalMonthlyCashFlow))}
          </div>
        </div>
      </div>

      {/* Properties List */}
      {propertyMetrics.length === 0 ? (
        <div className={`border rounded-xl p-10 text-center space-y-3 ${cardSurface}`}>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center mx-auto">
            <Home className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold">No properties added yet</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Add your home or rental properties to track real estate equity inside Total Net Worth and tag Rental Income or Property Expenses transactions for per-property monthly cash flow.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add First Property
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {propertyMetrics.map(
            ({
              property,
              equity,
              rentalIncome,
              propertyExpenses,
              monthlyNetCashFlow,
              txCount,
            }) => {
              const ltv =
                property.marketValue > 0
                  ? Math.min(100, Math.max(0, (property.mortgageBalance / property.marketValue) * 100))
                  : 0;
              return (
                <div key={property.id} className={`border rounded-xl p-5 space-y-4 ${cardSurface}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Home className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0" />
                        <h3 className="text-base font-bold truncate">{property.name}</h3>
                      </div>
                      {property.addressOrNote && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {property.addressOrNote}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(property)}
                        aria-label={`Edit ${property.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#00A86B] hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProperty(property.id)}
                        aria-label={`Delete ${property.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Valuation & Equity */}
                  <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Market Value
                      </div>
                      <div className="text-sm font-bold tabular-nums mt-0.5">
                        {formatCurrency(property.marketValue)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Mortgage
                      </div>
                      <div className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                        {formatCurrency(property.mortgageBalance)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Equity
                      </div>
                      <div
                        className={`text-sm font-bold tabular-nums mt-0.5 ${
                          equity >= 0
                            ? 'text-[#00A86B] dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatCurrency(equity)}
                      </div>
                    </div>
                  </div>

                  {/* Equity Bar */}
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      <span>Equity Share</span>
                      <span className="tabular-nums">{(100 - ltv).toFixed(1)}% owned</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#00A86B] dark:bg-[#10B981]"
                        style={{ width: `${Math.max(0, Math.min(100, 100 - ltv))}%` }}
                      />
                    </div>
                  </div>

                  {/* Monthly Net Cash Flow */}
                  <div
                    className={`rounded-lg p-3 border ${
                      retroDark
                        ? 'bg-[#0B111E] border-[#1E293B]'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold flex items-center gap-1.5">
                        <DollarSign className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                        Monthly Net Cash Flow ({selectedMonth})
                      </span>
                      <span
                        className={`text-sm font-bold tabular-nums inline-flex items-center gap-1 ${
                          monthlyNetCashFlow >= 0
                            ? 'text-[#00A86B] dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {monthlyNetCashFlow >= 0 ? (
                          <TrendingUp className="w-3.5 h-3.5" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5" />
                        )}
                        {monthlyNetCashFlow >= 0 ? '+' : '-'}
                        {formatCurrency(Math.abs(monthlyNetCashFlow))}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>Rental Income: +{formatCurrency(rentalIncome)}</span>
                      <span>Property Expenses: -{formatCurrency(propertyExpenses)}</span>
                      <span>{txCount} tagged {txCount === 1 ? 'tx' : 'txs'}</span>
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>
      )}

      {/* Add / Edit Property Modal */}
      {showModal &&
        createPortal(
          <div
            className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="property-modal-title"
            onClick={() => setShowModal(false)}
          >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className={`modal-scale-fade-enter border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl ${cardSurface}`}
          >
            <div className="flex items-center justify-between">
              <h3 id="property-modal-title" className="text-base font-bold">
                {editingId ? 'Edit Property' : 'Add Property'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close property modal"
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Property Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Primary Residence or Austin Duplex"
                className={`w-full px-3 py-2 text-xs rounded-lg border ${
                  retroDark
                    ? 'bg-[#0B111E] border-[#1E293B] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Market Value ($)</label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={marketValue}
                  onChange={(e) => setMarketValue(e.target.value)}
                  placeholder="450000"
                  className={`w-full px-3 py-2 text-xs rounded-lg border tabular-nums ${
                    retroDark
                      ? 'bg-[#0B111E] border-[#1E293B] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Mortgage Balance ($)</label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={mortgageBalance}
                  onChange={(e) => setMortgageBalance(e.target.value)}
                  placeholder="300000"
                  className={`w-full px-3 py-2 text-xs rounded-lg border tabular-nums ${
                    retroDark
                      ? 'bg-[#0B111E] border-[#1E293B] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Address or Note (optional)
              </label>
              <input
                type="text"
                value={addressOrNote}
                onChange={(e) => setAddressOrNote(e.target.value)}
                placeholder="e.g., Unit A & B · 30-yr Fixed @ 5.25%"
                className={`w-full px-3 py-2 text-xs rounded-lg border ${
                  retroDark
                    ? 'bg-[#0B111E] border-[#1E293B] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
            </div>

            {marketValue !== '' && !isNaN(parseFloat(marketValue)) && (
              <div className="text-xs px-3 py-2 rounded-lg bg-emerald-500/10 text-[#00A86B] dark:text-[#10B981] font-semibold flex items-center justify-between">
                <span>Calculated Equity:</span>
                <span className="tabular-nums">
                  {formatCurrency(
                    (parseFloat(marketValue) || 0) - (parseFloat(mortgageBalance || '0') || 0)
                  )}
                </span>
              </div>
            )}

            {formError && (
              <div className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
              >
                Save Property
              </button>
            </div>
          </form>
        </div>,
          document.body
        )}
    </div>
  );
};
