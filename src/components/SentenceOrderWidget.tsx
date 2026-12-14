import { ArrowDown, ArrowUp, CheckCircle2, Lock, RotateCcw, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { SentenceOrderTask } from '../types';
import { gradeSentenceOrder } from '../utils/scoring';

interface Props {
  task: SentenceOrderTask;
  mode: 'practice' | 'exam';
  value?: number[];
  onChange?: (order: number[]) => void;
  onChecked?: (correctPositions: number, total: number) => void;
}

export function SentenceOrderWidget({ task, mode, value, onChange, onChecked }: Props) {
  const [internalOrder, setInternalOrder] = useState<number[]>(() =>
    value && value.length === 5 ? value : [...task.scrambledOrder]
  );
  const [checked, setChecked] = useState(false);

  const order = value && value.length === 5 ? value : internalOrder;

  const updateOrder = (next: number[]) => {
    setInternalOrder(next);
    onChange?.(next);
    if (checked) setChecked(false);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= order.length) return;
    const copy = [...order];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    updateOrder(copy);
  };

  const handleCheck = () => {
    const score = gradeSentenceOrder(task, order).correctPositions;
    setChecked(true);
    onChecked?.(score, 5);
  };

  const reset = () => {
    updateOrder([...task.scrambledOrder]);
    setChecked(false);
  };

  const correctCount = checked ? gradeSentenceOrder(task, order).correctPositions : 0;

  return (
    <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#D6B15A] font-medium">
            Reading Part 2 · Text Cohesion (6 Sentences)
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

      <p className="text-xs text-[#A7A29A]">
        Sentence 1 is locked in position. Move Sentences 2–6 up or down to form one cohesive text.
      </p>

      {/* Fixed Sentence 1 */}
      <div className="rounded-xl bg-[#111214] border border-[#303034] p-4 flex items-start gap-3">
        <div className="shrink-0 w-7 h-7 rounded-lg bg-[#202124] border border-[#303034] flex items-center justify-center text-xs font-mono text-[#E8D19A]">
          1
        </div>
        <div className="flex-1 text-sm text-[#F2EBDD] leading-relaxed">{task.firstSentence}</div>
        <div className="shrink-0 inline-flex items-center gap-1 text-[11px] text-[#A7A29A]">
          <Lock className="w-3.5 h-3.5 text-[#D6B15A]" />
          <span>Fixed</span>
        </div>
      </div>

      {/* Movable Sentences 2..6 */}
      <div className="space-y-2.5">
        {order.map((sentenceIndex, pos) => {
          const isRight = checked && sentenceIndex === pos;
          const isWrong = checked && sentenceIndex !== pos;
          return (
            <div
              key={sentenceIndex}
              className={`rounded-xl p-4 flex items-start gap-3 border transition-colors ${
                isRight
                  ? 'bg-[#43A779]/10 border-[#43A779]/40'
                  : isWrong
                  ? 'bg-[#CF6666]/10 border-[#CF6666]/40'
                  : 'bg-[#111214] border-[#303034]'
              }`}
            >
              <div className="shrink-0 w-7 h-7 rounded-lg bg-[#202124] border border-[#303034] flex items-center justify-center text-xs font-mono text-[#F2EBDD] tabular-nums">
                {pos + 2}
              </div>
              <div className="flex-1 space-y-1.5">
                <p className="text-sm text-[#F2EBDD] leading-relaxed">
                  {task.orderedSentences[sentenceIndex]}
                </p>
                {checked && mode === 'practice' && (
                  <p className={`text-xs flex items-center gap-1.5 ${isRight ? 'text-[#43A779]' : 'text-[#CF6666]'}`}>
                    {isRight ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                    <span>
                      {isRight
                        ? `Correct position (${pos + 2}). ${task.explanations[sentenceIndex]}`
                        : `Belongs in Position ${sentenceIndex + 2}. ${task.explanations[sentenceIndex]}`}
                    </span>
                  </p>
                )}
              </div>
              <div className="shrink-0 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => move(pos, -1)}
                  disabled={pos === 0}
                  aria-label={`Move sentence ${pos + 2} up`}
                  className="p-1.5 rounded-md bg-[#202124] border border-[#303034] text-[#F2EBDD] hover:border-[#D6B15A] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => move(pos, 1)}
                  disabled={pos === order.length - 1}
                  aria-label={`Move sentence ${pos + 2} down`}
                  className="p-1.5 rounded-md bg-[#202124] border border-[#303034] text-[#F2EBDD] hover:border-[#D6B15A] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {mode === 'practice' && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleCheck}
            className="px-4 py-2 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
          >
            Check Sequence
          </button>
          {checked && (
            <p className="text-sm font-medium text-[#E8D19A] tabular-nums">
              Result: {correctCount}/5 positions correct
            </p>
          )}
        </div>
      )}
    </div>
  );
}
