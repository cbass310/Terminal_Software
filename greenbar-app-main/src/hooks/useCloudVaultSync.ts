import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type {
  Account,
  BillReminder,
  BudgetCategory,
  CloudVaultLedgerPayload,
  CloudVaultModeLabel,
  CloudVaultSyncStatus,
  CloudVaultUser,
  FinancialGoal,
  InvestmentHolding,
  MerchantRule,
  PropertyAsset,
  SubscriptionItem,
  Transaction,
  UserEntitlement,
} from '../types/finance.ts';
import {
  INITIAL_ACCOUNTS,
  INITIAL_GOALS,
  INITIAL_HOLDINGS,
  INITIAL_MERCHANT_RULES,
  INITIAL_TRANSACTIONS,
} from '../utils/demoData.ts';
import { compute12MonthNetWorthTimeline } from '../utils/financeEngine.ts';
import {
  clearCustomSupabaseConfig,
  getSupabaseClient,
  getSupabaseConfigState,
  initSupabaseFromServerConfig,
  saveCustomSupabaseConfig,
  type SupabaseConfigSource,
  verifyLedgerPayloadSerialization,
} from '../lib/supabase.ts';

export const LEGACY_UNSCOPED_STORAGE_KEYS = [
  'greenbar_accounts_v2',
  'greenbar_transactions_v2',
  'greenbar_budgets_v2',
  'greenbar_rules_v2',
  'greenbar_bills_v2',
  'greenbar_holdings_v2',
  'greenbar_goals_v2',
  'greenbar_qa_backup_snapshot_v2',
  'greenbar_entitlement_v1',
  'greenbar_local_vault_updated_at_v1',
  'greenbar_demo_mode_active_v1',
  'greenbar_demo_sandbox_v1',
];

export function getUserScopedStorageKey(userId: string): string {
  return `greenbar_user_${userId}`;
}

export function clearUnscopedDemoStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_UNSCOPED_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Detects whether a ledger payload is the pre-seeded demo dataset
 * ($88,474.50 Net Worth, Chase Total Checking, Marcus High-Yield Savings, Amex Gold, etc.).
 * Authenticated users must NEVER receive or persist demo seed data.
 */
export function isDemoSeedPayload(
  payload: Partial<CloudVaultLedgerPayload> | null | undefined
): boolean {
  if (!payload || !Array.isArray(payload.accounts) || payload.accounts.length === 0) {
    return false;
  }
  const demoIds = new Set(INITIAL_ACCOUNTS.map((a) => a.id));
  const allAccountsAreDemo =
    payload.accounts.length === INITIAL_ACCOUNTS.length &&
    payload.accounts.every((a) => demoIds.has(a.id));
  if (allAccountsAreDemo) {
    return true;
  }
  return false;
}

export function buildEmptyCloudVaultPayload(
  entitlement?: UserEntitlement
): CloudVaultLedgerPayload {
  return {
    schemaVersion: 'GREENBAR-VAULT-1.0',
    updatedAt: new Date().toISOString(),
    isCustomizedFromDemo: true,
    accounts: [],
    transactions: [],
    budgets: [],
    goals: [],
    investments: [],
    rules: [],
    bills: [],
    properties: [],
    subscriptions: [],
    dismissedDuplicatePairs: [],
    netWorthSnapshots: compute12MonthNetWorthTimeline([], []),
    entitlement: entitlement || { planTier: 'free', maxLiveBanks: 0 },
  };
}

/**
 * Pure helper that detects whether the current local ledger has been customized
 * beyond the initial pre-seeded sample data.
 */
export function isLocalLedgerCustomizedFromDemo(params: {
  accounts: Account[];
  transactions: Transaction[];
  holdings: InvestmentHolding[];
  goals: FinancialGoal[];
  rules: MerchantRule[];
  entitlement?: UserEntitlement;
}): boolean {
  const { accounts, transactions, holdings, goals, rules, entitlement } = params;
  if (entitlement && entitlement.planTier !== 'free') return true;
  if (accounts.length !== INITIAL_ACCOUNTS.length) return true;
  if (transactions.length !== INITIAL_TRANSACTIONS.length) return true;
  if (holdings.length !== INITIAL_HOLDINGS.length) return true;
  if (goals.length !== INITIAL_GOALS.length) return true;
  if (rules.length !== INITIAL_MERCHANT_RULES.length) return true;

  const accDiff = accounts.some((a, i) => {
    const init = INITIAL_ACCOUNTS[i];
    return !init || a.id !== init.id || Math.abs(a.balance - init.balance) > 0.01;
  });
  if (accDiff) return true;

  const txDiff = transactions.some((t, i) => {
    const init = INITIAL_TRANSACTIONS[i];
    return !init || t.id !== init.id || t.category !== init.category || t.amount !== init.amount;
  });
  if (txDiff) return true;

  return false;
}

/**
 * Pure conflict resolution helper for two-way Cloud Vault sync on Sign-In / App Load:
 * - Never carries over unauthenticated/demo localStorage into a signed-in account.
 * - Reconciles only between the user's cloud row and their user-scoped cache (`greenbar_user_${user.id}`).
 */
export function resolveCloudVaultConflict(params: {
  cloudPayload: CloudVaultLedgerPayload | null;
  cloudUpdatedAt: string | null;
  localIsCustomized: boolean;
  localUpdatedAt: string | null;
}): 'hydrate_from_cloud' | 'push_local_to_cloud' {
  const { cloudPayload, cloudUpdatedAt, localIsCustomized, localUpdatedAt } = params;

  if (!cloudPayload || !Array.isArray(cloudPayload.accounts) || isDemoSeedPayload(cloudPayload)) {
    return 'push_local_to_cloud';
  }

  if (!localIsCustomized) {
    return 'hydrate_from_cloud';
  }

  const cloudTs = cloudUpdatedAt ? Date.parse(cloudUpdatedAt) : 0;
  const localTs = localUpdatedAt ? Date.parse(localUpdatedAt) : 0;

  if (Number.isFinite(localTs) && localTs > cloudTs) {
    return 'push_local_to_cloud';
  }

  return 'hydrate_from_cloud';
}

function mapSupabaseUser(u: User | null): CloudVaultUser | null {
  if (!u) return null;
  const meta = u.user_metadata || {};
  return {
    id: u.id,
    email: u.email || 'user@greenbar.app',
    fullName:
      (meta.full_name as string | undefined) ||
      (meta.name as string | undefined) ||
      undefined,
    avatarUrl:
      (meta.avatar_url as string | undefined) ||
      (meta.picture as string | undefined) ||
      undefined,
    provider: (u.app_metadata?.provider as string | undefined) || 'email',
  };
}

function readUserScopedCache(userId: string): CloudVaultLedgerPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getUserScopedStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CloudVaultLedgerPayload;
    if (!parsed || !Array.isArray(parsed.accounts) || isDemoSeedPayload(parsed)) {
      window.localStorage.removeItem(getUserScopedStorageKey(userId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeUserScopedCache(userId: string, payload: CloudVaultLedgerPayload): void {
  if (typeof window === 'undefined') return;
  if (isDemoSeedPayload(payload)) return;
  try {
    window.localStorage.setItem(getUserScopedStorageKey(userId), JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export interface UseCloudVaultSyncParams {
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  goals: FinancialGoal[];
  holdings: InvestmentHolding[];
  rules: MerchantRule[];
  bills: BillReminder[];
  properties?: PropertyAsset[];
  subscriptions?: SubscriptionItem[];
  dismissedDuplicatePairs?: string[];
  entitlement?: UserEntitlement;
  onHydrateFromCloud: (payload: CloudVaultLedgerPayload) => void;
  onSignOutCleanup?: () => void;
  onNotify: (message: string) => void;
}

function computeLedgerSignature(payload: {
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  goals: FinancialGoal[];
  investments: InvestmentHolding[];
  rules: MerchantRule[];
  bills: BillReminder[];
  properties?: PropertyAsset[];
  subscriptions?: SubscriptionItem[];
  dismissedDuplicatePairs?: string[];
  entitlement?: UserEntitlement;
}): string {
  try {
    return JSON.stringify({
      a: payload.accounts,
      t: payload.transactions,
      b: payload.budgets,
      g: payload.goals,
      i: payload.investments,
      r: payload.rules,
      bi: payload.bills,
      pr: payload.properties || [],
      su: payload.subscriptions || [],
      dp: payload.dismissedDuplicatePairs || [],
      e: payload.entitlement?.planTier || 'free',
      m: payload.entitlement?.maxLiveBanks || 0,
    });
  } catch {
    return '';
  }
}

export function useCloudVaultSync({
  accounts,
  transactions,
  budgets,
  goals,
  holdings,
  rules,
  bills,
  properties = [],
  subscriptions = [],
  dismissedDuplicatePairs = [],
  entitlement,
  onHydrateFromCloud,
  onSignOutCleanup,
  onNotify,
}: UseCloudVaultSyncParams) {
  const initialCfg = getSupabaseConfigState();
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(initialCfg.isConfigured);
  const [configSource, setConfigSource] = useState<SupabaseConfigSource>(initialCfg.source);
  const [supabaseUrl, setSupabaseUrl] = useState<string>(initialCfg.supabaseUrl);

  const [user, setUser] = useState<CloudVaultUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<CloudVaultSyncStatus>(
    initialCfg.isConfigured ? 'ready_signed_out' : 'local_only'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [configVersion, setConfigVersion] = useState<number>(0);

  // Store parent callbacks in refs so effects and callbacks never re-trigger on parent re-renders
  const onHydrateRef = useRef(onHydrateFromCloud);
  onHydrateRef.current = onHydrateFromCloud;
  const onSignOutCleanupRef = useRef(onSignOutCleanup);
  onSignOutCleanupRef.current = onSignOutCleanup;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const isHydratingFromCloudRef = useRef<boolean>(false);
  const initialVaultPullCompletedForUserRef = useRef<string | null>(null);
  const lastSavedSignatureRef = useRef<string>('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setStableUser = useCallback((next: CloudVaultUser | null) => {
    setUser((prev) => {
      if (!next && !prev) return null;
      if (
        prev &&
        next &&
        prev.id === next.id &&
        prev.email === next.email &&
        prev.fullName === next.fullName &&
        prev.avatarUrl === next.avatarUrl &&
        prev.provider === next.provider
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  // Build full ledger payload including 12-month netWorthSnapshots and entitlement
  const currentLedgerPayload = useMemo<CloudVaultLedgerPayload>(() => {
    const netWorthSnapshots = compute12MonthNetWorthTimeline(accounts, transactions, properties);
    const isCustomizedFromDemo =
      isLocalLedgerCustomizedFromDemo({
        accounts,
        transactions,
        holdings,
        goals,
        rules,
        entitlement,
      }) ||
      properties.length > 0 ||
      subscriptions.length > 0 ||
      dismissedDuplicatePairs.length > 0;
    return {
      schemaVersion: 'GREENBAR-VAULT-1.0',
      updatedAt: new Date().toISOString(),
      isCustomizedFromDemo,
      accounts,
      transactions,
      budgets,
      goals,
      investments: holdings,
      rules,
      bills,
      properties,
      subscriptions,
      dismissedDuplicatePairs,
      netWorthSnapshots,
      entitlement,
    };
  }, [
    accounts,
    transactions,
    budgets,
    goals,
    holdings,
    rules,
    bills,
    properties,
    subscriptions,
    dismissedDuplicatePairs,
    entitlement,
  ]);

  const currentLedgerSignature = useMemo(
    () =>
      computeLedgerSignature({
        accounts,
        transactions,
        budgets,
        goals,
        investments: holdings,
        rules,
        bills,
        properties,
        subscriptions,
        dismissedDuplicatePairs,
        entitlement,
      }),
    [
      accounts,
      transactions,
      budgets,
      goals,
      holdings,
      rules,
      bills,
      properties,
      subscriptions,
      dismissedDuplicatePairs,
      entitlement,
    ]
  );

  const latestPayloadRef = useRef<CloudVaultLedgerPayload>(currentLedgerPayload);
  latestPayloadRef.current = currentLedgerPayload;

  const serializationCheck = useMemo(
    () => verifyLedgerPayloadSerialization(currentLedgerPayload),
    [currentLedgerPayload]
  );

  // Persist user-scoped cache whenever authenticated user modifies their ledger
  useEffect(() => {
    if (!user?.id) return;
    if (isHydratingFromCloudRef.current) return;
    if (initialVaultPullCompletedForUserRef.current !== user.id) return;
    if (isDemoSeedPayload(latestPayloadRef.current)) return;
    writeUserScopedCache(user.id, latestPayloadRef.current);
  }, [user?.id, currentLedgerSignature]);

  // Push current ledger state up to public.greenbar_vaults
  const pushLedgerToCloud = useCallback(
    async (activeUser: CloudVaultUser, payload: CloudVaultLedgerPayload, showSuccessToast = false) => {
      const client = getSupabaseClient();
      if (!client) return false;

      // Never push demo seed data into an authenticated user's Cloud Vault
      const safePayload = isDemoSeedPayload(payload)
        ? buildEmptyCloudVaultPayload(payload.entitlement)
        : payload;

      const sig = computeLedgerSignature(safePayload);
      lastSavedSignatureRef.current = sig;
      writeUserScopedCache(activeUser.id, safePayload);

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline_local');
        return false;
      }

      const check = verifyLedgerPayloadSerialization(safePayload);
      if (!check.valid) {
        setSyncStatus('error');
        setSyncError(check.error || 'Invalid ledger payload serialization');
        return false;
      }

      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const nowIso = new Date().toISOString();
        const syncedPayload: CloudVaultLedgerPayload = {
          ...safePayload,
          updatedAt: nowIso,
        };
        const { error } = await client.from('greenbar_vaults').upsert(
          {
            user_id: activeUser.id,
            email: activeUser.email,
            ledger_payload: syncedPayload,
            updated_at: nowIso,
          },
          { onConflict: 'user_id' }
        );

        if (error) {
          setSyncStatus('offline_local');
          setSyncError(error.message);
          return false;
        }

        writeUserScopedCache(activeUser.id, syncedPayload);
        setLastSyncedAt(nowIso);
        setSyncStatus('synced');
        if (showSuccessToast) {
          onNotifyRef.current(`Cloud Vault synced (${activeUser.email})`);
        }
        return true;
      } catch (err: unknown) {
        setSyncStatus('offline_local');
        setSyncError(err instanceof Error ? err.message : 'Network error during Cloud Vault sync');
        return false;
      }
    },
    []
  );

  // Pull & reconcile cloud vault on sign-in or app load
  const reconcileVaultOnSignIn = useCallback(
    async (activeUser: CloudVaultUser) => {
      isHydratingFromCloudRef.current = true;
      try {
        // 1. Immediately clear any legacy unscoped demo keys so demo data NEVER carries over
        clearUnscopedDemoStorage();

        // 2. Immediately hydrate either the user's scoped cache (`greenbar_user_${user.id}`) or a clean zeroed-out ledger
        const scopedLocal = readUserScopedCache(activeUser.id);
        const initialCleanPayload = scopedLocal || buildEmptyCloudVaultPayload();
        lastSavedSignatureRef.current = computeLedgerSignature(initialCleanPayload);
        onHydrateRef.current(initialCleanPayload);

        const client = getSupabaseClient();
        if (!client) {
          return;
        }

        setSyncStatus('syncing');
        setSyncError(null);

        const { data, error } = await client
          .from('greenbar_vaults')
          .select('ledger_payload, updated_at')
          .eq('user_id', activeUser.id)
          .single();

        if (error && error.code !== 'PGRST116') {
          setSyncStatus('offline_local');
          setSyncError(error.message);
          return;
        }

        const cloudRow = data as {
          ledger_payload?: CloudVaultLedgerPayload;
          updated_at?: string;
        } | null;

        const rawCloudPayload = cloudRow?.ledger_payload || null;
        const cloudHasValidNonDemoVault =
          Boolean(rawCloudPayload) &&
          Array.isArray(rawCloudPayload?.accounts) &&
          !isDemoSeedPayload(rawCloudPayload);

        if (cloudHasValidNonDemoVault && rawCloudPayload) {
          const action = resolveCloudVaultConflict({
            cloudPayload: rawCloudPayload,
            cloudUpdatedAt: cloudRow?.updated_at || rawCloudPayload.updatedAt || null,
            localIsCustomized: Boolean(scopedLocal),
            localUpdatedAt: scopedLocal?.updatedAt || null,
          });

          if (action === 'hydrate_from_cloud') {
            lastSavedSignatureRef.current = computeLedgerSignature(rawCloudPayload);
            onHydrateRef.current(rawCloudPayload);
            const syncedTs =
              cloudRow?.updated_at || rawCloudPayload.updatedAt || new Date().toISOString();
            writeUserScopedCache(activeUser.id, {
              ...rawCloudPayload,
              updatedAt: syncedTs,
            });
            setLastSyncedAt(syncedTs);
            setSyncStatus('synced');
            onNotifyRef.current(`Restored Cloud Vault for ${activeUser.email}`);
            return;
          }
        }

        // Brand-new user (or cloud row had leaked demo seed data): persist clean zero state (or scoped local)
        const payloadToSave = scopedLocal || initialCleanPayload;
        lastSavedSignatureRef.current = computeLedgerSignature(payloadToSave);
        writeUserScopedCache(activeUser.id, payloadToSave);
        await pushLedgerToCloud(activeUser, payloadToSave, false);
      } catch (err: unknown) {
        setSyncStatus('offline_local');
        setSyncError(err instanceof Error ? err.message : 'Unable to reach Cloud Vault');
      } finally {
        setTimeout(() => {
          isHydratingFromCloudRef.current = false;
        }, 150);
      }
    },
    [pushLedgerToCloud]
  );

  // Initialize Supabase client from env / localStorage / server `/api/config` and subscribe to auth state
  useEffect(() => {
    let isMounted = true;
    let authSubscription: { unsubscribe: () => void } | null = null;

    async function setupSupabase() {
      await initSupabaseFromServerConfig();
      if (!isMounted) return;

      const cfg = getSupabaseConfigState();
      setSupabaseConfigured(cfg.isConfigured);
      setConfigSource(cfg.source);
      setSupabaseUrl(cfg.supabaseUrl);

      const client = getSupabaseClient();
      if (!client) {
        setStableUser(null);
        setSyncStatus('local_only');
        return;
      }

      // Listen for Sign-In, OAuth redirect, Magic Link, or Sign-Out events
      const { data: listener } = client.auth.onAuthStateChange(
        async (event: string, session: Session | null) => {
          if (!isMounted) return;
          const mapped = mapSupabaseUser(session?.user ?? null);
          setStableUser(mapped);

          if (mapped) {
            if (initialVaultPullCompletedForUserRef.current !== mapped.id) {
              initialVaultPullCompletedForUserRef.current = mapped.id;
              await reconcileVaultOnSignIn(mapped);
            }
          } else {
            const hadUser = initialVaultPullCompletedForUserRef.current !== null;
            initialVaultPullCompletedForUserRef.current = null;
            lastSavedSignatureRef.current = '';
            setSyncStatus('ready_signed_out');
            if (event === 'SIGNED_OUT' || hadUser) {
              onSignOutCleanupRef.current?.();
            }
          }
        }
      );

      authSubscription = listener.subscription;

      // Read and complete existing or returning OAuth session (?code= or #access_token=)
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const oauthCode = searchParams.get('code');
        const rawHash = window.location.hash.startsWith('#')
          ? window.location.hash.slice(1)
          : window.location.hash;
        const hashParams = new URLSearchParams(rawHash);
        const hashAccessToken = hashParams.get('access_token');
        const hashRefreshToken = hashParams.get('refresh_token');

        let {
          data: { session },
        } = await client.auth.getSession();

        // Explicit PKCE code exchange fallback if ?code= is in URL and session isn't hydrated yet
        if (!session && oauthCode) {
          const { data: codeData } = await client.auth.exchangeCodeForSession(oauthCode);
          if (codeData?.session) {
            session = codeData.session;
          }
        }

        // Explicit implicit-flow hash token fallback if #access_token= is in URL and session isn't hydrated yet
        if (!session && hashAccessToken && hashRefreshToken) {
          const { data: tokenData } = await client.auth.setSession({
            access_token: hashAccessToken,
            refresh_token: hashRefreshToken,
          });
          if (tokenData?.session) {
            session = tokenData.session;
          }
        }

        // Clean OAuth callback params (?code= or #access_token=) from URL once processed
        if (oauthCode || hashAccessToken) {
          try {
            searchParams.delete('code');
            searchParams.delete('state');
            const nextSearch = searchParams.toString();
            const nextHash = hashAccessToken ? '' : window.location.hash;
            const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${nextHash}`;
            window.history.replaceState({}, '', cleanUrl);
          } catch {
            // ignore URL history errors
          }
        }

        if (!isMounted) return;

        const mapped = mapSupabaseUser(session?.user ?? null);
        setStableUser(mapped);

        if (mapped) {
          if (initialVaultPullCompletedForUserRef.current !== mapped.id) {
            initialVaultPullCompletedForUserRef.current = mapped.id;
            await reconcileVaultOnSignIn(mapped);
          }
        } else {
          setSyncStatus('ready_signed_out');
        }
      } catch {
        if (isMounted) {
          setSyncStatus('ready_signed_out');
        }
      }
    }

    setupSupabase();

    return () => {
      isMounted = false;
      if (authSubscription) {
        authSubscription.unsubscribe();
      }
    };
  }, [configVersion, reconcileVaultOnSignIn, setStableUser]);

  // Listen for browser online / offline events while signed in
  const latestUserRef = useRef<CloudVaultUser | null>(user);
  latestUserRef.current = user;

  useEffect(() => {
    if (!user?.id) return;
    const handleOnline = () => {
      if (latestUserRef.current) {
        pushLedgerToCloud(latestUserRef.current, latestPayloadRef.current, false);
      }
    };
    const handleOffline = () => {
      setSyncStatus('offline_local');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user?.id, pushLedgerToCloud]);

  // Debounced 800ms auto-save ONLY when ledger data signature actually changes while signed in
  useEffect(() => {
    if (!user?.id || !supabaseConfigured) return;
    if (isHydratingFromCloudRef.current) return;
    if (initialVaultPullCompletedForUserRef.current !== user.id) return;
    if (currentLedgerSignature === lastSavedSignatureRef.current) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    setSyncStatus('syncing');
    debounceTimerRef.current = setTimeout(() => {
      if (latestUserRef.current) {
        pushLedgerToCloud(latestUserRef.current, latestPayloadRef.current, false);
      }
    }, 800);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [
    user?.id,
    supabaseConfigured,
    currentLedgerSignature,
    pushLedgerToCloud,
  ]);

  // Auth & Vault actions
  const signInWithGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        error: 'Supabase Project URL & Anon Key are not configured yet. Connect your keys in Settings first.',
      };
    }
    const authRedirectUrl = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: authRedirectUrl,
      },
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  }, []);

  const signInWithApple = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        error: 'Supabase Project URL & Anon Key are not configured yet. Connect your keys in Settings first.',
      };
    }
    const authRedirectUrl = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
    const { error } = await client.auth.signInWithOAuth({
      provider: 'apple',
      options: {
        redirectTo: authRedirectUrl,
      },
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  }, []);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error: 'Supabase Project URL & Anon Key are not configured yet.',
        };
      }
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      onNotifyRef.current(`Signed in as ${email.trim()}`);
      return { ok: true };
    },
    []
  );

  const signUpWithPassword = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ ok: boolean; needsEmailConfirmation?: boolean; error?: string }> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error: 'Supabase Project URL & Anon Key are not configured yet.',
        };
      }
      const authRedirectUrl = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: authRedirectUrl,
        },
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      const needsEmailConfirmation = Boolean(data.user && !data.session);
      if (!needsEmailConfirmation) {
        onNotifyRef.current(`Created GreenBar Cloud Vault for ${email.trim()}`);
      }
      return { ok: true, needsEmailConfirmation };
    },
    []
  );

  const signInWithMagicLink = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error: 'Supabase Project URL & Anon Key are not configured yet.',
        };
      }
      const authRedirectUrl = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: authRedirectUrl,
        },
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      return { ok: true };
    },
    []
  );

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    clearUnscopedDemoStorage();
    initialVaultPullCompletedForUserRef.current = null;
    lastSavedSignatureRef.current = '';
    setStableUser(null);
    setLastSyncedAt(null);
    setSyncStatus(supabaseConfigured ? 'ready_signed_out' : 'local_only');
    onSignOutCleanupRef.current?.();
    onNotifyRef.current('Signed out of GreenBar');
  }, [supabaseConfigured, setStableUser]);

  const forceCloudSyncNow = useCallback(async (): Promise<boolean> => {
    if (!latestUserRef.current) return false;
    return pushLedgerToCloud(latestUserRef.current, latestPayloadRef.current, true);
  }, [pushLedgerToCloud]);

  const deleteCloudVault = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const client = getSupabaseClient();
    const activeUser = latestUserRef.current;
    if (!client || !activeUser) {
      return { ok: true };
    }
    try {
      const targetUserId = activeUser.id;
      const { error } = await client.from('greenbar_vaults').delete().eq('user_id', targetUserId);
      if (error) {
        return { ok: false, error: error.message };
      }
      try {
        window.localStorage.removeItem(getUserScopedStorageKey(targetUserId));
      } catch {
        // ignore storage errors
      }
      clearUnscopedDemoStorage();
      await client.auth.signOut();
      initialVaultPullCompletedForUserRef.current = null;
      lastSavedSignatureRef.current = '';
      setStableUser(null);
      setLastSyncedAt(null);
      setSyncStatus(supabaseConfigured ? 'ready_signed_out' : 'local_only');
      onSignOutCleanupRef.current?.();
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to delete Cloud Vault',
      };
    }
  }, [supabaseConfigured, setStableUser]);

  const connectCustomSupabase = useCallback(
    (url: string, anonKey: string): { ok: boolean; error?: string } => {
      const res = saveCustomSupabaseConfig(url, anonKey);
      if (res.ok) {
        setConfigVersion((v) => v + 1);
        onNotifyRef.current('Connected Supabase project for Cloud Vault sync');
      }
      return res;
    },
    []
  );

  const disconnectCustomSupabase = useCallback(() => {
    clearCustomSupabaseConfig();
    setConfigVersion((v) => v + 1);
    onNotifyRef.current('Switched to Local Device Mode');
  }, []);

  const cloudVaultModeLabel: CloudVaultModeLabel = !supabaseConfigured
    ? 'Local-Only Mode'
    : user
    ? 'Connected (Signed In)'
    : 'Ready (Signed Out)';

  return {
    supabaseConfigured,
    configSource,
    supabaseUrl,
    user,
    syncStatus,
    lastSyncedAt,
    syncError,
    cloudVaultModeLabel,
    ledgerPayloadSerializable: serializationCheck.valid,
    currentLedgerPayload,
    signInWithGoogle,
    signInWithApple,
    signInWithPassword,
    signUpWithPassword,
    signInWithMagicLink,
    signOut,
    forceCloudSyncNow,
    deleteCloudVault,
    connectCustomSupabase,
    disconnectCustomSupabase,
  };
}
