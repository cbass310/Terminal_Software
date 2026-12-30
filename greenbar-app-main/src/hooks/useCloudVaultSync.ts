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
  ContributionTargetConfig,
  DedicatedFund,
  FinancialGoal,
  ImportBatchRecord,
  InvestmentHolding,
  MembershipSubscription,
  MerchantRule,
  PropertyAsset,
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
  assertSupabaseMutationRows,
  clearCustomSupabaseConfig,
  getSupabaseClient,
  getSupabaseConfigState,
  initSupabaseFromServerConfig,
  saveCustomSupabaseConfig,
  type SupabaseConfigSource,
  verifyLedgerPayloadSerialization,
} from '../lib/supabase.ts';

const LOCAL_VAULT_UPDATED_AT_KEY = 'greenbar_local_vault_updated_at_v1';

/**
 * Pure helper that detects whether the current local ledger has been customized
 * beyond the initial pre-seeded sample data (e.g., guest imported a CSV/PDF statement,
 * linked a bank, edited holdings/goals, or added rules before signing in).
 */
export function isLocalLedgerCustomizedFromDemo(params: {
  accounts: Account[];
  transactions: Transaction[];
  holdings: InvestmentHolding[];
  goals: FinancialGoal[];
  rules: MerchantRule[];
  entitlement?: UserEntitlement;
  properties?: PropertyAsset[];
  subscriptions?: MembershipSubscription[];
  dismissedDuplicatePairs?: string[];
  hiddenBudgetCategories?: string[];
  renamedBudgetCategories?: Record<string, string>;
  importBatches?: ImportBatchRecord[];
  dedicatedFunds?: DedicatedFund[];
  contributionTargets?: ContributionTargetConfig[];
}): boolean {
  const {
    accounts,
    transactions,
    holdings,
    goals,
    rules,
    entitlement,
    properties = [],
    subscriptions = [],
    dismissedDuplicatePairs = [],
    hiddenBudgetCategories = [],
    renamedBudgetCategories = {},
    importBatches = [],
    dedicatedFunds = [],
    contributionTargets = [],
  } = params;
  if (entitlement && entitlement.planTier !== 'free') return true;
  if (
    properties.length > 0 ||
    subscriptions.length > 0 ||
    dismissedDuplicatePairs.length > 0 ||
    hiddenBudgetCategories.length > 0 ||
    Object.keys(renamedBudgetCategories).length > 0 ||
    importBatches.length > 0 ||
    dedicatedFunds.length > 0 ||
    contributionTargets.length > 0
  ) {
    return true;
  }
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
    return (
      !init ||
      t.id !== init.id ||
      t.category !== init.category ||
      t.amount !== init.amount ||
      t.budgetMonth !== init.budgetMonth ||
      Boolean(t.isReimbursement) !== Boolean(init.isReimbursement)
    );
  });
  if (txDiff) return true;

  return false;
}

/**
 * Pure conflict resolution helper for two-way Cloud Vault sync on Sign-In / App Load:
 * - If cloud vault exists and local storage is still on default sample data -> 'hydrate_from_cloud'
 * - If no cloud vault exists yet -> 'push_local_to_cloud'
 * - If cloud vault exists and local storage was customized:
 *   - If cloud updated_at > local updated_at -> 'hydrate_from_cloud'
 *   - If local updated_at >= cloud updated_at (guest imported statements before signing in) -> 'push_local_to_cloud'
 */
export function resolveCloudVaultConflict(params: {
  cloudPayload: CloudVaultLedgerPayload | null;
  cloudUpdatedAt: string | null;
  localIsCustomized: boolean;
  localUpdatedAt: string | null;
}): 'hydrate_from_cloud' | 'push_local_to_cloud' {
  const { cloudPayload, cloudUpdatedAt, localIsCustomized, localUpdatedAt } = params;

  if (!cloudPayload || !Array.isArray(cloudPayload.accounts)) {
    return 'push_local_to_cloud';
  }

  if (!localIsCustomized) {
    return 'hydrate_from_cloud';
  }

  const cloudTs = cloudUpdatedAt ? Date.parse(cloudUpdatedAt) : 0;
  const localTs = localUpdatedAt ? Date.parse(localUpdatedAt) : 0;

  if (Number.isFinite(localTs) && localTs >= cloudTs) {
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

export interface UseCloudVaultSyncParams {
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  goals: FinancialGoal[];
  holdings: InvestmentHolding[];
  rules: MerchantRule[];
  bills: BillReminder[];
  entitlement?: UserEntitlement;
  properties?: PropertyAsset[];
  subscriptions?: MembershipSubscription[];
  dismissedDuplicatePairs?: string[];
  hiddenBudgetCategories?: string[];
  renamedBudgetCategories?: Record<string, string>;
  importBatches?: ImportBatchRecord[];
  dedicatedFunds?: DedicatedFund[];
  contributionTargets?: ContributionTargetConfig[];
  onHydrateFromCloud: (payload: CloudVaultLedgerPayload) => void;
  onNotify: (message: string) => void;
}

export function getSupabaseAuthRedirectUrl(
  baseUrl: string = typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
    ? import.meta.env.BASE_URL
    : '/',
  origin: string = typeof window !== 'undefined' ? window.location.origin : 'https://terminalsoftware.online',
  pathname: string = typeof window !== 'undefined' ? window.location.pathname : '/'
): string {
  const effectiveBase =
    baseUrl === '/' && pathname.startsWith('/greenbar') ? '/greenbar/' : baseUrl;
  return new URL(effectiveBase, origin).toString();
}

export function useCloudVaultSync({
  accounts,
  transactions,
  budgets,
  goals,
  holdings,
  rules,
  bills,
  entitlement,
  properties = [],
  subscriptions = [],
  dismissedDuplicatePairs = [],
  hiddenBudgetCategories = [],
  renamedBudgetCategories = {},
  importBatches = [],
  dedicatedFunds = [],
  contributionTargets = [],
  onHydrateFromCloud,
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

  const onHydrateFromCloudRef = useRef(onHydrateFromCloud);
  onHydrateFromCloudRef.current = onHydrateFromCloud;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const userRef = useRef<CloudVaultUser | null>(user);
  userRef.current = user;

  const isHydratingFromCloudRef = useRef<boolean>(false);
  const initialVaultPullCompletedForUserRef = useRef<string | null>(null);
  const reconcilingForUserRef = useRef<string | null>(null);
  const lastSyncedFingerprintRef = useRef<string>('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateUserIfChanged = useCallback((nextUser: CloudVaultUser | null) => {
    setUser((prev) => {
      if (prev === nextUser) return prev;
      if (!prev || !nextUser) return nextUser;
      if (
        prev.id === nextUser.id &&
        prev.email === nextUser.email &&
        prev.fullName === nextUser.fullName &&
        prev.avatarUrl === nextUser.avatarUrl &&
        prev.provider === nextUser.provider
      ) {
        return prev;
      }
      return nextUser;
    });
  }, []);

  // Primitive fingerprint of ledger contents so effects never re-trigger on identical array/object literals
  const ledgerDataFingerprint = useMemo(
    () =>
      JSON.stringify({
        accounts,
        transactions,
        budgets,
        goals,
        holdings,
        rules,
        bills,
        entitlement,
        properties,
        subscriptions,
        dismissedDuplicatePairs,
        hiddenBudgetCategories,
        renamedBudgetCategories,
        importBatches,
        dedicatedFunds,
        contributionTargets,
      }),
    [
      accounts,
      transactions,
      budgets,
      goals,
      holdings,
      rules,
      bills,
      entitlement,
      properties,
      subscriptions,
      dismissedDuplicatePairs,
      hiddenBudgetCategories,
      renamedBudgetCategories,
      importBatches,
      dedicatedFunds,
      contributionTargets,
    ]
  );

  // Build full ledger payload including 12-month netWorthSnapshots and entitlement
  const currentLedgerPayload = useMemo<CloudVaultLedgerPayload>(() => {
    const netWorthSnapshots = compute12MonthNetWorthTimeline(accounts, transactions, properties);
    const isCustomizedFromDemo = isLocalLedgerCustomizedFromDemo({
      accounts,
      transactions,
      holdings,
      goals,
      rules,
      entitlement,
      properties,
      subscriptions,
      dismissedDuplicatePairs,
      hiddenBudgetCategories,
      renamedBudgetCategories,
      importBatches,
      dedicatedFunds,
      contributionTargets,
    });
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
      netWorthSnapshots,
      entitlement,
      properties,
      subscriptions,
      dismissedDuplicatePairs,
      hiddenBudgetCategories,
      renamedBudgetCategories,
      importBatches,
      dedicatedFunds,
      contributionTargets,
    };
  }, [
    accounts,
    transactions,
    budgets,
    goals,
    holdings,
    rules,
    bills,
    entitlement,
    properties,
    subscriptions,
    dismissedDuplicatePairs,
    hiddenBudgetCategories,
    renamedBudgetCategories,
    importBatches,
    dedicatedFunds,
    contributionTargets,
  ]);

  const latestPayloadRef = useRef<CloudVaultLedgerPayload>(currentLedgerPayload);
  latestPayloadRef.current = currentLedgerPayload;
  const latestFingerprintRef = useRef<string>(ledgerDataFingerprint);
  latestFingerprintRef.current = ledgerDataFingerprint;

  const serializationCheck = useMemo(
    () => verifyLedgerPayloadSerialization(currentLedgerPayload),
    [currentLedgerPayload]
  );

  // Track local modification timestamp whenever user customizes local ledger
  useEffect(() => {
    if (isHydratingFromCloudRef.current) return;
    if (currentLedgerPayload.isCustomizedFromDemo) {
      try {
        localStorage.setItem(LOCAL_VAULT_UPDATED_AT_KEY, new Date().toISOString());
      } catch {
        // ignore storage errors
      }
    }
  }, [ledgerDataFingerprint, currentLedgerPayload.isCustomizedFromDemo]);

  // Push current ledger state up to public.greenbar_vaults
  const pushLedgerToCloud = useCallback(
    async (activeUser: CloudVaultUser, payload: CloudVaultLedgerPayload, showSuccessToast = false) => {
      const client = getSupabaseClient();
      if (!client) return false;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline_local');
        return false;
      }

      const check = verifyLedgerPayloadSerialization(payload);
      if (!check.valid) {
        setSyncStatus('error');
        setSyncError(check.error || 'Invalid ledger payload serialization');
        return false;
      }

      setSyncStatus((prev) => (prev === 'syncing' ? prev : 'syncing'));
      setSyncError(null);

      try {
        const nowIso = new Date().toISOString();
        const { data, error } = await client
          .from('greenbar_vaults')
          .upsert(
            {
              user_id: activeUser.id,
              email: activeUser.email,
              ledger_payload: {
                ...payload,
                updatedAt: nowIso,
              },
              updated_at: nowIso,
            },
            { onConflict: 'user_id' }
          )
          .select('user_id');

        assertSupabaseMutationRows(data, error, 'Vault upsert blocked or no row returned');

        lastSyncedFingerprintRef.current = JSON.stringify({
          accounts: payload.accounts,
          transactions: payload.transactions,
          budgets: payload.budgets,
          goals: payload.goals,
          holdings: payload.investments,
          rules: payload.rules,
          bills: payload.bills,
          entitlement: payload.entitlement,
          properties: payload.properties ?? [],
          subscriptions: payload.subscriptions ?? [],
          dismissedDuplicatePairs: payload.dismissedDuplicatePairs ?? [],
        });
        setLastSyncedAt(nowIso);
        setSyncStatus('synced');
        try {
          localStorage.setItem(LOCAL_VAULT_UPDATED_AT_KEY, nowIso);
        } catch {
          // ignore
        }
        if (showSuccessToast) {
          onNotifyRef.current(`Encrypted cross-device sync updated (${activeUser.email})`);
        }
        return true;
      } catch (err: unknown) {
        setSyncStatus('offline_local');
        setSyncError(
          err instanceof Error ? err.message : 'Network error during encrypted cross-device sync'
        );
        return false;
      }
    },
    []
  );

  // Pull & reconcile cloud vault on sign-in or app load (runs at most once per authenticated user ID)
  const reconcileVaultOnSignIn = useCallback(
    async (activeUser: CloudVaultUser) => {
      const client = getSupabaseClient();
      if (!client) return;
      if (reconcilingForUserRef.current === activeUser.id) return;
      reconcilingForUserRef.current = activeUser.id;

      setSyncStatus((prev) => (prev === 'syncing' ? prev : 'syncing'));
      setSyncError(null);

      try {
        const { data, error } = await client
          .from('greenbar_vaults')
          .select('ledger_payload, updated_at')
          .eq('user_id', activeUser.id)
          .single();

        // PGRST116 = no row found for this user_id yet -> initialize or push local ledger
        if (error && error.code !== 'PGRST116') {
          setSyncStatus('offline_local');
          setSyncError(error.message);
          return;
        }

        const cloudRow = data as {
          ledger_payload?: CloudVaultLedgerPayload;
          updated_at?: string;
        } | null;

        const localUpdatedAt =
          typeof window !== 'undefined'
            ? window.localStorage.getItem(LOCAL_VAULT_UPDATED_AT_KEY)
            : null;

        const currentLocal = latestPayloadRef.current;
        const localIsEmptyZeroState =
          currentLocal.accounts.length === 0 &&
          currentLocal.transactions.length === 0 &&
          currentLocal.investments.length === 0 &&
          currentLocal.goals.length === 0 &&
          (currentLocal.properties?.length ?? 0) === 0 &&
          (currentLocal.subscriptions?.length ?? 0) === 0;

        const action = resolveCloudVaultConflict({
          cloudPayload: cloudRow?.ledger_payload || null,
          cloudUpdatedAt: cloudRow?.updated_at || null,
          localIsCustomized: localIsEmptyZeroState ? false : currentLocal.isCustomizedFromDemo,
          localUpdatedAt,
        });

        if (action === 'hydrate_from_cloud' && cloudRow?.ledger_payload) {
          const cp = cloudRow.ledger_payload;
          isHydratingFromCloudRef.current = true;
          lastSyncedFingerprintRef.current = JSON.stringify({
            accounts: Array.isArray(cp.accounts) ? cp.accounts : currentLocal.accounts,
            transactions: Array.isArray(cp.transactions) ? cp.transactions : currentLocal.transactions,
            budgets: Array.isArray(cp.budgets) ? cp.budgets : currentLocal.budgets,
            goals: Array.isArray(cp.goals) ? cp.goals : currentLocal.goals,
            holdings: Array.isArray(cp.investments) ? cp.investments : currentLocal.investments,
            rules: Array.isArray(cp.rules) ? cp.rules : currentLocal.rules,
            bills: Array.isArray(cp.bills) ? cp.bills : currentLocal.bills,
            entitlement: cp.entitlement?.planTier ? cp.entitlement : currentLocal.entitlement,
            properties: Array.isArray(cp.properties) ? cp.properties : currentLocal.properties ?? [],
            subscriptions: Array.isArray(cp.subscriptions)
              ? cp.subscriptions
              : currentLocal.subscriptions ?? [],
            dismissedDuplicatePairs: Array.isArray(cp.dismissedDuplicatePairs)
              ? cp.dismissedDuplicatePairs
              : currentLocal.dismissedDuplicatePairs ?? [],
          });
          onHydrateFromCloudRef.current(cp);
          const syncedTs = cloudRow.updated_at || new Date().toISOString();
          setLastSyncedAt(syncedTs);
          setSyncStatus('synced');
          try {
            localStorage.setItem(LOCAL_VAULT_UPDATED_AT_KEY, syncedTs);
          } catch {
            // ignore
          }
          setTimeout(() => {
            isHydratingFromCloudRef.current = false;
          }, 250);
          onNotifyRef.current(`Restored encrypted cross-device sync for ${activeUser.email}`);
        } else if (!cloudRow?.ledger_payload && !currentLocal.isCustomizedFromDemo) {
          // Brand-new signed-in user with no cloud vault and uncustomized demo data:
          // initialize a clean $0.00 zero-state account once for this user ID
          const emptyPayload: CloudVaultLedgerPayload = {
            ...currentLocal,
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
            netWorthSnapshots: compute12MonthNetWorthTimeline([], [], []),
          };
          isHydratingFromCloudRef.current = true;
          lastSyncedFingerprintRef.current = JSON.stringify({
            accounts: emptyPayload.accounts,
            transactions: emptyPayload.transactions,
            budgets: emptyPayload.budgets,
            goals: emptyPayload.goals,
            holdings: emptyPayload.investments,
            rules: emptyPayload.rules,
            bills: emptyPayload.bills,
            entitlement: emptyPayload.entitlement,
            properties: emptyPayload.properties ?? [],
            subscriptions: emptyPayload.subscriptions ?? [],
            dismissedDuplicatePairs: emptyPayload.dismissedDuplicatePairs ?? [],
          });
          onHydrateFromCloudRef.current(emptyPayload);
          setTimeout(() => {
            isHydratingFromCloudRef.current = false;
          }, 250);
          await pushLedgerToCloud(activeUser, emptyPayload, true);
        } else {
          // Guest imported real statements locally before signing in -> push local ledger up
          await pushLedgerToCloud(activeUser, currentLocal, true);
        }
      } catch (err: unknown) {
        setSyncStatus('offline_local');
        setSyncError(
          err instanceof Error ? err.message : 'Unable to reach encrypted cross-device sync'
        );
      } finally {
        if (reconcilingForUserRef.current === activeUser.id) {
          reconcilingForUserRef.current = null;
        }
      }
    },
    [pushLedgerToCloud]
  );

  // Initialize Supabase client from env / localStorage / server `/api/config` and subscribe to auth state
  useEffect(() => {
    let isMounted = true;
    let authSubscription: { unsubscribe: () => void } | null = null;

    const initialSearchParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const initialAuthCode = initialSearchParams?.get('code') || null;
    const initialHash = typeof window !== 'undefined' ? window.location.hash : '';
    const hasHashTokens =
      initialHash.includes('access_token=') || initialHash.includes('refresh_token=');

    function cleanOAuthCallbackUrl() {
      if (typeof window === 'undefined') return;
      try {
        const currentParams = new URLSearchParams(window.location.search);
        let modified = false;
        if (currentParams.has('code')) {
          currentParams.delete('code');
          modified = true;
        }
        if (currentParams.has('state')) {
          currentParams.delete('state');
          modified = true;
        }
        let nextHash = window.location.hash || '';
        if (nextHash.includes('access_token=') || nextHash.includes('refresh_token=')) {
          nextHash = '';
          modified = true;
        }
        if (modified) {
          const nextSearch = currentParams.toString();
          const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${nextHash}`;
          window.history.replaceState({}, '', cleanUrl);
        }
      } catch {
        // ignore URL history errors
      }
    }

    async function setupSupabase() {
      await initSupabaseFromServerConfig();
      if (!isMounted) return;

      const cfg = getSupabaseConfigState();
      setSupabaseConfigured(cfg.isConfigured);
      setConfigSource(cfg.source);
      setSupabaseUrl(cfg.supabaseUrl);

      const client = getSupabaseClient();
      if (!client) {
        updateUserIfChanged(null);
        setSyncStatus('local_only');
        return;
      }

      // Listen for Sign-In, OAuth redirect, Magic Link, or Sign-Out events
      const { data: listener } = client.auth.onAuthStateChange(
        async (_event: string, session: Session | null) => {
          if (!isMounted) return;
          const mapped = mapSupabaseUser(session?.user ?? null);
          updateUserIfChanged(mapped);

          if (mapped) {
            cleanOAuthCallbackUrl();
            if (initialVaultPullCompletedForUserRef.current !== mapped.id) {
              initialVaultPullCompletedForUserRef.current = mapped.id;
              await reconcileVaultOnSignIn(mapped);
            }
          } else {
            initialVaultPullCompletedForUserRef.current = null;
            reconcilingForUserRef.current = null;
            setSyncStatus('ready_signed_out');
          }
        }
      );

      authSubscription = listener.subscription;

      // Check existing session or complete OAuth callback (?code= or #access_token=)
      try {
        let {
          data: { session },
        } = await client.auth.getSession();

        // Handle PKCE OAuth callback (?code=...)
        if (!session && initialAuthCode) {
          const { data: codeData, error: codeError } =
            await client.auth.exchangeCodeForSession(initialAuthCode);
          if (!codeError && codeData?.session) {
            session = codeData.session;
          }
        }

        // Handle implicit OAuth callback (#access_token=...&refresh_token=...)
        if (!session && hasHashTokens && typeof window !== 'undefined') {
          const rawHash = (window.location.hash || initialHash).replace(/^#/, '');
          const hashParams = new URLSearchParams(rawHash);
          const accessToken = hashParams.get('access_token');
          const refreshToken = hashParams.get('refresh_token');
          if (accessToken && refreshToken) {
            const { data: tokenData, error: tokenError } = await client.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (!tokenError && tokenData?.session) {
              session = tokenData.session;
            }
          }
        }

        if (!isMounted) return;

        const mapped = mapSupabaseUser(session?.user ?? null);
        updateUserIfChanged(mapped);

        if (mapped) {
          cleanOAuthCallbackUrl();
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
  }, [configVersion, reconcileVaultOnSignIn, updateUserIfChanged]);

  const activeUserId = user?.id ?? null;

  // Listen for browser online / offline events while signed in
  useEffect(() => {
    if (!activeUserId) return;
    const handleOnline = () => {
      if (userRef.current) {
        pushLedgerToCloud(userRef.current, latestPayloadRef.current, false);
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
  }, [activeUserId, pushLedgerToCloud]);

  // Debounced 800ms auto-save whenever ledger state actually changes while signed in
  useEffect(() => {
    if (!activeUserId || !supabaseConfigured) return;
    if (isHydratingFromCloudRef.current) return;
    if (initialVaultPullCompletedForUserRef.current !== activeUserId) return;
    if (lastSyncedFingerprintRef.current === ledgerDataFingerprint) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    setSyncStatus((prev) => (prev === 'syncing' ? prev : 'syncing'));
    debounceTimerRef.current = setTimeout(() => {
      if (userRef.current) {
        pushLedgerToCloud(userRef.current, latestPayloadRef.current, false);
      }
    }, 800);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [activeUserId, supabaseConfigured, ledgerDataFingerprint, pushLedgerToCloud]);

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
        redirectTo:
          import.meta.env.BASE_URL === '/' && window.location.pathname.startsWith('/greenbar')
            ? getSupabaseAuthRedirectUrl()
            : authRedirectUrl,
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
        redirectTo:
          import.meta.env.BASE_URL === '/' && window.location.pathname.startsWith('/greenbar')
            ? getSupabaseAuthRedirectUrl()
            : authRedirectUrl,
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
          emailRedirectTo:
            import.meta.env.BASE_URL === '/' && window.location.pathname.startsWith('/greenbar')
              ? getSupabaseAuthRedirectUrl()
              : authRedirectUrl,
        },
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      const needsEmailConfirmation = Boolean(data.user && !data.session);
      if (!needsEmailConfirmation) {
        onNotifyRef.current(
          `Created GreenBar account with encrypted cross-device sync for ${email.trim()}`
        );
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
          emailRedirectTo:
            import.meta.env.BASE_URL === '/' && window.location.pathname.startsWith('/greenbar')
              ? getSupabaseAuthRedirectUrl()
              : authRedirectUrl,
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
    initialVaultPullCompletedForUserRef.current = null;
    reconcilingForUserRef.current = null;
    updateUserIfChanged(null);
    setSyncStatus(supabaseConfigured ? 'ready_signed_out' : 'local_only');
    onNotifyRef.current('Signed out · Local Device Mode active');
  }, [supabaseConfigured, updateUserIfChanged]);

  const forceCloudSyncNow = useCallback(async (): Promise<boolean> => {
    if (!userRef.current) return false;
    return pushLedgerToCloud(userRef.current, latestPayloadRef.current, true);
  }, [pushLedgerToCloud]);

  const deleteCloudVault = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const client = getSupabaseClient();
    const currentUser = userRef.current;
    if (!client || !currentUser) {
      return { ok: true };
    }
    try {
      const { data: existingVault, error: lookupError } = await client
        .from('greenbar_vaults')
        .select('user_id')
        .eq('user_id', currentUser.id)
        .maybeSingle();
      if (lookupError) {
        return { ok: false, error: lookupError.message };
      }
      if (existingVault) {
        const { data, error } = await client
          .from('greenbar_vaults')
          .delete()
          .eq('user_id', currentUser.id)
          .select('user_id');
        assertSupabaseMutationRows(data, error, 'Delete blocked or vault row not found');
      }
      await client.auth.signOut();
      initialVaultPullCompletedForUserRef.current = null;
      reconcilingForUserRef.current = null;
      updateUserIfChanged(null);
      setLastSyncedAt(null);
      setSyncStatus(supabaseConfigured ? 'ready_signed_out' : 'local_only');
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to delete synced cloud data',
      };
    }
  }, [supabaseConfigured, updateUserIfChanged]);

  const connectCustomSupabase = useCallback(
    (url: string, anonKey: string): { ok: boolean; error?: string } => {
      const res = saveCustomSupabaseConfig(url, anonKey);
      if (res.ok) {
        setConfigVersion((v) => v + 1);
        onNotifyRef.current('Connected Supabase project for encrypted cross-device sync');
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
