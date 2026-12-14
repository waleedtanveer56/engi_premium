import type { VocabularyCategory, VocabularyEntry } from '../../types';
import { ACADEMIC_VOCABULARY } from './academic';
import { BUSINESS_VOCABULARY } from './business';
import { WORKPLACE_VOCABULARY } from './workplace';
import { COMMUNICATION_VOCABULARY } from './communication';
import { GENERAL_VOCABULARY } from './general-english';
import { OPINIONS_VOCABULARY } from './opinions-and-attitudes';
import { READING_VOCABULARY } from './reading';
import { WRITING_VOCABULARY } from './writing';
import { PHRASAL_VERBS_VOCABULARY } from './phrasal-verbs';
import { WORD_PAIRS_VOCABULARY } from './word-pairs';
import { VOCABULARY_CATEGORY_META } from './helpers';

export { VOCABULARY_CATEGORY_META } from './helpers';

export const VOCABULARY_CATEGORIES: VocabularyCategory[] = VOCABULARY_CATEGORY_META.map(
  (meta) => meta.id
);

export const VOCABULARY_ENTRIES: VocabularyEntry[] = [
  ...ACADEMIC_VOCABULARY,
  ...BUSINESS_VOCABULARY,
  ...WORKPLACE_VOCABULARY,
  ...COMMUNICATION_VOCABULARY,
  ...GENERAL_VOCABULARY,
  ...OPINIONS_VOCABULARY,
  ...READING_VOCABULARY,
  ...WRITING_VOCABULARY,
  ...PHRASAL_VERBS_VOCABULARY,
  ...WORD_PAIRS_VOCABULARY,
];

export const VOCABULARY_BY_ID: ReadonlyMap<string, VocabularyEntry> = new Map(
  VOCABULARY_ENTRIES.map((entry) => [entry.id, entry])
);

export function normalizeVocabularyHeadword(word: string): string {
  return word.toLowerCase().trim().replace(/\s+/g, ' ');
}

export const VOCABULARY_BY_NORMALIZED_WORD: ReadonlyMap<string, VocabularyEntry> = new Map(
  VOCABULARY_ENTRIES.map((entry) => [normalizeVocabularyHeadword(entry.word), entry])
);

export {
  ACADEMIC_VOCABULARY,
  BUSINESS_VOCABULARY,
  WORKPLACE_VOCABULARY,
  COMMUNICATION_VOCABULARY,
  GENERAL_VOCABULARY,
  OPINIONS_VOCABULARY,
  READING_VOCABULARY,
  WRITING_VOCABULARY,
  PHRASAL_VERBS_VOCABULARY,
  WORD_PAIRS_VOCABULARY,
};
