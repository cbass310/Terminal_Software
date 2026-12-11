import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isMobileStoreApp,
  resolveMobileStorePlatform,
  MOBILE_STORE_PLATFORM_STORAGE_KEY,
} from './platform';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, val: string) => {
      map.set(key, String(val));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test('isMobileStoreApp returns false for regular desktop, mobile web, and Microsoft Store PWAs', () => {
  const storage = createMemoryStorage();
  assert.equal(
    isMobileStoreApp({
      search: '',
      referrer: 'https://terminalsoftware.online/greenbar.html',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: storage,
    }),
    false
  );
  assert.equal(
    isMobileStoreApp({
      search: '',
      referrer: '',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: storage,
    }),
    false
  );
  assert.equal(
    isMobileStoreApp({
      search: '?platform=windows',
      referrer: 'https://apps.microsoft.com/',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: storage,
    }),
    false
  );
});

test('isMobileStoreApp detects Android TWA via android-app:// document.referrer and persists across navigation', () => {
  const storage = createMemoryStorage();
  assert.equal(
    resolveMobileStorePlatform({
      search: '',
      referrer: 'android-app://online.terminalsoftware.greenbar',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: storage,
    }),
    'android'
  );
  assert.equal(storage.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY), 'android');

  // Subsequent navigation where referrer is cleared still stays in mobile store mode
  assert.equal(
    isMobileStoreApp({
      search: '',
      referrer: '',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: storage,
    }),
    true
  );
});

test('isMobileStoreApp detects iOS App Store wrappers via Capacitor native or webkit.messageHandlers', () => {
  const storage = createMemoryStorage();
  assert.equal(
    isMobileStoreApp({
      search: '',
      referrer: '',
      capacitorNative: true,
      hasWebkitMessageHandlers: false,
      sessionStorage: storage,
    }),
    true
  );
  assert.equal(
    isMobileStoreApp({
      search: '',
      referrer: '',
      capacitorNative: false,
      hasWebkitMessageHandlers: true,
      sessionStorage: storage,
    }),
    true
  );
});

test('isMobileStoreApp honors ?platform=android and ?platform=ios URL overrides and persists them in sessionStorage', () => {
  const androidStorage = createMemoryStorage();
  assert.equal(
    resolveMobileStorePlatform({
      search: '?platform=android',
      referrer: '',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: androidStorage,
    }),
    'android'
  );
  assert.equal(androidStorage.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY), 'android');
  assert.equal(
    isMobileStoreApp({
      search: '',
      referrer: '',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: androidStorage,
    }),
    true
  );

  const iosStorage = createMemoryStorage();
  assert.equal(
    resolveMobileStorePlatform({
      search: '?foo=1&platform=ios',
      referrer: '',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: iosStorage,
    }),
    'ios'
  );
  assert.equal(iosStorage.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY), 'ios');
  assert.equal(
    isMobileStoreApp({
      search: '',
      referrer: '',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: iosStorage,
    }),
    true
  );

  // ?platform=web clears sessionStorage override
  assert.equal(
    isMobileStoreApp({
      search: '?platform=web',
      referrer: '',
      capacitorNative: false,
      hasWebkitMessageHandlers: false,
      sessionStorage: iosStorage,
    }),
    false
  );
  assert.equal(iosStorage.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY), null);
});
