import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { ALL_LESSONS } from '../content/lessons';
import { ALL_MOCKS } from '../content/mocks';
import { TERM_TEST_PACKAGES } from '../content/mocks/termTests';
import {
  ALL_MCQ_BANK,
  DIAGNOSTIC_QUESTIONS,
} from '../content/question-banks/coreQuestionBank';
import { READING_PART1_BANK } from '../content/question-banks/readingTasks';
import { getProtectedCourseBundle } from '../../server/courseContent';
import { setProtectedCourseBundle } from '../services/protectedContentStore';
import { buildVocabularyPracticeSession } from '../services/vocabularyQuizService';
import type { MCQQuestion } from '../types';
import {
  buildOptionOrderMap,
  createOptionOrder,
  ensureOptionOrders,
  formatAnswerWithRandomizedLetter,
  getDisplayedOptions,
  getOptionLetter,
  isValidOptionOrder,
  ordersEqual,
  presentMCQ,
  presentMCQSet,
  toDisplayedOptionIndex,
  toOriginalOptionIndex,
} from './mcqRandomizer';

setProtectedCourseBundle(getProtectedCourseBundle());

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const POSITIONAL_REF_REGEX =
  /\b(Option|Options|Choice|Answer)\s+[ABC]\b|\b(all|none)\s+of\s+the\s+above\b|\bboth\s+[AB]\s+and\s+[BC]\b/i;

describe('MCQ Option Randomizer — Core Invariants', () => {
  it('preserves all original options without loss, alteration, or duplication', () => {
    const q: MCQQuestion = {
      id: 'inv-1',
      skill: 'grammar',
      lessonId: 1,
      topic: 'Articles',
      difficulty: 'beginner',
      prompt: 'Choose the correct article.',
      options: ['an apple', 'a apple', 'the apples'],
      correctIndex: 0,
      explanation: 'Use "an" before a singular vowel sound.',
      ruleTested: 'Indefinite articles before vowel sounds',
    };
    const presented = presentMCQ(q, { rng: makeSeededRng(42) });
    const displayed = getDisplayedOptions(presented.question, presented.optionOrder);

    assert.equal(displayed.length, q.options.length);
    assert.deepEqual(
      [...displayed.map((d) => d.text)].sort(),
      [...q.options].sort()
    );
    assert.deepEqual(
      displayed.map((d) => d.letter),
      ['A', 'B', 'C']
    );
  });

  it('never mutates source question objects or options arrays', () => {
    const options = Object.freeze(['first', 'second', 'third', 'fourth']) as unknown as string[];
    const question = Object.freeze({
      id: 'freeze-1',
      options,
      correctIndex: 2,
    });
    const snapshot = [...options];

    const presented = presentMCQ(question, { rng: makeSeededRng(99) });
    const displayed = getDisplayedOptions(presented.question, presented.optionOrder);

    assert.deepEqual(question.options, snapshot);
    assert.equal(displayed.length, 4);
  });

  it('always produces a valid permutation with unique in-bounds indices', () => {
    const rng = makeSeededRng(1234);
    for (const count of [1, 2, 3, 4, 5]) {
      for (let i = 0; i < 40; i += 1) {
        const order = createOptionOrder(count, { rng });
        assert.equal(isValidOptionOrder(order, count), true);
        assert.deepEqual(
          [...order].sort((a, b) => a - b),
          Array.from({ length: count }, (_, idx) => idx)
        );
      }
    }
    assert.equal(isValidOptionOrder([0, 0, 1], 3), false);
    assert.equal(isValidOptionOrder([0, 1, 3], 3), false);
    assert.equal(isValidOptionOrder([0, 1], 3), false);
  });

  it('translates displayed clicks to original indices and grades accurately across 2, 3, and 4 options', () => {
    const rng = makeSeededRng(2026);
    for (const optionCount of [2, 3, 4]) {
      const options = Array.from({ length: optionCount }, (_, i) => `Opt-${i}`);
      const correctIndex = optionCount - 1;
      const q = { id: `grade-${optionCount}`, options, correctIndex };

      for (let run = 0; run < 20; run += 1) {
        const order = createOptionOrder(optionCount, { rng });
        const displayed = getDisplayedOptions(q, order);

        for (const item of displayed) {
          const originalIdx = toOriginalOptionIndex(order, item.displayedIndex, optionCount);
          assert.equal(originalIdx, item.originalIndex);
          assert.equal(toDisplayedOptionIndex(order, originalIdx, optionCount), item.displayedIndex);

          const isCorrect = originalIdx === q.correctIndex;
          assert.equal(isCorrect, item.originalIndex === correctIndex);
          assert.equal(q.options[originalIdx], item.text);
        }

        const formattedCorrect = formatAnswerWithRandomizedLetter(q, order, correctIndex);
        const correctDisplayIdx = order.indexOf(correctIndex);
        assert.equal(
          formattedCorrect,
          `${getOptionLetter(correctDisplayIdx)}. ${options[correctIndex]}`
        );

        const wrongOriginal = (correctIndex + 1) % optionCount;
        const wrongDisplayIdx = order.indexOf(wrongOriginal);
        const resolvedWrong = toOriginalOptionIndex(order, wrongDisplayIdx, optionCount);
        assert.notEqual(resolvedWrong, correctIndex);
      }
    }
  });

  it('avoids repeating the immediately preceding permutation when optionCount > 1 (including constant RNG fallback)', () => {
    const prev = [0, 1, 2];
    const constantRng = () => 0;
    const next = createOptionOrder(3, { rng: constantRng, previousOrder: prev });
    assert.equal(isValidOptionOrder(next, 3), true);
    assert.equal(ordersEqual(next, prev), false);

    // Real Math.random check over 50 consecutive 2-option and 3-option transitions
    for (const count of [2, 3, 4]) {
      let current = createOptionOrder(count);
      for (let i = 0; i < 50; i += 1) {
        const following = createOptionOrder(count, { previousOrder: current });
        assert.equal(ordersEqual(following, current), false);
        current = following;
      }
    }
  });

  it('produces fresh arrangements across attempts and keeps getDisplayedOptions pure/stable', () => {
    const qs = [
      { id: 'q1', options: ['a', 'b', 'c'], correctIndex: 0 },
      { id: 'q2', options: ['d', 'e', 'f'], correctIndex: 1 },
    ];
    const attempt1 = presentMCQSet(qs, { rng: makeSeededRng(1) });
    const attempt2 = presentMCQSet(qs, {
      rng: makeSeededRng(2),
      previousOrders: { q1: attempt1[0].optionOrder, q2: attempt1[1].optionOrder },
    });

    assert.equal(ordersEqual(attempt1[0].optionOrder, attempt2[0].optionOrder), false);
    assert.equal(ordersEqual(attempt1[1].optionOrder, attempt2[1].optionOrder), false);

    const render1 = getDisplayedOptions(qs[0], attempt1[0].optionOrder);
    const render2 = getDisplayedOptions(qs[0], attempt1[0].optionOrder);
    assert.deepEqual(render1, render2);
  });

  it('preserves valid saved session orders and repairs legacy/corrupted sessions cleanly', () => {
    const qs = [
      { id: 'm1', options: ['a', 'b', 'c'], correctIndex: 0 },
      { id: 'm2', options: ['d', 'e', 'f'], correctIndex: 1 },
      { id: 'm3', options: ['g', 'h', 'i'], correctIndex: 2 },
    ];

    const saved = buildOptionOrderMap(qs, { rng: makeSeededRng(77) });
    const intact = ensureOptionOrders(qs, saved, { rng: makeSeededRng(88) });
    assert.equal(intact.repaired, false);
    assert.deepEqual(intact.optionOrders, saved);

    const legacy = ensureOptionOrders(qs, undefined, { rng: makeSeededRng(88) });
    assert.equal(legacy.repaired, true);
    for (const q of qs) {
      assert.equal(isValidOptionOrder(legacy.optionOrders[q.id], q.options.length), true);
    }

    const corrupted = ensureOptionOrders(
      qs,
      {
        m1: [2, 0, 1], // valid -> MUST be preserved
        m2: [0, 0, 1], // duplicate -> MUST be repaired
        m3: [0, 5], // wrong length & out of bounds -> MUST be repaired
      },
      { rng: makeSeededRng(91) }
    );
    assert.equal(corrupted.repaired, true);
    assert.deepEqual(corrupted.optionOrders.m1, [2, 0, 1]);
    assert.equal(isValidOptionOrder(corrupted.optionOrders.m2, 3), true);
    assert.equal(isValidOptionOrder(corrupted.optionOrders.m3, 3), true);
  });
});

describe('MCQ Statistical Distribution & Unbiased Shuffling', () => {
  it('eliminates raw answer-position bias across mocks and Reading Part 1 over 1,500 trials', () => {
    const datasets: Array<{ name: string; questions: MCQQuestion[] }> = [
      ...ALL_MOCKS.map((m) => ({
        name: m.id,
        questions: [
          ...m.core.grammarQuestions,
          ...m.core.vocabularyQuestions,
          ...m.reading.part1,
        ],
      })),
      { name: 'READING_PART1_BANK', questions: READING_PART1_BANK },
    ];

    const rng = makeSeededRng(20261223);
    const TRIALS = 1500;

    for (const ds of datasets) {
      const threeOptionQuestions = ds.questions.filter((q) => q.options.length === 3);
      assert.ok(threeOptionQuestions.length > 0, `Expected 3-option MCQs in ${ds.name}`);

      const counts = [0, 0, 0];
      let total = 0;

      for (let t = 0; t < TRIALS; t += 1) {
        for (const q of threeOptionQuestions) {
          const order = createOptionOrder(q.options.length, { rng });
          const displayedCorrectIdx = order.indexOf(q.correctIndex);
          counts[displayedCorrectIdx] += 1;
          total += 1;
        }
      }

      const shares = counts.map((c) => c / total);
      for (let i = 0; i < 3; i += 1) {
        assert.ok(
          shares[i] >= 0.30 && shares[i] <= 0.37,
          `${ds.name} displayed position ${getOptionLetter(i)} share ${shares[i].toFixed(4)} outside expected uniform band [0.30, 0.37]`
        );
      }
    }
  });
});

describe('MCQ Randomizer Integration Coverage (Static Source Check)', () => {
  it('ensures every interactive MCQ surface imports and uses mcqRandomizer', () => {
    const files = [
      'src/pages/ExamEnginePage.tsx',
      'src/pages/PracticeArenaPage.tsx',
      'src/pages/LessonRoomPage.tsx',
      'src/components/ReadingPart1Widget.tsx',
      'src/components/StaticExplanationCard.tsx',
      'src/pages/LandingPage.tsx',
      'src/services/vocabularyQuizService.ts',
    ];
    for (const relPath of files) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const src = fs.readFileSync(fullPath, 'utf8');
      assert.match(
        src,
        /mcqRandomizer/,
        `Expected ${relPath} to use centralized mcqRandomizer utility`
      );
    }
  });

  it('builds valid shuffled 4-option vocabulary quizzes with accurate correctIndex', () => {
    const session = buildVocabularyPracticeSession({
      format: 'mixed-ecs',
      pool: 'all',
      questionCount: 25,
      seed: 1337,
    });
    assert.ok(session.questions.length >= 20);
    const seenPositions = new Set<number>();
    for (const q of session.questions) {
      assert.equal(q.options.length, 4);
      assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < 4);
      assert.equal(new Set(q.options.map((o) => o.trim().toLowerCase())).size, 4);
      seenPositions.add(q.correctIndex);
    }
    assert.ok(seenPositions.size >= 3, 'Expected correct answers distributed across multiple option positions');
  });
});

describe('Complete Interactive MCQ Dataset Integrity Audit', () => {
  it('passes ID uniqueness, option validity, explanation quality, lesson range, and positional-reference checks', () => {
    const banks: Array<{ name: string; questions: MCQQuestion[] }> = [
      { name: 'ALL_MCQ_BANK', questions: ALL_MCQ_BANK },
      { name: 'READING_PART1_BANK', questions: READING_PART1_BANK },
      { name: 'DIAGNOSTIC_QUESTIONS', questions: DIAGNOSTIC_QUESTIONS },
      ...ALL_MOCKS.map((m) => ({
        name: m.id,
        questions: [
          ...m.core.grammarQuestions,
          ...m.core.vocabularyQuestions,
          ...m.reading.part1,
        ],
      })),
      ...Object.values(TERM_TEST_PACKAGES).map((pkg) => ({
        name: pkg.id,
        questions: [
          ...(pkg.core?.grammarQuestions ?? []),
          ...(pkg.core?.vocabularyQuestions ?? []),
          ...(pkg.reading?.part1 ?? []),
        ],
      })),
      {
        name: 'LESSONS_GUIDED',
        questions: ALL_LESSONS.flatMap((l) => l.guidedPractice),
      },
      {
        name: 'LESSONS_INDEP',
        questions: ALL_LESSONS.flatMap((l) => l.independentPractice),
      },
      {
        name: 'LESSONS_QUIZ',
        questions: ALL_LESSONS.flatMap((l) => l.assessmentQuiz),
      },
    ];

    for (const bank of banks) {
      const seenIds = new Set<string>();
      for (const q of bank.questions) {
        assert.equal(seenIds.has(q.id), false, `Duplicate ID "${q.id}" in ${bank.name}`);
        seenIds.add(q.id);

        assert.ok(q.prompt && q.prompt.trim().length > 0, `Empty prompt in ${bank.name}:${q.id}`);
        assert.ok(
          Array.isArray(q.options) && q.options.length >= 2,
          `Too few options in ${bank.name}:${q.id}`
        );
        const exactOpts = new Set(q.options);
        assert.equal(
          exactOpts.size,
          q.options.length,
          `Duplicate option text in ${bank.name}:${q.id}`
        );
        for (const opt of q.options) {
          assert.ok(opt && opt.trim().length > 0, `Empty option in ${bank.name}:${q.id}`);
          assert.equal(
            POSITIONAL_REF_REGEX.test(opt),
            false,
            `Positional reference in option of ${bank.name}:${q.id}: "${opt}"`
          );
        }
        assert.ok(
          Number.isInteger(q.correctIndex) &&
            q.correctIndex >= 0 &&
            q.correctIndex < q.options.length,
          `Invalid correctIndex ${q.correctIndex} in ${bank.name}:${q.id}`
        );
        assert.ok(
          q.explanation && q.explanation.trim().length >= 10,
          `Short/missing explanation in ${bank.name}:${q.id}`
        );
        assert.ok(
          Number.isInteger(q.lessonId) && q.lessonId >= 1 && q.lessonId <= 34,
          `Invalid lessonId ${q.lessonId} in ${bank.name}:${q.id}`
        );
        assert.equal(
          POSITIONAL_REF_REGEX.test(q.prompt),
          false,
          `Positional reference in prompt of ${bank.name}:${q.id}: "${q.prompt}"`
        );
        if (q.hint) {
          assert.equal(
            POSITIONAL_REF_REGEX.test(q.hint),
            false,
            `Positional reference in hint of ${bank.name}:${q.id}: "${q.hint}"`
          );
        }
        assert.equal(
          POSITIONAL_REF_REGEX.test(q.explanation),
          false,
          `Positional reference in explanation of ${bank.name}:${q.id}: "${q.explanation}"`
        );
      }
    }
  });
});
