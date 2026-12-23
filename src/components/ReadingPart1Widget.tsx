import { CheckCircle2, HelpCircle, RotateCcw, XCircle } from 'lucide-react';
import { useState } from 'react';
import { getActiveStorageUid, logMistakeToNotebook, recordStudyActivity } from '../storage/db';
import type { MCQQuestion } from '../types';
import {
  buildOptionOrderMap,
  formatAnswerWithRandomizedLetter,
  getDisplayedOptions,
  loadOptionOrderHistory,
  saveOptionOrderHistory,
  toOriginalOptionIndex,
} from '../utils/mcqRandomizer';
import {
  READING_PART1_SET_SIZE,
  calculateElapsedMinutes,
  clearReadingPart1SetAnswers,
  getReadingPart1Progress,
  sliceReadingPart1Set,
} from '../utils/readingPart1';

interface Props {
  items: MCQQuestion[];
  lessonId?: number;
}

export function ReadingPart1Widget({ items, lessonId = 19 }: Props) {
  const totalSets = Math.max(1, Math.ceil(items.length / READING_PART1_SET_SIZE));
  const [setIdx, setSetIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedBySet, setSubmittedBySet] = useState<Record<number, boolean>>({});
  const [loggedBySet, setLoggedBySet] = useState<Record<number, boolean>>({});
  const [setStartTimes, setSetStartTimes] = useState<Record<number, number>>(() => ({
    0: Date.now(),
  }));
  const [optionOrders, setOptionOrders] = useState<Record<string, number[]>>(() => {
    const uid = getActiveStorageUid();
    const prev = loadOptionOrderHistory(`reading-p1:${lessonId}`, uid);
    const next = buildOptionOrderMap(items, { previousOrders: prev });
    saveOptionOrderHistory(next, `reading-p1:${lessonId}`, uid);
    return next;
  });

  if (items.length === 0) {
    return (
      <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 text-xs text-[#A7A29A]">
        No Reading Part 1 practice questions are currently loaded for this set.
      </div>
    );
  }

  const currentItems = sliceReadingPart1Set(items, setIdx, READING_PART1_SET_SIZE);
  const isSubmitted = Boolean(submittedBySet[setIdx]);
  const { answeredCount, unansweredCount, correctCount, accuracyPercent } = getReadingPart1Progress(
    currentItems,
    answers,
    isSubmitted
  );

  const handleSelect = (qId: string, optIdx: number) => {
    if (isSubmitted) return;
    setAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  const handleCheck = async () => {
    if (currentItems.length === 0 || answeredCount === 0 || isSubmitted) return;
    setSubmittedBySet((prev) => ({ ...prev, [setIdx]: true }));

    if (!loggedBySet[setIdx]) {
      setLoggedBySet((prev) => ({ ...prev, [setIdx]: true }));
      for (const q of currentItems) {
        const picked = answers[q.id];
        if (picked !== undefined && picked !== q.correctIndex) {
          await logMistakeToNotebook({
            questionId: q.id,
            skill: 'reading',
            topic: q.topic,
            lessonId,
            questionText: q.prompt,
            studentAnswer: q.options[picked],
            correctAnswer: q.options[q.correctIndex],
            explanation: q.explanation,
          });
        }
      }
      const startedAt = setStartTimes[setIdx] ?? Date.now();
      const elapsedMins = calculateElapsedMinutes(startedAt, Date.now());
      await recordStudyActivity(elapsedMins, answeredCount, lessonId);
    }
  };

  const handleSwitchSet = (nextSet: number) => {
    setSetIdx(nextSet);
    setSetStartTimes((prev) => (prev[nextSet] ? prev : { ...prev, [nextSet]: Date.now() }));
  };

  const handleResetSet = () => {
    const uid = getActiveStorageUid();
    const prev = loadOptionOrderHistory(`reading-p1:${lessonId}`, uid);
    const reshuffled = buildOptionOrderMap(currentItems, {
      previousOrders: { ...prev, ...optionOrders },
    });
    saveOptionOrderHistory(reshuffled, `reading-p1:${lessonId}`, uid);
    setOptionOrders((curr) => ({ ...curr, ...reshuffled }));
    setAnswers((prevAns) => clearReadingPart1SetAnswers(prevAns, currentItems));
    setSubmittedBySet((prevSub) => ({ ...prevSub, [setIdx]: false }));
    setLoggedBySet((prevLog) => ({ ...prevLog, [setIdx]: false }));
    setSetStartTimes((prevTimes) => ({ ...prevTimes, [setIdx]: Date.now() }));
  };

  return (
    <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-mono text-[#D6B15A]">
            READING PART 1 · INDEPENDENT SENTENCE COMPLETION (5 ITEMS PER SET)
          </p>
          <h3 className="font-display text-xl text-[#F2EBDD] mt-1">
            Practice Set {setIdx + 1} of {totalSets}
          </h3>
          <p className="text-xs text-[#A7A29A] mt-0.5">
            Each sentence stands independently with 3 options. Aim for all 5 correct within 3–4 minutes using Meaning → Collocation → Grammar.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reading Part 1 practice sets">
          {Array.from({ length: totalSets }, (_, idx) => {
            const setDone = Boolean(submittedBySet[idx]);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSwitchSet(idx)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono border cursor-pointer ${
                  setIdx === idx
                    ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A] font-semibold'
                    : setDone
                    ? 'bg-[#43A779]/15 text-[#43A779] border-[#43A779]/50'
                    : 'bg-[#111214] text-[#A7A29A] border-[#303034] hover:text-[#F2EBDD]'
                }`}
              >
                Set {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        {currentItems.map((q, idx) => {
          const picked = answers[q.id];
          const isCorrect = isSubmitted && picked === q.correctIndex;
          return (
            <div key={q.id} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-[#A7A29A]">
                <span className="font-mono text-[#D6B15A]">
                  Sentence {idx + 1} of {currentItems.length}
                </span>
                {isSubmitted && (
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      isCorrect ? 'text-[#43A779]' : 'text-[#CF6666]'
                    }`}
                  >
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />{' '}
                        {picked === undefined ? 'Unanswered' : 'Review Rule'}
                      </>
                    )}
                  </span>
                )}
              </div>

              <p className="text-sm text-[#F2EBDD] leading-relaxed">{q.prompt}</p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {getDisplayedOptions(q, optionOrders[q.id]).map((opt) => {
                  let cls =
                    'bg-[#18191C] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]';
                  if (isSubmitted) {
                    if (opt.originalIndex === q.correctIndex) {
                      cls = 'bg-[#43A779]/15 border-[#43A779] text-[#43A779] font-semibold';
                    } else if (opt.originalIndex === picked) {
                      cls = 'bg-[#CF6666]/15 border-[#CF6666] text-[#CF6666]';
                    }
                  } else if (picked === opt.originalIndex) {
                    cls = 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A] font-semibold';
                  }
                  return (
                    <button
                      key={`${q.id}-${opt.originalIndex}`}
                      type="button"
                      disabled={isSubmitted}
                      onClick={() =>
                        handleSelect(
                          q.id,
                          toOriginalOptionIndex(
                            optionOrders[q.id],
                            opt.displayedIndex,
                            q.options.length
                          )
                        )
                      }
                      className={`p-3 rounded-lg border text-left text-xs sm:text-sm transition-colors cursor-pointer ${cls}`}
                    >
                      {opt.letter}. {opt.text}
                    </button>
                  );
                })}
              </div>

              {isSubmitted && (
                <div className="bg-[#18191C] border border-[#303034] rounded-lg p-3 text-xs space-y-1">
                  <p className="text-[#E8D19A] font-semibold">
                    Answer: {formatAnswerWithRandomizedLetter(q, optionOrders[q.id], q.correctIndex)} ({q.ruleTested})
                  </p>
                  <p className="text-[#F2EBDD] leading-relaxed">{q.explanation}</p>
                </div>
              )}

              {!isSubmitted && q.hint && (
                <p className="text-[11px] text-[#A7A29A] inline-flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-[#D6B15A] shrink-0" />
                  <span>Tip: {q.hint}</span>
                </p>
              )}
            </div>
          );
        })}
      </div>

      {!isSubmitted && answeredCount > 0 && unansweredCount > 0 && (
        <p className="text-[11px] text-[#D69B44]">
          {unansweredCount} question{unansweredCount === 1 ? '' : 's'} still unanswered in Set {setIdx + 1} — you can answer all {currentItems.length} before checking or check partial answers now.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#303034]">
        <div className="flex flex-wrap items-center gap-2.5">
          {!isSubmitted ? (
            <button
              type="button"
              disabled={answeredCount === 0}
              onClick={handleCheck}
              className="px-5 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] disabled:opacity-40 cursor-pointer"
            >
              Check Set {setIdx + 1} ({answeredCount}/{currentItems.length})
            </button>
          ) : (
            <button
              type="button"
              onClick={handleResetSet}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] text-xs text-[#F2EBDD] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry Set {setIdx + 1}
            </button>
          )}
        </div>

        {isSubmitted && (
          <p className="text-xs font-mono text-[#E8D19A] tabular-nums">
            Score: {correctCount}/{currentItems.length} ({accuracyPercent}%)
          </p>
        )}
      </div>
    </div>
  );
}
