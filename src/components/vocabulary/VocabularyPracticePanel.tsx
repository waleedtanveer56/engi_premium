import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Dumbbell,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { VOCABULARY_CATEGORY_META } from '../../utils/contentMeta';
import { getProtectedVocabulary } from '../../services/protectedContentStore';
import {
  VOCABULARY_PRACTICE_FORMATS,
  buildVocabularyPracticeSession,
  evaluateVocabularyPracticeSession,
  type VocabularyQuizEvaluation,
  type VocabularyQuizQuestion,
} from '../../services/vocabularyQuizService';
import {
  computeNextVocabularyOutcome,
  isWordDifficult,
  isWordDueForRevision,
} from '../../services/vocabularyService';
import {
  db,
  recordStudyActivity,
  recordVocabularyOutcome,
} from '../../storage/db';
import type {
  VocabularyCategory,
  VocabularyDifficulty,
  VocabularyEntry,
  VocabularyPracticeFormat,
  VocabularyPracticePool,
  VocabularyProgressRecord,
} from '../../types';

interface Props {
  entries?: VocabularyEntry[];
  progressMap: Map<string, VocabularyProgressRecord>;
  savedSet: Set<string>;
  initialFormat?: VocabularyPracticeFormat;
  initialPool?: VocabularyPracticePool;
  initialCategory?: VocabularyCategory | 'all';
  initialFocusWordId?: string;
  onToggleSave: (wordId: string) => void;
  onOpenWordDetail: (entry: VocabularyEntry) => void;
  onDataUpdated: () => Promise<void> | void;
}

const POOL_OPTIONS: Array<{ id: VocabularyPracticePool; label: string }> = [
  { id: 'all', label: 'All Library Words' },
  { id: 'new', label: 'New Words' },
  { id: 'learning', label: 'Currently Learning' },
  { id: 'difficult', label: 'Difficult Words' },
  { id: 'saved', label: 'Saved Words' },
  { id: 'due', label: 'Due for Revision' },
];

const LENGTH_OPTIONS: Array<{ count: 10 | 20 | 25 | 50; label: string; timed: boolean }> = [
  { count: 10, label: '10 Questions (Quick Drill)', timed: false },
  { count: 20, label: '20 Questions (Standard)', timed: false },
  { count: 25, label: '25 Questions (Timed · 12 min)', timed: true },
  { count: 50, label: '50 Questions (Extended Marathon)', timed: false },
];

export function VocabularyPracticePanel({
  entries = getProtectedVocabulary(),
  progressMap,
  savedSet,
  initialFormat = 'mixed-ecs',
  initialPool = 'all',
  initialCategory = 'all',
  initialFocusWordId,
  onToggleSave,
  onOpenWordDetail,
  onDataUpdated,
}: Props) {
  const [format, setFormat] = useState<VocabularyPracticeFormat>(initialFormat);
  const [pool, setPool] = useState<VocabularyPracticePool>(initialPool);
  const [categoryFilter, setCategoryFilter] = useState<VocabularyCategory | 'all'>(initialCategory);
  const [levelFilter, setLevelFilter] = useState<VocabularyDifficulty | 'all'>('all');
  const [questionCount, setQuestionCount] = useState<10 | 20 | 25 | 50>(10);
  const [focusWordId, setFocusWordId] = useState<string | undefined>(initialFocusWordId);

  const [questions, setQuestions] = useState<VocabularyQuizQuestion[]>([]);
  const [fallbackNotice, setFallbackNotice] = useState<string | undefined>(undefined);
  const [phase, setPhase] = useState<'setup' | 'active' | 'results'>('setup');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [evaluation, setEvaluation] = useState<VocabularyQuizEvaluation | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timedLimitSeconds, setTimedLimitSeconds] = useState<number | null>(null);

  const poolCounts = useMemo(() => {
    const now = Date.now();
    let newC = 0;
    let learnC = 0;
    let diffC = 0;
    let dueC = 0;
    for (const e of entries) {
      const rec = progressMap.get(e.id);
      if (!rec || rec.status === 'new') newC += 1;
      else if (rec.status === 'learning') learnC += 1;
      if (isWordDifficult(rec)) diffC += 1;
      if (isWordDueForRevision(rec, now)) dueC += 1;
    }
    return {
      all: entries.length,
      new: newC,
      learning: learnC,
      difficult: diffC,
      saved: savedSet.size,
      due: dueC,
    };
  }, [entries, progressMap, savedSet]);

  const startSession = (override?: {
    format?: VocabularyPracticeFormat;
    pool?: VocabularyPracticePool;
    category?: VocabularyCategory | 'all';
    count?: 10 | 20 | 25 | 50;
    focusId?: string;
    customEntries?: VocabularyEntry[];
  }) => {
    const nextFormat = override?.format ?? format;
    const nextPool = override?.pool ?? pool;
    const nextCategory = override?.category ?? categoryFilter;
    const nextCount = override?.count ?? questionCount;
    const nextFocus = override?.focusId ?? (nextPool === 'single' ? focusWordId : undefined);

    const built = buildVocabularyPracticeSession({
      format: nextFormat,
      pool: nextPool,
      questionCount: nextCount,
      categoryFilter: nextCategory,
      levelFilter,
      focusWordId: nextFocus,
      entries: override?.customEntries ?? entries,
      progressMap,
      savedSet,
    });

    if (built.questions.length === 0) return;

    setQuestions(built.questions);
    setFallbackNotice(built.fallbackNotice);
    setCurrentIdx(0);
    setSelectedAnswers({});
    setEvaluation(null);
    setElapsedSeconds(0);
    setTimedLimitSeconds(nextCount === 25 ? 12 * 60 : null);
    setPhase('active');
  };

  // Auto-start when navigated specifically to drill a word or due/difficult pool via shortcut
  useEffect(() => {
    if (initialFocusWordId) {
      setFocusWordId(initialFocusWordId);
      setPool('single');
      setFormat('mixed-ecs');
      startSession({
        format: 'mixed-ecs',
        pool: 'single',
        category: 'all',
        count: 10,
        focusId: initialFocusWordId,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFocusWordId]);

  useEffect(() => {
    if (phase !== 'active') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const finishSession = async (answersSnapshot: Record<string, number>, secs: number) => {
    const summary = evaluateVocabularyPracticeSession(questions, answersSnapshot, secs);
    setEvaluation(summary);
    setPhase('results');

    const formatMeta = VOCABULARY_PRACTICE_FORMATS.find((f) => f.id === format);
    const topicLabel = `Vocabulary: ${formatMeta?.label || format}`;

    await db.quizAttempts.add({
      source: 'practice_arena',
      sourceId: `vocab-${format}-${pool}`,
      skill: 'vocabulary',
      topic: topicLabel,
      totalQuestions: summary.totalQuestions,
      correctCount: summary.correctCount,
      accuracyPercent: summary.accuracyPercent,
      timeSpentSeconds: summary.timeSpentSeconds,
      completedAt: new Date().toISOString(),
      weakTopics:
        summary.incorrectWordIds.length > 0
          ? [`Missed ${summary.incorrectWordIds.length} vocabulary items`]
          : [],
    });

    await recordStudyActivity(
      Math.max(1, Math.round(secs / 60)),
      summary.answeredCount
    );

    await onDataUpdated();
  };

  useEffect(() => {
    if (
      phase === 'active' &&
      timedLimitSeconds !== null &&
      elapsedSeconds >= timedLimitSeconds
    ) {
      void finishSession(selectedAnswers, elapsedSeconds);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsedSeconds, phase, timedLimitSeconds]);

  const handleSelectOption = async (question: VocabularyQuizQuestion, optionIdx: number) => {
    if (typeof selectedAnswers[question.id] === 'number') return;

    const updatedAnswers = {
      ...selectedAnswers,
      [question.id]: optionIdx,
    };
    setSelectedAnswers(updatedAnswers);

    const isCorrect = optionIdx === question.correctIndex;
    await recordVocabularyOutcome(
      question.wordId,
      isCorrect,
      question.format,
      computeNextVocabularyOutcome
    );
    await onDataUpdated();
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(Math.max(0, secs) / 60);
    const s = Math.max(0, secs) % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (phase === 'active' && questions[currentIdx]) {
    const q = questions[currentIdx];
    const selectedIdx = selectedAnswers[q.id];
    const isAnswered = typeof selectedIdx === 'number';
    const isCorrect = isAnswered && selectedIdx === q.correctIndex;
    const isLast = currentIdx === questions.length - 1;
    const isSaved = savedSet.has(q.wordId);

    const timeDisplay =
      timedLimitSeconds !== null
        ? `Remaining ${formatTimer(timedLimitSeconds - elapsedSeconds)}`
        : `Elapsed ${formatTimer(elapsedSeconds)}`;

    return (
      <div className="bg-[#111214] border border-[#303034] rounded-2xl p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#303034]">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
              {VOCABULARY_PRACTICE_FORMATS.find((f) => f.id === q.format)?.label || q.format}
            </p>
            <p className="text-sm text-[#F2EBDD] font-semibold">
              Question {currentIdx + 1} of {questions.length}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] text-xs font-mono text-[#E8D19A]">
              <Clock className="w-3.5 h-3.5 text-[#D6B15A]" />
              {timeDisplay}
            </span>
            <button
              type="button"
              onClick={() => onToggleSave(q.wordId)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                isSaved
                  ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#E8D19A]'
                  : 'bg-[#18191C] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#D6B15A] text-[#D6B15A]' : ''}`} />
              <span>{isSaved ? 'Saved' : 'Save Word'}</span>
            </button>
          </div>
        </div>

        {fallbackNotice && currentIdx === 0 && (
          <p className="text-xs text-[#E8D19A] bg-[#18191C] border border-[#303034] rounded-xl px-3.5 py-2.5">
            {fallbackNotice}
          </p>
        )}

        <div className="space-y-4">
          <p className="text-base sm:text-lg text-[#F2EBDD] font-medium whitespace-pre-line leading-relaxed">
            {q.prompt}
          </p>

          {q.contextSentence && (
            <div className="bg-[#18191C] border border-[#303034] rounded-xl p-4 text-sm sm:text-base text-[#E8D19A] leading-relaxed">
              {q.contextSentence}
            </div>
          )}

          <div className="grid gap-2.5 pt-1">
            {q.options.map((opt, idx) => {
              const optionLetter = ['A', 'B', 'C', 'D'][idx];
              const isChosen = selectedIdx === idx;
              const isTrueAnswer = idx === q.correctIndex;

              let btnStyle =
                'bg-[#18191C] border-[#303034] text-[#F2EBDD] hover:border-[#D6B15A]';
              if (isAnswered) {
                if (isTrueAnswer) {
                  btnStyle = 'bg-[#43A779]/15 border-[#43A779] text-[#F2EBDD]';
                } else if (isChosen) {
                  btnStyle = 'bg-[#CF6666]/15 border-[#CF6666] text-[#F2EBDD]';
                } else {
                  btnStyle = 'bg-[#18191C]/60 border-[#303034]/60 text-[#A7A29A]';
                }
              }

              return (
                <button
                  key={`${q.id}-opt-${idx}`}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => void handleSelectOption(q, idx)}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm transition-colors flex items-start gap-3 ${
                    isAnswered ? 'cursor-default' : 'cursor-pointer'
                  } ${btnStyle}`}
                >
                  <span className="font-mono text-xs font-bold mt-0.5 text-[#D6B15A] shrink-0">
                    {optionLetter}.
                  </span>
                  <span className="flex-1 leading-relaxed">{opt}</span>
                </button>
              );
            })}
          </div>
        </div>

        {isAnswered && (
          <div
            className={`rounded-xl p-4 border space-y-2 ${
              isCorrect
                ? 'bg-[#43A779]/10 border-[#43A779]/40'
                : 'bg-[#CF6666]/10 border-[#CF6666]/40'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-sm">
              {isCorrect ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#43A779]" />
                  <span className="text-[#43A779]">Correct — spaced revision interval extended</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-[#CF6666]" />
                  <span className="text-[#CF6666]">
                    Incorrect — queued for revision &amp; flagged for extra drill
                  </span>
                </>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#F2EBDD]">{q.explanation}</p>
            <p className="text-xs text-[#E8D19A]">Tip: {q.ruleTip}</p>
            <p className="text-xs text-[#A7A29A] italic">Example: “{q.example}”</p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#303034]">
          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="text-xs text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
          >
            Exit Session
          </button>

          {isAnswered && (
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  void finishSession(selectedAnswers, elapsedSeconds);
                } else {
                  setCurrentIdx((i) => i + 1);
                }
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6B15A] hover:bg-[#E8D19A] text-[#090A0D] text-xs font-semibold cursor-pointer"
            >
              <span>{isLast ? 'Finish & View Results' : 'Next Question'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (phase === 'results' && evaluation) {
    const missedEntries = evaluation.incorrectWordIds
      .map((id) => entries.find((e) => e.id === id))
      .filter((e): e is VocabularyEntry => Boolean(e));

    return (
      <div className="bg-[#111214] border border-[#303034] rounded-2xl p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#303034]">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
              Session Complete · Saved Locally
            </p>
            <h3 className="text-xl sm:text-2xl font-serif font-semibold text-[#F2EBDD] mt-0.5">
              Accuracy: {evaluation.accuracyPercent}% ({evaluation.correctCount}/{evaluation.totalQuestions})
            </h3>
          </div>

          <div className="flex flex-wrap gap-2">
            {missedEntries.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  startSession({
                    format: 'word-to-definition',
                    pool: 'all',
                    count: 10,
                    customEntries: missedEntries,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6B15A] hover:bg-[#E8D19A] text-[#090A0D] text-xs font-semibold cursor-pointer"
              >
                <Dumbbell className="w-3.5 h-3.5" />
                Practise Missed Words ({missedEntries.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#F2EBDD] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#D6B15A]" />
              Configure New Quiz
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5">
            <p className="text-[11px] font-mono text-[#A7A29A] uppercase">Correct</p>
            <p className="text-xl font-semibold text-[#43A779] mt-1">{evaluation.correctCount}</p>
          </div>
          <div className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5">
            <p className="text-[11px] font-mono text-[#A7A29A] uppercase">Missed</p>
            <p className="text-xl font-semibold text-[#CF6666] mt-1">{evaluation.incorrectCount}</p>
          </div>
          <div className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5">
            <p className="text-[11px] font-mono text-[#A7A29A] uppercase">Accuracy</p>
            <p className="text-xl font-semibold text-[#E8D19A] mt-1">{evaluation.accuracyPercent}%</p>
          </div>
          <div className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5">
            <p className="text-[11px] font-mono text-[#A7A29A] uppercase">Time Taken</p>
            <p className="text-xl font-semibold text-[#F2EBDD] mt-1">
              {formatTimer(evaluation.timeSpentSeconds)}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-[#A7A29A]">
            Word Review Breakdown
          </h4>
          <div className="divide-y divide-[#303034] border border-[#303034] rounded-xl overflow-hidden bg-[#18191C]">
            {evaluation.resultsByQuestion.map((item, idx) => {
              const entry = entries.find((e) => e.id === item.wordId);
              const saved = savedSet.has(item.wordId);
              return (
                <div
                  key={item.questionId}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.isCorrect ? (
                      <CheckCircle2 className="w-4 h-4 text-[#43A779] shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#CF6666] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => entry && onOpenWordDetail(entry)}
                        className="font-semibold text-[#F2EBDD] hover:text-[#D6B15A] text-left cursor-pointer"
                      >
                        {idx + 1}. {item.word}
                      </button>
                      <p className="text-xs text-[#A7A29A] truncate">
                        {entry?.definition}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleSave(item.wordId)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs cursor-pointer shrink-0 ${
                      saved
                        ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#E8D19A]'
                        : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                    }`}
                  >
                    <Bookmark className={`w-3 h-3 ${saved ? 'fill-[#D6B15A] text-[#D6B15A]' : ''}`} />
                    <span>{saved ? 'Saved' : 'Save'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#111214] border border-[#303034] rounded-2xl p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
            Deterministic Active Recall · 10 Exam Formats
          </p>
          <h3 className="text-xl font-serif font-semibold text-[#F2EBDD] mt-1">
            Vocabulary Practice Studio
          </h3>
          <p className="text-xs sm:text-sm text-[#A7A29A] mt-1">
            Every answer updates spaced revision stages (1, 3, 7, 14, and 30 days) and records your accuracy locally.
          </p>
        </div>

        <button
          type="button"
          onClick={() => startSession()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6B15A] hover:bg-[#E8D19A] text-[#090A0D] text-sm font-semibold cursor-pointer transition-colors"
        >
          <Dumbbell className="w-4 h-4" />
          Start Vocabulary Session
        </button>
      </div>

      {/* Format Selection Grid */}
      <div className="space-y-2">
        <p className="text-xs font-mono uppercase tracking-wider text-[#A7A29A]">
          1. Choose Practice Format (10 Modes)
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {VOCABULARY_PRACTICE_FORMATS.map((fmt) => {
            const active = format === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => setFormat(fmt.id)}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#202124] border-[#D6B15A] text-[#F2EBDD]'
                    : 'bg-[#18191C] border-[#303034] text-[#A7A29A] hover:border-[#A98238] hover:text-[#F2EBDD]'
                }`}
              >
                <p className={`text-xs font-semibold ${active ? 'text-[#E8D19A]' : ''}`}>
                  {fmt.label}
                </p>
                <p className="text-[11px] text-[#A7A29A] mt-1 line-clamp-2">{fmt.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pool & Scope Selection */}
      <div className="grid md:grid-cols-3 gap-4 pt-2 border-t border-[#303034]">
        <div className="space-y-1.5">
          <label
            htmlFor="vocab-practice-pool"
            className="block text-xs font-mono uppercase tracking-wider text-[#A7A29A]"
          >
            2. Revision Pool
          </label>
          <select
            id="vocab-practice-pool"
            value={pool === 'single' ? 'all' : pool}
            onChange={(e) => {
              setFocusWordId(undefined);
              setPool(e.target.value as VocabularyPracticePool);
            }}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#18191C] border border-[#303034] text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
          >
            {POOL_OPTIONS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({poolCounts[p.id as keyof typeof poolCounts] ?? 0})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="vocab-practice-category"
            className="block text-xs font-mono uppercase tracking-wider text-[#A7A29A]"
          >
            3. Category Filter
          </label>
          <select
            id="vocab-practice-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as VocabularyCategory | 'all')}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#18191C] border border-[#303034] text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
          >
            <option value="all">All 10 Categories</option>
            {VOCABULARY_CATEGORY_META.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="vocab-practice-length"
            className="block text-xs font-mono uppercase tracking-wider text-[#A7A29A]"
          >
            4. Length &amp; Timer
          </label>
          <select
            id="vocab-practice-length"
            value={questionCount}
            onChange={(e) => setQuestionCount(Number(e.target.value) as 10 | 20 | 25 | 50)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#18191C] border border-[#303034] text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
          >
            {LENGTH_OPTIONS.map((opt) => (
              <option key={opt.count} value={opt.count}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Level quick selectors */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#303034]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-[#A7A29A]">Level:</span>
          {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(lvl)}
              className={`px-3 py-1 rounded-lg text-xs border cursor-pointer capitalize ${
                levelFilter === lvl
                  ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                  : 'bg-[#18191C] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
              }`}
            >
              {lvl === 'all' ? 'All Levels' : lvl}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => startSession()}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#D6B15A] hover:bg-[#E8D19A] text-[#090A0D] text-xs font-semibold cursor-pointer"
        >
          <span>Launch {questionCount}-Question Quiz</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
