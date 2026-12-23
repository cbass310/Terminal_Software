import type {
  Account,
  BillReminder,
  BudgetComputedStatus,
  BudgetPaceStatus,
  CashFlowSettings,
  DebtItem,
  DebtPayoffTimelineEntry,
  DebtStrategy,
  DebtStrategyResult,
  MembershipSubscription,
  PayScheduleFrequency,
  PayScheduleItem,
  PlannedCashFlowItem,
  PropertyAsset,
  SubscriptionBillingCycle,
  SubscriptionPriceIncreaseAlert,
  Transaction,
  UntrackedRecurringSuggestion,
} from '../types/finance';
import { getEffectiveBudgetMonth, normalizeCategoryKey } from './financeEngine';

// ===== Strictly Local Calendar Date Helpers (NEVER use new Date("YYYY-MM-DD")) =====

export interface LocalDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export function parseLocalIsoDate(isoDate: string): LocalDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || '').trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  return { year, month, day };
}

export function formatLocalIsoDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  return formatLocalIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function getDaysInYearMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function addLocalDays(isoDate: string, deltaDays: number): string {
  const parts = parseLocalIsoDate(isoDate);
  if (!parts) return isoDate;
  const dt = new Date(parts.year, parts.month - 1, parts.day + deltaDays);
  return formatLocalIsoDate(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

export function diffLocalDays(fromIso: string, toIso: string): number {
  const a = parseLocalIsoDate(fromIso);
  const b = parseLocalIsoDate(toIso);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / 86400000);
}

export function addLocalMonthsClamped(isoDate: string, deltaMonths: number): string {
  const parts = parseLocalIsoDate(isoDate);
  if (!parts) return isoDate;
  const totalMonths = parts.year * 12 + (parts.month - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12 + 12) % 12 + 1;
  const maxDay = getDaysInYearMonth(targetYear, targetMonth);
  const targetDay = Math.min(parts.day, maxDay);
  return formatLocalIsoDate(targetYear, targetMonth, targetDay);
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShortLocalDate(isoDate: string): string {
  const parts = parseLocalIsoDate(isoDate);
  if (!parts) return isoDate;
  return `${SHORT_MONTHS[parts.month - 1]} ${parts.day}`;
}

export function formatShortLocalMonthYear(isoDate: string): string {
  const parts = parseLocalIsoDate(isoDate);
  if (!parts) return isoDate;
  return `${SHORT_MONTHS[parts.month - 1]} ${parts.year}`;
}

// ===== Upgrade 4: Rental Property P&L Isolation Helpers =====

export function isPropertyLinkedTransaction(
  tx: Transaction,
  properties: PropertyAsset[] = []
): boolean {
  if (tx.propertyId && tx.propertyId.trim().length > 0) return true;
  const catKey = normalizeCategoryKey(tx.category);
  const hasAnyProperty = properties.length > 0;
  if (hasAnyProperty && (catKey === 'rental income' || catKey === 'property expenses')) {
    return true;
  }
  return false;
}

export function filterHouseholdTransactions(
  transactions: Transaction[],
  isolatePropertyCashFlow: boolean,
  properties: PropertyAsset[] = []
): Transaction[] {
  if (!isolatePropertyCashFlow) return transactions;
  return transactions.filter((tx) => !isPropertyLinkedTransaction(tx, properties));
}

// ===== Upgrade 2: Bill & Cash Flow Calendar Engine =====

export interface ScheduledCalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  amount: number; // positive dollar value
  type: 'income' | 'expense';
  source: 'payday' | 'subscription' | 'bill' | 'planned';
  category?: string;
  accountId?: string;
}

export interface CashFlowDayProjection {
  date: string; // YYYY-MM-DD
  events: ScheduledCalendarEvent[];
  totalIncome: number;
  totalExpense: number;
  netDelta: number;
  endingBalance: number;
  isLowBalance: boolean;
  isPast: boolean;
  isToday: boolean;
}

export interface CashFlowForecastResult {
  startDate: string;
  endDate: string;
  horizonDays: number;
  startingCashBalance: number;
  lowBalanceThreshold: number;
  days: CashFlowDayProjection[];
  projectedNetCashFlow: number;
  totalScheduledIncome: number;
  totalScheduledExpenses: number;
  lowestBalance: number;
  lowestBalanceDate: string;
  lowBalanceDayCount: number;
  nextPayday: {
    date: string;
    name: string;
    amount: number;
    daysAway: number;
  } | null;
  projectedEndOfMonthCash: number;
}

export function expandPayScheduleInRange(
  schedule: PayScheduleItem,
  startIso: string,
  endIso: string
): ScheduledCalendarEvent[] {
  if (schedule.active === false) return [];
  const startParts = parseLocalIsoDate(startIso);
  const endParts = parseLocalIsoDate(endIso);
  const anchorParts = parseLocalIsoDate(schedule.nextPayDate);
  if (!startParts || !endParts || !anchorParts || schedule.amount <= 0) return [];

  const events: ScheduledCalendarEvent[] = [];
  const pushIfInRange = (iso: string) => {
    if (iso >= startIso && iso <= endIso) {
      events.push({
        id: `pay-${schedule.id}-${iso}`,
        date: iso,
        title: schedule.name,
        amount: Number(schedule.amount.toFixed(2)),
        type: 'income',
        source: 'payday',
        accountId: schedule.accountId,
      });
    }
  };

  if (schedule.frequency === 'weekly' || schedule.frequency === 'biweekly') {
    const stepDays = schedule.frequency === 'weekly' ? 7 : 14;
    let cursor = schedule.nextPayDate;
    let guard = 0;
    while (cursor < startIso && guard < 1000) {
      cursor = addLocalDays(cursor, stepDays);
      guard++;
    }
    while (cursor <= endIso && guard < 2000) {
      pushIfInRange(cursor);
      cursor = addLocalDays(cursor, stepDays);
      guard++;
    }
  } else if (schedule.frequency === 'monthly') {
    let monthOffset = 0;
    let cursor = addLocalMonthsClamped(schedule.nextPayDate, monthOffset);
    let guard = 0;
    while (cursor < startIso && guard < 240) {
      monthOffset++;
      cursor = addLocalMonthsClamped(schedule.nextPayDate, monthOffset);
      guard++;
    }
    while (cursor <= endIso && guard < 360) {
      pushIfInRange(cursor);
      monthOffset++;
      cursor = addLocalMonthsClamped(schedule.nextPayDate, monthOffset);
      guard++;
    }
  } else if (schedule.frequency === 'last_day_of_month') {
    let y = startParts.year;
    let m = startParts.month;
    let guard = 0;
    while (guard < 36) {
      const lastDay = getDaysInYearMonth(y, m);
      const iso = formatLocalIsoDate(y, m, lastDay);
      if (iso > endIso) break;
      pushIfInRange(iso);
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
      guard++;
    }
  } else if (schedule.frequency === 'semimonthly') {
    // Anchor day and +15 days (or 15th & last day if anchor is 15 or >=28)
    const dayA = anchorParts.day;
    const is15OrEnd = dayA === 15 || dayA >= 28;
    let y = startParts.year;
    let m = startParts.month;
    let guard = 0;
    while (guard < 36) {
      const lastDay = getDaysInYearMonth(y, m);
      const days = is15OrEnd
        ? [15, lastDay]
        : Array.from(
            new Set([Math.min(dayA, lastDay), Math.min(dayA <= 15 ? dayA + 15 : dayA - 15, lastDay)])
          ).sort((a, b) => a - b);
      for (const d of days) {
        const iso = formatLocalIsoDate(y, m, d);
        if (iso >= schedule.nextPayDate || diffLocalDays(schedule.nextPayDate, iso) >= 0) {
          pushIfInRange(iso);
        } else {
          // Still project regular semimonthly pattern after start
          pushIfInRange(iso);
        }
      }
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
      if (formatLocalIsoDate(y, m, 1) > endIso) break;
      guard++;
    }
  }

  // Deduplicate by date
  const seen = new Set<string>();
  return events.filter((e) => {
    if (seen.has(e.date)) return false;
    seen.add(e.date);
    return true;
  });
}

export function expandSubscriptionInRange(
  sub: MembershipSubscription,
  startIso: string,
  endIso: string
): ScheduledCalendarEvent[] {
  if (sub.status !== 'active' || sub.amount <= 0) return [];
  const anchor = parseLocalIsoDate(sub.nextRenewalDate);
  if (!anchor) return [];
  const stepMonths =
    sub.billingCycle === 'annual' ? 12 : sub.billingCycle === 'quarterly' ? 3 : 1;

  const events: ScheduledCalendarEvent[] = [];
  let offset = 0;
  let cursor = sub.nextRenewalDate;
  let guard = 0;
  while (cursor < startIso && guard < 240) {
    offset++;
    cursor = addLocalMonthsClamped(sub.nextRenewalDate, offset * stepMonths);
    guard++;
  }
  while (cursor <= endIso && guard < 360) {
    if (cursor >= startIso && cursor <= endIso) {
      events.push({
        id: `sub-${sub.id}-${cursor}`,
        date: cursor,
        title: sub.name,
        amount: Number(sub.amount.toFixed(2)),
        type: 'expense',
        source: 'subscription',
        category: sub.category || 'Subscriptions',
      });
    }
    offset++;
    cursor = addLocalMonthsClamped(sub.nextRenewalDate, offset * stepMonths);
    guard++;
  }
  return events;
}

export function computeLiquidCashTotal(accounts: Account[]): number {
  const total = accounts
    .filter((a) => a.type === 'cash')
    .reduce((sum, a) => sum + (Number.isFinite(a.balance) ? a.balance : 0), 0);
  return Number(total.toFixed(2));
}

export function buildCashFlowForecast(args: {
  accounts: Account[];
  paySchedules: PayScheduleItem[];
  plannedItems: PlannedCashFlowItem[];
  subscriptions: MembershipSubscription[];
  bills: BillReminder[];
  settings: CashFlowSettings;
  startDate?: string; // defaults to local today
  horizonDays?: number; // e.g., 30, 60, 90
}): CashFlowForecastResult {
  const todayIso = args.startDate || getLocalTodayIso();
  const todayParts = parseLocalIsoDate(todayIso) || {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    day: new Date().getDate(),
  };
  const horizonDays = Math.max(1, Math.min(180, Math.round(args.horizonDays ?? 30)));
  const endDate = addLocalDays(todayIso, horizonDays - 1);

  const liquidCash = computeLiquidCashTotal(args.accounts);
  const startingCashBalance =
    typeof args.settings.startingBalanceOverride === 'number' &&
    Number.isFinite(args.settings.startingBalanceOverride)
      ? Number(args.settings.startingBalanceOverride.toFixed(2))
      : liquidCash;

  const threshold = Number.isFinite(args.settings.lowBalanceThreshold)
    ? args.settings.lowBalanceThreshold
    : 300;

  // Gather all events within range
  const allEvents: ScheduledCalendarEvent[] = [];
  for (const sched of args.paySchedules) {
    allEvents.push(...expandPayScheduleInRange(sched, todayIso, endDate));
  }
  for (const sub of args.subscriptions) {
    allEvents.push(...expandSubscriptionInRange(sub, todayIso, endDate));
  }
  for (const bill of args.bills) {
    if (bill.isPaid || bill.amount <= 0) continue;
    if (bill.dueDate >= todayIso && bill.dueDate <= endDate) {
      allEvents.push({
        id: `bill-${bill.id}-${bill.dueDate}`,
        date: bill.dueDate,
        title: bill.title,
        amount: Number(bill.amount.toFixed(2)),
        type: 'expense',
        source: 'bill',
        category: bill.category,
      });
    }
  }
  for (const item of args.plannedItems) {
    if (item.amount <= 0) continue;
    if (item.date >= todayIso && item.date <= endDate) {
      allEvents.push({
        id: `planned-${item.id}`,
        date: item.date,
        title: item.name,
        amount: Number(item.amount.toFixed(2)),
        type: item.type,
        source: 'planned',
        category: item.category,
        accountId: item.accountId,
      });
    }
  }

  const eventsByDate = new Map<string, ScheduledCalendarEvent[]>();
  for (const ev of allEvents) {
    const list = eventsByDate.get(ev.date) || [];
    list.push(ev);
    eventsByDate.set(ev.date, list);
  }

  const days: CashFlowDayProjection[] = [];
  let running = startingCashBalance;
  let totalScheduledIncome = 0;
  let totalScheduledExpenses = 0;
  let lowestBalance = startingCashBalance;
  let lowestBalanceDate = todayIso;
  let lowBalanceDayCount = 0;

  const endOfMonthIso = formatLocalIsoDate(
    todayParts.year,
    todayParts.month,
    getDaysInYearMonth(todayParts.year, todayParts.month)
  );
  let projectedEndOfMonthCash = startingCashBalance;

  for (let i = 0; i < horizonDays; i++) {
    const dateIso = addLocalDays(todayIso, i);
    const dayEvents = (eventsByDate.get(dateIso) || []).sort((a, b) =>
      a.type === b.type ? a.title.localeCompare(b.title) : a.type === 'income' ? -1 : 1
    );
    const dayIncome = Number(
      dayEvents
        .filter((e) => e.type === 'income')
        .reduce((s, e) => s + e.amount, 0)
        .toFixed(2)
    );
    const dayExpense = Number(
      dayEvents
        .filter((e) => e.type === 'expense')
        .reduce((s, e) => s + e.amount, 0)
        .toFixed(2)
    );
    const netDelta = Number((dayIncome - dayExpense).toFixed(2));
    running = Number((running + netDelta).toFixed(2));

    totalScheduledIncome = Number((totalScheduledIncome + dayIncome).toFixed(2));
    totalScheduledExpenses = Number((totalScheduledExpenses + dayExpense).toFixed(2));

    const isLowBalance = running < threshold;
    if (isLowBalance) lowBalanceDayCount++;
    if (i === 0 || running < lowestBalance) {
      lowestBalance = running;
      lowestBalanceDate = dateIso;
    }
    if (dateIso <= endOfMonthIso) {
      projectedEndOfMonthCash = running;
    }

    days.push({
      date: dateIso,
      events: dayEvents,
      totalIncome: dayIncome,
      totalExpense: dayExpense,
      netDelta,
      endingBalance: running,
      isLowBalance,
      isPast: false,
      isToday: i === 0,
    });
  }

  // Next payday lookup (extend up to 90 days if needed)
  let nextPayday: CashFlowForecastResult['nextPayday'] = null;
  const searchEnd = addLocalDays(todayIso, 90);
  const paydayCandidates: ScheduledCalendarEvent[] = [];
  for (const sched of args.paySchedules) {
    paydayCandidates.push(...expandPayScheduleInRange(sched, todayIso, searchEnd));
  }
  paydayCandidates.sort((a, b) => a.date.localeCompare(b.date));
  if (paydayCandidates.length > 0) {
    const first = paydayCandidates[0];
    nextPayday = {
      date: first.date,
      name: first.title,
      amount: first.amount,
      daysAway: Math.max(0, diffLocalDays(todayIso, first.date)),
    };
  }

  return {
    startDate: todayIso,
    endDate,
    horizonDays,
    startingCashBalance,
    lowBalanceThreshold: threshold,
    days,
    projectedNetCashFlow: Number((totalScheduledIncome - totalScheduledExpenses).toFixed(2)),
    totalScheduledIncome,
    totalScheduledExpenses,
    lowestBalance,
    lowestBalanceDate,
    lowBalanceDayCount,
    nextPayday,
    projectedEndOfMonthCash,
  };
}

// ===== Upgrade 1: Actionable Dashboard Pacing Engine =====

export interface DashboardPacingMetrics {
  yearMonth: string;
  dayOfMonth: number;
  daysInMonth: number;
  remainingDaysInMonth: number;
  percentMonthElapsed: number; // 0-100
  totalEffectiveBudget: number;
  netSpentThisMonth: number;
  percentBudgetSpent: number; // >=0, 0 when budget is 0
  paceDeltaPercent: number; // percentBudgetSpent - percentMonthElapsed
  status: BudgetPaceStatus;
  statusLabel: 'On Track' | 'Tight Pace' | 'Over Pace';
  remainingAllowance: number;
  dailySafeSpend: number;
  projectedEndOfMonthSpend: number;
  hasBudget: boolean;
}

export function getMonthPaceMarkerPercent(
  targetYearMonth: string,
  todayIso: string = getLocalTodayIso()
): number | null {
  const parts = parseLocalIsoDate(todayIso);
  if (!parts) return null;
  const currentYm = `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}`;
  if (targetYearMonth !== currentYm) return null;
  const dim = getDaysInYearMonth(parts.year, parts.month);
  if (dim <= 0) return null;
  return Math.max(0, Math.min(100, Number(((parts.day / dim) * 100).toFixed(1))));
}

export function computeDashboardPacing(args: {
  budgetStatuses: BudgetComputedStatus[];
  transactions: Transaction[];
  yearMonth: string;
  todayIso?: string;
}): DashboardPacingMetrics {
  const todayIso = args.todayIso || getLocalTodayIso();
  const ymMatch = /^(\d{4})-(\d{2})$/.exec(args.yearMonth);
  const todayParts = parseLocalIsoDate(todayIso) || {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    day: new Date().getDate(),
  };

  const year = ymMatch ? parseInt(ymMatch[1], 10) : todayParts.year;
  const month = ymMatch ? parseInt(ymMatch[2], 10) : todayParts.month;
  const daysInMonth = Math.max(1, getDaysInYearMonth(year, month));

  const isCurrentMonth = year === todayParts.year && month === todayParts.month;
  const dayOfMonth = isCurrentMonth
    ? Math.max(1, Math.min(daysInMonth, todayParts.day))
    : daysInMonth;
  const remainingDaysInMonth = Math.max(1, daysInMonth - dayOfMonth + (isCurrentMonth ? 1 : 0));

  const expenseBudgets = args.budgetStatuses.filter((b) => b.kind !== 'income');
  const totalEffectiveBudget = Number(
    expenseBudgets
      .reduce((sum, b) => sum + (Number.isFinite(b.effectiveLimit) ? Math.max(0, b.effectiveLimit) : 0), 0)
      .toFixed(2)
  );

  // Net spend = gross expenses - reimbursements (excluding Transfer)
  const monthTx = args.transactions.filter(
    (t) =>
      getEffectiveBudgetMonth(t) === args.yearMonth &&
      normalizeCategoryKey(t.category) !== 'transfer'
  );
  const grossSpent = monthTx
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + (Number.isFinite(t.amount) ? t.amount : 0), 0);
  const reimbursements = monthTx
    .filter((t) => Boolean(t.isReimbursement))
    .reduce((sum, t) => sum + (Number.isFinite(t.amount) ? t.amount : 0), 0);
  const netSpentThisMonth = Math.max(0, Number((grossSpent - reimbursements).toFixed(2)));

  const percentMonthElapsed = Number(((dayOfMonth / daysInMonth) * 100).toFixed(1));
  const hasBudget = totalEffectiveBudget > 0;
  const percentBudgetSpent = hasBudget
    ? Number(((netSpentThisMonth / totalEffectiveBudget) * 100).toFixed(1))
    : 0;
  const paceDeltaPercent = hasBudget
    ? Number((percentBudgetSpent - percentMonthElapsed).toFixed(1))
    : 0;

  let status: BudgetPaceStatus = 'on_track';
  let statusLabel: DashboardPacingMetrics['statusLabel'] = 'On Track';
  if (hasBudget) {
    if (paceDeltaPercent > 10) {
      status = 'over_pace';
      statusLabel = 'Over Pace';
    } else if (paceDeltaPercent >= 5) {
      status = 'tight_pace';
      statusLabel = 'Tight Pace';
    }
  }

  const remainingAllowance = Number((totalEffectiveBudget - netSpentThisMonth).toFixed(2));
  const dailySafeSpend =
    hasBudget && remainingAllowance > 0
      ? Number((remainingAllowance / remainingDaysInMonth).toFixed(2))
      : 0;
  const projectedEndOfMonthSpend = Number(
    ((netSpentThisMonth / dayOfMonth) * daysInMonth).toFixed(2)
  );

  return {
    yearMonth: args.yearMonth,
    dayOfMonth,
    daysInMonth,
    remainingDaysInMonth: isCurrentMonth ? Math.max(1, daysInMonth - dayOfMonth + 1) : 0,
    percentMonthElapsed,
    totalEffectiveBudget,
    netSpentThisMonth,
    percentBudgetSpent: Number.isFinite(percentBudgetSpent) ? percentBudgetSpent : 0,
    paceDeltaPercent: Number.isFinite(paceDeltaPercent) ? paceDeltaPercent : 0,
    status,
    statusLabel,
    remainingAllowance: Number.isFinite(remainingAllowance) ? remainingAllowance : 0,
    dailySafeSpend: Number.isFinite(dailySafeSpend) ? dailySafeSpend : 0,
    projectedEndOfMonthSpend: Number.isFinite(projectedEndOfMonthSpend)
      ? projectedEndOfMonthSpend
      : 0,
    hasBudget,
  };
}

// ===== Upgrade 3: Debt Payoff Center (Snowball vs. Avalanche Amortization Engine) =====

const MAX_AMORTIZATION_MONTHS = 600;

export function detectNegativeAmortizationDebtIds(debts: DebtItem[]): string[] {
  const flagged: string[] = [];
  for (const d of debts) {
    const bal = Number.isFinite(d.currentBalance) ? Math.max(0, d.currentBalance) : 0;
    if (bal <= 0) continue;
    const monthlyRate = Math.max(0, Number.isFinite(d.apr) ? d.apr : 0) / 100 / 12;
    const monthlyInterest = bal * monthlyRate;
    const minPmt = Number.isFinite(d.minimumPayment) ? Math.max(0, d.minimumPayment) : 0;
    if (minPmt <= monthlyInterest) {
      flagged.push(d.id);
    }
  }
  return flagged;
}

export function simulateDebtPayoff(
  debts: DebtItem[],
  extraMonthlyPayment: number,
  strategy: DebtStrategy | 'minimums_only',
  startDateIso: string = getLocalTodayIso()
): DebtStrategyResult {
  const safeExtra =
    strategy === 'minimums_only'
      ? 0
      : Math.max(0, Number.isFinite(extraMonthlyPayment) ? extraMonthlyPayment : 0);

  const activeInputs = debts
    .filter((d) => Number.isFinite(d.currentBalance) && d.currentBalance > 0.005)
    .map((d) => ({
      ...d,
      balance: Number(d.currentBalance.toFixed(2)),
      apr: Math.max(0, Number.isFinite(d.apr) ? d.apr : 0),
      minimumPayment: Math.max(0, Number.isFinite(d.minimumPayment) ? d.minimumPayment : 0),
      interestPaid: 0,
      payoffMonth: null as number | null,
      payoffDate: null as string | null,
      negativeAmortization: false,
    }));

  const negativeAmortizationDebtIds = detectNegativeAmortizationDebtIds(debts);
  const negSet = new Set(negativeAmortizationDebtIds);
  for (const item of activeInputs) {
    if (negSet.has(item.id)) item.negativeAmortization = true;
  }

  const startTotalBalance = Number(
    activeInputs.reduce((sum, d) => sum + d.balance, 0).toFixed(2)
  );

  const trajectory: DebtStrategyResult['trajectory'] = [
    {
      month: 0,
      label: 'Now',
      date: startDateIso,
      remainingBalance: startTotalBalance,
    },
  ];

  if (activeInputs.length === 0) {
    return {
      strategy,
      monthsToPayoff: 0,
      hitCap: false,
      estimatedDebtFreeDate: startDateIso,
      totalInterestPaid: 0,
      totalPaid: 0,
      firstWinDebtId: null,
      firstWinDebtName: null,
      firstWinMonth: null,
      firstWinDate: null,
      negativeAmortizationDebtIds: [],
      timeline: [],
      trajectory,
    };
  }

  const totalBudgetPool =
    activeInputs.reduce((s, d) => s + d.minimumPayment, 0) + safeExtra;

  let month = 0;
  let totalInterestPaid = 0;
  let totalPaid = 0;
  let firstWinDebtId: string | null = null;
  let firstWinDebtName: string | null = null;
  let firstWinMonth: number | null = null;
  let firstWinDate: string | null = null;

  const sortOrder = (a: (typeof activeInputs)[number], b: (typeof activeInputs)[number]) => {
    if (strategy === 'snowball') {
      if (Math.abs(a.balance - b.balance) > 0.005) return a.balance - b.balance;
      return b.apr - a.apr;
    }
    // Avalanche (default tie-breaker: smaller balance)
    if (Math.abs(b.apr - a.apr) > 0.0001) return b.apr - a.apr;
    return a.balance - b.balance;
  };

  while (month < MAX_AMORTIZATION_MONTHS) {
    const remaining = activeInputs.filter((d) => d.balance > 0.005);
    if (remaining.length === 0) break;

    month++;
    const currentDateIso = addLocalMonthsClamped(startDateIso, month);

    // 1. Accrue monthly interest
    for (const d of remaining) {
      const interest = (d.balance * (d.apr / 100)) / 12;
      if (Number.isFinite(interest) && interest > 0) {
        d.balance += interest;
        d.interestPaid += interest;
        totalInterestPaid += interest;
      }
    }

    // 2. Determine available payment pool for this month
    let availableExtra =
      strategy === 'minimums_only'
        ? 0
        : totalBudgetPool - remaining.reduce((s, d) => s + d.minimumPayment, 0);
    if (!Number.isFinite(availableExtra) || availableExtra < 0) {
      availableExtra = 0;
    }

    // 3. Apply minimum payments to all active debts
    for (const d of remaining) {
      const minPay = Math.min(d.balance, d.minimumPayment);
      d.balance -= minPay;
      totalPaid += minPay;
      // Unused portion of a debt's minimum rolls forward on non-minimums strategies
      if (strategy !== 'minimums_only' && d.minimumPayment > minPay) {
        availableExtra += d.minimumPayment - minPay;
      }
      if (d.balance <= 0.005) {
        d.balance = 0;
        if (d.payoffMonth === null) {
          d.payoffMonth = month;
          d.payoffDate = currentDateIso;
          if (!firstWinDebtId) {
            firstWinDebtId = d.id;
            firstWinDebtName = d.name;
            firstWinMonth = month;
            firstWinDate = currentDateIso;
          }
        }
      }
    }

    // 4. Apply freed minimums + extraMonthlyPayment to priority target(s)
    if (strategy !== 'minimums_only' && availableExtra > 0.005) {
      const ordered = activeInputs.filter((d) => d.balance > 0.005).sort(sortOrder);
      for (const target of ordered) {
        if (availableExtra <= 0.005) break;
        const pay = Math.min(target.balance, availableExtra);
        target.balance -= pay;
        availableExtra -= pay;
        totalPaid += pay;
        if (target.balance <= 0.005) {
          target.balance = 0;
          if (target.payoffMonth === null) {
            target.payoffMonth = month;
            target.payoffDate = currentDateIso;
            if (!firstWinDebtId) {
              firstWinDebtId = target.id;
              firstWinDebtName = target.name;
              firstWinMonth = month;
              firstWinDate = currentDateIso;
            }
          }
        }
      }
    }

    const totalRem = Number(
      activeInputs.reduce((sum, d) => sum + Math.max(0, d.balance), 0).toFixed(2)
    );
    trajectory.push({
      month,
      label: formatShortLocalMonthYear(currentDateIso),
      date: currentDateIso,
      remainingBalance: Number.isFinite(totalRem) ? totalRem : 0,
    });

    if (totalRem <= 0.005) break;
  }

  const allPaidOff = activeInputs.every((d) => d.balance <= 0.005);
  const hitCap = !allPaidOff && month >= MAX_AMORTIZATION_MONTHS;

  const timeline: DebtPayoffTimelineEntry[] = activeInputs
    .map((d) => ({
      debtId: d.id,
      name: d.name,
      type: d.type,
      apr: d.apr,
      startingBalance: Number(d.currentBalance.toFixed(2)),
      payoffMonth: d.payoffMonth,
      payoffDate: d.payoffDate,
      totalInterestPaid: Number(d.interestPaid.toFixed(2)),
      negativeAmortization: d.negativeAmortization,
    }))
    .sort((a, b) => {
      if (a.payoffMonth !== null && b.payoffMonth !== null) {
        return a.payoffMonth - b.payoffMonth;
      }
      if (a.payoffMonth !== null) return -1;
      if (b.payoffMonth !== null) return 1;
      return b.startingBalance - a.startingBalance;
    });

  return {
    strategy,
    monthsToPayoff: month,
    hitCap,
    estimatedDebtFreeDate: allPaidOff ? addLocalMonthsClamped(startDateIso, month) : null,
    totalInterestPaid: Number(totalInterestPaid.toFixed(2)),
    totalPaid: Number(totalPaid.toFixed(2)),
    firstWinDebtId,
    firstWinDebtName,
    firstWinMonth,
    firstWinDate,
    negativeAmortizationDebtIds,
    timeline,
    trajectory,
  };
}

export function compareDebtStrategies(
  debts: DebtItem[],
  extraMonthlyPayment: number,
  startDateIso: string = getLocalTodayIso()
) {
  const minimums = simulateDebtPayoff(debts, 0, 'minimums_only', startDateIso);
  const avalanche = simulateDebtPayoff(debts, extraMonthlyPayment, 'avalanche', startDateIso);
  const snowball = simulateDebtPayoff(debts, extraMonthlyPayment, 'snowball', startDateIso);

  return {
    minimums,
    avalanche,
    snowball,
    avalancheInterestSaved: Number(
      Math.max(0, minimums.totalInterestPaid - avalanche.totalInterestPaid).toFixed(2)
    ),
    avalancheMonthsSaved: Math.max(0, minimums.monthsToPayoff - avalanche.monthsToPayoff),
    snowballInterestSaved: Number(
      Math.max(0, minimums.totalInterestPaid - snowball.totalInterestPaid).toFixed(2)
    ),
    snowballMonthsSaved: Math.max(0, minimums.monthsToPayoff - snowball.monthsToPayoff),
  };
}

// ===== Upgrade 5: Client-Side Recurring & Price-Hike Detector =====

export function normalizeMerchantMatchKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferBillingCycleFromMonthGap(months: string[]): SubscriptionBillingCycle {
  if (months.length < 2) return 'monthly';
  const sorted = [...months].sort();
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const [y1, m1] = sorted[i - 1].split('-').map(Number);
    const [y2, m2] = sorted[i].split('-').map(Number);
    gaps.push((y2 - y1) * 12 + (m2 - m1));
  }
  const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  if (avgGap >= 10) return 'annual';
  if (avgGap >= 2.5) return 'quarterly';
  return 'monthly';
}

export function isCardPaymentOrGenericTransfer(tx: Pick<Transaction, 'type' | 'category' | 'cleanMerchant' | 'rawDescription'>): boolean {
  const catKey = normalizeCategoryKey(tx.category);
  if (catKey === 'transfer' || catKey === 'payment' || catKey === 'credit card payment' || catKey === 'cc payment') {
    return true;
  }
  const combined = `${tx.cleanMerchant || ''} ${tx.rawDescription || ''}`.toLowerCase();
  // Explicit card payment / autopay / generic bank withdrawal/transfer keywords
  if (
    /\b(payment|pmt|autopay|auto\s*pay|bill\s*pay|transfer|xfer|credit\s*card|card\s*pmt|mobile\s*pmt|online\s*pmt|withdrawal\s+from|directpay|ach\s+payment|epay|e-pay)\b/i.test(
      combined
    )
  ) {
    return true;
  }
  return false;
}

export function detectRecurringAndPriceHikes(args: {
  transactions: Transaction[];
  subscriptions: MembershipSubscription[];
  dismissedMerchantKeys?: string[];
}): {
  untrackedSuggestions: UntrackedRecurringSuggestion[];
  priceIncreaseAlerts: SubscriptionPriceIncreaseAlert[];
} {
  const dismissedSet = new Set(
    (args.dismissedMerchantKeys || []).map((k) => normalizeMerchantMatchKey(k))
  );

  const expenseTxs = args.transactions.filter(
    (t) =>
      t.type === 'expense' &&
      !t.isReimbursement &&
      t.amount > 0 &&
      !isCardPaymentOrGenericTransfer(t)
  );

  // Group expense transactions by normalized merchant key
  const byMerchant = new Map<string, Transaction[]>();
  for (const tx of expenseTxs) {
    const key = normalizeMerchantMatchKey(tx.cleanMerchant || tx.rawDescription);
    if (!key || key.length < 2) continue;
    const list = byMerchant.get(key) || [];
    list.push(tx);
    byMerchant.set(key, list);
  }

  // 1. Price Increase Alerts for active tracked subscriptions
  const priceIncreaseAlerts: SubscriptionPriceIncreaseAlert[] = [];
  const activeSubs = args.subscriptions.filter((s) => s.status === 'active' && s.amount > 0);
  const trackedSubKeys: string[] = [];

  for (const sub of activeSubs) {
    const subKey = normalizeMerchantMatchKey(sub.name);
    if (!subKey) continue;
    trackedSubKeys.push(subKey);

    // Find matching transactions (exact or substring match)
    const matching = expenseTxs
      .filter((tx) => {
        const mk = normalizeMerchantMatchKey(tx.cleanMerchant || tx.rawDescription);
        return mk === subKey || mk.includes(subKey) || subKey.includes(mk);
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    if (matching.length === 0) continue;
    const latest = matching[0];
    const dollarIncrease = Number((latest.amount - sub.amount).toFixed(2));
    const percentIncrease = Number(((dollarIncrease / sub.amount) * 100).toFixed(1));

    if (dollarIncrease > 1 || percentIncrease > 5) {
      priceIncreaseAlerts.push({
        subscriptionId: sub.id,
        subscriptionName: sub.name,
        savedAmount: Number(sub.amount.toFixed(2)),
        latestChargeAmount: Number(latest.amount.toFixed(2)),
        latestChargeDate: latest.date,
        dollarIncrease,
        percentIncrease,
      });
    }
  }

  // 2. Untracked Recurring Suggestions (2+ charges across different months, amounts within ±10%)
  const untrackedSuggestions: UntrackedRecurringSuggestion[] = [];
  for (const [merchantKey, txList] of byMerchant.entries()) {
    if (dismissedSet.has(merchantKey)) continue;
    const isAlreadyTracked = trackedSubKeys.some(
      (sk) => sk === merchantKey || merchantKey.includes(sk) || sk.includes(merchantKey)
    );
    if (isAlreadyTracked) continue;

    const distinctMonths = Array.from(new Set(txList.map((t) => t.date.slice(0, 7)))).sort();
    if (distinctMonths.length < 2) continue;

    const amounts = txList.map((t) => t.amount);
    const avg = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    if (avg <= 0) continue;

    const allWithinTenPct = amounts.every((a) => Math.abs(a - avg) / avg <= 0.1);
    if (!allWithinTenPct) continue;

    const sortedByDate = [...txList].sort((a, b) => b.date.localeCompare(a.date));
    const latest = sortedByDate[0];
    const suggestedCycle = inferBillingCycleFromMonthGap(distinctMonths);
    const stepMonths =
      suggestedCycle === 'annual' ? 12 : suggestedCycle === 'quarterly' ? 3 : 1;

    untrackedSuggestions.push({
      merchantKey,
      displayName: latest.cleanMerchant || latest.rawDescription,
      averageAmount: Number(avg.toFixed(2)),
      lastAmount: Number(latest.amount.toFixed(2)),
      lastDate: latest.date,
      monthCount: distinctMonths.length,
      occurrenceCount: txList.length,
      category: latest.category || 'Subscriptions',
      suggestedCycle,
      suggestedNextDate: addLocalMonthsClamped(latest.date, stepMonths),
    });
  }

  untrackedSuggestions.sort((a, b) => b.monthCount - a.monthCount || b.averageAmount - a.averageAmount);
  priceIncreaseAlerts.sort((a, b) => b.dollarIncrease - a.dollarIncrease);

  return {
    untrackedSuggestions,
    priceIncreaseAlerts,
  };
}
