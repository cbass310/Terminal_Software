export const MOBILE_STORE_PLATFORM_STORAGE_KEY = 'greenbar_mobile_store_platform';

export const MOBILE_STORE_SYNC_MESSAGE =
  'Sign in to sync your GreenBar account and unlocked features.';

export interface MobileStoreDetectionEnv {
  referrer?: string;
  search?: string;
  win?: {
    Capacitor?: {
      isNativePlatform?: () => boolean;
    };
    webkit?: {
      messageHandlers?: unknown;
    };
  };
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

/**
 * Pure, testable core for `isMobileStoreApp()`.
 * Returns `true` ONLY when running inside:
 *  - Android TWA (`document.referrer.startsWith('android-app://')`)
 *  - iOS App Store wrapper / Capacitor (`window.Capacitor?.isNativePlatform?.()` or `window.webkit?.messageHandlers`)
 *  - Manual/URL override (`?platform=android` or `?platform=ios`, persisted in `sessionStorage`)
 *
 * Returns `false` for regular mobile/desktop browsers (Chrome, Safari, Edge) and Windows/Microsoft Store PWAs.
 */
export function detectMobileStoreApp(env: MobileStoreDetectionEnv): boolean {
  const { referrer = '', search = '', win, storage } = env;

  // 1. Check URL override (?platform=android or ?platform=ios) and persist to sessionStorage
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const platformParam = (params.get('platform') || '').trim().toLowerCase();
      if (platformParam === 'android' || platformParam === 'ios') {
        try {
          storage?.setItem(MOBILE_STORE_PLATFORM_STORAGE_KEY, platformParam);
        } catch {
          // ignore storage quota/privacy errors
        }
        return true;
      }
      if (platformParam === 'web' || platformParam === 'desktop') {
        try {
          storage?.removeItem(MOBILE_STORE_PLATFORM_STORAGE_KEY);
        } catch {
          // ignore storage errors
        }
      }
    } catch {
      // ignore invalid query strings
    }
  }

  // 2. Check persisted sessionStorage override (from initial load or Android TWA launch)
  try {
    const persisted = (storage?.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY) || '')
      .trim()
      .toLowerCase();
    if (persisted === 'android' || persisted === 'ios') {
      return true;
    }
  } catch {
    // ignore storage access errors
  }

  // 3. Android Trusted Web Activity (Google Play TWA)
  if (typeof referrer === 'string' && referrer.startsWith('android-app://')) {
    try {
      storage?.setItem(MOBILE_STORE_PLATFORM_STORAGE_KEY, 'android');
    } catch {
      // ignore storage errors
    }
    return true;
  }

  // 4. iOS App Store WKWebView wrapper / Capacitor native shell
  if (
    Boolean(
      win?.Capacitor?.isNativePlatform?.() || win?.webkit?.messageHandlers
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Detects whether GreenBar is currently running inside an Apple App Store (iOS)
 * or Google Play (Android TWA) mobile store wrapper.
 */
export function isMobileStoreApp(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  let storage: Storage | null = null;
  try {
    storage = window.sessionStorage;
  } catch {
    storage = null;
  }

  const typedWindow = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    webkit?: { messageHandlers?: unknown };
  };

  return detectMobileStoreApp({
    referrer: typeof document !== 'undefined' ? document.referrer : '',
    search: window.location?.search || '',
    win: typedWindow,
    storage,
  });
}
