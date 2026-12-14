import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { LongTextTask } from '../types';
import { gradeHeadingMatch } from '../utils/scoring';

interface Props {
  task: LongTextTask;
  mode: 'practice' | 'exam';
  answers?: Record<string, string>;
  onChange?: (next: Record<string, string>) => void;
  onChecked?: (correct: number, total: number) => void;
}

export function LongTextMatchWidget({ task, mode, answers, onChange, onChecked }: Props) {
  const [internal, setInternal] = useState<Record<string, string>>(answers || {});
  const [checked, setChecked] = useState(false);

  const selected = answers ?? internal;
  const usedHeadingIds = new Set(Object.values(selected).filter(Boolean));

  const choose = (paragraphId: string, headingId: string) => {
    const next = { ...selected, [paragraphId]: headingId };
    setInternal(next);
    onChange?.(next);
    if (checked) setChecked(false);
  };

  const handleCheck = () => {
    const res = gradeHeadingMatch(task, selected);
    setChecked(true);
    onChecked?.(res.correct, res.total);
  };

  const reset = () => {
    setInternal({});
    onChange?.({});
    setChecked(false);
  };

  const score = checked ? gradeHeadingMatch(task, selected) : null;

  return (
    <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#D6B15A] font-medium">
            Reading Part 4 · Long Text Heading Matching (7 Paragraphs, 8 Headings)
          </p>
          <h4 className="font-display text-xl text-[#F2EBDD] mt-0.5">{task.title}</h4>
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

      {/* Preview Box of All 8 Headings */}
      <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#E8D19A]">
          Available Headings (1 Extra Heading Will Remain Unused)
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          {task.headings.map((h, i) => {
            const isUsed = usedHeadingIds.has(h.id);
            return (
              <div
                key={h.id}
                className={`px-3 py-2 rounded-lg border flex items-start gap-2 ${
                  isUsed
                    ? 'bg-[#202124]/60 border-[#303034] text-[#A7A29A] line-through'
                    : 'bg-[#18191C] border-[#303034] text-[#F2EBDD]'
                }`}
              >
                <span className="font-mono text-[#D6B15A] shrink-0">H{i + 1}.</span>
                <span>{h.text}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Intro Paragraph (0) */}
      <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1.5">
        <p className="text-[11px] uppercase tracking-wider text-[#A7A29A] font-medium">
          Introduction (Paragraph 0 — No Heading Required)
        </p>
        <p className="text-sm text-[#F2EBDD] leading-relaxed">{task.introParagraph}</p>
      </div>

      {/* 7 Numbered Paragraphs */}
      <div className="space-y-4">
        {task.paragraphs.map((para) => {
          const chosenId = selected[para.id] || '';
          const isRight = checked && chosenId === para.correctHeadingId;
          const isWrong = checked && chosenId !== para.correctHeadingId;
          const correctHeading = task.headings.find((h) => h.id === para.correctHeadingId);

          const usedElsewhere = new Map<string, number>();
          for (const otherPara of task.paragraphs) {
            if (otherPara.id === para.id) continue;
            const otherChoice = selected[otherPara.id];
            if (otherChoice) {
              usedElsewhere.set(otherChoice, otherPara.number);
            }
          }

          return (
            <div
              key={para.id}
              className={`rounded-xl p-4 sm:p-5 border space-y-3 ${
                isRight
                  ? 'bg-[#43A779]/10 border-[#43A779]/40'
                  : isWrong
                  ? 'bg-[#CF6666]/10 border-[#CF6666]/40'
                  : 'bg-[#111214] border-[#303034]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-mono uppercase tracking-wider text-[#E8D19A]">
                  Paragraph {para.number}
                </span>
                <select
                  aria-label={`Select heading for Paragraph ${para.number}`}
                  value={chosenId}
                  onChange={(e) => choose(para.id, e.target.value)}
                  className="w-full sm:w-auto sm:max-w-md bg-[#18191C] border border-[#303034] rounded-lg px-3 py-2 text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
                >
                  <option value="">-- Choose heading for Paragraph {para.number} --</option>
                  {task.headings.map((h, i) => {
                    const usedInPara = usedElsewhere.get(h.id);
                    const disabled = usedInPara !== undefined;
                    return (
                      <option key={h.id} value={h.id} disabled={disabled}>
                        H{i + 1}: {h.text}
                        {disabled ? ` (Used in ¶${usedInPara})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <p className="text-sm text-[#F2EBDD] leading-7">{para.text}</p>

              {checked && mode === 'practice' && (
                <div className="pt-2 border-t border-[#303034]/60 text-xs space-y-1">
                  <p className={`flex items-center gap-1.5 font-medium ${isRight ? 'text-[#43A779]' : 'text-[#CF6666]'}`}>
                    {isRight ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                    <span>Correct Heading: {correctHeading?.text}</span>
                  </p>
                  <p className="text-[#A7A29A]">{para.explanation}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {checked && mode === 'practice' && (
        <div className="rounded-xl bg-[#202124] border border-[#303034] p-4 text-xs space-y-1">
          <p className="font-semibold text-[#E8D19A]">
            Unused Distractor Heading: {task.headings.find((h) => h.id === task.extraHeadingId)?.text}
          </p>
          <p className="text-[#A7A29A]">{task.extraHeadingReason}</p>
        </div>
      )}

      {mode === 'practice' && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleCheck}
            className="px-4 py-2 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
          >
            Check All 7 Headings
          </button>
          {score && (
            <p className="text-sm font-medium text-[#E8D19A] tabular-nums">
              Result: {score.correct}/{score.total} headings matched
            </p>
          )}
        </div>
      )}
    </div>
  );
}
