import React, { useState, useEffect, useRef } from 'react';
import {
  Cloud,
  CheckCircle2,
  RefreshCw,
  LogOut,
  Mail,
  Lock,
  Sparkles,
  X,
  AlertCircle,
  ShieldCheck,
  LockKeyhole,
  ChevronDown,
  Moon,
  Sun,
  Settings,
  LogIn,
  Trash2,
} from 'lucide-react';
import {
  CloudVaultSyncStatus,
  CloudVaultUser,
  PlanTier,
} from '../types/finance';
import { getPlanTierBadgeLabel } from '../utils/financeEngine';
import { isMobileStoreApp } from '../utils/platform';

interface MonarchAccountDropdownProps {
  user: CloudVaultUser | null;
  syncStatus: CloudVaultSyncStatus;
  retroDark: boolean;
  planTier: PlanTier;
  displayName?: string;
  avatarColor?: string;
  onToggleTheme: () => void;
  onOpenUpgradeModal: () => void;
  onOpenWelcomeScreen: () => void;
  onOpenSettings: () => void;
  onOpenAuthModal: (tab?: AuthTabMode) => void;
  onForceCloudSyncNow: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onOpenDeleteAccountModal?: () => void;
}

export const MonarchAccountDropdown: React.FC<MonarchAccountDropdownProps> = ({
  user,
  syncStatus,
  retroDark,
  planTier,
  displayName,
  avatarColor = '#00A86B',
  onToggleTheme,
  onOpenUpgradeModal,
  onOpenWelcomeScreen,
  onOpenSettings,
  onOpenAuthModal,
  onSignOut,
  onOpenDeleteAccountModal,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const firstName = user
    ? (displayName || user.fullName || user.email.split('@')[0] || 'Account').trim().split(' ')[0]
    : (displayName || 'Account').trim();
  const avatarInitial = (user ? displayName || user.fullName || user.email : displayName || 'A')
    .trim()
    .charAt(0)
    .toUpperCase();

  const isSyncing = syncStatus === 'syncing';
  const isOffline = syncStatus === 'offline_local' || syncStatus === 'error';
  const planBadgeLabel = getPlanTierBadgeLabel(planTier);

  return (
    <div className="relative shrink-0" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Account menu (${firstName})`}
        data-testid="monarch-account-pill"
        className="inline-flex items-center gap-1.5 xl:gap-2 pl-1.5 xl:pl-2 pr-2 xl:pr-2.5 py-1.5 text-xs font-semibold rounded-full border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 hover:border-[#00A86B] dark:hover:border-[#10B981] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
      >
        {/* Avatar Circle */}
        {user?.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={firstName}
            className="w-6 h-6 rounded-full object-cover shrink-0"
          />
        ) : (
          <span
            className="w-6 h-6 rounded-full text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0"
            style={{ backgroundColor: avatarColor }}
          >
            {avatarInitial}
          </span>
        )}

        {/* User's First Name or "Account" — hidden below xl (1280px) */}
        <span className="hidden xl:inline truncate max-w-[110px]">{firstName}</span>

        {/* Green Status Dot */}
        <span
          aria-hidden="true"
          data-testid="account-pill-status-dot"
          className={`w-2 h-2 rounded-full shrink-0 ${
            isSyncing
              ? 'bg-[#F59E0B] animate-pulse'
              : 'bg-[#00A86B] dark:bg-[#10B981]'
          }`}
        />

        {/* Chevron ⌄ */}
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Monarch-Style Floating Popover Menu (strictly right-0 aligned, origin-top-right 150ms) */}
      {isOpen && (
        <div
          role="menu"
          data-testid="monarch-account-dropdown-menu"
          className="popover-dropdown-enter origin-top-right absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] shadow-xl z-50 overflow-hidden divide-y divide-[#E2E8F0] dark:divide-[#1E293B]"
        >
          {/* Header showing user email, sync status, and current Plan Badge */}
          <div className="px-4 py-3.5 bg-slate-50/70 dark:bg-[#0B111E]/70 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className="w-8 h-8 rounded-full text-white text-xs font-bold inline-flex items-center justify-center shrink-0"
                style={{ backgroundColor: avatarColor }}
              >
                {avatarInitial}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  {user ? user.email : 'Local Device Vault'}
                </div>
                {user ? (
                  <div className="mt-0.5 text-[11px] font-semibold text-[#00A86B] dark:text-[#10B981]">
                    {isSyncing ? 'Syncing Cloud Vault...' : isOffline ? 'Saved Locally' : 'Cloud Synced'}
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="menu-item-sign-in"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenAuthModal('signin');
                    }}
                    className="mt-0.5 text-[11px] font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline cursor-pointer"
                  >
                    Sign in to Cloud Vault →
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-[#1E293B]">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Active Plan
              </span>
              <span
                data-testid="monarch-plan-badge"
                className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                  planTier === 'live_sync_pass'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#00A86B] dark:text-[#10B981] border-[#00A86B]/40'
                    : planTier === 'classic_pro'
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-[#F59E0B] border-amber-400/40'
                    : 'bg-slate-100 dark:bg-[#111A2E] text-slate-600 dark:text-slate-300 border-slate-300 dark:border-[#1E293B]'
                }`}
              >
                {planBadgeLabel}
              </span>
            </div>
          </div>

          {/* Strictly Consumer-Clean Menu Actions: Dark/Light toggle, Settings, Billing & Upgrade */}
          <div className="p-1.5 space-y-0.5">
            {/* 1. Dark mode / Light mode instant theme toggle */}
            <button
              type="button"
              role="menuitem"
              data-testid="menu-item-theme-toggle"
              onClick={() => {
                onToggleTheme();
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                {retroDark ? (
                  <Sun className="w-4 h-4 text-[#F59E0B]" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                )}
                <span>{retroDark ? '☀️ Light mode' : '🌙 Dark mode'}</span>
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {retroDark ? 'Noir On' : 'Classic'}
              </span>
            </button>

            {/* 2. ⚙️ Settings */}
            <button
              type="button"
              role="menuitem"
              data-testid="menu-item-settings"
              onClick={() => {
                setIsOpen(false);
                onOpenSettings();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>⚙️ Settings</span>
            </button>

            {/* 3. 💳 Billing & Upgrade (Web & Desktop only — hidden in native mobile store apps) */}
            {!isMobileStoreApp() && (
              <button
                type="button"
                role="menuitem"
                data-testid="menu-item-upgrade-plan"
                onClick={() => {
                  setIsOpen(false);
                  onOpenUpgradeModal();
                }}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#00A86B] dark:text-[#10B981]" />
                  <span>💳 Billing &amp; Upgrade</span>
                </span>
                <span className="text-[11px] font-mono text-[#00A86B] dark:text-[#10B981]">
                  {planTier === 'free' ? '$4.99' : 'Manage →'}
                </span>
              </button>
            )}
          </div>

          {/* Bottom Divider Line + Crimson ↪ Sign out & Delete Account */}
          <div className="p-1.5 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              data-testid="menu-item-sign-out"
              onClick={async () => {
                setIsOpen(false);
                if (user) {
                  await onSignOut();
                }
                onOpenWelcomeScreen();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>↪ Sign out</span>
            </button>

            {onOpenDeleteAccountModal && (
              <button
                type="button"
                role="menuitem"
                data-testid="menu-item-delete-account"
                onClick={() => {
                  setIsOpen(false);
                  onOpenDeleteAccountModal();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Account</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface AccountCloudSyncPillProps {
  user: CloudVaultUser | null;
  syncStatus: CloudVaultSyncStatus;
  onClick: () => void;
  fullWidth?: boolean;
}

export const AccountCloudSyncPill: React.FC<AccountCloudSyncPillProps> = ({
  user,
  syncStatus,
  onClick,
  fullWidth = false,
}) => {
  if (!user) {
    return (
      <button
        type="button"
        onClick={onClick}
        data-testid={fullWidth ? 'mobile-account-sync-pill' : 'header-account-sync-pill'}
        className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 hover:border-[#00A86B] dark:hover:border-[#10B981] transition-colors cursor-pointer ${
          fullWidth ? 'w-full py-2.5' : ''
        }`}
      >
        <Cloud className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981] shrink-0" />
        <span className="truncate">Sign In / Cloud Vault Sync</span>
      </button>
    );
  }

  const isSyncing = syncStatus === 'syncing';
  const isOffline = syncStatus === 'offline_local' || syncStatus === 'error';

  const statusText = isSyncing
    ? 'Syncing...'
    : isOffline
    ? 'Offline (Saved Locally)'
    : 'Cloud Synced';

  const initial = (user.fullName || user.email || 'G').trim().charAt(0).toUpperCase();

  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={fullWidth ? 'mobile-account-sync-pill' : 'header-account-sync-pill'}
      className={`inline-flex items-center justify-between gap-2.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 hover:border-[#00A86B] dark:hover:border-[#10B981] transition-colors cursor-pointer ${
        fullWidth ? 'w-full py-2.5' : ''
      }`}
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.email}
            className="w-5 h-5 rounded-full object-cover shrink-0"
          />
        ) : (
          <span className="w-5 h-5 rounded-full bg-[#00A86B] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
            {initial}
          </span>
        )}
        <span className="truncate max-w-[140px]">{user.email}</span>
      </span>

      <span className="inline-flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-[#1E293B] shrink-0">
        <span
          className={`w-2 h-2 rounded-full ${
            isSyncing
              ? 'bg-[#F59E0B] animate-pulse'
              : isOffline
              ? 'bg-[#F59E0B]'
              : 'bg-[#00A86B] dark:bg-[#10B981]'
          }`}
        />
        <span
          className={
            isSyncing
              ? 'text-[#F59E0B]'
              : isOffline
              ? 'text-amber-600 dark:text-[#F59E0B]'
              : 'text-[#00A86B] dark:text-[#10B981]'
          }
        >
          {statusText}
        </span>
      </span>
    </button>
  );
};

export type AuthTabMode = 'signin' | 'signup';

interface CloudVaultAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: AuthTabMode;
  pendingCheckoutPlan?: 'pdf_drops' | 'pro_annual' | null;
  onClearPendingCheckoutPlan?: () => void;
  isOnWelcomeScreen?: boolean;
  onLockToWelcomeScreen?: () => void;
  supabaseConfigured: boolean;
  supabaseUrl: string;
  user: CloudVaultUser | null;
  syncStatus: CloudVaultSyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  onSignInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  onSignInWithApple?: () => Promise<{ ok: boolean; error?: string }>;
  onSignInWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onSignUpWithPassword: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; needsEmailConfirmation?: boolean; error?: string }>;
  onSignInWithMagicLink?: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onSignOut: () => Promise<void>;
  onForceCloudSyncNow: () => Promise<boolean>;
  onConnectCustomSupabase: (url: string, anonKey: string) => { ok: boolean; error?: string };
}

export const CloudVaultAuthModal: React.FC<CloudVaultAuthModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'signin',
  pendingCheckoutPlan = null,
  isOnWelcomeScreen = false,
  onLockToWelcomeScreen,
  user,
  syncStatus,
  lastSyncedAt,
  syncError,
  onSignInWithGoogle,
  onSignInWithApple,
  onSignInWithPassword,
  onSignUpWithPassword,
  onSignOut,
  onForceCloudSyncNow,
}) => {
  const [authTab, setAuthTab] = useState<AuthTabMode>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAuthTab(initialTab);
      setFeedbackMsg(null);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setFeedbackMsg(null);
    setIsSubmitting(true);
    try {
      const res = await onSignInWithGoogle();
      if (!res.ok) {
        setFeedbackMsg({
          type: 'error',
          text: res.error || 'Could not start Google OAuth sign-in.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAppleSignIn = async () => {
    if (!onSignInWithApple) return;
    setFeedbackMsg(null);
    setIsSubmitting(true);
    try {
      const res = await onSignInWithApple();
      if (!res.ok) {
        setFeedbackMsg({
          type: 'error',
          text: res.error || 'Could not start Apple OAuth sign-in.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackMsg(null);

    if (!email.trim()) {
      setFeedbackMsg({ type: 'error', text: 'Please enter your email address.' });
      return;
    }

    if (password.length < 6) {
      setFeedbackMsg({
        type: 'error',
        text: 'Password must be at least 6 characters long.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      if (authTab === 'signin') {
        const res = await onSignInWithPassword(email, password);
        if (!res.ok) {
          setFeedbackMsg({
            type: 'error',
            text: res.error || 'Unable to sign in with email and password.',
          });
        } else {
          onClose();
        }
      } else {
        const res = await onSignUpWithPassword(email, password);
        if (!res.ok) {
          setFeedbackMsg({
            type: 'error',
            text: res.error || 'Unable to create account.',
          });
        } else if (res.needsEmailConfirmation) {
          setFeedbackMsg({
            type: 'success',
            text: `Verification link sent to ${email.trim()}. Check your inbox to activate your account.`,
          });
        } else {
          onClose();
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-vault-modal-title"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-lg max-w-lg w-full p-6 space-y-5 my-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="cloud-vault-modal-title"
              className="text-lg font-bold text-[#0F172A] dark:text-slate-100"
            >
              {user ? 'GreenBar Account & Cross-Device Sync' : 'Sign In to GreenBar'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {user
                ? 'Your encrypted ledger automatically syncs across phone, tablet, and computer'
                : 'Sync your accounts, transactions, budgets, investments, and goals across all devices'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sign In modal"
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user && pendingCheckoutPlan && !isMobileStoreApp() && (
          <div
            data-testid="pending-checkout-plan-banner"
            className="p-3.5 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/40 border border-[#00A86B]/40 flex items-start gap-2.5 text-xs"
          >
            <Sparkles className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0 mt-0.5" />
            <div className="text-slate-700 dark:text-slate-200 leading-relaxed">
              <span className="font-bold text-[#00A86B] dark:text-[#10B981]">
                Selected Plan:{' '}
                {pendingCheckoutPlan === 'pro_annual'
                  ? 'GreenBar Pro Annual ($19.99/yr Live Sync Pass)'
                  : 'Classic Pro ($4.99 One-Time Lifetime Unlock)'}
              </span>
              <span className="block mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                Sign in or create your GreenBar account below to continue directly to Stripe Checkout.
              </span>
            </div>
          </div>
        )}

        {/* SIGNED-IN VIEW */}
        {user ? (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#00A86B] text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {(user.fullName || user.email || 'G').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                    {user.fullName || user.email}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {user.email} · {user.provider === 'google' ? 'Google OAuth' : 'Supabase Auth'}
                  </div>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold shrink-0 ${
                  syncStatus === 'syncing'
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-[#F59E0B]'
                    : syncStatus === 'offline_local' || syncStatus === 'error'
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-[#F59E0B]'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-[#00A86B] dark:text-[#10B981]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    syncStatus === 'syncing'
                      ? 'bg-[#F59E0B] animate-pulse'
                      : syncStatus === 'offline_local' || syncStatus === 'error'
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#00A86B] dark:bg-[#10B981]'
                  }`}
                />
                <span>
                  {syncStatus === 'syncing'
                    ? 'Syncing...'
                    : syncStatus === 'offline_local' || syncStatus === 'error'
                    ? 'Offline (Saved Locally)'
                    : 'Cloud Synced'}
                </span>
              </span>
            </div>

            {lastSyncedAt && (
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between px-1">
                <span>Table: public.greenbar_vaults</span>
                <span>Last synced: {new Date(lastSyncedAt).toLocaleTimeString()}</span>
              </div>
            )}

            {syncError && (
              <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-700 dark:text-[#F59E0B]">
                Note: Saved locally ({syncError})
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={async () => {
                  setIsSubmitting(true);
                  await onForceCloudSyncNow();
                  setIsSubmitting(false);
                }}
                disabled={isSubmitting}
                className="flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isSubmitting ? 'animate-spin' : ''}`} />
                Force Cloud Sync Now
              </button>

              <button
                type="button"
                onClick={async () => {
                  await onSignOut();
                  onClose();
                }}
                className="flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>

            {!isOnWelcomeScreen && onLockToWelcomeScreen && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLockToWelcomeScreen();
                }}
                data-testid="modal-lock-welcome-btn"
                className="w-full flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#0B111E] hover:bg-slate-100 dark:hover:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md transition-colors cursor-pointer"
              >
                <LockKeyhole className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                <span>Lock / Welcome Screen</span>
              </button>
            )}
          </div>
        ) : (
          /* SIGNED-OUT VIEW: 1) GOOGLE & APPLE OAUTH, 2) EMAIL+PASSWORD, 3) MAGIC LINK */
          <div className="space-y-4">
            {/* 1. Continue with Google & Continue with Apple 1-Click OAuth Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSubmitting}
                data-testid="google-oauth-signin-btn"
                className="w-full py-2.5 px-3 text-xs font-bold text-[#0F172A] dark:text-slate-100 bg-white dark:bg-[#0B111E] hover:bg-slate-50 dark:hover:bg-[#1E293B] border border-slate-300 dark:border-[#1E293B] rounded-md transition-colors flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                onClick={handleAppleSignIn}
                disabled={isSubmitting}
                data-testid="apple-oauth-signin-btn"
                className="w-full py-2.5 px-3 text-xs font-bold text-white dark:text-slate-900 bg-[#0F172A] dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 border border-[#0F172A] dark:border-white rounded-md transition-colors flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
              >
                <svg
                  className="w-4 h-4 shrink-0 fill-current"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                </svg>
                <span>Continue with Apple</span>
              </button>
            </div>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#E2E8F0] dark:border-[#1E293B] w-full" />
              <span className="bg-white dark:bg-[#111A2E] px-3 text-[11px] text-slate-400 uppercase tracking-wider shrink-0">
                or email authentication
              </span>
              <div className="border-t border-[#E2E8F0] dark:border-[#1E293B] w-full" />
            </div>

            {/* Mode Switcher Tabs: Email Sign In / Create Account */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-slate-100 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signin');
                  setFeedbackMsg(null);
                }}
                className={`py-1.5 px-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  authTab === 'signin'
                    ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Email Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signup');
                  setFeedbackMsg(null);
                }}
                className={`py-1.5 px-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  authTab === 'signup'
                    ? 'bg-white dark:bg-[#111A2E] text-[#00A86B] dark:text-[#10B981] shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                data-testid="auth-modal-submit-btn"
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] disabled:opacity-50 rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {authTab === 'signup' ? (
                  <span>{isSubmitting ? 'Creating Account...' : 'Create Account'}</span>
                ) : (
                  <span>{isSubmitting ? 'Signing In...' : 'Sign In'}</span>
                )}
              </button>
            </form>

            {feedbackMsg && (
              <div
                className={`p-3 rounded-md text-xs flex items-start gap-2 border ${
                  feedbackMsg.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-[#00A86B] dark:text-[#10B981]'
                    : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-[#EF4444]'
                }`}
              >
                {feedbackMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{feedbackMsg.text}</span>
              </div>
            )}

            {!isOnWelcomeScreen && onLockToWelcomeScreen && (
              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLockToWelcomeScreen();
                  }}
                  data-testid="modal-lock-welcome-btn"
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#0B111E] hover:bg-slate-100 dark:hover:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md transition-colors cursor-pointer"
                >
                  <LockKeyhole className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                  <span>Lock / Welcome Screen</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
