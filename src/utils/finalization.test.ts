import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getProtectedCourseBundle } from '../../server/courseContent';
import { OFFICIAL_ICAP_ECS_GUIDE } from '../content/modules';
import { ALL_MCQ_BANK, DIAGNOSTIC_QUESTIONS } from '../content/question-banks/coreQuestionBank';
import { READING_PART1_BANK } from '../content/question-banks/readingTasks';
import { setProtectedCourseBundle } from '../services/protectedContentStore';
import { generateStudyRecommendations } from '../services/studyPlannerService';
import { normalizeDiagnosticReport } from '../storage/preferences';
import {
  calculateElapsedMinutes,
  clearReadingPart1SetAnswers,
  getReadingPart1Progress,
  sliceReadingPart1Set,
} from './readingPart1';
import { computeLocalWritingSelfCheck, resolveLessonIdForTopic } from './scoring';

setProtectedCourseBundle(getProtectedCourseBundle());

describe('Finalization Regression & Academic Integrity Suite', () => {
  it('resolves every non-diagnostic bank MCQ topic to its exact lessonId', () => {
    for (const q of [...ALL_MCQ_BANK, ...READING_PART1_BANK]) {
      if (q.lessonId === 2) continue;
      assert.equal(
        resolveLessonIdForTopic(q.topic, q.skill),
        q.lessonId,
        `Topic mismatch for ${q.id} (${q.skill}: "${q.topic}")`
      );
    }
  });

  it('resolves every Lesson 02 diagnostic question topic to a specific syllabus lesson (>= 3)', () => {
    const expectedDiagnosticMap: Record<string, number> = {
      'diag-01': 3,
      'diag-02': 4,
      'diag-03': 5,
      'diag-04': 6,
      'diag-05': 7,
      'diag-06': 8,
      'diag-07': 9,
      'diag-08': 10,
      'diag-09': 12,
      'diag-10': 13,
      'diag-11': 14,
      'diag-12': 15,
      'diag-13': 16,
      'diag-14': 17,
      'diag-15': 19,
      'diag-16': 19,
      'diag-17': 20,
      'diag-18': 22,
      'diag-19': 31,
      'diag-20': 27,
    };

    for (const q of DIAGNOSTIC_QUESTIONS) {
      assert.equal(
        resolveLessonIdForTopic(q.topic, q.skill),
        expectedDiagnosticMap[q.id],
        `Unexpected diagnostic lesson mapping for ${q.id} ("${q.topic}")`
      );
    }
  });

  it('slices Reading Part 1 sets, tracks partial progress, isolates clears, and computes elapsed minutes', () => {
    const set0 = sliceReadingPart1Set(READING_PART1_BANK, 0, 5);
    const set1 = sliceReadingPart1Set(READING_PART1_BANK, 1, 5);
    assert.equal(set0.length, 5);
    assert.equal(set1.length, 5);
    assert.notEqual(set0[0].id, set1[0].id);
    assert.deepEqual(sliceReadingPart1Set([], 0, 5), []);

    const partialAnswers: Record<string, number> = {
      [set0[0].id]: set0[0].correctIndex,
      [set0[1].id]: (set0[1].correctIndex + 1) % 3,
      [set1[0].id]: set1[0].correctIndex,
    };

    const preSubmit = getReadingPart1Progress(set0, partialAnswers, false);
    assert.equal(preSubmit.answeredCount, 2);
    assert.equal(preSubmit.unansweredCount, 3);
    assert.equal(preSubmit.correctCount, 0);

    const postSubmit = getReadingPart1Progress(set0, partialAnswers, true);
    assert.equal(postSubmit.answeredCount, 2);
    assert.equal(postSubmit.correctCount, 1);
    assert.equal(postSubmit.accuracyPercent, 20);

    const clearedSet0 = clearReadingPart1SetAnswers(partialAnswers, set0);
    assert.equal(clearedSet0[set0[0].id], undefined);
    assert.equal(clearedSet0[set0[1].id], undefined);
    assert.equal(clearedSet0[set1[0].id], set1[0].correctIndex);

    assert.equal(calculateElapsedMinutes(10_000, 10_000), 0);
    assert.equal(calculateElapsedMinutes(0, 180_000), 3);
  });

  it('distinguishes Engi Part 1 pacing tips from official intelligibility rules and provides wordLimitBreakdown', () => {
    const p2Text = Array.from({ length: 24 }, () => 'study').join(' ');
    const p3Text = Array.from({ length: 34 }, () => 'practice').join(' ');
    const p4Inf = Array.from({ length: 45 }, () => 'friend').join(' ');
    const p4For = Array.from({ length: 135 }, () => 'formal').join(' ');

    const pacingWarn = computeLocalWritingSelfCheck({
      part1: ['One two three four five six seven', 'Tea', 'Books', 'Morning', 'Laptop'],
      part2: p2Text,
      part3: [p3Text, p3Text, p3Text],
      part4Informal: p4Inf,
      part4Formal: p4For,
    });
    assert.equal(pacingWarn.wordLimitBreakdown.length, 11);
    assert.equal(pacingWarn.wordLimitBreakdown[0].withinTarget, false);
    assert.match(pacingWarn.notes[0], /slightly long for pacing/i);
    assert.match(pacingWarn.disclaimer, /NOT grammar, register, or examiner grading/i);
  });

  it('normalizes legacy diagnostic reports without inflating writing scores', () => {
    const legacy = normalizeDiagnosticReport({
      completedAt: '2026-10-01T10:00:00.000Z',
      grammarPercent: 60,
      vocabPercent: 70,
      readingPercent: 80,
      writingPercent: 85,
      strongAreas: ['Reading Comprehension'],
      weakAreas: ['Present Tenses'],
      recommendedLessons: [5],
      summary: 'Legacy summary',
    });
    assert.equal(legacy.writingPercent, null);
    assert.equal(legacy.writingAssessed, true);
    assert.equal(legacy.writingStatusLabel, 'Self-assessment only — not examiner graded');
    assert.equal(legacy.grammarPercent, 60);

    const skipped = normalizeDiagnosticReport({
      completedAt: '2026-10-01T10:00:00.000Z',
      grammarPercent: 60,
      vocabPercent: 70,
      readingPercent: 80,
      writingPercent: null,
      strongAreas: [],
      weakAreas: [],
      recommendedLessons: [3],
      summary: 'Skipped writing',
    });
    assert.equal(skipped.writingAssessed, false);
    assert.equal(skipped.writingStatusLabel, 'Optional sample skipped');
  });

  it('handles fresh students and Lesson 02 error routing cleanly in study planner', () => {
    const freshPlan = generateStudyRecommendations({
      lessonProgress: [],
      quizAttempts: [],
      mockAttempts: [],
      errorRecords: [],
      writingDrafts: [],
      writingSubmissions: [],
      studyActivity: [],
      diagnosticReport: null,
    });
    assert.equal(freshPlan.hasAnyActivity, false);
    assert.ok(freshPlan.recommendedLessonIds.includes(2));
    assert.equal(freshPlan.recommendations[0].id, 'rec-diagnostic');

    const mappedPlan = generateStudyRecommendations({
      lessonProgress: [],
      quizAttempts: [],
      mockAttempts: [],
      errorRecords: [
        {
          questionId: 'diag-10',
          skill: 'vocabulary',
          topic: 'Synonyms & Antonyms',
          lessonId: 2,
          questionText: 'Select the closest synonym...',
          studentAnswer: 'wrong',
          correctAnswer: 'right',
          explanation: 'Rule',
          mistakeCount: 2,
          lastAttemptAt: '2026-12-01T00:00:00.000Z',
          resolved: false,
        },
      ],
      writingDrafts: [],
      writingSubmissions: [],
      studyActivity: [],
      diagnosticReport: null,
    });
    assert.ok(mappedPlan.recommendedLessonIds.includes(13));
    assert.ok(!mappedPlan.recommendedLessonIds.includes(14));
  });

  it('includes verified official ICAP and British Council links plus non-duplicate Lesson 18 items', () => {
    assert.ok(OFFICIAL_ICAP_ECS_GUIDE.officialLinks.length >= 8);
    for (const link of OFFICIAL_ICAP_ECS_GUIDE.officialLinks) {
      assert.match(link.url, /^https:\/\//);
    }
    assert.ok(OFFICIAL_ICAP_ECS_GUIDE.engiPacingTips.length >= 2);

    const mod4q1 = ALL_MCQ_BANK.find((q) => q.id === 'mod4-q01');
    const l18q4 = ALL_MCQ_BANK.find((q) => q.id === 'l18-q04');
    assert.ok(mod4q1 && l18q4);
    assert.notEqual(
      mod4q1.prompt.toLowerCase().slice(0, 35),
      l18q4.prompt.toLowerCase().slice(0, 35)
    );
  });
});
