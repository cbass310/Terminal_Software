export type MobileStorePlatform = 'android' | 'ios';

export const MOBILE_STORE_PLATFORM_STORAGE_KEY = 'greenbar_mobile_store_platform_v1';

export const MOBILE_STORE_SYNC_MESSAGE =
  'Sign in to sync your GreenBar account and unlocked features.';

export interface PlatformDetectionEnv {
  search?: string;
  referrer?: string;
  capacitorNative?: boolean;
  hasWebkitMessageHandlers?: boolean;
  sessionStorage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

function normalizePlatformParam(raw: string | null): MobileStorePlatform | 'web' | null {
  if (!raw) return null;
  const val = raw.trim().toLowerCase();
  if (val === 'android' || val === 'ios') return val;
  if (val === 'web') return 'web';
  return null;
}

/**
 * Resolves the native mobile store wrapper environment (Google Play Android TWA or
 * Apple App Store iOS wrapper / Capacitor) or explicit QA query override
 * (`?platform=android` or `?platform=ios`, persisted in sessionStorage).
 *
 * Returns `null` for standard desktop/mobile web browsers and Windows/Microsoft Store PWAs.
 */
export function resolveMobileStorePlatform(env?: PlatformDetectionEnv): MobileStorePlatform | null {
  const hasBrowserWindow = typeof window !== 'undefined';
  const hasBrowserDoc = typeof document !== 'undefined';

  let storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null = null;
  if (env && 'sessionStorage' in env) {
    storage = env.sessionStorage ?? null;
  } else if (hasBrowserWindow) {
    try {
      storage = window.sessionStorage;
    } catch {
      storage = null;
    }
  }

  const search =
    env && typeof env.search === 'string'
      ? env.search
      : hasBrowserWindow
        ? window.location.search || ''
        : '';

  // 1. Manual / URL query override (?platform=android or ?platform=ios), persisted in sessionStorage
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const paramPlatform = normalizePlatformParam(params.get('platform'));
      if (paramPlatform === 'android' || paramPlatform === 'ios') {
        try {
          storage?.setItem(MOBILE_STORE_PLATFORM_STORAGE_KEY, paramPlatform);
        } catch {
          // ignore storage quota/privacy mode errors
        }
        return paramPlatform;
      }
      if (paramPlatform === 'web') {
        try {
          storage?.removeItem(MOBILE_STORE_PLATFORM_STORAGE_KEY);
        } catch {
          // ignore storage errors
        }
        return null;
      }
    } catch {
      // ignore URLSearchParams errors
    }
  }

  // 2. Persisted sessionStorage override from earlier in the session
  try {
    const stored = normalizePlatformParam(
      storage ? storage.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY) : null
    );
    if (stored === 'android' || stored === 'ios') {
      return stored;
    }
  } catch {
    // ignore storage errors
  }

  // 3. Android TWA: document.referrer starts with android-app://
  const referrer =
    env && typeof env.referrer === 'string'
      ? env.referrer
      : hasBrowserDoc
        ? document.referrer || ''
        : '';
  if (referrer.startsWith('android-app://')) {
    try {
      storage?.setItem(MOBILE_STORE_PLATFORM_STORAGE_KEY, 'android');
    } catch {
      // ignore storage errors
    }
    return 'android';
  }

  // 4. iOS App Store wrapper / Capacitor native shell
  const winAny = hasBrowserWindow
    ? (window as unknown as {
        Capacitor?: { isNativePlatform?: () => boolean };
        webkit?: { messageHandlers?: Record<string, unknown> };
      })
    : undefined;

  const isCapacitorNative =
    env && typeof env.capacitorNative === 'boolean'
      ? env.capacitorNative
      : Boolean(winAny?.Capacitor?.isNativePlatform?.());

  const hasWebkitHandlers =
    env && typeof env.hasWebkitMessageHandlers === 'boolean'
      ? env.hasWebkitMessageHandlers
      : Boolean(winAny?.webkit?.messageHandlers);

  if (isCapacitorNative || hasWebkitHandlers) {
    return 'ios';
  }

  return null;
}

/**
 * Returns `true` ONLY when GreenBar is running inside a Google Play (Android TWA)
 * or Apple App Store (iOS Capacitor / WKWebView wrapper) container, or when
 * `?platform=android` / `?platform=ios` testing override is active.
 */
export function isMobileStoreApp(env?: PlatformDetectionEnv): boolean {
  return resolveMobileStorePlatform(env) !== null;
}

/**
 * Call once on startup to capture `?platform=android` / `?platform=ios` or
 * `android-app://` referrer into `sessionStorage` before any history rewrites.
 */
export function initMobileStorePlatformDetection(): boolean {
  return isMobileStoreApp();
}
