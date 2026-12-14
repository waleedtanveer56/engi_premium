import type { MCQQuestion } from '../../types';
import { ALL_MCQ_BANK, CORE_GRAMMAR_BANK, CORE_VOCABULARY_BANK, STRATEGY_AND_SKILLS_MCQ_BANK } from '../question-banks/coreQuestionBank';
import { READING_PART1_BANK } from '../question-banks/readingTasks';

/**
 * Deterministic, non-duplicate question builder for each lecture's
 * Guided Practice (8), Independent Practice (10), and Assessment Quiz (8).
 * Prioritizes questions authored specifically for lessonId first, then pulls
 * relevant skill-matched items from the bank without repeating any question
 * across the three sections of the same lesson.
 */
export function buildLessonQuestionSets(
  lessonId: number,
  primarySkill: 'grammar' | 'vocabulary' | 'reading' | 'writing' | 'foundation' | 'readiness'
): {
  guidedPractice: MCQQuestion[];
  independentPractice: MCQQuestion[];
  assessmentQuiz: MCQQuestion[];
} {
  const combinedPool: MCQQuestion[] = [
    ...ALL_MCQ_BANK,
    ...READING_PART1_BANK,
  ];

  // 1. Exact lesson questions first
  const own = combinedPool.filter((q) => q.lessonId === lessonId);

  // 2. Skill-aligned fallback pool (deterministic rotation by lessonId so adjacent lessons get fresh drills)
  let skillPool: MCQQuestion[] = [];
  if (primarySkill === 'grammar') {
    skillPool = CORE_GRAMMAR_BANK;
  } else if (primarySkill === 'vocabulary') {
    skillPool = CORE_VOCABULARY_BANK;
  } else if (primarySkill === 'reading') {
    skillPool = [...READING_PART1_BANK, ...STRATEGY_AND_SKILLS_MCQ_BANK.filter((q) => q.skill === 'reading'), ...CORE_VOCABULARY_BANK];
  } else if (primarySkill === 'writing') {
    skillPool = [...STRATEGY_AND_SKILLS_MCQ_BANK, ...CORE_GRAMMAR_BANK, ...CORE_VOCABULARY_BANK];
  } else {
    skillPool = [...STRATEGY_AND_SKILLS_MCQ_BANK, ...CORE_GRAMMAR_BANK, ...CORE_VOCABULARY_BANK, ...READING_PART1_BANK];
  }

  const rotatedOffset = (lessonId * 7) % Math.max(1, skillPool.length);
  const rotatedFallback = [
    ...skillPool.slice(rotatedOffset),
    ...skillPool.slice(0, rotatedOffset),
  ];

  const unique: MCQQuestion[] = [];
  const seenIds = new Set<string>();

  for (const q of [...own, ...rotatedFallback, ...combinedPool]) {
    if (!seenIds.has(q.id)) {
      seenIds.add(q.id);
      unique.push(q);
    }
    if (unique.length >= 26) break;
  }

  // Distribute cleanly: 8 guided, 10 independent, 8 assessment (26 distinct items total)
  return {
    guidedPractice: unique.slice(0, 8),
    independentPractice: unique.slice(8, 18),
    assessmentQuiz: unique.slice(18, 26),
  };
}
