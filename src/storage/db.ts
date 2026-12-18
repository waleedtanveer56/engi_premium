import Dexie, { type Table } from 'dexie';
import type {
  ActiveExamSession,
  BackupPayload,
  BookmarkRecord,
  ErrorRecord,
  LessonProgressRecord,
  MockAttemptRecord,
  QuizAttemptRecord,
  SavedPhraseRecord,
  StudentNoteRecord,
  StudyActivityRecord,
  VideoProgressRecord,
  VideoWatchStatus,
  VocabularyLearningStatus,
  VocabularyPracticeFormat,
  VocabularyProgressRecord,
  VocabularyReviewHistoryRecord,
  VocabularySavedRecord,
  WritingDraftRecord,
  WritingSubmissionRecord,
} from '../types';
import { getLocalDateKey } from '../utils/date';
import {
  getLegacyMigrationOwner,
  getStudentProfile,
  migrateLegacyPreferencesForUid,
  saveStudentProfile,
  setActivePreferencesUid,
  setLegacyMigrationOwner,
} from './preferences';

interface LegacyAICacheEntry {
  cacheKey: string;
  responseJson: string;
  createdAt: string;
}

export const LEGACY_DB_NAME = 'EngiPremiumLocalDB';

export function getUidDbName(uid: string): string {
  return `EngiPremiumLocalDB_uid_${uid}`;
}

export class EngiPremiumDB extends Dexie {
  lessonProgress!: Table<LessonProgressRecord, number>;
  quizAttempts!: Table<QuizAttemptRecord, number>;
  mockAttempts!: Table<MockAttemptRecord, number>;
  activeExamSessions!: Table<ActiveExamSession, string>;
  errorRecords!: Table<ErrorRecord, number>;
  studentNotes!: Table<StudentNoteRecord, number>;
  bookmarks!: Table<BookmarkRecord, number>;
  writingSubmissions!: Table<WritingSubmissionRecord, number>;
  studyActivity!: Table<StudyActivityRecord, string>;
  aiCache!: Table<LegacyAICacheEntry, string>;
  videoProgress!: Table<VideoProgressRecord, string>;
  writingDrafts!: Table<WritingDraftRecord, number>;
  savedPhrases!: Table<SavedPhraseRecord, string>;
  vocabularyProgress!: Table<VocabularyProgressRecord, string>;
  vocabularySaved!: Table<VocabularySavedRecord, string>;
  vocabularyReviewHistory!: Table<VocabularyReviewHistoryRecord, number>;

  constructor(dbName: string = LEGACY_DB_NAME) {
    super(dbName);
    this.version(1).stores({
      lessonProgress: 'lessonId, mastered, lastVisitedAt',
      quizAttempts: '++id, source, sourceId, skill, completedAt',
      mockAttempts: '++id, mockId, completedAt',
      activeExamSessions: 'examId, updatedAt',
      errorRecords: '++id, questionId, skill, topic, lessonId, resolved, lastAttemptAt',
      studentNotes: 'lessonId, updatedAt',
      bookmarks: '++id, lessonId, createdAt',
      writingSubmissions: '++id, taskType, lessonId, createdAt',
      studyActivity: 'date',
      aiCache: 'cacheKey, createdAt',
    });
    // Non-destructive v2 schema upgrade
    this.version(2).stores({
      lessonProgress: 'lessonId, mastered, lastVisitedAt',
      quizAttempts: '++id, source, sourceId, skill, completedAt',
      mockAttempts: '++id, mockId, completedAt',
      activeExamSessions: 'examId, updatedAt',
      errorRecords: '++id, questionId, skill, topic, lessonId, resolved, lastAttemptAt',
      studentNotes: 'lessonId, updatedAt',
      bookmarks: '++id, lessonId, createdAt',
      writingSubmissions: '++id, taskType, lessonId, createdAt',
      studyActivity: 'date',
      aiCache: 'cacheKey, createdAt',
      videoProgress: 'videoId, status, updatedAt',
    });
    // Non-destructive v3 schema upgrade: adds writingDrafts and savedPhrases while preserving existing stores intact
    this.version(3).stores({
      lessonProgress: 'lessonId, mastered, lastVisitedAt',
      quizAttempts: '++id, source, sourceId, skill, completedAt',
      mockAttempts: '++id, mockId, completedAt',
      activeExamSessions: 'examId, updatedAt',
      errorRecords: '++id, questionId, skill, topic, lessonId, resolved, lastAttemptAt',
      studentNotes: 'lessonId, updatedAt',
      bookmarks: '++id, lessonId, createdAt',
      writingSubmissions: '++id, taskType, lessonId, createdAt',
      studyActivity: 'date',
      aiCache: 'cacheKey, createdAt',
      videoProgress: 'videoId, status, updatedAt',
      writingDrafts: '++id, promptId, part, updatedAt',
      savedPhrases: 'phraseId, category, savedAt',
    });
    // Non-destructive v4 schema upgrade: adds Vocabulary Library tracking tables
    this.version(4).stores({
      lessonProgress: 'lessonId, mastered, lastVisitedAt',
      quizAttempts: '++id, source, sourceId, skill, completedAt',
      mockAttempts: '++id, mockId, completedAt',
      activeExamSessions: 'examId, updatedAt',
      errorRecords: '++id, questionId, skill, topic, lessonId, resolved, lastAttemptAt',
      studentNotes: 'lessonId, updatedAt',
      bookmarks: '++id, lessonId, createdAt',
      writingSubmissions: '++id, taskType, lessonId, createdAt',
      studyActivity: 'date',
      aiCache: 'cacheKey, createdAt',
      videoProgress: 'videoId, status, updatedAt',
      writingDrafts: '++id, promptId, part, updatedAt',
      savedPhrases: 'phraseId, category, savedAt',
      vocabularyProgress: 'wordId, status, nextReviewAt, lastReviewedAt',
      vocabularySaved: 'wordId, savedAt',
      vocabularyReviewHistory: '++id, wordId, mode, reviewedAt',
    });
  }
}

let activeDb: EngiPremiumDB | null = null;
let activeDbUid: string | null = null;
let activationPromise: Promise<void> | null = null;

async function migrateLegacyIndexedDbForUid(uid: string, targetDb: EngiPremiumDB): Promise<void> {
  const existingOwner = getLegacyMigrationOwner();
  if (existingOwner) {
    return;
  }

  migrateLegacyPreferencesForUid(uid);

  try {
    const legacyExists = await Dexie.exists(LEGACY_DB_NAME);
    if (!legacyExists) {
      setLegacyMigrationOwner(uid);
      return;
    }

    const [
      existingLessonCount,
      existingQuizCount,
      existingMockCount,
      existingErrorCount,
      existingNoteCount,
      existingVocabCount,
    ] = await Promise.all([
      targetDb.lessonProgress.count(),
      targetDb.quizAttempts.count(),
      targetDb.mockAttempts.count(),
      targetDb.errorRecords.count(),
      targetDb.studentNotes.count(),
      targetDb.vocabularyProgress.count(),
    ]);

    const targetAlreadyPopulated =
      existingLessonCount +
        existingQuizCount +
        existingMockCount +
        existingErrorCount +
        existingNoteCount +
        existingVocabCount >
      0;

    if (targetAlreadyPopulated) {
      setLegacyMigrationOwner(uid);
      return;
    }

    const legacyDb = new EngiPremiumDB(LEGACY_DB_NAME);
    try {
      await legacyDb.open();
      const [
        lessonProgress,
        quizAttempts,
        mockAttempts,
        activeExamSessions,
        errorRecords,
        studentNotes,
        bookmarks,
        writingSubmissions,
        studyActivity,
        videoProgress,
        writingDrafts,
        savedPhrases,
        vocabularyProgress,
        vocabularySaved,
        vocabularyReviewHistory,
      ] = await Promise.all([
        legacyDb.lessonProgress.toArray(),
        legacyDb.quizAttempts.toArray(),
        legacyDb.mockAttempts.toArray(),
        legacyDb.activeExamSessions.toArray(),
        legacyDb.errorRecords.toArray(),
        legacyDb.studentNotes.toArray(),
        legacyDb.bookmarks.toArray(),
        legacyDb.writingSubmissions.toArray(),
        legacyDb.studyActivity.toArray(),
        legacyDb.videoProgress.toArray(),
        legacyDb.writingDrafts.toArray(),
        legacyDb.savedPhrases.toArray(),
        legacyDb.vocabularyProgress.toArray(),
        legacyDb.vocabularySaved.toArray(),
        legacyDb.vocabularyReviewHistory.toArray(),
      ]);

      await targetDb.transaction(
        'rw',
        [
          targetDb.lessonProgress,
          targetDb.quizAttempts,
          targetDb.mockAttempts,
          targetDb.activeExamSessions,
          targetDb.errorRecords,
          targetDb.studentNotes,
          targetDb.bookmarks,
          targetDb.writingSubmissions,
          targetDb.studyActivity,
          targetDb.videoProgress,
          targetDb.writingDrafts,
          targetDb.savedPhrases,
          targetDb.vocabularyProgress,
          targetDb.vocabularySaved,
          targetDb.vocabularyReviewHistory,
        ],
        async () => {
          if (lessonProgress.length) await targetDb.lessonProgress.bulkPut(lessonProgress);
          if (quizAttempts.length) await targetDb.quizAttempts.bulkAdd(quizAttempts.map(({ id: _id, ...r }) => r));
          if (mockAttempts.length) await targetDb.mockAttempts.bulkAdd(mockAttempts.map(({ id: _id, ...r }) => r));
          if (activeExamSessions.length) await targetDb.activeExamSessions.bulkPut(activeExamSessions);
          if (errorRecords.length) await targetDb.errorRecords.bulkAdd(errorRecords.map(({ id: _id, ...r }) => r));
          if (studentNotes.length) await targetDb.studentNotes.bulkPut(studentNotes);
          if (bookmarks.length) await targetDb.bookmarks.bulkAdd(bookmarks.map(({ id: _id, ...r }) => r));
          if (writingSubmissions.length) await targetDb.writingSubmissions.bulkAdd(writingSubmissions.map(({ id: _id, ...r }) => r));
          if (studyActivity.length) await targetDb.studyActivity.bulkPut(studyActivity);
          if (videoProgress.length) await targetDb.videoProgress.bulkPut(videoProgress);
          if (writingDrafts.length) await targetDb.writingDrafts.bulkAdd(writingDrafts.map(({ id: _id, ...r }) => r));
          if (savedPhrases.length) await targetDb.savedPhrases.bulkPut(savedPhrases);
          if (vocabularyProgress.length) await targetDb.vocabularyProgress.bulkPut(vocabularyProgress);
          if (vocabularySaved.length) await targetDb.vocabularySaved.bulkPut(vocabularySaved);
          if (vocabularyReviewHistory.length) {
            await targetDb.vocabularyReviewHistory.bulkAdd(vocabularyReviewHistory.map(({ id: _id, ...r }) => r));
          }
        }
      );

      setLegacyMigrationOwner(uid);
    } finally {
      legacyDb.close();
    }
  } catch {
    // Non-destructive: never delete legacy data even if migration fails transiently
  }
}

export async function activateStudentStorage(uid: string): Promise<void> {
  const cleanUid = uid.trim();
  if (!cleanUid) {
    throw new Error('Cannot activate student storage without a valid Firebase UID.');
  }

  if (activeDb && activeDbUid === cleanUid) {
    setActivePreferencesUid(cleanUid);
    return;
  }

  if (activationPromise) {
    await activationPromise;
    if (activeDb && activeDbUid === cleanUid) {
      return;
    }
  }

  activationPromise = (async () => {
    if (activeDb) {
      activeDb.close();
      activeDb = null;
      activeDbUid = null;
    }

    setActivePreferencesUid(cleanUid);
    const nextDb = new EngiPremiumDB(getUidDbName(cleanUid));
    await nextDb.open();
    await migrateLegacyIndexedDbForUid(cleanUid, nextDb);
    activeDb = nextDb;
    activeDbUid = cleanUid;
  })();

  try {
    await activationPromise;
  } finally {
    activationPromise = null;
  }
}

export function deactivateStudentStorage(): void {
  setActivePreferencesUid(null);
  if (activeDb) {
    activeDb.close();
    activeDb = null;
  }
  activeDbUid = null;
}

export function getActiveStorageUid(): string | null {
  return activeDbUid;
}

export const db: EngiPremiumDB = new Proxy({} as EngiPremiumDB, {
  get(_target, prop) {
    if (!activeDb) {
      throw new Error('Student local database is locked until authentication is verified.');
    }
    const value = Reflect.get(activeDb, prop, activeDb);
    return typeof value === 'function' ? value.bind(activeDb) : value;
  },
});

export async function getAllVideoProgress(): Promise<Record<string, VideoProgressRecord>> {
  const rows = await db.videoProgress.toArray();
  const map: Record<string, VideoProgressRecord> = {};
  for (const row of rows) {
    map[row.videoId] = row;
  }
  return map;
}

export async function upsertVideoProgress(
  videoId: string,
  patch: Partial<Omit<VideoProgressRecord, 'videoId'>> & { status?: VideoWatchStatus }
): Promise<VideoProgressRecord> {
  const existing = await db.videoProgress.get(videoId);
  const now = new Date().toISOString();
  const next: VideoProgressRecord = {
    videoId,
    status: existing?.status ?? 'not_started',
    watchedSeconds: existing?.watchedSeconds ?? 0,
    durationSeconds: existing?.durationSeconds ?? 0,
    updatedAt: now,
    ...patch,
  };
  if (existing?.status === 'completed' && patch.status === 'watching') {
    next.status = 'completed';
  }
  await db.videoProgress.put(next);
  return next;
}

export async function saveWritingDraft(
  draft: Omit<WritingDraftRecord, 'createdAt' | 'updatedAt'> & { createdAt?: string }
): Promise<WritingDraftRecord> {
  const now = new Date().toISOString();
  if (draft.id !== undefined) {
    const existing = await db.writingDrafts.get(draft.id);
    const updated: WritingDraftRecord = {
      ...draft,
      createdAt: existing?.createdAt ?? draft.createdAt ?? now,
      updatedAt: now,
    };
    await db.writingDrafts.put(updated);
    return updated;
  }
  const toInsert: WritingDraftRecord = {
    ...draft,
    createdAt: draft.createdAt ?? now,
    updatedAt: now,
  };
  const newId = await db.writingDrafts.add(toInsert);
  return { ...toInsert, id: newId };
}

export async function deleteWritingDraft(id: number): Promise<void> {
  await db.writingDrafts.delete(id);
}

export async function toggleSavedPhrase(
  item: Omit<SavedPhraseRecord, 'savedAt'>
): Promise<boolean> {
  const existing = await db.savedPhrases.get(item.phraseId);
  if (existing) {
    await db.savedPhrases.delete(item.phraseId);
    return false;
  }
  await db.savedPhrases.put({
    ...item,
    savedAt: new Date().toISOString(),
  });
  return true;
}

export async function recordStudyActivity(minutesDelta: number, questionsDelta: number, lessonId?: number) {
  const today = getLocalDateKey();
  const existing = await db.studyActivity.get(today);
  if (existing) {
    const lessons =
      lessonId && !existing.lessonsTouched.includes(lessonId)
        ? [...existing.lessonsTouched, lessonId]
        : existing.lessonsTouched;
    await db.studyActivity.put({
      date: today,
      minutesStudied: existing.minutesStudied + minutesDelta,
      questionsAnswered: existing.questionsAnswered + questionsDelta,
      lessonsTouched: lessons,
    });
  } else {
    await db.studyActivity.put({
      date: today,
      minutesStudied: Math.max(0, minutesDelta),
      questionsAnswered: questionsDelta,
      lessonsTouched: lessonId ? [lessonId] : [],
    });
  }
}

export async function logMistakeToNotebook(
  entry: Omit<ErrorRecord, 'id' | 'mistakeCount' | 'lastAttemptAt' | 'resolved'>
) {
  const existing = await db.errorRecords.where('questionId').equals(entry.questionId).first();
  const now = new Date().toISOString();
  if (existing && existing.id !== undefined) {
    await db.errorRecords.update(existing.id, {
      studentAnswer: entry.studentAnswer,
      mistakeCount: existing.mistakeCount + 1,
      lastAttemptAt: now,
      resolved: false,
    });
  } else {
    await db.errorRecords.add({
      ...entry,
      mistakeCount: 1,
      lastAttemptAt: now,
      resolved: false,
    });
  }
}

export async function updateLessonProgress(
  lessonId: number,
  patch: Partial<Omit<LessonProgressRecord, 'lessonId'>>,
  masteryThreshold = 75
) {
  const now = new Date().toISOString();
  const existing = await db.lessonProgress.get(lessonId);
  const merged: LessonProgressRecord = {
    lessonId,
    readCompleted: existing?.readCompleted ?? false,
    guidedCompleted: existing?.guidedCompleted ?? false,
    independentCompleted: existing?.independentCompleted ?? false,
    quizCompleted: existing?.quizCompleted ?? false,
    bestQuizScore: existing?.bestQuizScore ?? 0,
    quizAttempts: existing?.quizAttempts ?? 0,
    mastered: existing?.mastered ?? false,
    lastVisitedAt: now,
    ...patch,
  };

  if (patch.bestQuizScore !== undefined) {
    merged.bestQuizScore = Math.max(existing?.bestQuizScore ?? 0, patch.bestQuizScore);
  }

  merged.mastered =
    merged.readCompleted &&
    merged.guidedCompleted &&
    merged.independentCompleted &&
    merged.quizCompleted &&
    merged.bestQuizScore >= masteryThreshold;

  await db.lessonProgress.put(merged);
  return merged;
}

export async function getAllVocabularyProgress(): Promise<Record<string, VocabularyProgressRecord>> {
  const rows = await db.vocabularyProgress.toArray();
  const map: Record<string, VocabularyProgressRecord> = {};
  for (const r of rows) {
    map[r.wordId] = r;
  }
  return map;
}

export async function getAllSavedVocabularyIds(): Promise<Set<string>> {
  const rows = await db.vocabularySaved.toArray();
  return new Set(rows.map((r) => r.wordId));
}

export async function toggleSavedVocabularyWord(wordId: string): Promise<boolean> {
  const existing = await db.vocabularySaved.get(wordId);
  if (existing) {
    await db.vocabularySaved.delete(wordId);
    return false;
  }
  await db.vocabularySaved.put({
    wordId,
    savedAt: new Date().toISOString(),
  });
  return true;
}

export async function saveMultipleVocabularyWords(wordIds: string[]): Promise<void> {
  const now = new Date().toISOString();
  const records: VocabularySavedRecord[] = wordIds.map((wordId) => ({
    wordId,
    savedAt: now,
  }));
  await db.vocabularySaved.bulkPut(records);
}

export async function setVocabularyWordStatus(
  wordId: string,
  status: VocabularyLearningStatus
): Promise<VocabularyProgressRecord> {
  const existing = await db.vocabularyProgress.get(wordId);
  const now = new Date().toISOString();
  const next: VocabularyProgressRecord = {
    wordId,
    status,
    stage:
      status === 'new'
        ? 0
        : status === 'mastered'
        ? Math.max(existing?.stage ?? 0, 5)
        : status === 'known'
        ? Math.max(existing?.stage ?? 0, 2)
        : Math.max(existing?.stage ?? 0, 1),
    reviewCount: existing?.reviewCount ?? 0,
    correctCount: existing?.correctCount ?? 0,
    incorrectCount: existing?.incorrectCount ?? 0,
    lastReviewedAt: existing?.lastReviewedAt,
    nextReviewAt:
      status === 'learning'
        ? now
        : existing?.nextReviewAt,
    masteredSuggested: status === 'mastered' ? false : existing?.masteredSuggested,
    updatedAt: now,
  };
  await db.vocabularyProgress.put(next);
  return next;
}

export async function recordVocabularyOutcome(
  wordId: string,
  correct: boolean,
  mode: VocabularyPracticeFormat,
  computeNextProgress: (
    existing: VocabularyProgressRecord | undefined,
    wordId: string,
    correct: boolean,
    nowIso: string
  ) => { next: VocabularyProgressRecord; previousStage: number; nextStage: number }
): Promise<VocabularyProgressRecord> {
  const existing = await db.vocabularyProgress.get(wordId);
  const now = new Date().toISOString();
  const { next, previousStage, nextStage } = computeNextProgress(existing, wordId, correct, now);
  await db.transaction('rw', [db.vocabularyProgress, db.vocabularyReviewHistory], async () => {
    await db.vocabularyProgress.put(next);
    await db.vocabularyReviewHistory.add({
      wordId,
      mode,
      correct,
      reviewedAt: now,
      previousStage,
      nextStage,
    });
  });
  return next;
}

export async function exportLocalBackup(): Promise<BackupPayload> {
  const [
    lessonProgress,
    quizAttempts,
    mockAttempts,
    errorRecords,
    studentNotes,
    bookmarks,
    writingSubmissions,
    studyActivity,
    videoProgress,
    writingDrafts,
    savedPhrases,
    vocabularyProgress,
    vocabularySaved,
    vocabularyReviewHistory,
  ] = await Promise.all([
    db.lessonProgress.toArray(),
    db.quizAttempts.toArray(),
    db.mockAttempts.toArray(),
    db.errorRecords.toArray(),
    db.studentNotes.toArray(),
    db.bookmarks.toArray(),
    db.writingSubmissions.toArray(),
    db.studyActivity.toArray(),
    db.videoProgress.toArray(),
    db.writingDrafts.toArray(),
    db.savedPhrases.toArray(),
    db.vocabularyProgress.toArray(),
    db.vocabularySaved.toArray(),
    db.vocabularyReviewHistory.toArray(),
  ]);

  return {
    schemaVersion: 4,
    exportedAt: new Date().toISOString(),
    app: 'ENGI_PREMIUM',
    profile: getStudentProfile(),
    lessonProgress,
    quizAttempts,
    mockAttempts,
    errorRecords,
    studentNotes,
    bookmarks,
    writingSubmissions,
    studyActivity,
    videoProgress,
    writingDrafts,
    savedPhrases,
    vocabularyProgress,
    vocabularySaved,
    vocabularyReviewHistory,
  };
}

export async function importLocalBackup(payload: BackupPayload): Promise<void> {
  if (payload.profile) {
    const existing = getStudentProfile();
    saveStudentProfile({
      ...payload.profile,
      uid: existing?.uid ?? payload.profile.uid,
      email: existing?.email ?? payload.profile.email,
    });
  }
  await db.transaction(
    'rw',
    [
      db.lessonProgress,
      db.quizAttempts,
      db.mockAttempts,
      db.errorRecords,
      db.studentNotes,
      db.bookmarks,
      db.writingSubmissions,
      db.studyActivity,
      db.videoProgress,
      db.writingDrafts,
      db.savedPhrases,
      db.vocabularyProgress,
      db.vocabularySaved,
      db.vocabularyReviewHistory,
    ],
    async () => {
      await Promise.all([
        db.lessonProgress.clear(),
        db.quizAttempts.clear(),
        db.mockAttempts.clear(),
        db.errorRecords.clear(),
        db.studentNotes.clear(),
        db.bookmarks.clear(),
        db.writingSubmissions.clear(),
        db.studyActivity.clear(),
        db.videoProgress.clear(),
        db.writingDrafts.clear(),
        db.savedPhrases.clear(),
        db.vocabularyProgress.clear(),
        db.vocabularySaved.clear(),
        db.vocabularyReviewHistory.clear(),
      ]);

      const safeArray = <T>(val: T[] | undefined): T[] => (Array.isArray(val) ? val : []);
      const lessonProgress = safeArray(payload.lessonProgress);
      const quizAttempts = safeArray(payload.quizAttempts);
      const mockAttempts = safeArray(payload.mockAttempts);
      const errorRecords = safeArray(payload.errorRecords);
      const studentNotes = safeArray(payload.studentNotes);
      const bookmarks = safeArray(payload.bookmarks);
      const writingSubmissions = safeArray(payload.writingSubmissions);
      const studyActivity = safeArray(payload.studyActivity);
      const videoProgress = safeArray(payload.videoProgress);
      const writingDrafts = safeArray(payload.writingDrafts);
      const savedPhrases = safeArray(payload.savedPhrases);
      const vocabularyProgress = safeArray(payload.vocabularyProgress);
      const vocabularySaved = safeArray(payload.vocabularySaved);
      const vocabularyReviewHistory = safeArray(payload.vocabularyReviewHistory);

      if (lessonProgress.length) await db.lessonProgress.bulkPut(lessonProgress);
      if (quizAttempts.length) await db.quizAttempts.bulkAdd(quizAttempts.map(({ id: _id, ...rest }) => rest));
      if (mockAttempts.length) await db.mockAttempts.bulkAdd(mockAttempts.map(({ id: _id, ...rest }) => rest));
      if (errorRecords.length) await db.errorRecords.bulkAdd(errorRecords.map(({ id: _id, ...rest }) => rest));
      if (studentNotes.length) await db.studentNotes.bulkPut(studentNotes);
      if (bookmarks.length) await db.bookmarks.bulkAdd(bookmarks.map(({ id: _id, ...rest }) => rest));
      if (writingSubmissions.length) await db.writingSubmissions.bulkAdd(writingSubmissions.map(({ id: _id, ...rest }) => rest));
      if (studyActivity.length) await db.studyActivity.bulkPut(studyActivity);
      if (videoProgress.length) await db.videoProgress.bulkPut(videoProgress);
      if (writingDrafts.length) await db.writingDrafts.bulkAdd(writingDrafts.map(({ id: _id, ...rest }) => rest));
      if (savedPhrases.length) await db.savedPhrases.bulkPut(savedPhrases);
      if (vocabularyProgress.length) await db.vocabularyProgress.bulkPut(vocabularyProgress);
      if (vocabularySaved.length) await db.vocabularySaved.bulkPut(vocabularySaved);
      if (vocabularyReviewHistory.length) {
        await db.vocabularyReviewHistory.bulkAdd(vocabularyReviewHistory.map(({ id: _id, ...rest }) => rest));
      }
    }
  );
}
