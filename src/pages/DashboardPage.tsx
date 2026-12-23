import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  Film,
  Flame,
  Library,
  PenTool,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { VocabularyLaunchOptions } from '../App';
import type { AppRoute } from '../components/AppShell';
import { WhatsAppChannelCard } from '../components/WhatsAppChannelCard';
import { YouTubeChannelCard } from '../components/YouTubeChannelCard';
import { MODULES, OFFICIAL_ICAP_ECS_GUIDE } from '../content/modules';
import { getProtectedLessons, getProtectedVocabulary } from '../services/protectedContentStore';
import {
  computeVocabularyStats,
  getCategoryLabel,
  getWordOfTheDay,
} from '../services/vocabularyService';
import {
  db,
  getAllSavedVocabularyIds,
  getAllVocabularyProgress,
} from '../storage/db';
import { getDiagnosticReport } from '../storage/preferences';
import type {
  ErrorRecord,
  LessonProgressRecord,
  MockAttemptRecord,
  QuizAttemptRecord,
  StudentProfile,
  StudyActivityRecord,
  VocabularyProgressRecord,
  WritingDraftRecord,
} from '../types';
import { getLocalDateKey, shiftLocalDateKey } from '../utils/date';
import {
  computeStudyStreak,
  computeWeakestTopics,
  getEngiPerformanceBand,
} from '../utils/scoring';

interface Props {
  profile: StudentProfile;
  onNavigate: (route: AppRoute, param?: string | number) => void;
  onLaunchPracticeMode: (mode: 'daily' | 'weak' | 'grammar' | 'reading') => void;
  onOpenVocabulary?: (options?: VocabularyLaunchOptions) => void;
}

interface DashboardState {
  lessonProgress: LessonProgressRecord[];
  quizAttempts: QuizAttemptRecord[];
  mockAttempts: MockAttemptRecord[];
  errors: ErrorRecord[];
  writingDrafts: WritingDraftRecord[];
  studyActivity: StudyActivityRecord[];
  vocabProgress: Record<string, VocabularyProgressRecord>;
  vocabSavedIds: Set<string>;
  loaded: boolean;
}

export function DashboardPage({
  profile,
  onNavigate,
  onLaunchPracticeMode,
  onOpenVocabulary,
}: Props) {
  const [data, setData] = useState<DashboardState>({
    lessonProgress: [],
    quizAttempts: [],
    mockAttempts: [],
    errors: [],
    writingDrafts: [],
    studyActivity: [],
    vocabProgress: {},
    vocabSavedIds: new Set<string>(),
    loaded: false,
  });

  const diagnosticReport = useMemo(() => getDiagnosticReport(), []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [
        lessonProgress,
        quizAttempts,
        mockAttempts,
        errors,
        writingDrafts,
        studyActivity,
        vocabProgress,
        vocabSavedIds,
      ] = await Promise.all([
        db.lessonProgress.toArray(),
        db.quizAttempts.toArray(),
        db.mockAttempts.orderBy('completedAt').reverse().toArray(),
        db.errorRecords.toArray(),
        db.writingDrafts.toArray(),
        db.studyActivity.toArray(),
        getAllVocabularyProgress(),
        getAllSavedVocabularyIds(),
      ]);

      if (!active) return;
      setData({
        lessonProgress,
        quizAttempts,
        mockAttempts,
        errors,
        writingDrafts,
        studyActivity,
        vocabProgress,
        vocabSavedIds,
        loaded: true,
      });
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const masteredCount = useMemo(
    () => data.lessonProgress.filter((p) => p.mastered).length,
    [data.lessonProgress]
  );

  const inProgressCount = useMemo(
    () =>
      data.lessonProgress.filter(
        (p) => !p.mastered && (p.visited || p.readCompleted || p.guidedCompleted || p.independentCompleted || p.quizCompleted)
      ).length,
    [data.lessonProgress]
  );

  const completionPercent = Math.round((masteredCount / (getProtectedLessons().length || 34)) * 100);

  const streakDays = useMemo(
    () => computeStudyStreak(data.studyActivity.map((s) => s.date)),
    [data.studyActivity]
  );

  const todayStudyMinutes = useMemo(() => {
    const today = getLocalDateKey();
    return data.studyActivity.find((s) => s.date === today)?.minutesStudied ?? 0;
  }, [data.studyActivity]);

  const weeklyChartData = useMemo(() => {
    const map = new Map(data.studyActivity.map((r) => [r.date, r]));
    const days: Array<{ label: string; minutes: number; questions: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const localDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 12, 0, 0, 0);
      const iso = shiftLocalDateKey(-i, now);
      const label = localDate.toLocaleDateString('en-GB', { weekday: 'short' });
      const rec = map.get(iso);
      days.push({
        label,
        minutes: rec?.minutesStudied ?? 0,
        questions: rec?.questionsAnswered ?? 0,
      });
    }
    return days;
  }, [data.studyActivity]);

  // Real skill averages derived from completed quizzes, mocks, and writing self-check drafts
  const skillMetrics = useMemo(() => {
    const avg = (nums: number[]) =>
      nums.length > 0 ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null;

    const grammarScores = data.quizAttempts
      .filter((a) => a.skill === 'grammar')
      .map((a) => a.accuracyPercent);
    const vocabScores = data.quizAttempts
      .filter((a) => a.skill === 'vocabulary')
      .map((a) => a.accuracyPercent);
    const readingScores = [
      ...data.quizAttempts.filter((a) => a.skill === 'reading').map((a) => a.accuracyPercent),
      ...data.mockAttempts
        .filter((m) => typeof m.readingPercent === 'number')
        .map((m) => m.readingPercent as number),
    ];

    data.mockAttempts.forEach((m) => {
      if (m.coreGrammarTotal && m.coreGrammarTotal > 0 && m.coreGrammarCorrect !== undefined) {
        grammarScores.push(Math.round((m.coreGrammarCorrect / m.coreGrammarTotal) * 100));
      }
      if (m.coreVocabTotal && m.coreVocabTotal > 0 && m.coreVocabCorrect !== undefined) {
        vocabScores.push(Math.round((m.coreVocabCorrect / m.coreVocabTotal) * 100));
      }
    });

    const writingChecklistScores = data.writingDrafts
      .filter((d) => d.checklistPercent > 0)
      .map((d) => d.checklistPercent);

    return [
      { key: 'grammar', label: 'Grammar (Core)', score: avg(grammarScores), count: grammarScores.length },
      { key: 'vocabulary', label: 'Vocabulary (Core)', score: avg(vocabScores), count: vocabScores.length },
      { key: 'reading', label: 'Reading (Parts 1–4)', score: avg(readingScores), count: readingScores.length },
      {
        key: 'writing',
        label: 'Writing (Self-Checklist)',
        score: avg(writingChecklistScores),
        count: data.writingDrafts.length,
      },
    ];
  }, [data.quizAttempts, data.mockAttempts, data.writingDrafts]);

  const weakestTopics = useMemo(
    () => computeWeakestTopics(data.errors, data.quizAttempts),
    [data.errors, data.quizAttempts]
  );

  const activeErrorCount = useMemo(
    () => data.errors.filter((e) => !e.resolved).length,
    [data.errors]
  );

  const nextLesson = useMemo(() => {
    const masteredIds = new Set(data.lessonProgress.filter((p) => p.mastered).map((p) => p.lessonId));
    if (!diagnosticReport && !masteredIds.has(2)) {
      return getProtectedLessons().find((l) => l.id === 1 && !masteredIds.has(1)) || getProtectedLessons()[1];
    }
    return getProtectedLessons().find((l) => !masteredIds.has(l.id)) || getProtectedLessons()[33];
  }, [data.lessonProgress, diagnosticReport]);

  const currentModule = useMemo(
    () => MODULES.find((m) => m.id === nextLesson.moduleId) || MODULES[0],
    [nextLesson]
  );

  const mockSummaries = useMemo(() => {
    return (['mock-1', 'mock-2', 'mock-3'] as const).map((id, idx) => {
      const latest = data.mockAttempts.find((m) => m.mockId === id);
      return {
        id,
        label: `Mock Exam ${idx + 1}`,
        latest,
      };
    });
  }, [data.mockAttempts]);

  const daysUntilExam = useMemo(() => {
    if (!profile.targetExamDate) return null;
    const diff = Math.ceil((new Date(profile.targetExamDate).getTime() - Date.now()) / 86400000);
    return diff;
  }, [profile.targetExamDate]);

  const vocabStats = useMemo(
    () =>
      computeVocabularyStats(
        getProtectedVocabulary(),
        new Map(Object.entries(data.vocabProgress)),
        data.vocabSavedIds,
        data.quizAttempts
      ),
    [data.vocabProgress, data.vocabSavedIds, data.quizAttempts]
  );

  const wordOfTheDay = useMemo(
    () => getWordOfTheDay(getProtectedVocabulary(), getLocalDateKey()),
    []
  );

  return (
    <div className="space-y-8">
      {/* Header & Recommended Next Step */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#303034]">
        <div className="space-y-1.5">
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
            ICAP ECS Student Workspace
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F2EBDD] tracking-tight">
            Welcome back, {profile.fullName.split(' ')[0]}
          </h1>
          <p className="text-sm text-[#A7A29A]">
            {profile.crn && profile.crn !== 'UNSET' ? (
              <>
                CRN <span className="font-mono text-[#F2EBDD]">{profile.crn}</span>
                {' · '}
              </>
            ) : profile.email ? (
              <>
                <span className="font-mono text-[#F2EBDD]">{profile.email}</span>
                {' · '}
              </>
            ) : null}
            {currentModule.title}
            {daysUntilExam !== null && daysUntilExam > 0 && (
              <>
                {' · '}
                <span className="tabular-nums text-[#E8D19A]">{daysUntilExam} days</span> to target exam date
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('lesson', nextLesson.id)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
          >
            <span>Continue {nextLesson.numberLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onLaunchPracticeMode('daily')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18191C] border border-[#303034] text-[#F2EBDD] hover:border-[#D6B15A] text-sm font-medium transition-colors cursor-pointer"
          >
            <Dumbbell className="w-4 h-4 text-[#D6B15A]" />
            <span>Daily 10Q Challenge</span>
          </button>
        </div>
      </section>

      {/* Primary KPI Strip (Strict real local data only) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#A7A29A]">
            <span>Course Mastery</span>
            <BookOpen className="w-4 h-4 text-[#D6B15A]" />
          </div>
          <p className="text-3xl font-semibold tabular-nums text-[#F2EBDD]">
            {masteredCount}
            <span className="text-base font-normal text-[#A7A29A]"> / 34</span>
          </p>
          <div className="w-full h-1.5 bg-[#090A0D] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#D6B15A] transition-all"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
          <p className="text-xs text-[#A7A29A]">
            {completionPercent}% mastered{inProgressCount > 0 ? ` · ${inProgressCount} in progress` : ''}
          </p>
        </div>

        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#A7A29A]">
            <span>Study Streak</span>
            <Flame className="w-4 h-4 text-[#D6B15A]" />
          </div>
          <p className="text-3xl font-semibold tabular-nums text-[#F2EBDD]">
            {streakDays}
            <span className="text-base font-normal text-[#A7A29A]"> {streakDays === 1 ? 'day' : 'days'}</span>
          </p>
          <p className="text-xs text-[#A7A29A]">
            Today: <span className="text-[#F2EBDD] tabular-nums">{todayStudyMinutes}</span> / {profile.dailyTargetMinutes} min goal
          </p>
        </div>

        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#A7A29A]">
            <span>Completed Mocks</span>
            <ClipboardCheck className="w-4 h-4 text-[#D6B15A]" />
          </div>
          <p className="text-3xl font-semibold tabular-nums text-[#F2EBDD]">
            {data.mockAttempts.filter((m) => m.mockId.startsWith('mock-')).length}
            <span className="text-base font-normal text-[#A7A29A]"> / 3</span>
          </p>
          <p className="text-xs text-[#A7A29A]">
            {data.mockAttempts.length > 0
              ? `Latest: ${data.mockAttempts[0].overallPercent}% (${getEngiPerformanceBand(data.mockAttempts[0].overallPercent)})`
              : 'No timed mocks attempted yet'}
          </p>
        </div>

        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#A7A29A]">
            <span>Active Mistakes</span>
            <AlertTriangle className="w-4 h-4 text-[#D69B44]" />
          </div>
          <p className="text-3xl font-semibold tabular-nums text-[#F2EBDD]">{activeErrorCount}</p>
          <button
            type="button"
            onClick={() => onNavigate('errors')}
            className="text-xs text-[#D6B15A] hover:text-[#E8D19A] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{activeErrorCount > 0 ? 'Review Error Notebook' : 'Clean slate — keep practising'}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </section>

      {/* Recommended Next Action Banner */}
      <section className="bg-[#111214] border border-[#303034] rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-wider text-[#D6B15A] font-semibold">
            Next Recommended Study Step
          </p>
          <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
            {nextLesson.numberLabel}: {nextLesson.title}
          </h2>
          <p className="text-sm text-[#A7A29A]">
            {nextLesson.objectives[0]} · Estimated {nextLesson.estimatedMinutes} minutes
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('lesson', nextLesson.id)}
            className="px-4 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
          >
            Open Lecture
          </button>
          <button
            type="button"
            onClick={() => onNavigate('study-plan')}
            className="px-4 py-2.5 rounded-xl bg-[#18191C] border border-[#303034] text-[#F2EBDD] hover:border-[#A98238] text-sm font-medium transition-colors cursor-pointer"
          >
            8-Week Plan
          </button>
        </div>
      </section>

      {/* Skill Accuracy + Weekly Activity Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Skill Breakdown */}
        <div className="lg:col-span-7 bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
                Skill Practice Accuracy
              </h2>
              <p className="text-xs text-[#A7A29A] mt-0.5">
                Engi practice bands reflect your recorded quizzes, mocks, and self-checked writing drafts—never official CEFR grades.
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#D6B15A] shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {skillMetrics.map((m) => (
              <div
                key={m.key}
                className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#F2EBDD]">{m.label}</span>
                  <span className="font-mono text-[#A7A29A]">
                    {m.score !== null ? getEngiPerformanceBand(m.score) : 'No attempts yet'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-semibold tabular-nums text-[#F2EBDD]">
                    {m.score !== null ? `${m.score}%` : '—'}
                  </span>
                  <span className="text-[11px] text-[#A7A29A] tabular-nums">
                    {m.count} {m.count === 1 ? 'record' : 'records'}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#090A0D] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      m.score === null
                        ? 'bg-[#303034]'
                        : m.score >= 75
                        ? 'bg-[#43A779]'
                        : m.score >= 55
                        ? 'bg-[#D6B15A]'
                        : 'bg-[#CF6666]'
                    }`}
                    style={{ width: `${m.score ?? 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {diagnosticReport && (
            <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <p className="text-[#E8D19A] font-semibold">Diagnostic Baseline Recorded</p>
                <p className="text-[#A7A29A]">{diagnosticReport.summary}</p>
                {diagnosticReport.recommendedLessons.length > 0 && (
                  <p className="text-[11px] text-[#A7A29A]">
                    Priority lessons:{' '}
                    {diagnosticReport.recommendedLessons
                      .slice(0, 4)
                      .map((id) => `L${String(id).padStart(2, '0')}`)
                      .join(', ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('lesson', 2)}
                className="text-[#D6B15A] hover:text-[#E8D19A] font-medium shrink-0 cursor-pointer"
              >
                View Diagnostic →
              </button>
            </div>
          )}
        </div>

        {/* 7-Day Activity Chart */}
        <div className="lg:col-span-5 bg-[#18191C] border border-[#303034] rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
              Last 7 Days Study Time
            </h2>
            <p className="text-xs text-[#A7A29A] mt-0.5">
              Minutes logged locally across lessons, drills, and timed mocks
            </p>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--engi-border)" vertical={false} />
                <XAxis dataKey="label" stroke="var(--engi-text-secondary)" tick={{ fill: 'var(--engi-text-secondary)', fontSize: 11 }} />
                <YAxis stroke="var(--engi-text-secondary)" tick={{ fill: 'var(--engi-text-secondary)', fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--engi-bg-card)',
                    borderColor: 'var(--engi-border)',
                    borderRadius: '10px',
                    color: 'var(--engi-text-primary)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="minutes" name="Minutes" fill="var(--engi-gold-solid)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <p className="text-xs text-[#A7A29A]">
            {data.loaded && data.studyActivity.length === 0
              ? 'Complete any lesson exercise or practice quiz to begin charting your daily consistency.'
              : `Daily target: ${profile.dailyTargetMinutes} min · Pace: ${
                  profile.studyPace === 'eight-week' ? '8-Week Structured Plan' : 'Self-Paced'
                }`}
          </p>
        </div>
      </section>

      {/* Vocabulary Progress + Word of the Day Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
                ICAP ECS Vocabulary Library
              </p>
              <h2 className="font-display text-xl font-semibold text-[#F2EBDD] mt-0.5">
                Vocabulary Progress
              </h2>
            </div>
            <BookMarked className="w-5 h-5 text-[#D6B15A] shrink-0" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#111214] border border-[#303034] rounded-xl p-3">
              <p className="text-[11px] text-[#A7A29A]">Learned / Total</p>
              <p className="text-lg font-semibold text-[#F2EBDD] tabular-nums mt-0.5">
                {vocabStats.learnedCount}
                <span className="text-xs font-normal text-[#A7A29A]"> / {vocabStats.totalWords}</span>
              </p>
            </div>
            <div className="bg-[#111214] border border-[#303034] rounded-xl p-3">
              <p className="text-[11px] text-[#A7A29A]">Mastered</p>
              <p className="text-lg font-semibold text-[#43A779] tabular-nums mt-0.5">
                {vocabStats.masteredCount}
              </p>
            </div>
            <div className="bg-[#111214] border border-[#303034] rounded-xl p-3">
              <p className="text-[11px] text-[#A7A29A]">Due Revision</p>
              <p className="text-lg font-semibold text-[#E8D19A] tabular-nums mt-0.5">
                {vocabStats.dueCount}
              </p>
            </div>
            <div className="bg-[#111214] border border-[#303034] rounded-xl p-3">
              <p className="text-[11px] text-[#A7A29A]">Difficult · Saved</p>
              <p className="text-lg font-semibold text-[#F2EBDD] tabular-nums mt-0.5">
                {vocabStats.difficultCount} · {vocabStats.savedCount}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() =>
                onOpenVocabulary
                  ? onOpenVocabulary({
                      tab: 'practice',
                      practicePool: vocabStats.dueCount > 0 ? 'due' : 'learning',
                    })
                  : onNavigate('vocabulary')
              }
              className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer"
            >
              Continue Learning
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenVocabulary
                  ? onOpenVocabulary({ tab: 'practice', practicePool: 'all' })
                  : onNavigate('vocabulary')
              }
              className="px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] cursor-pointer"
            >
              Practise Vocabulary
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenVocabulary
                  ? onOpenVocabulary({ tab: 'practice', practicePool: 'difficult' })
                  : onNavigate('vocabulary')
              }
              className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#F2EBDD] cursor-pointer"
            >
              Review Difficult Words
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenVocabulary
                  ? onOpenVocabulary({ tab: 'browse' })
                  : onNavigate('vocabulary')
              }
              className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
            >
              Explore Vocabulary Library
            </button>
          </div>
        </div>

        {wordOfTheDay && (
          <div className="lg:col-span-5 bg-[#18191C] border border-[#303034] rounded-2xl p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono uppercase tracking-wider text-[#D6B15A]">
                  Word of the Day
                </span>
                <span className="font-mono text-[#A7A29A]">
                  {getCategoryLabel(wordOfTheDay.entry.category)}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h3 className="font-display text-2xl font-semibold text-[#F2EBDD]">
                  {wordOfTheDay.entry.word}
                </h3>
                {wordOfTheDay.entry.pronunciation && (
                  <span className="font-mono text-xs text-[#E8D19A]">
                    {wordOfTheDay.entry.pronunciation}
                  </span>
                )}
                <span className="text-xs italic text-[#A7A29A]">
                  {wordOfTheDay.entry.partOfSpeech}
                </span>
              </div>
              <p className="text-sm text-[#F2EBDD] leading-relaxed line-clamp-2">
                {wordOfTheDay.entry.definition}
              </p>
              <p className="text-xs text-[#A7A29A] bg-[#111214] border border-[#303034] rounded-xl p-3 leading-relaxed">
                {wordOfTheDay.usageTip}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onOpenVocabulary
                    ? onOpenVocabulary({
                        tab: 'practice',
                        practicePool: 'single',
                        focusWordId: wordOfTheDay.entry.id,
                      })
                    : onNavigate('vocabulary')
                }
                className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer"
              >
                Practise This Word
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenVocabulary
                    ? onOpenVocabulary({ tab: 'daily' })
                    : onNavigate('vocabulary')
                }
                className="px-4 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] cursor-pointer"
              >
                View Daily &amp; Weekly 10 →
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Weakest Topics + Mock Exams Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weakness Analysis */}
        <div className="lg:col-span-6 bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
                Weakness Analysis
              </h2>
              <p className="text-xs text-[#A7A29A] mt-0.5">
                Topics generating repeated mistakes across quizzes and mocks
              </p>
            </div>
            <Target className="w-4 h-4 text-[#D69B44]" />
          </div>

          {weakestTopics.length === 0 ? (
            <div className="bg-[#111214] border border-[#303034] rounded-xl p-5 space-y-2 text-sm text-[#A7A29A]">
              <p className="text-[#F2EBDD] font-medium">No unresolved weakness clusters yet.</p>
              <p className="text-xs leading-relaxed">
                Start with Lesson 02 (Placement Diagnostic) or a Grammar/Reading Practice Arena drill. Any incorrect answer automatically feeds your Error Notebook and Weakness Analysis here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {weakestTopics.map((item) => (
                <div
                  key={`${item.skill}-${item.topic}`}
                  className="bg-[#111214] border border-[#303034] rounded-xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#F2EBDD] truncate">{item.topic}</p>
                    <p className="text-xs text-[#A7A29A] capitalize">
                      {item.skill} · {item.mistakeCount} {item.mistakeCount === 1 ? 'error' : 'errors'} logged
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('lesson', item.lessonId)}
                    className="text-xs font-medium text-[#D6B15A] hover:text-[#E8D19A] shrink-0 cursor-pointer"
                  >
                    Revise L{String(item.lessonId).padStart(2, '0')} →
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onLaunchPracticeMode('weak')}
              className="px-4 py-2 rounded-lg bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] transition-colors cursor-pointer"
            >
              Fix My Weaknesses Drill
            </button>
            <button
              type="button"
              onClick={() => onNavigate('errors')}
              className="px-4 py-2 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#A98238] text-xs font-medium text-[#F2EBDD] transition-colors cursor-pointer"
            >
              Open Error Notebook ({activeErrorCount})
            </button>
          </div>
        </div>

        {/* Mock Exams Tracker */}
        <div className="lg:col-span-6 bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
                Official-Format Mock Exams
              </h2>
              <p className="text-xs text-[#A7A29A] mt-0.5">
                110 minutes · Core (25m) + Reading (35m) + Writing (50m)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('assessments')}
              className="text-xs font-medium text-[#D6B15A] hover:text-[#E8D19A] cursor-pointer"
            >
              All Exams →
            </button>
          </div>

          <div className="space-y-2.5">
            {mockSummaries.map((m) => (
              <div
                key={m.id}
                className="bg-[#111214] border border-[#303034] rounded-xl px-4 py-3 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-medium text-[#F2EBDD]">{m.label}</p>
                  {m.latest ? (
                    <p className="text-xs text-[#A7A29A] tabular-nums">
                      Overall {m.latest.overallPercent}% ({getEngiPerformanceBand(m.latest.overallPercent)}) · Weakest: {m.latest.weakestComponent}
                    </p>
                  ) : (
                    <p className="text-xs text-[#A7A29A]">Not attempted yet</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('exam', m.id)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#F2EBDD] cursor-pointer"
                >
                  {m.latest ? 'Retake' : 'Start'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quick Access Tools */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('knowledge-base')}
          className="text-left bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] rounded-2xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <Library className="w-5 h-5 text-[#D6B15A]" />
          <h3 className="text-sm font-semibold text-[#F2EBDD]">Knowledge Base</h3>
          <p className="text-xs text-[#A7A29A] leading-relaxed">
            Search grammar rules, ICAP ECS passing routes, email structures, and exam traps offline.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('writing-workshop')}
          className="text-left bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] rounded-2xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <PenTool className="w-5 h-5 text-[#D6B15A]" />
          <h3 className="text-sm font-semibold text-[#F2EBDD]">Writing Workshop</h3>
          <p className="text-xs text-[#A7A29A] leading-relaxed">
            Draft Parts 1–4 with live word counters, self-assessment checklists, models, and Phrase Library.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('study-plan')}
          className="text-left bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] rounded-2xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <Calendar className="w-5 h-5 text-[#D6B15A]" />
          <h3 className="text-sm font-semibold text-[#F2EBDD]">Rule-Based Study Plan</h3>
          <p className="text-xs text-[#A7A29A] leading-relaxed">
            Follow weekly milestones and rule-based weak-area priorities from Module 1 through Mocks 1–3.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('video-library')}
          className="text-left bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] rounded-2xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <Film className="w-5 h-5 text-[#D6B15A]" />
          <h3 className="text-sm font-semibold text-[#F2EBDD]">My Video Library</h3>
          <p className="text-xs text-[#A7A29A] leading-relaxed">
            Watch all 35 CA Strategic Study ECS course videos in order, linked directly to your 34 lectures.
          </p>
        </button>
      </section>

      {/* Stay Connected with CA Strategic Study */}
      <section className="space-y-4">
        <div className="space-y-1">
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
            Official Learning Community
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#F2EBDD]">
            STAY CONNECTED WITH CA STRATEGIC STUDY
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <YouTubeChannelCard />
          <WhatsAppChannelCard />
        </div>
      </section>

      <footer className="pt-4 border-t border-[#303034] text-xs text-[#A7A29A]">
        {OFFICIAL_ICAP_ECS_GUIDE.disclaimer}
      </footer>
    </div>
  );
}
