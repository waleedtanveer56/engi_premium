import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HelpCircle,
  PenTool,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LongTextMatchWidget } from '../components/LongTextMatchWidget';
import { OpinionMatchWidget } from '../components/OpinionMatchWidget';
import { SentenceOrderWidget } from '../components/SentenceOrderWidget';
import { StaticExplanationCard } from '../components/StaticExplanationCard';
import {
  getProtectedMockById,
  getProtectedTermPackageById,
} from '../services/protectedContentStore';
import { OFFICIAL_ICAP_ECS_GUIDE } from '../content/modules';
import { computeChecklistCompletion, getChecklistForPart } from '../services/referenceLibraryService';
import { db, getActiveStorageUid, logMistakeToNotebook, recordStudyActivity } from '../storage/db';
import type { ActiveExamSession, MCQQuestion, MockAttemptRecord } from '../types';
import {
  buildOptionOrderMap,
  ensureOptionOrders,
  formatAnswerWithRandomizedLetter,
  getDisplayedOptions,
  loadOptionOrderHistory,
  saveOptionOrderHistory,
  toOriginalOptionIndex,
} from '../utils/mcqRandomizer';
import {
  checkWordLimit,
  computeLocalWritingSelfCheck,
  countWords,
  formatDuration,
  getEngiPerformanceBand,
  gradeHeadingMatch,
  gradeMCQSet,
  gradeOpinionMatch,
  gradeSentenceOrder,
} from '../utils/scoring';

interface Props {
  examId: string;
  onExit: () => void;
  onOpenLesson: (lessonId: number) => void;
  onOpenWritingWorkshop?: () => void;
  onOpenKnowledgeBase?: (topicQuery: string) => void;
}

type ExamSection = 'core' | 'reading' | 'writing';

export function ExamEnginePage({
  examId,
  onExit,
  onOpenLesson,
  onOpenWritingWorkshop,
  onOpenKnowledgeBase,
}: Props) {
  const fullMock = useMemo(() => getProtectedMockById(examId), [examId]);
  const termPkg = useMemo(() => getProtectedTermPackageById(examId), [examId]);

  const examTitle = fullMock?.title || termPkg?.title || 'Timed ICAP ECS Assessment';
  const coreData = fullMock?.core || termPkg?.core;
  const readingData = fullMock?.reading || termPkg?.reading;
  const writingData = fullMock?.writing || termPkg?.writing;

  const availableSections: ExamSection[] = useMemo(() => {
    const list: ExamSection[] = [];
    if (coreData) list.push('core');
    if (readingData) list.push('reading');
    if (writingData) list.push('writing');
    return list;
  }, [coreData, readingData, writingData]);

  const examMcqs = useMemo<MCQQuestion[]>(
    () => [
      ...(coreData?.grammarQuestions ?? []),
      ...(coreData?.vocabularyQuestions ?? []),
      ...(readingData?.part1 ?? []),
    ],
    [coreData, readingData]
  );

  const getSectionDurationSeconds = (sec: ExamSection): number => {
    if (sec === 'core') return (coreData?.durationMinutes ?? 25) * 60;
    if (sec === 'reading') return (readingData?.durationMinutes ?? 35) * 60;
    return (writingData?.durationMinutes ?? 50) * 60;
  };

  const [phase, setPhase] = useState<'briefing' | 'running' | 'results'>('briefing');
  const [section, setSection] = useState<ExamSection>(availableSections[0] || 'core');
  const [remaining, setRemaining] = useState({
    core: (coreData?.durationMinutes ?? 25) * 60,
    reading: (readingData?.durationMinutes ?? 35) * 60,
    writing: (writingData?.durationMinutes ?? 50) * 60,
  });
  const [deadlines, setDeadlines] = useState<Partial<Record<ExamSection, number>>>({});
  const deadlinesRef = useRef<Partial<Record<ExamSection, number>>>({});
  deadlinesRef.current = deadlines;

  // Answers & stable MCQ option orders state
  const [coreAnswers, setCoreAnswers] = useState<Record<string, number>>({});
  const [readingP1Answers, setReadingP1Answers] = useState<Record<string, number>>({});
  const [mcqOptionOrders, setMcqOptionOrders] = useState<Record<string, number[]>>({});
  const [readingP2Orders, setReadingP2Orders] = useState<Record<string, number[]>>({});
  const [readingP3Answers, setReadingP3Answers] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>({});
  const [readingP4Answers, setReadingP4Answers] = useState<Record<string, string>>({});
  const [writingAnswers, setWritingAnswers] = useState<ActiveExamSession['writingAnswers']>({
    part1: ['', '', '', '', ''],
    part2: '',
    part3: ['', '', ''],
    part4Informal: '',
    part4Formal: '',
  });

  const [recoveredSession, setRecoveredSession] = useState<ActiveExamSession | null>(null);
  const [hasSavedSession, setHasSavedSession] = useState(false);
  const [confirmModal, setConfirmModal] = useState<'next-section' | 'finish-exam' | null>(null);
  const [finalReport, setFinalReport] = useState<MockAttemptRecord | null>(null);
  const [missedMcqs, setMissedMcqs] = useState<Array<{ q: MCQQuestion; pickedIdx: number | undefined }>>([]);
  const [openExplainIds, setOpenExplainIds] = useState<Record<string, boolean>>({});
  const [part4Checklist, setPart4Checklist] = useState<Record<string, boolean>>({});
  const startedAtRef = useRef<string>(new Date().toISOString());
  const savedRecordIdRef = useRef<number | null>(null);
  const advancingRef = useRef(false);
  const submittingRef = useRef(false);

  // Check IndexedDB for recoverable active session
  useEffect(() => {
    const checkRecovery = async () => {
      const saved = await db.activeExamSessions.get(examId);
      if (saved) {
        const uid = getActiveStorageUid();
        const history = loadOptionOrderHistory(`exam:${examId}`, uid);
        const { optionOrders, repaired } = ensureOptionOrders(examMcqs, saved.mcqOptionOrders, {
          previousOrders: history,
        });
        const hydratedSession: ActiveExamSession = {
          ...saved,
          mcqOptionOrders: optionOrders,
        };
        if (repaired) {
          db.activeExamSessions.put(hydratedSession).catch(() => {});
          saveOptionOrderHistory(optionOrders, `exam:${examId}`, uid);
        }
        setRecoveredSession(hydratedSession);
        setHasSavedSession(true);
        setSection(saved.currentSection);
        setRemaining(saved.sectionRemainingSeconds);
        if (saved.sectionDeadlines) {
          setDeadlines(saved.sectionDeadlines);
        }
        setCoreAnswers(saved.coreAnswers);
        setReadingP1Answers(saved.readingPart1Answers);
        setMcqOptionOrders(optionOrders);
        setReadingP2Orders(saved.readingPart2Orders);
        setReadingP3Answers(saved.readingPart3Answers);
        setReadingP4Answers(saved.readingPart4Answers);
        setWritingAnswers(saved.writingAnswers);
        startedAtRef.current = saved.startedAt;
      }
    };
    checkRecovery();
  }, [examId, examMcqs]);

  // Persist active session (including wall-clock sectionDeadlines) to IndexedDB while running
  useEffect(() => {
    if (phase !== 'running') return;
    const payload: ActiveExamSession = {
      examId,
      startedAt: startedAtRef.current,
      currentSection: section,
      sectionRemainingSeconds: remaining,
      sectionDeadlines: deadlines,
      coreAnswers,
      readingPart1Answers: readingP1Answers,
      mcqOptionOrders,
      readingPart2Orders: readingP2Orders,
      readingPart3Answers: readingP3Answers,
      readingPart4Answers: readingP4Answers,
      writingAnswers,
      updatedAt: new Date().toISOString(),
    };
    db.activeExamSessions.put(payload).catch(() => {});
  }, [
    phase,
    examId,
    section,
    remaining,
    deadlines,
    coreAnswers,
    readingP1Answers,
    mcqOptionOrders,
    readingP2Orders,
    readingP3Answers,
    readingP4Answers,
    writingAnswers,
  ]);

  // Wall-clock deadline countdown (immune to refresh pauses and tab throttling)
  useEffect(() => {
    if (phase !== 'running') return;
    advancingRef.current = false;

    const syncClock = () => {
      const deadline = deadlinesRef.current[section];
      if (!deadline) {
        const nextDeadline = Date.now() + remaining[section] * 1000;
        setDeadlines((prev) => ({ ...prev, [section]: nextDeadline }));
        return;
      }
      const secs = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining((prev) => (prev[section] === secs ? prev : { ...prev, [section]: secs }));
      if (secs <= 0 && !advancingRef.current) {
        advancingRef.current = true;
        advanceOrSubmit();
      }
    };

    syncClock();
    const interval = setInterval(syncClock, 500);
    return () => clearInterval(interval);
  }, [phase, section]);

  const beginOrResumeExam = async () => {
    const now = Date.now();
    if (!hasSavedSession || !recoveredSession) {
      const uid = getActiveStorageUid();
      const prevOrders = loadOptionOrderHistory(`exam:${examId}`, uid);
      const freshOptionOrders = buildOptionOrderMap(examMcqs, { previousOrders: prevOrders });
      saveOptionOrderHistory(freshOptionOrders, `exam:${examId}`, uid);
      setMcqOptionOrders(freshOptionOrders);
      startedAtRef.current = new Date(now).toISOString();
      const firstSec = availableSections[0] || 'core';
      const firstDur = getSectionDurationSeconds(firstSec);
      const nextDeadlines: Partial<Record<ExamSection, number>> = {
        [firstSec]: now + firstDur * 1000,
      };
      setSection(firstSec);
      setDeadlines(nextDeadlines);
      setRemaining({
        core: getSectionDurationSeconds('core'),
        reading: getSectionDurationSeconds('reading'),
        writing: getSectionDurationSeconds('writing'),
      });
      setPhase('running');
      return;
    }

    // Resume using wall-clock deadlines; carry elapsed overshoot across sections if the tab was closed
    let targetSec = recoveredSession.currentSection;
    let targetDeadline =
      recoveredSession.sectionDeadlines?.[targetSec] ??
      now + (recoveredSession.sectionRemainingSeconds?.[targetSec] ?? getSectionDurationSeconds(targetSec)) * 1000;

    if (now > targetDeadline) {
      let overshootMs = now - targetDeadline;
      let idx = availableSections.indexOf(targetSec) + 1;
      let resolved = false;
      while (idx < availableSections.length) {
        const candidateSec = availableSections[idx];
        const durMs = getSectionDurationSeconds(candidateSec) * 1000;
        if (overshootMs < durMs) {
          targetSec = candidateSec;
          targetDeadline = now + (durMs - overshootMs);
          resolved = true;
          break;
        }
        overshootMs -= durMs;
        idx++;
      }
      if (!resolved) {
        // Total exam window expired while away — finalize with recovered answers
        await finalizeExam({
          coreAnswers: recoveredSession.coreAnswers,
          readingP1Answers: recoveredSession.readingPart1Answers,
          readingP2Orders: recoveredSession.readingPart2Orders,
          readingP3Answers: recoveredSession.readingPart3Answers,
          readingP4Answers: recoveredSession.readingPart4Answers,
          writingAnswers: recoveredSession.writingAnswers,
        });
        return;
      }
    }

    const secsLeft = Math.max(1, Math.ceil((targetDeadline - now) / 1000));
    setSection(targetSec);
    setDeadlines({ [targetSec]: targetDeadline });
    setRemaining((prev) => ({ ...prev, [targetSec]: secsLeft }));
    setPhase('running');
  };

  const advanceOrSubmit = () => {
    setConfirmModal(null);
    const idx = availableSections.indexOf(section);
    if (idx >= 0 && idx < availableSections.length - 1) {
      const nextSec = availableSections[idx + 1];
      const nextDur = getSectionDurationSeconds(nextSec);
      const nextDeadline = Date.now() + nextDur * 1000;
      setDeadlines((prev) => ({ ...prev, [nextSec]: nextDeadline }));
      setRemaining((prev) => ({ ...prev, [nextSec]: nextDur }));
      setSection(nextSec);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      finalizeExam();
    }
  };

  const finalizeExam = async (override?: {
    coreAnswers: Record<string, number>;
    readingP1Answers: Record<string, number>;
    readingP2Orders: Record<string, number[]>;
    readingP3Answers: Record<string, 'A' | 'B' | 'C' | 'D'>;
    readingP4Answers: Record<string, string>;
    writingAnswers: ActiveExamSession['writingAnswers'];
  }) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setConfirmModal(null);
    const useCore = override?.coreAnswers ?? coreAnswers;
    const useRP1 = override?.readingP1Answers ?? readingP1Answers;
    const useRP2 = override?.readingP2Orders ?? readingP2Orders;
    const useRP3 = override?.readingP3Answers ?? readingP3Answers;
    const useRP4 = override?.readingP4Answers ?? readingP4Answers;
    const useWriting = override?.writingAnswers ?? writingAnswers;

    const weakTopics = new Set<string>();
    const recommendedLessonSet = new Set<number>();

    let coreGrammarCorrect: number | undefined;
    let coreGrammarTotal: number | undefined;
    let coreVocabCorrect: number | undefined;
    let coreVocabTotal: number | undefined;
    let corePercent: number | undefined;

    if (coreData) {
      const g = gradeMCQSet(coreData.grammarQuestions, useCore);
      const v = gradeMCQSet(coreData.vocabularyQuestions, useCore);
      coreGrammarCorrect = g.correct;
      coreGrammarTotal = g.total;
      coreVocabCorrect = v.correct;
      coreVocabTotal = v.total;
      corePercent = Math.round(((g.correct + v.correct) / (g.total + v.total)) * 100);

      for (const q of [...coreData.grammarQuestions, ...coreData.vocabularyQuestions]) {
        const picked = useCore[q.id];
        if (picked !== q.correctIndex) {
          weakTopics.add(q.topic);
          recommendedLessonSet.add(q.lessonId);
          await logMistakeToNotebook({
            questionId: q.id,
            skill: q.skill,
            topic: q.topic,
            lessonId: q.lessonId,
            questionText: q.prompt,
            studentAnswer: picked !== undefined ? q.options[picked] : 'Unanswered',
            correctAnswer: q.options[q.correctIndex],
            explanation: q.explanation,
          });
        }
      }
    }

    let readingPart1Correct: number | undefined;
    let readingPart2Correct: number | undefined;
    let readingPart3Correct: number | undefined;
    let readingPart4Correct: number | undefined;
    let readingPercent: number | undefined;

    if (readingData) {
      const p1 = gradeMCQSet(readingData.part1, useRP1);
      const p2a = gradeSentenceOrder(
        readingData.part2[0],
        useRP2[readingData.part2[0].id] || readingData.part2[0].scrambledOrder
      ).correctPositions;
      const p2b = gradeSentenceOrder(
        readingData.part2[1],
        useRP2[readingData.part2[1].id] || readingData.part2[1].scrambledOrder
      ).correctPositions;
      const p3 = gradeOpinionMatch(readingData.part3, useRP3);
      const p4 = gradeHeadingMatch(readingData.part4, useRP4);

      readingPart1Correct = p1.correct;
      readingPart2Correct = p2a + p2b; // out of 10
      readingPart3Correct = p3.correct; // out of 7
      readingPart4Correct = p4.correct; // out of 7

      const rTotal = 5 + 10 + 7 + 7;
      const rGot = readingPart1Correct + readingPart2Correct + readingPart3Correct + readingPart4Correct;
      readingPercent = Math.round((rGot / rTotal) * 100);

      if (p1.correct < 4) {
        weakTopics.add('Reading Part 1: Sentence Comprehension');
        recommendedLessonSet.add(19);
      }
      if (p2a + p2b < 7) {
        weakTopics.add('Reading Part 2: Text Cohesion');
        recommendedLessonSet.add(20);
      }
      if (p3.correct < 5) {
        weakTopics.add('Reading Part 3: Opinion Matching');
        recommendedLessonSet.add(22);
      }
      if (p4.correct < 5) {
        weakTopics.add('Reading Part 4: Long Text Headings');
        recommendedLessonSet.add(23);
      }
    }

    let writingWordCheckPercent: number | undefined;
    let writingWordCheckNotes: string[] | undefined;
    if (writingData) {
      const localCheck = computeLocalWritingSelfCheck(useWriting);
      writingWordCheckPercent = localCheck.mechanicalCheckPercent;
      writingWordCheckNotes = localCheck.notes;

      const p4InfCheck = checkWordLimit(useWriting.part4Informal, 40, 50);
      const p4FrmCheck = checkWordLimit(useWriting.part4Formal, 120, 150);

      if (p4FrmCheck.status !== 'within_limit') {
        weakTopics.add('Writing Part 4: Formal Email (120–150w)');
        recommendedLessonSet.add(31);
      }
      if (p4InfCheck.status !== 'within_limit') {
        weakTopics.add('Writing Part 4: Informal Email (40–50w)');
        recommendedLessonSet.add(30);
      }
    }

    // Average objective sections (Core & Reading). Writing uses mechanical word-limit check + manual self-assessment.
    const gradedComponents: Array<{ name: string; score: number }> = [];
    if (corePercent !== undefined) gradedComponents.push({ name: 'Core (Grammar & Vocab)', score: corePercent });
    if (readingPercent !== undefined) gradedComponents.push({ name: 'Reading', score: readingPercent });

    const overallPercent =
      gradedComponents.length > 0
        ? Math.round(gradedComponents.reduce((s, c) => s + c.score, 0) / gradedComponents.length)
        : 0;
    const weakestComponent =
      [...gradedComponents].sort((a, b) => a.score - b.score)[0]?.name ||
      'Writing (Manual Self-Assessment)';

    const missedList: Array<{ q: MCQQuestion; pickedIdx: number | undefined }> = [];
    if (coreData) {
      for (const q of [...coreData.grammarQuestions, ...coreData.vocabularyQuestions]) {
        const picked = useCore[q.id];
        if (picked !== q.correctIndex) missedList.push({ q, pickedIdx: picked });
      }
    }
    if (readingData) {
      for (const q of readingData.part1) {
        const picked = useRP1[q.id];
        if (picked !== q.correctIndex) missedList.push({ q, pickedIdx: picked });
      }
    }

    const elapsedSeconds = Math.max(
      60,
      Math.round((Date.now() - new Date(startedAtRef.current).getTime()) / 1000)
    );

    const record: MockAttemptRecord = {
      mockId: examId as MockAttemptRecord['mockId'],
      title: examTitle,
      completedAt: new Date().toISOString(),
      totalTimeSeconds: elapsedSeconds,
      coreGrammarCorrect,
      coreGrammarTotal,
      coreVocabCorrect,
      coreVocabTotal,
      corePercent,
      readingPart1Correct,
      readingPart2Correct,
      readingPart3Correct,
      readingPart4Correct,
      readingPercent,
      writingRubricPercent: undefined,
      writingWordCheckPercent,
      writingWordCheckNotes,
      writingAiEvaluated: false,
      writingResponses: writingData
        ? {
            part1: useWriting.part1.join(' | '),
            part2: useWriting.part2,
            part3: useWriting.part3.join('\n---\n'),
            part4Informal: useWriting.part4Informal,
            part4Formal: useWriting.part4Formal,
          }
        : undefined,
      overallPercent,
      weakestComponent,
      weakTopics: Array.from(weakTopics).slice(0, 6),
      recommendedLessons: Array.from(recommendedLessonSet).slice(0, 5),
    };

    try {
      const insertedId = await db.mockAttempts.add(record);
      savedRecordIdRef.current = typeof insertedId === 'number' ? insertedId : null;
      await db.activeExamSessions.delete(examId);
      await recordStudyActivity(Math.max(5, Math.round(elapsedSeconds / 60)), (coreData ? 50 : 0) + (readingData ? 29 : 0));

      setMissedMcqs(missedList);
      setFinalReport({ ...record, id: savedRecordIdRef.current ?? undefined });
      setPhase('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      submittingRef.current = false;
      throw err;
    }
  };

  // ==================== PHASE 1: PRE-EXAM BRIEFING ====================
  if (phase === 'briefing') {
    const totalMins =
      (coreData ? 25 : 0) + (readingData ? 35 : 0) + (writingData ? 50 : 0);
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-xs text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Term Tests & Mocks
        </button>

        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
              Computer-Based Exam Briefing · {totalMins} Minutes Total
            </p>
            <h1 className="font-display text-3xl font-semibold text-[#F2EBDD]">{examTitle}</h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              {fullMock?.description || termPkg?.description}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {coreData && (
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1">
                <p className="font-mono text-[#D6B15A]">SECTION 1 · 25 MIN</p>
                <p className="font-semibold text-[#F2EBDD]">Core (50 Items)</p>
                <p className="text-[#A7A29A]">25 Grammar + 25 Vocabulary MCQs</p>
              </div>
            )}
            {readingData && (
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1">
                <p className="font-mono text-[#D6B15A]">SECTION {coreData ? 2 : 1} · 35 MIN</p>
                <p className="font-semibold text-[#F2EBDD]">Reading (Parts 1–4)</p>
                <p className="text-[#A7A29A]">5 Gaps · 2×6 Order · 4/7 Opinions · 7/8 Headings</p>
              </div>
            )}
            {writingData && (
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1">
                <p className="font-mono text-[#D6B15A]">SECTION {availableSections.length} · 50 MIN</p>
                <p className="font-semibold text-[#F2EBDD]">Writing (Parts 1–4)</p>
                <p className="text-[#A7A29A]">5 Replies · 20–30w · 3×30–40w · 2 Emails</p>
              </div>
            )}
          </div>

          <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2 text-xs text-[#A7A29A]">
            <p className="font-semibold text-[#E8D19A]">CBT Exam Rules</p>
            <ul className="list-disc list-inside space-y-1">
              <li>Each section runs on a strict wall-clock timer and auto-advances when time expires.</li>
              <li>Your answers auto-save to local IndexedDB so you can recover safely after a refresh without losing elapsed timer accuracy.</li>
              <li>You will be asked to confirm before moving early to the next section or finishing.</li>
            </ul>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={beginOrResumeExam}
              className="flex-1 py-3 px-5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] cursor-pointer"
            >
              {hasSavedSession ? 'Resume Saved Exam Session' : 'Begin Timed Examination'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== PHASE 3: POST-EXAM RESULTS REPORT ====================
  if (phase === 'results' && finalReport) {
    const writingOnlyExam =
      finalReport.corePercent === undefined &&
      finalReport.readingPercent === undefined;
    const part4ChecklistSummary = computeChecklistCompletion(part4Checklist, 4);

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#303034] pb-5">
            <div>
              <p className="text-xs font-mono uppercase text-[#D6B15A]">Examination Results Report</p>
              <h1 className="font-display text-3xl text-[#F2EBDD] mt-1">{finalReport.title}</h1>
              <p className="text-xs text-[#A7A29A] mt-1">
                Completed in {formatDuration(finalReport.totalTimeSeconds)} · Saved to your local Dashboard
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wider text-[#A7A29A]">
                {writingOnlyExam ? 'Mechanical Word-Limit Fit' : 'Objective Accuracy Score'}
              </p>
              <p className="font-display text-4xl font-semibold text-[#E8D19A] tabular-nums">
                {writingOnlyExam
                  ? `${finalReport.writingWordCheckPercent ?? 0}%`
                  : `${finalReport.overallPercent}%`}
              </p>
              {!writingOnlyExam ? (
                <p className="text-xs font-semibold text-[#43A779]">
                  Engi Band: {getEngiPerformanceBand(finalReport.overallPercent)}
                </p>
              ) : (
                <p className="text-[11px] text-[#A7A29A]">
                  Word count &amp; completion only (not examiner graded) · Use manual checklist below
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {finalReport.corePercent !== undefined && (
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1">
                <p className="text-xs text-[#A7A29A]">Core (Grammar & Vocab)</p>
                <p className="font-display text-2xl text-[#E8D19A] tabular-nums">{finalReport.corePercent}%</p>
                <p className="text-[11px] font-mono text-[#A7A29A] tabular-nums">
                  Grammar {finalReport.coreGrammarCorrect}/{finalReport.coreGrammarTotal} · Vocab {finalReport.coreVocabCorrect}/{finalReport.coreVocabTotal}
                </p>
              </div>
            )}
            {finalReport.readingPercent !== undefined && (
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1">
                <p className="text-xs text-[#A7A29A]">Reading (Parts 1–4)</p>
                <p className="font-display text-2xl text-[#43A779] tabular-nums">{finalReport.readingPercent}%</p>
                <p className="text-[11px] font-mono text-[#A7A29A] tabular-nums">
                  P1 {finalReport.readingPart1Correct}/5 · P2 {finalReport.readingPart2Correct}/10 · P3 {finalReport.readingPart3Correct}/7 · P4 {finalReport.readingPart4Correct}/7
                </p>
              </div>
            )}
            {writingData && (
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1">
                <p className="text-xs text-[#A7A29A]">Writing Word-Limit Check</p>
                <p className="font-display text-2xl text-[#D69B44] tabular-nums">
                  {finalReport.writingWordCheckPercent ?? 0}%
                </p>
                <p className="text-[11px] text-[#A7A29A]">
                  Mechanical word-count check only (NOT grammar or quality grading).
                </p>
              </div>
            )}
          </div>

          {/* Weak Topics & Recommended Lessons */}
          {finalReport.weakTopics.length > 0 && (
            <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D69B44]">
                Weak Topics Logged to Error Notebook
              </p>
              <div className="flex flex-wrap gap-2">
                {finalReport.weakTopics.map((t) => (
                  <span key={t} className="px-3 py-1 rounded-lg bg-[#18191C] border border-[#303034] text-xs text-[#F2EBDD]">
                    {t}
                  </span>
                ))}
              </div>
              {finalReport.recommendedLessons.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#303034]/60">
                  <span className="text-xs text-[#A7A29A]">Recommended revision lectures:</span>
                  {finalReport.recommendedLessons.map((lid) => (
                    <button
                      key={lid}
                      type="button"
                      onClick={() => onOpenLesson(lid)}
                      className="px-3 py-1 rounded-lg bg-[#202124] border border-[#D6B15A]/50 text-xs text-[#E8D19A] hover:bg-[#D6B15A] hover:text-[#090A0D] cursor-pointer"
                    >
                      Lesson {String(lid).padStart(2, '0')}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Missed Objective Items Review */}
          {missedMcqs.length > 0 && (
            <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E8D19A]">
                  Missed Core &amp; Reading Part 1 Review ({missedMcqs.length} items)
                </p>
                <span className="text-[11px] text-[#A7A29A]">Also saved to Error Notebook</span>
              </div>
              <div className="space-y-2.5">
                {missedMcqs.slice(0, 10).map(({ q, pickedIdx }) => (
                  <div key={q.id} className="bg-[#18191C] border border-[#303034] rounded-xl p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-[#F2EBDD] font-medium leading-relaxed">{q.prompt}</p>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenExplainIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        className="inline-flex items-center gap-1 text-[#D6B15A] hover:underline shrink-0 cursor-pointer"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        {openExplainIds[q.id] ? 'Hide Breakdown' : 'Rule & Mistake Breakdown'}
                      </button>
                    </div>
                    <p className="text-[#A7A29A]">
                      You picked:{' '}
                      <span className="text-[#C9534F]">
                        {pickedIdx !== undefined
                          ? formatAnswerWithRandomizedLetter(q, mcqOptionOrders[q.id], pickedIdx)
                          : 'Unanswered'}
                      </span>{' '}
                      · Correct:{' '}
                      <span className="text-[#43A779]">
                        {formatAnswerWithRandomizedLetter(q, mcqOptionOrders[q.id], q.correctIndex)}
                      </span>
                    </p>
                    {openExplainIds[q.id] && (
                      <StaticExplanationCard
                        questionId={q.id}
                        questionText={q.prompt}
                        studentAnswer={pickedIdx !== undefined ? q.options[pickedIdx] : 'Unanswered'}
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
                ))}
                {missedMcqs.length > 10 && (
                  <p className="text-[11px] text-[#A7A29A]">
                    Showing first 10 missed items here. All {missedMcqs.length} items are logged in your Error Notebook.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Writing Self-Review & Model Comparison */}
          {writingData && (
            <div className="space-y-4 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl text-[#E8D19A]">
                    Writing Review, Self-Check &amp; Model Answers
                  </h2>
                  <p className="text-xs text-[#A7A29A]">
                    Compare your drafts directly with the models and verify register rules manually.
                  </p>
                </div>
                {onOpenWritingWorkshop && (
                  <button
                    type="button"
                    onClick={onOpenWritingWorkshop}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] cursor-pointer"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    Practise in Writing Workshop
                  </button>
                )}
              </div>

              {finalReport.writingWordCheckNotes && finalReport.writingWordCheckNotes.length > 0 && (
                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1.5 text-xs">
                  <p className="font-semibold text-[#E8D19A]">Word-Count Check Breakdown</p>
                  <ul className="space-y-1 text-[#A7A29A] list-disc list-inside">
                    {finalReport.writingWordCheckNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Manual Part 4 Self-Assessment Checklist */}
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#E8D19A] inline-flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4 text-[#D6B15A]" />
                    Part 4 Self-Assessment Checklist — Manual Review (NOT AI grading)
                  </span>
                  <span className="font-mono text-[#D6B15A]">
                    {part4ChecklistSummary.completed}/{part4ChecklistSummary.total} ({part4ChecklistSummary.percent}%)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {getChecklistForPart(4).map((item) => (
                    <label key={item.id} className="flex items-start gap-2 cursor-pointer text-[#F2EBDD]">
                      <input
                        type="checkbox"
                        checked={Boolean(part4Checklist[item.id])}
                        onChange={() =>
                          setPart4Checklist((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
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

              {/* Side-by-side Draft vs Model */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-3">
                  <p className="font-semibold text-[#E8D19A]">Your Part 4 Informal Email ({countWords(writingAnswers.part4Informal)}w)</p>
                  <p className="text-[#F2EBDD] whitespace-pre-wrap leading-relaxed min-h-12">
                    {writingAnswers.part4Informal.trim() || 'No informal draft written.'}
                  </p>
                  <div className="pt-2 border-t border-[#303034]">
                    <p className="font-semibold text-[#43A779] mb-1">Model Informal Email (40–50w)</p>
                    <p className="text-[#A7A29A] whitespace-pre-wrap leading-relaxed">{writingData.part4.informalModel}</p>
                  </div>
                </div>
                <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-3">
                  <p className="font-semibold text-[#E8D19A]">Your Part 4 Formal Email ({countWords(writingAnswers.part4Formal)}w)</p>
                  <p className="text-[#F2EBDD] whitespace-pre-wrap leading-relaxed min-h-12">
                    {writingAnswers.part4Formal.trim() || 'No formal draft written.'}
                  </p>
                  <div className="pt-2 border-t border-[#303034]">
                    <p className="font-semibold text-[#43A779] mb-1">Model Formal Email (120–150w)</p>
                    <p className="text-[#A7A29A] whitespace-pre-wrap leading-relaxed">{writingData.part4.formalModel}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <p className="text-[11px] text-[#A7A29A] border-t border-[#303034] pt-4 leading-relaxed">
            {OFFICIAL_ICAP_ECS_GUIDE.disclaimer}
          </p>

          <button
            type="button"
            onClick={onExit}
            className="w-full py-3 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-sm font-semibold text-[#F2EBDD] cursor-pointer"
          >
            Return to Term Tests &amp; Mocks
          </button>
        </div>
      </div>
    );
  }

  // ==================== PHASE 2: ACTIVE CBT EXAM INTERFACE ====================
  const isLastSection = availableSections.indexOf(section) === availableSections.length - 1;
  const activeSecTime = remaining[section];
  const lowTime = activeSecTime <= 180;

  return (
    <div className="space-y-6">
      {/* Sticky CBT Header */}
      <div className="sticky top-14 z-30 bg-[#111214]/95 backdrop-blur-md border border-[#303034] rounded-2xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-mono text-[#D6B15A] uppercase">
            {examTitle} · Section: {section.toUpperCase()}
          </p>
          <p className="text-[11px] text-[#A7A29A]">
            Auto-saving progress locally · Do not rush; check every item
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border font-mono text-sm font-semibold tabular-nums ${
              lowTime
                ? 'bg-[#CF6666]/15 border-[#CF6666] text-[#CF6666]'
                : 'bg-[#18191C] border-[#303034] text-[#E8D19A]'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{formatDuration(activeSecTime)}</span>
          </div>

          <button
            type="button"
            onClick={() => setConfirmModal(isLastSection ? 'finish-exam' : 'next-section')}
            className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] cursor-pointer"
          >
            {isLastSection ? 'Submit Exam' : 'Next Section →'}
          </button>
        </div>
      </div>

      {/* SECTION: CORE (25 GRAMMAR + 25 VOCABULARY) */}
      {section === 'core' && coreData && (
        <div className="space-y-6">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-xl text-[#E8D19A]">
              Part 1: Core Grammar (25 Questions)
            </h2>
            <div className="space-y-4">
              {coreData.grammarQuestions.map((q, idx) => (
                <div key={q.id} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5">
                  <p className="text-sm text-[#F2EBDD]">
                    <span className="font-mono text-xs text-[#D6B15A] mr-2 tabular-nums">G{idx + 1}.</span>
                    {q.prompt}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {getDisplayedOptions(q, mcqOptionOrders[q.id]).map((opt) => (
                      <button
                        key={`${q.id}-${opt.originalIndex}`}
                        type="button"
                        onClick={() => {
                          const originalIdx = toOriginalOptionIndex(
                            mcqOptionOrders[q.id],
                            opt.displayedIndex,
                            q.options.length
                          );
                          setCoreAnswers((p) => ({ ...p, [q.id]: originalIdx }));
                        }}
                        className={`p-2.5 rounded-lg border text-left text-xs font-medium cursor-pointer ${
                          coreAnswers[q.id] === opt.originalIndex
                            ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                            : 'bg-[#18191C] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]'
                        }`}
                      >
                        {opt.letter}. {opt.text}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-xl text-[#E8D19A]">
              Part 2: Core Vocabulary (25 Questions)
            </h2>
            <div className="space-y-4">
              {coreData.vocabularyQuestions.map((q, idx) => (
                <div key={q.id} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5">
                  <p className="text-sm text-[#F2EBDD]">
                    <span className="font-mono text-xs text-[#D6B15A] mr-2 tabular-nums">V{idx + 1}.</span>
                    {q.prompt}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {getDisplayedOptions(q, mcqOptionOrders[q.id]).map((opt) => (
                      <button
                        key={`${q.id}-${opt.originalIndex}`}
                        type="button"
                        onClick={() => {
                          const originalIdx = toOriginalOptionIndex(
                            mcqOptionOrders[q.id],
                            opt.displayedIndex,
                            q.options.length
                          );
                          setCoreAnswers((p) => ({ ...p, [q.id]: originalIdx }));
                        }}
                        className={`p-2.5 rounded-lg border text-left text-xs font-medium cursor-pointer ${
                          coreAnswers[q.id] === opt.originalIndex
                            ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                            : 'bg-[#18191C] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]'
                        }`}
                      >
                        {opt.letter}. {opt.text}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: READING (PARTS 1–4) */}
      {section === 'reading' && readingData && (
        <div className="space-y-6">
          {/* Reading Part 1 */}
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-xl text-[#E8D19A]">
              Reading Part 1 · Sentence Comprehension (5 Items)
            </h2>
            {readingData.part1.map((q, idx) => (
              <div key={q.id} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5">
                <p className="text-sm text-[#F2EBDD]">
                  <span className="font-mono text-xs text-[#D6B15A] mr-2">{idx + 1}.</span>
                  {q.prompt}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {getDisplayedOptions(q, mcqOptionOrders[q.id]).map((opt) => (
                    <button
                      key={`${q.id}-${opt.originalIndex}`}
                      type="button"
                      onClick={() => {
                        const originalIdx = toOriginalOptionIndex(
                          mcqOptionOrders[q.id],
                          opt.displayedIndex,
                          q.options.length
                        );
                        setReadingP1Answers((p) => ({ ...p, [q.id]: originalIdx }));
                      }}
                      className={`p-2.5 rounded-lg border text-left text-xs font-medium cursor-pointer ${
                        readingP1Answers[q.id] === opt.originalIndex
                          ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                          : 'bg-[#18191C] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]'
                      }`}
                    >
                      {opt.letter}. {opt.text}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Reading Part 2 (Two 6-sentence tasks) */}
          {readingData.part2.map((task) => (
            <SentenceOrderWidget
              key={task.id}
              task={task}
              mode="exam"
              value={readingP2Orders[task.id]}
              onChange={(nextOrder) =>
                setReadingP2Orders((p) => ({ ...p, [task.id]: nextOrder }))
              }
            />
          ))}

          {/* Reading Part 3 */}
          <OpinionMatchWidget
            task={readingData.part3}
            mode="exam"
            answers={readingP3Answers}
            onChange={setReadingP3Answers}
          />

          {/* Reading Part 4 */}
          <LongTextMatchWidget
            task={readingData.part4}
            mode="exam"
            answers={readingP4Answers}
            onChange={setReadingP4Answers}
          />
        </div>
      )}

      {/* SECTION: WRITING (PARTS 1–4) */}
      {section === 'writing' && writingData && (
        <div className="space-y-6">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-2">
            <p className="text-xs font-mono uppercase text-[#D6B15A]">Unified Writing Context</p>
            <p className="text-sm text-[#F2EBDD] leading-relaxed">{writingData.context}</p>
          </div>

          {/* Part 1 */}
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-xl text-[#E8D19A]">
              Writing Part 1 · Word-Level Replies (≤3 min · Official: individual words; Engi tip: 1–5w)
            </h2>
            <p className="text-xs text-[#A7A29A]">{writingData.part1.instructions}</p>
            <div className="space-y-3">
              {writingData.part1.messages.map((msg, idx) => (
                <div key={idx} className="space-y-1.5">
                  <label className="block text-xs text-[#F2EBDD]">
                    {idx + 1}. {msg}
                  </label>
                  <input
                    type="text"
                    value={writingAnswers.part1[idx]}
                    onChange={(e) => {
                      const next = [...writingAnswers.part1] as [string, string, string, string, string];
                      next[idx] = e.target.value;
                      setWritingAnswers((p) => ({ ...p, part1: next }));
                    }}
                    placeholder="Short 1–5 word answer..."
                    className="w-full bg-[#111214] border border-[#303034] rounded-xl px-3.5 py-2.5 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Part 2 */}
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl text-[#E8D19A]">
                Writing Part 2 · Short Text (20–30 Words)
              </h2>
              <span
                className={`font-mono text-xs tabular-nums ${
                  checkWordLimit(writingAnswers.part2, 20, 30).status === 'within_limit'
                    ? 'text-[#43A779]'
                    : 'text-[#D69B44]'
                }`}
              >
                {countWords(writingAnswers.part2)} / 20–30 words
              </span>
            </div>
            <p className="text-sm text-[#F2EBDD] leading-relaxed">{writingData.part2.prompt}</p>
            <textarea
              rows={3}
              value={writingAnswers.part2}
              onChange={(e) => setWritingAnswers((p) => ({ ...p, part2: e.target.value }))}
              placeholder="Write 20–30 accurate, connected words..."
              className="w-full bg-[#111214] border border-[#303034] rounded-xl p-4 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
            />
          </div>

          {/* Part 3 */}
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-xl text-[#E8D19A]">
              Writing Part 3 · Three Social Responses (30–40 Words Each)
            </h2>
            <p className="text-xs text-[#A7A29A]">{writingData.part3.instructions}</p>
            {writingData.part3.questions.map((q, idx) => {
              const wc = countWords(writingAnswers.part3[idx]);
              return (
                <div key={idx} className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#F2EBDD] font-medium">
                      Q{idx + 1}. {q}
                    </span>
                    <span
                      className={`font-mono shrink-0 tabular-nums ${
                        checkWordLimit(writingAnswers.part3[idx], 30, 40).status === 'within_limit'
                          ? 'text-[#43A779]'
                          : 'text-[#D69B44]'
                      }`}
                    >
                      {wc} / 30–40w
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={writingAnswers.part3[idx]}
                    onChange={(e) => {
                      const next = [...writingAnswers.part3] as [string, string, string];
                      next[idx] = e.target.value;
                      setWritingAnswers((p) => ({ ...p, part3: next }));
                    }}
                    placeholder="Write 30–40 words..."
                    className="w-full bg-[#111214] border border-[#303034] rounded-xl p-3.5 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                  />
                </div>
              );
            })}
          </div>

          {/* Part 4 (Paired Emails) */}
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-5">
            <div className="space-y-2">
              <h2 className="font-display text-xl text-[#E8D19A]">
                Writing Part 4 · Paired Emails (~30 min)
              </h2>
              <div className="bg-[#111214] border border-[#D69B44]/40 rounded-xl p-4 text-xs text-[#E8D19A] leading-relaxed">
                {writingData.changeNotice}
              </div>
            </div>

            {/* Email 1: Informal */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#F2EBDD]">
                  Email 1 — Informal Email to a Friend (40–50 words)
                </p>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    checkWordLimit(writingAnswers.part4Informal, 40, 50).status === 'within_limit'
                      ? 'text-[#43A779]'
                      : 'text-[#D69B44]'
                  }`}
                >
                  {countWords(writingAnswers.part4Informal)} / 40–50 words
                </span>
              </div>
              <p className="text-xs text-[#A7A29A]">{writingData.part4.informalPrompt}</p>
              <textarea
                rows={4}
                value={writingAnswers.part4Informal}
                onChange={(e) => setWritingAnswers((p) => ({ ...p, part4Informal: e.target.value }))}
                placeholder="Hi [Friend], ..."
                className="w-full bg-[#111214] border border-[#303034] rounded-xl p-4 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
              />
            </div>

            {/* Email 2: Formal */}
            <div className="space-y-2 pt-2 border-t border-[#303034]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#F2EBDD]">
                  Email 2 — Formal Email to the Organiser (120–150 words)
                </p>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    checkWordLimit(writingAnswers.part4Formal, 120, 150).status === 'within_limit'
                      ? 'text-[#43A779]'
                      : 'text-[#D69B44]'
                  }`}
                >
                  {countWords(writingAnswers.part4Formal)} / 120–150 words
                </span>
              </div>
              <p className="text-xs text-[#A7A29A]">{writingData.part4.formalPrompt}</p>
              <textarea
                rows={8}
                value={writingAnswers.part4Formal}
                onChange={(e) => setWritingAnswers((p) => ({ ...p, part4Formal: e.target.value }))}
                placeholder="Dear Sir or Madam, ..."
                className="w-full bg-[#111214] border border-[#303034] rounded-xl p-4 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
          <div className="max-w-md w-full bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#E8D19A]">
              {confirmModal === 'finish-exam' ? (
                <CheckCircle2 className="w-5 h-5 text-[#43A779]" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-[#D69B44]" />
              )}
              <h3 className="font-display text-xl text-[#F2EBDD]">
                {confirmModal === 'finish-exam' ? 'Submit Complete Examination?' : 'Move to Next Section?'}
              </h3>
            </div>
            <p className="text-xs text-[#A7A29A] leading-relaxed">
              {confirmModal === 'finish-exam'
                ? 'Once submitted, your objective Core and Reading scores will be graded immediately and saved to your Dashboard.'
                : 'Just like the official ICAP ECS test, once you leave this section you cannot return to edit it.'}
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#202124] border border-[#303034] text-xs text-[#F2EBDD] cursor-pointer"
              >
                Keep Reviewing
              </button>
              <button
                type="button"
                onClick={advanceOrSubmit}
                className="flex-1 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] cursor-pointer"
              >
                {confirmModal === 'finish-exam' ? 'Yes, Submit Exam' : 'Continue to Next Section'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
