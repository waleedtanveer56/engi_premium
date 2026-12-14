import { ALL_LESSONS } from '../lessons';
import { ALL_MOCKS } from '../mocks';
import { ALL_MCQ_BANK } from '../question-banks/coreQuestionBank';
import { READING_PART1_BANK } from '../question-banks/readingTasks';
import type { Lesson, MCQQuestion } from '../../types';

export interface IndexedMCQEntry {
  question: MCQQuestion;
  lesson?: Lesson;
}

let cachedMcqMap: Map<string, IndexedMCQEntry> | null = null;

function buildMcqIndex(): Map<string, IndexedMCQEntry> {
  if (cachedMcqMap) return cachedMcqMap;
  const map = new Map<string, IndexedMCQEntry>();

  const lessonById = new Map<number, Lesson>();
  for (const l of ALL_LESSONS) {
    lessonById.set(l.id, l);
    for (const q of [...l.guidedPractice, ...l.independentPractice, ...l.assessmentQuiz]) {
      map.set(q.id, { question: q, lesson: l });
    }
  }

  for (const q of [...ALL_MCQ_BANK, ...READING_PART1_BANK]) {
    if (!map.has(q.id)) {
      map.set(q.id, { question: q, lesson: lessonById.get(q.lessonId) });
    }
  }

  for (const mock of ALL_MOCKS) {
    const mockQuestions = [
      ...mock.core.grammarQuestions,
      ...mock.core.vocabularyQuestions,
      ...mock.reading.part1,
    ];
    for (const q of mockQuestions) {
      if (!map.has(q.id)) {
        map.set(q.id, { question: q, lesson: lessonById.get(q.lessonId) });
      }
    }
  }

  cachedMcqMap = map;
  return map;
}

export function findIndexedQuestion(questionId: string, fallbackPrompt?: string): IndexedMCQEntry | null {
  const map = buildMcqIndex();
  const byId = map.get(questionId);
  if (byId) return byId;

  if (fallbackPrompt) {
    const clean = fallbackPrompt.trim().toLowerCase();
    for (const entry of map.values()) {
      if (entry.question.prompt.trim().toLowerCase() === clean) {
        return entry;
      }
    }
  }
  return null;
}

export function getAllIndexedQuestions(): MCQQuestion[] {
  const map = buildMcqIndex();
  return Array.from(map.values()).map((entry) => entry.question);
}
