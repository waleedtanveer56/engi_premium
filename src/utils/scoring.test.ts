import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ALL_LESSONS } from '../content/lessons';
import { ALL_MOCKS, TERM_TEST_PACKAGES } from '../content/mocks';
import { ALL_MCQ_BANK } from '../content/question-banks/coreQuestionBank';
import {
  READING_PART1_BANK,
  READING_PART2_TASKS,
  READING_PART3_TASKS,
  READING_PART4_TASKS,
} from '../content/question-banks/readingTasks';
import {
  PAIRED_EMAIL_SCENARIOS,
  WRITING_PART1_SETS,
  WRITING_PART2_PROMPTS,
  WRITING_PART3_SETS,
  WRITING_PART4_FORMAL,
  WRITING_PART4_INFORMAL,
} from '../content/question-banks/writingPrompts';
import { getProtectedCourseBundle } from '../../server/courseContent';
import { setProtectedCourseBundle } from '../services/protectedContentStore';
import { generateStudyRecommendations } from '../services/studyPlannerService';
import { getLocalDateKey, shiftLocalDateKey } from './date';
import {
  checkWordLimit,
  computeLocalWritingSelfCheck,
  computeStudyStreak,
  countWords,
  fisherYatesShuffle,
  formatDuration,
  getEngiPerformanceBand,
  gradeHeadingMatch,
  gradeMCQSet,
  gradeOpinionMatch,
  gradeSentenceOrder,
  resolveLessonIdForTopic,
  selectDailyQuestions,
  validateBackupPayload,
} from './scoring';

setProtectedCourseBundle(getProtectedCourseBundle());

describe('Engi Premium Scoring & Utility Logic', () => {
  it('counts words accurately and checks strict word limits', () => {
    assert.equal(countWords(''), 0);
    assert.equal(countWords('   Hello   world  '), 2);
    assert.equal(checkWordLimit('', 20, 30).status, 'empty');
    assert.equal(checkWordLimit('Too short reply.', 20, 30).status, 'below_limit');
    const exact25 = Array.from({ length: 25 }, (_, i) => `word${i}`).join(' ');
    assert.equal(checkWordLimit(exact25, 20, 30).status, 'within_limit');
    const over35 = Array.from({ length: 35 }, (_, i) => `word${i}`).join(' ');
    assert.equal(checkWordLimit(over35, 20, 30).status, 'above_limit');
  });

  it('maps percentages to Engi internal bands (never official CEFR)', () => {
    assert.equal(getEngiPerformanceBand(90), 'Practice Ready');
    assert.equal(getEngiPerformanceBand(75), 'Consistent');
    assert.equal(getEngiPerformanceBand(62), 'Improving');
    assert.equal(getEngiPerformanceBand(48), 'Developing');
    assert.equal(getEngiPerformanceBand(20), 'Foundation');
  });

  it('grades MCQ sets and ranks weak topics correctly', () => {
    const sampleQs = ALL_MOCKS[0].core.grammarQuestions.slice(0, 4);
    const answers: Record<string, number> = {
      [sampleQs[0].id]: sampleQs[0].correctIndex,
      [sampleQs[1].id]: sampleQs[1].correctIndex,
      [sampleQs[2].id]: (sampleQs[2].correctIndex + 1) % 3,
      // sampleQs[3] intentionally unanswered
    };
    const res = gradeMCQSet(sampleQs, answers);
    assert.equal(res.total, 4);
    assert.equal(res.correct, 2);
    assert.equal(res.unanswered, 1);
    assert.equal(res.accuracyPercent, 50);
    assert.equal(res.missed.length, 2);
  });

  it('grades Reading Part 2, Part 3, and Part 4 tasks accurately', () => {
    const p2 = ALL_MOCKS[0].reading.part2[0];
    assert.deepEqual(gradeSentenceOrder(p2, [0, 1, 2, 3, 4]), {
      correctPositions: 5,
      totalPositions: 5,
      isFullyCorrect: true,
    });
    assert.equal(gradeSentenceOrder(p2, [1, 0, 2, 3, 4]).correctPositions, 3);

    const p3 = ALL_MOCKS[0].reading.part3;
    const allCorrectP3 = Object.fromEntries(p3.statements.map((s) => [s.id, s.correctPerson]));
    assert.equal(gradeOpinionMatch(p3, allCorrectP3).accuracyPercent, 100);

    const p4 = ALL_MOCKS[0].reading.part4;
    const allCorrectP4 = Object.fromEntries(p4.paragraphs.map((p) => [p.id, p.correctHeadingId]));
    assert.equal(gradeHeadingMatch(p4, allCorrectP4).accuracyPercent, 100);
  });

  it('computes offline writing self-check and study streak', () => {
    const p2Text = Array.from({ length: 24 }, () => 'study').join(' ');
    const p3Text = Array.from({ length: 34 }, () => 'practice').join(' ');
    const p4Inf = Array.from({ length: 45 }, () => 'friend').join(' ');
    const p4For = Array.from({ length: 135 }, () => 'formal').join(' ');
    const check = computeLocalWritingSelfCheck({
      part1: ['Lahore', 'Tea', 'Books', 'Morning', 'Laptop'],
      part2: p2Text,
      part3: [p3Text, p3Text, p3Text],
      part4Informal: p4Inf,
      part4Formal: p4For,
    });
    assert.equal(check.estimatedPercent, 100);
    assert.equal(check.notes.length, 0);

    const today = getLocalDateKey();
    const yesterday = shiftLocalDateKey(-1);
    const twoDaysAgo = shiftLocalDateKey(-2);
    assert.equal(computeStudyStreak([twoDaysAgo, yesterday, today]), 3);
    assert.equal(computeStudyStreak([twoDaysAgo, yesterday]), 2);
    assert.equal(computeStudyStreak([twoDaysAgo]), 0);
    assert.equal(computeStudyStreak([]), 0);
  });

  it('validates backup payloads safely and formats durations', () => {
    assert.equal(validateBackupPayload(null).valid, false);
    assert.equal(validateBackupPayload({ app: 'OTHER' }).valid, false);
    const validBase = {
      app: 'ENGI_PREMIUM',
      schemaVersion: 1,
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
    };
    assert.equal(validateBackupPayload(validBase).valid, true);
    assert.equal(
      validateBackupPayload({
        ...validBase,
        profile: { fullName: 'Ali' }, // missing crn
      }).valid,
      false
    );
    assert.equal(
      validateBackupPayload({
        ...validBase,
        lessonProgress: [{ mastered: true }], // missing numeric lessonId
      }).valid,
      false
    );
    assert.equal(
      validateBackupPayload({
        ...validBase,
        studyActivity: [{ date: 'bad-date', minutes: 10, sessions: 1 }],
      }).valid,
      false
    );
    assert.equal(formatDuration(1500), '25:00');
    assert.equal(formatDuration(65), '01:05');
  });
});

describe('Curriculum & Official ICAP ECS Mock Integrity', () => {
  it('contains all 34 contiguous lectures with strict topic-aligned questions, full pedagogy, and valid interactive labs', () => {
    assert.equal(ALL_LESSONS.length, 34);
    const validReadingIds = new Set([
      'rp1-set',
      ...READING_PART2_TASKS.map((t) => t.id),
      ...READING_PART3_TASKS.map((t) => t.id),
      ...READING_PART4_TASKS.map((t) => t.id),
    ]);
    const validWritingIds = new Set([
      ...WRITING_PART1_SETS.map((s) => s.id),
      ...WRITING_PART2_PROMPTS.map((p) => p.id),
      ...WRITING_PART3_SETS.map((p) => p.id),
      ...WRITING_PART4_INFORMAL.map((p) => p.id),
      ...WRITING_PART4_FORMAL.map((p) => p.id),
      ...PAIRED_EMAIL_SCENARIOS.map((p) => p.id),
    ]);

    for (let i = 0; i < 34; i++) {
      const lesson = ALL_LESSONS[i];
      assert.equal(lesson.id, i + 1, `Expected lesson id ${i + 1}`);
      assert.ok(lesson.concepts.length >= 1, `Lesson ${lesson.id} should have concepts`);
      assert.ok(lesson.workedExamples.length >= 1, `Lesson ${lesson.id} should have worked examples`);
      assert.ok(lesson.guidedPractice.length >= 5, `Lesson ${lesson.id} should have >= 5 guided practice`);
      assert.ok(lesson.independentPractice.length >= 5, `Lesson ${lesson.id} should have >= 5 independent practice`);
      assert.ok(lesson.assessmentQuiz.length >= 5, `Lesson ${lesson.id} should have >= 5 assessment quiz`);
      assert.ok(lesson.commonMistakes.length >= 4, `Lesson ${lesson.id} should have common mistakes`);

      const allQs = [
        ...lesson.guidedPractice,
        ...lesson.independentPractice,
        ...lesson.assessmentQuiz,
      ];
      for (const q of allQs) {
        assert.equal(
          q.lessonId,
          lesson.id,
          `Off-topic question ${q.id} (lessonId=${q.lessonId}) found in Lesson ${lesson.id}`
        );
      }

      const ids = allQs.map((q) => q.id);
      assert.equal(new Set(ids).size, ids.length, `Duplicate question IDs inside Lesson ${lesson.id}`);

      const lessonText = JSON.stringify(lesson);
      assert.ok(!/AI Rewrite|AI Coach|external AI server/i.test(lessonText), `Stale AI reference in Lesson ${lesson.id}`);

      for (const rid of lesson.interactiveReadingTaskIds ?? []) {
        assert.ok(validReadingIds.has(rid), `Unwired reading lab id "${rid}" in Lesson ${lesson.id}`);
      }
      for (const wid of lesson.interactiveWritingTaskIds ?? []) {
        assert.ok(validWritingIds.has(wid), `Unwired writing lab id "${wid}" in Lesson ${lesson.id}`);
      }
    }
    assert.ok(READING_PART1_BANK.length >= 20, 'Reading Part 1 interactive bank should have >= 20 items');
  });

  it('supports unbiased Fisher-Yates shuffling, deterministic daily sets, and real topic-to-lesson planner mapping', () => {
    const samplePool = [...ALL_MCQ_BANK, ...READING_PART1_BANK];
    const shuffled = fisherYatesShuffle([1, 2, 3, 4, 5, 6]);
    assert.deepEqual([...shuffled].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]);

    const dailyA1 = selectDailyQuestions(samplePool, '2026-12-18', 'student@example.com', 10);
    const dailyA2 = selectDailyQuestions(samplePool, '2026-12-18', 'student@example.com', 10);
    const dailyB = selectDailyQuestions(samplePool, '2026-12-19', 'student@example.com', 10);
    assert.equal(dailyA1.length, 10);
    assert.deepEqual(dailyA1.map((q) => q.id), dailyA2.map((q) => q.id));
    assert.notDeepEqual(dailyA1.map((q) => q.id), dailyB.map((q) => q.id));

    assert.equal(resolveLessonIdForTopic('Modals & Conditionals', 'grammar'), 9);
    assert.equal(resolveLessonIdForTopic('Reading Part 4: Long Text Headings', 'reading'), 23);

    const planner = generateStudyRecommendations({
      lessonProgress: [],
      quizAttempts: [{
        source: 'practice_arena',
        sourceId: 'p1',
        skill: 'grammar',
        topic: 'Modals & Conditionals',
        totalQuestions: 10,
        correctCount: 5,
        accuracyPercent: 50,
        timeSpentSeconds: 120,
        completedAt: new Date().toISOString(),
      }],
      mockAttempts: [],
      errorRecords: [{
        questionId: 'q1',
        skill: 'grammar',
        topic: 'Modals & Conditionals',
        lessonId: 9,
        questionText: 'If...',
        studentAnswer: 'a',
        correctAnswer: 'b',
        explanation: 'rule',
        mistakeCount: 2,
        lastAttemptAt: new Date().toISOString(),
        resolved: false,
      }],
      writingDrafts: [],
      writingSubmissions: [],
      studyActivity: [],
      diagnosticReport: {
        completedAt: new Date().toISOString(),
        grammarPercent: 50,
        vocabPercent: 80,
        readingPercent: 80,
        writingPercent: null,
        writingAssessed: false,
        strongAreas: ['Core Vocabulary'],
        weakAreas: ['Modals & Conditionals'],
        recommendedLessons: [9],
        summary: 'Test',
      },
    });
    assert.ok(planner.recommendedLessonIds.includes(9), 'Study planner should map Modals error to Lesson 09');
  });

  it('contains 3 complete official-format 110-minute ICAP ECS mocks + 3 Term Tests', () => {
    assert.equal(ALL_MOCKS.length, 3);
    assert.equal(Object.keys(TERM_TEST_PACKAGES).length, 3);

    const seenCoreIds = new Set<string>();
    for (const mock of ALL_MOCKS) {
      assert.equal(mock.core.durationMinutes, 25);
      assert.equal(mock.core.grammarQuestions.length, 25, `${mock.id} needs 25 grammar MCQs`);
      assert.equal(mock.core.vocabularyQuestions.length, 25, `${mock.id} needs 25 vocab questions`);
      assert.equal(mock.reading.durationMinutes, 35);
      assert.equal(mock.reading.part1.length, 5, `${mock.id} Reading Part 1 needs 5 items`);
      assert.equal(mock.reading.part2.length, 2, `${mock.id} Reading Part 2 needs 2 tasks`);
      assert.equal(mock.reading.part3.people.length, 4, `${mock.id} Reading Part 3 needs 4 opinions`);
      assert.equal(mock.reading.part3.statements.length, 7, `${mock.id} Reading Part 3 needs 7 statements`);
      assert.equal(mock.reading.part4.paragraphs.length, 7, `${mock.id} Reading Part 4 needs 7 paragraphs`);
      assert.equal(mock.reading.part4.headings.length, 8, `${mock.id} Reading Part 4 needs 8 headings`);
      assert.equal(mock.writing.durationMinutes, 50);
      assert.equal(mock.writing.part1.messages.length, 5, `${mock.id} Writing Part 1 needs 5 messages`);
      assert.equal(mock.writing.part3.questions.length, 3, `${mock.id} Writing Part 3 needs 3 questions`);

      for (const q of [...mock.core.grammarQuestions, ...mock.core.vocabularyQuestions]) {
        assert.ok(!seenCoreIds.has(q.id), `Duplicate mock core ID: ${q.id}`);
        seenCoreIds.add(q.id);
      }
    }
  });

  it('enforces 700-790 word length and unique 1-to-1 heading keys across all 5 Reading Part 4 passages', () => {
    const allPart4Tasks = [
      ...READING_PART4_TASKS,
      ...ALL_MOCKS.map((m) => m.reading.part4),
    ];
    assert.equal(allPart4Tasks.length, 5);

    for (const task of allPart4Tasks) {
      const totalWords = countWords(`${task.introParagraph} ${task.paragraphs.map((p) => p.text).join(' ')}`);
      assert.ok(
        totalWords >= 700 && totalWords <= 790,
        `${task.id} Reading Part 4 has ${totalWords} words (expected 700–790)`
      );
      const assignedIds = task.paragraphs.map((p) => p.correctHeadingId);
      assert.equal(new Set(assignedIds).size, 7, `${task.id} must have 7 unique paragraph headings`);
      assert.ok(!assignedIds.includes(task.extraHeadingId), `${task.id} extraHeadingId must stay unused`);
    }
  });

  it('keeps all Writing model answers inside official ICAP ECS word limits', () => {
    for (const set of WRITING_PART1_SETS) {
      for (const msg of set.messages) {
        for (const example of msg.acceptableExamples) {
          const w = countWords(example);
          assert.ok(w >= 1 && w <= 5, `WP1 ${set.id} example "${example}" = ${w} words`);
        }
      }
    }
    for (const prompt of WRITING_PART2_PROMPTS) {
      const w = countWords(prompt.modelStrong);
      assert.ok(w >= 20 && w <= 30, `WP2 ${prompt.id} modelStrong = ${w} words (expected 20–30)`);
    }
    for (const set of WRITING_PART3_SETS) {
      const replies = set.modelStrong
        .split(/\n+(?=\d\)\s)/)
        .map((r) => r.replace(/^\d\)\s*/, '').replace(/\s*\(\d+\s*words\)\s*$/i, '').trim());
      assert.equal(replies.length, 3, `WP3 ${set.id} should contain 3 model replies`);
      for (const reply of replies) {
        const w = countWords(reply);
        assert.ok(w >= 30 && w <= 40, `WP3 ${set.id} reply = ${w} words (expected 30–40)`);
      }
    }
    for (const prompt of WRITING_PART4_INFORMAL) {
      const w = countWords(prompt.modelStrong);
      assert.ok(w >= 40 && w <= 50, `WP4 informal ${prompt.id} = ${w} words (expected 40–50)`);
    }
    for (const prompt of WRITING_PART4_FORMAL) {
      const w = countWords(prompt.modelStrong);
      assert.ok(w >= 120 && w <= 150, `WP4 formal ${prompt.id} = ${w} words (expected 120–150)`);
    }
    for (const pair of PAIRED_EMAIL_SCENARIOS) {
      const iw = countWords(pair.informalModel);
      const fw = countWords(pair.formalModel);
      assert.ok(iw >= 40 && iw <= 50, `Paired ${pair.id} informal = ${iw} words (expected 40–50)`);
      assert.ok(fw >= 120 && fw <= 150, `Paired ${pair.id} formal = ${fw} words (expected 120–150)`);
    }
    for (const mock of ALL_MOCKS) {
      for (const ans of mock.writing.part1.sampleAnswers) {
        const w = countWords(ans);
        assert.ok(w >= 1 && w <= 5, `${mock.id} Part 1 "${ans}" = ${w} words`);
      }
      const p2w = countWords(mock.writing.part2.modelAnswer);
      assert.ok(p2w >= 20 && p2w <= 30, `${mock.id} Part 2 model = ${p2w} words (expected 20–30)`);
      for (const p3Ans of mock.writing.part3.modelAnswers) {
        const p3w = countWords(p3Ans);
        assert.ok(p3w >= 30 && p3w <= 40, `${mock.id} Part 3 model = ${p3w} words (expected 30–40)`);
      }
      const infW = countWords(mock.writing.part4.informalModel);
      assert.ok(infW >= 40 && infW <= 50, `${mock.id} Part 4 informal = ${infW} words (expected 40–50)`);
      const frmW = countWords(mock.writing.part4.formalModel);
      assert.ok(frmW >= 120 && frmW <= 150, `${mock.id} Part 4 formal = ${frmW} words (expected 120–150)`);
    }
  });
});
