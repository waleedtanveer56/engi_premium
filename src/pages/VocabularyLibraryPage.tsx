import {
  Bookmark,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Library,
  RotateCcw,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { VOCABULARY_CATEGORY_META } from '../utils/contentMeta';
import { getProtectedVocabulary } from '../services/protectedContentStore';
import { cancelGlobalSpeech, pickBestVoice } from '../services/speechService';
import {
  VOCABULARY_ECS_SKILLS,
  computeVocabularyStats,
  getCategoryLabel,
  getEffectiveWordStatus,
  getLocalDateKey,
  getVocabularyOfTheWeek,
  getWordOfTheDay,
  isWordDueForRevision,
  paginateVocabulary,
  searchAndFilterVocabulary,
  type VocabularyStatusFilter,
} from '../services/vocabularyService';
import {
  db,
  getAllSavedVocabularyIds,
  getAllVocabularyProgress,
  saveMultipleVocabularyWords,
  setVocabularyWordStatus,
  toggleSavedVocabularyWord,
} from '../storage/db';
import type {
  QuizAttemptRecord,
  VocabularyCategory,
  VocabularyDifficulty,
  VocabularyEntry,
  VocabularyLearningStatus,
  VocabularyPartOfSpeech,
  VocabularyPracticeFormat,
  VocabularyPracticePool,
  VocabularyProgressRecord,
} from '../types';
import { VocabularyPracticePanel } from '../components/vocabulary/VocabularyPracticePanel';
import { WordDetailModal } from '../components/vocabulary/WordDetailModal';

export type VocabularyLibraryTab = 'browse' | 'practice' | 'daily';

interface Props {
  initialTab?: VocabularyLibraryTab;
  initialCategory?: VocabularyCategory | 'all';
  initialStatusFilter?: VocabularyStatusFilter;
  initialPracticeFormat?: VocabularyPracticeFormat;
  initialPracticePool?: VocabularyPracticePool;
  initialFocusWordId?: string;
  initialQuery?: string;
  onProgressChanged?: () => void;
  onOpenLesson?: (lessonId: number) => void;
}

const ALPHABET = ['ALL', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

const POS_OPTIONS: Array<{ id: VocabularyPartOfSpeech | 'all'; label: string }> = [
  { id: 'all', label: 'All Parts of Speech' },
  { id: 'noun', label: 'Noun' },
  { id: 'verb', label: 'Verb' },
  { id: 'adjective', label: 'Adjective' },
  { id: 'adverb', label: 'Adverb' },
  { id: 'phrasal verb', label: 'Phrasal Verb' },
  { id: 'word pair', label: 'Word Pair' },
  { id: 'preposition', label: 'Preposition' },
  { id: 'conjunction', label: 'Conjunction' },
  { id: 'phrase', label: 'Phrase' },
];

const STATUS_FILTER_OPTIONS: Array<{ id: VocabularyStatusFilter; label: string }> = [
  { id: 'all', label: 'All Progress States' },
  { id: 'new', label: 'New Words' },
  { id: 'learning', label: 'Learning' },
  { id: 'known', label: 'Known' },
  { id: 'mastered', label: 'Mastered' },
  { id: 'unmastered', label: 'Unmastered' },
  { id: 'saved', label: 'Saved Words' },
  { id: 'due', label: 'Due for Revision' },
  { id: 'difficult', label: 'Difficult Words' },
];

function HighlightText({ text, query }: { text: string; query: string }) {
  const clean = query.trim();
  if (!clean) return <>{text}</>;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === clean.toLowerCase() ? (
          <mark
            key={`${idx}-${part}`}
            className="bg-[#D6B15A]/30 text-[#F2EBDD] rounded-xs px-0.5"
          >
            {part}
          </mark>
        ) : (
          <span key={`${idx}-${part}`}>{part}</span>
        )
      )}
    </>
  );
}

export function VocabularyLibraryPage({
  initialTab = 'browse',
  initialCategory = 'all',
  initialStatusFilter = 'all',
  initialPracticeFormat = 'mixed-ecs',
  initialPracticePool = 'all',
  initialFocusWordId,
  initialQuery = '',
  onProgressChanged,
  onOpenLesson,
}: Props) {
  const [activeTab, setActiveTab] = useState<VocabularyLibraryTab>(initialTab);
  const [rawQuery, setRawQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [category, setCategory] = useState<VocabularyCategory | 'all'>(initialCategory);
  const [level, setLevel] = useState<VocabularyDifficulty | 'all'>('all');
  const [pos, setPos] = useState<VocabularyPartOfSpeech | 'all'>('all');
  const [ecsTag, setEcsTag] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<VocabularyStatusFilter>(initialStatusFilter);
  const [letter, setLetter] = useState<string>('ALL');
  const [page, setPage] = useState<number>(1);

  const [progressMap, setProgressMap] = useState<Map<string, VocabularyProgressRecord>>(new Map());
  const [savedSet, setSavedSet] = useState<Set<string>>(new Set());
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);
  const [selectedEntry, setSelectedEntry] = useState<VocabularyEntry | null>(null);

  const [practiceFormat, setPracticeFormat] =
    useState<VocabularyPracticeFormat>(initialPracticeFormat);
  const [practicePool, setPracticePool] = useState<VocabularyPracticePool>(initialPracticePool);
  const [practiceFocusWordId, setPracticeFocusWordId] = useState<string | undefined>(
    initialFocusWordId
  );
  const [weeklySavedToast, setWeeklySavedToast] = useState<string | null>(null);

  const loadVocabularyState = useCallback(async () => {
    const [pMap, sSet, attempts] = await Promise.all([
      getAllVocabularyProgress(),
      getAllSavedVocabularyIds(),
      db.quizAttempts.toArray(),
    ]);
    setProgressMap(new Map(Object.entries(pMap)));
    setSavedSet(sSet);
    setQuizAttempts(attempts);
  }, []);

  useEffect(() => {
    void loadVocabularyState();
  }, [loadVocabularyState]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedQuery(rawQuery);
      setPage(1);
    }, 150);
    return () => window.clearTimeout(handle);
  }, [rawQuery]);

  useEffect(() => {
    setPage(1);
  }, [category, level, pos, ecsTag, statusFilter, letter]);

  const stats = useMemo(
    () => computeVocabularyStats(getProtectedVocabulary(), progressMap, savedSet, quizAttempts),
    [progressMap, savedSet, quizAttempts]
  );

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const wordOfTheDay = useMemo(() => getWordOfTheDay(getProtectedVocabulary(), todayKey), [todayKey]);
  const weeklyCollection = useMemo(
    () => getVocabularyOfTheWeek(getProtectedVocabulary(), todayKey),
    [todayKey]
  );

  const searchResults = useMemo(
    () =>
      searchAndFilterVocabulary(
        getProtectedVocabulary(),
        {
          query: debouncedQuery,
          category,
          level,
          pos,
          ecsTag,
          statusFilter,
          letter,
        },
        progressMap,
        savedSet
      ),
    [debouncedQuery, category, level, pos, ecsTag, statusFilter, letter, progressMap, savedSet]
  );

  const paginated = useMemo(
    () => paginateVocabulary(searchResults, page, 24),
    [searchResults, page]
  );

  const handleToggleSave = async (wordId: string) => {
    await toggleSavedVocabularyWord(wordId);
    await loadVocabularyState();
    onProgressChanged?.();
  };

  const handleChangeStatus = async (wordId: string, nextStatus: VocabularyLearningStatus) => {
    await setVocabularyWordStatus(wordId, nextStatus);
    await loadVocabularyState();
    onProgressChanged?.();
  };

  const handleSaveWeeklyCollection = async () => {
    await saveMultipleVocabularyWords(weeklyCollection.entries.map((e) => e.id));
    await loadVocabularyState();
    onProgressChanged?.();
    setWeeklySavedToast('All 10 Vocabulary of the Week entries saved to your revision list.');
    window.setTimeout(() => setWeeklySavedToast(null), 4000);
  };

  const handlePractiseSingleWord = (entry: VocabularyEntry) => {
    setSelectedEntry(null);
    setPracticeFocusWordId(entry.id);
    setPracticePool('single');
    setPracticeFormat('mixed-ecs');
    setActiveTab('practice');
  };

  const resetAllFilters = () => {
    setRawQuery('');
    setDebouncedQuery('');
    setCategory('all');
    setLevel('all');
    setPos('all');
    setEcsTag('all');
    setStatusFilter('all');
    setLetter('ALL');
    setPage(1);
  };

  const speakWordQuick = (word: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      cancelGlobalSpeech();
      const u = new SpeechSynthesisUtterance(word.replace(/\s+vs\s+/gi, ' versus '));
      const v = pickBestVoice(window.speechSynthesis.getVoices());
      if (v) {
        u.voice = v;
        u.lang = v.lang;
      } else {
        u.lang = 'en-GB';
      }
      u.rate = 0.92;
      window.speechSynthesis.speak(u);
    } catch {
      // ignore synthesis failure
    }
  };

  const hasActiveFilters =
    Boolean(rawQuery.trim()) ||
    category !== 'all' ||
    level !== 'all' ||
    pos !== 'all' ||
    ecsTag !== 'all' ||
    statusFilter !== 'all' ||
    letter !== 'ALL';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
            ICAP ECS Vocabulary Library · Module 3 Companion · Offline Ready
          </p>
          <h1 className="text-2xl sm:text-3xl font-serif font-semibold text-[#F2EBDD] mt-1">
            Vocabulary Library &amp; Active Practice
          </h1>
          <p className="text-sm text-[#A7A29A] mt-1 max-w-2xl">
            {stats.totalWords.toLocaleString()} curated ICAP ECS entries across academic, business,
            workplace, communication, phrasal verbs, and confused word pairs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onOpenLesson && (
            <button
              type="button"
              onClick={() => onOpenLesson(13)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#D6B15A]" />
              Module 3 Lessons (13–17)
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPracticeFocusWordId(undefined);
              setPracticePool(stats.dueCount > 0 ? 'due' : 'all');
              setActiveTab('practice');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6B15A] hover:bg-[#E8D19A] text-[#090A0D] text-xs font-semibold cursor-pointer"
          >
            <Dumbbell className="w-3.5 h-3.5" />
            {stats.dueCount > 0 ? `Practise Due Words (${stats.dueCount})` : 'Start Vocabulary Quiz'}
          </button>
        </div>
      </div>

      {/* Live Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5">
          <p className="text-[11px] font-mono uppercase text-[#A7A29A]">Total Words</p>
          <p className="text-xl font-semibold text-[#F2EBDD] mt-1">
            {stats.totalWords.toLocaleString()}
          </p>
        </div>
        <div className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5">
          <p className="text-[11px] font-mono uppercase text-[#A7A29A]">Learned / Mastered</p>
          <p className="text-xl font-semibold text-[#43A779] mt-1">
            {stats.learnedCount}{' '}
            <span className="text-xs font-normal text-[#A7A29A]">
              ({stats.masteredCount} mastered)
            </span>
          </p>
        </div>
        <div className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5">
          <p className="text-[11px] font-mono uppercase text-[#A7A29A]">Due for Revision</p>
          <p className="text-xl font-semibold text-[#E8D19A] mt-1">{stats.dueCount}</p>
        </div>
        <div className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5">
          <p className="text-[11px] font-mono uppercase text-[#A7A29A]">Saved Words</p>
          <p className="text-xl font-semibold text-[#F2EBDD] mt-1">{stats.savedCount}</p>
        </div>
        <div className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5 col-span-2 sm:col-span-1">
          <p className="text-[11px] font-mono uppercase text-[#A7A29A]">Quiz Accuracy</p>
          <p className="text-xl font-semibold text-[#D6B15A] mt-1">
            {stats.recentAccuracyPercent !== null ? `${stats.recentAccuracyPercent}%` : '—'}
          </p>
        </div>
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#303034] pb-3">
        {(
          [
            { id: 'browse', label: 'Browse Library', icon: Library },
            { id: 'practice', label: 'Practice Studio (10 Modes)', icon: Dumbbell },
            { id: 'daily', label: 'Word of the Day & Weekly 10', icon: Calendar },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                active
                  ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                  : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#D6B15A]' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BROWSE LIBRARY */}
      {activeTab === 'browse' && (
        <div className="space-y-5">
          {/* Search & Filters Card */}
          <div className="bg-[#111214] border border-[#303034] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-[#D6B15A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search vocabulary words, synonyms, definitions, or collocations"
                  value={rawQuery}
                  onChange={(e) => setRawQuery(e.target.value)}
                  placeholder="Search word, synonym, definition, collocation, word family, or Urdu..."
                  className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#18191C] border border-[#303034] text-sm text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none focus:border-[#D6B15A]"
                />
                {rawQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setRawQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Filters
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="vocab-filter-category" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="vocab-filter-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VocabularyCategory | 'all')}
                  className="w-full px-3 py-2 rounded-xl bg-[#18191C] border border-[#303034] text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                >
                  <option value="all">All 10 Categories</option>
                  {VOCABULARY_CATEGORY_META.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="vocab-filter-level" className="sr-only">
                  Filter by level
                </label>
                <select
                  id="vocab-filter-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as VocabularyDifficulty | 'all')}
                  className="w-full px-3 py-2 rounded-xl bg-[#18191C] border border-[#303034] text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                >
                  <option value="all">All Proficiency Levels</option>
                  <option value="beginner">Beginner / Foundation</option>
                  <option value="intermediate">Intermediate (B1–B2)</option>
                  <option value="advanced">Advanced (B2+ / C1)</option>
                </select>
              </div>

              <div>
                <label htmlFor="vocab-filter-pos" className="sr-only">
                  Filter by part of speech
                </label>
                <select
                  id="vocab-filter-pos"
                  value={pos}
                  onChange={(e) => setPos(e.target.value as VocabularyPartOfSpeech | 'all')}
                  className="w-full px-3 py-2 rounded-xl bg-[#18191C] border border-[#303034] text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                >
                  {POS_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="vocab-filter-ecs" className="sr-only">
                  Filter by ICAP ECS Skill
                </label>
                <select
                  id="vocab-filter-ecs"
                  value={ecsTag}
                  onChange={(e) => setEcsTag(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#18191C] border border-[#303034] text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                >
                  {VOCABULARY_ECS_SKILLS.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="vocab-filter-status" className="sr-only">
                  Filter by learning progress status
                </label>
                <select
                  id="vocab-filter-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as VocabularyStatusFilter)}
                  className="w-full px-3 py-2 rounded-xl bg-[#18191C] border border-[#303034] text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                >
                  {STATUS_FILTER_OPTIONS.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* A–Z Alphabet Quick Index */}
            <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[#303034]">
              {ALPHABET.map((ch) => {
                const active = letter === ch;
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setLetter(ch)}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#D6B15A] text-[#090A0D] font-bold'
                        : 'text-[#A7A29A] hover:text-[#F2EBDD] hover:bg-[#18191C]'
                    }`}
                  >
                    {ch === 'ALL' ? 'All A–Z' : ch}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Results Summary & Top Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#A7A29A]">
            <p>
              Showing{' '}
              <span className="text-[#F2EBDD] font-semibold">
                {paginated.totalItems === 0 ? 0 : (paginated.currentPage - 1) * 24 + 1}–
                {Math.min(paginated.currentPage * 24, paginated.totalItems)}
              </span>{' '}
              of <span className="text-[#E8D19A] font-semibold">{paginated.totalItems}</span> matching
              entries
            </p>

            {paginated.totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={paginated.currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] disabled:opacity-40 cursor-pointer disabled:cursor-default text-[#F2EBDD]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <span className="font-mono text-[#E8D19A]">
                  Page {paginated.currentPage} / {paginated.totalPages}
                </span>
                <button
                  type="button"
                  disabled={paginated.currentPage >= paginated.totalPages}
                  onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] disabled:opacity-40 cursor-pointer disabled:cursor-default text-[#F2EBDD]"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Vocabulary Cards Grid */}
          {paginated.items.length === 0 ? (
            <div className="bg-[#111214] border border-[#303034] rounded-2xl p-10 text-center space-y-3">
              <p className="text-base text-[#F2EBDD] font-medium">
                No vocabulary entries matched your current search or filter settings.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {paginated.items.map(({ entry, matchField, matchSnippet }) => {
                const progress = progressMap.get(entry.id);
                const wordStatus = getEffectiveWordStatus(progress);
                const due = isWordDueForRevision(progress);
                const saved = savedSet.has(entry.id);

                return (
                  <div
                    key={entry.id}
                    className="bg-[#18191C] border border-[#303034] hover:border-[#D6B15A]/70 rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedEntry(entry)}
                          className="text-left group cursor-pointer min-w-0"
                        >
                          <h2 className="text-lg font-serif font-semibold text-[#F2EBDD] group-hover:text-[#D6B15A] transition-colors break-words">
                            <HighlightText text={entry.word} query={debouncedQuery} />
                          </h2>
                          <p className="text-[11px] font-mono text-[#A7A29A] mt-0.5">
                            {entry.partOfSpeech} · {getCategoryLabel(entry.category)} · {entry.level}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleSave(entry.id)}
                          aria-label={saved ? `Unsave ${entry.word}` : `Save ${entry.word}`}
                          className={`p-1.5 rounded-lg border shrink-0 cursor-pointer ${
                            saved
                              ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#D6B15A]'
                              : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                          }`}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-[#D6B15A]' : ''}`} />
                        </button>
                      </div>

                      <p className="text-xs sm:text-sm text-[#F2EBDD]/90 line-clamp-2 leading-relaxed">
                        <HighlightText text={entry.definition} query={debouncedQuery} />
                      </p>

                      {debouncedQuery.trim() && matchField && matchField !== 'word' && matchSnippet && (
                        <p className="text-[11px] font-mono text-[#E8D19A] bg-[#111214] border border-[#303034] rounded-lg px-2.5 py-1 truncate">
                          <HighlightText text={matchSnippet} query={debouncedQuery} />
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-[#303034]/80 flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-mono capitalize ${
                          wordStatus === 'mastered'
                            ? 'text-[#43A779]'
                            : wordStatus === 'known'
                            ? 'text-[#E8D19A]'
                            : wordStatus === 'learning'
                            ? 'text-[#D6B15A]'
                            : 'text-[#A7A29A]'
                        }`}
                      >
                        {due ? 'Due for revision' : wordStatus}
                      </span>

                      <button
                        type="button"
                        onClick={() => setSelectedEntry(entry)}
                        className="text-xs font-semibold text-[#D6B15A] hover:text-[#E8D19A] cursor-pointer"
                      >
                        Open Details →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom Pagination */}
          {paginated.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={paginated.currentPage <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18191C] border border-[#303034] disabled:opacity-40 text-xs text-[#F2EBDD] cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>
              <span className="text-xs font-mono text-[#E8D19A]">
                Page {paginated.currentPage} of {paginated.totalPages}
              </span>
              <button
                type="button"
                disabled={paginated.currentPage >= paginated.totalPages}
                onClick={() => {
                  setPage((p) => Math.min(paginated.totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18191C] border border-[#303034] disabled:opacity-40 text-xs text-[#F2EBDD] cursor-pointer disabled:cursor-default"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PRACTICE STUDIO */}
      {activeTab === 'practice' && (
        <VocabularyPracticePanel
          progressMap={progressMap}
          savedSet={savedSet}
          initialFormat={practiceFormat}
          initialPool={practicePool}
          initialCategory={category}
          initialFocusWordId={practiceFocusWordId}
          onToggleSave={(id) => void handleToggleSave(id)}
          onOpenWordDetail={(entry) => setSelectedEntry(entry)}
          onDataUpdated={async () => {
            await loadVocabularyState();
            onProgressChanged?.();
          }}
        />
      )}

      {/* TAB 3: WORD OF THE DAY & WEEKLY 10 */}
      {activeTab === 'daily' && (
        <div className="space-y-6">
          {wordOfTheDay && (
            <section className="bg-[#18191C] border border-[#D6B15A]/45 rounded-2xl p-5 sm:p-7 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
                    Word of the Day · {wordOfTheDay.dateKey}
                  </p>
                  <div className="flex flex-wrap items-baseline gap-3 mt-1">
                    <h2 className="text-2xl sm:text-3xl font-serif font-semibold text-[#F2EBDD]">
                      {wordOfTheDay.entry.word}
                    </h2>
                    {wordOfTheDay.entry.pronunciation && (
                      <span className="text-sm font-mono text-[#A7A29A]">
                        {wordOfTheDay.entry.pronunciation}
                      </span>
                    )}
                    <span className="text-xs italic text-[#D6B15A]">
                      {wordOfTheDay.entry.partOfSpeech} · {getCategoryLabel(wordOfTheDay.entry.category)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakWordQuick(wordOfTheDay.entry.word)}
                    aria-label={`Hear pronunciation of ${wordOfTheDay.entry.word}`}
                    className="p-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-[#E8D19A] cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleSave(wordOfTheDay.entry.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                      savedSet.has(wordOfTheDay.entry.id)
                        ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#E8D19A]'
                        : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                    }`}
                  >
                    <Bookmark
                      className={`w-3.5 h-3.5 ${
                        savedSet.has(wordOfTheDay.entry.id) ? 'fill-[#D6B15A] text-[#D6B15A]' : ''
                      }`}
                    />
                    <span>{savedSet.has(wordOfTheDay.entry.id) ? 'Saved' : 'Save Word'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEntry(wordOfTheDay.entry)}
                    className="px-3.5 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#F2EBDD] cursor-pointer"
                  >
                    Full Entry
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePractiseSingleWord(wordOfTheDay.entry)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B15A] hover:bg-[#E8D19A] text-[#090A0D] text-xs font-semibold cursor-pointer"
                  >
                    <Dumbbell className="w-3.5 h-3.5" />
                    Practise This Word
                  </button>
                </div>
              </div>

              <p className="text-base text-[#F2EBDD] leading-relaxed">
                {wordOfTheDay.entry.definition}
              </p>

              <div className="grid md:grid-cols-2 gap-3 text-xs sm:text-sm">
                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4">
                  <p className="text-[11px] font-mono uppercase text-[#A7A29A] mb-1">
                    Sentence Usage
                  </p>
                  <p className="text-[#F2EBDD]">“{wordOfTheDay.entry.example}”</p>
                </div>
                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4">
                  <p className="text-[11px] font-mono uppercase text-[#D6B15A] mb-1">
                    Practical ECS Tip
                  </p>
                  <p className="text-[#E8D19A]">{wordOfTheDay.usageTip}</p>
                </div>
              </div>
            </section>
          )}

          {/* Vocabulary of the Week */}
          <section className="bg-[#111214] border border-[#303034] rounded-2xl p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
                  {weeklyCollection.weekLabel}
                </p>
                <h2 className="text-xl font-serif font-semibold text-[#F2EBDD] mt-0.5">
                  Vocabulary of the Week (10 Cross-Category Picks)
                </h2>
                <p className="text-xs text-[#A7A29A] mt-0.5">
                  One hand-picked target word from each ICAP ECS category for weekly consolidation.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveWeeklyCollection()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6B15A] hover:bg-[#E8D19A] text-[#090A0D] text-xs font-semibold cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  Save Weekly Collection
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPracticeFocusWordId(undefined);
                    setPracticePool('saved');
                    setPracticeFormat('mixed-ecs');
                    setActiveTab('practice');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5 text-[#D6B15A]" />
                  Practise Saved Words
                </button>
              </div>
            </div>

            {weeklySavedToast && (
              <p className="text-xs text-[#43A779] bg-[#43A779]/10 border border-[#43A779]/40 rounded-xl px-3.5 py-2">
                {weeklySavedToast}
              </p>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              {weeklyCollection.entries.map((entry, idx) => {
                const saved = savedSet.has(entry.id);
                return (
                  <div
                    key={entry.id}
                    className="bg-[#18191C] border border-[#303034] rounded-xl p-4 flex items-start justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className="text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      <p className="text-[11px] font-mono text-[#D6B15A]">
                        #{idx + 1} · {getCategoryLabel(entry.category)} · {entry.level}
                      </p>
                      <p className="text-base font-serif font-semibold text-[#F2EBDD] group-hover:text-[#D6B15A] mt-0.5">
                        {entry.word}
                      </p>
                      <p className="text-xs text-[#A7A29A] mt-1 line-clamp-2">
                        {entry.definition}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleSave(entry.id)}
                      aria-label={saved ? `Remove ${entry.word} from saved` : `Save ${entry.word}`}
                      className={`p-1.5 rounded-lg border shrink-0 cursor-pointer ${
                        saved
                          ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#D6B15A]'
                          : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-[#D6B15A]' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Word Detail Dialog */}
      <WordDetailModal
        entry={selectedEntry}
        progress={selectedEntry ? progressMap.get(selectedEntry.id) : undefined}
        isSaved={selectedEntry ? savedSet.has(selectedEntry.id) : false}
        onClose={() => setSelectedEntry(null)}
        onToggleSave={(id) => void handleToggleSave(id)}
        onChangeStatus={(id, next) => void handleChangeStatus(id, next)}
        onSelectLinkedWord={(linked) => setSelectedEntry(linked)}
        onPractiseWord={(entry) => handlePractiseSingleWord(entry)}
      />
    </div>
  );
}
