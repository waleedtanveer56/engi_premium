import type { MCQQuestion } from '../../types';
import { ALL_MCQ_BANK } from '../question-banks/coreQuestionBank';
import { READING_PART1_BANK } from '../question-banks/readingTasks';

/**
 * Deterministic, strictly on-topic question builder for each lecture's
 * Guided Practice, Independent Practice, and Assessment Quiz.
 * Draws exclusively from items authored for lessonId with zero duplicates
 * and zero off-topic fallback from unrelated lessons.
 */
export function buildLessonQuestionSets(
  lessonId: number,
  _primarySkill: 'grammar' | 'vocabulary' | 'reading' | 'writing' | 'foundation' | 'readiness'
): {
  guidedPractice: MCQQuestion[];
  independentPractice: MCQQuestion[];
  assessmentQuiz: MCQQuestion[];
} {
  const combinedPool: MCQQuestion[] = [
    ...ALL_MCQ_BANK,
    ...READING_PART1_BANK,
  ];

  const unique: MCQQuestion[] = [];
  const seenIds = new Set<string>();

  for (const q of combinedPool) {
    if (q.lessonId === lessonId && !seenIds.has(q.id)) {
      seenIds.add(q.id);
      unique.push(q);
    }
  }

  // Balanced 3-way split (e.g. 15 -> 5/5/5; 16 -> 6/5/5; 18 -> 6/6/6; 20 -> 6/7/7)
  const guidedCount = unique.length >= 16 ? 6 : Math.max(1, Math.floor(unique.length / 3));
  const remaining = unique.length - guidedCount;
  const indepCount = Math.floor(remaining / 2);

  return {
    guidedPractice: unique.slice(0, guidedCount),
    independentPractice: unique.slice(guidedCount, guidedCount + indepCount),
    assessmentQuiz: unique.slice(guidedCount + indepCount),
  };
}
