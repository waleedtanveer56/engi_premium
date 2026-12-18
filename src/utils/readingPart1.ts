import type { MCQQuestion } from '../types';

export const READING_PART1_SET_SIZE = 5;

export function sliceReadingPart1Set(
  items: readonly MCQQuestion[],
  setIdx: number,
  setSize = READING_PART1_SET_SIZE
): MCQQuestion[] {
  if (items.length === 0 || setSize <= 0) return [];
  const totalSets = Math.max(1, Math.ceil(items.length / setSize));
  const safeSetIdx = Math.max(0, Math.min(setIdx, totalSets - 1));
  return items.slice(safeSetIdx * setSize, (safeSetIdx + 1) * setSize);
}

export function getReadingPart1Progress(
  currentItems: readonly MCQQuestion[],
  answers: Record<string, number>,
  submitted: boolean
): {
  answeredCount: number;
  unansweredCount: number;
  correctCount: number;
  accuracyPercent: number;
} {
  let answeredCount = 0;
  let correctCount = 0;
  for (const q of currentItems) {
    const picked = answers[q.id];
    if (picked !== undefined) {
      answeredCount++;
      if (submitted && picked === q.correctIndex) {
        correctCount++;
      }
    }
  }
  const total = currentItems.length;
  return {
    answeredCount,
    unansweredCount: Math.max(0, total - answeredCount),
    correctCount,
    accuracyPercent: total > 0 ? Math.round((correctCount / total) * 100) : 0,
  };
}

export function clearReadingPart1SetAnswers(
  answers: Record<string, number>,
  currentItems: readonly MCQQuestion[]
): Record<string, number> {
  const next = { ...answers };
  for (const q of currentItems) {
    delete next[q.id];
  }
  return next;
}

export function calculateElapsedMinutes(startedAtMs: number, completedAtMs: number): number {
  const diffMs = Math.max(0, completedAtMs - startedAtMs);
  return Math.round(diffMs / 60_000);
}
