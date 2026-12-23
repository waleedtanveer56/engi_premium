import type {
  VocabularyCategory,
  VocabularyDifficulty,
  VocabularyEntry,
  VocabularyPracticeFormat,
  VocabularyPracticePool,
  VocabularyProgressRecord,
} from '../types';
import { getProtectedVocabulary } from './protectedContentStore';
import {
  getEffectiveWordStatus,
  isWordDifficult,
  isWordDueForRevision,
} from './vocabularyService';
import { createOptionOrder } from '../utils/mcqRandomizer';

export interface VocabularyPracticeFormatMeta {
  id: VocabularyPracticeFormat;
  label: string;
  shortLabel: string;
  description: string;
}

export const VOCABULARY_PRACTICE_FORMATS: VocabularyPracticeFormatMeta[] = [
  {
    id: 'word-to-definition',
    label: 'Word to Definition',
    shortLabel: 'Word -> Def',
    description: 'See a headword and identify its exact English definition.',
  },
  {
    id: 'definition-to-word',
    label: 'Definition to Word',
    shortLabel: 'Def -> Word',
    description: 'Read a clear definition and choose the exact headword that matches it.',
  },
  {
    id: 'synonym-matching',
    label: 'Synonym Matching',
    shortLabel: 'Synonyms',
    description: 'Select the closest natural synonym for an ICAP ECS vocabulary item.',
  },
  {
    id: 'antonym-matching',
    label: 'Antonym Matching',
    shortLabel: 'Antonyms',
    description: 'Identify the accurate opposite meaning among believable distractors.',
  },
  {
    id: 'contextual-usage',
    label: 'Contextual Usage',
    shortLabel: 'Context Gap',
    description: 'Fill the sentence blank with the only word that fits meaning and grammar.',
  },
  {
    id: 'collocations',
    label: 'Collocations',
    shortLabel: 'Collocations',
    description: 'Recognise authentic business and academic word pairings.',
  },
  {
    id: 'word-family',
    label: 'Word Family',
    shortLabel: 'Word Family',
    description: 'Connect headwords with their accurate noun, verb, adjective, or adverb forms.',
  },
  {
    id: 'phrasal-verbs',
    label: 'Phrasal Verbs',
    shortLabel: 'Phrasal Verbs',
    description: 'Master workplace and exam phrasal verbs in realistic sentences.',
  },
  {
    id: 'word-pairs',
    label: 'Word Pairs',
    shortLabel: 'Word Pairs',
    description: 'Distinguish commonly confused look-alike and sound-alike pairs.',
  },
  {
    id: 'mixed-ecs',
    label: 'Mixed ECS Challenge',
    shortLabel: 'Mixed ECS',
    description: 'Balanced exam-style mix combining definitions, synonyms, context, collocations, and pairs.',
  },
];

export interface VocabularyQuizQuestion {
  id: string;
  wordId: string;
  word: string;
  format: VocabularyPracticeFormat;
  prompt: string;
  contextSentence?: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  ruleTip: string;
  example: string;
}

export interface VocabularyQuizBuildOptions {
  format: VocabularyPracticeFormat;
  pool: VocabularyPracticePool;
  questionCount: 10 | 20 | 25 | 50;
  categoryFilter?: VocabularyCategory | 'all';
  levelFilter?: VocabularyDifficulty | 'all';
  focusWordId?: string;
  entries?: VocabularyEntry[];
  progressMap?: Map<string, VocabularyProgressRecord>;
  savedSet?: Set<string>;
  nowMs?: number;
  seed?: number;
}

export interface VocabularyQuizBuildResult {
  questions: VocabularyQuizQuestion[];
  eligiblePoolCount: number;
  fallbackNotice?: string;
}

export interface VocabularyQuizEvaluation {
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  accuracyPercent: number;
  timeSpentSeconds: number;
  incorrectWordIds: string[];
  resultsByQuestion: Array<{
    questionId: string;
    wordId: string;
    word: string;
    format: VocabularyPracticeFormat;
    selectedIndex: number | undefined;
    correctIndex: number;
    isCorrect: boolean;
  }>;
}

function createRng(seed?: number): () => number {
  if (typeof seed !== 'number') return () => Math.random();
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function maskWordInSentence(sentence: string, word: string): { masked: string; didMask: boolean } {
  const base = word.trim();
  const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Match base word or simple inflectional variants at word boundary
  const exactRegex = new RegExp(`\\b${escaped}(?:s|es|ed|d|ing)?\\b`, 'i');
  if (exactRegex.test(sentence)) {
    return {
      masked: sentence.replace(exactRegex, '_______'),
      didMask: true,
    };
  }
  // For phrasal verbs like "carry out" try matching first word
  if (base.includes(' ') && !base.includes(' vs ')) {
    const parts = base.split(/\s+/);
    const first = parts[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rest = parts.slice(1).join('\\s+').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pvRegex = new RegExp(`\\b${first}(?:s|es|ed|d|ing)?\\s+${rest}\\b`, 'i');
    if (pvRegex.test(sentence)) {
      return {
        masked: sentence.replace(pvRegex, '_______'),
        didMask: true,
      };
    }
  }
  return { masked: sentence, didMask: false };
}

function pickDistinctDistractorEntries(
  target: VocabularyEntry,
  allEntries: VocabularyEntry[],
  needed: number,
  rng: () => number,
  predicate?: (candidate: VocabularyEntry) => boolean
): VocabularyEntry[] {
  const forbiddenWords = new Set<string>([
    target.word.toLowerCase(),
    ...target.synonyms.map((s) => s.toLowerCase()),
    ...target.antonyms.map((a) => a.toLowerCase()),
  ]);

  const sameCategoryAndPos = allEntries.filter(
    (e) =>
      e.id !== target.id &&
      !forbiddenWords.has(e.word.toLowerCase()) &&
      e.category === target.category &&
      e.partOfSpeech === target.partOfSpeech &&
      (!predicate || predicate(e))
  );

  const samePos = allEntries.filter(
    (e) =>
      e.id !== target.id &&
      !forbiddenWords.has(e.word.toLowerCase()) &&
      e.partOfSpeech === target.partOfSpeech &&
      (!predicate || predicate(e))
  );

  const anyValid = allEntries.filter(
    (e) =>
      e.id !== target.id &&
      !forbiddenWords.has(e.word.toLowerCase()) &&
      (!predicate || predicate(e))
  );

  const picked: VocabularyEntry[] = [];
  const usedIds = new Set<string>([target.id]);

  for (const tier of [sameCategoryAndPos, samePos, anyValid]) {
    const shuffled = shuffleWithRng(tier, rng);
    for (const candidate of shuffled) {
      if (picked.length >= needed) break;
      if (!usedIds.has(candidate.id)) {
        usedIds.add(candidate.id);
        picked.push(candidate);
      }
    }
    if (picked.length >= needed) break;
  }

  return picked;
}

function buildOptionsTuple(
  correctOption: string,
  distractors: string[],
  rng: () => number
): { options: [string, string, string, string]; correctIndex: number } | null {
  const uniqueDistractors: string[] = [];
  const seen = new Set<string>([correctOption.trim().toLowerCase()]);

  for (const d of distractors) {
    const clean = d.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    uniqueDistractors.push(clean);
    if (uniqueDistractors.length === 3) break;
  }

  if (uniqueDistractors.length < 3) return null;

  const baseItems = [correctOption.trim(), ...uniqueDistractors];
  const order = createOptionOrder(baseItems.length, { rng });
  const combined = order.map((idx) => baseItems[idx]);
  const correctIndex = order.indexOf(0);
  if (correctIndex < 0) return null;

  return {
    options: [combined[0], combined[1], combined[2], combined[3]],
    correctIndex,
  };
}

function isEntryEligibleForFormat(
  entry: VocabularyEntry,
  format: VocabularyPracticeFormat
): boolean {
  switch (format) {
    case 'word-to-definition':
    case 'definition-to-word':
      return Boolean(entry.definition && entry.definition.length >= 8);
    case 'synonym-matching':
      return entry.synonyms.length > 0 && entry.entryType !== 'word_pair';
    case 'antonym-matching':
      return entry.antonyms.length > 0 && entry.entryType !== 'word_pair';
    case 'contextual-usage':
      return (
        entry.entryType !== 'word_pair' &&
        maskWordInSentence(entry.example, entry.word).didMask
      );
    case 'collocations':
      return entry.collocations.length > 0 && entry.entryType !== 'word_pair';
    case 'word-family':
      return entry.wordFamily.length > 0;
    case 'phrasal-verbs':
      return entry.entryType === 'phrasal_verb' || entry.category === 'phrasal-verbs';
    case 'word-pairs':
      return entry.entryType === 'word_pair' || entry.category === 'word-pairs';
    case 'mixed-ecs':
      return true;
  }
}

export function buildSingleVocabularyQuestion(
  entry: VocabularyEntry,
  format: VocabularyPracticeFormat,
  allEntries: VocabularyEntry[],
  questionIndex: number,
  rng: () => number
): VocabularyQuizQuestion | null {
  let effectiveFormat = format;
  if (format === 'mixed-ecs') {
    const supported: VocabularyPracticeFormat[] = [
      'word-to-definition',
      'definition-to-word',
      'contextual-usage',
      'synonym-matching',
      'antonym-matching',
      'collocations',
      'word-family',
      'phrasal-verbs',
      'word-pairs',
    ].filter((f) => isEntryEligibleForFormat(entry, f as VocabularyPracticeFormat)) as VocabularyPracticeFormat[];
    effectiveFormat = supported[questionIndex % supported.length] || 'word-to-definition';
  }

  if (effectiveFormat === 'phrasal-verbs') {
    const maskInfo = maskWordInSentence(entry.example, entry.word);
    const distractors = pickDistinctDistractorEntries(
      entry,
      allEntries,
      3,
      rng,
      (e) => e.entryType === 'phrasal_verb' || e.category === 'phrasal-verbs'
    );
    if (maskInfo.didMask && distractors.length >= 3) {
      const tuple = buildOptionsTuple(
        entry.word,
        distractors.map((d) => d.word),
        rng
      );
      if (tuple) {
        return {
          id: `vq-${questionIndex}-${entry.id}-pv`,
          wordId: entry.id,
          word: entry.word,
          format: 'phrasal-verbs',
          prompt: `Choose the phrasal verb that fits naturally in this sentence:`,
          contextSentence: maskInfo.masked,
          options: tuple.options,
          correctIndex: tuple.correctIndex,
          explanation: `"${entry.word}" means: ${entry.definition}${entry.grammarPattern ? ` Pattern: ${entry.grammarPattern}.` : ''}`,
          ruleTip: entry.grammarPattern
            ? `Grammar pattern: ${entry.grammarPattern}`
            : 'Match the meaning and preposition/particle together.',
          example: entry.example,
        };
      }
    }
    effectiveFormat = 'word-to-definition';
  }

  if (effectiveFormat === 'word-pairs') {
    const pairParts = entry.word.split(/\s+vs\s+/i).map((s) => s.trim());
    if (pairParts.length === 2) {
      const firstToken = pairParts[0];
      const secondToken = pairParts[1];
      const useFirst = questionIndex % 2 === 0;
      const chosenSentence = useFirst
        ? entry.example
        : entry.contrastiveExample || entry.example;
      const targetWord = useFirst ? firstToken : secondToken;
      const altWord = useFirst ? secondToken : firstToken;
      const maskedInfo = maskWordInSentence(chosenSentence, targetWord);

      const extraDistractors = pickDistinctDistractorEntries(
        entry,
        allEntries,
        2,
        rng,
        (e) => e.entryType !== 'word_pair' && !e.word.includes(' ')
      ).map((e) => e.word);

      if (maskedInfo.didMask && extraDistractors.length >= 2) {
        const tuple = buildOptionsTuple(targetWord, [altWord, ...extraDistractors], rng);
        if (tuple) {
          return {
            id: `vq-${questionIndex}-${entry.id}-wp`,
            wordId: entry.id,
            word: entry.word,
            format: 'word-pairs',
            prompt: `Choose the accurate word from this commonly confused pair (${entry.word}):`,
            contextSentence: maskedInfo.masked,
            options: tuple.options,
            correctIndex: tuple.correctIndex,
            explanation: `${entry.definition} Contrast: ${entry.contrastiveExample || entry.example}`,
            ruleTip: `Pair rule (${entry.word}): check spelling, part of speech, and exact sense.`,
            example: chosenSentence,
          };
        }
      }
    }
    effectiveFormat = 'word-to-definition';
  }

  if (effectiveFormat === 'synonym-matching' && entry.synonyms.length > 0) {
    const correctSyn = entry.synonyms[0];
    const distractors = pickDistinctDistractorEntries(
      entry,
      allEntries,
      3,
      rng,
      (e) => !entry.synonyms.includes(e.word.toLowerCase())
    );
    const tuple = buildOptionsTuple(
      correctSyn,
      distractors.map((d) => d.word),
      rng
    );
    if (tuple) {
      return {
        id: `vq-${questionIndex}-${entry.id}-syn`,
        wordId: entry.id,
        word: entry.word,
        format: 'synonym-matching',
        prompt: `Which option is closest in meaning to "${entry.word}" (${entry.partOfSpeech})?`,
        options: tuple.options,
        correctIndex: tuple.correctIndex,
        explanation: `"${correctSyn}" matches "${entry.word}" (${entry.definition}).`,
        ruleTip: entry.synonyms.length > 1 ? `Other close synonyms: ${entry.synonyms.join(', ')}.` : 'Learn synonyms inside full sentences.',
        example: entry.example,
      };
    }
  }

  if (effectiveFormat === 'antonym-matching' && entry.antonyms.length > 0) {
    const correctAnt = entry.antonyms[0];
    const distractors = pickDistinctDistractorEntries(
      entry,
      allEntries,
      3,
      rng,
      (e) => !entry.antonyms.includes(e.word.toLowerCase())
    );
    const tuple = buildOptionsTuple(
      correctAnt,
      distractors.map((d) => d.word),
      rng
    );
    if (tuple) {
      return {
        id: `vq-${questionIndex}-${entry.id}-ant`,
        wordId: entry.id,
        word: entry.word,
        format: 'antonym-matching',
        prompt: `Which option is an antonym (opposite in meaning) of "${entry.word}"?`,
        options: tuple.options,
        correctIndex: tuple.correctIndex,
        explanation: `"${entry.word}" means "${entry.definition}" Its opposite is "${correctAnt}".`,
        ruleTip: entry.synonyms.length > 0 ? `Synonyms include: ${entry.synonyms.join(', ')}.` : 'Contrast words in pairs to anchor meaning.',
        example: entry.example,
      };
    }
  }

  if (effectiveFormat === 'contextual-usage') {
    const maskedInfo = maskWordInSentence(entry.example, entry.word);
    if (maskedInfo.didMask) {
      const distractors = pickDistinctDistractorEntries(
        entry,
        allEntries,
        3,
        rng,
        (e) => e.entryType !== 'word_pair'
      );
      const tuple = buildOptionsTuple(
        entry.word,
        distractors.map((d) => d.word),
        rng
      );
      if (tuple) {
        return {
          id: `vq-${questionIndex}-${entry.id}-ctx`,
          wordId: entry.id,
          word: entry.word,
          format: 'contextual-usage',
          prompt: `Choose the best word to complete the sentence accurately:`,
          contextSentence: maskedInfo.masked,
          options: tuple.options,
          correctIndex: tuple.correctIndex,
          explanation: `"${entry.word}" fits best because it means: ${entry.definition}`,
          ruleTip:
            entry.collocations.length > 0
              ? `Common collocation: ${entry.collocations[0]}.`
              : `Part of speech needed: ${entry.partOfSpeech}.`,
          example: entry.example,
        };
      }
    }
  }

  if (effectiveFormat === 'collocations' && entry.collocations.length > 0) {
    const col = entry.collocations[0];
    const distractors = pickDistinctDistractorEntries(
      entry,
      allEntries,
      3,
      rng,
      (e) => e.collocations.length > 0
    );
    const distractorCols = distractors.map((d) => d.collocations[0]).filter(Boolean);
    const tuple = buildOptionsTuple(col, distractorCols, rng);
    if (tuple) {
      return {
        id: `vq-${questionIndex}-${entry.id}-col`,
        wordId: entry.id,
        word: entry.word,
        format: 'collocations',
        prompt: `Which natural English collocation belongs to "${entry.word}" (${entry.definition})?`,
        options: tuple.options,
        correctIndex: tuple.correctIndex,
        explanation: `"${col}" is a standard collocation using "${entry.word}".`,
        ruleTip:
          entry.collocations.length > 1
            ? `Also note: ${entry.collocations.join(' · ')}.`
            : 'Using authentic collocations prevents awkward literal translations.',
        example: entry.example,
      };
    }
  }

  if (effectiveFormat === 'word-family' && entry.wordFamily.length > 0) {
    const targetFamily = entry.wordFamily[0];
    const distractors = pickDistinctDistractorEntries(
      entry,
      allEntries,
      3,
      rng,
      (e) => e.wordFamily.length > 0
    );
    const distractorFamilies = distractors.map((d) => d.wordFamily[0]).filter(Boolean);
    const tuple = buildOptionsTuple(targetFamily, distractorFamilies, rng);
    if (tuple) {
      return {
        id: `vq-${questionIndex}-${entry.id}-wf`,
        wordId: entry.id,
        word: entry.word,
        format: 'word-family',
        prompt: `Which derived form belongs to the same word family as "${entry.word}"?`,
        options: tuple.options,
        correctIndex: tuple.correctIndex,
        explanation: `"${targetFamily}" shares the same lexical root as "${entry.word}".`,
        ruleTip: `Word family: ${entry.wordFamily.join(', ')}.`,
        example: entry.example,
      };
    }
  }

  if (effectiveFormat === 'definition-to-word') {
    const distractors = pickDistinctDistractorEntries(entry, allEntries, 3, rng);
    const tuple = buildOptionsTuple(
      entry.word,
      distractors.map((d) => d.word),
      rng
    );
    if (!tuple) return null;
    return {
      id: `vq-${questionIndex}-${entry.id}-d2w`,
      wordId: entry.id,
      word: entry.word,
      format: 'definition-to-word',
      prompt: `Which vocabulary item (${entry.partOfSpeech}) matches this definition?\n"${entry.definition}"`,
      options: tuple.options,
      correctIndex: tuple.correctIndex,
      explanation: `"${entry.word}" means: ${entry.definition}`,
      ruleTip:
        entry.synonyms.length > 0
          ? `Synonyms: ${entry.synonyms.join(', ')}.`
          : `Category: ${entry.category}.`,
      example: entry.example,
    };
  }

  // Default / fallback: word-to-definition
  const distractors = pickDistinctDistractorEntries(entry, allEntries, 3, rng);
  const tuple = buildOptionsTuple(
    entry.definition,
    distractors.map((d) => d.definition),
    rng
  );
  if (!tuple) return null;
  return {
    id: `vq-${questionIndex}-${entry.id}-w2d`,
    wordId: entry.id,
    word: entry.word,
    format: 'word-to-definition',
    prompt: `What is the clearest definition of "${entry.word}" (${entry.partOfSpeech})?`,
    options: tuple.options,
    correctIndex: tuple.correctIndex,
    explanation: `"${entry.word}" (${entry.partOfSpeech}): ${entry.definition}`,
    ruleTip:
      entry.collocations.length > 0
        ? `Collocations: ${entry.collocations.join(', ')}.`
        : `Level: ${entry.level}.`,
    example: entry.example,
  };
}

export function getEligibleVocabularyPool(options: {
  entries: VocabularyEntry[];
  format: VocabularyPracticeFormat;
  pool: VocabularyPracticePool;
  categoryFilter?: VocabularyCategory | 'all';
  levelFilter?: VocabularyDifficulty | 'all';
  focusWordId?: string;
  progressMap?: Map<string, VocabularyProgressRecord>;
  savedSet?: Set<string>;
  nowMs?: number;
}): { eligible: VocabularyEntry[]; fallbackNotice?: string } {
  const {
    entries,
    format,
    pool,
    categoryFilter = 'all',
    levelFilter = 'all',
    focusWordId,
    progressMap = new Map(),
    savedSet = new Set(),
    nowMs = Date.now(),
  } = options;

  let base = entries.filter((e) => {
    if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
    if (levelFilter !== 'all' && e.level !== levelFilter) return false;
    return isEntryEligibleForFormat(e, format);
  });

  if (base.length === 0) {
    base = entries.filter((e) => isEntryEligibleForFormat(e, format));
  }

  if (pool === 'single' && focusWordId) {
    const focusEntry = entries.find((e) => e.id === focusWordId);
    if (focusEntry) {
      const companions = base.filter(
        (e) => e.id !== focusEntry.id && e.category === focusEntry.category
      );
      return {
        eligible: [focusEntry, ...companions],
        fallbackNotice:
          'Focused drill built around your selected word plus related entries from the same category so questions never repeat awkwardly.',
      };
    }
  }

  let filtered: VocabularyEntry[];
  switch (pool) {
    case 'new':
      filtered = base.filter((e) => getEffectiveWordStatus(progressMap.get(e.id)) === 'new');
      break;
    case 'learning':
      filtered = base.filter((e) => getEffectiveWordStatus(progressMap.get(e.id)) === 'learning');
      break;
    case 'difficult':
      filtered = base.filter((e) => isWordDifficult(progressMap.get(e.id)));
      break;
    case 'saved':
      filtered = base.filter((e) => savedSet.has(e.id));
      break;
    case 'due':
      filtered = base.filter((e) => isWordDueForRevision(progressMap.get(e.id), nowMs));
      break;
    default:
      filtered = base;
  }

  if (filtered.length === 0 && pool !== 'all') {
    return {
      eligible: base,
      fallbackNotice: `No words currently match the "${pool}" pool with your active filters — practising from matching eligible library entries instead.`,
    };
  }

  return { eligible: filtered };
}

export function buildVocabularyPracticeSession(
  options: VocabularyQuizBuildOptions
): VocabularyQuizBuildResult {
  const allEntries = options.entries ?? getProtectedVocabulary();
  const rng = createRng(options.seed);
  const { eligible, fallbackNotice } = getEligibleVocabularyPool({
    entries: allEntries,
    format: options.format,
    pool: options.pool,
    categoryFilter: options.categoryFilter,
    levelFilter: options.levelFilter,
    focusWordId: options.focusWordId,
    progressMap: options.progressMap,
    savedSet: options.savedSet,
    nowMs: options.nowMs,
  });

  // Preserve focus word first in 'single' mode, otherwise shuffle uniquely
  const orderedCandidates =
    options.pool === 'single' && options.focusWordId
      ? [
          ...eligible.filter((e) => e.id === options.focusWordId),
          ...shuffleWithRng(
            eligible.filter((e) => e.id !== options.focusWordId),
            rng
          ),
        ]
      : shuffleWithRng(eligible, rng);

  const questions: VocabularyQuizQuestion[] = [];
  const usedWordIds = new Set<string>();

  for (const candidate of orderedCandidates) {
    if (questions.length >= options.questionCount) break;
    if (usedWordIds.has(candidate.id)) continue;

    const q = buildSingleVocabularyQuestion(
      candidate,
      options.format,
      allEntries,
      questions.length,
      rng
    );
    if (q) {
      usedWordIds.add(candidate.id);
      questions.push(q);
    }
  }

  // If pool had fewer entries than requested (e.g., 3 saved words, user selected 10),
  // keep unique target words up to eligible count without ever repeating a word in one run.
  return {
    questions,
    eligiblePoolCount: eligible.length,
    fallbackNotice,
  };
}

export function evaluateVocabularyPracticeSession(
  questions: VocabularyQuizQuestion[],
  selectedAnswers: Record<string, number>,
  timeSpentSeconds: number
): VocabularyQuizEvaluation {
  let answeredCount = 0;
  let correctCount = 0;
  const incorrectWordIds: string[] = [];

  const resultsByQuestion = questions.map((q) => {
    const selectedIndex = selectedAnswers[q.id];
    const answered = typeof selectedIndex === 'number';
    if (answered) answeredCount += 1;
    const isCorrect = answered && selectedIndex === q.correctIndex;
    if (isCorrect) {
      correctCount += 1;
    } else if (answered) {
      incorrectWordIds.push(q.wordId);
    }
    return {
      questionId: q.id,
      wordId: q.wordId,
      word: q.word,
      format: q.format,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
    };
  });

  const totalQuestions = questions.length;
  const incorrectCount = totalQuestions - correctCount;
  const accuracyPercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    totalQuestions,
    answeredCount,
    correctCount,
    incorrectCount,
    accuracyPercent,
    timeSpentSeconds: Math.max(0, Math.round(timeSpentSeconds)),
    incorrectWordIds,
    resultsByQuestion,
  };
}
