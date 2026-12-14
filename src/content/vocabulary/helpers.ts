import type {
  VocabularyCategory,
  VocabularyDifficulty,
  VocabularyEntry,
  VocabularyEntryType,
  VocabularyPartOfSpeech,
} from '../../types';

export interface CompactVocabItem {
  word: string;
  pos: VocabularyPartOfSpeech;
  def: string;
  ex: string;
  syn?: string[];
  ant?: string[];
  col?: string[];
  fam?: string[];
  lvl: VocabularyDifficulty;
  tags: string[];
  ipa?: string;
  urdu?: string;
  pattern?: string;
  contrast?: string;
  reg?: 'formal' | 'neutral' | 'informal';
  type?: VocabularyEntryType;
}

export function slugifyHeadword(word: string): string {
  return word
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildCategoryEntries(
  category: VocabularyCategory,
  prefix: string,
  items: CompactVocabItem[],
  defaultType: VocabularyEntryType = 'word'
): VocabularyEntry[] {
  return items.map((item, idx) => {
    const cleanWord = item.word.trim();
    const num = String(idx + 1).padStart(3, '0');
    const inferredType: VocabularyEntryType =
      item.type ??
      (category === 'phrasal-verbs'
        ? 'phrasal_verb'
        : category === 'word-pairs'
        ? 'word_pair'
        : defaultType);

    return {
      id: `${prefix}-${num}-${slugifyHeadword(cleanWord)}`,
      word: cleanWord,
      entryType: inferredType,
      pronunciation: item.ipa,
      partOfSpeech: item.pos,
      definition: item.def.trim(),
      example: item.ex.trim(),
      contrastiveExample: item.contrast?.trim(),
      grammarPattern: item.pattern?.trim(),
      register: item.reg,
      synonyms: item.syn ?? [],
      antonyms: item.ant ?? [],
      collocations: item.col ?? [],
      wordFamily: item.fam ?? [],
      category,
      level: item.lvl,
      tags: item.tags,
      urduMeaning: item.urdu,
    };
  });
}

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
