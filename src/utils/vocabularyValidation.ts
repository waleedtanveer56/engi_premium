import type {
  VocabularyCategory,
  VocabularyDifficulty,
  VocabularyEntry,
} from '../types';
import {
  VOCABULARY_CATEGORIES,
  VOCABULARY_ENTRIES,
  normalizeVocabularyHeadword,
} from '../content/vocabulary';

export interface VocabularyValidationReport {
  valid: boolean;
  totalEntries: number;
  uniqueNormalizedHeadwords: number;
  singleWordHeadwords: number;
  phrasalVerbCount: number;
  wordPairCount: number;
  otherMultiwordCount: number;
  countsByCategory: Record<VocabularyCategory, number>;
  countsByLevel: Record<VocabularyDifficulty, number>;
  errors: string[];
  warnings: string[];
}

const VALID_LEVELS = new Set<VocabularyDifficulty>([
  'beginner',
  'intermediate',
  'advanced',
]);

// Known unrelated single words whose endings happen to overlap superficially with another headword
const ALLOWED_SUPERFICIAL_PAIRS = new Set([
  'alter|altar',
  'asset|assent',
  'access|excess',
  'moral|morale',
  'later|latter',
  'sight|site',
  'course|coarse',
  'loose|lose',
  'quiet|quite',
  'proceed|precede',
  'personal|personnel',
  'economic|economical',
  'historic|historical',
  'classic|classical',
  'practice|practise',
  'licence|license',
  'advice|advise',
  'ensure|insure',
  'assure|ensure',
  'affect|effect',
  'accept|except',
  'adapt|adopt',
  'elicit|illicit',
  'eminent|imminent',
  'credible|creditable',
  'censor|censure',
  'council|counsel',
  'desert|dessert',
  'breath|breathe',
  'cloth|clothe',
  'beside|besides',
  'custom|customs',
  'minute|minutes',
]);

const UNINTENDED_US_SPELLING_RE =
  /\b(color|colors|colored|center|centers|centered|analyze|analyzes|analyzed|organize|organizes|organized|canceled|favor|favors|favored|defense|labor|neighbor|behavior)\b/i;

export function validateVocabularyDataset(
  entries: VocabularyEntry[] = VOCABULARY_ENTRIES,
  minRequired = 1000
): VocabularyValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const countsByCategory = Object.fromEntries(
    VOCABULARY_CATEGORIES.map((c) => [c, 0])
  ) as Record<VocabularyCategory, number>;

  const countsByLevel: Record<VocabularyDifficulty, number> = {
    beginner: 0,
    intermediate: 0,
    advanced: 0,
  };

  const seenIds = new Set<string>();
  const seenNormalizedWords = new Map<string, VocabularyEntry>();
  const singleWordEntries: VocabularyEntry[] = [];

  let singleWordHeadwords = 0;
  let phrasalVerbCount = 0;
  let wordPairCount = 0;
  let otherMultiwordCount = 0;

  for (const entry of entries) {
    if (!entry.id || !entry.id.trim()) {
      errors.push(`Entry "${entry.word}" is missing an id.`);
    } else if (seenIds.has(entry.id)) {
      errors.push(`Duplicate id found: ${entry.id}`);
    } else {
      seenIds.add(entry.id);
    }

    const norm = normalizeVocabularyHeadword(entry.word);
    if (!norm) {
      errors.push(`Entry "${entry.id}" has an empty word.`);
    } else if (seenNormalizedWords.has(norm)) {
      const first = seenNormalizedWords.get(norm)!;
      errors.push(
        `Duplicate normalized headword "${norm}": in ${first.id} (${first.category}) and ${entry.id} (${entry.category})`
      );
    } else {
      seenNormalizedWords.set(norm, entry);
    }

    if (!VOCABULARY_CATEGORIES.includes(entry.category)) {
      errors.push(`Entry "${entry.word}" has invalid category: ${entry.category}`);
    } else {
      countsByCategory[entry.category] += 1;
    }

    if (!VALID_LEVELS.has(entry.level)) {
      errors.push(`Entry "${entry.word}" has invalid level: ${entry.level}`);
    } else {
      countsByLevel[entry.level] += 1;
    }

    if (!entry.partOfSpeech || !entry.partOfSpeech.trim()) {
      errors.push(`Entry "${entry.word}" is missing partOfSpeech.`);
    }

    if (!entry.definition || entry.definition.trim().length < 8) {
      errors.push(`Entry "${entry.word}" has missing or too short definition.`);
    }

    if (!entry.example || entry.example.trim().length < 8) {
      errors.push(`Entry "${entry.word}" has missing or too short example.`);
    }

    if (!Array.isArray(entry.tags) || entry.tags.length === 0) {
      errors.push(`Entry "${entry.word}" must include at least one tag.`);
    }

    if (entry.entryType !== 'word_pair') {
      const textToCheck = [entry.word, entry.definition, entry.example].join(' ');
      const usMatch = textToCheck.match(UNINTENDED_US_SPELLING_RE);
      if (usMatch) {
        errors.push(`Entry "${entry.word}" (${entry.id}) contains US spelling "${usMatch[0]}"; use British English.`);
      }
    }

    if (entry.entryType === 'word_pair' && (!entry.contrastiveExample || entry.contrastiveExample.trim().length < 8)) {
      errors.push(`Word pair "${entry.word}" is missing contrastiveExample.`);
    }

    if (entry.entryType === 'phrasal_verb' && (!entry.grammarPattern || !entry.grammarPattern.trim())) {
      errors.push(`Phrasal verb "${entry.word}" is missing grammarPattern.`);
    }

    for (const fam of entry.wordFamily) {
      if (!fam || fam.trim().length < 2) {
        errors.push(`Entry "${entry.word}" has invalid blank wordFamily value.`);
      }
    }

    if (entry.entryType === 'phrasal_verb') {
      phrasalVerbCount += 1;
    } else if (entry.entryType === 'word_pair') {
      wordPairCount += 1;
    } else if (/\s/.test(norm)) {
      otherMultiwordCount += 1;
    } else {
      singleWordHeadwords += 1;
      singleWordEntries.push(entry);
    }
  }

  // Check simple plural / past / -ing duplicate padding among single-word entries
  const singleSet = new Set(singleWordEntries.map((e) => normalizeVocabularyHeadword(e.word)));
  for (const w of singleSet) {
    const candidates = [
      w + 's',
      w + 'es',
      w + 'ed',
      w + 'd',
      w + 'ing',
    ];
    for (const c of candidates) {
      if (singleSet.has(c)) {
        const pairKey = [w, c].sort().join('|');
        if (!ALLOWED_SUPERFICIAL_PAIRS.has(pairKey)) {
          errors.push(`Possible inflectional duplicate headwords: "${w}" and "${c}"`);
        }
      }
    }
    if (w.endsWith('y') && singleSet.has(w.slice(0, -1) + 'ies')) {
      errors.push(`Possible plural duplicate: "${w}" and "${w.slice(0, -1)}ies"`);
    }
  }

  if (entries.length < minRequired) {
    errors.push(
      `Total vocabulary entries (${entries.length}) is below required minimum (${minRequired}).`
    );
  }

  if (seenNormalizedWords.size < minRequired) {
    errors.push(
      `Unique normalized headwords (${seenNormalizedWords.size}) is below required minimum (${minRequired}).`
    );
  }

  return {
    valid: errors.length === 0,
    totalEntries: entries.length,
    uniqueNormalizedHeadwords: seenNormalizedWords.size,
    singleWordHeadwords,
    phrasalVerbCount,
    wordPairCount,
    otherMultiwordCount,
    countsByCategory,
    countsByLevel,
    errors,
    warnings,
  };
}
