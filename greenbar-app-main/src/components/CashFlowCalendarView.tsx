import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Account,
  BillReminder,
  CashFlowSettings,
  MembershipSubscription,
  PayScheduleFrequency,
  PayScheduleItem,
  PlannedCashFlowItem,
} from '../types/finance';
import {
  buildCashFlowForecast,
  computeLiquidCashTotal,
  formatLocalIsoDate,
  formatShortLocalDate,
  getDaysInYearMonth,
  getLocalTodayIso,
  parseLocalIsoDate,
} from '../utils/v12Engine';
import { formatCurrency } from './OverviewTab';

interface CashFlowCalendarViewProps {
  accounts: Account[];
  paySchedules: PayScheduleItem[];
  plannedItems: PlannedCashFlowItem[];
  subscriptions: MembershipSubscription[];
  bills: BillReminder[];
  settings: CashFlowSettings;
  onSavePaySchedule: (item: PayScheduleItem) => void;
  onDeletePaySchedule: (id: string) => void;
  onSavePlannedItem: (item: PlannedCashFlowItem) => void;
  onDeletePlannedItem: (id: string) => void;
  onUpdateSettings: (patch: Partial<CashFlowSettings>) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const FREQUENCY_LABELS: Record<PayScheduleFrequency, string> = {
  weekly: 'Weekly',
  biweekly: 'Every 2 Weeks',
  semimonthly: 'Semi-Monthly',
  monthly: 'Monthly',
  last_day_of_month: 'Last Day of Month',
};

export const CashFlowCalendarView: React.FC<CashFlowCalendarViewProps> = ({
  accounts,
  paySchedules,
  plannedItems,
  subscriptions,
  bills,
  settings,
  onSavePaySchedule,
  onDeletePaySchedule,
  onSavePlannedItem,
  onDeletePlannedItem,
  onUpdateSettings,
}) => {
  const todayIso = getLocalTodayIso();
  const todayParts = parseLocalIsoDate(todayIso) || {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    day: new Date().getDate(),
  };

  const [horizonDays, setHorizonDays] = useState<30 | 60 | 90>(30);
  const [viewYear, setViewYear] = useState(todayParts.year);
  const [viewMonth, setViewMonth] = useState(todayParts.month); // 1-12
  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayIso);
  const [thresholdDraft, setThresholdDraft] = useState(String(settings.lowBalanceThreshold ?? 300));

  // Modals
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [editingPay, setEditingPay] = useState<PayScheduleItem | null>(null);
  const [payName, setPayName] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payFrequency, setPayFrequency] = useState<PayScheduleFrequency>('biweekly');
  const [payNextDate, setPayNextDate] = useState(todayIso);
  const [payAccountId, setPayAccountId] = useState('');

  const [plannedModalOpen, setPlannedModalOpen] = useState(false);
  const [editingPlanned, setEditingPlanned] = useState<PlannedCashFlowItem | null>(null);
  const [plannedName, setPlannedName] = useState('');
  const [plannedAmount, setPlannedAmount] = useState('');
  const [plannedType, setPlannedType] = useState<'income' | 'expense'>('expense');
  const [plannedDate, setPlannedDate] = useState(todayIso);
  const [plannedCategory, setPlannedCategory] = useState('');

  const cashAccounts = useMemo(() => accounts.filter((a) => a.type === 'cash'), [accounts]);
  const liveCashBalance = useMemo(() => computeLiquidCashTotal(accounts), [accounts]);

  const forecast = useMemo(
    () =>
      buildCashFlowForecast({
        accounts,
        paySchedules,
        plannedItems,
        subscriptions,
        bills,
        settings,
        startDate: todayIso,
        horizonDays: 90, // always compute 90 days so calendar stepping works cleanly
      }),
    [accounts, paySchedules, plannedItems, subscriptions, bills, settings, todayIso]
  );

  const horizonSummary = useMemo(() => {
    const slice = forecast.days.slice(0, horizonDays);
    let income = 0;
    let expense = 0;
    let lowest = forecast.startingCashBalance;
    let lowestDate = todayIso;
    let lowCount = 0;
    for (let i = 0; i < slice.length; i++) {
      income += slice[i].totalIncome;
      expense += slice[i].totalExpense;
      if (slice[i].isLowBalance) lowCount++;
      if (i === 0 || slice[i].endingBalance < lowest) {
        lowest = slice[i].endingBalance;
        lowestDate = slice[i].date;
      }
    }
    return {
      income: Number(income.toFixed(2)),
      expense: Number(expense.toFixed(2)),
      net: Number((income - expense).toFixed(2)),
      lowest: Number(lowest.toFixed(2)),
      lowestDate,
      lowCount,
    };
  }, [forecast, horizonDays, todayIso]);

  const dayMap = useMemo(() => {
    const map = new Map(forecast.days.map((d) => [d.date, d]));
    return map;
  }, [forecast]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth - 1, 1).getDay();
    const dim = getDaysInYearMonth(viewYear, viewMonth);
    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ iso: null, dayNum: null });
    }
    for (let d = 1; d <= dim; d++) {
      cells.push({ iso: formatLocalIsoDate(viewYear, viewMonth, d), dayNum: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const mobileUpcomingDays = useMemo(() => {
    const slice = forecast.days.slice(0, horizonDays);
    return slice.filter((d) => d.events.length > 0 || d.isLowBalance || d.isToday);
  }, [forecast, horizonDays]);

  const selectedDay = dayMap.get(selectedDayIso) || null;

  const shiftMonth = (delta: number) => {
    const total = viewYear * 12 + (viewMonth - 1) + delta;
    setViewYear(Math.floor(total / 12));
    setViewMonth(((total % 12) + 12) % 12 + 1);
  };

  const handleThresholdBlur = () => {
    const parsed = parseFloat(thresholdDraft);
    const safe = Number.isFinite(parsed) && parsed >= 0 ? Number(parsed.toFixed(2)) : 300;
    setThresholdDraft(String(safe));
    onUpdateSettings({ lowBalanceThreshold: safe });
  };

  const openPayModal = (item?: PayScheduleItem) => {
    if (item) {
      setEditingPay(item);
      setPayName(item.name);
      setPayAmount(String(item.amount));
      setPayFrequency(item.frequency);
      setPayNextDate(item.nextPayDate);
      setPayAccountId(item.accountId || '');
    } else {
      setEditingPay(null);
      setPayName('');
      setPayAmount('');
      setPayFrequency('biweekly');
      setPayNextDate(todayIso);
      setPayAccountId(cashAccounts[0]?.id || '');
    }
    setPayModalOpen(true);
  };

  const submitPayModal = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payAmount);
    if (!payName.trim() || !Number.isFinite(amt) || amt <= 0 || !payNextDate) return;
    onSavePaySchedule({
      id: editingPay?.id || `pay-${Date.now()}`,
      name: payName.trim(),
      amount: Number(amt.toFixed(2)),
      frequency: payFrequency,
      nextPayDate: payNextDate,
      accountId: payAccountId || undefined,
      active: true,
    });
    setPayModalOpen(false);
  };

  const openPlannedModal = (item?: PlannedCashFlowItem, defaultDate?: string) => {
    if (item) {
      setEditingPlanned(item);
      setPlannedName(item.name);
      setPlannedAmount(String(item.amount));
      setPlannedType(item.type);
      setPlannedDate(item.date);
      setPlannedCategory(item.category || '');
    } else {
      setEditingPlanned(null);
      setPlannedName('');
      setPlannedAmount('');
      setPlannedType('expense');
      setPlannedDate(defaultDate || selectedDayIso || todayIso);
      setPlannedCategory('');
    }
    setPlannedModalOpen(true);
  };

  const submitPlannedModal = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(plannedAmount);
    if (!plannedName.trim() || !Number.isFinite(amt) || amt <= 0 || !plannedDate) return;
    onSavePlannedItem({
      id: editingPlanned?.id || `plan-${Date.now()}`,
      name: plannedName.trim(),
      amount: Number(amt.toFixed(2)),
      type: plannedType,
      date: plannedDate,
      category: plannedCategory.trim() || undefined,
    });
    setPlannedModalOpen(false);
  };

  return (
    <div className="space-y-5" data-testid="cashflow-calendar-view">
      {/* 30/60/90 Forecast Strip & Starting Anchor */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-3.5 min-w-0">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Starting Cash Balance
          </div>
          <div className="mt-1 text-lg font-bold text-[#0F172A] dark:text-slate-100 tabular-nums truncate">
            {formatCurrency(forecast.startingCashBalance)}
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ startingBalanceOverride: null })}
            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#00A86B] hover:underline cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Use Current Cash Balance ({formatCurrency(liveCashBalance, false)})</span>
          </button>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-3.5 min-w-0">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {horizonDays}-Day Projected Net
          </div>
          <div
            className={`mt-1 text-lg font-bold tabular-nums truncate ${
              horizonSummary.net >= 0
                ? 'text-[#00A86B] dark:text-[#10B981]'
                : 'text-red-600 dark:text-[#EF4444]'
            }`}
          >
            {horizonSummary.net >= 0 ? '+' : ''}
            {formatCurrency(horizonSummary.net)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            +{formatCurrency(horizonSummary.income, false)} in · -{formatCurrency(horizonSummary.expense, false)} out
          </div>
        </div>

        <div
          className={`bg-white dark:bg-[#111A2E] border mogul-card rounded-lg p-3.5 min-w-0 ${
            horizonSummary.lowest < settings.lowBalanceThreshold
              ? 'border-amber-400 dark:border-amber-500/60'
              : 'border-[#E2E8F0] dark:border-[#1E293B]'
          }`}
        >
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
            {horizonSummary.lowest < settings.lowBalanceThreshold && (
              <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
            )}
            <span>Lowest Projected ({horizonDays}d)</span>
          </div>
          <div
            data-testid="cashflow-lowest-balance"
            className={`mt-1 text-lg font-bold tabular-nums truncate ${
              horizonSummary.lowest < 0
                ? 'text-red-600 dark:text-[#EF4444]'
                : horizonSummary.lowest < settings.lowBalanceThreshold
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-[#0F172A] dark:text-slate-100'
            }`}
          >
            {formatCurrency(horizonSummary.lowest)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            on {formatShortLocalDate(horizonSummary.lowestDate)}
            {horizonSummary.lowCount > 0 && (
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                {' '}· {horizonSummary.lowCount} low day{horizonSummary.lowCount === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg p-3.5 min-w-0">
          <label
            htmlFor="low-balance-threshold"
            className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
          >
            Low-Balance Warning ($)
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              id="low-balance-threshold"
              type="number"
              min="0"
              step="50"
              value={thresholdDraft}
              onChange={(e) => setThresholdDraft(e.target.value)}
              onBlur={handleThresholdBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleThresholdBlur();
              }}
              className="w-full px-2.5 py-1 text-sm font-bold font-mono bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100 tabular-nums"
            />
          </div>
          <div className="mt-1 flex items-center gap-1">
            {([30, 60, 90] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizonDays(h)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                  horizonDays === h
                    ? 'bg-[#00A86B] text-white'
                    : 'bg-slate-100 dark:bg-[#0B111E] text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {h}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Controls Bar: Month Switcher + Add Buttons */}
      <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 min-w-[130px] text-center">
            {MONTH_NAMES[viewMonth - 1]} {viewYear}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="add-pay-schedule-btn"
            onClick={() => openPayModal()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#00A86B] hover:bg-[#008f5a] text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Payday</span>
          </button>
          <button
            type="button"
            data-testid="add-planned-cashflow-btn"
            onClick={() => openPlannedModal()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] text-[#0F172A] dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>One-Time Item</span>
          </button>
        </div>
      </div>

      {/* Main Layout: Calendar Grid + Day Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-3 sm:p-4">
          {/* Desktop / Tablet Calendar Grid */}
          <div className="hidden sm:block">
            <div className="grid grid-cols-7 gap-1 mb-1.5">
              {WEEKDAYS.map((wd) => (
                <div
                  key={wd}
                  className="text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 py-1"
                >
                  {wd}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell, idx) => {
                if (!cell.iso) {
                  return <div key={`empty-${idx}`} className="h-24 rounded-lg bg-slate-50/50 dark:bg-[#0B111E]/40" />;
                }
                const proj = dayMap.get(cell.iso);
                const isSelected = selectedDayIso === cell.iso;
                const isLow = Boolean(proj?.isLowBalance);
                const isNeg = proj ? proj.endingBalance < 0 : false;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDayIso(cell.iso!)}
                    className={`h-24 p-1.5 rounded-lg border text-left flex flex-col justify-between transition-colors cursor-pointer overflow-hidden ${
                      isSelected
                        ? 'border-[#00A86B] ring-1 ring-[#00A86B] bg-emerald-50/40 dark:bg-emerald-950/25'
                        : isNeg
                        ? 'border-red-400/70 bg-red-50/50 dark:bg-red-950/20'
                        : isLow
                        ? 'border-amber-400/70 bg-amber-50/50 dark:bg-amber-950/20'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#0B111E]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-[11px] font-bold tabular-nums ${
                          proj?.isToday
                            ? 'px-1.5 py-0.2 rounded bg-[#00A86B] text-white'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {isLow && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
                    </div>

                    {proj && proj.events.length > 0 && (
                      <div className="space-y-0.5 w-full overflow-hidden">
                        {proj.totalIncome > 0 && (
                          <div className="text-[10px] font-semibold font-mono text-[#00A86B] dark:text-[#10B981] truncate">
                            +{formatCurrency(proj.totalIncome, false)}
                          </div>
                        )}
                        {proj.totalExpense > 0 && (
                          <div className="text-[10px] font-semibold font-mono text-red-600 dark:text-[#EF4444] truncate">
                            -{formatCurrency(proj.totalExpense, false)}
                          </div>
                        )}
                      </div>
                    )}

                    {proj && (
                      <div
                        className={`text-[10px] font-mono tabular-nums truncate ${
                          isNeg
                            ? 'text-red-600 dark:text-[#EF4444] font-bold'
                            : isLow
                            ? 'text-amber-600 dark:text-amber-400 font-bold'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatCurrency(proj.endingBalance, false)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile List Fallback (clean at 390px) */}
          <div className="sm:hidden space-y-2">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 mb-2">
              <CalendarDays className="w-3.5 h-3.5 text-[#00A86B]" />
              <span>Upcoming Cash Flow ({horizonDays} Days)</span>
            </div>
            {mobileUpcomingDays.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Add a payday schedule or planned item to see your cash flow timeline.
              </p>
            ) : (
              mobileUpcomingDays.map((day) => (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedDayIso(day.date)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    selectedDayIso === day.date
                      ? 'border-[#00A86B] bg-emerald-50/40 dark:bg-emerald-950/20'
                      : day.isLowBalance
                      ? 'border-amber-400/70 bg-amber-50/40 dark:bg-amber-950/20'
                      : 'border-[#E2E8F0] dark:border-[#1E293B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                      {formatShortLocalDate(day.date)}
                      {day.isToday ? ' (Today)' : ''}
                    </span>
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${
                        day.endingBalance < 0
                          ? 'text-red-600 dark:text-[#EF4444]'
                          : day.isLowBalance
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#0F172A] dark:text-slate-100'
                      }`}
                    >
                      {formatCurrency(day.endingBalance)}
                    </span>
                  </div>
                  {day.events.length > 0 && (
                    <div className="mt-1.5 space-y-1">
                      {day.events.map((ev) => (
                        <div key={ev.id} className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-600 dark:text-slate-300 truncate pr-2">
                            {ev.title}
                          </span>
                          <span
                            className={`font-mono font-semibold tabular-nums shrink-0 ${
                              ev.type === 'income'
                                ? 'text-[#00A86B] dark:text-[#10B981]'
                                : 'text-red-600 dark:text-[#EF4444]'
                            }`}
                          >
                            {ev.type === 'income' ? '+' : '-'}
                            {formatCurrency(ev.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Selected Day Details + Pay Schedules & Planned Items */}
        <div className="xl:col-span-4 space-y-4">
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                {formatShortLocalDate(selectedDayIso)} Details
              </h3>
              <button
                type="button"
                onClick={() => openPlannedModal(undefined, selectedDayIso)}
                className="text-[11px] font-semibold text-[#00A86B] hover:underline cursor-pointer"
              >
                + Add Item
              </button>
            </div>

            {selectedDay ? (
              <>
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B]">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Projected Ending Cash
                  </span>
                  <span
                    className={`text-sm font-mono font-bold tabular-nums ${
                      selectedDay.endingBalance < 0
                        ? 'text-red-600 dark:text-[#EF4444]'
                        : selectedDay.isLowBalance
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-[#0F172A] dark:text-slate-100'
                    }`}
                  >
                    {formatCurrency(selectedDay.endingBalance)}
                  </span>
                </div>
                {selectedDay.isLowBalance && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 text-amber-800 dark:text-amber-300 text-xs">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Below your {formatCurrency(settings.lowBalanceThreshold, false)} threshold
                    </span>
                  </div>
                )}
                {selectedDay.events.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No scheduled paydays, bills, or subscriptions on this date.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedDay.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                            {ev.title}
                          </div>
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">
                            {ev.source}
                          </div>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            ev.type === 'income'
                              ? 'text-[#00A86B] dark:text-[#10B981]'
                              : 'text-red-600 dark:text-[#EF4444]'
                          }`}
                        >
                          {ev.type === 'income' ? '+' : '-'}
                          {formatCurrency(ev.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select a date within the next 90 days to inspect its projected cash balance.
              </p>
            )}
          </div>

          {/* Payday Schedules List */}
          <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#00A86B]" />
                <span>Payday Schedules ({paySchedules.length})</span>
              </h3>
            </div>
            {paySchedules.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No recurring paydays added yet. Click &ldquo;Add Payday&rdquo; to enable your countdown and cash forecast.
              </p>
            ) : (
              paySchedules.map((ps) => (
                <div
                  key={ps.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                      {ps.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {FREQUENCY_LABELS[ps.frequency]} · Next {formatShortLocalDate(ps.nextPayDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono font-bold text-[#00A86B] tabular-nums">
                      +{formatCurrency(ps.amount, false)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openPayModal(ps)}
                      aria-label={`Edit ${ps.name}`}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePaySchedule(ps.id)}
                      aria-label={`Delete ${ps.name}`}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* One-Time Planned Items List */}
          {plannedItems.length > 0 && (
            <div className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5 text-amber-500" />
                <span>One-Time Planned ({plannedItems.length})</span>
              </h3>
              {plannedItems.map((pi) => (
                <div
                  key={pi.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                      {pi.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatShortLocalDate(pi.date)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        pi.type === 'income' ? 'text-[#00A86B]' : 'text-red-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {pi.type === 'income' ? '+' : '-'}
                      {formatCurrency(pi.amount, false)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openPlannedModal(pi)}
                      aria-label={`Edit ${pi.name}`}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlannedItem(pi.id)}
                      aria-label={`Delete ${pi.name}`}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Payday Schedule Modal */}
      {payModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={submitPayModal}
            className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#00A86B]" />
                <span>{editingPay ? 'Edit Payday Schedule' : 'Add Payday Schedule'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Schedule Name</label>
              <input
                type="text"
                required
                value={payName}
                onChange={(e) => setPayName(e.target.value)}
                placeholder="e.g. Primary Paycheck"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Amount ($)</label>
                <input
                  type="number"
                  required
                  step="0.01"
                  min="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Frequency</label>
                <select
                  value={payFrequency}
                  onChange={(e) => setPayFrequency(e.target.value as PayScheduleFrequency)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly (Every 2 Wks)</option>
                  <option value="semimonthly">Semi-Monthly</option>
                  <option value="monthly">Monthly</option>
                  <option value="last_day_of_month">Last Day of Month</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Next Pay Date</label>
                <input
                  type="date"
                  required
                  value={payNextDate}
                  onChange={(e) => setPayNextDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Account (Optional)</label>
                <select
                  value={payAccountId}
                  onChange={(e) => setPayAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
                >
                  <option value="">All Cash Accounts</option>
                  {cashAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#00A86B] hover:bg-[#008f5a] text-white cursor-pointer"
              >
                Save Schedule
              </button>
            </div>
          </form>
        </div>
      )}

      {/* One-Time Planned Item Modal */}
      {plannedModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={submitPlannedModal}
            className="bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-[#00A86B]" />
                <span>{editingPlanned ? 'Edit Planned Item' : 'Add One-Time Planned Item'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setPlannedModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <input
                type="text"
                required
                value={plannedName}
                onChange={(e) => setPlannedName(e.target.value)}
                placeholder="e.g. Car Insurance, Annual Bonus"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Type</label>
                <select
                  value={plannedType}
                  onChange={(e) => setPlannedType(e.target.value as 'income' | 'expense')}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
                >
                  <option value="expense">Planned Expense (-)</option>
                  <option value="income">Planned Income (+)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Amount ($)</label>
                <input
                  type="number"
                  required
                  step="0.01"
                  min="0.01"
                  value={plannedAmount}
                  onChange={(e) => setPlannedAmount(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={plannedDate}
                  onChange={(e) => setPlannedDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category (Optional)</label>
                <input
                  type="text"
                  value={plannedCategory}
                  onChange={(e) => setPlannedCategory(e.target.value)}
                  placeholder="e.g. Auto, Bonus"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPlannedModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#00A86B] hover:bg-[#008f5a] text-white cursor-pointer"
              >
                Save Item
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
