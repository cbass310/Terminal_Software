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
  onHydrateFromCloud: (payload: CloudVaultLedgerPayload) => void;
  onNotify: (message: string) => void;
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

  const isHydratingFromCloudRef = useRef<boolean>(false);
  const initialVaultPullCompletedForUserRef = useRef<string | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Build full ledger payload including 12-month netWorthSnapshots and entitlement
  const currentLedgerPayload = useMemo<CloudVaultLedgerPayload>(() => {
    const netWorthSnapshots = compute12MonthNetWorthTimeline(accounts, transactions);
    const isCustomizedFromDemo = isLocalLedgerCustomizedFromDemo({
      accounts,
      transactions,
      holdings,
      goals,
      rules,
      entitlement,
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
    };
  }, [accounts, transactions, budgets, goals, holdings, rules, bills, entitlement]);

  const latestPayloadRef = useRef<CloudVaultLedgerPayload>(currentLedgerPayload);
  latestPayloadRef.current = currentLedgerPayload;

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
  }, [
    accounts,
    transactions,
    budgets,
    goals,
    holdings,
    rules,
    bills,
    entitlement,
    currentLedgerPayload.isCustomizedFromDemo,
  ]);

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

      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const nowIso = new Date().toISOString();
        const { error } = await client.from('greenbar_vaults').upsert(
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
        );

        if (error) {
          setSyncStatus('offline_local');
          setSyncError(error.message);
          return false;
        }

        setLastSyncedAt(nowIso);
        setSyncStatus('synced');
        try {
          localStorage.setItem(LOCAL_VAULT_UPDATED_AT_KEY, nowIso);
        } catch {
          // ignore
        }
        if (showSuccessToast) {
          onNotify(`Cloud Vault synced (${activeUser.email})`);
        }
        return true;
      } catch (err: unknown) {
        setSyncStatus('offline_local');
        setSyncError(err instanceof Error ? err.message : 'Network error during Cloud Vault sync');
        return false;
      }
    },
    [onNotify]
  );

  // Pull & reconcile cloud vault on sign-in or app load
  const reconcileVaultOnSignIn = useCallback(
    async (activeUser: CloudVaultUser) => {
      const client = getSupabaseClient();
      if (!client) return;

      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const { data, error } = await client
          .from('greenbar_vaults')
          .select('ledger_payload, updated_at')
          .eq('user_id', activeUser.id)
          .single();

        // PGRST116 = no row found for this user_id yet -> push local ledger to create their cloud vault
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

        const action = resolveCloudVaultConflict({
          cloudPayload: cloudRow?.ledger_payload || null,
          cloudUpdatedAt: cloudRow?.updated_at || null,
          localIsCustomized: latestPayloadRef.current.isCustomizedFromDemo,
          localUpdatedAt,
        });

        if (action === 'hydrate_from_cloud' && cloudRow?.ledger_payload) {
          isHydratingFromCloudRef.current = true;
          onHydrateFromCloud(cloudRow.ledger_payload);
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
          onNotify(`Restored Cloud Vault for ${activeUser.email}`);
        } else {
          // Guest imported real statements locally or no cloud vault exists yet -> push local ledger up
          await pushLedgerToCloud(activeUser, latestPayloadRef.current, true);
        }
      } catch (err: unknown) {
        setSyncStatus('offline_local');
        setSyncError(err instanceof Error ? err.message : 'Unable to reach Cloud Vault');
      }
    },
    [onHydrateFromCloud, onNotify, pushLedgerToCloud]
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
        setUser(null);
        setSyncStatus('local_only');
        return;
      }

      // Listen for Sign-In, OAuth redirect, Magic Link, or Sign-Out events
      const { data: listener } = client.auth.onAuthStateChange(
        async (_event: string, session: Session | null) => {
          if (!isMounted) return;
          const mapped = mapSupabaseUser(session?.user ?? null);
          setUser(mapped);

          if (mapped) {
            if (initialVaultPullCompletedForUserRef.current !== mapped.id) {
              initialVaultPullCompletedForUserRef.current = mapped.id;
              await reconcileVaultOnSignIn(mapped);
            }
          } else {
            initialVaultPullCompletedForUserRef.current = null;
            setSyncStatus('ready_signed_out');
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
        setUser(mapped);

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
  }, [configVersion, reconcileVaultOnSignIn]);

  // Listen for browser online / offline events while signed in
  useEffect(() => {
    if (!user) return;
    const handleOnline = () => {
      pushLedgerToCloud(user, latestPayloadRef.current, false);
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
  }, [user, pushLedgerToCloud]);

  // Debounced 800ms auto-save whenever ledger state changes while signed in
  useEffect(() => {
    if (!user || !supabaseConfigured) return;
    if (isHydratingFromCloudRef.current) return;
    if (initialVaultPullCompletedForUserRef.current !== user.id) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    setSyncStatus('syncing');
    debounceTimerRef.current = setTimeout(() => {
      pushLedgerToCloud(user, latestPayloadRef.current, false);
    }, 800);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [
    user,
    supabaseConfigured,
    accounts,
    transactions,
    budgets,
    goals,
    holdings,
    rules,
    bills,
    entitlement,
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
      onNotify(`Signed in as ${email.trim()}`);
      return { ok: true };
    },
    [onNotify]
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
        onNotify(`Created GreenBar Cloud Vault for ${email.trim()}`);
      }
      return { ok: true, needsEmailConfirmation };
    },
    [onNotify]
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
    initialVaultPullCompletedForUserRef.current = null;
    setUser(null);
    setSyncStatus(supabaseConfigured ? 'ready_signed_out' : 'local_only');
    onNotify('Signed out of Cloud Vault · Local Device Mode active');
  }, [supabaseConfigured, onNotify]);

  const forceCloudSyncNow = useCallback(async (): Promise<boolean> => {
    if (!user) return false;
    return pushLedgerToCloud(user, latestPayloadRef.current, true);
  }, [user, pushLedgerToCloud]);

  const deleteCloudVault = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const client = getSupabaseClient();
    if (!client || !user) {
      return { ok: true };
    }
    try {
      const { error } = await client.from('greenbar_vaults').delete().eq('user_id', user.id);
      if (error) {
        return { ok: false, error: error.message };
      }
      await client.auth.signOut();
      initialVaultPullCompletedForUserRef.current = null;
      setUser(null);
      setLastSyncedAt(null);
      setSyncStatus(supabaseConfigured ? 'ready_signed_out' : 'local_only');
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to delete Cloud Vault',
      };
    }
  }, [user, supabaseConfigured]);

  const connectCustomSupabase = useCallback(
    (url: string, anonKey: string): { ok: boolean; error?: string } => {
      const res = saveCustomSupabaseConfig(url, anonKey);
      if (res.ok) {
        setConfigVersion((v) => v + 1);
        onNotify('Connected Supabase project for Cloud Vault sync');
      }
      return res;
    },
    [onNotify]
  );

  const disconnectCustomSupabase = useCallback(() => {
    clearCustomSupabaseConfig();
    setConfigVersion((v) => v + 1);
    onNotify('Switched to Local Device Mode');
  }, [onNotify]);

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
