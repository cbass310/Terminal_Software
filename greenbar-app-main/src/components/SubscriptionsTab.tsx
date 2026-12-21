import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Repeat,
  Plus,
  CalendarPlus,
  Bell,
  CheckCircle2,
  XCircle,
  Edit3,
  Trash2,
  X,
  RotateCcw,
} from 'lucide-react';
import type { SubscriptionBillingCycle, SubscriptionItem } from '../types/finance';
import {
  advanceSubscriptionRenewalDate,
  computeSubscriptionSummary,
  generateSubscriptionIcs,
  getSubscriptionMonthlyEquivalent,
  getUpcomingRenewalSubscriptions,
} from '../utils/financeEngine';
import { formatCurrency } from './OverviewTab';

interface SubscriptionsTabProps {
  subscriptions: SubscriptionItem[];
  categories: string[];
  retroDark: boolean;
  onSaveSubscription: (sub: SubscriptionItem) => void;
  onDeleteSubscription: (subId: string) => void;
  onNotify?: (message: string) => void;
}

export const SubscriptionsTab: React.FC<SubscriptionsTabProps> = ({
  subscriptions,
  categories,
  retroDark,
  onSaveSubscription,
  onDeleteSubscription,
  onNotify,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'canceled'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cycle, setCycle] = useState<SubscriptionBillingCycle>('monthly');
  const [nextRenewalDate, setNextRenewalDate] = useState('2027-01-15');
  const [reminderDaysBefore, setReminderDaysBefore] = useState('3');
  const [autoRenew, setAutoRenew] = useState(true);
  const [status, setStatus] = useState<'active' | 'canceled'>('active');
  const [category, setCategory] = useState('Utilities');
  const [formError, setFormError] = useState('');

  const summary = useMemo(() => computeSubscriptionSummary(subscriptions), [subscriptions]);
  const upcomingRenewals = useMemo(
    () => getUpcomingRenewalSubscriptions(subscriptions),
    [subscriptions]
  );

  const visibleSubscriptions = useMemo(() => {
    return subscriptions
      .filter((s) => (filterStatus === 'all' ? true : s.status === filterStatus))
      .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
  }, [subscriptions, filterStatus]);

  const handleDownloadIcs = (sub: SubscriptionItem) => {
    const icsContent = generateSubscriptionIcs(sub);
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = sub.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    link.download = `greenbar-${safeName || 'subscription'}-renewal.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify?.(`Downloaded calendar reminder (.ics) for ${sub.name}`);
  };

  const handleMarkRenewed = (sub: SubscriptionItem) => {
    const nextDate = advanceSubscriptionRenewalDate(sub.nextRenewalDate, sub.cycle);
    onSaveSubscription({
      ...sub,
      nextRenewalDate: nextDate,
      status: 'active',
    });
    onNotify?.(`Renewed ${sub.name} — next renewal set to ${nextDate}`);
  };

  const handleCancelSubscription = (sub: SubscriptionItem) => {
    onSaveSubscription({
      ...sub,
      status: sub.status === 'active' ? 'canceled' : 'active',
      autoRenew: sub.status === 'active' ? false : sub.autoRenew,
    });
    onNotify?.(
      sub.status === 'active' ? `Marked ${sub.name} as canceled` : `Reactivated ${sub.name}`
    );
  };

  const openAddModal = () => {
    setEditingId(null);
    setName('');
    setAmount('');
    setCycle('monthly');
    setNextRenewalDate(new Date().toISOString().slice(0, 10));
    setReminderDaysBefore('3');
    setAutoRenew(true);
    setStatus('active');
    setCategory(categories[0] || 'Utilities');
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (sub: SubscriptionItem) => {
    setEditingId(sub.id);
    setName(sub.name);
    setAmount(String(sub.amount));
    setCycle(sub.cycle);
    setNextRenewalDate(sub.nextRenewalDate);
    setReminderDaysBefore(String(sub.reminderDaysBefore));
    setAutoRenew(sub.autoRenew);
    setStatus(sub.status);
    setCategory(sub.category || categories[0] || 'Utilities');
    setFormError('');
    setShowModal(true);
  };

  const handleCycleChange = (nextCycle: SubscriptionBillingCycle) => {
    setCycle(nextCycle);
    if (!editingId) {
      setReminderDaysBefore(nextCycle === 'annual' ? '7' : nextCycle === 'quarterly' ? '5' : '3');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const parsedAmount = parseFloat(amount);
    const parsedRemind = parseInt(reminderDaysBefore, 10);

    if (!cleanName) {
      setFormError('Please enter a subscription name.');
      return;
    }
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setFormError('Please enter a positive billing amount.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextRenewalDate)) {
      setFormError('Please choose a valid renewal date.');
      return;
    }

    onSaveSubscription({
      id: editingId || `sub-${Date.now()}`,
      name: cleanName,
      amount: Number(parsedAmount.toFixed(2)),
      cycle,
      nextRenewalDate,
      reminderDaysBefore: isNaN(parsedRemind) ? (cycle === 'annual' ? 7 : 3) : Math.max(0, parsedRemind),
      autoRenew,
      status,
      category,
    });
    setShowModal(false);
  };

  const cardSurface = retroDark
    ? 'bg-[#111A2E] border-[#1E293B] text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  return (
    <div className="tab-fade-slide-enter space-y-6 min-w-0">
      {/* Header */}
      <div className={`border rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 ${cardSurface}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Repeat className="w-5 h-5 text-[#00A86B] dark:text-[#10B981] shrink-0" />
            <h1 className="text-lg font-bold tracking-tight">Subscriptions &amp; Renewal Reminders</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Monitor recurring monthly, quarterly, and annual charges, see your annualized run rate, and export calendar reminders (.ics) with zero push permission prompts.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Subscription
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`border rounded-xl p-4 ${cardSurface}`}>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Subscriptions
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">{summary.activeCount}</div>
        </div>

        <div className={`border rounded-xl p-4 ${cardSurface}`}>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Monthly Equivalent Cost
          </div>
          <div className="mt-1.5 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatCurrency(summary.monthlyEquivalentCost)}
            <span className="text-xs font-normal text-slate-400"> / mo</span>
          </div>
        </div>

        <div className={`border rounded-xl p-4 ${cardSurface}`}>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Annualized Run Rate
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">
            {formatCurrency(summary.annualizedRunRate)}
            <span className="text-xs font-normal text-slate-400"> / yr</span>
          </div>
        </div>
      </div>

      {/* Upcoming Renewals Reminder Card */}
      {upcomingRenewals.length > 0 && (
        <section
          aria-label="Upcoming Subscription Renewals"
          className="border border-amber-300 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/30 rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                Upcoming Renewals ({upcomingRenewals.length})
              </h2>
            </div>
            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
              Within configured reminder window or overdue
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {upcomingRenewals.map(({ subscription: sub, daysUntil }) => {
              const dueLabel =
                daysUntil < 0
                  ? `Overdue by ${Math.abs(daysUntil)}d`
                  : daysUntil === 0
                  ? 'Due today'
                  : `Renews in ${daysUntil}d`;

              return (
                <div
                  key={sub.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    retroDark
                      ? 'bg-[#111A2E] border-amber-800/60'
                      : 'bg-white border-amber-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold truncate">{sub.name}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          {dueLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {sub.nextRenewalDate} · {sub.cycle} · Auto-Renew: {sub.autoRenew ? 'On' : 'Off'}
                      </p>
                    </div>
                    <div className="text-sm font-bold tabular-nums shrink-0">
                      {formatCurrency(sub.amount)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleMarkRenewed(sub)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Renewed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadIcs(sub)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        retroDark
                          ? 'border-[#1E293B] bg-[#0B111E] text-slate-200 hover:bg-[#1E293B]'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                      Add to Calendar (.ics)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancelSubscription(sub)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Bar + Subscriptions List */}
      <div className={`border rounded-xl overflow-hidden ${cardSurface}`}>
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold">Tracked Subscriptions</h2>
          <div className="flex items-center gap-1.5">
            {(['all', 'active', 'canceled'] as const).map((statusKey) => (
              <button
                key={statusKey}
                type="button"
                onClick={() => setFilterStatus(statusKey)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize cursor-pointer transition-colors ${
                  filterStatus === statusKey
                    ? 'bg-[#00A86B] text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                }`}
              >
                {statusKey}
              </button>
            ))}
          </div>
        </div>

        {visibleSubscriptions.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <p>No subscriptions match this view yet.</p>
            <p>
              Add a subscription above or click <strong>Track as Subscription</strong> on any expense row in Transactions.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
            {visibleSubscriptions.map((sub) => {
              const monthlyEq = getSubscriptionMonthlyEquivalent(sub);
              return (
                <div
                  key={sub.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm truncate">{sub.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          sub.status === 'active'
                            ? 'bg-emerald-500/15 text-[#00A86B] dark:text-[#10B981]'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {sub.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                        {sub.cycle}
                      </span>
                      {sub.category && (
                        <span className="text-[11px] text-slate-400">{sub.category}</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
                      <span>Next Renewal: {sub.nextRenewalDate}</span>
                      <span>Remind {sub.reminderDaysBefore}d before</span>
                      <span>Auto-Renew: {sub.autoRenew ? 'On' : 'Off'}</span>
                      <span>Eq: {formatCurrency(monthlyEq)}/mo</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
                    <span className="font-bold text-sm tabular-nums mr-2">
                      {formatCurrency(sub.amount)}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleDownloadIcs(sub)}
                      title="Download .ics calendar reminder"
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                        retroDark
                          ? 'border-[#1E293B] bg-[#0B111E] text-slate-300 hover:text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                      <span className="hidden sm:inline">.ics</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCancelSubscription(sub)}
                      title={sub.status === 'active' ? 'Cancel subscription' : 'Reactivate subscription'}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        sub.status === 'active'
                          ? 'text-slate-500 hover:text-rose-500 hover:bg-rose-500/10'
                          : 'text-[#00A86B] dark:text-[#10B981] hover:bg-emerald-500/10'
                      }`}
                    >
                      {sub.status === 'active' ? (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Cancel</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Reactivate</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(sub)}
                      aria-label={`Edit ${sub.name}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-[#00A86B] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSubscription(sub.id)}
                      aria-label={`Delete ${sub.name}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-[#1E293B]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Subscription Modal */}
      {showModal &&
        createPortal(
          <div
            className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sub-modal-title"
            onClick={() => setShowModal(false)}
          >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className={`modal-scale-fade-enter border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl ${cardSurface}`}
          >
            <div className="flex items-center justify-between">
              <h3 id="sub-modal-title" className="text-base font-bold">
                {editingId ? 'Edit Subscription' : 'Add Subscription'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close subscription modal"
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Subscription Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., iCloud+, Amazon Prime, Equinox"
                className={`w-full px-3 py-2 text-xs rounded-lg border ${
                  retroDark
                    ? 'bg-[#0B111E] border-[#1E293B] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Amount ($)</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="19.99"
                  className={`w-full px-3 py-2 text-xs rounded-lg border tabular-nums ${
                    retroDark
                      ? 'bg-[#0B111E] border-[#1E293B] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Billing Cycle</label>
                <select
                  value={cycle}
                  onChange={(e) => handleCycleChange(e.target.value as SubscriptionBillingCycle)}
                  className={`w-full px-3 py-2 text-xs rounded-lg border ${
                    retroDark
                      ? 'bg-[#0B111E] border-[#1E293B] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Next Renewal Date</label>
                <input
                  type="date"
                  value={nextRenewalDate}
                  onChange={(e) => setNextRenewalDate(e.target.value)}
                  className={`w-full px-3 py-2 text-xs rounded-lg border ${
                    retroDark
                      ? 'bg-[#0B111E] border-[#1E293B] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Reminder Window (days)
                </label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  value={reminderDaysBefore}
                  onChange={(e) => setReminderDaysBefore(e.target.value)}
                  className={`w-full px-3 py-2 text-xs rounded-lg border tabular-nums ${
                    retroDark
                      ? 'bg-[#0B111E] border-[#1E293B] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={`w-full px-3 py-2 text-xs rounded-lg border ${
                    retroDark
                      ? 'bg-[#0B111E] border-[#1E293B] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'active' | 'canceled')}
                  className={`w-full px-3 py-2 text-xs rounded-lg border ${
                    retroDark
                      ? 'bg-[#0B111E] border-[#1E293B] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  <option value="active">Active</option>
                  <option value="canceled">Canceled</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoRenew}
                onChange={(e) => setAutoRenew(e.target.checked)}
                className="rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
              />
              <span>Auto-Renew enabled</span>
            </label>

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
                Save Subscription
              </button>
            </div>
          </form>
        </div>,
          document.body
        )}
    </div>
  );
};
