import type { AudioPreferences, LicenceStatus, StudentProfile, YouTubeVideoRecord } from '../types';

export const LEGACY_KEYS = {
  PROFILE: 'engi_student_profile_v1',
  INSTALL_PROMPT_STATE: 'engi_install_prompt_state_v1',
  LICENCE: 'engi_licence_status_v1',
  MASTERY_THRESHOLD: 'engi_mastery_threshold_v1',
  DIAGNOSTIC_REPORT: 'engi_diagnostic_report_v1',
  AUDIO_PREFS: 'engi_audio_preferences_v1',
  LAST_VIDEO_ID: 'engi_last_watched_video_v1',
  CUSTOM_VIDEO_MAP: 'engi_custom_video_map_v1',
  RECENT_KB_IDS: 'engi_recent_kb_ids_v1',
} as const;

export const LEGACY_MIGRATION_OWNER_KEY = 'engi_legacy_migrated_to_uid_v1';

const USER_SCOPED_BASE_KEYS = [
  LEGACY_KEYS.PROFILE,
  LEGACY_KEYS.LICENCE,
  LEGACY_KEYS.MASTERY_THRESHOLD,
  LEGACY_KEYS.DIAGNOSTIC_REPORT,
  LEGACY_KEYS.AUDIO_PREFS,
  LEGACY_KEYS.LAST_VIDEO_ID,
  LEGACY_KEYS.CUSTOM_VIDEO_MAP,
  LEGACY_KEYS.RECENT_KB_IDS,
] as const;

let activePreferencesUid: string | null = null;

function getStorage(customStorage?: Storage): Storage | null {
  if (customStorage) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function getUidScopedKey(uid: string, baseKey: string): string {
  return `engi_u_${uid}_${baseKey}`;
}

export function setActivePreferencesUid(uid: string | null): void {
  activePreferencesUid = uid && uid.trim().length > 0 ? uid.trim() : null;
}

export function getActivePreferencesUid(): string | null {
  return activePreferencesUid;
}

/**
 * Safely copies pre-auth localStorage preferences into the first authenticated
 * user's UID-scoped namespace without deleting the original legacy keys.
 */
export function migrateLegacyPreferencesForUid(
  uid: string,
  customStorage?: Storage
): { migratedKeys: string[]; alreadyOwnedByOther: boolean } {
  const storage = getStorage(customStorage);
  if (!storage || !uid) {
    return { migratedKeys: [], alreadyOwnedByOther: false };
  }

  const owner = storage.getItem(LEGACY_MIGRATION_OWNER_KEY);
  if (owner && owner !== uid) {
    return { migratedKeys: [], alreadyOwnedByOther: true };
  }

  const migratedKeys: string[] = [];
  for (const baseKey of USER_SCOPED_BASE_KEYS) {
    const legacyVal = storage.getItem(baseKey);
    if (legacyVal === null) continue;
    const scoped = getUidScopedKey(uid, baseKey);
    if (storage.getItem(scoped) === null) {
      storage.setItem(scoped, legacyVal);
      migratedKeys.push(baseKey);
    }
  }

  return { migratedKeys, alreadyOwnedByOther: false };
}

export function getLegacyMigrationOwner(customStorage?: Storage): string | null {
  const storage = getStorage(customStorage);
  return storage ? storage.getItem(LEGACY_MIGRATION_OWNER_KEY) : null;
}

export function setLegacyMigrationOwner(uid: string, customStorage?: Storage): void {
  const storage = getStorage(customStorage);
  if (!storage || !uid) return;
  if (!storage.getItem(LEGACY_MIGRATION_OWNER_KEY)) {
    storage.setItem(LEGACY_MIGRATION_OWNER_KEY, uid);
  }
}

function readScopedItem(baseKey: string): string | null {
  const storage = getStorage();
  if (!storage || !activePreferencesUid) return null;
  return storage.getItem(getUidScopedKey(activePreferencesUid, baseKey));
}

function writeScopedItem(baseKey: string, value: string): void {
  const storage = getStorage();
  if (!storage || !activePreferencesUid) return;
  storage.setItem(getUidScopedKey(activePreferencesUid, baseKey), value);
}

function removeScopedItem(baseKey: string): void {
  const storage = getStorage();
  if (!storage || !activePreferencesUid) return;
  storage.removeItem(getUidScopedKey(activePreferencesUid, baseKey));
}

export function getStudentProfile(): StudentProfile | null {
  try {
    const raw = readScopedItem(LEGACY_KEYS.PROFILE);
    if (!raw) return null;
    return JSON.parse(raw) as StudentProfile;
  } catch {
    return null;
  }
}

export function saveStudentProfile(profile: StudentProfile): void {
  writeScopedItem(LEGACY_KEYS.PROFILE, JSON.stringify(profile));
}

export function updateLastActive(): void {
  const profile = getStudentProfile();
  if (profile) {
    saveStudentProfile({ ...profile, lastActiveAt: new Date().toISOString() });
  }
}

export function getInstallPromptDismissed(): boolean {
  const storage = getStorage();
  return storage ? storage.getItem(LEGACY_KEYS.INSTALL_PROMPT_STATE) === 'handled' : false;
}

export function markInstallPromptHandled(): void {
  const storage = getStorage();
  if (storage) {
    storage.setItem(LEGACY_KEYS.INSTALL_PROMPT_STATE, 'handled');
  }
}

export function getLicenceStatus(): LicenceStatus {
  try {
    const raw = readScopedItem(LEGACY_KEYS.LICENCE);
    if (raw) {
      const parsed = JSON.parse(raw) as LicenceStatus;
      if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() < Date.now()) {
        return { active: false, mode: 'locked', planName: 'Access Expired' };
      }
      return parsed;
    }
  } catch {
    // ignore corrupted storage
  }
  return {
    active: true,
    mode: 'licensed',
    planName: 'Engi Premium — Verified Student Access',
  };
}

export function saveLicenceStatus(status: LicenceStatus): void {
  writeScopedItem(LEGACY_KEYS.LICENCE, JSON.stringify(status));
}

export function getMasteryThreshold(): number {
  const raw = readScopedItem(LEGACY_KEYS.MASTERY_THRESHOLD);
  const val = Number(raw);
  return val >= 50 && val <= 100 ? val : 75;
}

export function setMasteryThreshold(val: number): void {
  const clamped = Math.min(100, Math.max(50, Math.round(val)));
  writeScopedItem(LEGACY_KEYS.MASTERY_THRESHOLD, String(clamped));
}

export function getRecentKnowledgeBaseIds(): string[] {
  try {
    const raw = readScopedItem(LEGACY_KEYS.RECENT_KB_IDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function recordRecentKnowledgeBaseId(articleId: string): string[] {
  const existing = getRecentKnowledgeBaseIds().filter((id) => id !== articleId);
  const next = [articleId, ...existing].slice(0, 8);
  try {
    writeScopedItem(LEGACY_KEYS.RECENT_KB_IDS, JSON.stringify(next));
  } catch {
    // ignore quota issues
  }
  return next;
}

export interface DiagnosticRecommendedReason {
  lessonId: number;
  reason: string;
}

export interface DiagnosticReportData {
  completedAt: string;
  grammarPercent: number;
  vocabPercent: number;
  readingPercent: number;
  writingPercent: number | null;
  writingAssessed?: boolean;
  writingWordCount?: number;
  writingInRecommendedRange?: boolean;
  writingChecklistCompleted?: number;
  writingChecklistTotal?: number;
  writingStatusLabel?: string;
  strongAreas: string[];
  weakAreas: string[];
  recommendedLessons: number[];
  recommendedReasons?: DiagnosticRecommendedReason[];
  summary: string;
}

export function normalizeDiagnosticReport(parsed: DiagnosticReportData): DiagnosticReportData {
  const writingAssessed =
    typeof parsed.writingAssessed === 'boolean'
      ? parsed.writingAssessed
      : parsed.writingPercent !== null && parsed.writingPercent > 0;
  const writingStatusLabel =
    parsed.writingStatusLabel ??
    (writingAssessed
      ? 'Self-assessment only — not examiner graded'
      : 'Optional sample skipped');
  return {
    ...parsed,
    writingAssessed,
    writingPercent: null,
    writingStatusLabel,
  };
}

export function getDiagnosticReport(): DiagnosticReportData | null {
  try {
    const raw = readScopedItem(LEGACY_KEYS.DIAGNOSTIC_REPORT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DiagnosticReportData;
    return normalizeDiagnosticReport(parsed);
  } catch {
    return null;
  }
}

export function saveDiagnosticReport(report: DiagnosticReportData): void {
  writeScopedItem(LEGACY_KEYS.DIAGNOSTIC_REPORT, JSON.stringify(report));
}

const DEFAULT_AUDIO_PREFS: AudioPreferences = {
  speed: 1.0,
  voiceURI: '',
  autoHighlight: true,
  lastMode: 'full',
};

export function getAudioPreferences(): AudioPreferences {
  try {
    const raw = readScopedItem(LEGACY_KEYS.AUDIO_PREFS);
    if (!raw) return DEFAULT_AUDIO_PREFS;
    const parsed = JSON.parse(raw) as Partial<AudioPreferences>;
    return {
      speed: typeof parsed.speed === 'number' && parsed.speed >= 0.5 && parsed.speed <= 2 ? parsed.speed : 1.0,
      voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
      autoHighlight: typeof parsed.autoHighlight === 'boolean' ? parsed.autoHighlight : true,
      lastMode: parsed.lastMode === 'section' || parsed.lastMode === 'revision' ? parsed.lastMode : 'full',
    };
  } catch {
    return DEFAULT_AUDIO_PREFS;
  }
}

export function saveAudioPreferences(prefs: AudioPreferences): void {
  try {
    writeScopedItem(LEGACY_KEYS.AUDIO_PREFS, JSON.stringify(prefs));
  } catch {
    // ignore storage quota issues
  }
}

export function getLastWatchedVideoId(): string | null {
  try {
    return readScopedItem(LEGACY_KEYS.LAST_VIDEO_ID);
  } catch {
    return null;
  }
}

export function setLastWatchedVideoId(videoId: string): void {
  try {
    writeScopedItem(LEGACY_KEYS.LAST_VIDEO_ID, videoId);
  } catch {
    // ignore
  }
}

export function getCustomVideoMapOverride(): YouTubeVideoRecord[] | null {
  try {
    const raw = readScopedItem(LEGACY_KEYS.CUSTOM_VIDEO_MAP);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as YouTubeVideoRecord[]) : null;
  } catch {
    return null;
  }
}

export function saveCustomVideoMapOverride(videos: YouTubeVideoRecord[]): void {
  writeScopedItem(LEGACY_KEYS.CUSTOM_VIDEO_MAP, JSON.stringify(videos));
}

export function clearCustomVideoMapOverride(): void {
  removeScopedItem(LEGACY_KEYS.CUSTOM_VIDEO_MAP);
}
