import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getProtectedCourseBundle } from '../../server/courseContent';
import { VOCABULARY_ENTRIES } from '../content/vocabulary';
import { setProtectedCourseBundle } from '../services/protectedContentStore';
import { generateStudyRecommendations } from '../services/studyPlannerService';
import {
  VOCABULARY_PRACTICE_FORMATS,
  buildVocabularyPracticeSession,
  evaluateVocabularyPracticeSession,
} from '../services/vocabularyQuizService';
import {
  SPACED_INTERVAL_DAYS,
  computeNextVocabularyOutcome,
  computeVocabularyStats,
  describeAntonymsForEntry,
  getVocabularyOfTheWeek,
  getWordOfTheDay,
  isWordDifficult,
  isWordDueForRevision,
  paginateVocabulary,
  resolveWordFamilyLinks,
  searchAndFilterVocabulary,
} from '../services/vocabularyService';
import type { VocabularyProgressRecord } from '../types';
import { validateBackupPayload } from './scoring';
import { validateVocabularyDataset } from './vocabularyValidation';

setProtectedCourseBundle(getProtectedCourseBundle());

describe('ICAP ECS Vocabulary Dataset & Validation', () => {
  it('validates >= 1,000 unique normalised vocabulary entries across all categories with zero errors', () => {
    const report = validateVocabularyDataset(VOCABULARY_ENTRIES, 1000);
    assert.equal(report.valid, true, report.errors.slice(0, 5).join('; '));
    assert.equal(report.errors.length, 0);
    assert.ok(report.uniqueNormalizedHeadwords >= 1000);
    assert.equal(report.totalEntries, report.uniqueNormalizedHeadwords);

    for (const count of Object.values(report.countsByCategory)) {
      assert.ok(count > 0, 'Every vocabulary category must have entries');
    }
    assert.ok(report.countsByLevel.beginner > 0);
    assert.ok(report.countsByLevel.intermediate > 0);
    assert.ok(report.countsByLevel.advanced > 0);
  });

  it('resolves clickable word-family links cleanly and distinguishes antonym availability', () => {
    const withFamily = VOCABULARY_ENTRIES.find((e) => e.wordFamily.length > 0);
    assert.ok(withFamily);
    const links = resolveWordFamilyLinks(withFamily);
    assert.equal(links.length, withFamily.wordFamily.length);
    for (const link of links) {
      assert.ok(link.baseWord.length > 0);
      if (link.linkedEntry) {
        assert.notEqual(link.linkedEntry.id, withFamily.id);
      }
    }

    const withAntonym = VOCABULARY_ENTRIES.find((e) => e.antonyms.length > 0);
    assert.ok(withAntonym);
    assert.equal(describeAntonymsForEntry(withAntonym).mode, 'list');

    const pairEntry = VOCABULARY_ENTRIES.find((e) => e.entryType === 'word_pair');
    assert.ok(pairEntry);
    assert.equal(describeAntonymsForEntry(pairEntry).mode, 'not-applicable');
  });
});

describe('Vocabulary Search, Filtering & Daily/Weekly Curation', () => {
  it('searches across headwords, synonyms, collocations, and filters by A-Z, category, level, and status', () => {
    const sample = VOCABULARY_ENTRIES[0];
    const progressMap = new Map<string, VocabularyProgressRecord>([
      [
        sample.id,
        {
          wordId: sample.id,
          status: 'learning',
          stage: 1,
          reviewCount: 2,
          correctCount: 0,
          incorrectCount: 2,
          nextReviewAt: new Date(Date.now() - 60_000).toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    ]);
    const savedSet = new Set<string>([sample.id]);

    const exactResults = searchAndFilterVocabulary(
      VOCABULARY_ENTRIES,
      {
        query: sample.word,
        category: 'all',
        level: 'all',
        pos: 'all',
        ecsTag: 'all',
        statusFilter: 'all',
        letter: 'ALL',
      },
      progressMap,
      savedSet
    );
    assert.ok(exactResults.length >= 1);
    assert.equal(exactResults[0].entry.id, sample.id);
    assert.equal(exactResults[0].matchField, 'word');

    const dueResults = searchAndFilterVocabulary(
      VOCABULARY_ENTRIES,
      {
        query: '',
        category: 'all',
        level: 'all',
        pos: 'all',
        ecsTag: 'all',
        statusFilter: 'due',
        letter: 'ALL',
      },
      progressMap,
      savedSet
    );
    assert.equal(dueResults.length, 1);
    assert.equal(dueResults[0].entry.id, sample.id);

    const difficultResults = searchAndFilterVocabulary(
      VOCABULARY_ENTRIES,
      {
        query: '',
        category: 'all',
        level: 'all',
        pos: 'all',
        ecsTag: 'all',
        statusFilter: 'difficult',
        letter: 'ALL',
      },
      progressMap,
      savedSet
    );
    assert.equal(difficultResults.length, 1);

    const page = paginateVocabulary(VOCABULARY_ENTRIES, 2, 24);
    assert.equal(page.currentPage, 2);
    assert.equal(page.items.length, 24);
    assert.ok(page.totalPages >= 40);
  });

  it('produces deterministic Word of the Day and 10 balanced Vocabulary of the Week entries', () => {
    const wotd1 = getWordOfTheDay(VOCABULARY_ENTRIES, '2026-10-15');
    const wotd2 = getWordOfTheDay(VOCABULARY_ENTRIES, '2026-10-15');
    assert.ok(wotd1);
    assert.equal(wotd1.entry.id, wotd2?.entry.id);
    assert.ok(wotd1.usageTip.length > 10);

    const weekly1 = getVocabularyOfTheWeek(VOCABULARY_ENTRIES, '2026-10-15');
    const weekly2 = getVocabularyOfTheWeek(VOCABULARY_ENTRIES, '2026-10-15');
    assert.equal(weekly1.weekKey, weekly2.weekKey);
    assert.equal(weekly1.entries.length, 10);
    assert.equal(
      new Set(weekly1.entries.map((e) => e.id)).size,
      10,
      'Weekly 10 must contain 10 distinct entries'
    );
    assert.ok(
      new Set(weekly1.entries.map((e) => e.category)).size >= 8,
      'Weekly 10 should span across categories'
    );
  });
});

describe('Spaced Repetition & Vocabulary Practice Engine', () => {
  it('advances spaced stages through [1, 3, 7, 14, 30] days and resets immediately on incorrect answers', () => {
    assert.deepEqual([...SPACED_INTERVAL_DAYS], [1, 3, 7, 14, 30]);
    const t0 = '2026-10-01T10:00:00.000Z';
    const r1 = computeNextVocabularyOutcome(undefined, 'acad_01', true, t0);
    assert.equal(r1.next.stage, 1);
    assert.equal(r1.next.status, 'learning');
    assert.equal(
      Math.round((Date.parse(r1.next.nextReviewAt!) - Date.parse(t0)) / 86_400_000),
      1
    );

    const r2 = computeNextVocabularyOutcome(r1.next, 'acad_01', true, t0);
    const r3 = computeNextVocabularyOutcome(r2.next, 'acad_01', true, t0);
    const r4 = computeNextVocabularyOutcome(r3.next, 'acad_01', true, t0);
    assert.equal(r4.next.stage, 4);
    assert.equal(r4.next.status, 'known');
    assert.equal(r4.next.masteredSuggested, true);
    assert.equal(
      Math.round((Date.parse(r4.next.nextReviewAt!) - Date.parse(t0)) / 86_400_000),
      14
    );

    const r5 = computeNextVocabularyOutcome(r4.next, 'acad_01', true, t0);
    assert.equal(r5.next.stage, 5);
    assert.equal(r5.next.status, 'mastered');
    assert.equal(
      Math.round((Date.parse(r5.next.nextReviewAt!) - Date.parse(t0)) / 86_400_000),
      30
    );

    const missed = computeNextVocabularyOutcome(r4.next, 'acad_01', false, t0);
    assert.equal(missed.next.status, 'learning');
    assert.equal(missed.next.stage, 2);
    assert.equal(isWordDueForRevision(missed.next, Date.parse(t0)), true);

    const repeatedMiss = computeNextVocabularyOutcome(missed.next, 'acad_01', false, t0);
    assert.equal(isWordDifficult(repeatedMiss.next), true);
  });

  it('builds 4-option non-repeating practice sessions across all 10 formats and evaluates scores', () => {
    assert.equal(VOCABULARY_PRACTICE_FORMATS.length, 10);

    for (const meta of VOCABULARY_PRACTICE_FORMATS) {
      const built = buildVocabularyPracticeSession({
        format: meta.id,
        pool: 'all',
        questionCount: 10,
        seed: 202610,
      });
      assert.equal(built.questions.length, 10, `${meta.id} should generate 10 questions`);
      const targetIds = new Set<string>();
      for (const q of built.questions) {
        assert.ok(!targetIds.has(q.wordId), `${meta.id} repeated target word ${q.wordId}`);
        targetIds.add(q.wordId);
        assert.equal(q.options.length, 4);
        assert.equal(
          new Set(q.options.map((o) => o.toLowerCase())).size,
          4,
          `${meta.id} options for ${q.word} must be unique`
        );
        assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
        assert.ok(q.prompt.trim().length > 5);
        assert.ok(q.explanation.trim().length > 5);
      }

      const firstHalfCorrect = Object.fromEntries(
        built.questions.map((q, idx) => [
          q.id,
          idx < 6 ? q.correctIndex : (q.correctIndex + 1) % 4,
        ])
      );
      const evalRes = evaluateVocabularyPracticeSession(built.questions, firstHalfCorrect, 95);
      assert.equal(evalRes.correctCount, 6);
      assert.equal(evalRes.incorrectCount, 4);
      assert.equal(evalRes.accuracyPercent, 60);
      assert.equal(evalRes.incorrectWordIds.length, 4);
    }
  });

  it('supports single-word focus drills and stats summary computation', () => {
    const target = VOCABULARY_ENTRIES[5];
    const singleRun = buildVocabularyPracticeSession({
      format: 'mixed-ecs',
      pool: 'single',
      focusWordId: target.id,
      questionCount: 10,
      seed: 99,
    });
    assert.ok(singleRun.questions.length >= 1);
    assert.equal(singleRun.questions[0].wordId, target.id);

    const progressMap = new Map<string, VocabularyProgressRecord>([
      [
        target.id,
        {
          wordId: target.id,
          status: 'mastered',
          stage: 5,
          reviewCount: 4,
          correctCount: 4,
          incorrectCount: 0,
          updatedAt: new Date().toISOString(),
        },
      ],
    ]);
    const stats = computeVocabularyStats(VOCABULARY_ENTRIES, progressMap, new Set([target.id]), []);
    assert.equal(stats.masteredCount, 1);
    assert.equal(stats.learnedCount, 1);
    assert.equal(stats.savedCount, 1);
  });
});

describe('Study Planner & v4 Backup Compatibility', () => {
  it('integrates due and difficult vocabulary items into deterministic study recommendations', () => {
    const now = Date.parse('2026-10-20T12:00:00.000Z');
    const report = generateStudyRecommendations({
      lessonProgress: [{ lessonId: 2, readCompleted: true, guidedCompleted: true, independentCompleted: true, quizCompleted: true, bestQuizScore: 80, quizAttempts: 1, mastered: true, lastVisitedAt: '2026-10-19T10:00:00.000Z' }],
      quizAttempts: [],
      mockAttempts: [],
      errorRecords: [],
      writingDrafts: [],
      writingSubmissions: [],
      studyActivity: [],
      vocabularyProgress: [
        {
          wordId: VOCABULARY_ENTRIES[0].id,
          status: 'learning',
          stage: 1,
          reviewCount: 3,
          correctCount: 0,
          incorrectCount: 3,
          nextReviewAt: '2026-10-19T12:00:00.000Z',
          updatedAt: '2026-10-19T12:00:00.000Z',
        },
      ],
      vocabularySavedCount: 2,
      nowMs: now,
    });

    assert.equal(report.skillSnapshot.dueVocabularyCount, 1);
    assert.equal(report.skillSnapshot.difficultVocabularyCount, 1);
    const vocabRec = report.recommendations.find((r) => r.actionRoute === 'vocabulary');
    assert.ok(vocabRec, 'Study planner should recommend vocabulary revision when words are due');
  });

  it('validates both legacy v1-v3 backups and v4 backups containing vocabulary records', () => {
    const v4Backup = {
      app: 'ENGI_PREMIUM',
      schemaVersion: 4,
      exportedAt: new Date().toISOString(),
      profile: null,
      lessonProgress: [],
      quizAttempts: [],
      mockAttempts: [],
      errorRecords: [],
      studentNotes: [],
      bookmarks: [],
      writingSubmissions: [],
      studyActivity: [],
      vocabularyProgress: [
        {
          wordId: 'acad_01',
          status: 'known',
          stage: 3,
          reviewCount: 3,
          correctCount: 3,
          incorrectCount: 0,
          updatedAt: new Date().toISOString(),
        },
      ],
      vocabularySaved: [{ wordId: 'acad_01', savedAt: new Date().toISOString() }],
      vocabularyReviewHistory: [],
    };
    assert.equal(validateBackupPayload(v4Backup).valid, true);
    assert.equal(
      validateBackupPayload({
        ...v4Backup,
        vocabularyProgress: [{ status: 'known' }], // missing wordId
      }).valid,
      false
    );
  });
});
