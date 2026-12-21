import React from 'react';
import { Moon, Sun, ShieldCheck } from 'lucide-react';
import { CloudVaultUser } from '../types/finance';

interface WelcomeSplashScreenProps {
  retroDark: boolean;
  onToggleTheme: () => void;
  onOpenSignIn: () => void;
  onOpenCreateAccount: () => void;
  onEnterLocalDashboard: () => void;
  user: CloudVaultUser | null;
  onSignInWithGoogle?: () => Promise<{ ok: boolean; error?: string }>;
  onSignInWithApple?: () => Promise<{ ok: boolean; error?: string }>;
}

export const WelcomeSplashScreen: React.FC<WelcomeSplashScreenProps> = ({
  retroDark,
  onToggleTheme,
  onOpenSignIn,
  onOpenCreateAccount,
  onEnterLocalDashboard,
  user,
  onSignInWithGoogle,
  onSignInWithApple,
}) => {
  return (
    <div
      data-testid="welcome-splash-screen"
      className="min-h-screen flex flex-col justify-between mogul-canvas transition-colors duration-150 px-4 py-6 sm:px-6"
    >
      {/* Top Bar: Theme Toggle & Quick Enter if already signed in */}
      <div className="max-w-5xl w-full mx-auto flex items-center justify-end gap-3">
        {user && (
          <button
            type="button"
            onClick={onEnterLocalDashboard}
            className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#00A86B] text-white hover:bg-[#008f5a] transition-colors cursor-pointer"
          >
            Continue as {user.email} →
          </button>
        )}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle Dark Mode"
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
            retroDark
              ? 'bg-[#111A2E] text-[#F59E0B] border-[#1E293B] hover:bg-[#1E293B]'
              : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:bg-slate-100'
          }`}
        >
          {retroDark ? (
            <>
              <Sun className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>Light Mode</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-[#0F172A]" />
              <span>Dark Mode</span>
            </>
          )}
        </button>
      </div>

      {/* Centered Classic Welcome Splash Card */}
      <div className="modal-scale-fade-enter max-w-2xl w-full mx-auto my-6 bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-xl px-6 py-9 sm:px-14 sm:py-12 text-center">
        {/* Top Logo Lockup: Centered emerald 3-bar shield icon next to bold GREENBAR typography */}
        <div className="inline-flex items-center justify-center gap-3">
          <svg
            className="w-12 h-12 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M12 2L4 5.2V11.2C4 16.25 7.41 20.86 12 22C16.59 20.86 20 16.25 20 11.2V5.2L12 2Z"
              stroke="#10B981"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <rect x="7.5" y="8" width="9" height="1.8" rx="0.9" fill="#10B981" />
            <rect x="7.5" y="11.2" width="7" height="1.8" rx="0.9" fill="#10B981" />
            <rect x="7.5" y="14.4" width="4.8" height="1.8" rx="0.9" fill="#F59E0B" />
          </svg>
          <div className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none">
            <span className="text-[#00A86B] dark:text-[#10B981]">GREEN</span>
            <span className={retroDark ? 'text-[#F59E0B]' : 'text-[#0F172A]'}>BAR</span>
          </div>
        </div>

        {/* Returning User Section */}
        <div className="mt-8">
          <h1 className="text-xl sm:text-2xl font-medium text-[#0F172A] dark:text-slate-100">
            Returning member?
          </h1>
          <div className="mt-4 max-w-md mx-auto space-y-2.5">
            <button
              type="button"
              onClick={onOpenSignIn}
              data-testid="splash-signin-btn"
              className="w-full py-3.5 px-6 text-sm font-bold tracking-wider uppercase text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md shadow-xs transition-colors cursor-pointer"
            >
              SIGN IN
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  if (onSignInWithGoogle) {
                    const res = await onSignInWithGoogle();
                    if (!res.ok) onOpenSignIn();
                  } else {
                    onOpenSignIn();
                  }
                }}
                data-testid="splash-google-signin-btn"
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
                onClick={async () => {
                  if (onSignInWithApple) {
                    const res = await onSignInWithApple();
                    if (!res.ok) onOpenSignIn();
                  } else {
                    onOpenSignIn();
                  }
                }}
                data-testid="splash-apple-signin-btn"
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
          </div>
        </div>

        {/* Horizontal Divider Line */}
        <hr className="my-8 border-t border-[#E2E8F0] dark:border-[#1E293B]" />

        {/* New User Section */}
        <div>
          <h2 className="text-xl sm:text-2xl font-medium text-[#0F172A] dark:text-slate-100">
            First time on GreenBar?
          </h2>
          <p className="mt-3 max-w-lg mx-auto text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Take back control of your cashflow, rollover budgets, and net worth—without bloated
            subscriptions. Import a statement or link your bank to see your full financial picture
            in seconds.
          </p>
        </div>

        {/* 3-Column Icon Feature Row */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8 items-start">
          {/* 1. Left: Multi-color segmented Donut Chart SVG (amber, gold, blue, emerald) */}
          <div className="flex flex-col items-center text-center">
            <div className="w-20 h-20 flex items-center justify-center">
              <svg
                className="w-18 h-18"
                viewBox="0 0 72 72"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                {/* Emerald Segment (Top-Right to Bottom-Right) */}
                <circle
                  cx="36"
                  cy="36"
                  r="23"
                  fill="none"
                  stroke="#00A86B"
                  strokeWidth="12"
                  strokeDasharray="48 96.5"
                  strokeDashoffset="12"
                />
                {/* Blue Segment (Bottom) */}
                <circle
                  cx="36"
                  cy="36"
                  r="23"
                  fill="none"
                  stroke="#0EA5E9"
                  strokeWidth="12"
                  strokeDasharray="34 110.5"
                  strokeDashoffset="-38"
                />
                {/* Amber Segment (Bottom-Left to Left) */}
                <circle
                  cx="36"
                  cy="36"
                  r="23"
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="12"
                  strokeDasharray="32 112.5"
                  strokeDashoffset="-74"
                />
                {/* Gold Segment (Top-Left) */}
                <circle
                  cx="36"
                  cy="36"
                  r="23"
                  fill="none"
                  stroke="#FBBF24"
                  strokeWidth="12"
                  strokeDasharray="24 120.5"
                  strokeDashoffset="-108"
                />
              </svg>
            </div>
            <p className="mt-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug max-w-[170px]">
              Every account &amp; net worth in one view
            </p>
          </div>

          {/* 2. Center: 4 stacked horizontal Budget Bars SVG (emerald green, amber yellow, emerald green, emerald green) */}
          <div className="flex flex-col items-center text-center">
            <div className="w-20 h-20 flex items-center justify-center">
              <svg
                className="w-18 h-18"
                viewBox="0 0 72 72"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                {/* Track backgrounds */}
                <rect
                  x="8"
                  y="13"
                  width="56"
                  height="8"
                  rx="4"
                  fill={retroDark ? '#1E293B' : '#E2E8F0'}
                />
                <rect
                  x="8"
                  y="25.5"
                  width="56"
                  height="8"
                  rx="4"
                  fill={retroDark ? '#1E293B' : '#E2E8F0'}
                />
                <rect
                  x="8"
                  y="38"
                  width="56"
                  height="8"
                  rx="4"
                  fill={retroDark ? '#1E293B' : '#E2E8F0'}
                />
                <rect
                  x="8"
                  y="50.5"
                  width="56"
                  height="8"
                  rx="4"
                  fill={retroDark ? '#1E293B' : '#E2E8F0'}
                />

                {/* Bar 1: Emerald Green */}
                <rect x="8" y="13" width="44" height="8" rx="4" fill="#00A86B" />
                {/* Bar 2: Amber Yellow */}
                <rect x="8" y="25.5" width="51" height="8" rx="4" fill="#F59E0B" />
                {/* Bar 3: Emerald Green */}
                <rect x="8" y="38" width="36" height="8" rx="4" fill="#00A86B" />
                {/* Bar 4: Emerald Green */}
                <rect x="8" y="50.5" width="47" height="8" rx="4" fill="#10B981" />
              </svg>
            </div>
            <p className="mt-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug max-w-[170px]">
              Real rollover budgets &amp; savings goals
            </p>
          </div>

          {/* 3. Right: Slate circle with crisp white Padlock SVG */}
          <div className="flex flex-col items-center text-center">
            <div className="w-20 h-20 flex items-center justify-center">
              <svg
                className="w-18 h-18"
                viewBox="0 0 72 72"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <circle
                  cx="36"
                  cy="36"
                  r="27"
                  fill={retroDark ? '#1E293B' : '#334155'}
                  stroke={retroDark ? '#334155' : '#475569'}
                  strokeWidth="2"
                />
                {/* Padlock Shackle */}
                <path
                  d="M28.5 32V26.5C28.5 22.36 31.86 19 36 19C40.14 19 43.5 22.36 43.5 26.5V32"
                  stroke="#FFFFFF"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                {/* Padlock Body */}
                <rect x="24" y="32" width="24" height="19" rx="3.5" fill="#FFFFFF" />
                {/* Keyhole */}
                <circle cx="36" cy="39.5" r="2.2" fill={retroDark ? '#1E293B' : '#334155'} />
                <path
                  d="M36 41.2V45.5"
                  stroke={retroDark ? '#1E293B' : '#334155'}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <p className="mt-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug max-w-[170px]">
              Local-first &amp; 256-bit encrypted
            </p>
          </div>
        </div>

        {/* Bottom CTA & Security Seal */}
        <div className="mt-9">
          <button
            type="button"
            onClick={onOpenCreateAccount}
            data-testid="splash-create-account-btn"
            className="w-full max-w-md mx-auto py-3.5 px-6 text-sm font-bold tracking-wider uppercase text-[#0F172A] bg-[#F59E0B] hover:bg-[#d97706] rounded-md shadow-xs transition-colors cursor-pointer"
          >
            CREATE FREE ACCOUNT
          </button>

          <div className="mt-4">
            <button
              type="button"
              onClick={onEnterLocalDashboard}
              data-testid="splash-test-drive-btn"
              className="text-xs sm:text-sm font-semibold text-[#00A86B] dark:text-[#10B981] hover:underline transition-colors cursor-pointer"
            >
              Or test-drive the live dashboard first (Local Mode) →
            </button>
          </div>
        </div>

        {/* Bottom Security Seal Badge */}
        <div className="mt-8 pt-5 border-t border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-center gap-2 text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0" />
          <span>GREENBAR VERIFIED · 256-BIT ENCRYPTED CROSS-DEVICE SYNC</span>
        </div>
      </div>

      {/* Quiet Footer */}
      <div className="max-w-5xl w-full mx-auto text-center text-xs text-slate-400 dark:text-slate-500">
        © 2026 GreenBar. All rights reserved.
      </div>
    </div>
  );
};
