import {
  BookMarked,
  CheckCircle2,
  Clock,
  Dumbbell,
  HelpCircle,
  PenTool,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { VocabularyLaunchOptions } from '../App';
import { InlineListenButton } from '../components/InlineListenButton';
import { LongTextMatchWidget } from '../components/LongTextMatchWidget';
import { OpinionMatchWidget } from '../components/OpinionMatchWidget';
import { SentenceOrderWidget } from '../components/SentenceOrderWidget';
import { StaticExplanationCard } from '../components/StaticExplanationCard';
import {
  getProtectedQuestionBanks,
  getProtectedVocabulary,
} from '../services/protectedContentStore';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { db, getActiveStorageUid, logMistakeToNotebook, recordStudyActivity } from '../storage/db';
import { getStudentProfile } from '../storage/preferences';
import type { DifficultyLevel, MCQQuestion } from '../types';
import { getLocalDateKey } from '../utils/date';
import {
  buildOptionOrderMap,
  formatAnswerWithRandomizedLetter,
  getDisplayedOptions,
  loadOptionOrderHistory,
  saveOptionOrderHistory,
  toOriginalOptionIndex,
} from '../utils/mcqRandomizer';
import {
  fisherYatesShuffle,
  formatDuration,
  getEngiPerformanceBand,
  gradeMCQSet,
  resolveLessonIdForTopic,
  selectDailyQuestions,
} from '../utils/scoring';

export type PracticeMode =
  | 'grammar'
  | 'vocabulary'
  | 'collocations'
  | 'reading'
  | 'writing'
  | 'mixed'
  | 'timed'
  | 'weak'
  | 'mistakes'
  | 'daily'
  | 'random';

interface Props {
  initialMode?: PracticeMode;
  onOpenWritingWorkshop: () => void;
  onOpenLesson: (lessonId: number) => void;
  onOpenKnowledgeBase: (topicQuery: string) => void;
  onOpenVocabulary?: (options?: VocabularyLaunchOptions) => void;
}

const MODES: Array<{ id: PracticeMode; label: string; desc: string }> = [
  { id: 'grammar', label: 'Grammar Practice', desc: '3-option Aptis Core Grammar drills by topic' },
  { id: 'vocabulary', label: 'Vocabulary Practice', desc: 'Synonyms, definitions, context usage & word families' },
  { id: 'collocations', label: 'Collocations Practice', desc: 'Word pairs, Make/Do/Take & business phrases' },
  { id: 'reading', label: 'Reading Practice (Parts 1–4)', desc: 'Sentence gaps, ordering, opinions & 750w headings' },
  { id: 'writing', label: 'Writing Workshop (Parts 1–4)', desc: 'Draft with word limits, checklists & model answers' },
  { id: 'mixed', label: 'Mixed Practice Drill', desc: 'Weighted cross-skill drill (45% Grammar, 45% Vocab, 10% Reading P1)' },
  { id: 'timed', label: 'Timed Exam Sprint', desc: '15 items under strict 7:30 countdown pacing' },
  { id: 'weak', label: 'Weak Topics Drill', desc: 'Fresh questions targeting your lowest-scoring topics' },
  { id: 'mistakes', label: 'Previous Mistakes Review', desc: 'Re-attempt unresolved entries from Error Notebook' },
  { id: 'daily', label: 'Daily Challenge (10Q)', desc: 'Deterministic daily 10-question cross-skill set' },
  { id: 'random', label: 'Random Practice', desc: 'Shuffled unseen questions across the whole bank' },
];

export function PracticeArenaPage({
  initialMode,
  onOpenWritingWorkshop,
  onOpenLesson,
  onOpenKnowledgeBase,
  onOpenVocabulary,
}: Props) {
  const speech = useSpeechSynthesis();
  const [mode, setMode] = useState<PracticeMode>(initialMode || 'grammar');
  const [difficulty, setDifficulty] = useState<DifficultyLevel | 'all'>('all');
  const [count, setCount] = useState<number>(10);
  const [readingPartTab, setReadingPartTab] = useState<1 | 2 | 3 | 4>(1);
  const [selectedTaskIdx, setSelectedTaskIdx] = useState(0);

  // Active MCQ drill state
  const [activeQuestions, setActiveQuestions] = useState<MCQQuestion[] | null>(null);
  const [optionOrders, setOptionOrders] = useState<Record<string, number[]>>({});
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [startTimestamp, setStartTimestamp] = useState<number>(Date.now());
  const [expandedExplainMap, setExpandedExplainMap] = useState<Record<string, boolean>>({});
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);

  useEffect(() => {
    if (secondsLeft === null || submitted || !activeQuestions) return;
    if (secondsLeft <= 0) {
      handleSubmitDrill();
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => (s !== null ? s - 1 : null)), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft, submitted, activeQuestions]);

  const qb = getProtectedQuestionBanks();
  const CORE_GRAMMAR_BANK = qb.coreGrammar;
  const CORE_VOCABULARY_BANK = qb.coreVocabulary;
  const ALL_MCQ_BANK = useMemo(
    () => [
      ...qb.coreGrammar,
      ...qb.coreVocabulary,
      ...qb.diagnostic,
      ...qb.strategyAndSkills,
    ],
    [qb]
  );
  const READING_PART1_BANK = qb.readingPart1;
  const READING_PART2_TASKS = qb.readingPart2;
  const READING_PART3_TASKS = qb.readingPart3;
  const READING_PART4_TASKS = qb.readingPart4;
  const VOCABULARY_ENTRIES = getProtectedVocabulary();

  const fullMcqPool = useMemo(() => [...ALL_MCQ_BANK, ...READING_PART1_BANK], [ALL_MCQ_BANK, READING_PART1_BANK]);
  const languageMcqPool = useMemo(
    () => fullMcqPool.filter((q) => q.lessonId !== 1),
    [fullMcqPool]
  );

  const startDrill = async (selectedMode: PracticeMode = mode) => {
    setInfoNotice(null);
    if (selectedMode === 'writing') {
      onOpenWritingWorkshop();
      return;
    }

    const desiredCount = selectedMode === 'timed' ? 15 : selectedMode === 'daily' ? 10 : count;
    let pool: MCQQuestion[] = [];
    let prioritizedWeakIds: Set<string> | null = null;

    if (selectedMode === 'grammar') {
      pool = CORE_GRAMMAR_BANK.filter((q) => q.lessonId >= 3);
    } else if (selectedMode === 'vocabulary') {
      pool = CORE_VOCABULARY_BANK;
    } else if (selectedMode === 'collocations') {
      const collocs = CORE_VOCABULARY_BANK.filter(
        (q) =>
          q.subType === 'collocation' ||
          q.topic.toLowerCase().includes('collocation') ||
          q.lessonId === 16
      );
      pool = collocs.length > 0 ? collocs : CORE_VOCABULARY_BANK;
    } else if (selectedMode === 'reading') {
      pool = READING_PART1_BANK;
    } else if (selectedMode === 'weak') {
      const [errs, recentAttempts] = await Promise.all([
        db.errorRecords.filter((e) => !e.resolved).toArray(),
        db.quizAttempts.toArray(),
      ]);
      const weakTopics = new Set<string>(errs.map((e) => e.topic));
      for (const att of recentAttempts) {
        if (att.accuracyPercent < 75 && att.weakTopics) {
          for (const wt of att.weakTopics) weakTopics.add(wt);
        }
      }
      const errIds = new Set(errs.map((e) => e.questionId));
      const topicMatches = fullMcqPool.filter((q) => weakTopics.has(q.topic) && !errIds.has(q.id));
      if (weakTopics.size === 0) {
        pool = languageMcqPool;
        setInfoNotice('No unresolved weak topics or sub-75% quizzes yet — launching a balanced diagnostic mix across all Core skills.');
      } else if (topicMatches.length === 0) {
        pool = languageMcqPool;
        setInfoNotice(`All fresh bank items for your ${weakTopics.size} weak topic(s) have already been attempted — launching a balanced cross-skill review.`);
      } else if (topicMatches.length < desiredCount) {
        prioritizedWeakIds = new Set(topicMatches.map((q) => q.id));
        const fill = languageMcqPool.filter((q) => !prioritizedWeakIds!.has(q.id));
        pool = [...topicMatches, ...fill];
        setInfoNotice(`Including all ${topicMatches.length} fresh item(s) across ${weakTopics.size} weak topic(s) plus mixed reinforcement to complete your set.`);
      } else {
        pool = topicMatches;
        setInfoNotice(`Targeting ${weakTopics.size} weak topic(s) from your Error Notebook and quiz history with fresh questions.`);
      }
    } else if (selectedMode === 'mistakes') {
      const errs = await db.errorRecords.filter((e) => !e.resolved).toArray();
      const errIds = new Set(errs.map((e) => e.questionId));
      const matched = fullMcqPool.filter((q) => errIds.has(q.id));
      if (matched.length === 0) {
        setInfoNotice('Your Error Notebook has zero unresolved MCQ mistakes right now — launching a fresh mixed review.');
        pool = languageMcqPool;
      } else {
        pool = matched;
      }
    } else if (selectedMode === 'daily') {
      const profileSeed = getStudentProfile()?.email || getStudentProfile()?.crn || 'student';
      pool = selectDailyQuestions(languageMcqPool, getLocalDateKey(), profileSeed, 10);
    } else {
      pool = languageMcqPool;
    }

    if (difficulty !== 'all' && selectedMode !== 'mistakes' && selectedMode !== 'daily') {
      const diffFiltered = pool.filter((q) => q.difficulty === difficulty);
      if (diffFiltered.length > 0) {
        pool = diffFiltered;
        if (diffFiltered.length < desiredCount) {
          setInfoNotice(
            (prev) =>
              prev ||
              `Showing all ${diffFiltered.length} available ${difficulty}-level item(s) in this mode.`
          );
        }
      } else {
        setInfoNotice(
          (prev) =>
            prev ||
            `No ${difficulty}-level items matched this mode — showing all difficulty levels instead.`
        );
      }
    }

    // Prioritise unseen questions cleanly using Fisher-Yates shuffle
    let seenIds = new Set<string>();
    try {
      const rawSeen = window.localStorage.getItem('engi_seen_practice_ids_v1');
      if (rawSeen) seenIds = new Set(JSON.parse(rawSeen) as string[]);
    } catch {
      // ignore storage failure
    }

    const pickWithUnseenPriority = (source: MCQQuestion[], target: number): MCQQuestion[] => {
      const unseen = fisherYatesShuffle(source.filter((q) => !seenIds.has(q.id)));
      if (unseen.length >= target) return unseen.slice(0, target);
      const seen = fisherYatesShuffle(source.filter((q) => seenIds.has(q.id)));
      return [...unseen, ...seen].slice(0, Math.min(target, source.length));
    };

    let selectedQuestions: MCQQuestion[];
    if (selectedMode === 'daily') {
      selectedQuestions = pool.slice(0, desiredCount);
    } else if (selectedMode === 'mixed') {
      const gTarget = Math.max(1, Math.round(desiredCount * 0.45));
      const vTarget = Math.max(1, Math.round(desiredCount * 0.45));
      const rTarget = Math.max(1, desiredCount - gTarget - vTarget);
      const gPick = pickWithUnseenPriority(pool.filter((q) => q.skill === 'grammar'), gTarget);
      const vPick = pickWithUnseenPriority(pool.filter((q) => q.skill === 'vocabulary'), vTarget);
      const rPick = pickWithUnseenPriority(pool.filter((q) => q.skill === 'reading'), rTarget);
      const combinedIds = new Set([...gPick, ...vPick, ...rPick].map((q) => q.id));
      const fill = pickWithUnseenPriority(pool.filter((q) => !combinedIds.has(q.id)), desiredCount);
      selectedQuestions = fisherYatesShuffle([...gPick, ...vPick, ...rPick, ...fill]).slice(0, Math.min(desiredCount, pool.length));
    } else if (prioritizedWeakIds) {
      const priorityPool = pool.filter((q) => prioritizedWeakIds!.has(q.id));
      const fallbackPool = pool.filter((q) => !prioritizedWeakIds!.has(q.id));
      const fillNeeded = Math.max(0, desiredCount - priorityPool.length);
      selectedQuestions = [
        ...fisherYatesShuffle(priorityPool),
        ...pickWithUnseenPriority(fallbackPool, fillNeeded),
      ].slice(0, Math.min(desiredCount, pool.length));
    } else {
      selectedQuestions = pickWithUnseenPriority(pool, desiredCount);
    }

    if (selectedMode !== 'mistakes' && selectedMode !== 'daily') {
      try {
        for (const q of selectedQuestions) seenIds.add(q.id);
        const pruned = Array.from(seenIds).slice(-Math.max(0, fullMcqPool.length - 10));
        window.localStorage.setItem('engi_seen_practice_ids_v1', JSON.stringify(pruned));
      } catch {
        // ignore quota errors
      }
    }

    const uid = getActiveStorageUid();
    const prevOrders = loadOptionOrderHistory('practice', uid);
    const freshOrders = buildOptionOrderMap(selectedQuestions, { previousOrders: prevOrders });
    saveOptionOrderHistory(freshOrders, 'practice', uid);

    setActiveQuestions(selectedQuestions);
    setOptionOrders(freshOrders);
    setAnswers({});
    setSubmitted(false);
    setExpandedExplainMap({});
    setStartTimestamp(Date.now());
    setSecondsLeft(selectedMode === 'timed' ? 450 : null);
  };

  const handleSubmitDrill = async () => {
    if (!activeQuestions || submitted) return;
    setSubmitted(true);
    const graded = gradeMCQSet(activeQuestions, answers);
    const elapsedSec = Math.max(10, Math.round((Date.now() - startTimestamp) / 1000));

    const weakTopicSet = new Set<string>();
    for (const q of activeQuestions) {
      const picked = answers[q.id];
      if (picked !== q.correctIndex) {
        weakTopicSet.add(q.topic);
        await logMistakeToNotebook({
          questionId: q.id,
          skill: q.skill,
          topic: q.topic,
          lessonId: q.lessonId === 2 ? resolveLessonIdForTopic(q.topic, q.skill) : q.lessonId,
          questionText: q.prompt,
          studentAnswer: picked !== undefined ? q.options[picked] : 'Unanswered',
          correctAnswer: q.options[q.correctIndex],
          explanation: q.explanation,
        });
      }
    }

    const mappedSkill =
      mode === 'grammar' || mode === 'vocabulary' || mode === 'reading'
        ? mode
        : mode === 'collocations'
          ? 'vocabulary'
          : 'mixed';

    await db.quizAttempts.add({
      source: mode === 'daily' ? 'daily_challenge' : 'practice_arena',
      sourceId: `practice-${mode}-${Date.now()}`,
      skill: mappedSkill,
      topic: MODES.find((m) => m.id === mode)?.label || 'Practice Drill',
      totalQuestions: graded.total,
      correctCount: graded.correct,
      accuracyPercent: graded.accuracyPercent,
      timeSpentSeconds: elapsedSec,
      completedAt: new Date().toISOString(),
      weakTopics: Array.from(weakTopicSet),
    });

    await recordStudyActivity(Math.max(2, Math.round(elapsedSec / 60)), graded.total);
  };

  const gradedResult = activeQuestions && submitted ? gradeMCQSet(activeQuestions, answers) : null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
          Targeted Exam Drills
        </p>
        <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
          Practice Arena — Guided Exam Modes
        </h1>
        <p className="text-sm text-[#A7A29A] mt-1">
          Build speed and accuracy across Core Grammar, Vocabulary, Collocations, Reading Parts 1–4, Writing Workshop, and Weak Topics.
        </p>
      </div>

      {/* Mode Selector Grid */}
      {!activeQuestions && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {MODES.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#202124] border-[#D6B15A]'
                      : 'bg-[#18191C] border-[#303034] hover:border-[#A98238]'
                  }`}
                >
                  <p className={`text-sm font-semibold ${active ? 'text-[#E8D19A]' : 'text-[#F2EBDD]'}`}>
                    {m.label}
                  </p>
                  <p className="text-xs text-[#A7A29A] mt-1 leading-relaxed">{m.desc}</p>
                </button>
              );
            })}
          </div>

          {mode === 'reading' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {([1, 2, 3, 4] as const).map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => {
                      setReadingPartTab(pt);
                      setSelectedTaskIdx(0);
                    }}
                    className={`px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                      readingPartTab === pt
                        ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                        : 'bg-[#18191C] border-[#303034] text-[#F2EBDD]'
                    }`}
                  >
                    Reading Part {pt}
                  </button>
                ))}
              </div>

              {readingPartTab === 1 && (
                <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display text-xl text-[#F2EBDD]">Reading Part 1: Sentence Comprehension</h3>
                    <p className="text-xs text-[#A7A29A] mt-1">
                      20 verified three-option sentence-comprehension questions matching official ICAP ECS format.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startDrill('reading')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Start Part 1 Drill
                  </button>
                </div>
              )}

              {readingPartTab === 2 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {READING_PART2_TASKS.map((t, idx) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTaskIdx(idx)}
                        className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                          selectedTaskIdx === idx
                            ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                            : 'bg-[#18191C] border-[#303034] text-[#A7A29A]'
                        }`}
                      >
                        Task {idx + 1}
                      </button>
                    ))}
                  </div>
                  <SentenceOrderWidget
                    key={READING_PART2_TASKS[selectedTaskIdx]?.id}
                    task={READING_PART2_TASKS[selectedTaskIdx] || READING_PART2_TASKS[0]}
                    mode="practice"
                  />
                </div>
              )}

              {readingPartTab === 3 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {READING_PART3_TASKS.map((t, idx) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTaskIdx(idx)}
                        className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                          selectedTaskIdx === idx
                            ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                            : 'bg-[#18191C] border-[#303034] text-[#A7A29A]'
                        }`}
                      >
                        Opinion Set {idx + 1}
                      </button>
                    ))}
                  </div>
                  <OpinionMatchWidget
                    key={READING_PART3_TASKS[selectedTaskIdx]?.id}
                    task={READING_PART3_TASKS[selectedTaskIdx] || READING_PART3_TASKS[0]}
                    mode="practice"
                  />
                </div>
              )}

              {readingPartTab === 4 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {READING_PART4_TASKS.map((t, idx) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTaskIdx(idx)}
                        className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                          selectedTaskIdx === idx
                            ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                            : 'bg-[#18191C] border-[#303034] text-[#A7A29A]'
                        }`}
                      >
                        750-Word Passage {idx + 1}
                      </button>
                    ))}
                  </div>
                  <LongTextMatchWidget
                    key={READING_PART4_TASKS[selectedTaskIdx]?.id}
                    task={READING_PART4_TASKS[selectedTaskIdx] || READING_PART4_TASKS[0]}
                    mode="practice"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="flex flex-wrap gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="practice-diff" className="block text-xs text-[#A7A29A]">
                    Difficulty Filter
                  </label>
                  <select
                    id="practice-diff"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyLevel | 'all')}
                    className="bg-[#111214] border border-[#303034] rounded-xl px-3.5 py-2 text-xs text-[#F2EBDD]"
                  >
                    <option value="all">All Levels</option>
                    <option value="beginner">Beginner (A1–A2)</option>
                    <option value="intermediate">Intermediate (B1)</option>
                    <option value="exam">Exam Standard (B2–C1)</option>
                  </select>
                </div>
                {mode !== 'timed' && mode !== 'daily' && mode !== 'writing' && (
                  <div className="space-y-1.5">
                    <label htmlFor="practice-count" className="block text-xs text-[#A7A29A]">
                      Question Count
                    </label>
                    <select
                      id="practice-count"
                      value={count}
                      onChange={(e) => setCount(Number(e.target.value))}
                      className="bg-[#111214] border border-[#303034] rounded-xl px-3.5 py-2 text-xs text-[#F2EBDD]"
                    >
                      <option value={5}>5 Questions</option>
                      <option value={10}>10 Questions</option>
                      <option value={15}>15 Questions</option>
                      <option value={25}>25 Questions (Full Core Half)</option>
                    </select>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => startDrill(mode)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
              >
                {mode === 'writing' ? <PenTool className="w-4 h-4" /> : <Dumbbell className="w-4 h-4" />}
                <span>
                  {mode === 'writing' ? 'Open Writing Workshop' : `Start ${MODES.find((m) => m.id === mode)?.label}`}
                </span>
              </button>
            </div>
          )}

          {(mode === 'vocabulary' || mode === 'collocations') && onOpenVocabulary && (
            <div className="bg-[#18191C] border border-[#D6B15A]/40 rounded-2xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A] inline-flex items-center gap-1.5">
                    <BookMarked className="w-3.5 h-3.5" />
                    Vocabulary Library Practice Studio ({VOCABULARY_ENTRIES.length.toLocaleString()} Words)
                  </p>
                  <h3 className="font-display text-xl text-[#F2EBDD] mt-1">
                    {mode === 'collocations'
                      ? 'Targeted Collocations, Word Pairs & Phrasal Verbs Studio'
                      : 'Spaced Repetition & 10-Format Vocabulary Drills'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenVocabulary({ tab: 'browse' })}
                  className="text-xs font-semibold text-[#D6B15A] hover:underline shrink-0 cursor-pointer"
                >
                  Browse Word Library →
                </button>
              </div>

              <p className="text-xs text-[#A7A29A] leading-relaxed">
                Alongside the 3-option Core Question Bank drill above, practise directly from the {VOCABULARY_ENTRIES.length.toLocaleString()}-entry Vocabulary Library across 10 formats with adaptive spaced repetition.
              </p>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onOpenVocabulary({
                      tab: 'practice',
                      practicePool: 'all',
                      practiceFormat: mode === 'collocations' ? 'collocations' : 'mixed-ecs',
                    })
                  }
                  className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer"
                >
                  {mode === 'collocations' ? 'Collocations Library Drill' : 'Mixed Vocabulary Revision'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenVocabulary({ tab: 'practice', practicePool: 'due' })
                  }
                  className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                >
                  Words Due for Revision
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenVocabulary({ tab: 'practice', practicePool: 'difficult' })
                  }
                  className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer"
                >
                  Difficult Words Drill
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenVocabulary({ tab: 'practice', practicePool: 'saved' })
                  }
                  className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer"
                >
                  Saved Words Drill
                </button>
                <button
                  type="button"
                  onClick={() => onOpenVocabulary({ tab: 'practice' })}
                  className="px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                >
                  Open 10-Format Studio
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* ACTIVE MCQ DRILL SESSION */}
      {activeQuestions && (
        <div className="space-y-5">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 sticky top-16 z-20">
            <div>
              <p className="text-xs font-mono text-[#D6B15A]">
                {MODES.find((m) => m.id === mode)?.label}
              </p>
              <p className="text-xs text-[#A7A29A] tabular-nums">
                {Object.keys(answers).length}/{activeQuestions.length} answered
              </p>
            </div>
            <div className="flex items-center gap-3">
              {secondsLeft !== null && !submitted && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111214] border border-[#303034] font-mono text-xs text-[#E8D19A] tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-[#D6B15A]" />
                  {formatDuration(secondsLeft)}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveQuestions(null);
                  setSecondsLeft(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#202124] border border-[#303034] text-xs text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Change Mode
              </button>
            </div>
          </div>

          {infoNotice && (
            <div className="bg-[#111214] border border-[#303034] rounded-xl p-3.5 text-xs text-[#E8D19A]">
              {infoNotice}
            </div>
          )}

          {gradedResult && (
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-mono uppercase text-[#D6B15A]">Session Complete</p>
                <h2 className="font-display text-2xl text-[#F2EBDD] mt-1 tabular-nums">
                  {gradedResult.correct}/{gradedResult.total} Correct ({gradedResult.accuracyPercent}%) ·{' '}
                  {getEngiPerformanceBand(gradedResult.accuracyPercent)}
                </h2>
                <p className="text-xs text-[#A7A29A] mt-1">
                  Any missed items were automatically saved to your Error Notebook.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startDrill(mode)}
                className="px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
              >
                Start Another Set
              </button>
            </div>
          )}

          <div className="space-y-4">
            {activeQuestions.map((q, idx) => {
              const picked = answers[q.id];
              const isWrong = submitted && picked !== q.correctIndex;
              const expanded = Boolean(expandedExplainMap[q.id]);
              return (
                <div key={q.id} className="bg-[#18191C] border border-[#303034] rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[#D6B15A]">
                      Q{idx + 1} · {q.topic}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="uppercase text-[#A7A29A]">{q.difficulty}</span>
                      {speech.isSupported && (
                        <InlineListenButton
                          label="Listen"
                          ariaLabel={`Listen to question ${idx + 1} prompt`}
                          active={speech.status === 'playing' && speech.activeSnippetId === `practice-q-${q.id}`}
                          onClick={() =>
                            speech.speakSnippet(
                              `practice-q-${q.id}`,
                              q.prompt.replace(/_{2,}/g, ' blank '),
                              `Question ${idx + 1}`
                            )
                          }
                        />
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-[#F2EBDD] leading-relaxed">{q.prompt}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {getDisplayedOptions(q, optionOrders[q.id]).map((opt) => {
                      let cls = 'bg-[#111214] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]';
                      if (submitted) {
                        if (opt.originalIndex === q.correctIndex) cls = 'bg-[#43A779]/15 border-[#43A779] text-[#43A779] font-semibold';
                        else if (opt.originalIndex === picked) cls = 'bg-[#CF6666]/15 border-[#CF6666] text-[#CF6666]';
                      } else if (opt.originalIndex === picked) {
                        cls = 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A] font-semibold';
                      }
                      return (
                        <button
                          key={`${q.id}-${opt.originalIndex}`}
                          type="button"
                          disabled={submitted}
                          onClick={() =>
                            setAnswers((p) => ({
                              ...p,
                              [q.id]: toOriginalOptionIndex(
                                optionOrders[q.id],
                                opt.displayedIndex,
                                q.options.length
                              ),
                            }))
                          }
                          className={`p-3 rounded-lg border text-left text-xs sm:text-sm cursor-pointer ${cls}`}
                        >
                          {opt.letter}. {opt.text}
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <div className="space-y-3">
                      <div className="bg-[#111214] border border-[#303034] rounded-xl p-3.5 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 font-semibold ${isWrong ? 'text-[#CF6666]' : 'text-[#43A779]'}`}>
                            {isWrong ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            {isWrong
                              ? `Correct Answer: ${formatAnswerWithRandomizedLetter(q, optionOrders[q.id], q.correctIndex)}`
                              : 'Correct'}
                          </span>
                          {isWrong && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedExplainMap((p) => ({ ...p, [q.id]: !p[q.id] }))
                              }
                              className="inline-flex items-center gap-1 text-[#D6B15A] hover:underline cursor-pointer"
                            >
                              <HelpCircle className="w-3.5 h-3.5" />
                              {expanded ? 'Hide Rule Breakdown' : 'View Rule, Example & Related Question'}
                            </button>
                          )}
                        </div>
                        <p className="text-[#A7A29A]">{q.explanation}</p>
                      </div>

                      {isWrong && expanded && (
                        <StaticExplanationCard
                          questionId={q.id}
                          questionText={q.prompt}
                          studentAnswer={picked !== undefined ? q.options[picked] : 'Unanswered'}
                          correctAnswer={q.options[q.correctIndex]}
                          storedExplanation={q.explanation}
                          ruleTested={q.ruleTested}
                          topic={q.topic}
                          skill={q.skill}
                          lessonId={q.lessonId}
                          onOpenLesson={onOpenLesson}
                          onOpenKnowledgeBase={onOpenKnowledgeBase}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!submitted && (
            <button
              type="button"
              onClick={handleSubmitDrill}
              className="w-full py-3.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
            >
              Submit Practice Session ({Object.keys(answers).length}/{activeQuestions.length} answered)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
