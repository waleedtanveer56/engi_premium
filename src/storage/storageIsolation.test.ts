import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { db, getUidDbName, LEGACY_DB_NAME } from './db';
import {
  getAudioPreferences,
  getMasteryThreshold,
  getStudentProfile,
  getUidScopedKey,
  LEGACY_KEYS,
  LEGACY_MIGRATION_OWNER_KEY,
  migrateLegacyPreferencesForUid,
  saveAudioPreferences,
  saveStudentProfile,
  setActivePreferencesUid,
  setLegacyMigrationOwner,
  setMasteryThreshold,
} from './preferences';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('UID-Partitioned Student Storage & Non-Destructive Legacy Migration', () => {
  it('migrates legacy localStorage preferences once without deleting original keys and isolates per UID', () => {
    const legacyProfile = JSON.stringify({
      fullName: 'Ayesha Legacy',
      crn: '778899',
      createdAt: '2026-01-01T00:00:00.000Z',
      lastActiveAt: '2026-01-02T00:00:00.000Z',
      targetExamDate: '2026-06-01',
      dailyTargetMinutes: 60,
      studyPace: 'eight-week',
    });

    const storage = createMemoryStorage({
      [LEGACY_KEYS.PROFILE]: legacyProfile,
      [LEGACY_KEYS.MASTERY_THRESHOLD]: '85',
    });

    // First authenticated user claims legacy local preferences cleanly
    const first = migrateLegacyPreferencesForUid('uid-first-student', storage);
    setLegacyMigrationOwner('uid-first-student', storage);
    assert.deepEqual(first.alreadyOwnedByOther, false);
    assert.ok(first.migratedKeys.includes(LEGACY_KEYS.PROFILE));
    assert.ok(first.migratedKeys.includes(LEGACY_KEYS.MASTERY_THRESHOLD));

    // Legacy keys MUST NOT be deleted
    assert.equal(storage.getItem(LEGACY_KEYS.PROFILE), legacyProfile);
    assert.equal(storage.getItem(LEGACY_KEYS.MASTERY_THRESHOLD), '85');
    assert.equal(
      storage.getItem(getUidScopedKey('uid-first-student', LEGACY_KEYS.PROFILE)),
      legacyProfile
    );
    assert.equal(storage.getItem(LEGACY_MIGRATION_OWNER_KEY), 'uid-first-student');

    // Second student on the same browser MUST NOT inherit the first user's legacy data
    const second = migrateLegacyPreferencesForUid('uid-second-student', storage);
    assert.equal(second.alreadyOwnedByOther, true);
    assert.equal(second.migratedKeys.length, 0);
    assert.equal(storage.getItem(getUidScopedKey('uid-second-student', LEGACY_KEYS.PROFILE)), null);
  });

  it('isolates live preference reads/writes by active UID and locks db when signed out', () => {
    const mockStorage = createMemoryStorage();
    (globalThis as unknown as { window?: { localStorage: Storage } }).window = {
      localStorage: mockStorage,
    };

    try {
      // Locked state throws if IndexedDB is accessed before authentication
      assert.throws(() => db.lessonProgress, /locked/i);

      setActivePreferencesUid('uid-alpha');
      saveStudentProfile({
        uid: 'uid-alpha',
        email: 'alpha@example.com',
        fullName: 'Alpha Student',
        crn: '111111',
        createdAt: '2026-03-01T00:00:00.000Z',
        lastActiveAt: '2026-03-01T00:00:00.000Z',
        targetExamDate: '2026-08-01',
        dailyTargetMinutes: 45,
        studyPace: 'eight-week',
      });
      setMasteryThreshold(80);
      saveAudioPreferences({
        speed: 1.25,
        voiceURI: 'Google UK English',
        autoHighlight: false,
        lastMode: 'revision',
      });

      // Switch to second student on same device
      setActivePreferencesUid('uid-beta');
      assert.equal(getStudentProfile(), null);
      assert.equal(getMasteryThreshold(), 75);
      assert.equal(getAudioPreferences().speed, 1.0);

      // Switch back to Alpha: Alpha's data is intact
      setActivePreferencesUid('uid-alpha');
      assert.equal(getStudentProfile()?.fullName, 'Alpha Student');
      assert.equal(getMasteryThreshold(), 80);
      assert.equal(getAudioPreferences().speed, 1.25);

      // Sign out clears active UID
      setActivePreferencesUid(null);
      assert.equal(getStudentProfile(), null);

      // Partitioned IndexedDB names stay distinct per UID and separate from legacy DB
      assert.equal(getUidDbName('uid-alpha'), 'EngiPremiumLocalDB_uid_uid-alpha');
      assert.equal(getUidDbName('uid-beta'), 'EngiPremiumLocalDB_uid_uid-beta');
      assert.notEqual(getUidDbName('uid-alpha'), LEGACY_DB_NAME);
    } finally {
      setActivePreferencesUid(null);
      delete (globalThis as unknown as { window?: { localStorage: Storage } }).window;
    }
  });
});
