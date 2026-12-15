import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_MODE,
  THEME_STORAGE_KEY,
  getStoredThemeMode,
  normalizeThemeMode,
  saveThemeMode,
} from '../storage/theme';

test('normalizeThemeMode defaults unknown values to light and accepts dark', () => {
  assert.equal(DEFAULT_THEME_MODE, 'light');
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode(null), 'light');
  assert.equal(normalizeThemeMode(undefined), 'light');
  assert.equal(normalizeThemeMode('sepia'), 'light');
});

test('getStoredThemeMode and saveThemeMode safely read/persist in window.localStorage', () => {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;

  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };

  try {
    assert.equal(getStoredThemeMode(), 'light');
    saveThemeMode('dark');
    assert.equal(store.get(THEME_STORAGE_KEY), 'dark');
    assert.equal(getStoredThemeMode(), 'dark');

    saveThemeMode('light');
    assert.equal(store.get(THEME_STORAGE_KEY), 'light');
    assert.equal(getStoredThemeMode(), 'light');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
