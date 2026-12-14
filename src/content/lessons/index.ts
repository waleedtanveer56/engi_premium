import type { Lesson } from '../../types';
import { ALL_MCQ_BANK } from '../question-banks/coreQuestionBank';
import {
  READING_PART1_BANK,
  READING_PART2_TASKS,
  READING_PART3_TASKS,
  READING_PART4_TASKS,
} from '../question-banks/readingTasks';
import {
  PAIRED_EMAIL_SCENARIOS,
  WRITING_PART1_SETS,
  WRITING_PART2_PROMPTS,
  WRITING_PART3_SETS,
  WRITING_PART4_FORMAL,
  WRITING_PART4_INFORMAL,
} from '../question-banks/writingPrompts';
import { MODULE_1_AND_2_LESSONS } from './module1And2';
import { MODULE_3_AND_4_LESSONS } from './module3And4';
import { MODULE_5_AND_6_LESSONS } from './module5And6';

export const ALL_LESSONS: Lesson[] = [
  ...MODULE_1_AND_2_LESSONS,
  ...MODULE_3_AND_4_LESSONS,
  ...MODULE_5_AND_6_LESSONS,
].sort((a, b) => a.id - b.id);

export function getLessonById(id: number): Lesson | undefined {
  return ALL_LESSONS.find((l) => l.id === id);
}

export function getLessonsByModule(moduleId: number): Lesson[] {
  return ALL_LESSONS.filter((l) => l.moduleId === moduleId);
}

export function getTotalQuestionBankCount(): number {
  return (
    ALL_MCQ_BANK.length +
    READING_PART1_BANK.length +
    READING_PART2_TASKS.length +
    READING_PART3_TASKS.length * 7 +
    READING_PART4_TASKS.length * 7 +
    WRITING_PART1_SETS.length * 5 +
    WRITING_PART2_PROMPTS.length +
    WRITING_PART3_SETS.length * 3 +
    WRITING_PART4_INFORMAL.length +
    WRITING_PART4_FORMAL.length +
    PAIRED_EMAIL_SCENARIOS.length * 2
  );
}
