import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  Compass,
  Dumbbell,
  PenTool,
  Target,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { VocabularyLaunchOptions } from '../App';
import { getProtectedLessons } from '../services/protectedContentStore';
import { EIGHT_WEEK_PLAN } from '../content/modules';
import { generateStudyRecommendations } from '../services/studyPlannerService';
import { db } from '../storage/db';
import { getDiagnosticReport, saveStudentProfile } from '../storage/preferences';
import type {
  ErrorRecord,
  LessonProgressRecord,
  MockAttemptRecord,
  QuizAttemptRecord,
  StudentProfile,
  StudyActivityRecord,
  StudyRecommendation,
  VocabularyProgressRecord,
  WritingDraftRecord,
  WritingSubmissionRecord,
} from '../types';

interface Props {
  profile: StudentProfile;
  onProfileUpdate: (updated: StudentProfile) => void;
  onOpenLesson: (lessonId: number) => void;
  onStartAssessment: (examId: string) => void;
  onOpenWritingWorkshop: () => void;
  onStartPractice: (mode: 'grammar' | 'vocabulary' | 'collocations' | 'reading' | 'mistakes') => void;
  onOpenErrors: () => void;
  onOpenKnowledgeBase: (topicQuery?: string) => void;
  onOpenVocabulary?: (options?: VocabularyLaunchOptions) => void;
}

export function StudyPlanPage({
  profile,
  onProfileUpdate,
  onOpenLesson,
  onStartAssessment,
  onOpenWritingWorkshop,
  onStartPractice,
  onOpenErrors,
  onOpenKnowledgeBase,
  onOpenVocabulary,
}: Props) {
  const [progressMap, setProgressMap] = useState<Record<number, LessonProgressRecord>>({});
  const [lessonProgressList, setLessonProgressList] = useState<LessonProgressRecord[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);
  const [mockAttempts, setMockAttempts] = useState<MockAttemptRecord[]>([]);
  const [errorRecords, setErrorRecords] = useState<ErrorRecord[]>([]);
  const [writingDrafts, setWritingDrafts] = useState<WritingDraftRecord[]>([]);
  const [writingSubmissions, setWritingSubmissions] = useState<WritingSubmissionRecord[]>([]);
  const [studyActivity, setStudyActivity] = useState<StudyActivityRecord[]>([]);
  const [vocabularyProgress, setVocabularyProgress] = useState<VocabularyProgressRecord[]>([]);
  const [vocabularySavedCount, setVocabularySavedCount] = useState(0);

  const [onlyUnfinished, setOnlyUnfinished] = useState(false);
  const [targetDate, setTargetDate] = useState(profile.targetExamDate);
  const [dailyMinutes, setDailyMinutes] = useState(profile.dailyTargetMinutes);
  const [pace, setPace] = useState<'eight-week' | 'self-paced'>(profile.studyPace);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    Promise.all([
      db.lessonProgress.toArray(),
      db.quizAttempts.toArray(),
      db.mockAttempts.toArray(),
      db.errorRecords.toArray(),
      db.writingDrafts.toArray(),
      db.writingSubmissions.toArray(),
      db.studyActivity.toArray(),
      db.vocabularyProgress.toArray(),
      db.vocabularySaved.count(),
    ]).then(([lp, qa, ma, er, wd, ws, sa, vp, vsCount]) => {
      const map: Record<number, LessonProgressRecord> = {};
      for (const r of lp) map[r.lessonId] = r;
      setProgressMap(map);
      setLessonProgressList(lp);
      setQuizAttempts(qa);
      setMockAttempts(ma);
      setErrorRecords(er);
      setWritingDrafts(wd);
      setWritingSubmissions(ws);
      setStudyActivity(sa);
      setVocabularyProgress(vp);
      setVocabularySavedCount(vsCount);
    });
  }, []);

  const plannerReport = useMemo(
    () =>
      generateStudyRecommendations({
        lessonProgress: lessonProgressList,
        quizAttempts,
        mockAttempts,
        errorRecords,
        writingDrafts,
        writingSubmissions,
        studyActivity,
        vocabularyProgress,
        vocabularySavedCount,
        diagnosticReport: getDiagnosticReport(),
        profile,
      }),
    [
      lessonProgressList,
      quizAttempts,
      mockAttempts,
      errorRecords,
      writingDrafts,
      writingSubmissions,
      studyActivity,
      vocabularyProgress,
      vocabularySavedCount,
      profile,
    ]
  );

  const masteredCount = plannerReport.skillSnapshot.completedLessons;

  const handleSaveSchedule = () => {
    const updated: StudentProfile = {
      ...profile,
      targetExamDate: targetDate,
      dailyTargetMinutes: dailyMinutes,
      studyPace: pace,
      lastActiveAt: new Date().toISOString(),
    };
    saveStudentProfile(updated);
    onProfileUpdate(updated);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const triggerRecommendationAction = (rec: StudyRecommendation) => {
    if (rec.actionRoute === 'lesson' && rec.lessonId) {
      onOpenLesson(rec.lessonId);
    } else if (rec.actionRoute === 'practice' && rec.practiceMode) {
      onStartPractice(rec.practiceMode);
    } else if (rec.actionRoute === 'writing-workshop') {
      onOpenWritingWorkshop();
    } else if (rec.actionRoute === 'error-notebook') {
      onOpenErrors();
    } else if (rec.actionRoute === 'knowledge-base') {
      onOpenKnowledgeBase(rec.kbTopic);
    } else if (rec.actionRoute === 'vocabulary') {
      if (onOpenVocabulary) {
        onOpenVocabulary({
          tab: rec.vocabTab ?? 'practice',
          practicePool: rec.vocabPool ?? 'due',
          practiceFormat: rec.vocabFormat ?? 'mixed-ecs',
        });
      } else {
        onStartPractice('vocabulary');
      }
    } else if (rec.actionRoute === 'mocks') {
      onStartAssessment('mock-1');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#303034]">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
            Deterministic Rule-Based Planner
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
            Personalised 8-Week Study Plan
          </h1>
          <p className="text-sm text-[#A7A29A] mt-1">
            Analyses your recorded quiz accuracies, unresolved Error Notebook entries, completed lectures, writing drafts, and mock scores using transparent rules.
          </p>
        </div>

        <div className="text-xs bg-[#18191C] border border-[#303034] rounded-xl px-4 py-2.5 tabular-nums shrink-0">
          Mastered: <span className="text-[#D6B15A] font-semibold">{masteredCount}</span> / 34 lectures
        </div>
      </div>

      {/* Rule-Based Personalized Advisor Panel */}
      <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F2EBDD] inline-flex items-center gap-2">
              <Compass className="w-5 h-5 text-[#D6B15A]" />
              Today&apos;s Priority Focus &amp; Weak-Area Rules
            </h2>
            <p className="text-xs text-[#A7A29A] mt-0.5">
              Generated directly from your IndexedDB study records · Active Week{' '}
              {plannerReport.skillSnapshot.activeWeek}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-[#111214] border border-[#303034] text-[#F2EBDD] tabular-nums">
              Grammar:{' '}
              {plannerReport.skillSnapshot.grammarAccuracy !== null
                ? `${plannerReport.skillSnapshot.grammarAccuracy}%`
                : 'Not yet assessed'}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#111214] border border-[#303034] text-[#F2EBDD] tabular-nums">
              Vocab:{' '}
              {plannerReport.skillSnapshot.vocabAccuracy !== null
                ? `${plannerReport.skillSnapshot.vocabAccuracy}%`
                : 'Not yet assessed'}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#111214] border border-[#303034] text-[#F2EBDD] tabular-nums">
              Reading:{' '}
              {plannerReport.skillSnapshot.readingAccuracy !== null
                ? `${plannerReport.skillSnapshot.readingAccuracy}%`
                : 'Not yet assessed'}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#111214] border border-[#303034] text-[#D69B44] tabular-nums">
              Open Errors: {plannerReport.skillSnapshot.unresolvedErrors}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#111214] border border-[#303034] text-[#E8D19A] tabular-nums">
              Vocab Due: {plannerReport.skillSnapshot.dueVocabularyCount}
            </span>
          </div>
        </div>

        {/* Top Priority Recommendation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {plannerReport.todaysFocus.map((rec) => (
            <div
              key={rec.id}
              className="bg-[#111214] border border-[#303034] rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                  <span
                    className={
                      rec.priority === 'high' ? 'text-[#C9534F]' : 'text-[#D6B15A]'
                    }
                  >
                    {rec.priority === 'high' ? 'High Priority' : 'Recommended Next'}
                  </span>
                  <span className="text-[#A7A29A]">{rec.metricLabel}</span>
                </div>
                <h3 className="text-sm font-semibold text-[#F2EBDD]">{rec.title}</h3>
                <p className="text-xs text-[#A7A29A] leading-relaxed">{rec.reason}</p>
              </div>
              <button
                type="button"
                onClick={() => triggerRecommendationAction(rec)}
                className="w-full py-2 px-3 rounded-lg bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] inline-flex items-center justify-between cursor-pointer"
              >
                <span>{rec.actionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#D6B15A]" />
              </button>
            </div>
          ))}
        </div>

        {/* Weekly Revision Goals + Suggested Practice Drills */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[#303034]">
          <div className="space-y-2.5">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#E8D19A] inline-flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[#D6B15A]" />
              Weekly Revision Goals
            </h3>
            <div className="space-y-2">
              {plannerReport.weeklyRevisionGoals.map((goal) => (
                <div
                  key={goal.id}
                  className="bg-[#111214] border border-[#303034] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {goal.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#43A779] shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-[#303034] shrink-0" />
                    )}
                    <span className="text-[#F2EBDD] truncate">{goal.label}</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#D6B15A] shrink-0 tabular-nums">
                    {goal.progressText}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#E8D19A] inline-flex items-center gap-1.5">
              <Dumbbell className="w-3.5 h-3.5 text-[#D6B15A]" />
              Suggested Practice Drills &amp; Actions
            </h3>
            <div className="space-y-2">
              {plannerReport.suggestedPracticeDrills.map((drill, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onStartPractice(drill.mode)}
                  className="w-full text-left bg-[#111214] border border-[#303034] hover:border-[#D6B15A] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#F2EBDD]">{drill.label}</p>
                    <p className="text-[11px] text-[#A7A29A] truncate">{drill.reason}</p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#D6B15A] shrink-0" />
                </button>
              ))}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenWritingWorkshop}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5 text-[#D6B15A]" />
                  Writing Workshop
                </button>
                <button
                  type="button"
                  onClick={onOpenErrors}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-[#D69B44]" />
                  Error Notebook
                </button>
                {onOpenVocabulary && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenVocabulary({
                        tab: 'practice',
                        practicePool:
                          (plannerReport.skillSnapshot.dueVocabularyCount ?? 0) > 0 ? 'due' : 'all',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                  >
                    <BookMarked className="w-3.5 h-3.5 text-[#D6B15A]" />
                    Vocabulary Library
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Goal & Pace Customizer */}
      <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs text-[#A7A29A] mb-1.5">Target ICAP ECS Date</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full bg-[#111214] border border-[#303034] rounded-lg px-3 py-2 text-sm text-[#F2EBDD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#A7A29A] mb-1.5">Daily Study Goal (min)</label>
            <select
              value={dailyMinutes}
              onChange={(e) => setDailyMinutes(Number(e.target.value))}
              className="w-full bg-[#111214] border border-[#303034] rounded-lg px-3 py-2 text-sm text-[#F2EBDD]"
            >
              <option value={30}>30 minutes / day</option>
              <option value={45}>45 minutes / day</option>
              <option value={60}>60 minutes / day</option>
              <option value={90}>90 minutes / day (Intensive)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#A7A29A] mb-1.5">Study Mode</label>
            <select
              value={pace}
              onChange={(e) => setPace(e.target.value as 'eight-week' | 'self-paced')}
              className="w-full bg-[#111214] border border-[#303034] rounded-lg px-3 py-2 text-sm text-[#F2EBDD]"
            >
              <option value="eight-week">8-Week Guided Plan</option>
              <option value="self-paced">Self-Paced Flexible</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveSchedule}
              className="w-full py-2 px-4 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
            >
              {savedNotice ? 'Schedule Saved' : 'Update Plan'}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#303034] text-xs text-[#A7A29A]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyUnfinished}
              onChange={(e) => setOnlyUnfinished(e.target.checked)}
              className="accent-[#D6B15A]"
            />
            <span>Focus on unfinished lectures only</span>
          </label>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#D6B15A]" />
            Synced automatically with your local lecture mastery
          </span>
        </div>
      </section>

      {/* 8-Week Cards */}
      <div className="space-y-4">
        {EIGHT_WEEK_PLAN.map((week) => {
          const weekLessons = week.lessonIds
            .map((id) => getProtectedLessons().find((l) => l.id === id))
            .filter((l): l is NonNullable<typeof l> => Boolean(l));

          const completedInWeek = weekLessons.filter((l) => progressMap[l.id]?.mastered).length;
          const pct = Math.round((completedInWeek / weekLessons.length) * 100);
          const visibleLessons = onlyUnfinished
            ? weekLessons.filter((l) => !progressMap[l.id]?.mastered)
            : weekLessons;

          if (onlyUnfinished && visibleLessons.length === 0) return null;

          return (
            <div
              key={week.week}
              className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5 text-xs font-mono text-[#D6B15A]">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>WEEK {week.week}</span>
                    <span className="text-[#A7A29A]">·</span>
                    <span className="text-[#A7A29A] tabular-nums">
                      {completedInWeek}/{weekLessons.length} mastered ({pct}%)
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-semibold text-[#F2EBDD] mt-1">
                    {week.title}
                  </h2>
                </div>

                {week.recommendedAssessment && (
                  <button
                    type="button"
                    onClick={() => onStartAssessment(week.recommendedAssessment!)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] shrink-0 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-[#D6B15A]" />
                    <span>Launch Milestone Exam</span>
                  </button>
                )}
              </div>

              <ul className="space-y-1 text-xs text-[#A7A29A]">
                {week.focusAreas.map((f, idx) => (
                  <li key={idx}>• {f}</li>
                ))}
              </ul>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {visibleLessons.map((lesson) => {
                  const mastered = Boolean(progressMap[lesson.id]?.mastered);
                  const bestScore = progressMap[lesson.id]?.bestQuizScore ?? 0;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => onOpenLesson(lesson.id)}
                      className="text-left bg-[#111214] border border-[#303034] hover:border-[#A98238] rounded-xl px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {mastered ? (
                          <CheckCircle2 className="w-4 h-4 text-[#43A779] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#303034] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-[#D6B15A]">{lesson.numberLabel}</p>
                          <p className="text-sm text-[#F2EBDD] font-medium truncate">
                            {lesson.title}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs text-[#A7A29A]">
                        {bestScore > 0 && <span className="font-mono tabular-nums">{bestScore}%</span>}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#303034] text-xs text-[#A7A29A]">
                <span className="text-[#E8D19A] font-medium">Week {week.week} Milestone: </span>
                {week.milestone}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
