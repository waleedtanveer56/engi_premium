import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Dumbbell,
  HelpCircle,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { StaticExplanationCard } from '../components/StaticExplanationCard';
import { db } from '../storage/db';
import type { ErrorRecord } from '../types';

interface Props {
  onOpenLesson: (lessonId: number) => void;
  onFixWeaknesses: () => void;
  onOpenKnowledgeBase: (topicQuery: string) => void;
}

type FilterKey = 'active' | 'grammar' | 'vocabulary' | 'reading' | 'writing' | 'repeated' | 'resolved';

export function ErrorNotebookPage({
  onOpenLesson,
  onFixWeaknesses,
  onOpenKnowledgeBase,
}: Props) {
  const [records, setRecords] = useState<ErrorRecord[]>([]);
  const [filter, setFilter] = useState<FilterKey>('active');
  const [urduSupport, setUrduSupport] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});

  const load = async () => {
    const all = await db.errorRecords.orderBy('lastAttemptAt').reverse().toArray();
    setRecords(all);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (filter === 'active') return !r.resolved;
      if (filter === 'resolved') return r.resolved;
      if (filter === 'repeated') return !r.resolved && r.mistakeCount >= 2;
      return !r.resolved && r.skill === filter;
    });
  }, [records, filter]);

  const activeCount = useMemo(() => records.filter((r) => !r.resolved).length, [records]);
  const repeatedCount = useMemo(
    () => records.filter((r) => !r.resolved && r.mistakeCount >= 2).length,
    [records]
  );

  const toggleResolved = async (rec: ErrorRecord) => {
    if (rec.id === undefined) return;
    await db.errorRecords.update(rec.id, { resolved: !rec.resolved });
    await load();
  };

  const toggleExpanded = (id: number | undefined) => {
    if (id === undefined) return;
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#303034]">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
            Targeted Mistake Elimination
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
            Error Notebook
          </h1>
          <p className="text-sm text-[#A7A29A] mt-1">
            Every missed question from lectures, drills, and mocks is recorded here automatically with stored rule breakdowns and linked practice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs text-[#A7A29A] cursor-pointer select-none bg-[#18191C] border border-[#303034] px-3 py-2 rounded-xl">
            <input
              type="checkbox"
              checked={urduSupport}
              onChange={(e) => setUrduSupport(e.target.checked)}
              className="accent-[#D6B15A]"
            />
            <span>Urdu clarification</span>
          </label>
          <button
            type="button"
            onClick={onFixWeaknesses}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer shrink-0"
          >
            <Dumbbell className="w-4 h-4" />
            <span>Fix My Weaknesses</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'active' as FilterKey, label: `All Active (${activeCount})` },
          { id: 'repeated' as FilterKey, label: `Repeated 2+x (${repeatedCount})` },
          { id: 'grammar' as FilterKey, label: 'Grammar' },
          { id: 'vocabulary' as FilterKey, label: 'Vocabulary' },
          { id: 'reading' as FilterKey, label: 'Reading' },
          { id: 'writing' as FilterKey, label: 'Writing' },
          { id: 'resolved' as FilterKey, label: `Resolved (${records.length - activeCount})` },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              filter === f.id
                ? 'bg-[#202124] text-[#E8D19A] border border-[#D6B15A]'
                : 'bg-[#18191C] text-[#A7A29A] border border-[#303034] hover:text-[#F2EBDD]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-8 text-center space-y-3">
          <CheckCircle2 className="w-8 h-8 text-[#43A779] mx-auto" />
          <h2 className="font-display text-xl font-semibold text-[#F2EBDD]">
            {records.length === 0 ? 'Your Error Notebook is Clean' : 'No Mistakes in This Category'}
          </h2>
          <p className="text-sm text-[#A7A29A] max-w-md mx-auto">
            {records.length === 0
              ? 'When you miss a question in any lecture exercise, Practice Arena drill, or Mock Exam, Engi Premium automatically saves it here for revision.'
              : 'Try switching filters above or practise a fresh set in the Practice Arena.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rec) => {
            const expanded = rec.id !== undefined ? Boolean(expandedIds[rec.id]) : false;
            return (
              <div
                key={rec.id}
                className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-mono uppercase text-[#D6B15A]">{rec.skill}</span>
                    <span className="text-[#A7A29A]">{rec.topic}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[#A7A29A]">
                    {rec.mistakeCount >= 2 && (
                      <span className="inline-flex items-center gap-1 text-[#D69B44] font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Missed {rec.mistakeCount}x
                      </span>
                    )}
                    <span>{new Date(rec.lastAttemptAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <p className="text-sm font-medium text-[#F2EBDD] leading-relaxed">
                  {rec.questionText}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-[#111214] border border-[#CF6666]/35 rounded-xl p-3">
                    <span className="text-[#A7A29A] block mb-1">Your Answer</span>
                    <span className="text-[#CF6666] font-medium">{rec.studentAnswer}</span>
                  </div>
                  <div className="bg-[#111214] border border-[#43A779]/35 rounded-xl p-3">
                    <span className="text-[#A7A29A] block mb-1">Correct Answer</span>
                    <span className="text-[#43A779] font-medium">{rec.correctAnswer}</span>
                  </div>
                </div>

                <div className="bg-[#111214] border border-[#303034] rounded-xl p-3.5 text-xs text-[#A7A29A] leading-relaxed">
                  <span className="text-[#E8D19A] font-semibold">Rule Explanation: </span>
                  {rec.explanation}
                </div>

                {expanded && (
                  <StaticExplanationCard
                    questionId={rec.questionId}
                    questionText={rec.questionText}
                    studentAnswer={rec.studentAnswer}
                    correctAnswer={rec.correctAnswer}
                    storedExplanation={rec.explanation}
                    topic={rec.topic}
                    skill={rec.skill}
                    lessonId={rec.lessonId}
                    showUrduByDefault={urduSupport}
                    onOpenLesson={onOpenLesson}
                    onOpenKnowledgeBase={onOpenKnowledgeBase}
                  />
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(rec.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-[#D6B15A]" />
                    <span>
                      {expanded ? 'Hide Full Breakdown' : 'View Rule, Example & Related Practice'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenLesson(rec.lessonId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#A98238] text-xs font-medium text-[#F2EBDD] cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#A7A29A]" />
                    <span>Open Lesson {String(rec.lessonId).padStart(2, '0')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleResolved(rec)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#43A779] text-xs font-medium text-[#A7A29A] hover:text-[#F2EBDD] ml-auto cursor-pointer"
                  >
                    {rec.resolved ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reopen</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#43A779]" />
                        <span>Mark Resolved</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
