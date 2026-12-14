import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { OpinionMatchTask } from '../types';
import { gradeOpinionMatch } from '../utils/scoring';

interface Props {
  task: OpinionMatchTask;
  mode: 'practice' | 'exam';
  answers?: Record<string, 'A' | 'B' | 'C' | 'D'>;
  onChange?: (next: Record<string, 'A' | 'B' | 'C' | 'D'>) => void;
  onChecked?: (correct: number, total: number) => void;
}

const PERSON_IDS: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

export function OpinionMatchWidget({ task, mode, answers, onChange, onChecked }: Props) {
  const [internal, setInternal] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>(answers || {});
  const [checked, setChecked] = useState(false);

  const selected = answers ?? internal;

  const choose = (statementId: string, person: 'A' | 'B' | 'C' | 'D') => {
    const next = { ...selected, [statementId]: person };
    setInternal(next);
    onChange?.(next);
    if (checked) setChecked(false);
  };

  const handleCheck = () => {
    const res = gradeOpinionMatch(task, selected);
    setChecked(true);
    onChecked?.(res.correct, res.total);
  };

  const reset = () => {
    setInternal({});
    onChange?.({});
    setChecked(false);
  };

  const score = checked ? gradeOpinionMatch(task, selected) : null;

  return (
    <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#D6B15A] font-medium">
            Reading Part 3 · Opinion Matching (4 People, 7 Statements)
          </p>
          <h4 className="font-display text-lg text-[#F2EBDD] mt-0.5">{task.title}</h4>
        </div>
        {mode === 'practice' && (
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#202124] border border-[#303034] text-xs text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        )}
      </div>

      {/* Four Opinions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {task.people.map((person) => (
          <div key={person.id} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-[#202124] border border-[#303034] text-xs font-mono text-[#E8D19A] flex items-center justify-center font-semibold">
                {person.id}
              </span>
              <h5 className="text-sm font-semibold text-[#F2EBDD]">{person.name}</h5>
            </div>
            <p className="text-sm text-[#A7A29A] leading-relaxed">{person.text}</p>
          </div>
        ))}
      </div>

      {/* Seven Statements */}
      <div className="space-y-3">
        <p className="text-xs uppercase tracking-wider text-[#A7A29A] font-semibold">
          Match each statement to Person A, B, C, or D (speakers may be selected more than once)
        </p>
        {task.statements.map((stmt, idx) => {
          const picked = selected[stmt.id];
          const isRight = checked && picked === stmt.correctPerson;
          const isWrong = checked && picked !== stmt.correctPerson;
          return (
            <div
              key={stmt.id}
              className={`rounded-xl p-4 border space-y-2.5 ${
                isRight
                  ? 'bg-[#43A779]/10 border-[#43A779]/40'
                  : isWrong
                  ? 'bg-[#CF6666]/10 border-[#CF6666]/40'
                  : 'bg-[#111214] border-[#303034]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm text-[#F2EBDD]">
                  <span className="font-mono text-xs text-[#A7A29A] mr-2 tabular-nums">
                    {idx + 1}.
                  </span>
                  {stmt.text}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  {PERSON_IDS.map((pid) => {
                    const active = picked === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => choose(stmt.id, pid)}
                        className={`w-9 h-9 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                            : 'bg-[#202124] text-[#F2EBDD] border-[#303034] hover:border-[#A98238]'
                        }`}
                      >
                        {pid}
                      </button>
                    );
                  })}
                </div>
              </div>
              {checked && mode === 'practice' && (
                <div className="text-xs space-y-1 pt-1 border-t border-[#303034]/60">
                  <p className={`flex items-center gap-1.5 font-medium ${isRight ? 'text-[#43A779]' : 'text-[#CF6666]'}`}>
                    {isRight ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                    <span>Correct answer: Person {stmt.correctPerson}</span>
                  </p>
                  <p className="text-[#F2EBDD]">{stmt.evidence}</p>
                  <p className="text-[#A7A29A]">{stmt.whyOthersWrong}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {mode === 'practice' && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleCheck}
            className="px-4 py-2 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
          >
            Check All 7 Matches
          </button>
          {score && (
            <p className="text-sm font-medium text-[#E8D19A] tabular-nums">
              Result: {score.correct}/{score.total} statements matched
            </p>
          )}
        </div>
      )}
    </div>
  );
}
