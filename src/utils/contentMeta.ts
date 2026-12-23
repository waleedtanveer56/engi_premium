/**
 * Public-safe, lightweight category metadata and normalisers.
 * Zero lesson bodies, quiz prompts, vocabulary entries, or reference templates live here,
 * so browser UI components can import labels without bundling protected course content.
 */

import type { KnowledgeBaseCategory, ReferenceCategory, VocabularyCategory } from '../types';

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

export const REFERENCE_CATEGORY_META: Array<{ id: ReferenceCategory; label: string }> = [
  { id: 'email-templates', label: 'Email Templates' },
  { id: 'openings-closings', label: 'Openings & Closings' },
  { id: 'communicative-functions', label: 'Communicative Functions' },
  { id: 'formal-vocabulary', label: 'Formal Vocabulary' },
  { id: 'connectors', label: 'Connectors' },
  { id: 'incorrect-vs-improved', label: 'Incorrect vs Improved' },
];

export const VOCABULARY_CATEGORY_META: Array<{
  id: VocabularyCategory;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'academic',
    label: 'Academic & Educational',
    shortLabel: 'Academic',
    description: 'Research, critical thinking, study methods, analysis, and academic argumentation.',
  },
  {
    id: 'business',
    label: 'Business & Professional',
    shortLabel: 'Business',
    description: 'Operations, financial communication, strategy, compliance, clients, and negotiations.',
  },
  {
    id: 'workplace',
    label: 'Workplace & Employment',
    shortLabel: 'Workplace',
    description: 'Recruitment, teamwork, deadlines, leadership, appraisals, and office life.',
  },
  {
    id: 'communication',
    label: 'Communication & Interpersonal',
    shortLabel: 'Communication',
    description: 'Meetings, clarification, persuasion, feedback, requests, and handling complaints.',
  },
  {
    id: 'general',
    label: 'General Intermediate English',
    shortLabel: 'General English',
    description: 'High-utility adjectives, verbs, nouns, and adverbs across reading and writing tasks.',
  },
  {
    id: 'opinions',
    label: 'Opinions, Attitudes & Emotions',
    shortLabel: 'Opinions & Emotions',
    description: 'Agreement, hesitation, concern, confidence, disappointment, and appreciation.',
  },
  {
    id: 'reading',
    label: 'Reading & Comprehension',
    shortLabel: 'Reading',
    description: 'Contrast signals, cause-and-effect, author tone, inference, and text cohesion.',
  },
  {
    id: 'writing',
    label: 'Writing & Formal English',
    shortLabel: 'Writing',
    description: 'Formal correspondence, email vocabulary, register upgrades, and polite phrasing.',
  },
  {
    id: 'phrasal-verbs',
    label: 'Phrasal Verbs',
    shortLabel: 'Phrasal Verbs',
    description: 'Separable and inseparable multiword verbs for informal emails and Core comprehension.',
  },
  {
    id: 'word-pairs',
    label: 'Commonly Confused Words & Pairs',
    shortLabel: 'Word Pairs',
    description: 'High-trap lookalikes and soundalikes with side-by-side contrastive examples.',
  },
];

export const VOCABULARY_CATEGORIES: VocabularyCategory[] = VOCABULARY_CATEGORY_META.map(
  (meta) => meta.id
);

export function normalizeVocabularyHeadword(word: string): string {
  return word.toLowerCase().trim().replace(/\s+/g, ' ');
}
