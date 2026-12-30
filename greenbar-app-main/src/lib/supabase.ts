import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CloudVaultLedgerPayload, Transaction } from '../types/finance.ts';

export const SUPABASE_RUNTIME_STORAGE_KEY = 'greenbar_supabase_runtime_config_v1';

export const CLOUD_RUN_API_BASE_URL = 'https://greenbar-885390948582.us-west1.run.app';

export const API_BASE_URL: string = (() => {
  const rawEnv = (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_API_BASE_URL || ''
  ).trim();
  const base = rawEnv || CLOUD_RUN_API_BASE_URL;
  return base.replace(/\/+$/, '');
})();

export function resolveApiUrl(apiPath: string): string {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export const DEFAULT_SUPABASE_URL = 'https://pkyvpckvpnfksykhuqew.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_rIPmk2W6AcFPuVBfd1C0Aw_4JRJGJtc';

export type SupabaseConfigSource = 'env' | 'server_secrets' | 'ui_quick_connect' | 'none';

interface StoredSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

let activeClient: SupabaseClient | null = null;
let activeUrl = '';
let activeAnonKey = '';
let activeSource: SupabaseConfigSource = 'none';

function isValidSupabaseUrl(url: string | undefined | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed === 'MY_SUPABASE_URL') return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidAnonKey(key: string | undefined | null): key is string {
  if (!key) return false;
  const trimmed = key.trim();
  return Boolean(trimmed && trimmed !== 'MY_SUPABASE_ANON_KEY' && trimmed.length >= 16);
}

function readRuntimeStorageConfig(): StoredSupabaseConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SUPABASE_RUNTIME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSupabaseConfig>;
    if (isValidSupabaseUrl(parsed.supabaseUrl) && isValidAnonKey(parsed.supabaseAnonKey)) {
      return {
        supabaseUrl: parsed.supabaseUrl.trim(),
        supabaseAnonKey: parsed.supabaseAnonKey.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function createOrReuseClient(
  url: string,
  anonKey: string,
  source: SupabaseConfigSource
): SupabaseClient | null {
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();
  if (!isValidSupabaseUrl(cleanUrl) || !isValidAnonKey(cleanKey)) {
    return null;
  }

  if (activeClient && activeUrl === cleanUrl && activeAnonKey === cleanKey) {
    activeSource = source;
    return activeClient;
  }

  try {
    activeClient = createClient(cleanUrl, cleanKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'greenbar_supabase_auth_token_v1',
      },
    });
    activeUrl = cleanUrl;
    activeAnonKey = cleanKey;
    activeSource = source;
    return activeClient;
  } catch {
    activeClient = null;
    activeUrl = '';
    activeAnonKey = '';
    activeSource = 'none';
    return null;
  }
}

/**
 * Synchronously initializes or retrieves the Supabase client from VITE_SUPABASE_* env vars
 * or user-configured Quick-Connect keys in localStorage.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (activeClient) return activeClient;

  // 1. Check Vite build/client env vars first
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_SUPABASE_URL as string | undefined)
      : undefined;
  const envKey =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
      : undefined;

  if (isValidSupabaseUrl(envUrl) && isValidAnonKey(envKey)) {
    return createOrReuseClient(envUrl, envKey, 'env');
  }

  // 2. Check UI Quick-Connect localStorage config
  const stored = readRuntimeStorageConfig();
  if (stored) {
    return createOrReuseClient(stored.supabaseUrl, stored.supabaseAnonKey, 'ui_quick_connect');
  }

  if (isValidSupabaseUrl(DEFAULT_SUPABASE_URL) && isValidAnonKey(DEFAULT_SUPABASE_ANON_KEY)) {
    return createOrReuseClient(DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY, 'env');
  }

  return null;
}

/**
 * Fetches `/api/config` so SUPABASE_URL and SUPABASE_ANON_KEY stored in AI Studio Secrets
 * work seamlessly even without VITE_ prefix.
 */
export async function initSupabaseFromServerConfig(): Promise<SupabaseClient | null> {
  const existing = getSupabaseClient();
  if (existing && activeSource === 'env') {
    return existing;
  }

  try {
    const res = await fetch(resolveApiUrl('/api/config'));
    if (!res.ok) return existing;
    const data = (await res.json()) as {
      supabaseUrl?: string;
      supabaseAnonKey?: string;
      hasSupabaseConfig?: boolean;
    };
    if (
      data.hasSupabaseConfig &&
      isValidSupabaseUrl(data.supabaseUrl) &&
      isValidAnonKey(data.supabaseAnonKey)
    ) {
      return createOrReuseClient(data.supabaseUrl, data.supabaseAnonKey, 'server_secrets');
    }
  } catch {
    // Graceful fallback to existing or Local Device Mode
  }

  return existing;
}

export function getSupabaseConfigState(): {
  isConfigured: boolean;
  supabaseUrl: string;
  source: SupabaseConfigSource;
} {
  const client = getSupabaseClient();
  return {
    isConfigured: Boolean(client),
    supabaseUrl: activeUrl,
    source: client ? activeSource : 'none',
  };
}

export function saveCustomSupabaseConfig(
  url: string,
  anonKey: string
): { ok: boolean; error?: string } {
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();

  if (!isValidSupabaseUrl(cleanUrl)) {
    return {
      ok: false,
      error: 'Please enter a valid Supabase Project URL (e.g. https://xyzcompany.supabase.co).',
    };
  }
  if (!isValidAnonKey(cleanKey)) {
    return {
      ok: false,
      error: 'Please enter a valid Supabase public anon key.',
    };
  }

  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(
        SUPABASE_RUNTIME_STORAGE_KEY,
        JSON.stringify({
          supabaseUrl: cleanUrl,
          supabaseAnonKey: cleanKey,
        })
      );
    }
    const client = createOrReuseClient(cleanUrl, cleanKey, 'ui_quick_connect');
    if (!client) {
      return { ok: false, error: 'Could not initialize Supabase client with the provided keys.' };
    }
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save Supabase configuration.',
    };
  }
}

export function clearCustomSupabaseConfig(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SUPABASE_RUNTIME_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  activeClient = null;
  activeUrl = '';
  activeAnonKey = '';
  activeSource = 'none';
}

/**
 * Pure helper that verifies `ledger_payload` serializes cleanly to JSON with zero circular references
 * or NaN/Infinity values (used by QA Smoke Detector Assertion 6c and before Cloud Vault upserts).
 */
export function verifyLedgerPayloadSerialization(payload: CloudVaultLedgerPayload): {
  valid: boolean;
  serializedBytes: number;
  error?: string;
} {
  try {
    const json = JSON.stringify(payload, (_key, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) {
        throw new Error('Non-finite number (NaN or Infinity) detected in ledger_payload');
      }
      return value;
    });
    if (!json || !json.startsWith('{')) {
      return { valid: false, serializedBytes: 0, error: 'Empty or invalid JSON output' };
    }
    const parsed = JSON.parse(json) as Partial<CloudVaultLedgerPayload>;
    const valid =
      parsed.schemaVersion === 'GREENBAR-VAULT-1.0' &&
      Array.isArray(parsed.accounts) &&
      Array.isArray(parsed.transactions) &&
      Array.isArray(parsed.budgets) &&
      Array.isArray(parsed.goals) &&
      Array.isArray(parsed.investments) &&
      Array.isArray(parsed.rules);
    return {
      valid,
      serializedBytes: json.length,
    };
  } catch (err: unknown) {
    return {
      valid: false,
      serializedBytes: 0,
      error: err instanceof Error ? err.message : 'Failed to serialize ledger_payload',
    };
  }
}

export const GREENBAR_VAULTS_SQL_SCHEMA = `-- Run once in your Supabase SQL Editor to enable cross-device GreenBar Cloud Vault sync & bug reporting:
create table if not exists public.greenbar_vaults (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  ledger_payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.greenbar_vaults enable row level security;

create policy "Users can view their own GreenBar vault"
  on public.greenbar_vaults for select
  using (auth.uid() = user_id);

create policy "Users can insert or update their own GreenBar vault"
  on public.greenbar_vaults for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.greenbar_bug_reports (
  id uuid primary key default gen_random_uuid(),
  issue_type text not null,
  description text not null,
  steps_to_reproduce text,
  contact_email text,
  include_diagnostics boolean not null default true,
  diagnostics_payload jsonb,
  user_id uuid,
  created_at timestamptz not null default now()
);

alter table public.greenbar_bug_reports enable row level security;

create policy "Anyone can submit a GreenBar bug report"
  on public.greenbar_bug_reports for insert
  with check (true);`;

export interface BugReportSubmissionPayload {
  issue_type: string;
  description: string;
  steps_to_reproduce?: string;
  contact_email?: string;
  include_diagnostics: boolean;
  diagnostics_payload?: {
    app_version: string;
    active_theme: string;
    screen_size: string;
    browser_user_agent: string;
  } | null;
  user_id?: string | null;
}

export async function submitBugReportToSupabase(
  report: BugReportSubmissionPayload
): Promise<{ savedToSupabase: boolean; savedLocally: boolean; reportId: string }> {
  const reportId = `bug-${Date.now()}`;
  const createdAt = new Date().toISOString();
  let savedLocally = false;
  let savedToSupabase = false;

  // 1. Always save a local fallback record (strictly zero financial balances or transactions)
  try {
    if (typeof window !== 'undefined') {
      const existingRaw = window.localStorage.getItem('greenbar_bug_reports_v1');
      const existing = existingRaw ? JSON.parse(existingRaw) : [];
      const next = [
        {
          id: reportId,
          ...report,
          created_at: createdAt,
        },
        ...(Array.isArray(existing) ? existing : []),
      ].slice(0, 50);
      window.localStorage.setItem('greenbar_bug_reports_v1', JSON.stringify(next));
      savedLocally = true;
    }
  } catch {
    // ignore local storage errors
  }

  // 2. Insert directly into Supabase table `public.greenbar_bug_reports` via server proxy
  try {
    const response = await fetch(resolveApiUrl('/api/support/bug-report'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...report,
        created_at: createdAt,
      }),
    });
    if (response.ok) {
      const data = await response.json();
      savedToSupabase = Boolean(data.savedToSupabase);
    }
  } catch {
    // graceful fallback when offline or if table not provisioned yet
  }

  return {
    savedToSupabase,
    savedLocally,
    reportId,
  };
}

/**
 * Ensures Supabase mutations chained with `.select()` actually touched at least one row.
 * By default, an `.update()`, `.upsert()`, or `.delete()` blocked by RLS returns `{ error: null, data: [] }`;
 * throwing here prevents silent client/database divergence.
 */
export function assertSupabaseMutationRows<T>(
  data: T[] | null | undefined,
  error: { message?: string } | null | undefined,
  fallbackMessage = 'Operation blocked or row not found'
): T[] {
  if (error || !data?.length) {
    throw new Error(error?.message || fallbackMessage);
  }
  return data;
}

/**
 * Builds an explicit `.update()` payload containing only editable transaction fields.
 * Never includes `user_id` or `id`, so Postgres `WITH CHECK ((select auth.uid()) = user_id)` passes cleanly.
 */
export function buildTransactionUpdatePayload(updated: Transaction) {
  return {
    date: updated.date,
    raw_description: updated.rawDescription,
    clean_merchant: updated.cleanMerchant,
    amount: updated.amount,
    type: updated.type,
    category: updated.category,
    account_id: updated.accountId,
    account_name: updated.accountName,
    is_split: Boolean(updated.isSplit),
    splits: updated.splits ?? null,
    rule_applied: Boolean(updated.ruleApplied),
    property_id: updated.propertyId ?? null,
    budget_month: updated.budgetMonth ?? null,
    is_reimbursement: Boolean(updated.isReimbursement),
    reimbursement_note: updated.reimbursementNote ?? null,
    dedicated_fund_id: updated.dedicatedFundId ?? null,
    contribution_target_type: updated.contributionTargetType ?? null,
    contribution_target_id: updated.contributionTargetId ?? null,
    contribution_direction: updated.contributionDirection ?? null,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Builds an explicit `.update()` payload for optional row-level `public.budgets` sync,
 * mapping both positive and negative rollover flags cleanly without including `user_id` or `id`.
 */
export function buildBudgetUpdatePayload(budget: {
  monthlyLimit: number;
  rolloverEnabled: boolean;
  allowPositiveRollover?: boolean;
  negativeRolloverEnabled?: boolean;
  allowNegativeRollover?: boolean;
}) {
  const positiveEnabled = Boolean(budget.allowPositiveRollover ?? budget.rolloverEnabled);
  const negativeEnabled = Boolean(
    budget.allowNegativeRollover ?? budget.negativeRolloverEnabled
  );
  return {
    monthly_limit: budget.monthlyLimit,
    rollover_enabled: positiveEnabled,
    allow_negative_rollover: negativeEnabled,
    updated_at: new Date().toISOString(),
  };
}



