import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CashFlowSettings,
  DebtItem,
  DebtStrategy,
  DebtType,
  DedicatedFund,
  PayScheduleFrequency,
  PayScheduleItem,
  PlannedCashFlowItem,
} from '../types/finance';

// ===== UUID Helpers (ensure local IDs are valid Postgres uuid columns) =====

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(id: string | undefined | null): id is string {
  return Boolean(id && UUID_RE.test(id));
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Deterministic-free fallback for older environments / Node test contexts
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ===== Debt Type Mappers (snake_case DB <-> UI label) =====

export type DbDebtType =
  | 'credit_card'
  | 'auto_loan'
  | 'student_loan'
  | 'mortgage'
  | 'personal_loan'
  | 'other';

export function mapDebtTypeToDb(type: DebtType): DbDebtType {
  switch (type) {
    case 'Credit Card':
      return 'credit_card';
    case 'Auto Loan':
      return 'auto_loan';
    case 'Student Loan':
      return 'student_loan';
    case 'Mortgage':
      return 'mortgage';
    case 'Personal Loan':
      return 'personal_loan';
    default:
      return 'other';
  }
}

export function mapDebtTypeFromDb(raw: string | null | undefined): DebtType {
  switch ((raw || '').toLowerCase()) {
    case 'credit_card':
      return 'Credit Card';
    case 'auto_loan':
      return 'Auto Loan';
    case 'student_loan':
      return 'Student Loan';
    case 'mortgage':
      return 'Mortgage';
    case 'personal_loan':
    case 'other':
    default:
      return 'Personal Loan';
  }
}

// ===== DB Row Interfaces (exact snake_case schema match) =====

export interface DbPayScheduleRow {
  id?: string;
  user_id: string;
  name: string;
  amount: number;
  entry_type: 'income' | 'expense';
  frequency: 'once' | PayScheduleFrequency;
  next_date: string; // YYYY-MM-DD
  account_id: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface DbDebtRow {
  id?: string;
  user_id: string;
  name: string;
  debt_type: DbDebtType;
  current_balance: number;
  apr: number;
  minimum_payment: number;
  linked_account_id: string | null;
  notes: string | null;
}

export interface DbGreenbarSettingsRow {
  user_id: string;
  low_balance_threshold: number;
  isolate_property_cashflow: boolean;
  debt_strategy: DebtStrategy;
  debt_extra_monthly_payment: number;
  dismissed_recurring_merchants: string[];
  hidden_budget_categories?: string[];
  renamed_categories?: Record<string, string>;
}

// ===== Pure Row Mappers =====

export function toDbPayScheduleRow(item: PayScheduleItem, userId: string): DbPayScheduleRow {
  const row: DbPayScheduleRow = {
    user_id: userId,
    name: item.name,
    amount: Math.max(0, Number(item.amount.toFixed(2))),
    entry_type: 'income',
    frequency: item.frequency,
    next_date: item.nextPayDate,
    account_id: item.accountId ?? null,
    is_active: item.active !== false,
    notes: item.notes ?? null,
  };
  if (isValidUuid(item.id)) row.id = item.id;
  return row;
}

export function fromDbPayScheduleRow(row: DbPayScheduleRow): PayScheduleItem {
  return {
    id: row.id || generateUuid(),
    name: row.name,
    amount: Number(row.amount),
    frequency: (row.frequency === 'once' ? 'monthly' : row.frequency) as PayScheduleFrequency,
    nextPayDate: String(row.next_date).slice(0, 10),
    accountId: row.account_id ?? undefined,
    active: row.is_active !== false,
    notes: row.notes ?? undefined,
  };
}

export function toDbPlannedItemRow(item: PlannedCashFlowItem, userId: string): DbPayScheduleRow {
  const row: DbPayScheduleRow = {
    user_id: userId,
    name: item.name,
    amount: Math.max(0, Number(item.amount.toFixed(2))),
    entry_type: item.type,
    frequency: 'once',
    next_date: item.date,
    account_id: item.accountId ?? null,
    is_active: true,
    notes: item.notes ?? (item.category ? `category:${item.category}` : null),
  };
  if (isValidUuid(item.id)) row.id = item.id;
  return row;
}

export function fromDbPlannedItemRow(row: DbPayScheduleRow): PlannedCashFlowItem {
  const rawNotes = row.notes ?? undefined;
  let category: string | undefined;
  let notes = rawNotes;
  if (rawNotes && rawNotes.startsWith('category:')) {
    category = rawNotes.slice('category:'.length).trim() || undefined;
    notes = undefined;
  }
  return {
    id: row.id || generateUuid(),
    name: row.name,
    amount: Number(row.amount),
    type: row.entry_type === 'income' ? 'income' : 'expense',
    date: String(row.next_date).slice(0, 10),
    accountId: row.account_id ?? undefined,
    category,
    notes,
  };
}

export function toDbDebtRow(debt: DebtItem, userId: string): DbDebtRow {
  const row: DbDebtRow = {
    user_id: userId,
    name: debt.name,
    debt_type: mapDebtTypeToDb(debt.type),
    current_balance: Math.max(0, Number(debt.currentBalance.toFixed(2))),
    apr: Math.min(100, Math.max(0, Number(debt.apr.toFixed(3)))),
    minimum_payment: Math.max(0, Number(debt.minimumPayment.toFixed(2))),
    linked_account_id: debt.linkedAccountId ?? null,
    notes: debt.notes ?? (debt.linkedPropertyId ? `property:${debt.linkedPropertyId}` : null),
  };
  if (isValidUuid(debt.id)) row.id = debt.id;
  return row;
}

export function fromDbDebtRow(row: DbDebtRow): DebtItem {
  const rawNotes = row.notes ?? undefined;
  let linkedPropertyId: string | undefined;
  let notes = rawNotes;
  if (rawNotes && rawNotes.startsWith('property:')) {
    linkedPropertyId = rawNotes.slice('property:'.length).trim() || undefined;
    notes = undefined;
  }
  return {
    id: row.id || generateUuid(),
    name: row.name,
    type: mapDebtTypeFromDb(row.debt_type),
    currentBalance: Number(row.current_balance),
    apr: Number(row.apr),
    minimumPayment: Number(row.minimum_payment),
    linkedAccountId: row.linked_account_id ?? undefined,
    linkedPropertyId,
    notes,
  };
}

export function toDbGreenbarSettingsRow(
  settings: CashFlowSettings,
  dismissedRecurringKeys: string[],
  userId: string,
  includeCategoryPrefs = false
): DbGreenbarSettingsRow {
  const row: DbGreenbarSettingsRow = {
    user_id: userId,
    low_balance_threshold: Math.max(
      0,
      Number((settings.lowBalanceThreshold ?? 300).toFixed(2))
    ),
    isolate_property_cashflow: Boolean(settings.isolatePropertyCashFlow),
    debt_strategy: settings.debtStrategy === 'snowball' ? 'snowball' : 'avalanche',
    debt_extra_monthly_payment: Math.max(
      0,
      Number((settings.debtExtraMonthlyPayment ?? 0).toFixed(2))
    ),
    dismissed_recurring_merchants: Array.from(new Set(dismissedRecurringKeys)),
  };
  if (includeCategoryPrefs) {
    row.hidden_budget_categories = Array.from(new Set(settings.hiddenBudgetCategories || []));
    row.renamed_categories = settings.renamedBudgetCategories || {};
  }
  return row;
}

export function fromDbGreenbarSettingsRow(row: DbGreenbarSettingsRow): {
  settings: Partial<CashFlowSettings>;
  dismissedRecurringKeys: string[];
} {
  return {
    settings: {
      lowBalanceThreshold: Number(row.low_balance_threshold ?? 300),
      isolatePropertyCashFlow: Boolean(row.isolate_property_cashflow),
      debtStrategy: row.debt_strategy === 'snowball' ? 'snowball' : 'avalanche',
      debtExtraMonthlyPayment: Number(row.debt_extra_monthly_payment ?? 0),
      ...(Array.isArray(row.hidden_budget_categories)
        ? { hiddenBudgetCategories: row.hidden_budget_categories }
        : {}),
      ...(row.renamed_categories && typeof row.renamed_categories === 'object'
        ? { renamedBudgetCategories: row.renamed_categories }
        : {}),
    },
    dismissedRecurringKeys: Array.isArray(row.dismissed_recurring_merchants)
      ? row.dismissed_recurring_merchants
      : [],
  };
}

// ===== Async Supabase CRUD Sync Helpers =====

export async function fetchV12CloudData(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  paySchedules: PayScheduleItem[];
  plannedItems: PlannedCashFlowItem[];
  debts: DebtItem[];
  settings: Partial<CashFlowSettings> | null;
  dismissedRecurringKeys: string[] | null;
  hasAnyPayRows: boolean;
  hasAnyDebtRows: boolean;
}> {
  const [payRes, debtRes, settingsRes] = await Promise.all([
    supabase
      .from('pay_schedules')
      .select(
        'id, user_id, name, amount, entry_type, frequency, next_date, account_id, is_active, notes'
      )
      .eq('user_id', userId)
      .order('next_date', { ascending: true }),
    supabase
      .from('debts')
      .select(
        'id, user_id, name, debt_type, current_balance, apr, minimum_payment, linked_account_id, notes'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    supabase
      .from('greenbar_settings')
      .select(
        'user_id, low_balance_threshold, isolate_property_cashflow, debt_strategy, debt_extra_monthly_payment, dismissed_recurring_merchants, hidden_budget_categories, renamed_categories'
      )
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  let finalSettingsData: Partial<DbGreenbarSettingsRow> | null =
    (settingsRes.data as Partial<DbGreenbarSettingsRow> | null) ?? null;
  if (settingsRes.error && /column|schema\s+cache|42703|PGRST204/i.test(`${settingsRes.error.code || ''} ${settingsRes.error.message || ''}`)) {
    const fallbackSettingsRes = await supabase
      .from('greenbar_settings')
      .select(
        'user_id, low_balance_threshold, isolate_property_cashflow, debt_strategy, debt_extra_monthly_payment, dismissed_recurring_merchants'
      )
      .eq('user_id', userId)
      .maybeSingle();
    if (!fallbackSettingsRes.error) {
      finalSettingsData =
        (fallbackSettingsRes.data as Partial<DbGreenbarSettingsRow> | null) ?? null;
    }
  }

  const payRows = (!payRes.error && Array.isArray(payRes.data)
    ? payRes.data
    : []) as DbPayScheduleRow[];
  const paySchedules: PayScheduleItem[] = [];
  const plannedItems: PlannedCashFlowItem[] = [];
  for (const r of payRows) {
    if (r.frequency === 'once') {
      plannedItems.push(fromDbPlannedItemRow(r));
    } else {
      paySchedules.push(fromDbPayScheduleRow(r));
    }
  }

  const debtRows = (!debtRes.error && Array.isArray(debtRes.data)
    ? debtRes.data
    : []) as DbDebtRow[];
  const debts = debtRows.map(fromDbDebtRow);

  const parsedSettings = finalSettingsData
    ? fromDbGreenbarSettingsRow(finalSettingsData as DbGreenbarSettingsRow)
    : null;

  return {
    paySchedules,
    plannedItems,
    debts,
    settings: parsedSettings ? parsedSettings.settings : null,
    dismissedRecurringKeys: parsedSettings ? parsedSettings.dismissedRecurringKeys : null,
    hasAnyPayRows: payRows.length > 0,
    hasAnyDebtRows: debtRows.length > 0,
  };
}

export async function upsertPayScheduleRow(
  supabase: SupabaseClient,
  userId: string,
  item: PayScheduleItem
): Promise<PayScheduleItem | null> {
  const row = toDbPayScheduleRow(item, userId);
  const { data, error } = await supabase
    .from('pay_schedules')
    .upsert(row)
    .select(
      'id, user_id, name, amount, entry_type, frequency, next_date, account_id, is_active, notes'
    )
    .single();
  if (error || !data) return null;
  return fromDbPayScheduleRow(data as DbPayScheduleRow);
}

export async function upsertPlannedCashFlowRow(
  supabase: SupabaseClient,
  userId: string,
  item: PlannedCashFlowItem
): Promise<PlannedCashFlowItem | null> {
  const row = toDbPlannedItemRow(item, userId);
  const { data, error } = await supabase
    .from('pay_schedules')
    .upsert(row)
    .select(
      'id, user_id, name, amount, entry_type, frequency, next_date, account_id, is_active, notes'
    )
    .single();
  if (error || !data) return null;
  return fromDbPlannedItemRow(data as DbPayScheduleRow);
}

export async function deletePayScheduleRow(
  supabase: SupabaseClient,
  userId: string,
  id: string
): Promise<boolean> {
  if (!isValidUuid(id)) return true;
  const { error } = await supabase
    .from('pay_schedules')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  return !error;
}

export async function upsertDebtRow(
  supabase: SupabaseClient,
  userId: string,
  debt: DebtItem
): Promise<DebtItem | null> {
  const row = toDbDebtRow(debt, userId);
  const { data, error } = await supabase
    .from('debts')
    .upsert(row)
    .select(
      'id, user_id, name, debt_type, current_balance, apr, minimum_payment, linked_account_id, notes'
    )
    .single();
  if (error || !data) return null;
  return fromDbDebtRow(data as DbDebtRow);
}

export async function upsertDebtRows(
  supabase: SupabaseClient,
  userId: string,
  debts: DebtItem[]
): Promise<DebtItem[] | null> {
  if (debts.length === 0) return [];
  const rows = debts.map((d) => toDbDebtRow(d, userId));
  const { data, error } = await supabase
    .from('debts')
    .upsert(rows)
    .select(
      'id, user_id, name, debt_type, current_balance, apr, minimum_payment, linked_account_id, notes'
    );
  if (error || !Array.isArray(data)) return null;
  return (data as DbDebtRow[]).map(fromDbDebtRow);
}

export async function deleteDebtRow(
  supabase: SupabaseClient,
  userId: string,
  id: string
): Promise<boolean> {
  if (!isValidUuid(id)) return true;
  const { error } = await supabase.from('debts').delete().eq('id', id).eq('user_id', userId);
  return !error;
}

export async function upsertGreenbarSettings(
  supabase: SupabaseClient,
  userId: string,
  settings: CashFlowSettings,
  dismissedRecurringKeys: string[]
): Promise<boolean> {
  const extendedRow = toDbGreenbarSettingsRow(settings, dismissedRecurringKeys, userId, true);
  const { error } = await supabase
    .from('greenbar_settings')
    .upsert(extendedRow, { onConflict: 'user_id' });
  if (!error) return true;
  if (/column|schema\s+cache|42703|PGRST204/i.test(`${error.code || ''} ${error.message || ''}`)) {
    const coreRow = toDbGreenbarSettingsRow(settings, dismissedRecurringKeys, userId, false);
    const fallback = await supabase
      .from('greenbar_settings')
      .upsert(coreRow, { onConflict: 'user_id' });
    return !fallback.error;
  }
  return false;
}

// ===== GreenBar v1.2.6 Dedicated Funds Cloud Sync =====

export interface DbDedicatedFundRow {
  id?: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  target_amount: number | null;
  exclude_from_general_budget: boolean;
  is_archived: boolean;
  created_at?: string;
  updated_at?: string;
}

export function toDbDedicatedFundRow(
  fund: DedicatedFund,
  userId: string
): DbDedicatedFundRow {
  const row: DbDedicatedFundRow = {
    user_id: userId,
    name: fund.name.trim() || 'Dedicated Fund',
    description: fund.description?.trim() ? fund.description.trim() : null,
    color: fund.color || '#10b981',
    icon: fund.icon || 'vault',
    target_amount:
      typeof fund.targetAmount === 'number' && Number.isFinite(fund.targetAmount) && fund.targetAmount >= 0
        ? Number(fund.targetAmount.toFixed(2))
        : null,
    exclude_from_general_budget: fund.excludeFromGeneralBudget !== false,
    is_archived: Boolean(fund.isArchived),
  };
  if (isValidUuid(fund.id)) row.id = fund.id;
  return row;
}

export function fromDbDedicatedFundRow(row: DbDedicatedFundRow): DedicatedFund {
  const nowIso = new Date().toISOString();
  return {
    id: row.id || generateUuid(),
    name: row.name,
    description: row.description ?? undefined,
    color: row.color || '#10b981',
    icon: row.icon || 'vault',
    targetAmount:
      typeof row.target_amount === 'number' && Number.isFinite(row.target_amount)
        ? Number(row.target_amount)
        : row.target_amount !== null && row.target_amount !== undefined
          ? Number(row.target_amount)
          : null,
    excludeFromGeneralBudget: row.exclude_from_general_budget !== false,
    isArchived: Boolean(row.is_archived),
    createdAt: row.created_at || nowIso,
    updatedAt: row.updated_at || nowIso,
  };
}

export async function fetchDedicatedFunds(
  supabase: SupabaseClient,
  userId: string
): Promise<DedicatedFund[] | null> {
  try {
    const { data, error } = await supabase
      .from('dedicated_funds')
      .select(
        'id, user_id, name, description, color, icon, target_amount, exclude_from_general_budget, is_archived, created_at, updated_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: true });
    if (error || !Array.isArray(data)) return null;
    return (data as DbDedicatedFundRow[]).map(fromDbDedicatedFundRow);
  } catch {
    return null;
  }
}

export async function upsertDedicatedFundRow(
  supabase: SupabaseClient,
  userId: string,
  fund: DedicatedFund
): Promise<DedicatedFund | null> {
  try {
    const row = toDbDedicatedFundRow(fund, userId);
    const { data, error } = await supabase
      .from('dedicated_funds')
      .upsert(row)
      .select(
        'id, user_id, name, description, color, icon, target_amount, exclude_from_general_budget, is_archived, created_at, updated_at'
      )
      .single();
    if (error || !data) return null;
    return fromDbDedicatedFundRow(data as DbDedicatedFundRow);
  } catch {
    return null;
  }
}

export async function deleteDedicatedFundRow(
  supabase: SupabaseClient,
  userId: string,
  fundId: string
): Promise<boolean> {
  try {
    if (!isValidUuid(fundId)) return true;
    // Unlink any row-level transactions first cleanly
    await supabase
      .from('transactions')
      .update({ dedicated_fund_id: null })
      .eq('dedicated_fund_id', fundId)
      .eq('user_id', userId);
    const { error } = await supabase
      .from('dedicated_funds')
      .delete()
      .eq('id', fundId)
      .eq('user_id', userId);
    return !error;
  } catch {
    return false;
  }
}

