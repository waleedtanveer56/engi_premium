import type { KnowledgeBaseCategory } from '../../types';
import { KNOWLEDGE_BASE_ARTICLES } from './articles';

export interface KnowledgeBaseCategoryMeta {
  id: KnowledgeBaseCategory;
  label: string;
  description: string;
}

export const KB_CATEGORIES: KnowledgeBaseCategoryMeta[] = [
  {
    id: 'grammar',
    label: 'Grammar',
    description: 'Sentence order, articles, tenses, agreement, modals, connectors & clauses',
  },
  {
    id: 'vocabulary',
    label: 'Vocabulary',
    description: 'Core 4-format strategies, collocations, word families & confused pairs',
  },
  {
    id: 'reading',
    label: 'Reading',
    description: '35-minute pacing and tactical guides for Reading Parts 1–4',
  },
  {
    id: 'writing',
    label: 'Writing',
    description: '50-minute writing timing, word limits, A-R-E formulas & proofreading',
  },
  {
    id: 'email-writing',
    label: 'Email Writing',
    description: 'Part 4 Informal (40–50w) vs Formal (120–150w) dual-register mastery',
  },
  {
    id: 'english-communication',
    label: 'English Communication',
    description: 'Workplace tone, indirect requests, polite disagreement & conciseness',
  },
  {
    id: 'exam-preparation',
    label: 'Examination Preparation',
    description: '110-minute ICAP ECS format, B2 passing routes, reports & study rhythm',
  },
  {
    id: 'common-mistakes',
    label: 'Common Student Mistakes',
    description: 'Top CA traps, Urdu-to-English interference & comma-splice fixes',
  },
];

export { KNOWLEDGE_BASE_ARTICLES };
