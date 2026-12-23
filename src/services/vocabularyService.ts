import type {
  QuizAttemptRecord,
  VocabularyCategory,
  VocabularyDifficulty,
  VocabularyEntry,
  VocabularyLearningStatus,
  VocabularyPartOfSpeech,
  VocabularyProgressRecord,
} from '../types';
import {
  VOCABULARY_CATEGORIES,
  VOCABULARY_CATEGORY_META,
  normalizeVocabularyHeadword,
} from '../utils/contentMeta';
import {
  getProtectedVocabulary,
  getProtectedVocabularyByWordMap,
} from './protectedContentStore';

export const SPACED_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const;

export const VOCABULARY_ECS_SKILLS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All ECS Skills' },
  { id: 'core-vocab', label: 'ICAP ECS Core Vocabulary' },
  { id: 'reading-p4', label: 'Reading Comprehension (Part 4)' },
  { id: 'writing-p4-formal', label: 'Formal & Business Writing' },
  { id: 'academic', label: 'Academic English' },
  { id: 'business', label: 'Business Communication' },
  { id: 'workplace', label: 'Workplace & Employment' },
  { id: 'communication', label: 'Communication & Tone' },
  { id: 'opinions', label: 'Opinions & Attitudes' },
  { id: 'word-pairs', label: 'Confused Word Pairs' },
  { id: 'phrasal-verbs', label: 'Phrasal Verbs & Usage' },
];

export type VocabularyStatusFilter =
  | 'all'
  | 'new'
  | 'learning'
  | 'known'
  | 'mastered'
  | 'unmastered'
  | 'saved'
  | 'due'
  | 'difficult';

export interface VocabularySearchFilters {
  query: string;
  category: VocabularyCategory | 'all';
  level: VocabularyDifficulty | 'all';
  pos: VocabularyPartOfSpeech | 'all';
  ecsTag: string;
  statusFilter: VocabularyStatusFilter;
  letter: string; // 'ALL' or 'A'..'Z'
}

export type VocabularyMatchField =
  | 'word'
  | 'synonym'
  | 'definition'
  | 'collocation'
  | 'wordFamily'
  | 'tag'
  | 'example'
  | 'urdu';

export interface VocabularySearchResult {
  entry: VocabularyEntry;
  matchField?: VocabularyMatchField;
  matchSnippet?: string;
  rank: number;
}

export interface VocabularyStatsSummary {
  totalWords: number;
  masteredCount: number;
  knownCount: number;
  learnedCount: number;
  learningCount: number;
  newCount: number;
  savedCount: number;
  dueCount: number;
  difficultCount: number;
  recentAccuracyPercent: number | null;
  vocabQuizzesCompleted: number;
}

export interface WordFamilyLink {
  label: string;
  baseWord: string;
  linkedEntry?: VocabularyEntry;
}

export interface WordOfTheDayItem {
  entry: VocabularyEntry;
  dateKey: string;
  usageTip: string;
}

export interface VocabularyOfTheWeekCollection {
  weekKey: string;
  weekLabel: string;
  entries: VocabularyEntry[];
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getNextReviewDaysForStage(stage: number): number {
  const clamped = Math.max(1, Math.min(SPACED_INTERVAL_DAYS.length, stage));
  return SPACED_INTERVAL_DAYS[clamped - 1];
}

export function isWordDueForRevision(
  record: VocabularyProgressRecord | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!record) return false;
  if (record.status === 'learning' && !record.nextReviewAt) return true;
  if (!record.nextReviewAt) return false;
  const dueMs = Date.parse(record.nextReviewAt);
  if (Number.isNaN(dueMs)) return false;
  return dueMs <= nowMs;
}

export function isWordDifficult(record: VocabularyProgressRecord | undefined): boolean {
  if (!record || record.incorrectCount === 0) return false;
  return (
    record.incorrectCount >= record.correctCount ||
    (record.incorrectCount >= 2 && record.stage <= 2)
  );
}

/**
 * Deterministic spaced-repetition progression:
 * - Correct answer advances stage 0..5 -> intervals [1, 3, 7, 14, 30] days.
 * - Wrong answer steps back by up to 2 stages (minimum 1) and schedules immediate re-review.
 * - Suggests mastery when recalled accurately to stage >= 4; auto-promotes to 'mastered' at stage 5
 *   after 4+ accurate recalls (never solely from viewing an entry).
 */
export function computeNextVocabularyOutcome(
  existing: VocabularyProgressRecord | undefined,
  wordId: string,
  correct: boolean,
  nowIso: string = new Date().toISOString()
): { next: VocabularyProgressRecord; previousStage: number; nextStage: number } {
  const nowMs = Date.parse(nowIso) || Date.now();
  const previousStage = existing?.stage ?? 0;
  const reviewCount = (existing?.reviewCount ?? 0) + 1;
  const correctCount = (existing?.correctCount ?? 0) + (correct ? 1 : 0);
  const incorrectCount = (existing?.incorrectCount ?? 0) + (correct ? 0 : 1);

  if (correct) {
    const nextStage = Math.min(5, previousStage + 1);
    const intervalDays = getNextReviewDaysForStage(nextStage);
    const nextReviewAt = new Date(nowMs + intervalDays * 86_400_000).toISOString();

    let nextStatus: VocabularyLearningStatus = existing?.status ?? 'learning';
    if (existing?.status === 'mastered') {
      nextStatus = 'mastered';
    } else if (nextStage >= 5 && correctCount >= 4) {
      nextStatus = 'mastered';
    } else if (nextStage >= 2) {
      nextStatus = 'known';
    } else {
      nextStatus = 'learning';
    }

    const masteredSuggested = nextStage >= 4 && nextStatus !== 'mastered';

    return {
      previousStage,
      nextStage,
      next: {
        wordId,
        status: nextStatus,
        stage: nextStage,
        reviewCount,
        correctCount,
        incorrectCount,
        lastReviewedAt: nowIso,
        nextReviewAt,
        masteredSuggested,
        updatedAt: nowIso,
      },
    };
  }

  // Wrong answer resets to active learning and marks due immediately
  const nextStage = Math.max(1, previousStage - 2);
  return {
    previousStage,
    nextStage,
    next: {
      wordId,
      status: 'learning',
      stage: nextStage,
      reviewCount,
      correctCount,
      incorrectCount,
      lastReviewedAt: nowIso,
      nextReviewAt: nowIso,
      masteredSuggested: false,
      updatedAt: nowIso,
    },
  };
}

export function getEffectiveWordStatus(
  record: VocabularyProgressRecord | undefined
): VocabularyLearningStatus {
  return record?.status ?? 'new';
}

export function searchAndFilterVocabulary(
  entries: VocabularyEntry[],
  filters: VocabularySearchFilters,
  progressMap: Map<string, VocabularyProgressRecord>,
  savedSet: Set<string>,
  nowMs: number = Date.now()
): VocabularySearchResult[] {
  const q = filters.query.trim().toLowerCase();
  const letterFilter = (filters.letter || 'ALL').toUpperCase();

  const results: VocabularySearchResult[] = [];

  for (const entry of entries) {
    if (filters.category !== 'all' && entry.category !== filters.category) continue;
    if (filters.level !== 'all' && entry.level !== filters.level) continue;
    if (filters.pos !== 'all' && entry.partOfSpeech !== filters.pos) continue;

    if (filters.ecsTag && filters.ecsTag !== 'all') {
      const hasTag =
        entry.tags.includes(filters.ecsTag) || entry.category === filters.ecsTag;
      if (!hasTag) continue;
    }

    if (letterFilter !== 'ALL') {
      const firstChar = entry.word.trim().charAt(0).toUpperCase();
      if (firstChar !== letterFilter) continue;
    }

    const progress = progressMap.get(entry.id);
    const status = getEffectiveWordStatus(progress);

    if (filters.statusFilter === 'new' && status !== 'new') continue;
    if (filters.statusFilter === 'learning' && status !== 'learning') continue;
    if (filters.statusFilter === 'known' && status !== 'known') continue;
    if (filters.statusFilter === 'mastered' && status !== 'mastered') continue;
    if (filters.statusFilter === 'unmastered' && status === 'mastered') continue;
    if (filters.statusFilter === 'saved' && !savedSet.has(entry.id)) continue;
    if (filters.statusFilter === 'due' && !isWordDueForRevision(progress, nowMs)) continue;
    if (filters.statusFilter === 'difficult' && !isWordDifficult(progress)) continue;

    if (!q) {
      results.push({ entry, rank: 100 });
      continue;
    }

    const wordLower = entry.word.toLowerCase();
    const defLower = entry.definition.toLowerCase();
    const exLower = entry.example.toLowerCase();
    const urduLower = (entry.urduMeaning || '').toLowerCase();

    let matchField: VocabularyMatchField | undefined;
    let matchSnippet: string | undefined;
    let rank = 999;

    if (wordLower === q) {
      matchField = 'word';
      matchSnippet = entry.word;
      rank = 1;
    } else if (wordLower.startsWith(q)) {
      matchField = 'word';
      matchSnippet = entry.word;
      rank = 2;
    } else if (wordLower.includes(q)) {
      matchField = 'word';
      matchSnippet = entry.word;
      rank = 3;
    } else {
      const syn = entry.synonyms.find((s) => s.toLowerCase().includes(q));
      if (syn) {
        matchField = 'synonym';
        matchSnippet = `Synonym: ${syn}`;
        rank = 4;
      } else {
        const fam = entry.wordFamily.find((f) => f.toLowerCase().includes(q));
        if (fam) {
          matchField = 'wordFamily';
          matchSnippet = `Word family: ${fam}`;
          rank = 5;
        } else {
          const col = entry.collocations.find((c) => c.toLowerCase().includes(q));
          if (col) {
            matchField = 'collocation';
            matchSnippet = `Collocation: ${col}`;
            rank = 6;
          } else if (defLower.includes(q)) {
            matchField = 'definition';
            matchSnippet = entry.definition;
            rank = 7;
          } else {
            const tag = entry.tags.find((t) => t.toLowerCase().includes(q));
            if (tag) {
              matchField = 'tag';
              matchSnippet = `Skill tag: ${tag}`;
              rank = 8;
            } else if (exLower.includes(q)) {
              matchField = 'example';
              matchSnippet = entry.example;
              rank = 9;
            } else if (urduLower && urduLower.includes(q)) {
              matchField = 'urdu';
              matchSnippet = entry.urduMeaning;
              rank = 10;
            }
          }
        }
      }
    }

    if (matchField) {
      results.push({ entry, matchField, matchSnippet, rank });
    }
  }

  results.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.entry.word.localeCompare(b.entry.word);
  });

  return results;
}

export function paginateVocabulary<T>(
  items: T[],
  page: number,
  pageSize = 24
): {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
} {
  const safePageSize = Math.max(1, pageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  const start = (currentPage - 1) * safePageSize;
  return {
    items: items.slice(start, start + safePageSize),
    totalItems,
    totalPages,
    currentPage,
  };
}

export function computeVocabularyStats(
  entries: VocabularyEntry[],
  progressMap: Map<string, VocabularyProgressRecord>,
  savedSet: Set<string>,
  quizAttempts: QuizAttemptRecord[],
  nowMs: number = Date.now()
): VocabularyStatsSummary {
  let masteredCount = 0;
  let knownCount = 0;
  let learningCount = 0;
  let newCount = 0;
  let dueCount = 0;
  let difficultCount = 0;

  for (const entry of entries) {
    const rec = progressMap.get(entry.id);
    const status = getEffectiveWordStatus(rec);
    if (status === 'mastered') masteredCount += 1;
    else if (status === 'known') knownCount += 1;
    else if (status === 'learning') learningCount += 1;
    else newCount += 1;

    if (isWordDueForRevision(rec, nowMs)) dueCount += 1;
    if (isWordDifficult(rec)) difficultCount += 1;
  }

  const vocabAttempts = quizAttempts.filter(
    (a) => a.skill === 'vocabulary' || a.topic.toLowerCase().includes('vocabulary')
  );
  const recentFive = [...vocabAttempts]
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
    .slice(0, 5);

  const recentAccuracyPercent =
    recentFive.length > 0
      ? Math.round(
          recentFive.reduce((sum, a) => sum + a.accuracyPercent, 0) / recentFive.length
        )
      : null;

  return {
    totalWords: entries.length,
    masteredCount,
    knownCount,
    learnedCount: knownCount + masteredCount,
    learningCount,
    newCount,
    savedCount: savedSet.size,
    dueCount,
    difficultCount,
    recentAccuracyPercent,
    vocabQuizzesCompleted: vocabAttempts.length,
  };
}

export function resolveWordFamilyLinks(
  entry: VocabularyEntry,
  byNormalizedWord: ReadonlyMap<string, VocabularyEntry> = getProtectedVocabularyByWordMap()
): WordFamilyLink[] {
  return entry.wordFamily.map((label) => {
    const baseRaw = label.replace(/\s*\([^)]*\)\s*/g, '').trim();
    const baseWord = normalizeVocabularyHeadword(baseRaw);
    const matched = byNormalizedWord.get(baseWord);
    const linkedEntry =
      matched && matched.id !== entry.id ? matched : undefined;
    return {
      label,
      baseWord: baseRaw || label,
      linkedEntry,
    };
  });
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function buildUsageTipForEntry(entry: VocabularyEntry): string {
  if (entry.entryType === 'word_pair') {
    return entry.contrastiveExample
      ? `Distinguish carefully in ECS scripts: ${entry.contrastiveExample}`
      : 'Check meaning and part of speech carefully so neither word replaces the other by mistake.';
  }
  if (entry.entryType === 'phrasal_verb') {
    return entry.grammarPattern
      ? `Follow the pattern "${entry.grammarPattern}"${entry.register ? ` (${entry.register} register)` : ''}.`
      : 'Pay attention to whether the particle separates when using object pronouns.';
  }
  if (entry.collocations.length > 0) {
    const colSample = entry.collocations.slice(0, 2).join('" or "');
    return `Natural ICAP ECS pairing: use "${colSample}" rather than awkward direct translations.`;
  }
  if (entry.tags.includes('writing-p4-formal')) {
    return 'Ideal for Formal Emails, Notices, and Recommendation Reports in Paper C.';
  }
  if (entry.tags.includes('reading-p4')) {
    return 'High-value Reading Comprehension cue word — watch how it signals tone or evidence.';
  }
  return `Category focus (${getCategoryLabel(entry.category)}): practise using this ${entry.partOfSpeech} in one original sentence.`;
}

export function getWordOfTheDay(
  entries: VocabularyEntry[] = getProtectedVocabulary(),
  dateKey: string = getLocalDateKey()
): WordOfTheDayItem | null {
  if (entries.length === 0) return null;
  const preferredPool = entries.filter(
    (e) => e.level === 'intermediate' || e.level === 'advanced'
  );
  const pool = preferredPool.length > 0 ? preferredPool : entries;
  const idx = stableHash(`engiwotd|${dateKey}`) % pool.length;
  const entry = pool[idx];
  return {
    entry,
    dateKey,
    usageTip: buildUsageTipForEntry(entry),
  };
}

export function getIsoWeekKey(dateKey: string = getLocalDateKey()): {
  weekKey: string;
  weekLabel: string;
} {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  const ref = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const dayNum = ref.getUTCDay() || 7;
  ref.setUTCDate(ref.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(ref.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((ref.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  const paddedWeek = String(weekNo).padStart(2, '0');

  // Compute Monday..Sunday display range for clarity
  const anchor = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const anchorDay = anchor.getUTCDay() || 7;
  const monday = new Date(anchor);
  monday.setUTCDate(anchor.getUTCDate() - (anchorDay - 1));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const fmt = (dt: Date) =>
    dt.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });

  return {
    weekKey: `${ref.getUTCFullYear()}-W${paddedWeek}`,
    weekLabel: `Week ${weekNo} (${fmt(monday)} – ${fmt(sunday)})`,
  };
}

/**
 * Selects a balanced deterministic set of 10 Vocabulary of the Week entries —
 * picking one distinct word per category for broad weekly ICAP ECS revision.
 */
export function getVocabularyOfTheWeek(
  entries: VocabularyEntry[] = getProtectedVocabulary(),
  dateKey: string = getLocalDateKey()
): VocabularyOfTheWeekCollection {
  const { weekKey, weekLabel } = getIsoWeekKey(dateKey);
  const selected: VocabularyEntry[] = [];
  const usedIds = new Set<string>();

  for (const cat of VOCABULARY_CATEGORIES) {
    if (selected.length >= 10) break;
    const catEntries = entries.filter((e) => e.category === cat);
    if (catEntries.length === 0) continue;
    const pickIdx = stableHash(`engiwotw|${weekKey}|${cat}`) % catEntries.length;
    const candidate = catEntries[pickIdx];
    if (!usedIds.has(candidate.id)) {
      selected.push(candidate);
      usedIds.add(candidate.id);
    }
  }

  let fallbackCursor = stableHash(`engiwotw-fill|${weekKey}`) % Math.max(1, entries.length);
  let safety = 0;
  while (selected.length < Math.min(10, entries.length) && safety < entries.length) {
    const candidate = entries[fallbackCursor % entries.length];
    if (!usedIds.has(candidate.id)) {
      selected.push(candidate);
      usedIds.add(candidate.id);
    }
    fallbackCursor += 7;
    safety += 1;
  }

  return {
    weekKey,
    weekLabel,
    entries: selected,
  };
}

export function getCategoryLabel(category: VocabularyCategory): string {
  return (
    VOCABULARY_CATEGORY_META.find((meta) => meta.id === category)?.shortLabel || category
  );
}

export function getCategoryFullLabel(category: VocabularyCategory): string {
  return VOCABULARY_CATEGORY_META.find((meta) => meta.id === category)?.label || category;
}

export function describeAntonymsForEntry(entry: VocabularyEntry): {
  mode: 'list' | 'not-applicable' | 'not-listed';
  label: string;
} {
  if (entry.antonyms.length > 0) {
    return { mode: 'list', label: entry.antonyms.join(', ') };
  }
  const concreteNounsOrPairs =
    entry.entryType === 'word_pair' ||
    entry.partOfSpeech === 'preposition' ||
    entry.partOfSpeech === 'conjunction' ||
    entry.partOfSpeech === 'phrase' ||
    entry.partOfSpeech === 'noun';
  if (concreteNounsOrPairs) {
    return {
      mode: 'not-applicable',
      label: 'Not applicable (concrete term, connector, or functional pair)',
    };
  }
  return {
    mode: 'not-listed',
    label: 'Not listed for this specific sense',
  };
}
