import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectMobileStoreApp,
  isMobileStoreApp,
  MOBILE_STORE_PLATFORM_STORAGE_KEY,
  MOBILE_STORE_SYNC_MESSAGE,
} from './platform';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test('detectMobileStoreApp returns false on standard desktop/mobile web and Microsoft Store PWAs', () => {
  const storage = createMemoryStorage();
  assert.equal(
    detectMobileStoreApp({
      referrer: 'https://terminalsoftware.online/',
      search: '',
      win: {},
      storage,
    }),
    false
  );
  assert.equal(
    detectMobileStoreApp({
      referrer: 'ms-appx-web://terminalsoftware.greenbar/',
      search: '',
      win: {},
      storage,
    }),
    false
  );
  assert.equal(isMobileStoreApp(), false);
});

test('detectMobileStoreApp returns true for Android TWA referrer and persists to sessionStorage', () => {
  const storage = createMemoryStorage();
  assert.equal(
    detectMobileStoreApp({
      referrer: 'android-app://com.terminalsoftware.greenbar',
      search: '',
      win: {},
      storage,
    }),
    true
  );
  assert.equal(storage.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY), 'android');

  // Subsequent navigation where referrer is cleared stays true via sessionStorage
  assert.equal(
    detectMobileStoreApp({
      referrer: '',
      search: '',
      win: {},
      storage,
    }),
    true
  );
});

test('detectMobileStoreApp returns true for iOS Capacitor or webkit.messageHandlers wrapper', () => {
  const storage = createMemoryStorage();
  assert.equal(
    detectMobileStoreApp({
      referrer: '',
      search: '',
      win: { Capacitor: { isNativePlatform: () => true } },
      storage,
    }),
    true
  );
  assert.equal(
    detectMobileStoreApp({
      referrer: '',
      search: '',
      win: { webkit: { messageHandlers: { bridge: {} } } },
      storage,
    }),
    true
  );
  assert.equal(
    detectMobileStoreApp({
      referrer: '',
      search: '',
      win: { Capacitor: { isNativePlatform: () => false } },
      storage,
    }),
    false
  );
});

test('detectMobileStoreApp supports ?platform=android and ?platform=ios overrides with sessionStorage persistence', () => {
  const storageAndroid = createMemoryStorage();
  assert.equal(
    detectMobileStoreApp({
      referrer: '',
      search: '?autostart=1&platform=android',
      win: {},
      storage: storageAndroid,
    }),
    true
  );
  assert.equal(
    storageAndroid.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY),
    'android'
  );
  assert.equal(
    detectMobileStoreApp({
      referrer: '',
      search: '',
      win: {},
      storage: storageAndroid,
    }),
    true
  );

  const storageIOS = createMemoryStorage();
  assert.equal(
    detectMobileStoreApp({
      referrer: '',
      search: '?platform=ios',
      win: {},
      storage: storageIOS,
    }),
    true
  );
  assert.equal(storageIOS.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY), 'ios');
  assert.equal(
    detectMobileStoreApp({
      referrer: '',
      search: '',
      win: {},
      storage: storageIOS,
    }),
    true
  );

  // Explicit ?platform=web clears persisted override
  assert.equal(
    detectMobileStoreApp({
      referrer: '',
      search: '?platform=web',
      win: {},
      storage: storageIOS,
    }),
    false
  );
  assert.equal(storageIOS.getItem(MOBILE_STORE_PLATFORM_STORAGE_KEY), null);
});

test('MOBILE_STORE_SYNC_MESSAGE uses exact neutral App Store / Play Store compliant phrasing', () => {
  assert.equal(
    MOBILE_STORE_SYNC_MESSAGE,
    'Sign in to sync your GreenBar account and unlocked features.'
  );
});
