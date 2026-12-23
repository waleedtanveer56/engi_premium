import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getProtectedMocks } from '../services/protectedContentStore';
import { OFFICIAL_ICAP_ECS_GUIDE, TERM_TESTS } from '../content/modules';
import { db } from '../storage/db';
import type { ActiveExamSession, MockAttemptRecord } from '../types';
import { getEngiPerformanceBand } from '../utils/scoring';

interface Props {
  onStartExam: (examId: string) => void;
}

export function AssessmentsHubPage({ onStartExam }: Props) {
  const [attempts, setAttempts] = useState<MockAttemptRecord[]>([]);
  const [activeSessions, setActiveSessions] = useState<Record<string, ActiveExamSession>>({});

  useEffect(() => {
    const load = async () => {
      const [att, sess] = await Promise.all([
        db.mockAttempts.orderBy('completedAt').reverse().toArray(),
        db.activeExamSessions.toArray(),
      ]);
      setAttempts(att);
      const map: Record<string, ActiveExamSession> = {};
      for (const s of sess) map[s.examId] = s;
      setActiveSessions(map);
    };
    load();
  }, []);

  const mockComparisonData = getProtectedMocks().map((m) => {
    const latest = attempts.find((a) => a.mockId === m.id);
    return {
      name: `Mock ${m.number}`,
      Core: latest?.corePercent ?? 0,
      Reading: latest?.readingPercent ?? 0,
      WordCheck: latest?.writingWordCheckPercent ?? latest?.writingRubricPercent ?? 0,
      attempted: Boolean(latest),
    };
  });

  const hasAnyMockAttempt = mockComparisonData.some((d) => d.attempted);

  const discardSession = async (examId: string) => {
    await db.activeExamSessions.delete(examId);
    setActiveSessions((prev) => {
      const copy = { ...prev };
      delete copy[examId];
      return copy;
    });
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
          Timed Computer-Based Assessments
        </p>
        <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
          Term Tests & Three Full 110-Minute Mock Examinations
        </h1>
        <p className="text-sm text-[#A7A29A] mt-1">
          Every examination follows official ICAP ECS timing with automatic progress recovery if your browser refreshes.
        </p>
      </div>

      {/* 3 Full 110-Minute Mocks */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#303034] pb-2">
          <h2 className="font-display text-xl text-[#E8D19A]">
            Three Complete Independent ICAP-Style Mocks (110 Minutes Each)
          </h2>
          <span className="text-xs font-mono text-[#A7A29A]">Core 25m · Reading 35m · Writing 50m</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {getProtectedMocks().map((mock) => {
            const latest = attempts.find((a) => a.mockId === mock.id);
            const inProgress = activeSessions[mock.id];
            return (
              <div
                key={mock.id}
                className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#D6B15A]">MOCK 0{mock.number}</span>
                    <span className="text-[#A7A29A] inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      110 min
                    </span>
                  </div>
                  <h3 className="font-display text-lg text-[#F2EBDD]">{mock.title}</h3>
                  <p className="text-xs text-[#E8D19A] font-medium">Theme: {mock.theme}</p>
                  <p className="text-xs text-[#A7A29A] leading-relaxed">{mock.description}</p>

                  {latest && (
                    <div className="bg-[#111214] border border-[#303034] rounded-xl p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[#43A779] inline-flex items-center gap-1 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Latest: {latest.overallPercent}%
                        </span>
                        <span className="text-[#E8D19A]">{getEngiPerformanceBand(latest.overallPercent)}</span>
                      </div>
                      <p className="text-[#A7A29A] font-mono text-[11px] tabular-nums">
                        {latest.corePercent !== undefined ? `Core ${latest.corePercent}%` : ''}
                        {latest.corePercent !== undefined && latest.readingPercent !== undefined ? ' · ' : ''}
                        {latest.readingPercent !== undefined ? `Read ${latest.readingPercent}%` : ''}
                        {(latest.corePercent !== undefined || latest.readingPercent !== undefined) &&
                        (latest.writingRubricPercent !== undefined || latest.writingWordCheckPercent !== undefined)
                          ? ' · '
                          : ''}
                        {latest.writingWordCheckPercent !== undefined
                          ? `Word Check ${latest.writingWordCheckPercent}%`
                          : latest.writingRubricPercent !== undefined
                          ? `Saved Check ${latest.writingRubricPercent}%`
                          : ''}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onStartExam(mock.id)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>{inProgress ? 'Resume In-Progress Mock' : latest ? 'Retake Full Mock' : `Start Mock ${mock.number}`}</span>
                  </button>
                  {inProgress && (
                    <button
                      type="button"
                      onClick={() => discardSession(mock.id)}
                      className="w-full py-1.5 text-xs text-[#A7A29A] hover:text-[#CF6666] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Discard saved session & start fresh
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Cross-Mock Progression Chart */}
      <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl text-[#F2EBDD]">Cross-Mock Performance Comparison</h2>
            <p className="text-xs text-[#A7A29A]">
              Tracks Core, Reading, and Writing word-limit completion across Mock 1, Mock 2, and Mock 3.
            </p>
          </div>
          <span className="text-[11px] text-[#A7A29A]">Engi Practice Benchmarks (%)</span>
        </div>

        {hasAnyMockAttempt ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mockComparisonData}>
                <CartesianGrid stroke="var(--engi-border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" stroke="var(--engi-text-secondary)" tick={{ fill: 'var(--engi-text-secondary)' }} fontSize={12} />
                <YAxis domain={[0, 100]} stroke="var(--engi-text-secondary)" tick={{ fill: 'var(--engi-text-secondary)' }} fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--engi-bg-card)',
                    border: '1px solid var(--engi-border)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--engi-text-primary)',
                  }}
                />
                <Bar dataKey="Core" fill="var(--engi-gold-solid)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Reading" fill="var(--engi-success-solid)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="WordCheck" name="Writing Word-Check" fill="var(--engi-chart-gold-light)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="bg-[#111214] border border-[#303034] rounded-xl p-6 text-center text-xs text-[#A7A29A]">
            Complete Mock 1 to see your live Core, Reading, and Writing comparison chart here.
          </div>
        )}
      </section>

      {/* 3 Term Tests */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#303034] pb-2">
          <h2 className="font-display text-xl text-[#E8D19A]">
            Three Milestone Term Examinations
          </h2>
          <span className="text-xs text-[#A7A29A]">Recommended after Modules 3, 4, and 5</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {TERM_TESTS.map((tt) => {
            const latest = attempts.find((a) => a.mockId === tt.id);
            const inProgress = activeSessions[tt.id];
            return (
              <div key={tt.id} className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-[#D6B15A] uppercase">{tt.component}</span>
                    <span className="text-[#A7A29A] tabular-nums">{tt.durationMinutes} min</span>
                  </div>
                  <h3 className="text-base font-semibold text-[#F2EBDD]">{tt.title}</h3>
                  <p className="text-xs text-[#A7A29A] leading-relaxed">{tt.description}</p>
                  <p className="text-[11px] text-[#E8D19A]">
                    Recommended after Lesson {tt.recommendedAfterLesson}
                    {latest ? ` · Latest: ${latest.overallPercent}%` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartExam(tt.id)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>{inProgress ? 'Resume Term Test' : `Start ${tt.title.split('—')[0].trim()}`}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Attempt History */}
      {attempts.length > 0 && (
        <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-3">
          <h2 className="font-display text-lg text-[#F2EBDD] flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#D6B15A]" />
            Completed Assessment History
          </h2>
          <div className="divide-y divide-[#303034]/60">
            {attempts.slice(0, 8).map((a) => (
              <div key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#F2EBDD]">{a.title}</p>
                  <p className="text-[#A7A29A]">
                    {new Date(a.completedAt).toLocaleDateString()} · Weakest: {a.weakestComponent}
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <p className="text-sm font-semibold text-[#E8D19A]">
                    {a.overallPercent}% · {getEngiPerformanceBand(a.overallPercent)}
                  </p>
                  <p className="text-[11px] text-[#A7A29A]">
                    {a.corePercent !== undefined ? `Core ${a.corePercent}% ` : ''}
                    {a.readingPercent !== undefined ? `· Read ${a.readingPercent}% ` : ''}
                    {a.writingWordCheckPercent !== undefined
                      ? `· Word Check ${a.writingWordCheckPercent}%`
                      : a.writingRubricPercent !== undefined
                      ? `· Saved Check ${a.writingRubricPercent}%`
                      : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <p className="text-xs text-[#A7A29A] leading-relaxed">{OFFICIAL_ICAP_ECS_GUIDE.disclaimer}</p>
    </div>
  );
}
