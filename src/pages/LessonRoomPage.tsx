import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Headphones,
  HelpCircle,
  Library,
  Lightbulb,
  NotebookPen,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { VocabularyLaunchOptions } from '../App';
import { InlineListenButton } from '../components/InlineListenButton';
import { LongTextMatchWidget } from '../components/LongTextMatchWidget';
import { OpinionMatchWidget } from '../components/OpinionMatchWidget';
import { ReadingPart1Widget } from '../components/ReadingPart1Widget';
import { SentenceOrderWidget } from '../components/SentenceOrderWidget';
import { StaticExplanationCard } from '../components/StaticExplanationCard';
import { TextToSpeechPlayer } from '../components/TextToSpeechPlayer';
import { VideoLearningSection } from '../components/VideoLearningSection';
import {
  getProtectedLesson,
  getProtectedLessons,
  getProtectedQuestionBanks,
  getProtectedVocabulary,
} from '../services/protectedContentStore';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { computeChecklistCompletion, getChecklistForPart } from '../services/referenceLibraryService';
import { db, getActiveStorageUid, logMistakeToNotebook, recordStudyActivity, updateLessonProgress } from '../storage/db';
import { getDiagnosticReport, getMasteryThreshold, saveDiagnosticReport } from '../storage/preferences';
import type { LessonProgressRecord, MCQQuestion } from '../types';
import {
  buildOptionOrderMap,
  formatAnswerWithRandomizedLetter,
  getDisplayedOptions,
  loadOptionOrderHistory,
  saveOptionOrderHistory,
  toOriginalOptionIndex,
} from '../utils/mcqRandomizer';
import {
  checkWordLimit,
  countWords,
  getEngiPerformanceBand,
  gradeMCQSet,
  resolveLessonIdForTopic,
} from '../utils/scoring';

interface Props {
  lessonId: number;
  onBackToCourse: () => void;
  onNavigateLesson: (nextId: number) => void;
  onOpenKnowledgeBase: (topicQuery?: string) => void;
  onOpenWritingWorkshop?: (promptId?: string) => void;
  onOpenVideoLibrary?: () => void;
  onOpenVocabulary?: (options?: VocabularyLaunchOptions) => void;
}

type LessonTab = 'teach' | 'guided' | 'independent' | 'quiz' | 'lab' | 'diagnostic' | 'notes';

export function LessonRoomPage({
  lessonId,
  onBackToCourse,
  onNavigateLesson,
  onOpenKnowledgeBase,
  onOpenWritingWorkshop,
  onOpenVideoLibrary,
  onOpenVocabulary,
}: Props) {
  const qb = getProtectedQuestionBanks();
  const DIAGNOSTIC_QUESTIONS = qb.diagnostic;
  const READING_PART1_BANK = qb.readingPart1;
  const READING_PART2_TASKS = qb.readingPart2;
  const READING_PART3_TASKS = qb.readingPart3;
  const READING_PART4_TASKS = qb.readingPart4;
  const WRITING_PART1_SETS = qb.writingPart1Sets;
  const WRITING_PART2_PROMPTS = qb.writingPart2Prompts;
  const WRITING_PART3_SETS = qb.writingPart3Sets;
  const WRITING_PART4_FORMAL = qb.writingPart4Formal;
  const WRITING_PART4_INFORMAL = qb.writingPart4Informal;
  const PAIRED_EMAIL_SCENARIOS = qb.pairedEmailScenarios;
  const VOCABULARY_ENTRIES = getProtectedVocabulary();
  const lesson = useMemo(() => getProtectedLesson(lessonId) || getProtectedLessons()[0], [lessonId]);
  const speech = useSpeechSynthesis(lesson);
  const [showAudioPlayer, setShowAudioPlayer] = useState(false);
  const [tab, setTab] = useState<LessonTab>('teach');
  const [showUrdu, setShowUrdu] = useState(false);
  const [progress, setProgress] = useState<LessonProgressRecord | null>(null);
  const [bookmarked, setBookmarked] = useState(false);

  // Practice & Quiz answers + stable randomized option orders
  const [guidedAnswers, setGuidedAnswers] = useState<Record<string, number>>({});
  const [guidedOptionOrders, setGuidedOptionOrders] = useState<Record<string, number[]>>({});
  const [showHintIds, setShowHintIds] = useState<Record<string, boolean>>({});
  const [indepAnswers, setIndepAnswers] = useState<Record<string, number>>({});
  const [indepOptionOrders, setIndepOptionOrders] = useState<Record<string, number[]>>({});
  const [indepSubmitted, setIndepSubmitted] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizOptionOrders, setQuizOptionOrders] = useState<Record<string, number[]>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizResult, setQuizResult] = useState<{ correct: number; total: number; accuracy: number } | null>(null);

  // Diagnostic state (Lesson 02)
  const [diagAnswers, setDiagAnswers] = useState<Record<string, number>>({});
  const [diagOptionOrders, setDiagOptionOrders] = useState<Record<string, number[]>>({});
  const [diagWritingText, setDiagWritingText] = useState('');
  const [diagWritingChecklist, setDiagWritingChecklist] = useState<Record<string, boolean>>({});
  const [diagReport, setDiagReport] = useState<{
    overallPercent: number;
    grammarPercent: number;
    vocabPercent: number;
    readingPercent: number;
    writingPercent: number | null;
    writingAssessed: boolean;
    writingWordCount?: number;
    writingInRecommendedRange?: boolean;
    writingChecklistCompleted?: number;
    writingChecklistTotal?: number;
    writingStatusLabel?: string;
    weakTopics: string[];
    recommendedLessons: number[];
    recommendedReasons: Array<{ lessonId: number; reason: string }>;
  } | null>(null);

  // Notes & Static Mistake Breakdown
  const [noteText, setNoteText] = useState('');
  const [noteSavedMsg, setNoteSavedMsg] = useState('');
  const [openExplainIds, setOpenExplainIds] = useState<Record<string, boolean>>({});

  // Interactive Writing Lab state (for Writing lessons & Paired Emails)
  const [labPart1Inputs, setLabPart1Inputs] = useState<Record<string, string[]>>({});
  const [labPromptDrafts, setLabPromptDrafts] = useState<Record<string, string>>({});
  const [labPart3Inputs, setLabPart3Inputs] = useState<Record<string, [string, string, string]>>({});
  const [labPairedDrafts, setLabPairedDrafts] = useState<
    Record<string, { informal: string; formal: string }>
  >({});
  const [labSavedMsgMap, setLabSavedMsgMap] = useState<Record<string, string>>({});
  const [labChecklistMap, setLabChecklistMap] = useState<Record<string, Record<string, boolean>>>({});
  const [labOpenChecklistIds, setLabOpenChecklistIds] = useState<Record<string, boolean>>({});

  const masteryThreshold = getMasteryThreshold();

  const hasLab =
    (lesson.interactiveReadingTaskIds && lesson.interactiveReadingTaskIds.length > 0) ||
    (lesson.interactiveWritingTaskIds && lesson.interactiveWritingTaskIds.length > 0);

  useEffect(() => {
    const uid = getActiveStorageUid();
    const scope = `lesson:${lesson.id}`;
    const prevOrders = loadOptionOrderHistory(scope, uid);
    const nextGuidedOrders = buildOptionOrderMap(lesson.guidedPractice, { previousOrders: prevOrders });
    const nextIndepOrders = buildOptionOrderMap(lesson.independentPractice, { previousOrders: prevOrders });
    const nextQuizOrders = buildOptionOrderMap(lesson.assessmentQuiz, { previousOrders: prevOrders });
    const nextDiagOrders = lesson.isDiagnostic
      ? buildOptionOrderMap(DIAGNOSTIC_QUESTIONS, { previousOrders: prevOrders })
      : {};
    saveOptionOrderHistory(
      { ...nextGuidedOrders, ...nextIndepOrders, ...nextQuizOrders, ...nextDiagOrders },
      scope,
      uid
    );

    setTab('teach');
    setGuidedAnswers({});
    setGuidedOptionOrders(nextGuidedOrders);
    setShowHintIds({});
    setIndepAnswers({});
    setIndepOptionOrders(nextIndepOrders);
    setIndepSubmitted(false);
    setQuizAnswers({});
    setQuizOptionOrders(nextQuizOrders);
    setQuizSubmitted(false);
    setQuizResult(null);
    setDiagAnswers({});
    setDiagOptionOrders(nextDiagOrders);
    setDiagWritingText('');
    setDiagWritingChecklist({});
    const existingDiag = lesson.isDiagnostic ? getDiagnosticReport() : null;
    if (existingDiag) {
      const avg = Math.round(
        (existingDiag.grammarPercent + existingDiag.vocabPercent + existingDiag.readingPercent) / 3
      );
      setDiagReport({
        overallPercent: avg,
        grammarPercent: existingDiag.grammarPercent,
        vocabPercent: existingDiag.vocabPercent,
        readingPercent: existingDiag.readingPercent,
        writingPercent: existingDiag.writingPercent,
        writingAssessed: Boolean(existingDiag.writingAssessed),
        writingWordCount: existingDiag.writingWordCount,
        writingInRecommendedRange: existingDiag.writingInRecommendedRange,
        writingChecklistCompleted: existingDiag.writingChecklistCompleted,
        writingChecklistTotal: existingDiag.writingChecklistTotal,
        writingStatusLabel: existingDiag.writingStatusLabel,
        weakTopics: existingDiag.weakAreas,
        recommendedLessons: existingDiag.recommendedLessons,
        recommendedReasons: existingDiag.recommendedReasons || [],
      });
    } else {
      setDiagReport(null);
    }
    setOpenExplainIds({});
    setLabPart1Inputs({});
    setLabPromptDrafts({});
    setLabPart3Inputs({});
    setLabPairedDrafts({});
    setLabSavedMsgMap({});
    setLabChecklistMap({});
    setLabOpenChecklistIds({});

    const load = async () => {
      const [rec, note, bm] = await Promise.all([
        db.lessonProgress.get(lesson.id),
        db.studentNotes.get(lesson.id),
        db.bookmarks.where('lessonId').equals(lesson.id).first(),
      ]);
      setProgress(rec || null);
      setNoteText(note?.content || '');
      setBookmarked(Boolean(bm));
      // Record visit without prematurely marking Teaching notes completed
      const updated = await updateLessonProgress(lesson.id, { visited: true }, masteryThreshold);
      setProgress(updated);
      await recordStudyActivity(2, 0, lesson.id);
    };
    load();
  }, [lesson.id, masteryThreshold]);

  const toggleBookmark = async () => {
    const existing = await db.bookmarks.where('lessonId').equals(lesson.id).first();
    if (existing && existing.id !== undefined) {
      await db.bookmarks.delete(existing.id);
      setBookmarked(false);
    } else {
      await db.bookmarks.add({
        lessonId: lesson.id,
        title: lesson.title,
        sectionTitle: lesson.numberLabel,
        createdAt: new Date().toISOString(),
      });
      setBookmarked(true);
    }
  };

  const handleGuidedSelect = async (q: MCQQuestion, optIdx: number) => {
    const next = { ...guidedAnswers, [q.id]: optIdx };
    setGuidedAnswers(next);
    if (optIdx !== q.correctIndex) {
      await logMistakeToNotebook({
        questionId: q.id,
        skill: q.skill,
        topic: q.topic,
        lessonId: lesson.id,
        questionText: q.prompt,
        studentAnswer: q.options[optIdx],
        correctAnswer: q.options[q.correctIndex],
        explanation: q.explanation,
      });
    }
    if (Object.keys(next).length >= lesson.guidedPractice.length) {
      const updated = await updateLessonProgress(lesson.id, { guidedCompleted: true }, masteryThreshold);
      setProgress(updated);
      await recordStudyActivity(5, lesson.guidedPractice.length, lesson.id);
    }
  };

  const handleMarkReadAndContinue = async () => {
    const updated = await updateLessonProgress(lesson.id, { readCompleted: true }, masteryThreshold);
    setProgress(updated);
    setTab(lesson.isDiagnostic ? 'diagnostic' : 'guided');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleExplanationBreakdown = (id: string) => {
    setOpenExplainIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleLabChecklistItem = (taskKey: string, itemId: string) => {
    setLabChecklistMap((prev) => ({
      ...prev,
      [taskKey]: {
        ...(prev[taskKey] || {}),
        [itemId]: !prev[taskKey]?.[itemId],
      },
    }));
  };

  const handleIndependentSubmit = async () => {
    setIndepSubmitted(true);
    const graded = gradeMCQSet(lesson.independentPractice, indepAnswers);
    for (const q of lesson.independentPractice) {
      const picked = indepAnswers[q.id];
      if (picked !== undefined && picked !== q.correctIndex) {
        await logMistakeToNotebook({
          questionId: q.id,
          skill: q.skill,
          topic: q.topic,
          lessonId: lesson.id,
          questionText: q.prompt,
          studentAnswer: q.options[picked],
          correctAnswer: q.options[q.correctIndex],
          explanation: q.explanation,
        });
      }
    }
    const updated = await updateLessonProgress(lesson.id, { independentCompleted: true }, masteryThreshold);
    setProgress(updated);
    await recordStudyActivity(8, graded.total, lesson.id);
  };

  const handleQuizSubmit = async () => {
    const graded = gradeMCQSet(lesson.assessmentQuiz, quizAnswers);
    setQuizResult({ correct: graded.correct, total: graded.total, accuracy: graded.accuracyPercent });
    setQuizSubmitted(true);

    for (const q of lesson.assessmentQuiz) {
      const picked = quizAnswers[q.id];
      if (picked !== q.correctIndex) {
        await logMistakeToNotebook({
          questionId: q.id,
          skill: q.skill,
          topic: q.topic,
          lessonId: lesson.id,
          questionText: q.prompt,
          studentAnswer: picked !== undefined ? q.options[picked] : 'Unanswered',
          correctAnswer: q.options[q.correctIndex],
          explanation: q.explanation,
        });
      }
    }

    const updated = await updateLessonProgress(
      lesson.id,
      {
        quizCompleted: true,
        bestQuizScore: graded.accuracyPercent,
        quizAttempts: (progress?.quizAttempts ?? 0) + 1,
      },
      masteryThreshold
    );
    setProgress(updated);

    await db.quizAttempts.add({
      source: 'lesson_quiz',
      sourceId: `lesson-${lesson.id}`,
      skill: lesson.skill === 'foundation' || lesson.skill === 'readiness' ? 'mixed' : lesson.skill,
      topic: lesson.title,
      totalQuestions: graded.total,
      correctCount: graded.correct,
      accuracyPercent: graded.accuracyPercent,
      timeSpentSeconds: 300,
      completedAt: new Date().toISOString(),
      weakTopics: graded.missed.length > 0 ? [lesson.title] : [],
    });
    await recordStudyActivity(10, graded.total, lesson.id);
  };

  const handleDiagnosticSubmit = async () => {
    const overall = gradeMCQSet(DIAGNOSTIC_QUESTIONS, diagAnswers);
    const grammarQs = DIAGNOSTIC_QUESTIONS.filter((q) => q.skill === 'grammar');
    const vocabQs = DIAGNOSTIC_QUESTIONS.filter((q) => q.skill === 'vocabulary');
    const readingQs = DIAGNOSTIC_QUESTIONS.filter((q) => q.skill === 'reading');

    const gScore = gradeMCQSet(grammarQs, diagAnswers).accuracyPercent;
    const vScore = gradeMCQSet(vocabQs, diagAnswers).accuracyPercent;
    const rScore = gradeMCQSet(readingQs, diagAnswers).accuracyPercent;

    const weakTopicSet = new Set<string>();
    const reasonByLesson = new Map<number, string>();

    for (const q of DIAGNOSTIC_QUESTIONS) {
      if (diagAnswers[q.id] !== q.correctIndex) {
        weakTopicSet.add(q.topic);
        const targetLessonId = resolveLessonIdForTopic(q.topic, q.skill);
        if (!reasonByLesson.has(targetLessonId)) {
          reasonByLesson.set(targetLessonId, `Diagnostic miss in "${q.topic}" (${q.ruleTested})`);
        }
        await logMistakeToNotebook({
          questionId: q.id,
          skill: q.skill,
          topic: q.topic,
          lessonId: targetLessonId,
          questionText: q.prompt,
          studentAnswer: diagAnswers[q.id] !== undefined ? q.options[diagAnswers[q.id]] : 'Unanswered',
          correctAnswer: q.options[q.correctIndex],
          explanation: q.explanation,
        });
      }
    }

    const diagWords = countWords(diagWritingText);
    const writingChecklistSummary = computeChecklistCompletion(diagWritingChecklist, 2);
    const writingAssessed = diagWords >= 10;
    let writingInRecommendedRange = false;
    if (writingAssessed) {
      const limitCheck = checkWordLimit(diagWritingText, 20, 30);
      writingInRecommendedRange = limitCheck.status === 'within_limit';
      await db.writingSubmissions.add({
        taskType: 'diagnostic_writing_baseline',
        promptTitle: 'Lesson 02 Diagnostic Short Text Baseline (20–30w)',
        lessonId: 2,
        studentText: diagWritingText.trim(),
        wordCount: diagWords,
        createdAt: new Date().toISOString(),
      });
      if (limitCheck.status !== 'within_limit') {
        weakTopicSet.add('Writing Part 2: Word Limits (20–30w)');
        if (!reasonByLesson.has(27)) {
          reasonByLesson.set(27, `Diagnostic short sample had ${diagWords} words (target 20–30w)`);
        }
      }
    }

    const recommendedReasons = Array.from(reasonByLesson.entries())
      .slice(0, 6)
      .map(([lessonId, reason]) => ({ lessonId, reason }));

    if (recommendedReasons.length === 0) {
      recommendedReasons.push(
        { lessonId: 3, reason: 'All diagnostic MCQs answered accurately — consolidate core structures from Lesson 03' },
        { lessonId: 25, reason: 'Continue into official writing strategy and register checks' }
      );
    }

    const recommendedLessons = recommendedReasons.map((r) => r.lessonId);
    const weakTopics = Array.from(weakTopicSet).slice(0, 6);
    const strongAreas: string[] = [];
    if (gScore >= 75) strongAreas.push('Core Grammar');
    if (vScore >= 75) strongAreas.push('Core Vocabulary');
    if (rScore >= 75) strongAreas.push('Reading Comprehension');

    const writingStatusLabel = writingAssessed
      ? 'Self-assessment only — not examiner graded'
      : 'Optional sample skipped';
    const firstTarget = recommendedLessons[0] || 3;
    const writingNote = writingAssessed
      ? `, Writing: ${diagWords} words self-checked (not examiner graded)`
      : ', Writing sample skipped';

    const savedReport = {
      completedAt: new Date().toISOString(),
      grammarPercent: gScore,
      vocabPercent: vScore,
      readingPercent: rScore,
      writingPercent: null,
      writingAssessed,
      writingWordCount: writingAssessed ? diagWords : 0,
      writingInRecommendedRange,
      writingChecklistCompleted: writingChecklistSummary.completed,
      writingChecklistTotal: writingChecklistSummary.total,
      writingStatusLabel,
      strongAreas,
      weakAreas: weakTopics,
      recommendedLessons,
      recommendedReasons,
      summary: `Baseline ${overall.accuracyPercent}% (Grammar ${gScore}%, Vocab ${vScore}%, Reading ${rScore}%${writingNote}). Priority start: Lesson ${String(firstTarget).padStart(2, '0')}.`,
    };

    saveDiagnosticReport(savedReport);
    setDiagReport({
      overallPercent: overall.accuracyPercent,
      grammarPercent: gScore,
      vocabPercent: vScore,
      readingPercent: rScore,
      writingPercent: null,
      writingAssessed,
      writingWordCount: savedReport.writingWordCount,
      writingInRecommendedRange,
      writingChecklistCompleted: writingChecklistSummary.completed,
      writingChecklistTotal: writingChecklistSummary.total,
      writingStatusLabel,
      weakTopics,
      recommendedLessons,
      recommendedReasons,
    });
    await db.quizAttempts.add({
      source: 'diagnostic',
      sourceId: 'lesson-2-diagnostic',
      skill: 'mixed',
      topic: 'Placement Diagnostic Baseline',
      totalQuestions: overall.total,
      correctCount: overall.correct,
      accuracyPercent: overall.accuracyPercent,
      timeSpentSeconds: 600,
      completedAt: savedReport.completedAt,
      weakTopics,
    });
    const updated = await updateLessonProgress(
      2,
      {
        quizCompleted: true,
        bestQuizScore: overall.accuracyPercent,
        quizAttempts: (progress?.quizAttempts ?? 0) + 1,
      },
      masteryThreshold
    );
    setProgress(updated);
    await recordStudyActivity(15, overall.total, 2);
  };

  const saveNotes = async () => {
    await db.studentNotes.put({
      lessonId: lesson.id,
      content: noteText,
      updatedAt: new Date().toISOString(),
    });
    setNoteSavedMsg('Saved locally on this device.');
    setTimeout(() => setNoteSavedMsg(''), 2500);
  };

  const saveLabDraft = async (
    taskKey: string,
    taskType: string,
    promptTitle: string,
    studentText: string
  ) => {
    const cleaned = studentText.trim();
    if (!cleaned) return;
    await db.writingSubmissions.add({
      taskType,
      promptTitle,
      lessonId: lesson.id,
      studentText: cleaned,
      wordCount: countWords(cleaned),
      createdAt: new Date().toISOString(),
    });
    const updated = await updateLessonProgress(
      lesson.id,
      { independentCompleted: true },
      masteryThreshold
    );
    setProgress(updated);
    await recordStudyActivity(8, 1, lesson.id);
    setLabSavedMsgMap((prev) => ({
      ...prev,
      [taskKey]: 'Draft saved locally and counted toward your lesson practice.',
    }));
  };


  // Interactive Lab resources for this lesson
  const labHasReadingPart1 = Boolean(
    lesson.interactiveReadingTaskIds?.some((id) => id === 'rp1-set' || id.startsWith('rp1-'))
  );
  const labReadingPart2 = READING_PART2_TASKS.filter((t) =>
    lesson.interactiveReadingTaskIds?.includes(t.id)
  );
  const labReadingPart3 = READING_PART3_TASKS.filter((t) =>
    lesson.interactiveReadingTaskIds?.includes(t.id)
  );
  const labReadingPart4 = READING_PART4_TASKS.filter((t) =>
    lesson.interactiveReadingTaskIds?.includes(t.id)
  );
  const labWritingPart1 = WRITING_PART1_SETS.filter((s) =>
    lesson.interactiveWritingTaskIds?.includes(s.id)
  );
  const labWritingPrompts = [
    ...WRITING_PART2_PROMPTS,
    ...WRITING_PART3_SETS,
    ...WRITING_PART4_INFORMAL,
    ...WRITING_PART4_FORMAL,
  ].filter((p) => lesson.interactiveWritingTaskIds?.includes(p.id));
  const labPairedEmails = PAIRED_EMAIL_SCENARIOS.filter((p) =>
    lesson.interactiveWritingTaskIds?.includes(p.id)
  );

  const tabs: Array<{ id: LessonTab; label: string }> = [
    { id: 'teach', label: '1. Teaching & Examples' },
    ...(lesson.isDiagnostic ? [{ id: 'diagnostic' as LessonTab, label: 'Diagnostic Baseline (20Q)' }] : []),
    { id: 'guided', label: `2. Guided (${lesson.guidedPractice.length})` },
    { id: 'independent', label: `3. Practice (${lesson.independentPractice.length})` },
    { id: 'quiz', label: `4. Assessment (${lesson.assessmentQuiz.length})` },
    ...(hasLab ? [{ id: 'lab' as LessonTab, label: 'Interactive Task Lab' }] : []),
    { id: 'notes', label: 'Summary, Homework & Notes' },
  ];

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#303034]">
        <div className="space-y-2">
          <button
            type="button"
            onClick={onBackToCourse}
            className="inline-flex items-center gap-1.5 text-xs text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to All 34 Lectures
          </button>
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
            <span className="text-[#D6B15A]">{lesson.numberLabel}</span>
            <span className="text-[#303034]">·</span>
            <span className="text-[#A7A29A] uppercase">{lesson.skill}</span>
            <span className="text-[#303034]">·</span>
            <span className="text-[#A7A29A] tabular-nums">~{lesson.estimatedMinutes} min</span>
            {progress?.mastered && (
              <>
                <span className="text-[#303034]">·</span>
                <span className="text-[#43A779] inline-flex items-center gap-1 font-sans font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mastered ({progress.bestQuizScore}%)
                </span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F2EBDD]">
            {lesson.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!showAudioPlayer) {
                setShowAudioPlayer(true);
              } else if (speech.status === 'playing') {
                speech.pause();
              } else {
                speech.play();
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              showAudioPlayer || speech.status === 'playing'
                ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                : 'bg-[#18191C] border-[#A98238] text-[#E8D19A] hover:bg-[#202124]'
            }`}
          >
            <Headphones className="w-3.5 h-3.5 text-[#D6B15A]" />
            <span>
              {speech.status === 'playing' ? 'Listening...' : 'LISTEN TO THIS LECTURE'}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleBookmark}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              bookmarked
                ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#E8D19A]'
                : 'bg-[#18191C] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenKnowledgeBase(lesson.title)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Library className="w-3.5 h-3.5" />
            <span>Knowledge Base</span>
          </button>
        </div>
      </div>

      {/* Collapsible ENGI LISTEN Smart Audio Player */}
      {(showAudioPlayer || speech.status === 'playing' || speech.status === 'paused') && (
        <TextToSpeechPlayer
          speech={speech}
          lessonLabel={`${lesson.numberLabel}: ${lesson.title}`}
          onClose={() => setShowAudioPlayer(false)}
        />
      )}

      {/* Section Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                : 'bg-[#18191C] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: TEACHING, CONCEPTS, WORKED EXAMPLES & COMMON MISTAKES */}
      {tab === 'teach' && (
        <div className="space-y-6">
          {/* Objectives & Beginner Intro */}
          <div
            className={`border rounded-2xl p-6 space-y-5 transition-colors ${
              speech.autoHighlight && speech.activeSectionId === 'section-intro'
                ? 'bg-[#202124] border-[#D6B15A]'
                : 'bg-[#18191C] border-[#303034]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl text-[#E8D19A] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#D6B15A]" />
                Beginner-Friendly Explanation
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <InlineListenButton
                  label="Listen to intro"
                  ariaLabel="Listen to beginner introduction and learning objectives"
                  active={speech.status === 'playing' && speech.activeSectionId === 'section-intro'}
                  disabled={!speech.isSupported}
                  onClick={() => {
                    if (speech.status === 'playing' && speech.activeSectionId === 'section-intro') {
                      speech.stop();
                    } else {
                      setShowAudioPlayer(true);
                      speech.speakSection('section-intro');
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowUrdu((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    showUrdu
                      ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#E8D19A]'
                      : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                  }`}
                >
                  {showUrdu ? 'Hide Urdu Clarification' : 'Show Urdu Clarification'}
                </button>
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#F2EBDD] leading-7">{lesson.beginnerIntro}</p>

            {showUrdu && (
              <div
                dir="rtl"
                className="bg-[#111214] border border-[#303034] rounded-xl p-4 text-sm text-[#E8D19A] leading-8 font-sans"
              >
                {lesson.urduIntroNote}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#303034]">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A7A29A]">
                  Learning Objectives
                </h3>
                <ul className="space-y-1.5 text-xs text-[#F2EBDD] leading-relaxed">
                  {lesson.objectives.map((o, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#43A779] shrink-0 mt-0.5" />
                      <span>{o}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A7A29A]">
                  What You Will Master
                </h3>
                <ul className="space-y-1.5 text-xs text-[#A7A29A] leading-relaxed">
                  {lesson.whatYouWillLearn.map((w, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-[#D6B15A]">•</span>
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Structured Concept Blocks */}
          {lesson.concepts.map((concept, idx) => {
            const secId = `section-concept-${idx}`;
            const isSpeakingThis = speech.status === 'playing' && speech.activeSectionId === secId;
            return (
            <div
              key={idx}
              className={`border rounded-2xl p-6 space-y-4 transition-colors ${
                speech.autoHighlight && speech.activeSectionId === secId
                  ? 'bg-[#202124] border-[#D6B15A]'
                  : 'bg-[#18191C] border-[#303034]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h3 className="font-display text-xl text-[#F2EBDD]">{concept.heading}</h3>
                <InlineListenButton
                  label="Listen to section"
                  ariaLabel={`Listen to concept section: ${concept.heading}`}
                  active={isSpeakingThis}
                  disabled={!speech.isSupported}
                  onClick={() => {
                    if (isSpeakingThis) {
                      speech.stop();
                    } else {
                      setShowAudioPlayer(true);
                      speech.speakSection(secId);
                    }
                  }}
                />
              </div>
              <p className="text-sm text-[#A7A29A] leading-relaxed">{concept.explanation}</p>

              {concept.formula && (
                <div className="bg-[#111214] border border-[#303034] rounded-xl px-4 py-3 font-mono text-xs sm:text-sm text-[#E8D19A]">
                  {concept.formula}
                </div>
              )}

              {concept.rules && (
                <ul className="space-y-2 text-sm text-[#F2EBDD]">
                  {concept.rules.map((r, rIdx) => (
                    <li key={rIdx} className="flex items-start gap-2.5">
                      <span className="font-mono text-xs text-[#D6B15A] mt-0.5">0{rIdx + 1}.</span>
                      <span className="leading-relaxed">{r}</span>
                    </li>
                  ))}
                </ul>
              )}

              {concept.comparisonTable && (
                <div className="overflow-x-auto rounded-xl border border-[#303034]">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#111214] border-b border-[#303034] text-[#E8D19A]">
                        {concept.comparisonTable.headers.map((h, hi) => (
                          <th key={hi} className="py-3 px-4 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#303034]/70">
                      {concept.comparisonTable.rows.map((row, ri) => (
                        <tr key={ri} className="bg-[#18191C]">
                          {row.map((cell, ci) => (
                            <td key={ci} className={`py-3 px-4 align-top leading-relaxed ${ci === 0 ? 'font-medium text-[#F2EBDD]' : 'text-[#A7A29A]'}`}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {concept.examples && (
                <div className="space-y-2.5">
                  {concept.examples.map((ex, ei) => (
                    <div key={ei} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1.5 text-sm">
                      <p className="text-[#43A779] font-medium">✓ {ex.sentence}</p>
                      {ex.incorrect && <p className="text-[#CF6666] text-xs line-through">✗ {ex.incorrect}</p>}
                      <p className="text-xs text-[#A7A29A]">{ex.note}</p>
                    </div>
                  ))}
                </div>
              )}

              {concept.examTrap && (
                <div className="bg-[#D69B44]/10 border border-[#D69B44]/35 rounded-xl p-4 text-xs text-[#E8D19A] leading-relaxed">
                  <strong className="uppercase tracking-wider mr-1.5">Exam Trap:</strong>
                  {concept.examTrap}
                </div>
              )}
            </div>
            );
          })}

          {/* Dedicated Video Learning Section — CA Strategic Study YouTube Integration */}
          <VideoLearningSection
            lessonId={lesson.id}
            lessonTitle={`${lesson.numberLabel}: ${lesson.title}`}
            onOpenVideoLibrary={onOpenVideoLibrary}
          />

          {/* Worked Examples */}
          <div
            className={`border rounded-2xl p-6 space-y-4 transition-colors ${
              speech.autoHighlight && speech.activeSectionId === 'section-worked-examples'
                ? 'bg-[#202124] border-[#D6B15A]'
                : 'bg-[#18191C] border-[#303034]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-xl text-[#E8D19A]">Worked Exam Examples</h3>
              <InlineListenButton
                label="Listen to examples"
                ariaLabel="Listen to worked exam examples"
                active={speech.status === 'playing' && speech.activeSectionId === 'section-worked-examples'}
                disabled={!speech.isSupported}
                onClick={() => {
                  if (speech.status === 'playing' && speech.activeSectionId === 'section-worked-examples') {
                    speech.stop();
                  } else {
                    setShowAudioPlayer(true);
                    speech.speakSection('section-worked-examples');
                  }
                }}
              />
            </div>
            <div className="grid grid-cols-1 gap-4">
              {lesson.workedExamples.map((we, idx) => (
                <div key={we.id} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5">
                  <p className="text-xs font-mono text-[#D6B15A]">Worked Example {idx + 1} · {we.ruleTested}</p>
                  <p className="text-sm font-medium text-[#F2EBDD] leading-relaxed">{we.question}</p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {we.options.map((opt, oi) => (
                      <span
                        key={oi}
                        className={`px-3 py-1 rounded-lg border ${
                          oi === we.correctIndex
                            ? 'bg-[#43A779]/15 border-[#43A779]/50 text-[#43A779] font-semibold'
                            : 'bg-[#18191C] border-[#303034] text-[#A7A29A]'
                        }`}
                      >
                        {String.fromCharCode(65 + oi)}. {opt}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-[#F2EBDD] leading-relaxed">
                    <strong className="text-[#43A779]">Why correct:</strong> {we.reason}
                  </p>
                  <p className="text-xs text-[#A7A29A] leading-relaxed">
                    <strong>Distractors:</strong> {we.wrongAnalysis} · <strong className="text-[#E8D19A]">Recognition tip:</strong> {we.recognitionTip}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Common Mistakes */}
          <div
            className={`border rounded-2xl p-6 space-y-4 transition-colors ${
              speech.autoHighlight && speech.activeSectionId === 'section-common-mistakes'
                ? 'bg-[#202124] border-[#D6B15A]'
                : 'bg-[#18191C] border-[#303034]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-xl text-[#F2EBDD]">5 Common Student Mistakes to Eliminate</h3>
              <InlineListenButton
                label="Listen to mistakes"
                ariaLabel="Listen to common student mistakes"
                active={speech.status === 'playing' && speech.activeSectionId === 'section-common-mistakes'}
                disabled={!speech.isSupported}
                onClick={() => {
                  if (speech.status === 'playing' && speech.activeSectionId === 'section-common-mistakes') {
                    speech.stop();
                  } else {
                    setShowAudioPlayer(true);
                    speech.speakSection('section-common-mistakes');
                  }
                }}
              />
            </div>
            <div className="space-y-2.5">
              {lesson.commonMistakes.map((cm, idx) => (
                <div key={idx} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1.5 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm">
                    <span className="text-[#CF6666] line-through">{cm.incorrect}</span>
                    <span className="text-[#A7A29A] hidden sm:inline">→</span>
                    <span className="text-[#43A779] font-medium">{cm.correct}</span>
                  </div>
                  <p className="text-[#A7A29A]">{cm.why} <span className="text-[#E8D19A]">Tip: {cm.tip}</span></p>
                </div>
              ))}
            </div>
          </div>

          {lesson.id >= 13 && lesson.id <= 17 && onOpenVocabulary && (
            <div className="bg-[#18191C] border border-[#D6B15A]/40 rounded-2xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A] inline-flex items-center gap-1.5">
                    <BookMarked className="w-3.5 h-3.5" />
                    Module 3 Companion · Vocabulary Library ({VOCABULARY_ENTRIES.length.toLocaleString()} Words)
                  </p>
                  <h3 className="font-display text-xl text-[#F2EBDD] mt-1">
                    {lesson.id === 13 && 'Apply Core Foundations & Definition Matching'}
                    {lesson.id === 14 && 'Practise Synonyms & Antonyms Across Contexts'}
                    {lesson.id === 15 && 'Master Contextual Usage & Reading Vocabulary'}
                    {lesson.id === 16 && 'Drill Collocations, Word Pairs & Phrasal Verbs'}
                    {lesson.id === 17 && 'Connect Word Families & Formal Register'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenVocabulary({ tab: 'browse' })}
                  className="text-xs font-semibold text-[#D6B15A] hover:underline shrink-0 cursor-pointer"
                >
                  Open Full Library →
                </button>
              </div>

              <p className="text-xs text-[#A7A29A] leading-relaxed">
                Launch targeted offline vocabulary drills synced with your spaced repetition schedule and this lecture&apos;s exact ICAP ECS task focus.
              </p>

              <div className="flex flex-wrap gap-2.5">
                {lesson.id === 13 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({ tab: 'practice', practiceFormat: 'word-to-definition' })
                      }
                      className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer"
                    >
                      Word-to-Definition Drill
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({ tab: 'practice', practiceFormat: 'definition-to-word' })
                      }
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer"
                    >
                      Definition-to-Word Drill
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenVocabulary({ tab: 'browse', category: 'academic' })}
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                    >
                      Browse Academic Vocabulary
                    </button>
                  </>
                )}
                {lesson.id === 14 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({ tab: 'practice', practiceFormat: 'synonym-matching' })
                      }
                      className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer"
                    >
                      Synonym Matching Drill
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({ tab: 'practice', practiceFormat: 'antonym-matching' })
                      }
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer"
                    >
                      Antonym Matching Drill
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenVocabulary({ tab: 'browse', category: 'general' })}
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                    >
                      Browse General English
                    </button>
                  </>
                )}
                {lesson.id === 15 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({ tab: 'practice', practiceFormat: 'contextual-usage' })
                      }
                      className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer"
                    >
                      Contextual Usage Drill
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenVocabulary({ tab: 'browse', category: 'reading' })}
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer"
                    >
                      Browse Reading Vocabulary
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenVocabulary({ tab: 'browse', category: 'communication' })}
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                    >
                      Communication &amp; Tone Words
                    </button>
                  </>
                )}
                {lesson.id === 16 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({ tab: 'practice', practiceFormat: 'collocations' })
                      }
                      className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer"
                    >
                      Collocations Drill
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({
                          tab: 'practice',
                          practiceFormat: 'word-pairs',
                          category: 'word-pairs',
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer"
                    >
                      Word Pairs Drill
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({
                          tab: 'practice',
                          practiceFormat: 'phrasal-verbs',
                          category: 'phrasal-verbs',
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                    >
                      Phrasal Verbs Drill
                    </button>
                  </>
                )}
                {lesson.id === 17 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({ tab: 'practice', practiceFormat: 'word-family' })
                      }
                      className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer"
                    >
                      Word Family Drill
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenVocabulary({ tab: 'browse', category: 'writing' })}
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer"
                    >
                      Browse Formal Writing Words
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenVocabulary({ tab: 'practice', practiceFormat: 'mixed-ecs' })
                      }
                      className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                    >
                      Mixed ECS Review
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="bg-[#111214] border border-[#303034] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#A7A29A]">
              {progress?.readCompleted ? (
                <span className="inline-flex items-center gap-1.5 text-[#43A779] font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Study material marked reviewed
                </span>
              ) : (
                <span>
                  Once you have studied all concepts, worked examples, and mistakes above, mark this lecture reviewed.
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleMarkReadAndContinue}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer shrink-0"
            >
              <span>
                {progress?.readCompleted
                  ? lesson.isDiagnostic
                    ? 'Reviewed ✓ — Open Diagnostic'
                    : 'Reviewed ✓ — Guided Practice'
                  : lesson.isDiagnostic
                  ? 'Mark Study Material Reviewed & Start Diagnostic'
                  : 'Mark Study Material Reviewed & Continue'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* SPECIAL DIAGNOSTIC TAB FOR LESSON 02 */}
      {tab === 'diagnostic' && lesson.isDiagnostic && (
        <div className="space-y-5">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-2">
            <h2 className="font-display text-2xl text-[#E8D19A]">
              Placement Diagnostic Baseline (20 Questions)
            </h2>
            <p className="text-sm text-[#A7A29A]">
              Answer honestly without looking up rules. Your breakdown will immediately calibrate your Dashboard and Study Plan.
            </p>
          </div>

          {diagReport ? (
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#303034] pb-4">
                <div>
                  <p className="text-xs font-mono uppercase text-[#D6B15A]">Diagnostic Report Saved Locally</p>
                  <h3 className="font-display text-2xl text-[#F2EBDD] mt-1">
                    Objective Baseline: {diagReport.overallPercent}% ({getEngiPerformanceBand(diagReport.overallPercent)})
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const uid = getActiveStorageUid();
                      const scope = `lesson:${lesson.id}`;
                      const prevOrders = { ...loadOptionOrderHistory(scope, uid), ...diagOptionOrders };
                      const nextDiagOrders = buildOptionOrderMap(DIAGNOSTIC_QUESTIONS, {
                        previousOrders: prevOrders,
                      });
                      saveOptionOrderHistory(nextDiagOrders, scope, uid);
                      setDiagOptionOrders(nextDiagOrders);
                      setDiagAnswers({});
                      setDiagReport(null);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#F2EBDD] cursor-pointer"
                  >
                    Retake Diagnostic
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateLesson(diagReport.recommendedLessons[0] || 3)}
                    className="px-4 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
                  >
                    Start Priority Lesson {String(diagReport.recommendedLessons[0] || 3).padStart(2, '0')} →
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4">
                  <p className="text-xs text-[#A7A29A]">Grammar &amp; Register</p>
                  <p className="font-display text-2xl text-[#E8D19A] tabular-nums">{diagReport.grammarPercent}%</p>
                </div>
                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4">
                  <p className="text-xs text-[#A7A29A]">Core Vocabulary</p>
                  <p className="font-display text-2xl text-[#E8D19A] tabular-nums">{diagReport.vocabPercent}%</p>
                </div>
                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4">
                  <p className="text-xs text-[#A7A29A]">Reading Comprehension</p>
                  <p className="font-display text-2xl text-[#E8D19A] tabular-nums">{diagReport.readingPercent}%</p>
                </div>
                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4">
                  <p className="text-xs text-[#A7A29A]">Writing Sample (Self-Check)</p>
                  <p className="font-display text-2xl text-[#E8D19A] tabular-nums">
                    {diagReport.writingAssessed
                      ? diagReport.writingWordCount !== undefined
                        ? `${diagReport.writingWordCount} words`
                        : 'Recorded'
                      : 'Skipped'}
                  </p>
                  <p className="text-[11px] text-[#A7A29A] mt-0.5">
                    {diagReport.writingAssessed
                      ? `${
                          typeof diagReport.writingChecklistCompleted === 'number' &&
                          typeof diagReport.writingChecklistTotal === 'number'
                            ? `${diagReport.writingChecklistCompleted}/${diagReport.writingChecklistTotal} checks · `
                            : ''
                        }${diagReport.writingStatusLabel || 'Self-assessment only — not examiner graded'}`
                      : 'Optional sample skipped'}
                  </p>
                </div>
              </div>
              {diagReport.recommendedReasons.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#D6B15A]">
                    Mapped Revision Priorities Based on Your Answers
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {diagReport.recommendedReasons.map((rec) => (
                      <div
                        key={rec.lessonId}
                        className="bg-[#111214] border border-[#303034] rounded-xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-[#D6B15A]">
                            Lesson {String(rec.lessonId).padStart(2, '0')}
                          </p>
                          <p className="text-xs text-[#F2EBDD] mt-0.5">{rec.reason}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigateLesson(rec.lessonId)}
                          className="px-3 py-1.5 rounded-lg bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] shrink-0 cursor-pointer"
                        >
                          Open →
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {diagReport.weakTopics.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#D69B44]">
                    Priority Focus Topics Logged to Error Notebook
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {diagReport.weakTopics.map((wt) => (
                      <span key={wt} className="px-3 py-1.5 rounded-lg bg-[#111214] border border-[#303034] text-xs text-[#F2EBDD]">
                        {wt}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {DIAGNOSTIC_QUESTIONS.map((q, idx) => (
                <div key={q.id} className="bg-[#18191C] border border-[#303034] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#A7A29A]">
                    <span className="font-mono text-[#D6B15A]">Q{idx + 1}/20 · {q.topic}</span>
                    <span className="uppercase">{q.skill}</span>
                  </div>
                  <p className="text-sm text-[#F2EBDD] leading-relaxed">{q.prompt}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {getDisplayedOptions(q, diagOptionOrders[q.id]).map((opt) => (
                      <button
                        key={`${q.id}-${opt.originalIndex}`}
                        type="button"
                        onClick={() =>
                          setDiagAnswers((prev) => ({
                            ...prev,
                            [q.id]: toOriginalOptionIndex(
                              diagOptionOrders[q.id],
                              opt.displayedIndex,
                              q.options.length
                            ),
                          }))
                        }
                        className={`p-3 rounded-lg border text-left text-xs font-medium cursor-pointer ${
                          diagAnswers[q.id] === opt.originalIndex
                            ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                            : 'bg-[#111214] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]'
                        }`}
                      >
                        {opt.letter}. {opt.text}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              {/* Practical Diagnostic Writing Sample (Optional, Honest Self-Check) */}
              <div className="bg-[#18191C] border border-[#303034] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono text-[#D6B15A]">
                      PRACTICAL WRITING BASELINE (OPTIONAL · PART 2 FORMAT)
                    </p>
                    <h3 className="text-sm font-semibold text-[#F2EBDD] mt-0.5">
                      Write 20–30 words explaining why you are preparing for the ICAP ECS assessment and one skill you want to improve.
                    </h3>
                  </div>
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      checkWordLimit(diagWritingText, 20, 30).status === 'within_limit'
                        ? 'text-[#43A779]'
                        : 'text-[#A7A29A]'
                    }`}
                  >
                    {countWords(diagWritingText)} / 20–30w
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={diagWritingText}
                  onChange={(e) => setDiagWritingText(e.target.value)}
                  placeholder="Optional: draft 20–30 words here if you want a starting writing record saved..."
                  className="w-full bg-[#111214] border border-[#303034] rounded-xl p-3.5 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                />
                {countWords(diagWritingText) >= 10 && (
                  <div className="bg-[#111214] border border-[#303034] rounded-xl p-3.5 space-y-2 text-xs">
                    <p className="font-semibold text-[#E8D19A]">
                      Quick Manual Self-Check (Word-limit + Proofreading Only — NOT AI Grading)
                    </p>
                    <div className="space-y-1.5">
                      {getChecklistForPart(2).map((item) => (
                        <label key={item.id} className="flex items-start gap-2 cursor-pointer text-[#F2EBDD]">
                          <input
                            type="checkbox"
                            checked={Boolean(diagWritingChecklist[item.id])}
                            onChange={(e) =>
                              setDiagWritingChecklist((prev) => ({ ...prev, [item.id]: e.target.checked }))
                            }
                            className="mt-0.5 accent-[#D6B15A]"
                          />
                          <span>
                            <strong className="text-[#E8D19A]">{item.criterion}:</strong> {item.question}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleDiagnosticSubmit}
                className="w-full py-3.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
              >
                Submit Diagnostic &amp; Generate Baseline Report ({Object.keys(diagAnswers).length}/20 MCQs answered)
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GUIDED PRACTICE WITH HINTS & EXPLAIN MY MISTAKE */}
      {tab === 'guided' && (
        <div className="space-y-4">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl text-[#E8D19A]">Guided Practice (Instant Feedback & Hints)</h2>
              <p className="text-xs text-[#A7A29A]">
                Click an option for immediate teaching feedback. Incorrect items are automatically logged to your Error Notebook.
              </p>
            </div>
            <span className="font-mono text-xs text-[#E8D19A] tabular-nums">
              {Object.keys(guidedAnswers).length}/{lesson.guidedPractice.length} attempted
            </span>
          </div>

          {lesson.guidedPractice.map((q, idx) => {
            const picked = guidedAnswers[q.id];
            const answered = picked !== undefined;
            const correct = answered && picked === q.correctIndex;
            return (
              <div key={q.id} className="bg-[#18191C] border border-[#303034] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[#D6B15A]">
                    Guided {idx + 1} · {q.topic}
                  </span>
                  {q.hint && (
                    <button
                      type="button"
                      onClick={() => setShowHintIds((p) => ({ ...p, [q.id]: !p[q.id] }))}
                      className="inline-flex items-center gap-1 text-xs text-[#A7A29A] hover:text-[#E8D19A] cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      {showHintIds[q.id] ? 'Hide Hint' : 'Hint'}
                    </button>
                  )}
                </div>

                <p className="text-sm text-[#F2EBDD] leading-relaxed">{q.prompt}</p>

                {showHintIds[q.id] && q.hint && (
                  <p className="text-xs text-[#E8D19A] bg-[#111214] border border-[#303034] rounded-lg p-3">
                    Hint: {q.hint}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {getDisplayedOptions(q, guidedOptionOrders[q.id]).map((opt) => {
                    let cls = 'bg-[#111214] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]';
                    if (answered) {
                      if (opt.originalIndex === q.correctIndex) cls = 'bg-[#43A779]/15 border-[#43A779] text-[#43A779] font-semibold';
                      else if (opt.originalIndex === picked) cls = 'bg-[#CF6666]/15 border-[#CF6666] text-[#CF6666]';
                    }
                    return (
                      <button
                        key={`${q.id}-${opt.originalIndex}`}
                        type="button"
                        onClick={() =>
                          handleGuidedSelect(
                            q,
                            toOriginalOptionIndex(
                              guidedOptionOrders[q.id],
                              opt.displayedIndex,
                              q.options.length
                            )
                          )
                        }
                        className={`p-3 rounded-lg border text-left text-xs sm:text-sm transition-colors cursor-pointer ${cls}`}
                      >
                        <span className="font-mono mr-1.5 opacity-75">{opt.letter}.</span>
                        {opt.text}
                      </button>
                    );
                  })}
                </div>

                {answered && (
                  <div className="bg-[#111214] border border-[#303034] rounded-xl p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${correct ? 'text-[#43A779]' : 'text-[#CF6666]'}`}>
                        {correct ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        {correct
                          ? 'Correct!'
                          : `Incorrect — Correct answer: ${formatAnswerWithRandomizedLetter(q, guidedOptionOrders[q.id], q.correctIndex)}`}
                      </span>
                      {!correct && (
                        <button
                          type="button"
                          onClick={() => toggleExplanationBreakdown(`guided-${q.id}`)}
                          className="inline-flex items-center gap-1 text-[#D6B15A] hover:underline cursor-pointer"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          {openExplainIds[`guided-${q.id}`]
                            ? 'Hide Rule Breakdown'
                            : 'Rule & Mistake Breakdown'}
                        </button>
                      )}
                    </div>
                    <p className="text-[#A7A29A] leading-relaxed">{q.explanation}</p>
                    {!correct && openExplainIds[`guided-${q.id}`] && (
                      <div className="pt-2">
                        <StaticExplanationCard
                          questionId={q.id}
                          questionText={q.prompt}
                          studentAnswer={q.options[picked]}
                          correctAnswer={q.options[q.correctIndex]}
                          storedExplanation={q.explanation}
                          ruleTested={q.ruleTested}
                          topic={q.topic}
                          skill={q.skill}
                          lessonId={lesson.id}
                          showUrduByDefault={showUrdu}
                          onOpenLesson={onNavigateLesson}
                          onOpenKnowledgeBase={(topicQuery) => onOpenKnowledgeBase(topicQuery)}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setTab('independent')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
            >
              <span>Continue to Independent Practice</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: INDEPENDENT PRACTICE */}
      {tab === 'independent' && (
        <div className="space-y-4">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl text-[#E8D19A]">Independent Practice (No Hints)</h2>
              <p className="text-xs text-[#A7A29A]">
                Complete all {lesson.independentPractice.length} items on your own, then check your answers together.
              </p>
            </div>
            {indepSubmitted && (
              <span className="font-mono text-sm text-[#E8D19A] font-semibold tabular-nums">
                Score: {gradeMCQSet(lesson.independentPractice, indepAnswers).accuracyPercent}%
              </span>
            )}
          </div>

          {lesson.independentPractice.map((q, idx) => {
            const picked = indepAnswers[q.id];
            return (
              <div key={q.id} className="bg-[#18191C] border border-[#303034] rounded-xl p-5 space-y-3">
                <p className="text-xs font-mono text-[#D6B15A]">Item {idx + 1} · {q.ruleTested}</p>
                <p className="text-sm text-[#F2EBDD] leading-relaxed">{q.prompt}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {getDisplayedOptions(q, indepOptionOrders[q.id]).map((opt) => {
                    let cls = 'bg-[#111214] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]';
                    if (indepSubmitted) {
                      if (opt.originalIndex === q.correctIndex) cls = 'bg-[#43A779]/15 border-[#43A779] text-[#43A779] font-semibold';
                      else if (opt.originalIndex === picked) cls = 'bg-[#CF6666]/15 border-[#CF6666] text-[#CF6666]';
                    } else if (opt.originalIndex === picked) {
                      cls = 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A] font-semibold';
                    }
                    return (
                      <button
                        key={`${q.id}-${opt.originalIndex}`}
                        type="button"
                        disabled={indepSubmitted}
                        onClick={() =>
                          setIndepAnswers((p) => ({
                            ...p,
                            [q.id]: toOriginalOptionIndex(
                              indepOptionOrders[q.id],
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
                {indepSubmitted && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <p className="text-[#A7A29A]">{q.explanation}</p>
                      {picked !== q.correctIndex && (
                        <button
                          type="button"
                          onClick={() => toggleExplanationBreakdown(`indep-${q.id}`)}
                          className="inline-flex items-center gap-1 text-[#D6B15A] hover:underline cursor-pointer shrink-0"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          {openExplainIds[`indep-${q.id}`]
                            ? 'Hide Rule Breakdown'
                            : 'Rule & Mistake Breakdown'}
                        </button>
                      )}
                    </div>
                    {picked !== q.correctIndex && openExplainIds[`indep-${q.id}`] && (
                      <StaticExplanationCard
                        questionId={q.id}
                        questionText={q.prompt}
                        studentAnswer={picked !== undefined ? q.options[picked] : 'Unanswered'}
                        correctAnswer={q.options[q.correctIndex]}
                        storedExplanation={q.explanation}
                        ruleTested={q.ruleTested}
                        topic={q.topic}
                        skill={q.skill}
                        lessonId={lesson.id}
                        showUrduByDefault={showUrdu}
                        onOpenLesson={onNavigateLesson}
                        onOpenKnowledgeBase={(topicQuery) => onOpenKnowledgeBase(topicQuery)}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3">
            {!indepSubmitted ? (
              <button
                type="button"
                onClick={handleIndependentSubmit}
                className="px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
              >
                Check Independent Practice
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const uid = getActiveStorageUid();
                  const scope = `lesson:${lesson.id}`;
                  const prevOrders = { ...loadOptionOrderHistory(scope, uid), ...indepOptionOrders };
                  const nextIndepOrders = buildOptionOrderMap(lesson.independentPractice, {
                    previousOrders: prevOrders,
                  });
                  saveOptionOrderHistory(nextIndepOrders, scope, uid);
                  setIndepOptionOrders(nextIndepOrders);
                  setIndepAnswers({});
                  setIndepSubmitted(false);
                }}
                className="px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] text-xs text-[#F2EBDD] cursor-pointer"
              >
                Retry Set
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('quiz')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#202124] border border-[#D6B15A] text-[#E8D19A] font-semibold text-sm cursor-pointer"
            >
              <span>Take Lesson Mastery Quiz</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: LESSON ASSESSMENT QUIZ */}
      {tab === 'quiz' && (
        <div className="space-y-4">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl text-[#E8D19A]">Lesson Assessment Quiz</h2>
              <p className="text-xs text-[#A7A29A]">
                Achieve {masteryThreshold}% or higher to mark {lesson.numberLabel} as Mastered (configurable in Profile).
              </p>
            </div>
            {quizResult && (
              <div className="text-right">
                <p className={`text-lg font-display font-semibold tabular-nums ${quizResult.accuracy >= masteryThreshold ? 'text-[#43A779]' : 'text-[#D69B44]'}`}>
                  {quizResult.correct}/{quizResult.total} ({quizResult.accuracy}%)
                </p>
                <p className="text-xs text-[#A7A29A]">
                  {quizResult.accuracy >= masteryThreshold
                    ? 'Mastery achieved!'
                    : 'Review missed rules and retry to reach mastery.'}
                </p>
              </div>
            )}
          </div>

          {lesson.assessmentQuiz.map((q, idx) => {
            const picked = quizAnswers[q.id];
            return (
              <div key={q.id} className="bg-[#18191C] border border-[#303034] rounded-xl p-5 space-y-3">
                <p className="text-xs font-mono text-[#D6B15A]">Quiz Q{idx + 1}</p>
                <p className="text-sm text-[#F2EBDD] leading-relaxed">{q.prompt}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {getDisplayedOptions(q, quizOptionOrders[q.id]).map((opt) => {
                    let cls = 'bg-[#111214] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]';
                    if (quizSubmitted) {
                      if (opt.originalIndex === q.correctIndex) cls = 'bg-[#43A779]/15 border-[#43A779] text-[#43A779] font-semibold';
                      else if (opt.originalIndex === picked) cls = 'bg-[#CF6666]/15 border-[#CF6666] text-[#CF6666]';
                    } else if (opt.originalIndex === picked) {
                      cls = 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A] font-semibold';
                    }
                    return (
                      <button
                        key={`${q.id}-${opt.originalIndex}`}
                        type="button"
                        disabled={quizSubmitted}
                        onClick={() =>
                          setQuizAnswers((p) => ({
                            ...p,
                            [q.id]: toOriginalOptionIndex(
                              quizOptionOrders[q.id],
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
                {quizSubmitted && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <p className="text-[#A7A29A]">{q.explanation}</p>
                      {picked !== q.correctIndex && (
                        <button
                          type="button"
                          onClick={() => toggleExplanationBreakdown(`quiz-${q.id}`)}
                          className="inline-flex items-center gap-1 text-[#D6B15A] hover:underline cursor-pointer shrink-0"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          {openExplainIds[`quiz-${q.id}`]
                            ? 'Hide Rule Breakdown'
                            : 'Rule & Mistake Breakdown'}
                        </button>
                      )}
                    </div>
                    {picked !== q.correctIndex && openExplainIds[`quiz-${q.id}`] && (
                      <StaticExplanationCard
                        questionId={q.id}
                        questionText={q.prompt}
                        studentAnswer={picked !== undefined ? q.options[picked] : 'Unanswered'}
                        correctAnswer={q.options[q.correctIndex]}
                        storedExplanation={q.explanation}
                        ruleTested={q.ruleTested}
                        topic={q.topic}
                        skill={q.skill}
                        lessonId={lesson.id}
                        showUrduByDefault={showUrdu}
                        onOpenLesson={onNavigateLesson}
                        onOpenKnowledgeBase={(topicQuery) => onOpenKnowledgeBase(topicQuery)}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3">
            {!quizSubmitted ? (
              <button
                type="button"
                onClick={handleQuizSubmit}
                className="px-6 py-3 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
              >
                Submit Assessment Quiz
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const uid = getActiveStorageUid();
                  const scope = `lesson:${lesson.id}`;
                  const prevOrders = { ...loadOptionOrderHistory(scope, uid), ...quizOptionOrders };
                  const nextQuizOrders = buildOptionOrderMap(lesson.assessmentQuiz, {
                    previousOrders: prevOrders,
                  });
                  saveOptionOrderHistory(nextQuizOrders, scope, uid);
                  setQuizOptionOrders(nextQuizOrders);
                  setQuizAnswers({});
                  setQuizSubmitted(false);
                  setQuizResult(null);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#202124] border border-[#303034] text-sm text-[#F2EBDD] cursor-pointer"
              >
                Retake Assessment
              </button>
            )}
            {lesson.id < 34 && (
              <button
                type="button"
                onClick={() => onNavigateLesson(lesson.id + 1)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-sm text-[#E8D19A] cursor-pointer"
              >
                <span>Next Lecture (Lesson {String(lesson.id + 1).padStart(2, '0')})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: INTERACTIVE READING / WRITING LAB */}
      {tab === 'lab' && hasLab && (
        <div className="space-y-6">
          {labHasReadingPart1 && (
            <ReadingPart1Widget items={READING_PART1_BANK} lessonId={lesson.id} />
          )}
          {labReadingPart2.map((task) => (
            <SentenceOrderWidget key={task.id} task={task} mode="practice" />
          ))}
          {labReadingPart3.map((task) => (
            <OpinionMatchWidget key={task.id} task={task} mode="practice" />
          ))}
          {labReadingPart4.map((task) => (
            <LongTextMatchWidget key={task.id} task={task} mode="practice" />
          ))}

          {labWritingPart1.map((set) => {
            const p1Values = labPart1Inputs[set.id] || set.messages.map(() => '');
            const combinedText = set.messages
              .map((m, i) => `${i + 1}. ${m.prompt}\nAnswer: ${p1Values[i] || ''}`)
              .join('\n');
            const taskKey = `p1-${set.id}`;
            return (
              <div key={set.id} className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-mono text-[#D6B15A]">
                    Writing Part 1 · 5 Short Replies (1–5 words each)
                  </p>
                  {onOpenWritingWorkshop && (
                    <button
                      type="button"
                      onClick={() => onOpenWritingWorkshop()}
                      className="text-xs text-[#E8D19A] hover:underline cursor-pointer"
                    >
                      Open Full Writing Workshop →
                    </button>
                  )}
                </div>
                <p className="text-sm text-[#F2EBDD]">{set.context}</p>
                <div className="space-y-3">
                  {set.messages.map((m, i) => {
                    const val = p1Values[i] || '';
                    const wc = countWords(val);
                    return (
                      <div key={i} className="bg-[#111214] border border-[#303034] rounded-xl p-3.5 text-xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[#F2EBDD] font-medium">
                            {i + 1}. {m.prompt}
                          </label>
                          <span
                            className={`font-mono tabular-nums ${
                              wc >= 1 && wc <= 5
                                ? 'text-[#43A779]'
                                : wc > 5
                                ? 'text-[#CF6666]'
                                : 'text-[#A7A29A]'
                            }`}
                          >
                            {wc} / 1–5w
                          </span>
                        </div>
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => {
                            const next = [...p1Values];
                            next[i] = e.target.value;
                            setLabPart1Inputs((prev) => ({ ...prev, [set.id]: next }));
                          }}
                          placeholder="Type concise 1–5 word reply..."
                          className="w-full bg-[#18191C] border border-[#303034] rounded-lg px-3 py-2 text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                        />
                        <p className="text-[#A7A29A]">
                          Example models: <span className="text-[#43A779]">{m.acceptableExamples.join(' / ')}</span> · {m.note}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={p1Values.every((v) => !v.trim())}
                    onClick={() =>
                      saveLabDraft(taskKey, 'part_1_lab', `Writing Part 1 (${lesson.numberLabel})`, combinedText)
                    }
                    className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] disabled:opacity-40 cursor-pointer"
                  >
                    Save Replies Locally
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLabOpenChecklistIds((prev) => ({ ...prev, [taskKey]: !prev[taskKey] }))
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    {labOpenChecklistIds[taskKey] ? 'Hide Self-Check' : 'Self-Assessment Checklist'}
                  </button>
                </div>
                {labSavedMsgMap[taskKey] && (
                  <p className="text-xs text-[#43A779]">{labSavedMsgMap[taskKey]}</p>
                )}
                {labOpenChecklistIds[taskKey] && (() => {
                  const checkedMap = labChecklistMap[taskKey] || {};
                  const summary = computeChecklistCompletion(checkedMap, 1);
                  return (
                    <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#E8D19A]">
                          Manual Self-Assessment — NOT AI grading ({summary.completed}/{summary.total})
                        </span>
                        <span className="font-mono text-[#D6B15A]">{summary.percent}% checked</span>
                      </div>
                      <div className="space-y-2">
                        {getChecklistForPart(1).map((item) => (
                          <label key={item.id} className="flex items-start gap-2.5 cursor-pointer text-[#F2EBDD]">
                            <input
                              type="checkbox"
                              checked={Boolean(checkedMap[item.id])}
                              onChange={() => toggleLabChecklistItem(taskKey, item.id)}
                              className="mt-0.5 accent-[#D6B15A]"
                            />
                            <span>
                              <strong className="text-[#E8D19A]">{item.criterion}:</strong>{' '}
                              <span className="text-[#A7A29A]">{item.question}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}

          {labWritingPrompts.map((wp) => {
            const isPart3Multi = wp.part === 3 && Boolean(wp.subQuestions && wp.subQuestions.length > 0);
            const p3Answers = labPart3Inputs[wp.id] || ['', '', ''];
            const draft = isPart3Multi
              ? p3Answers.map((ans, idx) => `${idx + 1}) ${ans}`).join('\n\n')
              : labPromptDrafts[wp.id] || '';
            const hasContent = isPart3Multi ? p3Answers.some((v) => v.trim().length > 0) : Boolean(draft.trim());
            const limit = checkWordLimit(draft, wp.minWords, wp.maxWords);
            const taskKey = `wp-${wp.id}`;
            return (
              <div key={wp.id} className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[#D6B15A]">
                    Writing Part {wp.part} · {isPart3Multi ? '3 × 30–40 words each' : `${wp.minWords}–${wp.maxWords} words`} · {wp.register}
                  </span>
                  {onOpenWritingWorkshop && (
                    <button
                      type="button"
                      onClick={() => onOpenWritingWorkshop(wp.id)}
                      className="text-xs text-[#E8D19A] hover:underline cursor-pointer"
                    >
                      Open in Writing Workshop →
                    </button>
                  )}
                </div>
                <h4 className="font-display text-lg text-[#F2EBDD]">{wp.title}</h4>
                <p className="text-xs text-[#A7A29A]">{wp.context}</p>
                <p className="text-sm text-[#F2EBDD] leading-relaxed">{wp.instruction}</p>
                {wp.subQuestions && !isPart3Multi && (
                  <ul className="space-y-1.5 text-xs text-[#E8D19A] bg-[#111214] border border-[#303034] rounded-xl p-4">
                    {wp.subQuestions.map((sq, si) => (
                      <li key={si}>{si + 1}. {sq}</li>
                    ))}
                  </ul>
                )}

                {isPart3Multi && wp.subQuestions ? (
                  <div className="space-y-3">
                    {wp.subQuestions.map((sq, si) => {
                      const val = p3Answers[si] || '';
                      const qLimit = checkWordLimit(val, 30, 40);
                      return (
                        <div key={si} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-[#E8D19A]">Question {si + 1} · {sq}</span>
                            <span
                              className={`font-mono tabular-nums shrink-0 ${
                                qLimit.status === 'within_limit'
                                  ? 'text-[#43A779]'
                                  : qLimit.status === 'empty'
                                  ? 'text-[#A7A29A]'
                                  : 'text-[#D69B44]'
                              }`}
                            >
                              {qLimit.count} / 30–40w
                            </span>
                          </div>
                          <textarea
                            rows={3}
                            value={val}
                            onChange={(e) => {
                              const next = [...p3Answers] as [string, string, string];
                              next[si] = e.target.value;
                              setLabPart3Inputs((prev) => ({ ...prev, [wp.id]: next }));
                            }}
                            placeholder={`Write 30–40 words answering Question ${si + 1}...`}
                            className="w-full bg-[#18191C] border border-[#303034] rounded-xl p-3 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                          />
                        </div>
                      );
                    })}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={!hasContent}
                        onClick={() =>
                          saveLabDraft(taskKey, `part_${wp.part}_lab`, wp.title, draft)
                        }
                        className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] disabled:opacity-40 cursor-pointer"
                      >
                        Save Part 3 Replies Locally
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLabOpenChecklistIds((prev) => ({ ...prev, [taskKey]: !prev[taskKey] }))
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        {labOpenChecklistIds[taskKey] ? 'Hide Self-Check' : 'Self-Assessment Checklist'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#E8D19A]">Your Interactive Draft</span>
                      <span
                        className={`font-mono tabular-nums ${
                          limit.status === 'within_limit'
                            ? 'text-[#43A779]'
                            : limit.status === 'empty'
                            ? 'text-[#A7A29A]'
                            : 'text-[#D69B44]'
                        }`}
                      >
                        {limit.count} / {wp.minWords}–{wp.maxWords} words
                      </span>
                    </div>
                    <textarea
                      rows={wp.part === 4 ? 7 : 4}
                      value={draft}
                      onChange={(e) => setLabPromptDrafts((prev) => ({ ...prev, [wp.id]: e.target.value }))}
                      placeholder={`Write your ${wp.minWords}–${wp.maxWords} word response here...`}
                      className="w-full bg-[#111214] border border-[#303034] rounded-xl p-4 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={!hasContent}
                        onClick={() =>
                          saveLabDraft(taskKey, `part_${wp.part}_lab`, wp.title, draft)
                        }
                        className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] disabled:opacity-40 cursor-pointer"
                      >
                        Save Writing Draft Locally
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLabOpenChecklistIds((prev) => ({ ...prev, [taskKey]: !prev[taskKey] }))
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        {labOpenChecklistIds[taskKey] ? 'Hide Self-Check' : 'Self-Assessment Checklist'}
                      </button>
                    </div>
                  </div>
                )}

                {labSavedMsgMap[taskKey] && (
                  <p className="text-xs text-[#43A779]">{labSavedMsgMap[taskKey]}</p>
                )}
                {labOpenChecklistIds[taskKey] && (() => {
                  const checkedMap = labChecklistMap[taskKey] || {};
                  const summary = computeChecklistCompletion(checkedMap, wp.part);
                  return (
                    <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#E8D19A]">
                          Manual Self-Assessment — NOT AI grading ({summary.completed}/{summary.total})
                        </span>
                        <span className="font-mono text-[#D6B15A]">{summary.percent}% checked</span>
                      </div>
                      <div className="space-y-2">
                        {getChecklistForPart(wp.part).map((item) => (
                          <label key={item.id} className="flex items-start gap-2.5 cursor-pointer text-[#F2EBDD]">
                            <input
                              type="checkbox"
                              checked={Boolean(checkedMap[item.id])}
                              onChange={() => toggleLabChecklistItem(taskKey, item.id)}
                              className="mt-0.5 accent-[#D6B15A]"
                            />
                            <span>
                              <strong className="text-[#E8D19A]">{item.criterion}:</strong>{' '}
                              <span className="text-[#A7A29A]">{item.question}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2 text-xs">
                  <p className="font-semibold text-[#43A779]">Strong Practice Model (Compare After Drafting)</p>
                  <p className="text-[#F2EBDD] whitespace-pre-wrap leading-relaxed">{wp.modelStrong}</p>
                  <p className="text-[#A7A29A] pt-1 border-t border-[#303034]/60">{wp.modelNotes}</p>
                </div>
              </div>
            );
          })}

          {labPairedEmails.map((pair) => {
            const pairDraft = labPairedDrafts[pair.id] || { informal: '', formal: '' };
            const infLimit = checkWordLimit(pairDraft.informal, 40, 50);
            const frmLimit = checkWordLimit(pairDraft.formal, 120, 150);
            const taskKey = `pair-${pair.id}`;
            return (
              <div key={pair.id} className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
                <p className="text-xs font-mono text-[#D6B15A]">Paired Register Contrast Interactive Lab</p>
                <h4 className="font-display text-xl text-[#F2EBDD]">{pair.title}</h4>
                <p className="text-xs text-[#E8D19A] bg-[#111214] border border-[#303034] rounded-xl p-4">
                  {pair.announcement}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#E8D19A]">Informal Draft (40–50w)</span>
                      <span
                        className={`font-mono tabular-nums ${
                          infLimit.status === 'within_limit' ? 'text-[#43A779]' : 'text-[#A7A29A]'
                        }`}
                      >
                        {infLimit.count} / 40–50w
                      </span>
                    </div>
                    <textarea
                      rows={5}
                      value={pairDraft.informal}
                      onChange={(e) =>
                        setLabPairedDrafts((prev) => ({
                          ...prev,
                          [pair.id]: { ...pairDraft, informal: e.target.value },
                        }))
                      }
                      placeholder="Write informal note to friend..."
                      className="w-full bg-[#111214] border border-[#303034] rounded-xl p-3.5 text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#43A779]">Formal Draft (120–150w)</span>
                      <span
                        className={`font-mono tabular-nums ${
                          frmLimit.status === 'within_limit' ? 'text-[#43A779]' : 'text-[#A7A29A]'
                        }`}
                      >
                        {frmLimit.count} / 120–150w
                      </span>
                    </div>
                    <textarea
                      rows={6}
                      value={pairDraft.formal}
                      onChange={(e) =>
                        setLabPairedDrafts((prev) => ({
                          ...prev,
                          [pair.id]: { ...pairDraft, formal: e.target.value },
                        }))
                      }
                      placeholder="Write formal email to organiser..."
                      className="w-full bg-[#111214] border border-[#303034] rounded-xl p-3.5 text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!pairDraft.informal.trim() && !pairDraft.formal.trim()}
                    onClick={() =>
                      saveLabDraft(
                        taskKey,
                        'part_4_paired_lab',
                        pair.title,
                        `[INFORMAL]\n${pairDraft.informal}\n\n[FORMAL]\n${pairDraft.formal}`
                      )
                    }
                    className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] disabled:opacity-40 cursor-pointer"
                  >
                    Save Paired Drafts Locally
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLabOpenChecklistIds((prev) => ({ ...prev, [taskKey]: !prev[taskKey] }))
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    {labOpenChecklistIds[taskKey] ? 'Hide Part 4 Checklist' : 'Part 4 Register Checklist'}
                  </button>
                  {onOpenWritingWorkshop && (
                    <button
                      type="button"
                      onClick={() => onOpenWritingWorkshop()}
                      className="text-xs text-[#E8D19A] hover:underline cursor-pointer"
                    >
                      Open in Writing Workshop →
                    </button>
                  )}
                </div>

                {labSavedMsgMap[taskKey] && (
                  <p className="text-xs text-[#43A779]">{labSavedMsgMap[taskKey]}</p>
                )}
                {labOpenChecklistIds[taskKey] && (() => {
                  const checkedMap = labChecklistMap[taskKey] || {};
                  const summary = computeChecklistCompletion(checkedMap, 4);
                  return (
                    <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#E8D19A]">
                          Manual Self-Assessment — NOT AI grading ({summary.completed}/{summary.total})
                        </span>
                        <span className="font-mono text-[#D6B15A]">{summary.percent}% checked</span>
                      </div>
                      <div className="space-y-2">
                        {getChecklistForPart(4).map((item) => (
                          <label key={item.id} className="flex items-start gap-2.5 cursor-pointer text-[#F2EBDD]">
                            <input
                              type="checkbox"
                              checked={Boolean(checkedMap[item.id])}
                              onChange={() => toggleLabChecklistItem(taskKey, item.id)}
                              className="mt-0.5 accent-[#D6B15A]"
                            />
                            <span>
                              <strong className="text-[#E8D19A]">{item.criterion}:</strong>{' '}
                              <span className="text-[#A7A29A]">{item.question}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2">
                    <p className="font-semibold text-[#E8D19A]">Informal Model (40–50 words)</p>
                    <p className="text-[#F2EBDD] whitespace-pre-wrap leading-relaxed">{pair.informalModel}</p>
                  </div>
                  <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2">
                    <p className="font-semibold text-[#43A779]">Formal Model (120–150 words)</p>
                    <p className="text-[#F2EBDD] whitespace-pre-wrap leading-relaxed">{pair.formalModel}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 6: SUMMARY, HOMEWORK & PERSONAL NOTES */}
      {tab === 'notes' && (
        <div className="space-y-5">
          <div
            className={`border rounded-2xl p-6 space-y-3 transition-colors ${
              speech.autoHighlight && speech.activeSectionId === 'section-summary'
                ? 'bg-[#202124] border-[#D6B15A]'
                : 'bg-[#18191C] border-[#303034]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-xl text-[#E8D19A]">Lecture Key Takeaways</h3>
              <InlineListenButton
                label="Listen to summary"
                ariaLabel="Listen to lecture summary takeaways"
                active={speech.status === 'playing' && speech.activeSectionId === 'section-summary'}
                disabled={!speech.isSupported}
                onClick={() => {
                  if (speech.status === 'playing' && speech.activeSectionId === 'section-summary') {
                    speech.stop();
                  } else {
                    setShowAudioPlayer(true);
                    speech.speakSection('section-summary');
                  }
                }}
              />
            </div>
            <ul className="space-y-2 text-sm text-[#F2EBDD]">
              {lesson.summaryPoints.map((pt, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#43A779] shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl text-[#F2EBDD]">Homework: {lesson.homework.title}</h3>
              <span className="text-xs font-mono text-[#A7A29A] tabular-nums">
                ~{lesson.homework.expectedMinutes} min
              </span>
            </div>
            <ul className="space-y-1.5 text-sm text-[#A7A29A] list-disc list-inside">
              {lesson.homework.instructions.map((ins, i) => (
                <li key={i}>{ins}</li>
              ))}
            </ul>
          </div>

          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl text-[#F2EBDD] flex items-center gap-2">
                <NotebookPen className="w-4 h-4 text-[#D6B15A]" />
                Your Local Study Notes
              </h3>
              {noteSavedMsg && <span className="text-xs text-[#43A779]">{noteSavedMsg}</span>}
            </div>
            <textarea
              rows={6}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Write your personal reminders, examples, or tricky rules from this lecture..."
              className="w-full bg-[#111214] border border-[#303034] rounded-xl p-4 text-sm text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
            />
            <button
              type="button"
              onClick={saveNotes}
              className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] cursor-pointer"
            >
              Save Notes Locally
            </button>
          </div>
        </div>
      )}

      {/* Bottom Prev/Next Navigation */}
      <div className="flex items-center justify-between pt-4 border-t border-[#303034]">
        <button
          type="button"
          disabled={lesson.id <= 1}
          onClick={() => onNavigateLesson(lesson.id - 1)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#18191C] border border-[#303034] text-xs text-[#F2EBDD] hover:border-[#A98238] disabled:opacity-35 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Previous Lecture
        </button>
        <button
          type="button"
          disabled={lesson.id >= 34}
          onClick={() => onNavigateLesson(lesson.id + 1)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#18191C] border border-[#303034] text-xs text-[#F2EBDD] hover:border-[#A98238] disabled:opacity-35 cursor-pointer"
        >
          Next Lecture
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
