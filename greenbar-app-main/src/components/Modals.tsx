import { resolveApiUrl } from '../lib/supabase';
import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  Shield,
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Download,
  RotateCcw,
  Trash2,
  Sliders,
  Lock,
  AlertTriangle,
  Search,
  Layers,
} from 'lucide-react';
import {
  Account,
  BankSyncProvider,
  DedicatedFund,
  FinancialGoal,
  ImportTransactionRole,
  InvestmentHolding,
  MerchantRule,
  ParsedStatementItem,
  ParsedStatementMetadata,
  PartnerReferralOffer,
  PlanTier,
  StatementParseEngineMode,
  Transaction,
  UserEntitlement,
} from '../types/finance';
import {
  buildStripePaymentLinkUrl,
  detectCreditCardImportHint,
  evaluateLiveBankMarginGuardrail,
  extractAccountLast4,
  findMatchingExistingAccount,
  flipParsedImportItemsChargesAndRefunds,
  getPlanTierBadgeLabel,
  isCreditCardAccountLike,
  isDuplicateTransaction,
  launchStripeCheckout,
  MAX_LIVE_BANK_INSTITUTIONS,
  normalizeCategoryKey,
  parseRfc4180CsvRows,
  parseStatementTextDeterministically,
  resolveDefaultContributionDirection,
  resolveTransactionKind,
  setParsedImportItemRole,
} from '../utils/financeEngine';
import { SAMPLE_BROKERAGE_CSV, SAMPLE_STATEMENT_CSV } from '../utils/demoData';
import { isMobileStoreApp, MOBILE_STORE_SYNC_MESSAGE } from '../utils/platform';
import { formatCurrency } from './OverviewTab';
import { extractPdfStatementWithCoordinates } from '../utils/pdfStatementParser';
import { InstitutionLogo } from './InstitutionLogo';
import { InstitutionPickerDropdown } from './AccountAndImportModals';
import {
  resolveInstitutionDefinition,
  resolveInstitutionIdForAccount,
} from '../utils/institutions';

declare global {
  interface Window {
    Stripe?: (publishableKey: string) => {
      collectFinancialConnectionsAccounts: (options: {
        clientSecret: string;
      }) => Promise<{
        financialConnectionsSession?: {
          id?: string;
          accounts?: Array<{
            id: string;
            institution_name?: string;
            display_name?: string;
            subcategory?: string;
            last4?: string;
          }>;
        };
        error?: { message?: string };
      }>;
    };
    Plaid?: {
      create: (config: {
        token: string;
        onSuccess: (
          publicToken: string,
          metadata?: {
            institution?: { name?: string; institution_id?: string };
          }
        ) => void;
        onExit?: () => void;
      }) => { open: () => void };
    };
  }
}

export function ensureStripeJsScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (typeof window.Stripe === 'function') return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.getElementById('stripe-js-sdk') as HTMLScriptElement | null;
    if (existing) {
      if (typeof window.Stripe === 'function') {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(typeof window.Stripe === 'function'), {
        once: true,
      });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = 'stripe-js-sdk';
    script.src = 'https://js.stripe.com/v3/';
    script.async = true;
    script.onload = () => resolve(typeof window.Stripe === 'function');
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export function ensurePlaidLinkScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Plaid && typeof window.Plaid.create === 'function') return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.getElementById('plaid-link-sdk') as HTMLScriptElement | null;
    if (existing) {
      if (window.Plaid && typeof window.Plaid.create === 'function') {
        resolve(true);
        return;
      }
      existing.addEventListener(
        'load',
        () => resolve(Boolean(window.Plaid && typeof window.Plaid.create === 'function')),
        { once: true }
      );
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = 'plaid-link-sdk';
    script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
    script.async = true;
    script.onload = () =>
      resolve(Boolean(window.Plaid && typeof window.Plaid.create === 'function'));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

interface BankSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  rules: MerchantRule[];
  categories: string[];
  accounts: Account[];
  existingTransactions: Transaction[];
  entitlement: UserEntitlement;
  userEmail?: string;
  userId?: string;
  onOpenUpgradeModal: () => void;
  onOpenStatementDropModal: () => void;
  onUpdateCustomerId?: (customerId: string) => void;
  onSyncComplete: (
    newAccounts: Account[],
    newTransactions: Transaction[],
    institution: string
  ) => void;
}

export const BankSyncModal: React.FC<BankSyncModalProps> = ({
  isOpen,
  onClose,
  rules,
  categories,
  accounts,
  existingTransactions,
  entitlement,
  userEmail,
  userId,
  onOpenUpgradeModal,
  onOpenStatementDropModal,
  onUpdateCustomerId,
  onSyncComplete,
}) => {
  const [provider, setProvider] = useState<BankSyncProvider>('stripe');
  const [bankSearch, setBankSearch] = useState('');
  const [syncingBank, setSyncingBank] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    fetch(resolveApiUrl('/api/config'))
      .then((r) => r.json())
      .then((data) => {
        const defaultProvider: BankSyncProvider =
          data.defaultBankProvider === 'plaid' ? 'plaid' : 'stripe';
        setProvider(defaultProvider);
        if (data.stripeConfigured) {
          void ensureStripeJsScript();
        }
        if (data.plaidConfigured) {
          void ensurePlaidLinkScript();
        }
      })
      .catch(() => {
        setProvider('stripe');
      });
  }, [isOpen]);

  if (!isOpen) return null;

  const INSTITUTIONS = [
    {
      id: 'chase',
      name: 'Chase',
      subtitle: 'Checking, Savings & Freedom Credit Cards',
    },
    {
      id: 'bofa',
      name: 'Bank of America',
      subtitle: 'Checking, Savings & Merrill Edge Brokerage',
    },
    {
      id: 'wellsfargo',
      name: 'Wells Fargo',
      subtitle: 'Everyday Checking & Active Cash Visa',
    },
    {
      id: 'citi',
      name: 'Citibank',
      subtitle: 'Accelerate Savings & Citi Double Cash',
    },
    {
      id: 'amex',
      name: 'American Express',
      subtitle: 'Gold, Platinum & Blue Cash Everyday Cards',
    },
    {
      id: 'capitalone',
      name: 'Capital One',
      subtitle: '360 Performance Savings & Venture Rewards',
    },
  ];

  const baseGuardrail = evaluateLiveBankMarginGuardrail({
    entitlement,
    accounts,
  });
  const planBadgeLabel = getPlanTierBadgeLabel(entitlement.planTier);

  const finalizeSync = async (
    endpoint: '/api/bank/stripe/sync' | '/api/bank/plaid/exchange-and-sync',
    payload: Record<string, unknown>
  ) => {
    const response = await fetch(resolveApiUrl(endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        rules,
        activeCategories: categories,
        existingTransactionIds: existingTransactions.map((t) => t.id),
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Unable to complete bank connection');
    }
    onSyncComplete(
      data.accounts || [],
      data.transactions || [],
      data.institution || 'Linked Bank'
    );
    onClose();
  };

  const connectViaStripe = async (institutionId?: string) => {
    setErrorMsg('');
    setSyncingBank(institutionId || 'primary');
    try {
      const sessionRes = await fetch(resolveApiUrl('/api/bank/stripe/create-session'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionId,
          stripeCustomerId: entitlement.stripeCustomerId,
          email: userEmail,
          userId,
        }),
      });
      const sessionData = await sessionRes.json();

      if (sessionData.stripeCustomerId && onUpdateCustomerId) {
        onUpdateCustomerId(sessionData.stripeCustomerId);
      }

      if (
        sessionRes.ok &&
        sessionData.configured &&
        sessionData.clientSecret &&
        sessionData.publishableKey
      ) {
        const scriptReady = await ensureStripeJsScript();
        if (scriptReady && typeof window.Stripe === 'function') {
          const stripe = window.Stripe(sessionData.publishableKey);
          const result = await stripe.collectFinancialConnectionsAccounts({
            clientSecret: sessionData.clientSecret,
          });
          if (result.error) {
            throw new Error(result.error.message || 'Connection canceled');
          }
          const linkedAccounts = result.financialConnectionsSession?.accounts || [];
          if (linkedAccounts.length === 0) {
            setSyncingBank(null);
            return;
          }
          await finalizeSync('/api/bank/stripe/sync', {
            accountIds: linkedAccounts.map((a) => a.id),
            institutionId,
          });
          return;
        }
      }

      await finalizeSync('/api/bank/stripe/sync', {
        institutionId: institutionId || 'chase',
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to connect bank account');
    } finally {
      setSyncingBank(null);
    }
  };

  const connectViaPlaid = async (institutionId?: string) => {
    setErrorMsg('');
    setSyncingBank(institutionId || 'primary');
    try {
      const tokenRes = await fetch(resolveApiUrl('/api/bank/plaid/create-link-token'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ institutionId }),
      });
      const tokenData = await tokenRes.json();

      if (tokenRes.ok && tokenData.configured && tokenData.linkToken) {
        const scriptReady = await ensurePlaidLinkScript();
        if (scriptReady && window.Plaid && typeof window.Plaid.create === 'function') {
          const handler = window.Plaid.create({
            token: tokenData.linkToken,
            onSuccess: async (publicToken, metadata) => {
              try {
                await finalizeSync('/api/bank/plaid/exchange-and-sync', {
                  publicToken,
                  institutionId,
                  institutionName: metadata?.institution?.name,
                });
              } catch (err: unknown) {
                setErrorMsg(
                  err instanceof Error ? err.message : 'Unable to sync linked accounts'
                );
              } finally {
                setSyncingBank(null);
              }
            },
            onExit: () => {
              setSyncingBank(null);
            },
          });
          handler.open();
          return;
        }
      }

      await finalizeSync('/api/bank/plaid/exchange-and-sync', {
        institutionId: institutionId || 'chase',
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to connect bank account');
    } finally {
      setSyncingBank(null);
    }
  };

  const handleConnect = (institutionId?: string) => {
    setErrorMsg('');
    const candidateBank = INSTITUTIONS.find((b) => b.id === (institutionId || 'chase'));
    const check = evaluateLiveBankMarginGuardrail({
      entitlement,
      accounts,
      candidateInstitutionName: candidateBank?.name,
    });

    if (!check.hasLiveSyncEntitlement) {
      if (isMobileStoreApp()) {
        setErrorMsg(MOBILE_STORE_SYNC_MESSAGE);
        return;
      }
      onClose();
      onOpenUpgradeModal();
      return;
    }

    if (!check.canConnectInstitution && check.reason === 'max_institutions_reached') {
      setErrorMsg(
        `3-Bank Guardrail Reached: Your Live Sync Pass covers up to ${MAX_LIVE_BANK_INSTITUTIONS} connected institutions (${check.connectedInstitutions.join(
          ', '
        )}) with unlimited sub-accounts. You can still sync new sub-accounts at those ${MAX_LIVE_BANK_INSTITUTIONS} institutions or use free PDF/CSV Statement Drops for extra banks.`
      );
      return;
    }

    if (provider === 'plaid') {
      void connectViaPlaid(institutionId);
    } else {
      void connectViaStripe(institutionId);
    }
  };

  const filteredInstitutions = INSTITUTIONS.filter((inst) => {
    if (!bankSearch.trim()) return true;
    const q = bankSearch.toLowerCase();
    return (
      inst.name.toLowerCase().includes(q) || inst.subtitle.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bank-sync-modal-title"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg max-w-xl w-full p-6 space-y-4 my-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span
                data-testid="bank-modal-plan-badge"
                className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                  entitlement.planTier === 'live_sync_pass'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#00A86B] dark:text-[#10B981] border-[#00A86B]/40'
                    : entitlement.planTier === 'classic_pro'
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-[#F59E0B] border-amber-400/40'
                    : 'bg-slate-100 dark:bg-[#0B111E] text-slate-600 dark:text-slate-300 border-slate-300 dark:border-[#1E293B]'
                }`}
              >
                {planBadgeLabel}
              </span>
              {!isMobileStoreApp() && (
                <button
                  type="button"
                  data-testid="bank-modal-upgrade-manage-btn"
                  onClick={() => {
                    onClose();
                    onOpenUpgradeModal();
                  }}
                  className="text-[11px] font-bold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                >
                  Upgrade / Manage Plan →
                </button>
              )}
            </div>
            <h2
              id="bank-sync-modal-title"
              className="text-lg font-bold text-[#0F172A] dark:text-slate-100"
            >
              Link Your Bank Account · 256-Bit Encrypted Read-Only Connection
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
              <span>
                {provider === 'stripe'
                  ? 'Powered by Stripe Financial Connections · Instant read-only balance & transaction sync'
                  : 'Powered by Plaid Link · Extended institution coverage'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bank sync modal"
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Bank Margin Guardrail Counter (Live Sync Pass) OR Upgrade Unlock Prompt (Free / Classic Pro) */}
        {baseGuardrail.hasLiveSyncEntitlement ? (
          <div
            data-testid="live-bank-connections-counter"
            className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2"
          >
            <div>
              <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                {baseGuardrail.counterLabel}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {baseGuardrail.connectedInstitutions.length > 0
                  ? `Connected: ${baseGuardrail.connectedInstitutions.join(', ')} (Unlimited sub-accounts included)`
                  : 'Up to 3 connected bank institutions with unlimited sub-accounts'}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((slotIdx) => {
                const filled = slotIdx < baseGuardrail.usedInstitutionsCount;
                return (
                  <span
                    key={slotIdx}
                    className={`w-6 h-2 rounded-full transition-colors ${
                      filled
                        ? 'bg-[#00A86B] dark:bg-[#10B981]'
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        ) : isMobileStoreApp() ? (
          <div
            data-testid="bank-modal-mobile-store-notice"
            className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5"
          >
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {MOBILE_STORE_SYNC_MESSAGE}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="bank-modal-use-free-statement-drop-btn"
                onClick={() => {
                  onClose();
                  onOpenStatementDropModal();
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#00A86B] rounded-md transition-colors cursor-pointer"
              >
                Use Free PDF / CSV Statement Drop
              </button>
            </div>
          </div>
        ) : (
          <div
            data-testid="bank-modal-live-sync-upsell"
            className="p-3.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/50 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  Automated 1-Click Bank Sync Requires Live Sync Pass ($19.99 / Year)
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  Connect up to 3 financial institutions via Stripe Financial Connections &amp; Plaid
                  for 80% less than Monarch, or import unlimited PDF/CSV statements anytime.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="bank-modal-unlock-live-pass-btn"
                onClick={() => {
                  onClose();
                  onOpenUpgradeModal();
                }}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors cursor-pointer"
              >
                Unlock Live Sync Pass ($19.99/yr) →
              </button>
              <button
                type="button"
                data-testid="bank-modal-use-free-statement-drop-btn"
                onClick={() => {
                  onClose();
                  onOpenStatementDropModal();
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#00A86B] rounded-md transition-colors cursor-pointer"
              >
                Use Free PDF / CSV Statement Drop
              </button>
            </div>
          </div>
        )}

        {/* Primary 1-Click Connect Bar */}
        <div className="p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-[#00A86B]/30 dark:border-[#10B981]/30 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
              {provider === 'stripe'
                ? 'Stripe Financial Connections (Primary)'
                : 'Plaid Link (Extended Coverage)'}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              Connect checking, high-yield savings, and credit cards in seconds
            </div>
          </div>
          <button
            type="button"
            data-testid="connect-bank-1click-btn"
            disabled={Boolean(syncingBank)}
            onClick={() => handleConnect('chase')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] active:scale-[0.98] disabled:opacity-50 rounded-md transition-all cursor-pointer"
          >
            {syncingBank === 'primary'
              ? 'Connecting...'
              : 'Connect Bank Account (1-Click)'}
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={bankSearch}
            onChange={(e) => setBankSearch(e.target.value)}
            placeholder="Search banks & credit unions..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#00A86B]"
          />
        </div>

        {/* 1-Click Institution Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredInstitutions.map((bank) => {
            const isBusy = syncingBank === bank.id;
            const isAlreadyConnected = baseGuardrail.connectedInstitutions.some(
              (inst) => inst.toLowerCase() === bank.name.toLowerCase()
            );
            return (
              <button
                key={bank.id}
                type="button"
                disabled={Boolean(syncingBank)}
                onClick={() => handleConnect(bank.id)}
                className="p-3.5 text-left rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#00A86B] dark:hover:border-[#10B981] hover:bg-emerald-50/30 dark:hover:bg-[#0B111E] active:scale-[0.98] transition-all flex items-start justify-between gap-3 group cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0" />
                    <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                      {bank.name}
                    </span>
                    {isAlreadyConnected && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-[#00A86B] dark:text-[#10B981]">
                        Connected
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {bank.subtitle}
                  </div>
                  <div className="mt-2 text-xs font-semibold text-[#00A86B] dark:text-[#10B981]">
                    {isBusy
                      ? `Connecting to ${bank.name}...`
                      : isAlreadyConnected
                      ? `Refresh ${bank.name} →`
                      : `Connect ${bank.name} →`}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Subtle Provider Switcher Footer */}
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Active connection router:{' '}
            <strong className="text-[#0F172A] dark:text-slate-200">
              {provider === 'stripe' ? 'Stripe Financial Connections' : 'Plaid Link'}
            </strong>
          </span>
          <button
            type="button"
            data-testid="switch-bank-provider-btn"
            onClick={() =>
              setProvider((prev) => (prev === 'stripe' ? 'plaid' : 'stripe'))
            }
            className="text-xs font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
          >
            Bank not listed? Switch connection provider (
            {provider === 'stripe' ? 'Use Plaid' : 'Use Stripe'})
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-[#EF4444]">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};

export const AUTO_CREATE_ACCOUNT_ID = '__auto_create__';

export interface ImportNewAccountSpec {
  name: string;
  institutionId: string;
  institution: string;
  type: Account['type'];
  subtype: Account['subtype'];
  mask: string;
}

interface StatementDropModalProps {
  isOpen: boolean;
  onClose: () => void;
  rules: MerchantRule[];
  categories: string[];
  accounts: Account[];
  dedicatedFunds?: DedicatedFund[];
  goals?: FinancialGoal[];
  existingTransactions: Transaction[];
  importBatchCount?: number;
  onOpenManageImports?: () => void;
  onRenameAccount?: (accountId: string, nextName: string) => void;
  onImportTransactions: (
    items: ParsedStatementItem[],
    targetAccountId: string,
    holdings?: InvestmentHolding[],
    importContext?: {
      metadata?: ParsedStatementMetadata | null;
      fileName?: string;
      newAccountSpec?: ImportNewAccountSpec | null;
    }
  ) => void;
}

export const StatementDropModal: React.FC<StatementDropModalProps> = ({
  isOpen,
  onClose,
  rules,
  categories,
  accounts,
  dedicatedFunds = [],
  goals = [],
  existingTransactions,
  importBatchCount = 0,
  onOpenManageImports,
  onRenameAccount,
  onImportTransactions,
}) => {
  const [rawText, setRawText] = useState('');
  const [uploadedFileText, setUploadedFileText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadedRowCount, setUploadedRowCount] = useState<number>(0);
  const [fileBase64, setFileBase64] = useState('');
  const [fileMimeType, setFileMimeType] = useState('');
  const [destinationMode, setDestinationMode] = useState<'existing' | 'create'>(
    accounts.length > 0 ? 'existing' : 'create'
  );
  const [destinationManualOverride, setDestinationManualOverride] = useState(false);
  const [targetAccountId, setTargetAccountId] = useState(
    accounts[0]?.id || AUTO_CREATE_ACCOUNT_ID
  );
  const [editingExistingAccountName, setEditingExistingAccountName] = useState(false);
  const [existingRenameVal, setExistingRenameVal] = useState('');
  const [importDedicatedFundId, setImportDedicatedFundId] = useState('');
  const [newInstitutionId, setNewInstitutionId] = useState('generic_checking');
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountCategory, setNewAccountCategory] = useState<
    'checking' | 'savings' | 'credit_card' | 'investment'
  >('checking');
  const [newAccountMask, setNewAccountMask] = useState('');
  const [newAccountNameEdited, setNewAccountNameEdited] = useState(false);

  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState('');
  const [previewItems, setPreviewItems] = useState<ParsedStatementItem[]>([]);
  const [previewHoldings, setPreviewHoldings] = useState<InvestmentHolding[]>([]);
  const [ruleMatchedCount, setRuleMatchedCount] = useState(0);
  const [parserEngine, setParserEngine] = useState<StatementParseEngineMode>('Gemini Flash');
  const [statementMetadata, setStatementMetadata] = useState<ParsedStatementMetadata | null>(null);
  const [signsFlipped, setSignsFlipped] = useState(false);
  const [isCreditCardPreview, setIsCreditCardPreview] = useState(false);
  const [importMode, setImportMode] = useState<'credit_card' | 'checking_savings'>('checking_savings');
  const [importModeManualOverride, setImportModeManualOverride] = useState(false);
  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [extractedPdfLines, setExtractedPdfLines] = useState<string[]>([]);
  const [showExtractedLines, setShowExtractedLines] = useState(false);

  const selectedAccount =
    destinationMode === 'existing'
      ? accounts.find((a) => a.id === targetAccountId)
      : undefined;

  const cashAccounts = accounts.filter((a) => a.type === 'cash');
  const creditAccounts = accounts.filter((a) => a.type === 'credit');
  const investmentAccounts = accounts.filter((a) => a.type === 'investment');
  const activeDedicatedFunds = dedicatedFunds.filter((f) => !f.isArchived);

  useEffect(() => {
    if (!isOpen) return;
    setDestinationManualOverride(false);
    setImportModeManualOverride(false);
    setNewAccountNameEdited(false);
    setEditingExistingAccountName(false);
    setImportDedicatedFundId('');
    if (accounts.length === 0) {
      setDestinationMode('create');
      setTargetAccountId(AUTO_CREATE_ACCOUNT_ID);
    } else if (
      targetAccountId === AUTO_CREATE_ACCOUNT_ID ||
      !accounts.some((a) => a.id === targetAccountId)
    ) {
      setDestinationMode('existing');
      setTargetAccountId(accounts[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || importModeManualOverride) return;
    if (destinationMode === 'existing' && selectedAccount) {
      setImportMode(isCreditCardAccountLike(selectedAccount) ? 'credit_card' : 'checking_savings');
    } else if (destinationMode === 'create') {
      setImportMode(newAccountCategory === 'credit_card' ? 'credit_card' : 'checking_savings');
    }
  }, [isOpen, destinationMode, selectedAccount, newAccountCategory, importModeManualOverride]);

  if (!isOpen) return null;

  const applyAutoDestinationHint = (opts: {
    fileName?: string;
    rawSample?: string;
    accountNumber?: string;
    hasHoldings?: boolean;
    isCreditCardParsed?: boolean;
  }) => {
    if (destinationManualOverride) return;

    const hint = detectCreditCardImportHint({
      fileName: opts.fileName,
      rawText: opts.rawSample,
      accountNumber: opts.accountNumber,
      hasHoldings: opts.hasHoldings,
      isCreditCardParsed: opts.isCreditCardParsed,
    });

    const cleanFileStem = (opts.fileName || '')
      .replace(/\.(csv|pdf|txt|ofx|qfx)$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const matchedBySig = findMatchingExistingAccount(accounts, {
      name: hint.suggestedAccountName,
      type: hint.suggestedAccountType,
      mask: hint.detectedLast4,
      institutionId: hint.suggestedInstitutionId,
      importFingerprints: [
        ...(hint.suggestedInstitutionId && !hint.suggestedInstitutionId.startsWith('generic_')
          ? [`inst:${hint.suggestedInstitutionId}|type:${hint.suggestedAccountType}`]
          : []),
        ...(cleanFileStem && cleanFileStem.length >= 3
          ? [`file:${cleanFileStem.toLowerCase()}|type:${hint.suggestedAccountType}`]
          : []),
      ],
    });
    const matchedByBrandAndType =
      matchedBySig ||
      (hint.suggestedInstitutionId && !hint.suggestedInstitutionId.startsWith('generic_')
        ? accounts.find(
            (a) =>
              a.type === hint.suggestedAccountType &&
              resolveInstitutionIdForAccount(a) === hint.suggestedInstitutionId
          )
        : undefined);

    if (matchedByBrandAndType) {
      setDestinationMode('existing');
      setTargetAccountId(matchedByBrandAndType.id);
      setEditingExistingAccountName(false);
      if (!importModeManualOverride) {
        const cc = isCreditCardAccountLike(matchedByBrandAndType);
        setImportMode(cc ? 'credit_card' : 'checking_savings');
        setIsCreditCardPreview(cc);
      }
      return;
    }

    const detectedKnownBrand = Boolean(
      hint.suggestedInstitutionId && !hint.suggestedInstitutionId.startsWith('generic_')
    );
    if (accounts.length === 0 || hint.isCreditCard || detectedKnownBrand || hint.isInvestment) {
      setDestinationMode('create');
      setTargetAccountId(AUTO_CREATE_ACCOUNT_ID);
      if (hint.suggestedInstitutionId) {
        setNewInstitutionId(hint.suggestedInstitutionId);
      }
      if (!newAccountNameEdited) {
        const preferredName =
          hint.suggestedAccountName &&
          !/^imported\s+(checking|savings|credit card|brokerage)$/i.test(hint.suggestedAccountName)
            ? hint.suggestedAccountName
            : cleanFileStem && cleanFileStem.length >= 3
            ? cleanFileStem
            : hint.suggestedAccountName;
        setNewAccountName(preferredName);
      }
      setNewAccountCategory(
        hint.suggestedAccountType === 'credit'
          ? 'credit_card'
          : hint.suggestedAccountType === 'investment'
            ? 'investment'
            : hint.isSavings
              ? 'savings'
              : 'checking'
      );
      setNewAccountMask(hint.detectedLast4);
      if (!importModeManualOverride) {
        const cc = hint.suggestedAccountType === 'credit';
        setImportMode(cc ? 'credit_card' : 'checking_savings');
        setIsCreditCardPreview(cc);
      }
    }
  };

  const handleClearUploadedFile = () => {
    setUploadedFileName('');
    setUploadedFileText('');
    setUploadedRowCount(0);
    setFileBase64('');
    setFileMimeType('');
    setUploadedPdfFile(null);
    setExtractedPdfLines([]);
    setShowExtractedLines(false);
    setParseError('');
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    setUploadedFileName(file.name);
    setParseError('');
    setExtractedPdfLines([]);
    setShowExtractedLines(false);

    const lowerName = file.name.toLowerCase();
    if (
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.txt') ||
      file.type.includes('csv') ||
      file.type.includes('text')
    ) {
      setUploadedPdfFile(null);
      const reader = new FileReader();
      reader.onload = () => {
        const fileContent = String(reader.result || '');
        const rows = parseRfc4180CsvRows(fileContent);
        const dataRows = rows.length > 1 ? rows.length - 1 : rows.length;
        // Store CSV text in component state ONLY — never dump sensitive CSV contents into the paste textarea
        setUploadedFileText(fileContent);
        setUploadedRowCount(dataRows);
        setFileBase64('');
        setFileMimeType('text/csv');
        applyAutoDestinationHint({ fileName: file.name, rawSample: fileContent });
      };
      reader.readAsText(file);
    } else {
      setUploadedPdfFile(file);
      applyAutoDestinationHint({ fileName: file.name });
      const reader = new FileReader();
      reader.onload = () => {
        const resultStr = String(reader.result || '');
        const base64Part = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
        setUploadedFileText('');
        setUploadedRowCount(0);
        setFileBase64(base64Part);
        setFileMimeType(file.type || 'application/pdf');
      };
      reader.readAsDataURL(file);
    }
  };

  const enrichParsedRows = (
    rawItems: Array<{
      date: string;
      rawDescription: string;
      cleanMerchant: string;
      amount: number;
      type: 'expense' | 'income';
      category: string;
      matchedByRule?: boolean;
      isReimbursement?: boolean;
      reimbursementNote?: string;
      importRole?: ImportTransactionRole;
    }>
  ): ParsedStatementItem[] => {
    const targetAccId =
      destinationMode === 'existing' && targetAccountId && targetAccountId !== AUTO_CREATE_ACCOUNT_ID
        ? targetAccountId
        : undefined;
    const seenInBatch: Transaction[] = [];

    return rawItems.map((item, idx) => {
      const candidate = {
        date: item.date,
        amount: item.amount,
        cleanMerchant: item.cleanMerchant,
        rawDescription: item.rawDescription,
        accountId: targetAccId,
      };
      const isDupExisting = isDuplicateTransaction(candidate, existingTransactions);
      const isDupBatch = isDuplicateTransaction(candidate, seenInBatch);
      const isDup = isDupExisting || isDupBatch;

      seenInBatch.push({
        id: `batch-${idx}`,
        date: item.date,
        rawDescription: item.rawDescription,
        cleanMerchant: item.cleanMerchant,
        amount: item.amount,
        type: item.type,
        category: item.category,
        accountId: targetAccId || 'imported',
        accountName: 'Imported Statement',
      });

      const resolvedRole: ImportTransactionRole =
        item.importRole ||
        (normalizeCategoryKey(item.category) === 'transfer'
          ? 'payment'
          : item.isReimbursement
          ? 'refund'
          : item.type === 'income'
          ? 'income'
          : 'expense');

      return {
        id: `parsed-${idx}-${Date.now()}`,
        date: item.date,
        rawDescription: item.rawDescription,
        cleanMerchant: item.cleanMerchant,
        amount: item.amount,
        type: item.type,
        category: item.category,
        matchedByRule: Boolean(item.matchedByRule),
        isDuplicate: isDup,
        selected: true,
        isReimbursement: item.isReimbursement ? true : undefined,
        reimbursementNote: item.reimbursementNote,
        importRole: resolvedRole,
      };
    });
  };

  const getNewAccountTypeTuple = (): {
    type: Account['type'];
    subtype: Account['subtype'];
  } => {
    if (newAccountCategory === 'credit_card') {
      return { type: 'credit', subtype: 'credit_card' };
    }
    if (newAccountCategory === 'investment') {
      return { type: 'investment', subtype: 'brokerage' };
    }
    return {
      type: 'cash',
      subtype: newAccountCategory === 'savings' ? 'savings' : 'checking',
    };
  };

  const resolveEffectiveParseMode = (
    overrideMode?: 'credit_card' | 'checking_savings',
    accOverride?: Account | null
  ): 'auto' | 'credit_card' | 'checking_savings' => {
    if (overrideMode) return overrideMode;
    if (importModeManualOverride) return importMode;
    const acc = accOverride !== undefined ? accOverride : selectedAccount;
    if (acc) return isCreditCardAccountLike(acc) ? 'credit_card' : 'checking_savings';
    if (destinationMode === 'create') {
      return newAccountCategory === 'credit_card' ? 'credit_card' : 'auto';
    }
    return 'auto';
  };

  const applyLocalParseResult = (
    sourceText: string,
    accountOverride?: Account | null,
    modeOverride?: 'credit_card' | 'checking_savings'
  ): boolean => {
    const resolvedAcc = accountOverride !== undefined ? accountOverride : selectedAccount;
    const resolvedMode = resolveEffectiveParseMode(modeOverride, resolvedAcc);
    const { type: newAccType, subtype: newAccSubtype } = getNewAccountTypeTuple();
    const localResult = parseStatementTextDeterministically(sourceText, rules, categories, {
      importMode: resolvedMode,
      accountType: resolvedAcc?.type || (destinationMode === 'create' ? newAccType : undefined),
      accountSubtype:
        resolvedAcc?.subtype || (destinationMode === 'create' ? newAccSubtype : undefined),
      fileName: uploadedFileName || undefined,
    });
    if (localResult.transactions.length > 0 || localResult.holdings.length > 0) {
      const enriched = enrichParsedRows(localResult.transactions);
      const last4 = extractAccountLast4(localResult.metadata.accountNumber, uploadedFileName);
      const maskedAcctNum =
        localResult.metadata.accountNumber && /^\d{5,}$/.test(localResult.metadata.accountNumber.replace(/\D/g, ''))
          ? `••••${last4}`
          : last4 !== '0000'
            ? localResult.metadata.accountNumber || `••••${last4}`
            : undefined;

      setPreviewItems(enriched);
      setPreviewHoldings(localResult.holdings || []);
      setRuleMatchedCount(localResult.ruleMatchedCount);
      setParserEngine('Local Instant Engine (Zero-Latency Fallback)');
      const ccActive = Boolean(
        localResult.isCreditCardImport ||
          resolvedMode === 'credit_card' ||
          isCreditCardAccountLike(resolvedAcc) ||
          (destinationMode === 'create' && newAccountCategory === 'credit_card')
      );
      setIsCreditCardPreview(ccActive);
      if (!importModeManualOverride && !modeOverride) {
        setImportMode(ccActive ? 'credit_card' : 'checking_savings');
      }
      setSignsFlipped(false);
      setStatementMetadata({
        ...localResult.metadata,
        accountNumber: maskedAcctNum,
        accountLast4: last4 !== '0000' ? last4 : undefined,
      });
      applyAutoDestinationHint({
        fileName: uploadedFileName,
        rawSample: sourceText,
        accountNumber: localResult.metadata.accountNumber,
        hasHoldings: (localResult.holdings || []).length > 0,
        isCreditCardParsed: localResult.isCreditCardImport,
      });
      setParseError('');
      return true;
    }

    setPreviewItems([]);
    setPreviewHoldings([]);
    setParseError(
      localResult.parseErrorReason ||
        'No recognizable transactions found in statement. Check that your CSV includes Date, Description, and Amount columns.'
    );
    return false;
  };

  const handleImportModeSwitch = (nextMode: 'credit_card' | 'checking_savings') => {
    setImportMode(nextMode);
    setImportModeManualOverride(true);
    setIsCreditCardPreview(nextMode === 'credit_card');
    const activeText = uploadedFileText.trim() ? uploadedFileText : rawText;
    if (previewItems.length > 0 && activeText.trim()) {
      applyLocalParseResult(activeText, undefined, nextMode);
    }
  };

  const handleRunParse = async () => {
    const activeText = uploadedFileText.trim() ? uploadedFileText : rawText;

    if (!activeText.trim() && !fileBase64) {
      setParseError('Please drop a PDF/CSV file, paste statement text, or load a sample CSV.');
      return;
    }

    setIsParsing(true);
    setParseError('');

    const isPdfBinary = Boolean(
      fileBase64 &&
        (fileMimeType === 'application/pdf' || uploadedFileName.toLowerCase().endsWith('.pdf')) &&
        !uploadedFileText.trim()
    );

    // 1. Parse all CSV files & pasted statement text 100% locally in the browser (zero backend round-trip required)
    if (!isPdfBinary && activeText.trim()) {
      applyLocalParseResult(activeText);
      setIsParsing(false);
      return;
    }

    const effectiveMode = resolveEffectiveParseMode();

    // 2. Coordinate-based local PDF extraction via pdfjs-dist (Amex, Chase, CapOne, BofA, Wells Fargo, etc.)
    if (isPdfBinary && uploadedPdfFile) {
      const pdfResult = await extractPdfStatementWithCoordinates(uploadedPdfFile, {
        accountType: effectiveMode === 'credit_card' ? 'credit' : 'cash',
        rules,
        activeCategories: categories,
      });
      setExtractedPdfLines(pdfResult.extractedLines);

      if (pdfResult.errorKind === 'password_protected' || pdfResult.errorKind === 'scanned_image') {
        setPreviewItems([]);
        setPreviewHoldings([]);
        setParseError(pdfResult.errorMessage || 'Could not read PDF file.');
        setIsParsing(false);
        return;
      }

      if (pdfResult.transactions.length > 0) {
        const enriched = enrichParsedRows(pdfResult.transactions);
        const last4 = extractAccountLast4(undefined, uploadedFileName);
        setPreviewItems(enriched);
        setPreviewHoldings([]);
        setRuleMatchedCount(pdfResult.transactions.filter((t) => t.matchedByRule).length);
        setParserEngine('Local Instant Engine (Zero-Latency Fallback)');
        const isCc = pdfResult.detectedAccountType === 'credit' || effectiveMode === 'credit_card';
        setIsCreditCardPreview(isCc);
        if (!importModeManualOverride) {
          setImportMode(isCc ? 'credit_card' : 'checking_savings');
        }
        setSignsFlipped(false);
        setStatementMetadata({ accountLast4: last4 !== '0000' ? last4 : undefined });
        applyAutoDestinationHint({
          fileName: uploadedFileName,
          rawSample: pdfResult.extractedLines.slice(0, 60).join('\n'),
          isCreditCardParsed: pdfResult.detectedAccountType === 'credit',
        });
        setParseError('');
        setIsParsing(false);
        return;
      }

      if (pdfResult.extractedLines.length > 0) {
        setPreviewItems([]);
        setPreviewHoldings([]);
        setParseError(
          pdfResult.errorMessage ||
            'No transactions were detected in this PDF. Inspect the extracted lines below or try CSV.'
        );
        setIsParsing(false);
        return;
      }
    }

    // 3. Fallback: Binary PDF parsing via server route (with graceful fallback if offline/static)
    try {
      const response = await fetch(resolveApiUrl('/api/parse-statement'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: activeText,
          fileBase64: fileBase64 || undefined,
          mimeType: fileMimeType || undefined,
          rules,
          activeCategories: categories,
          importMode: effectiveMode,
          accountType: selectedAccount?.type,
          accountSubtype: selectedAccount?.subtype,
          fileName: uploadedFileName || undefined,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        if (activeText.trim()) {
          applyLocalParseResult(activeText);
          return;
        }
        setParseError(
          data?.error ||
            `Unable to parse PDF "${uploadedFileName || 'statement'}". Please export a CSV statement from your bank or paste statement lines.`
        );
        return;
      }

      const rawItems = (data.transactions || []) as Array<{
        date: string;
        rawDescription: string;
        cleanMerchant: string;
        amount: number;
        type: 'expense' | 'income';
        category: string;
        matchedByRule?: boolean;
        isReimbursement?: boolean;
        reimbursementNote?: string;
        importRole?: ImportTransactionRole;
      }>;
      const holdingsItems = (data.holdings || []) as InvestmentHolding[];

      if (rawItems.length === 0 && holdingsItems.length === 0) {
        if (activeText.trim()) {
          applyLocalParseResult(activeText);
          return;
        }
        setParseError(
          `No transactions were detected in "${uploadedFileName || 'statement'}". Try exporting a CSV from your bank.`
        );
        return;
      }

      const enriched = enrichParsedRows(rawItems);
      const engineMode: StatementParseEngineMode =
        data.parserEngine === 'Gemini Flash' || data.usedGemini
          ? 'Gemini Flash'
          : 'Local Instant Engine (Zero-Latency Fallback)';

      setPreviewItems(enriched);
      setPreviewHoldings(holdingsItems);
      setRuleMatchedCount(data.ruleMatchedCount || 0);
      setParserEngine(engineMode);
      const ccActive = Boolean(
        data.isCreditCardImport ||
          effectiveMode === 'credit_card' ||
          isCreditCardAccountLike(selectedAccount)
      );
      setIsCreditCardPreview(ccActive);
      if (!importModeManualOverride) {
        setImportMode(ccActive ? 'credit_card' : 'checking_savings');
      }
      setSignsFlipped(false);
      setStatementMetadata(data.metadata || null);
      applyAutoDestinationHint({
        fileName: uploadedFileName,
        rawSample: activeText,
        accountNumber: data.metadata?.accountNumber,
        hasHoldings: holdingsItems.length > 0,
        isCreditCardParsed: Boolean(data.isCreditCardImport),
      });
    } catch {
      if (activeText.trim()) {
        applyLocalParseResult(activeText);
      } else {
        setParseError(
          `Unable to reach PDF parser for "${uploadedFileName || 'file'}". Please upload a bank CSV file or paste statement lines.`
        );
      }
    } finally {
      setIsParsing(false);
    }
  };

  const selectedCount = previewItems.filter((i) => i.selected).length;

  const buildNewAccountSpec = (): ImportNewAccountSpec | null => {
    if (destinationMode !== 'create') return null;
    const instDef = resolveInstitutionDefinition(newInstitutionId);
    const { type, subtype } = getNewAccountTypeTuple();
    const cleanMask = newAccountMask.replace(/\D/g, '').slice(-4);
    const safeMask = cleanMask.length === 4 ? cleanMask : '0000';
    const typeLabel =
      newAccountCategory === 'credit_card'
        ? 'Credit Card'
        : newAccountCategory === 'investment'
          ? 'Brokerage'
          : newAccountCategory === 'savings'
            ? 'Savings'
            : 'Checking';
    const defaultName =
      instDef.category !== 'generic'
        ? `${instDef.shortName} ${typeLabel}${cleanMask.length === 4 ? ` ••${cleanMask}` : ''}`
        : `Imported ${typeLabel}${cleanMask.length === 4 ? ` ••${cleanMask}` : ''}`;

    return {
      name: newAccountName.trim() || defaultName,
      institutionId: instDef.id,
      institution: instDef.category === 'generic' ? typeLabel : instDef.name,
      type,
      subtype,
      mask: safeMask,
    };
  };

  const handleConfirmImport = () => {
    const selected = previewItems
      .filter((i) => i.selected)
      .map((i) => ({
        ...i,
        dedicatedFundId: i.dedicatedFundId || importDedicatedFundId || undefined,
      }));
    if (selected.length === 0 && previewHoldings.length === 0) return;
    const newAccountSpec = buildNewAccountSpec();
    onImportTransactions(
      selected,
      destinationMode === 'existing'
        ? targetAccountId || accounts[0]?.id || AUTO_CREATE_ACCOUNT_ID
        : AUTO_CREATE_ACCOUNT_ID,
      previewHoldings,
      {
        metadata: statementMetadata,
        fileName: uploadedFileName,
        newAccountSpec,
      }
    );
    setPreviewItems([]);
    setPreviewHoldings([]);
    setRawText('');
    setUploadedFileText('');
    setUploadedFileName('');
    setUploadedRowCount(0);
    setFileBase64('');
    setImportDedicatedFundId('');
    onClose();
  };

  const hasUploadedFile = Boolean(uploadedFileName && (uploadedFileText || fileBase64));

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="statement-drop-modal-title"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg max-w-3xl w-full p-5 sm:p-6 space-y-5 my-8">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="statement-drop-modal-title"
              className="text-lg font-bold text-[#0F172A] dark:text-slate-100"
            >
              Import Monthly Statement (PDF or CSV)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Upload your bank, credit card, or brokerage statement to extract transactions &amp; holdings
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenManageImports && (
              <button
                type="button"
                data-testid="statement-modal-manage-imports-btn"
                onClick={onOpenManageImports}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#00A86B] rounded-md cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#00A86B]" />
                <span>Manage Imports{importBatchCount > 0 ? ` (${importBatchCount})` : ''}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close statement drop modal"
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Upload Zone + Target Account Selector */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5 flex flex-col justify-between space-y-3">
            {hasUploadedFile ? (
              <div
                data-testid="uploaded-file-masked-card"
                className="border-2 border-[#00A86B] dark:border-[#10B981] bg-emerald-50/50 dark:bg-emerald-950/20 rounded-lg p-5 text-center flex flex-col items-center justify-center flex-1 space-y-2"
              >
                <CheckCircle2 className="w-6 h-6 text-[#00A86B] dark:text-[#10B981]" />
                <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100 break-all">
                  {uploadedFileName}
                </span>
                <span className="text-[11px] font-medium text-[#00A86B] dark:text-[#10B981]">
                  {uploadedFileText
                    ? `${uploadedRowCount} ${uploadedRowCount === 1 ? 'row' : 'rows'} ready to parse · Raw CSV masked`
                    : 'PDF file loaded · Ready to parse'}
                </span>
                <button
                  type="button"
                  data-testid="clear-uploaded-file-btn"
                  onClick={handleClearUploadedFile}
                  className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] hover:border-red-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove file</span>
                </button>
              </div>
            ) : (
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileChange(e.dataTransfer.files?.[0]);
                }}
                className="border-2 border-dashed border-slate-300 dark:border-[#1E293B] hover:border-[#00A86B] dark:hover:border-[#10B981] rounded-lg p-5 text-center cursor-pointer transition-colors flex flex-col items-center justify-center flex-1"
              >
                <Upload className="w-6 h-6 text-[#00A86B] dark:text-[#10B981] mb-2" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Drop .PDF or .CSV statement here, or click to browse
                </span>
                <span className="text-xs text-slate-400 mt-1">
                  Supports Chase, Amex, Wells Fargo, Vanguard, Fidelity, Schwab PDFs &amp; CSVs
                </span>
                <input
                  type="file"
                  data-testid="statement-file-input"
                  accept=".csv,.pdf,.txt"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            )}

            {/* Explicit Destination Account Picker */}
            <div className="p-3 rounded-lg bg-slate-50/90 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Destination Account
                </span>
                <div className="inline-flex rounded-md bg-slate-200/70 dark:bg-[#111A2E] p-0.5 text-[11px]">
                  <button
                    type="button"
                    data-testid="dest-mode-existing-btn"
                    disabled={accounts.length === 0}
                    onClick={() => {
                      setDestinationManualOverride(true);
                      setDestinationMode('existing');
                      if (!targetAccountId || targetAccountId === AUTO_CREATE_ACCOUNT_ID) {
                        setTargetAccountId(accounts[0]?.id || AUTO_CREATE_ACCOUNT_ID);
                      }
                    }}
                    className={`px-2 py-1 rounded font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                      destinationMode === 'existing'
                        ? 'bg-white dark:bg-[#1E293B] text-[#00A86B] dark:text-[#10B981] shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Existing Account
                  </button>
                  <button
                    type="button"
                    data-testid="dest-mode-create-btn"
                    onClick={() => {
                      setDestinationManualOverride(true);
                      setDestinationMode('create');
                      setTargetAccountId(AUTO_CREATE_ACCOUNT_ID);
                    }}
                    className={`px-2 py-1 rounded font-semibold transition-colors cursor-pointer ${
                      destinationMode === 'create'
                        ? 'bg-white dark:bg-[#1E293B] text-[#00A86B] dark:text-[#10B981] shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    + Create New
                  </button>
                </div>
              </div>

              {destinationMode === 'existing' && accounts.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <InstitutionLogo
                      institutionId={selectedAccount?.institutionId}
                      institutionName={selectedAccount?.institution}
                      accountName={selectedAccount?.name}
                      accountType={selectedAccount?.type}
                      accountSubtype={selectedAccount?.subtype}
                      size={26}
                    />
                    <select
                      data-testid="statement-target-account-select"
                      value={targetAccountId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setDestinationManualOverride(true);
                        setTargetAccountId(nextId);
                        setEditingExistingAccountName(false);
                        setImportModeManualOverride(false);
                        const nextAcc = accounts.find((a) => a.id === nextId) || null;
                        const nextMode: 'credit_card' | 'checking_savings' =
                          nextAcc && isCreditCardAccountLike(nextAcc)
                            ? 'credit_card'
                            : 'checking_savings';
                        if (nextAcc) {
                          setImportMode(nextMode);
                          setIsCreditCardPreview(nextMode === 'credit_card');
                        }
                        const activeText = uploadedFileText.trim() ? uploadedFileText : rawText;
                        if (previewItems.length > 0 && activeText.trim()) {
                          applyLocalParseResult(activeText, nextAcc, nextAcc ? nextMode : undefined);
                        }
                      }}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                    >
                      {cashAccounts.length > 0 && (
                        <optgroup label="Cash (Checking / Savings)">
                          {cashAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({acc.institution})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {creditAccounts.length > 0 && (
                        <optgroup label="Credit Cards">
                          {creditAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({acc.institution})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {investmentAccounts.length > 0 && (
                        <optgroup label="Investments">
                          {investmentAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({acc.institution})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    {onRenameAccount && selectedAccount && (
                      <button
                        type="button"
                        data-testid="statement-rename-existing-account-btn"
                        onClick={() => {
                          setExistingRenameVal(selectedAccount.name);
                          setEditingExistingAccountName((prev) => !prev);
                        }}
                        className="px-2 py-1.5 text-[11px] font-semibold rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111A2E] text-slate-700 dark:text-slate-200 hover:border-[#00A86B] shrink-0 cursor-pointer"
                      >
                        Rename
                      </button>
                    )}
                  </div>
                  {editingExistingAccountName && selectedAccount && onRenameAccount && (
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <input
                        type="text"
                        data-testid="statement-existing-account-rename-input"
                        value={existingRenameVal}
                        onChange={(e) => setExistingRenameVal(e.target.value)}
                        placeholder="Account Name"
                        className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-white dark:bg-[#111A2E] border border-[#00A86B] rounded text-[#0F172A] dark:text-slate-100"
                      />
                      <button
                        type="button"
                        data-testid="statement-existing-account-rename-save"
                        onClick={() => {
                          const trimmed = existingRenameVal.trim();
                          if (trimmed) {
                            onRenameAccount(selectedAccount.id, trimmed);
                          }
                          setEditingExistingAccountName(false);
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#00A86B] rounded cursor-pointer shrink-0"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2" data-testid="create-new-import-account-panel">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Institution
                    </label>
                    <InstitutionPickerDropdown
                      value={newInstitutionId}
                      onChange={(instId) => {
                        setDestinationManualOverride(true);
                        setNewInstitutionId(instId);
                        const instDef = resolveInstitutionDefinition(instId);
                        if (instDef.defaultAccountType === 'credit') {
                          setNewAccountCategory('credit_card');
                          setImportMode('credit_card');
                        } else if (instDef.defaultAccountType === 'investment') {
                          setNewAccountCategory('investment');
                          setImportMode('checking_savings');
                        } else if (instDef.defaultSubtype === 'savings') {
                          setNewAccountCategory('savings');
                          setImportMode('checking_savings');
                        }
                        if (!newAccountNameEdited && instDef.category !== 'generic') {
                          const label =
                            instDef.defaultAccountType === 'credit'
                              ? 'Credit Card'
                              : instDef.defaultAccountType === 'investment'
                                ? 'Brokerage'
                                : instDef.defaultSubtype === 'savings'
                                  ? 'Savings'
                                  : 'Checking';
                          setNewAccountName(
                            `${instDef.shortName} ${label}${newAccountMask ? ` ••${newAccountMask}` : ''}`
                          );
                        }
                      }}
                      accountTypeHint={getNewAccountTypeTuple().type}
                      accountSubtypeHint={getNewAccountTypeTuple().subtype}
                      testId="import-new-institution-picker"
                      compact
                    />
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Account Name
                      </label>
                      <input
                        type="text"
                        data-testid="import-new-account-name-input"
                        value={newAccountName}
                        onChange={(e) => {
                          setDestinationManualOverride(true);
                          setNewAccountNameEdited(true);
                          setNewAccountName(e.target.value);
                        }}
                        placeholder="e.g. Amex Gold"
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Last 4 (opt.)
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        data-testid="import-new-account-mask-input"
                        value={newAccountMask}
                        onChange={(e) =>
                          setNewAccountMask(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="1234"
                        className="w-full px-2 py-1.5 text-xs font-mono bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Account Type
                    </label>
                    <select
                      data-testid="import-new-account-type-select"
                      value={newAccountCategory}
                      onChange={(e) => {
                        const nextCat = e.target.value as
                          | 'checking'
                          | 'savings'
                          | 'credit_card'
                          | 'investment';
                        setDestinationManualOverride(true);
                        setNewAccountCategory(nextCat);
                        const nextMode = nextCat === 'credit_card' ? 'credit_card' : 'checking_savings';
                        setImportMode(nextMode);
                        setIsCreditCardPreview(nextCat === 'credit_card');
                        const activeText = uploadedFileText.trim() ? uploadedFileText : rawText;
                        if (previewItems.length > 0 && activeText.trim()) {
                          applyLocalParseResult(activeText, null, nextMode);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                    >
                      <option value="checking">Checking</option>
                      <option value="savings">Savings</option>
                      <option value="credit_card">Credit Card (Debt / Liability)</option>
                      <option value="investment">Investment / Brokerage</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Import Mode
              </span>
              <div
                data-testid="statement-import-mode-selector"
                className="grid grid-cols-2 gap-1 p-1 rounded-md bg-slate-100 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B]"
              >
                <button
                  type="button"
                  data-testid="import-mode-credit-card-btn"
                  onClick={() => handleImportModeSwitch('credit_card')}
                  className={`py-1.5 px-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    importMode === 'credit_card'
                      ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Credit Card
                </button>
                <button
                  type="button"
                  data-testid="import-mode-checking-savings-btn"
                  onClick={() => handleImportModeSwitch('checking_savings')}
                  className={`py-1.5 px-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    importMode === 'checking_savings'
                      ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Checking / Savings
                </button>
              </div>
              {importMode === 'credit_card' && (
                <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                  Credit Card mode: charges add to card debt; refunds &amp; payments reduce debt.
                </p>
              )}
            </div>
          </div>

          <div className="md:col-span-7 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Or Paste Statement / CSV Lines
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    handleClearUploadedFile();
                    setRawText(SAMPLE_STATEMENT_CSV);
                  }}
                  className="text-xs font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                >
                  Load Sample Bank CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleClearUploadedFile();
                    setRawText(SAMPLE_BROKERAGE_CSV);
                    if (accounts.some((a) => a.id === 'acc-invest-vanguard')) {
                      setTargetAccountId('acc-invest-vanguard');
                    }
                  }}
                  className="text-xs font-semibold text-[#F59E0B] hover:underline cursor-pointer"
                >
                  Load Sample Brokerage CSV
                </button>
              </div>
            </div>
            <textarea
              data-testid="statement-paste-textarea"
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Date,Description,Amount\n2026-12-06,Coffee Shop,6.50\n2026-12-05,Grocery Market,84.20`}
              className="w-full p-3 text-xs font-mono bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            />
            <button
              type="button"
              data-testid="parse-statement-btn"
              disabled={isParsing}
              onClick={handleRunParse}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] disabled:opacity-50 rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              {isParsing
                ? 'Analyzing Statement...'
                : 'Parse Statement & Detect Duplicates'}
            </button>
          </div>
        </div>

        {parseError && (
          <div
            data-testid="statement-parse-error"
            className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-[#EF4444] space-y-2"
          >
            <div>{parseError}</div>
            {extractedPdfLines.length > 0 && (
              <div>
                <button
                  type="button"
                  data-testid="toggle-extracted-pdf-lines-btn"
                  onClick={() => setShowExtractedLines((prev) => !prev)}
                  className="font-semibold underline hover:opacity-80 cursor-pointer"
                >
                  {showExtractedLines
                    ? 'Hide Extracted PDF Lines'
                    : `View Extracted PDF Lines (${Math.min(40, extractedPdfLines.length)} of ${extractedPdfLines.length})`}
                </button>
                {showExtractedLines && (
                  <pre
                    data-testid="extracted-pdf-lines-preview"
                    className="mt-2 p-2.5 max-h-48 overflow-auto rounded bg-white/80 dark:bg-[#0B111E] border border-red-200/70 dark:border-red-900/60 text-[10px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words"
                  >
                    {extractedPdfLines.slice(0, 40).join('\n')}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}

        {/* Parsed Brokerage Holdings Preview */}
        {previewHoldings.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#00A86B] dark:text-[#10B981] flex items-center gap-1.5">
                <Layers className="w-4 h-4" />
                Detected {previewHoldings.length} Brokerage Holdings for Investments Tab
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto border border-[#E2E8F0] dark:border-[#1E293B] rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-2 px-3">Ticker</th>
                    <th className="py-2 px-3">Asset Name</th>
                    <th className="py-2 px-3">Asset Class</th>
                    <th className="py-2 px-3 text-right">Shares</th>
                    <th className="py-2 px-3 text-right">Cost Basis</th>
                    <th className="py-2 px-3 text-right">Market Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {previewHoldings.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2 px-3 font-mono font-bold text-[#00A86B]">
                        {h.ticker}
                      </td>
                      <td className="py-2 px-3 font-medium">{h.name}</td>
                      <td className="py-2 px-3 text-slate-500">{h.assetClass}</td>
                      <td className="py-2 px-3 text-right font-mono">{h.shares}</td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatCurrency(h.costBasis)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold">
                        {formatCurrency(Number((h.shares * h.currentPrice).toFixed(2)))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {previewItems.length === 0 && (
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors cursor-pointer"
                >
                  Confirm &amp; Import {previewHoldings.length} Holdings
                </button>
              </div>
            )}
          </div>
        )}

        {/* Parsed Transactions Preview Table */}
        {previewItems.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Parsed {previewItems.length} transactions ·{' '}
                  <span className="text-[#00A86B] dark:text-[#10B981]">
                    {ruleMatchedCount} auto-categorized by your rules
                  </span>
                </span>
                <span
                  data-testid="statement-parser-engine-badge"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded font-semibold border ${
                    parserEngine === 'Gemini Flash'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981] border-emerald-200 dark:border-emerald-800/60'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-[#F59E0B] border-amber-200 dark:border-amber-800/60'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{parserEngine === 'Gemini Flash' ? 'Smart PDF Parser' : 'Instant Statement Parser'}</span>
                </span>
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                {previewItems.filter((i) => i.isDuplicate).length > 0
                  ? `${previewItems.filter((i) => i.isDuplicate).length} potential duplicate(s) flagged — Review & Merge in Transactions`
                  : 'Scanned for duplicates (±1 day + Amount + Merchant)'}
              </div>
            </div>

            {/* Destination Account Verification Banner */}
            {(() => {
              const previewAccSpec =
                destinationMode === 'existing' && selectedAccount
                  ? {
                      name: selectedAccount.name,
                      institutionId: selectedAccount.institutionId,
                      institution: selectedAccount.institution,
                      type: selectedAccount.type,
                      subtype: selectedAccount.subtype,
                      isNew: false,
                    }
                  : (() => {
                      const spec = buildNewAccountSpec();
                      return spec
                        ? {
                            name: spec.name,
                            institutionId: spec.institutionId,
                            institution: spec.institution,
                            type: spec.type,
                            subtype: spec.subtype,
                            isNew: true,
                          }
                        : null;
                    })();
              if (!previewAccSpec) return null;
              return (
                <div
                  data-testid="import-preview-destination-banner"
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/60 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <InstitutionLogo
                      institutionId={previewAccSpec.institutionId}
                      institutionName={previewAccSpec.institution}
                      accountName={previewAccSpec.name}
                      accountType={previewAccSpec.type}
                      accountSubtype={previewAccSpec.subtype}
                      size={22}
                    />
                    <span className="text-slate-600 dark:text-slate-300">Importing into:</span>
                    <span className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
                      {previewAccSpec.name}
                    </span>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-white dark:bg-[#111A2E] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#1E293B]">
                      {previewAccSpec.type === 'credit'
                        ? 'Credit Card (Debt)'
                        : previewAccSpec.type === 'investment'
                          ? 'Investment'
                          : previewAccSpec.subtype === 'savings'
                            ? 'Savings'
                            : 'Checking'}
                    </span>
                    {previewAccSpec.isNew && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#00A86B] text-white">
                        New Account
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Credit Card / Import Role Summary Bar + One-Click Flip Charges <-> Refunds Button */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400 border border-red-200 dark:border-red-900/60">
                  {previewItems.filter((i) => (i.importRole || (i.type === 'expense' ? 'expense' : 'income')) === 'expense').length}{' '}
                  Expense
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#00A86B] dark:bg-emerald-950/50 dark:text-[#10B981] border border-emerald-200 dark:border-emerald-800/60">
                  {previewItems.filter((i) => i.importRole === 'refund' || i.isReimbursement).length}{' '}
                  Refund / Credit
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                  {
                    previewItems.filter((i) => {
                      const k = resolveTransactionKind(i as unknown as Transaction);
                      return k === 'cc_payment';
                    }).length
                  }{' '}
                  CC Payment
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60">
                  {
                    previewItems.filter((i) => {
                      const k = resolveTransactionKind(i as unknown as Transaction);
                      return k === 'transfer_in' || k === 'transfer_out';
                    }).length
                  }{' '}
                  Transfer
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeDedicatedFunds.length > 0 && (
                  <select
                    aria-label="Dedicated Fund (Optional)"
                    data-testid="import-preview-dedicated-fund-select"
                    value={importDedicatedFundId}
                    onChange={(e) => setImportDedicatedFundId(e.target.value)}
                    className="px-2 py-1 text-xs bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-slate-100"
                  >
                    <option value="">Dedicated Fund: None</option>
                    {activeDedicatedFunds.map((f) => (
                      <option key={f.id} value={f.id}>
                        Fund: {f.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  data-testid="flip-charges-refunds-btn"
                  onClick={() => {
                    setPreviewItems((prev) => flipParsedImportItemsChargesAndRefunds(prev, categories));
                    setSignsFlipped((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                    signsFlipped
                      ? 'bg-[#00A86B] text-white border-[#00A86B]'
                      : isCreditCardPreview
                      ? 'bg-white dark:bg-[#111A2E] text-[#0F172A] dark:text-slate-100 border-[#00A86B]/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      : 'bg-white dark:bg-[#111A2E] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-[#00A86B]'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {signsFlipped ? 'Signs Flipped (Undo)' : 'Flip Charges ↔ Refunds'}
                  </span>
                </button>
              </div>
            </div>

            {statementMetadata &&
              (typeof statementMetadata.beginningBalance === 'number' ||
                typeof statementMetadata.endingBalance === 'number' ||
                Boolean(statementMetadata.statementPeriod) ||
                Boolean(statementMetadata.accountNumber)) && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-md bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] text-[11px]">
                  {statementMetadata.accountNumber && (
                    <div>
                      <span className="text-slate-400 block">Account Number</span>
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-slate-100">
                        {statementMetadata.accountNumber}
                      </span>
                    </div>
                  )}
                  {statementMetadata.statementPeriod && (
                    <div>
                      <span className="text-slate-400 block">Statement Period</span>
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-slate-100">
                        {statementMetadata.statementPeriod}
                      </span>
                    </div>
                  )}
                  {typeof statementMetadata.beginningBalance === 'number' && (
                    <div>
                      <span className="text-slate-400 block">Beginning Balance</span>
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-slate-100">
                        {formatCurrency(statementMetadata.beginningBalance)}
                      </span>
                    </div>
                  )}
                  {typeof statementMetadata.endingBalance === 'number' && (
                    <div>
                      <span className="text-slate-400 block">Ending Balance</span>
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-slate-100">
                        {formatCurrency(statementMetadata.endingBalance)}
                      </span>
                    </div>
                  )}
                </div>
              )}

            <div className="max-h-64 overflow-y-auto overflow-x-auto border border-[#E2E8F0] dark:border-[#1E293B] rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-2 px-2.5 w-8">Import</th>
                    <th className="py-2 px-2.5">Date</th>
                    <th className="py-2 px-2.5">Merchant</th>
                    <th className="py-2 px-2.5">Type</th>
                    <th className="py-2 px-2.5">Category</th>
                    <th className="py-2 px-2.5 text-right">Amount</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {previewItems.map((item, idx) => {
                    const resolvedKind = resolveTransactionKind(item as unknown as Transaction);
                    const rowRole: ImportTransactionRole =
                      resolvedKind === 'cc_payment'
                        ? 'cc_payment'
                        : resolvedKind === 'transfer_in'
                        ? 'transfer_in'
                        : resolvedKind === 'transfer_out'
                        ? 'transfer_out'
                        : resolvedKind === 'refund'
                        ? 'refund'
                        : resolvedKind === 'income'
                        ? 'income'
                        : 'expense';

                    const roleSelectClass =
                      rowRole === 'refund' || rowRole === 'income'
                        ? 'bg-emerald-50 text-[#00A86B] border-emerald-200 dark:bg-emerald-950/60 dark:text-[#10B981] dark:border-emerald-800'
                        : rowRole === 'cc_payment'
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                        : rowRole === 'transfer_in'
                        ? 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800'
                        : rowRole === 'transfer_out'
                        ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                        : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-400 dark:border-red-900/60';

                    return (
                      <tr
                        key={item.id}
                        className={
                          item.isDuplicate
                            ? 'bg-amber-50/70 dark:bg-amber-950/30'
                            : ''
                        }
                      >
                        <td className="py-2 px-2.5">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(e) => {
                              const next = [...previewItems];
                              next[idx] = { ...item, selected: e.target.checked };
                              setPreviewItems(next);
                            }}
                            className="rounded border-slate-300 text-[#00A86B]"
                          />
                        </td>
                        <td className="py-2 px-2.5 tabular-nums whitespace-nowrap">{item.date}</td>
                        <td className="py-2 px-2.5 font-medium text-[#0F172A] dark:text-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span>{item.cleanMerchant}</span>
                            {item.isDuplicate && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-[#F59E0B] border border-amber-300 dark:border-amber-700/60">
                                Duplicate?
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono truncate max-w-[180px]">
                            {item.rawDescription}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <select
                            data-testid={`import-row-role-select-${idx}`}
                            aria-label={`Transaction type for ${item.cleanMerchant}`}
                            value={rowRole}
                            onChange={(e) => {
                              const nextRole = e.target.value as ImportTransactionRole;
                              setPreviewItems((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? setParsedImportItemRole(it, nextRole, categories) : it
                                )
                              );
                            }}
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer focus:outline-none ${roleSelectClass}`}
                          >
                            <option value="expense">Expense</option>
                            <option value="refund">Refund / Credit</option>
                            <option value="income">Income</option>
                            <option value="cc_payment">CC Payment</option>
                            <option value="transfer_in">Transfer In</option>
                            <option value="transfer_out">Transfer Out</option>
                          </select>
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <div>{item.category}</div>
                          {(rowRole === 'transfer_in' || rowRole === 'transfer_out') &&
                            (goals.length > 0 || accounts.some((a) => a.type === 'investment')) && (
                              <div className="mt-1 flex items-center gap-1">
                                <select
                                  aria-label={`Link transfer ${item.cleanMerchant} to Goal or Investment`}
                                  data-testid={`import-row-contribution-target-${idx}`}
                                  value={
                                    item.contributionTargetType && item.contributionTargetId
                                      ? `${item.contributionTargetType}:${item.contributionTargetId}`
                                      : ''
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const destAcc =
                                      destinationMode === 'existing'
                                        ? accounts.find((a) => a.id === targetAccountId)
                                        : ({
                                            type: getNewAccountTypeTuple().type,
                                            subtype: getNewAccountTypeTuple().subtype,
                                          } as Pick<Account, 'type' | 'subtype'>);
                                    const defaultDir = resolveDefaultContributionDirection(
                                      destAcc,
                                      rowRole
                                    );
                                    setPreviewItems((prev) =>
                                      prev.map((it, i) => {
                                        if (i !== idx) return it;
                                        if (!val) {
                                          return {
                                            ...it,
                                            contributionTargetType: undefined,
                                            contributionTargetId: undefined,
                                            contributionDirection: undefined,
                                          };
                                        }
                                        const [tType, tId] = val.split(':') as [
                                          'goal' | 'investment',
                                          string,
                                        ];
                                        return {
                                          ...it,
                                          contributionTargetType: tType,
                                          contributionTargetId: tId,
                                          contributionDirection:
                                            it.contributionDirection || defaultDir,
                                        };
                                      })
                                    );
                                  }}
                                  className="px-1.5 py-0.5 text-[10px] bg-white dark:bg-[#0B111E] border border-slate-300 dark:border-[#1E293B] rounded text-slate-800 dark:text-slate-100 max-w-[130px]"
                                >
                                  <option value="">Link Goal / Inv...</option>
                                  {goals.length > 0 && (
                                    <optgroup label="Savings Goals">
                                      {goals.map((g) => (
                                        <option key={g.id} value={`goal:${g.id}`}>
                                          {g.name}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  {accounts.some((a) => a.type === 'investment') && (
                                    <optgroup label="Investment Accounts">
                                      {accounts
                                        .filter((a) => a.type === 'investment')
                                        .map((a) => (
                                          <option key={a.id} value={`investment:${a.id}`}>
                                            {a.name}
                                          </option>
                                        ))}
                                    </optgroup>
                                  )}
                                </select>
                                {item.contributionTargetId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewItems((prev) =>
                                        prev.map((it, i) =>
                                          i === idx
                                            ? {
                                                ...it,
                                                contributionDirection:
                                                  it.contributionDirection === 'withdrawal'
                                                    ? 'contribution'
                                                    : 'withdrawal',
                                              }
                                            : it
                                        )
                                      );
                                    }}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                      item.contributionDirection === 'withdrawal'
                                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                        : 'bg-emerald-100 text-[#00A86B] dark:bg-emerald-950/60 dark:text-[#10B981]'
                                    }`}
                                  >
                                    {item.contributionDirection === 'withdrawal'
                                      ? '− W/D'
                                      : '+ Contrib'}
                                  </button>
                                )}
                              </div>
                            )}
                        </td>
                        <td
                          className={`py-2 px-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                            rowRole === 'refund' || rowRole === 'income'
                              ? 'text-[#00A86B] dark:text-[#10B981]'
                              : rowRole === 'cc_payment'
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : rowRole === 'transfer_in'
                              ? 'text-teal-600 dark:text-teal-400'
                              : rowRole === 'transfer_out'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {rowRole === 'refund' || rowRole === 'income' || rowRole === 'transfer_in'
                            ? '+'
                            : rowRole === 'cc_payment'
                            ? item.type === 'expense'
                              ? '-'
                              : ''
                            : '-'}
                          {formatCurrency(item.amount)}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          {item.isDuplicate ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-[#F59E0B] font-semibold">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Duplicate?
                            </span>
                          ) : item.matchedByRule ? (
                            <span className="inline-flex items-center gap-1 text-[#00A86B] dark:text-[#10B981] font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Auto-Rule
                            </span>
                          ) : (
                            <span className="text-slate-600 dark:text-slate-300">Ready</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedCount === 0 && previewHoldings.length === 0}
                onClick={handleConfirmImport}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
              >
                Confirm &amp; Import {selectedCount} Transactions
                {previewHoldings.length > 0 ? ` + ${previewHoldings.length} Holdings` : ''}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  rules: MerchantRule[];
  onDeleteRule: (ruleId: string) => void;
  onResetToDemo: () => void;
  onExportJson: () => void;
  referralOffers: PartnerReferralOffer[];
  onUpdateReferralOfferUrl: (offerId: string, newUrl: string) => void;
  onResetReferralOffers: () => void;
  onOpenComplianceModal: () => void;
  initialOpenReferralDrawer?: boolean;
  showQASmokeDetector: boolean;
  onToggleQASmokeDetector: () => void;
  supabaseConfigured?: boolean;
  supabaseUrl?: string;
  onConnectCustomSupabase?: (url: string, anonKey: string) => { ok: boolean; error?: string };
  onDisconnectCustomSupabase?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  rules,
  onDeleteRule,
  onResetToDemo,
  onExportJson,
  referralOffers,
  onUpdateReferralOfferUrl,
  onResetReferralOffers,
  onOpenComplianceModal,
  initialOpenReferralDrawer = false,
  showQASmokeDetector,
  onToggleQASmokeDetector,
  supabaseConfigured = false,
  supabaseUrl = '',
  onConnectCustomSupabase,
  onDisconnectCustomSupabase,
}) => {
  const [showReferralDrawer, setShowReferralDrawer] = useState(initialOpenReferralDrawer);
  const [showSupabaseQuickConnect, setShowSupabaseQuickConnect] = useState(false);
  const [sbUrlInput, setSbUrlInput] = useState(supabaseUrl);
  const [sbAnonKeyInput, setSbAnonKeyInput] = useState('');
  const [sbFeedback, setSbFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showBankConfigDrawer, setShowBankConfigDrawer] = useState(false);
  const [defaultBankProvider, setDefaultBankProvider] = useState<BankSyncProvider>('stripe');
  const [stripePubKeyInput, setStripePubKeyInput] = useState('');
  const [stripeSecretKeyInput, setStripeSecretKeyInput] = useState('');
  const [plaidClientIdInput, setPlaidClientIdInput] = useState('');
  const [plaidSecretInput, setPlaidSecretInput] = useState('');
  const [plaidEnvInput, setPlaidEnvInput] = useState<'sandbox' | 'development' | 'production'>(
    'production'
  );
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [plaidConfigured, setPlaidConfigured] = useState(false);
  const [bankConfigFeedback, setBankConfigFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setShowReferralDrawer(initialOpenReferralDrawer);
      setSbUrlInput(supabaseUrl);
      setSbFeedback(null);
      setBankConfigFeedback(null);

      fetch(resolveApiUrl('/api/config'))
        .then((r) => r.json())
        .then((data) => {
          setDefaultBankProvider(data.defaultBankProvider === 'plaid' ? 'plaid' : 'stripe');
          setStripePubKeyInput(data.stripePublishableKey || '');
          setStripeConfigured(Boolean(data.stripeConfigured));
          setPlaidConfigured(Boolean(data.plaidConfigured));
          if (
            data.plaidEnv === 'sandbox' ||
            data.plaidEnv === 'development' ||
            data.plaidEnv === 'production'
          ) {
            setPlaidEnvInput(data.plaidEnv);
          }
        })
        .catch(() => {
          // ignore network error
        });
    }
  }, [isOpen, initialOpenReferralDrawer, supabaseUrl]);

  if (!isOpen) return null;

  const handleSaveSupabaseQuickConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onConnectCustomSupabase) return;
    const res = onConnectCustomSupabase(sbUrlInput, sbAnonKeyInput);
    if (!res.ok) {
      setSbFeedback({
        type: 'err',
        text: res.error || 'Could not connect Supabase project.',
      });
    } else {
      setSbFeedback({
        type: 'ok',
        text: 'Encrypted cross-device sync connected! Sign in from the top-right Account Pill.',
      });
    }
  };

  const handleSaveBankSyncConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankConfigFeedback(null);
    try {
      const response = await fetch(resolveApiUrl('/api/bank/configure'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultBankProvider,
          stripePublishableKey: stripePubKeyInput.trim() || undefined,
          stripeSecretKey: stripeSecretKeyInput.trim() || undefined,
          plaidClientId: plaidClientIdInput.trim() || undefined,
          plaidSecret: plaidSecretInput.trim() || undefined,
          plaidEnv: plaidEnvInput,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to save bank sync configuration');
      }
      setStripeConfigured(Boolean(data.stripeConfigured));
      setPlaidConfigured(Boolean(data.plaidConfigured));
      setStripeSecretKeyInput('');
      setPlaidSecretInput('');
      setBankConfigFeedback({
        type: 'ok',
        text: `Bank Sync Router updated (Frontrunner: ${
          defaultBankProvider === 'stripe' ? 'Stripe Financial Connections' : 'Plaid Link'
        }). Private keys are stored strictly on the server.`,
      });
    } catch (err: unknown) {
      setBankConfigFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save bank configuration',
      });
    }
  };

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg max-w-2xl w-full p-6 space-y-5 my-8">
        <div className="flex items-center justify-between">
          <div>
            <h2
              id="settings-modal-title"
              className="text-base font-bold text-[#0F172A] dark:text-slate-100"
            >
              Settings, Data &amp; Auto-Rules
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage your local backups, encrypted cross-device sync, categorization rules, and preferences
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Backup, Reset & Compliance Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export / Backup JSON
          </button>

          <button
            type="button"
            onClick={() => {
              onResetToDemo();
              onClose();
            }}
            className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset to Demo Data
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenComplianceModal();
            }}
            className="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-[#0F172A] bg-[#F59E0B] hover:bg-[#d97706] rounded-md transition-colors cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            Privacy, Security &amp; Terms
          </button>
        </div>

        {/* Cloud Vault Configuration (Manual Supabase URL & Anon Key) */}
        <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSupabaseQuickConnect((prev) => !prev)}
            aria-expanded={showSupabaseQuickConnect}
            data-testid="settings-supabase-quick-connect-toggle"
            className="w-full px-4 py-3 bg-slate-50 dark:bg-[#0B111E] flex items-center justify-between text-left hover:bg-slate-100 dark:hover:bg-[#1E293B]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#00A86B] dark:text-[#10B981]" />
              <div>
                <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  Encrypted Cross-Device Sync Configuration (Supabase URL &amp; Anon Key)
                </span>
                <span className="ml-2 text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981]">
                  {supabaseConfigured ? 'Connected' : 'Local Device Mode'}
                </span>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#00A86B] dark:text-[#10B981]">
              {showSupabaseQuickConnect ? 'Hide' : 'Configure Cross-Device Sync →'}
            </span>
          </button>

          {showSupabaseQuickConnect && (
            <form
              onSubmit={handleSaveSupabaseQuickConnect}
              className="p-4 space-y-3 bg-white dark:bg-[#111A2E] border-t border-[#E2E8F0] dark:border-[#1E293B]"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter your Supabase Project URL and public Anon Key to enable cross-device sync to{' '}
                <code className="font-mono">public.greenbar_vaults</code>:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Supabase Project URL
                  </label>
                  <input
                    type="url"
                    required
                    value={sbUrlInput}
                    onChange={(e) => setSbUrlInput(e.target.value)}
                    placeholder="https://xyzcompany.supabase.co"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0B111E] border border-slate-300 dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Supabase Public Anon Key
                  </label>
                  <input
                    type="password"
                    required
                    value={sbAnonKeyInput}
                    onChange={(e) => setSbAnonKeyInput(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0B111E] border border-slate-300 dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                  />
                </div>
              </div>

              {sbFeedback && (
                <div
                  className={`p-2.5 rounded text-xs ${
                    sbFeedback.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981]'
                      : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-[#EF4444]'
                  }`}
                >
                  {sbFeedback.text}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                {supabaseConfigured && onDisconnectCustomSupabase ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDisconnectCustomSupabase();
                      setSbUrlInput('');
                      setSbAnonKeyInput('');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    Switch to Local-Only Mode
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded transition-colors cursor-pointer"
                >
                  Save &amp; Connect Supabase
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Dual-Engine Bank Sync Configuration (Stripe Financial Connections Frontrunner & Plaid Fallback) */}
        <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBankConfigDrawer((prev) => !prev)}
            aria-expanded={showBankConfigDrawer}
            data-testid="settings-bank-config-toggle"
            className="w-full px-4 py-3 bg-slate-50 dark:bg-[#0B111E] flex items-center justify-between text-left hover:bg-slate-100 dark:hover:bg-[#1E293B]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981]" />
              <div>
                <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  Bank Sync Configuration (Stripe Financial Connections &amp; Plaid)
                </span>
                <span className="ml-2 text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981]">
                  {defaultBankProvider === 'stripe'
                    ? `Frontrunner: Stripe${stripeConfigured ? ' (Live Keys)' : ''}`
                    : `Frontrunner: Plaid${plaidConfigured ? ' (Live Keys)' : ''}`}
                </span>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#00A86B] dark:text-[#10B981]">
              {showBankConfigDrawer ? 'Hide' : 'Configure Bank Sync →'}
            </span>
          </button>

          {showBankConfigDrawer && (
            <form
              onSubmit={handleSaveBankSyncConfig}
              className="p-4 space-y-4 bg-white dark:bg-[#111A2E] border-t border-[#E2E8F0] dark:border-[#1E293B]"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Default Frontrunner Provider
                </label>
                <select
                  value={defaultBankProvider}
                  onChange={(e) =>
                    setDefaultBankProvider(e.target.value === 'plaid' ? 'plaid' : 'stripe')
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-[#0B111E] border border-slate-300 dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                >
                  <option value="stripe">
                    Stripe Financial Connections (Primary Frontrunner — Recommended)
                  </option>
                  <option value="plaid">Plaid Pay-As-You-Go (Secondary Fallback)</option>
                </select>
              </div>

              {/* Stripe Financial Connections Credentials */}
              <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5">
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  A. Stripe Financial Connections (Primary Frontrunner)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      STRIPE_PUBLISHABLE_KEY
                    </label>
                    <input
                      type="text"
                      value={stripePubKeyInput}
                      onChange={(e) => setStripePubKeyInput(e.target.value)}
                      placeholder="pk_live_... or pk_test_..."
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      STRIPE_SECRET_KEY (Server-Only)
                    </label>
                    <input
                      type="password"
                      value={stripeSecretKeyInput}
                      onChange={(e) => setStripeSecretKeyInput(e.target.value)}
                      placeholder={
                        stripeConfigured
                          ? '•••••••••••••••• (Configured on server)'
                          : 'sk_live_... or sk_test_...'
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Plaid Credentials */}
              <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5">
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                  B. Plaid Link (Secondary Fallback · products: [&apos;transactions&apos;])
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      PLAID_CLIENT_ID
                    </label>
                    <input
                      type="text"
                      value={plaidClientIdInput}
                      onChange={(e) => setPlaidClientIdInput(e.target.value)}
                      placeholder="client_id..."
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      PLAID_SECRET (Server-Only)
                    </label>
                    <input
                      type="password"
                      value={plaidSecretInput}
                      onChange={(e) => setPlaidSecretInput(e.target.value)}
                      placeholder={
                        plaidConfigured ? '•••••••••••••••• (Configured)' : 'secret...'
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      PLAID_ENV
                    </label>
                    <select
                      value={plaidEnvInput}
                      onChange={(e) =>
                        setPlaidEnvInput(
                          e.target.value === 'sandbox'
                            ? 'sandbox'
                            : e.target.value === 'development'
                            ? 'development'
                            : 'production'
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100"
                    >
                      <option value="production">production</option>
                      <option value="development">development</option>
                      <option value="sandbox">sandbox</option>
                    </select>
                  </div>
                </div>
              </div>

              {bankConfigFeedback && (
                <div
                  className={`p-2.5 rounded text-xs ${
                    bankConfigFeedback.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981]'
                      : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-[#EF4444]'
                  }`}
                >
                  {bankConfigFeedback.text}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded transition-colors cursor-pointer"
                >
                  Save Bank Sync Configuration
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Developer QA Smoke Detector Toggle */}
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
              Show Developer QA Smoke Detector
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Floating bottom-left 6-point ledger reconciliation pill &amp; diagnostic drawer (Shortcut:{' '}
              <kbd className="font-mono font-semibold text-[#00A86B] dark:text-[#10B981]">
                Ctrl+Shift+D
              </kbd>
              )
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={showQASmokeDetector}
              onChange={onToggleQASmokeDetector}
              aria-label="Show Developer QA Smoke Detector"
              className="w-4 h-4 rounded border-slate-300 text-[#00A86B] focus:ring-[#00A86B]"
            />
            <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
              {showQASmokeDetector ? 'Enabled' : 'Hidden'}
            </span>
          </label>
        </div>

        {/* Edit My Referral Links (Admin) Drawer Toggle & Editor */}
        <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowReferralDrawer((prev) => !prev)}
            aria-expanded={showReferralDrawer}
            className="w-full px-4 py-3 bg-slate-50 dark:bg-[#0B111E] flex items-center justify-between text-left hover:bg-slate-100 dark:hover:bg-[#1E293B]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#F59E0B]" />
              <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                Edit Partner Referral Links
              </span>
            </div>
            <span className="text-xs font-semibold text-[#00A86B] dark:text-[#10B981]">
              {showReferralDrawer ? 'Hide Drawer' : 'Configure URLs →'}
            </span>
          </button>

          {showReferralDrawer && (
            <div className="p-4 space-y-4 bg-white dark:bg-[#111A2E] border-t border-[#E2E8F0] dark:border-[#1E293B]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Paste your custom partner or referral URLs below:
                </span>
                <button
                  type="button"
                  onClick={onResetReferralOffers}
                  className="text-xs font-semibold text-[#F59E0B] hover:underline"
                >
                  Restore Default Links
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-3 pr-1">
                {referralOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="p-3 rounded-md bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0F172A] dark:text-slate-100">
                        {offer.title}
                      </span>
                      <span className="font-mono text-[11px] uppercase text-[#00A86B] dark:text-[#10B981]">
                        {offer.category}
                      </span>
                    </div>
                    <input
                      type="url"
                      aria-label={`Referral URL for ${offer.title}`}
                      value={offer.referralUrl}
                      onChange={(e) => onUpdateReferralOfferUrl(offer.id, e.target.value)}
                      placeholder="https://..."
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#111A2E] border border-slate-300 dark:border-[#1E293B] rounded text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00A86B]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Saved Merchant Categorization Rules */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Active Merchant Categorization Rules ({rules.length})
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="py-2 px-3 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    &ldquo;{rule.merchantPattern}&rdquo;
                  </span>{' '}
                  →{' '}
                  <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                    {rule.cleanMerchant}
                  </span>{' '}
                  ·{' '}
                  <span className="text-[#00A86B] dark:text-[#10B981] font-medium">
                    {rule.category}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteRule(rule.id)}
                  aria-label={`Delete rule for ${rule.cleanMerchant}`}
                  className="text-slate-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface ComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onWipeAllData: () => void;
  isCloudSignedIn?: boolean;
  cloudUserEmail?: string;
}

export const ComplianceModal: React.FC<ComplianceModalProps> = ({
  isOpen,
  onClose,
  onWipeAllData,
  isCloudSignedIn = false,
  cloudUserEmail,
}) => {
  const [confirmWipe, setConfirmWipe] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compliance-modal-title"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg max-w-xl w-full p-6 space-y-5 my-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#00A86B] dark:text-[#10B981]">
              GREENBAR // PRIVACY &amp; SECURITY
            </div>
            <h2
              id="compliance-modal-title"
              className="mt-1 text-lg font-bold text-[#0F172A] dark:text-slate-100"
            >
              Privacy, Security &amp; Terms
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy and compliance modal"
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. Local-First Privacy Guarantee */}
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#00A86B] dark:text-[#10B981]">
            <Shield className="w-4 h-4" />
            <span>1. Local-First &amp; Encrypted Cross-Device Sync Privacy Guarantee</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Your financial ledgers, budgets, and merchant categorization rules remain stored on your
            local device and, when signed in, synced exclusively via row-level-secured encrypted
            cross-device sync (<code className="font-mono">public.greenbar_vaults</code>). Bank connections use
            encrypted read-only channels, and uploaded PDF/CSV statements are processed transiently
            in memory.
          </p>
        </div>

        {/* 2. Informational Only Disclaimer */}
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F59E0B]">
            <Lock className="w-4 h-4" />
            <span>2. Informational Only Disclaimer</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            GreenBar provides visual budgeting, investment tracking, and yield comparisons for
            informational purposes only. Nothing in this application constitutes certified
            financial, investment, tax, or legal advice.
          </p>
        </div>

        {/* 3. 1-Click Wipe All Local & Cloud Vault Data */}
        <div className="p-4 rounded-lg bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-red-700 dark:text-[#EF4444]">
            <AlertTriangle className="w-4 h-4" />
            <span>3. Mandatory App Store Data Deletion Control</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            In compliance with Apple App Store and Google Play Store user data-deletion policies,
            you can permanently erase all locally stored accounts, transactions, custom rules, bank
            enrollments, and your encrypted cross-device sync row (
            <code className="font-mono">public.greenbar_vaults</code>
            {isCloudSignedIn && cloudUserEmail ? ` for ${cloudUserEmail}` : ''}) in one click.
          </p>

          {!confirmWipe ? (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="w-full py-2.5 px-4 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer"
            >
              {isCloudSignedIn
                ? 'Wipe All Local + Synced Cloud Data & Disconnect Banks'
                : 'Wipe All Local Data & Disconnect Banks'}
            </button>
          ) : (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold text-red-700 dark:text-[#EF4444]">
                Confirm permanent local {isCloudSignedIn ? '& synced cloud ' : ''}data wipe?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onWipeAllData();
                    setConfirmWipe(false);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                >
                  Confirm Wipe Now
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  entitlement: UserEntitlement;
  accounts: Account[];
  userEmail?: string;
  userId?: string;
  onOpenAuthModal?: () => void;
  onApplyEntitlement: (nextEntitlement: UserEntitlement, toastMessage?: string) => void;
  onDisconnectLiveBankFeedsOnCancel: () => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  isOpen,
  onClose,
  entitlement,
  accounts,
  userEmail,
  userId,
  onOpenAuthModal,
  onApplyEntitlement,
  onDisconnectLiveBankFeedsOnCancel,
}) => {
  const [loadingTier, setLoadingTier] = useState<PlanTier | 'portal' | 'cancel' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const mobileStoreMode = isMobileStoreApp();
  const planBadgeLabel = getPlanTierBadgeLabel(entitlement.planTier);
  const guardrail = evaluateLiveBankMarginGuardrail({ entitlement, accounts });

  if (mobileStoreMode) {
    return (
      <div
        className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-greenbar-modal-title"
      >
        <div
          data-testid="upgrade-modal-mobile-store-notice"
          className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl max-w-md w-full p-6 space-y-4 my-8"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <span
                data-testid="upgrade-modal-current-plan-badge"
                className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-[#00A86B] dark:text-[#10B981] border border-[#00A86B]/30 mb-2"
              >
                Current Plan: {planBadgeLabel}
              </span>
              <h2
                id="upgrade-greenbar-modal-title"
                className="text-lg font-bold text-[#0F172A] dark:text-slate-100"
              >
                GreenBar Account Sync
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account sync modal"
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {MOBILE_STORE_SYNC_MESSAGE}
          </p>

          <div className="flex items-center justify-end gap-2 pt-2">
            {!userId && onOpenAuthModal && (
              <button
                type="button"
                data-testid="mobile-store-sync-signin-btn"
                onClick={() => {
                  onClose();
                  onOpenAuthModal();
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg transition-colors cursor-pointer"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleCheckout = (tier: 'classic_pro' | 'live_sync_pass') => {
    setErrorMsg('');
    setLoadingTier(tier);
    launchStripeCheckout(tier, { id: userId, email: userEmail });
  };

  const handleOpenCustomerPortal = async () => {
    setErrorMsg('');
    setLoadingTier('portal');
    try {
      const res = await fetch(resolveApiUrl('/api/billing/customer-portal'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stripeCustomerId: entitlement.stripeCustomerId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to open Stripe Billing Portal');
      }
      if (data.configured && data.portalUrl) {
        window.location.href = data.portalUrl;
        return;
      }
      setErrorMsg(
        'Stripe Customer Portal is in Instant Dev Preview mode. Use the 1-click Cancel Live Sync Pass button below to test the cancellation kill-switch.'
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open Billing Portal');
    } finally {
      setLoadingTier(null);
    }
  };

  const handleCancelLiveSyncPassKillSwitch = async () => {
    setErrorMsg('');
    setLoadingTier('cancel');
    try {
      const fcaAccountIds = accounts
        .filter((a) => a.source === 'stripe' || a.id.startsWith('fca_'))
        .map((a) => a.id);

      const res = await fetch(resolveApiUrl('/api/billing/customer-portal'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stripeCustomerId: entitlement.stripeCustomerId,
          stripeSubscriptionId: entitlement.stripeSubscriptionId,
          cancelLiveSyncPass: true,
          accountIds: fcaAccountIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to cancel Live Sync Pass');
      }

      onDisconnectLiveBankFeedsOnCancel();
      onApplyEntitlement(
        {
          planTier: 'classic_pro',
          stripeCustomerId: data.stripeCustomerId || entitlement.stripeCustomerId,
          stripeSubscriptionId: undefined,
          maxLiveBanks: 0,
          updatedAt: new Date().toISOString(),
        },
        'Live Sync Pass cancelled · Disconnected active live bank feeds while preserving all synced transactions in your ledger'
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Cancellation failed');
    } finally {
      setLoadingTier(null);
    }
  };

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-greenbar-modal-title"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl max-w-3xl w-full p-6 space-y-5 my-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[#00A86B] dark:text-[#10B981]">
                GREENBAR // ANTI-SUBSCRIPTION PRICING
              </span>
              <span
                data-testid="upgrade-modal-current-plan-badge"
                className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-[#00A86B] dark:text-[#10B981] border border-[#00A86B]/30"
              >
                Current Plan: {planBadgeLabel}
              </span>
            </div>
            <h2
              id="upgrade-greenbar-modal-title"
              className="text-xl font-bold text-[#0F172A] dark:text-slate-100"
            >
              Upgrade GreenBar
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Own your financial dashboard for a $4.99 one-time unlock—or add optional 1-click live
              bank syncing for 80% less than bloated $100/yr competitors.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Competitor Comparison Banner */}
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 dark:text-slate-300 font-medium">
            Compare annual cost:{' '}
            <span className="line-through text-slate-400">Monarch Money ($99.99/yr)</span> ·{' '}
            <span className="line-through text-slate-400">YNAB ($109/yr)</span> ·{' '}
            <span className="line-through text-slate-400">Copilot ($95/yr)</span>
          </span>
          <span className="font-bold text-[#00A86B] dark:text-[#10B981]">
            Save $80–$104 every year with GreenBar
          </span>
        </div>

        {/* Two Side-by-Side Comparison Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1 — Classic Pro ($4.99 One-Time) */}
          <div
            data-testid="upgrade-card-classic-pro"
            className={`rounded-xl border p-5 flex flex-col justify-between space-y-4 ${
              entitlement.planTier === 'classic_pro'
                ? 'border-[#F59E0B] bg-amber-50/20 dark:bg-[#0B111E]'
                : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E]'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#F59E0B]">
                  Pay Once, Own Forever
                </span>
                {entitlement.planTier === 'classic_pro' && (
                  <span className="text-xs font-bold text-[#00A86B] dark:text-[#10B981]">
                    Active ✓
                  </span>
                )}
              </div>

              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                  Classic Pro
                </h3>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold font-mono text-[#0F172A] dark:text-slate-100">
                    $4.99
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    One-Time Lifetime Unlock
                  </span>
                </div>
              </div>

              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
                  <span>Unlimited Multi-PDF &amp; CSV Statement Drops</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
                  <span>12-Month Net Worth Stitching &amp; Auto-Rules</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
                  <span>Rollover Budgets, Investments &amp; Goals</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
                  <span>Encrypted Cross-Device Sync (Phone, Tablet &amp; PC)</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              data-testid="checkout-classic-pro-btn"
              data-payment-link={buildStripePaymentLinkUrl('classic_pro', {
                id: userId,
                email: userEmail,
              })}
              disabled={loadingTier !== null || entitlement.planTier === 'classic_pro'}
              onClick={() => handleCheckout('classic_pro')}
              className="w-full py-2.5 px-4 text-xs font-bold text-[#0F172A] bg-[#F59E0B] hover:bg-[#d97706] active:scale-[0.98] disabled:opacity-50 rounded-lg transition-all cursor-pointer"
            >
              {loadingTier === 'classic_pro'
                ? 'Redirecting to Stripe Checkout...'
                : entitlement.planTier === 'classic_pro'
                ? 'Classic Pro Unlocked ✓'
                : 'Unlock Classic Pro — $4.99 One-Time'}
            </button>
          </div>

          {/* Card 2 — Live Bank Sync Pass ($19.99 / Year) */}
          <div
            data-testid="upgrade-card-live-sync-pass"
            className="rounded-xl border-2 border-[#00A86B] dark:border-[#10B981] bg-emerald-50/30 dark:bg-[#0B111E] p-5 flex flex-col justify-between space-y-4 relative"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#00A86B] text-white">
                  80% Cheaper Than Monarch
                </span>
                {entitlement.planTier === 'live_sync_pass' && (
                  <span className="text-xs font-bold text-[#00A86B] dark:text-[#10B981]">
                    Active ⚡
                  </span>
                )}
              </div>

              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-slate-100">
                  Live Bank Sync Pass
                </h3>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold font-mono text-[#00A86B] dark:text-[#10B981]">
                    $19.99
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    / Year (Just $1.66/mo)
                  </span>
                </div>
              </div>

              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
                  <span>Everything in Classic Pro Forever</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
                  <span>
                    1-Click Automated Live Bank Sync (Stripe Financial Connections + Plaid)
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
                  <span>Up to 3 Connected Bank Institutions (Unlimited Sub-Accounts)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
                  <span>Daily Balance &amp; Transaction Auto-Refresh</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              data-testid="checkout-live-sync-pass-btn"
              data-payment-link={buildStripePaymentLinkUrl('live_sync_pass', {
                id: userId,
                email: userEmail,
              })}
              disabled={loadingTier !== null || entitlement.planTier === 'live_sync_pass'}
              onClick={() => handleCheckout('live_sync_pass')}
              className="w-full py-2.5 px-4 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] active:scale-[0.98] disabled:opacity-50 rounded-lg transition-all cursor-pointer"
            >
              {loadingTier === 'live_sync_pass'
                ? 'Redirecting to Stripe Checkout...'
                : entitlement.planTier === 'live_sync_pass'
                ? `Live Sync Pass Active ⚡ (${guardrail.usedInstitutionsCount}/3 Banks)`
                : 'Unlock Live Sync Pass — $19.99 / Year'}
            </button>
          </div>
        </div>

        {/* Billing Portal, Cancellation Kill-Switch & Tier Switcher Controls */}
        <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {entitlement.planTier === 'live_sync_pass' && (
              <>
                <button
                  type="button"
                  data-testid="open-billing-portal-btn"
                  disabled={loadingTier !== null}
                  onClick={() => void handleOpenCustomerPortal()}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                >
                  {loadingTier === 'portal' ? 'Opening Portal...' : 'Stripe Billing Portal'}
                </button>
                <button
                  type="button"
                  data-testid="cancel-live-sync-killswitch-btn"
                  disabled={loadingTier !== null}
                  onClick={() => void handleCancelLiveSyncPassKillSwitch()}
                  className="px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-[#EF4444] bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 rounded-md transition-colors cursor-pointer"
                >
                  {loadingTier === 'cancel'
                    ? 'Disconnecting Feeds...'
                    : 'Cancel Live Sync Pass (Disconnect Live Feeds)'}
                </button>
              </>
            )}
            {entitlement.planTier !== 'free' && (
              <button
                type="button"
                data-testid="reset-to-free-tier-btn"
                onClick={() => {
                  onApplyEntitlement(
                    {
                      planTier: 'free',
                      stripeCustomerId: entitlement.stripeCustomerId,
                      stripeSubscriptionId: undefined,
                      maxLiveBanks: 0,
                      updatedAt: new Date().toISOString(),
                    },
                    'Switched to Free Tier'
                  );
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                Switch to Free Tier
              </button>
            )}
          </div>

          <span className="text-[11px] text-slate-400 font-mono">
            {entitlement.stripeCustomerId
              ? `Shared Stripe ID: ${entitlement.stripeCustomerId}`
              : '256-Bit Stripe Checkout & Encrypted Cross-Device Sync'}
          </span>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-[#EF4444]">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};
