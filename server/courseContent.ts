import { KNOWLEDGE_BASE_ARTICLES } from '../src/content/knowledge-base/index.ts';
import { ALL_LESSONS } from '../src/content/lessons/index.ts';
import { ALL_MOCKS } from '../src/content/mocks/index.ts';
import { TERM_TEST_PACKAGES } from '../src/content/mocks/termTests.ts';
import {
  CORE_GRAMMAR_BANK,
  CORE_VOCABULARY_BANK,
  DIAGNOSTIC_QUESTIONS,
  STRATEGY_AND_SKILLS_MCQ_BANK,
} from '../src/content/question-banks/coreQuestionBank.ts';
import {
  READING_PART1_BANK,
  READING_PART2_TASKS,
  READING_PART3_TASKS,
  READING_PART4_TASKS,
} from '../src/content/question-banks/readingTasks.ts';
import {
  PAIRED_EMAIL_SCENARIOS,
  WRITING_PART1_SETS,
  WRITING_PART2_PROMPTS,
  WRITING_PART3_SETS,
  WRITING_PART4_FORMAL,
  WRITING_PART4_INFORMAL,
} from '../src/content/question-banks/writingPrompts.ts';
import {
  WRITING_REFERENCE_ITEMS,
  WRITING_SELF_CHECKLIST,
} from '../src/content/reference-library/writingReferences.ts';
import { VOCABULARY_ENTRIES } from '../src/content/vocabulary/index.ts';
import type { ProtectedCourseBundle } from '../src/services/protectedContentStore.ts';

let cachedBundle: ProtectedCourseBundle | null = null;

/**
 * Server-side-only accessor for protected premium course content.
 * Never imported by browser bundles; served exclusively through authenticated
 * and device-verified Cloudflare Worker / Express API endpoints.
 */
export function getProtectedCourseBundle(): ProtectedCourseBundle {
  if (!cachedBundle) {
    cachedBundle = {
      lessons: ALL_LESSONS,
      questionBanks: {
        coreGrammar: CORE_GRAMMAR_BANK,
        coreVocabulary: CORE_VOCABULARY_BANK,
        diagnostic: DIAGNOSTIC_QUESTIONS,
        strategyAndSkills: STRATEGY_AND_SKILLS_MCQ_BANK,
        readingPart1: READING_PART1_BANK,
        readingPart2: READING_PART2_TASKS,
        readingPart3: READING_PART3_TASKS,
        readingPart4: READING_PART4_TASKS,
        writingPart1Sets: WRITING_PART1_SETS,
        writingPart2Prompts: WRITING_PART2_PROMPTS,
        writingPart3Sets: WRITING_PART3_SETS,
        writingPart4Informal: WRITING_PART4_INFORMAL,
        writingPart4Formal: WRITING_PART4_FORMAL,
        pairedEmailScenarios: PAIRED_EMAIL_SCENARIOS,
      },
      mocks: ALL_MOCKS,
      termTests: TERM_TEST_PACKAGES,
      vocabulary: VOCABULARY_ENTRIES,
      knowledgeBaseArticles: KNOWLEDGE_BASE_ARTICLES,
      writingReferences: {
        items: WRITING_REFERENCE_ITEMS,
        selfChecklist: WRITING_SELF_CHECKLIST,
      },
      issuedAt: new Date().toISOString(),
    };
  }
  return {
    ...cachedBundle,
    issuedAt: new Date().toISOString(),
  };
}

export function getProtectedLessonById(lessonId: number) {
  return ALL_LESSONS.find((l) => l.id === lessonId) ?? null;
}

export function getProtectedMockOrTermById(id: string) {
  const mock = ALL_MOCKS.find((m) => m.id === id);
  if (mock) return { kind: 'mock' as const, data: mock };
  const term = TERM_TEST_PACKAGES[id as keyof typeof TERM_TEST_PACKAGES];
  if (term) return { kind: 'term' as const, data: term };
  return null;
}

export function getProtectedLessonsSummary() {
  return ALL_LESSONS.map((l) => ({
    id: l.id,
    moduleId: l.moduleId,
    numberLabel: l.numberLabel,
    title: l.title,
    skill: l.skill,
    level: l.level,
    estimatedMinutes: l.estimatedMinutes,
    objectives: l.objectives,
  }));
}
