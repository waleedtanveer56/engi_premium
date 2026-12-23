/**
 * In-memory-only store for authenticated, device-verified premium course content.
 *
 * Security invariants:
 * - Zero `import` of runtime data from `src/content/{lessons,question-banks,mocks,vocabulary,knowledge-base,reference-library,explanations}`.
 * - Never persisted to localStorage, sessionStorage, IndexedDB, or Cache Storage.
 * - Immediately wiped on logout, session replacement, device rejection, or authorization failure.
 */

import type { TermExamPackage } from '../content/mocks/termTests';
import type {
  PairedEmailScenario,
  WritingPart1MessageSet,
} from '../content/question-banks/writingPrompts';
import type { ReferenceItem } from '../content/reference-library/writingReferences';
import type {
  KnowledgeBaseArticle,
  Lesson,
  LongTextTask,
  MCQQuestion,
  MockExamDefinition,
  OpinionMatchTask,
  SentenceOrderTask,
  VocabularyEntry,
  WritingSelfChecklistItem,
  WritingTaskPrompt,
} from '../types';

export interface ProtectedCourseBundle {
  lessons: Lesson[];
  questionBanks: {
    coreGrammar: MCQQuestion[];
    coreVocabulary: MCQQuestion[];
    diagnostic: MCQQuestion[];
    strategyAndSkills: MCQQuestion[];
    readingPart1: MCQQuestion[];
    readingPart2: SentenceOrderTask[];
    readingPart3: OpinionMatchTask[];
    readingPart4: LongTextTask[];
    writingPart1Sets: WritingPart1MessageSet[];
    writingPart2Prompts: WritingTaskPrompt[];
    writingPart3Sets: WritingTaskPrompt[];
    writingPart4Informal: WritingTaskPrompt[];
    writingPart4Formal: WritingTaskPrompt[];
    pairedEmailScenarios: PairedEmailScenario[];
  };
  mocks: MockExamDefinition[];
  termTests: Record<'term-core' | 'term-reading' | 'term-writing', TermExamPackage>;
  vocabulary: VocabularyEntry[];
  knowledgeBaseArticles: KnowledgeBaseArticle[];
  writingReferences: {
    items: ReferenceItem[];
    selfChecklist: Record<1 | 2 | 3 | 4, WritingSelfChecklistItem[]>;
  };
  issuedAt: string;
}

const EMPTY_CHECKLIST: Record<1 | 2 | 3 | 4, WritingSelfChecklistItem[]> = {
  1: [],
  2: [],
  3: [],
  4: [],
};

let activeBundle: ProtectedCourseBundle | null = null;
let vocabByIdCache: Map<string, VocabularyEntry> | null = null;
let vocabByWordCache: Map<string, VocabularyEntry> | null = null;
let indexedQuestionsCache: Map<string, MCQQuestion> | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeProtectedContent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setProtectedCourseBundle(bundle: ProtectedCourseBundle): void {
  activeBundle = bundle;
  vocabByIdCache = new Map(bundle.vocabulary.map((e) => [e.id, e]));
  vocabByWordCache = new Map(
    bundle.vocabulary.map((e) => [e.word.trim().toLowerCase().replace(/\s+/g, ' '), e])
  );
  const qMap = new Map<string, MCQQuestion>();
  const push = (list: readonly MCQQuestion[]) => {
    for (const q of list) {
      if (!qMap.has(q.id)) qMap.set(q.id, q);
    }
  };
  for (const lesson of bundle.lessons) {
    push(lesson.guidedPractice);
    push(lesson.independentPractice);
    push(lesson.assessmentQuiz);
  }
  push(bundle.questionBanks.coreGrammar);
  push(bundle.questionBanks.coreVocabulary);
  push(bundle.questionBanks.diagnostic);
  push(bundle.questionBanks.strategyAndSkills);
  push(bundle.questionBanks.readingPart1);
  for (const mock of bundle.mocks) {
    push(mock.core.grammarQuestions);
    push(mock.core.vocabularyQuestions);
    push(mock.reading.part1);
  }
  indexedQuestionsCache = qMap;
  notify();
}

export function clearProtectedCourseBundle(): void {
  activeBundle = null;
  vocabByIdCache = null;
  vocabByWordCache = null;
  indexedQuestionsCache = null;
  notify();
}

export function hasProtectedCourseBundle(): boolean {
  return activeBundle !== null;
}

export function getProtectedBundleOrNull(): ProtectedCourseBundle | null {
  return activeBundle;
}

export function getProtectedLessons(): Lesson[] {
  return activeBundle?.lessons ?? [];
}

export function getProtectedLesson(id: number): Lesson | undefined {
  return activeBundle?.lessons.find((l) => l.id === id);
}

export function getProtectedQuestionBanks(): ProtectedCourseBundle['questionBanks'] {
  return (
    activeBundle?.questionBanks ?? {
      coreGrammar: [],
      coreVocabulary: [],
      diagnostic: [],
      strategyAndSkills: [],
      readingPart1: [],
      readingPart2: [],
      readingPart3: [],
      readingPart4: [],
      writingPart1Sets: [],
      writingPart2Prompts: [],
      writingPart3Sets: [],
      writingPart4Informal: [],
      writingPart4Formal: [],
      pairedEmailScenarios: [],
    }
  );
}

export function getProtectedMocks(): MockExamDefinition[] {
  return activeBundle?.mocks ?? [];
}

export function getProtectedMockById(id: string): MockExamDefinition | undefined {
  return activeBundle?.mocks.find((m) => m.id === id);
}

export function getProtectedTermPackageById(id: string): TermExamPackage | undefined {
  return activeBundle?.termTests[id as 'term-core' | 'term-reading' | 'term-writing'];
}

export function getProtectedVocabulary(): VocabularyEntry[] {
  return activeBundle?.vocabulary ?? [];
}

export function getProtectedVocabularyByIdMap(): ReadonlyMap<string, VocabularyEntry> {
  return vocabByIdCache ?? new Map();
}

export function getProtectedVocabularyByWordMap(): ReadonlyMap<string, VocabularyEntry> {
  return vocabByWordCache ?? new Map();
}

export function getProtectedKnowledgeBaseArticles(): KnowledgeBaseArticle[] {
  return activeBundle?.knowledgeBaseArticles ?? [];
}

export function getProtectedWritingReferences(): ProtectedCourseBundle['writingReferences'] {
  return activeBundle?.writingReferences ?? { items: [], selfChecklist: EMPTY_CHECKLIST };
}

export function findProtectedIndexedQuestion(questionId: string): MCQQuestion | undefined {
  return indexedQuestionsCache?.get(questionId);
}

export function getAllProtectedIndexedQuestions(): MCQQuestion[] {
  return indexedQuestionsCache ? Array.from(indexedQuestionsCache.values()) : [];
}
