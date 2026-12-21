import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  Account,
  BillReminder,
  CashFlowSettings,
  MembershipSubscription,
  PayScheduleItem,
  PlannedCashFlowItem,
  SubscriptionBillingCycle,
  SubscriptionStatus,
  Transaction,
} from '../types/finance';
import {
  computeMonthlyEquivalentSubscriptionCost,
  generateSubscriptionIcsContent,
  getDefaultReminderDaysForCycle,
  getLocalTodayIsoDate,
  getUpcomingRenewalAlerts,
} from '../utils/financeEngine';
import {
  detectRecurringAndPriceHikes,
  formatShortLocalDate,
} from '../utils/v12Engine';
import { CashFlowCalendarView } from './CashFlowCalendarView';
import { formatCurrency } from './OverviewTab';

export function downloadSubscriptionIcsFile(sub: MembershipSubscription): void {
  const icsContent = generateSubscriptionIcsContent(sub);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = (sub.name || 'subscription')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  link.href = url;
  link.download = `greenbar-${safeName || 'subscription'}-renewal.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface SubscriptionModalPrefill {
  id?: string;
  name?: string;
  amount?: number;
  billingCycle?: SubscriptionBillingCycle;
  nextRenewalDate?: string;
  reminderDaysBefore?: number;
  autoRenew?: boolean;
  status?: SubscriptionStatus;
  category?: string;
  notes?: string;
}

interface SubscriptionFormModalProps {
  isOpen: boolean;
  initialData?: SubscriptionModalPrefill | null;
  categories: string[];
  onClose: () => void;
  onSave: (sub: MembershipSubscription) => void;
}

export const SubscriptionFormModal: React.FC<SubscriptionFormModalProps> = ({
  isOpen,
  initialData,
  categories,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [billingCycle, setBillingCycle] = useState<SubscriptionBillingCycle>('monthly');
  const [nextRenewalDate, setNextRenewalDate] = useState(getLocalTodayIsoDate());
  const [reminderDaysBefore, setReminderDaysBefore] = useState('3');
  const [reminderEditedManually, setReminderEditedManually] = useState(false);
  const [autoRenew, setAutoRenew] = useState(true);
  const [status, setStatus] = useState<SubscriptionStatus>('active');
  const [category, setCategory] = useState('Subscriptions');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const cycle: SubscriptionBillingCycle = initialData?.billingCycle || 'monthly';
    setName(initialData?.name || '');
    setAmount(
      typeof initialData?.amount === 'number' && Number.isFinite(initialData.amount)
        ? String(initialData.amount)
        : ''
    );
    setBillingCycle(cycle);
    setNextRenewalDate(initialData?.nextRenewalDate || getLocalTodayIsoDate());
    setReminderDaysBefore(
      String(
        typeof initialData?.reminderDaysBefore === 'number'
          ? initialData.reminderDaysBefore
          : getDefaultReminderDaysForCycle(cycle)
      )
    );
    setReminderEditedManually(Boolean(initialData?.id));
    setAutoRenew(initialData?.autoRenew ?? true);
    setStatus(initialData?.status || 'active');
    setCategory(initialData?.category || 'Subscriptions');
    setNotes(initialData?.notes || '');
    setFormError('');
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const handleCycleChange = (nextCycle: SubscriptionBillingCycle) => {
    setBillingCycle(nextCycle);
    if (!reminderEditedManually) {
      setReminderDaysBefore(String(getDefaultReminderDaysForCycle(nextCycle)));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const parsedAmount = parseFloat(amount);
    const parsedReminder = parseInt(reminderDaysBefore, 10);

    if (!cleanName) {
      setFormError('Please enter a subscription name (e.g. Costco, Netflix, Gym).');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Please enter a valid positive amount.');
      return;
    }
    if (!nextRenewalDate) {
      setFormError('Please choose a next renewal date.');
      return;
    }

    const safeReminder =
      Number.isFinite(parsedReminder) && parsedReminder >= 0
        ? parsedReminder
        : getDefaultReminderDaysForCycle(billingCycle);

    const nowIso = new Date().toISOString();
    const saved: MembershipSubscription = {
      id: initialData?.id || `sub-${Date.now()}`,
      name: cleanName,
      amount: Number(parsedAmount.toFixed(2)),
      billingCycle,
      nextRenewalDate,
      reminderDaysBefore: safeReminder,
      autoRenew,
      status,
      category: category.trim() || 'Subscriptions',
      notes: notes.trim() || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onSave(saved);
    onClose();
  };

  const categoryChoices = Array.from(new Set(['Subscriptions', ...categories]));

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subscription-modal-title"
      data-testid="subscription-form-modal"
    >
      <form
        onSubmit={handleSubmit}
        className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl my-8"
      >
        <div className="flex items-center justify-between gap-3">
          <h3
            id="subscription-modal-title"
            className="text-base font-bold text-[#0F172A] dark:text-slate-100"
          >
            {initialData?.id ? 'Edit Subscription' : 'Track Membership / Subscription'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscription modal"
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Subscription Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Costco, Netflix, Gym"
            className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Amount ($)
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="15.99"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Billing Cycle
            </label>
            <select
              value={billingCycle}
              onChange={(e) => handleCycleChange(e.target.value as SubscriptionBillingCycle)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="annual">Annual</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Next Renewal Date
            </label>
            <input
              type="date"
              value={nextRenewalDate}
              onChange={(e) => setNextRenewalDate(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Reminder Window (Days Before)
            </label>
            <input
              type="number"
              min="0"
              max="90"
              value={reminderDaysBefore}
              onChange={(e) => {
                setReminderEditedManually(true);
                setReminderDaysBefore(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            >
              <option value="active">Active</option>
              <option value="canceled">Canceled</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            >
              {categoryChoices.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
              Auto-Renew Enabled
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Toggle whether this membership charges automatically
            </div>
          </div>
          <input
            type="checkbox"
            checked={autoRenew}
            onChange={(e) => setAutoRenew(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
          />
        </label>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Notes (Optional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Executive membership, cancel before renewal"
            className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
          />
        </div>

        {formError && (
          <div className="text-xs font-medium text-red-600 dark:text-[#EF4444]">{formError}</div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#1E293B]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="save-subscription-btn"
            className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
          >
            {initialData?.id ? 'Save Changes' : 'Save Subscription'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface SubscriptionsTabProps {
  subscriptions: MembershipSubscription[];
  categories: string[];
  accounts?: Account[];
  transactions?: Transaction[];
  bills?: BillReminder[];
  paySchedules?: PayScheduleItem[];
  plannedCashFlowItems?: PlannedCashFlowItem[];
  cashFlowSettings?: CashFlowSettings;
  dismissedRecurringKeys?: string[];
  onSavePaySchedule?: (item: PayScheduleItem) => void;
  onDeletePaySchedule?: (id: string) => void;
  onSavePlannedItem?: (item: PlannedCashFlowItem) => void;
  onDeletePlannedItem?: (id: string) => void;
  onUpdateCashFlowSettings?: (patch: Partial<CashFlowSettings>) => void;
  onDismissRecurringMerchant?: (merchantKey: string) => void;
  onUpdateSubscriptionAmount?: (subId: string, newAmount: number) => void;
  onOpenAddSubscription: (prefill?: SubscriptionModalPrefill) => void;
  onMarkRenewed: (subId: string) => void;
  onCancelSubscription: (subId: string) => void;
  onReactivateSubscription: (subId: string) => void;
  onDeleteSubscription: (subId: string) => void;
  onDownloadIcs: (sub: MembershipSubscription) => void;
}

export const SubscriptionsTab: React.FC<SubscriptionsTabProps> = ({
  subscriptions,
  accounts = [],
  transactions = [],
  bills = [],
  paySchedules = [],
  plannedCashFlowItems = [],
  cashFlowSettings = { lowBalanceThreshold: 300, isolatePropertyCashFlow: false },
  dismissedRecurringKeys = [],
  onSavePaySchedule = () => {},
  onDeletePaySchedule = () => {},
  onSavePlannedItem = () => {},
  onDeletePlannedItem = () => {},
  onUpdateCashFlowSettings = () => {},
  onDismissRecurringMerchant = () => {},
  onUpdateSubscriptionAmount = () => {},
  onOpenAddSubscription,
  onMarkRenewed,
  onCancelSubscription,
  onReactivateSubscription,
  onDeleteSubscription,
  onDownloadIcs,
}) => {
  const [subView, setSubView] = useState<'subscriptions' | 'calendar'>('subscriptions');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'canceled'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const detection = useMemo(
    () =>
      detectRecurringAndPriceHikes({
        transactions,
        subscriptions,
        dismissedMerchantKeys: dismissedRecurringKeys,
      }),
    [transactions, subscriptions, dismissedRecurringKeys]
  );

  const monthlyEquivalent = useMemo(
    () => computeMonthlyEquivalentSubscriptionCost(subscriptions),
    [subscriptions]
  );

  const annualizedCost = Number((monthlyEquivalent * 12).toFixed(2));
  const activeCount = useMemo(
    () => subscriptions.filter((s) => s.status === 'active').length,
    [subscriptions]
  );
  const upcomingAlerts = useMemo(
    () => getUpcomingRenewalAlerts(subscriptions),
    [subscriptions]
  );
  const alertMap = useMemo(() => {
    const map = new Map<string, { daysUntilRenewal: number; isOverdue: boolean }>();
    for (const a of upcomingAlerts) {
      map.set(a.subscription.id, {
        daysUntilRenewal: a.daysUntilRenewal,
        isOverdue: a.isOverdue,
      });
    }
    return map;
  }, [upcomingAlerts]);

  const filtered = useMemo(() => {
    return [...subscriptions]
      .filter((s) => {
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            s.name.toLowerCase().includes(q) ||
            (s.category || '').toLowerCase().includes(q) ||
            (s.notes || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        return a.nextRenewalDate.localeCompare(b.nextRenewalDate);
      });
  }, [subscriptions, statusFilter, searchQuery]);

  const getCycleLabel = (cycle: SubscriptionBillingCycle) =>
    cycle === 'annual' ? 'Annual' : cycle === 'quarterly' ? 'Quarterly' : 'Monthly';

  const getMonthlyEquiv = (sub: MembershipSubscription) =>
    sub.billingCycle === 'annual'
      ? sub.amount / 12
      : sub.billingCycle === 'quarterly'
        ? sub.amount / 3
        : sub.amount;

  return (
    <div className="tab-fade-slide-enter space-y-6 max-w-full overflow-x-hidden">
      {/* Top Segmented Switcher: Subscriptions | Cash Flow Calendar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] p-1 bg-slate-100 dark:bg-[#0B111E]"
          role="tablist"
          aria-label="Subscriptions sub-views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'subscriptions'}
            data-testid="subscriptions-subview-btn"
            onClick={() => setSubView('subscriptions')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              subView === 'subscriptions'
                ? 'bg-[#00A86B] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Subscriptions</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'calendar'}
            data-testid="cashflow-calendar-subview-btn"
            onClick={() => setSubView('calendar')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              subView === 'calendar'
                ? 'bg-[#00A86B] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Cash Flow Calendar</span>
          </button>
        </div>

        {subView === 'subscriptions' && (
          <button
            type="button"
            data-testid="add-subscription-btn"
            onClick={() => onOpenAddSubscription()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white shadow-xs transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Subscription</span>
          </button>
        )}
      </div>

      {subView === 'calendar' ? (
        <CashFlowCalendarView
          accounts={accounts}
          paySchedules={paySchedules}
          plannedItems={plannedCashFlowItems}
          subscriptions={subscriptions}
          bills={bills}
          settings={cashFlowSettings}
          onSavePaySchedule={onSavePaySchedule}
          onDeletePaySchedule={onDeletePaySchedule}
          onSavePlannedItem={onSavePlannedItem}
          onDeletePlannedItem={onDeletePlannedItem}
          onUpdateSettings={onUpdateCashFlowSettings}
        />
      ) : (
        <>
      {/* Header */}
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
          Subscriptions &amp; Renewal Reminders
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Monitor recurring memberships, catch upcoming annual or monthly renewals early, and export calendar reminders.
        </p>
      </div>

      {/* UPGRADE 5: Client-Side Detected Recurring & Price-Hike Alerts */}
      {(detection.priceIncreaseAlerts.length > 0 || detection.untrackedSuggestions.length > 0) && (
        <section
          data-testid="detected-recurring-panel"
          className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#00A86B]" />
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
              Detected Recurring &amp; Alerts
            </h2>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[#00A86B] dark:text-[#10B981]">
              {detection.priceIncreaseAlerts.length + detection.untrackedSuggestions.length}
            </span>
          </div>

          {detection.priceIncreaseAlerts.map((alert) => (
            <div
              key={alert.subscriptionId}
              data-testid={`price-hike-alert-${alert.subscriptionId}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300/60"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    Price Increase Detected ({formatCurrency(alert.savedAmount)} &rarr; {formatCurrency(alert.latestChargeAmount)})
                  </div>
                  <div className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                    {alert.subscriptionName} · +{formatCurrency(alert.dollarIncrease)} (+{alert.percentIncrease}%) on {formatShortLocalDate(alert.latestChargeDate)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSubscriptionAmount(alert.subscriptionId, alert.latestChargeAmount)
                }
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shrink-0 cursor-pointer"
              >
                Update Subscription Amount
              </button>
            </div>
          ))}

          {detection.untrackedSuggestions.length > 0 && (
            <div className="space-y-2">
              {detection.untrackedSuggestions.slice(0, 6).map((s) => (
                <div
                  key={s.merchantKey}
                  data-testid={`recurring-suggestion-${s.merchantKey}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                      {s.displayName}{' '}
                      <span className="font-mono font-semibold text-slate-500 dark:text-slate-400">
                        ~{formatCurrency(s.averageAmount)}/{s.suggestedCycle === 'annual' ? 'yr' : s.suggestedCycle === 'quarterly' ? 'qtr' : 'mo'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Detected {s.occurrenceCount}x across {s.monthCount} months · Last charged {formatShortLocalDate(s.lastDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenAddSubscription({
                          name: s.displayName,
                          amount: s.lastAmount,
                          billingCycle: s.suggestedCycle,
                          nextRenewalDate: s.suggestedNextDate,
                          category: s.category,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white cursor-pointer"
                    >
                      Track
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismissRecurringMerchant(s.merchantKey)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E2E8F0] dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Top Monthly Equivalent Cost & Summary Strip */}
      <section
        aria-label="Subscription Cost Summary"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Monthly Equivalent Subscription Cost
          </div>
          <div
            data-testid="monthly-equivalent-sub-cost"
            className="mt-1.5 text-2xl font-bold text-[#0F172A] dark:text-[#10B981] tabular-nums"
          >
            {formatCurrency(monthlyEquivalent)}
            <span className="text-xs font-medium text-slate-400 ml-1">/ mo</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Active plans normalized (annual / 12, quarterly / 3)
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Annualized Run Rate
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#0F172A] dark:text-slate-100 tabular-nums">
            {formatCurrency(annualizedCost)}
            <span className="text-xs font-medium text-slate-400 ml-1">/ yr</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {activeCount} active {activeCount === 1 ? 'subscription' : 'subscriptions'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Upcoming Renewal Alerts
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#F59E0B] tabular-nums">
            {upcomingAlerts.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Within reminder window or overdue
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search subscriptions..."
            aria-label="Search subscriptions"
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B111E] rounded-md">
          {(['all', 'active', 'canceled'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1 text-xs font-semibold rounded capitalize transition-colors cursor-pointer ${
                statusFilter === tab
                  ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Subscriptions List */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111A2E] border border-dashed border-slate-300 dark:border-[#1E293B] rounded-xl p-8 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981] flex items-center justify-center">
            <Repeat className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
            {subscriptions.length === 0
              ? 'No Subscriptions Tracked Yet'
              : 'No Subscriptions Match This Filter'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {subscriptions.length === 0
              ? 'Add memberships manually or click "Track as Subscription" on any expense transaction to get timely renewal alerts and calendar reminders.'
              : 'Try clearing your search or switching status filters.'}
          </p>
          {subscriptions.length === 0 && (
            <button
              type="button"
              onClick={() => onOpenAddSubscription()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Subscription</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((sub) => {
            const alert = alertMap.get(sub.id);
            const isCanceled = sub.status === 'canceled';

            return (
              <article
                key={sub.id}
                data-testid="subscription-card"
                className={`bg-white dark:bg-[#111A2E] border rounded-xl p-4 space-y-3 transition-colors ${
                  alert && !isCanceled
                    ? 'border-amber-300 dark:border-amber-700/70'
                    : 'border-[#E2E8F0] dark:border-[#1E293B]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        className={`text-sm sm:text-base font-bold truncate ${
                          isCanceled
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-[#0F172A] dark:text-slate-100'
                        }`}
                      >
                        {sub.name}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-[#0B111E] text-slate-700 dark:text-slate-300">
                        {getCycleLabel(sub.billingCycle)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          isCanceled
                            ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                            : 'bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/50 dark:text-[#10B981]'
                        }`}
                      >
                        {isCanceled ? 'Canceled' : 'Active'}
                      </span>
                      {alert && !isCanceled && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-[#F59E0B]">
                          <Bell className="w-3 h-3" />
                          {alert.isOverdue
                            ? `Overdue by ${Math.abs(alert.daysUntilRenewal)}d`
                            : alert.daysUntilRenewal === 0
                              ? 'Renews Today'
                              : `In ${alert.daysUntilRenewal}d`}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Next renewal:{' '}
                        <strong className="text-slate-700 dark:text-slate-200 tabular-nums">
                          {sub.nextRenewalDate}
                        </strong>
                      </span>
                      <span>· Alert {sub.reminderDaysBefore}d before</span>
                      <span>· {sub.autoRenew ? 'Auto-Renew On' : 'Manual Renew'}</span>
                      {sub.category && <span>· {sub.category}</span>}
                    </div>
                    {sub.notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{sub.notes}</p>
                    )}
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <div className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-slate-100 tabular-nums">
                      {formatCurrency(sub.amount)}
                    </div>
                    {sub.billingCycle !== 'monthly' && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatCurrency(getMonthlyEquiv(sub))} / mo equiv
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Row */}
                <div className="pt-2.5 border-t border-slate-100 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {!isCanceled && (
                      <button
                        type="button"
                        onClick={() => onMarkRenewed(sub.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#00A86B] dark:text-[#10B981] bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 rounded-md transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Renewed</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDownloadIcs(sub)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                      <span>Add to Calendar (.ics)</span>
                    </button>

                    {isCanceled ? (
                      <button
                        type="button"
                        onClick={() => onReactivateSubscription(sub.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Reactivate</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onCancelSubscription(sub.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-700 dark:text-[#F59E0B] bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 rounded-md transition-colors cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenAddSubscription(sub)}
                      aria-label={`Edit ${sub.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSubscription(sub.id)}
                      aria-label={`Delete ${sub.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      </>
      )}
    </div>
  );
};
