import { AlertCircle, BookOpen, CheckCircle2, HelpCircle, Library, PlayCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildStaticMistakeExplanation } from '../services/explanationService';
import type { SkillCategory } from '../types';
import {
  createOptionOrder,
  formatAnswerWithRandomizedLetter,
  getDisplayedOptions,
  loadOptionOrderHistory,
  saveOptionOrderHistory,
  toOriginalOptionIndex,
} from '../utils/mcqRandomizer';

interface Props {
  questionId: string;
  questionText: string;
  studentAnswer: string;
  correctAnswer: string;
  storedExplanation?: string;
  ruleTested?: string;
  topic: string;
  skill: SkillCategory;
  lessonId: number;
  showUrduByDefault?: boolean;
  onOpenLesson?: (lessonId: number) => void;
  onOpenKnowledgeBase?: (topicQuery: string) => void;
}

export function StaticExplanationCard({
  questionId,
  questionText,
  studentAnswer,
  correctAnswer,
  storedExplanation,
  ruleTested,
  topic,
  skill,
  lessonId,
  showUrduByDefault = false,
  onOpenLesson,
  onOpenKnowledgeBase,
}: Props) {
  const details = buildStaticMistakeExplanation({
    questionId,
    questionText,
    studentAnswer,
    correctAnswer,
    storedExplanation,
    ruleTested,
    topic,
    skill,
    lessonId,
  });

  const [showUrdu, setShowUrdu] = useState(showUrduByDefault);
  const [relatedSelectedIdx, setRelatedSelectedIdx] = useState<number | null>(null);

  const relatedQ = details.relatedPracticeQuestion;
  const [relatedOrder, setRelatedOrder] = useState<number[]>(() => {
    if (!relatedQ) return [];
    const prev = loadOptionOrderHistory('static-explain');
    const order = createOptionOrder(relatedQ.options.length, { previousOrder: prev[relatedQ.id] });
    saveOptionOrderHistory({ [relatedQ.id]: order }, 'static-explain');
    return order;
  });

  useEffect(() => {
    if (!relatedQ) {
      setRelatedOrder([]);
      setRelatedSelectedIdx(null);
      return;
    }
    const prev = loadOptionOrderHistory('static-explain');
    const order = createOptionOrder(relatedQ.options.length, { previousOrder: prev[relatedQ.id] });
    saveOptionOrderHistory({ [relatedQ.id]: order }, 'static-explain');
    setRelatedOrder(order);
    setRelatedSelectedIdx(null);
  }, [relatedQ?.id]);

  return (
    <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[#D6B15A] font-semibold">
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>Rule &amp; Mistake Breakdown</span>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#18191C] border border-[#303034] text-[11px] font-mono text-[#E8D19A]">
          {details.ruleTested}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="p-2.5 rounded-lg bg-[#18191C] border border-[#C9534F]/40">
          <span className="text-[11px] uppercase tracking-wider text-[#C9534F] block">Your Answer</span>
          <span className="text-[#F2EBDD] font-medium mt-0.5 block">{details.studentAnswer}</span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#18191C] border border-[#43A779]/40">
          <span className="text-[11px] uppercase tracking-wider text-[#43A779] block">Correct Answer</span>
          <span className="text-[#F2EBDD] font-medium mt-0.5 block">{details.correctAnswer}</span>
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-[#F2EBDD] leading-relaxed">{details.storedExplanation}</p>
        {!details.hasRuleMetadata && (
          <p className="text-[11px] text-[#D69B44]">
            Note: No detailed rule metadata is attached to this archived item; open the linked lesson below to review the full concept.
          </p>
        )}
      </div>

      {details.workedExample && (
        <div className="bg-[#18191C] border border-[#303034] rounded-lg p-3 space-y-1.5">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#D6B15A]">
            Linked Lesson Example ({details.lessonTitle})
          </p>
          <p className="text-[#F2EBDD]">{details.workedExample.question}</p>
          <p className="text-[#43A779]">Answer: {details.workedExample.correctOption}</p>
          <p className="text-[#A7A29A]">{details.workedExample.recognitionTip}</p>
        </div>
      )}

      {details.commonMistakeTip && (
        <div className="bg-[#18191C] border border-[#303034] rounded-lg p-3 space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#D69B44] inline-flex items-center gap-1.5">
            <AlertCircle className="w-3 h-3" />
            Watch Out For This Trap
          </p>
          <p className="text-[#C9534F] line-through">{details.commonMistakeTip.incorrect}</p>
          <p className="text-[#43A779]">Use: {details.commonMistakeTip.correct}</p>
          <p className="text-[#A7A29A]">{details.commonMistakeTip.tip}</p>
        </div>
      )}

      {details.urduClarification && (
        <div>
          <label className="inline-flex items-center gap-2 text-[11px] text-[#A7A29A] cursor-pointer">
            <input
              type="checkbox"
              checked={showUrdu}
              onChange={(e) => setShowUrdu(e.target.checked)}
              className="accent-[#D6B15A]"
            />
            <span>Show Roman Urdu lesson clarification</span>
          </label>
          {showUrdu && (
            <p className="mt-2 p-2.5 rounded-lg bg-[#18191C] border border-[#303034] text-[#E8D19A] leading-relaxed">
              {details.urduClarification}
            </p>
          )}
        </div>
      )}

      {/* Related Unseen Question Mini-Check */}
      {relatedQ && (
        <div className="bg-[#18191C] border border-[#303034] rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#E8D19A] inline-flex items-center gap-1.5">
              <HelpCircle className="w-3 h-3 text-[#D6B15A]" />
              Try a Related Question ({relatedQ.topic})
            </span>
            {relatedSelectedIdx !== null && (
              <button
                type="button"
                onClick={() => {
                  const nextOrder = createOptionOrder(relatedQ.options.length, {
                    previousOrder: relatedOrder,
                  });
                  saveOptionOrderHistory({ [relatedQ.id]: nextOrder }, 'static-explain');
                  setRelatedOrder(nextOrder);
                  setRelatedSelectedIdx(null);
                }}
                className="text-[11px] text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
          <p className="text-[#F2EBDD]">{relatedQ.prompt}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {getDisplayedOptions(relatedQ, relatedOrder).map((opt) => {
              const answered = relatedSelectedIdx !== null;
              const isSelected = relatedSelectedIdx === opt.originalIndex;
              const isCorrect = opt.originalIndex === relatedQ.correctIndex;
              return (
                <button
                  key={`${relatedQ.id}-${opt.originalIndex}`}
                  type="button"
                  disabled={answered}
                  onClick={() =>
                    setRelatedSelectedIdx(
                      toOriginalOptionIndex(
                        relatedOrder,
                        opt.displayedIndex,
                        relatedQ.options.length
                      )
                    )
                  }
                  className={`text-left px-2.5 py-1.5 rounded-lg border transition-colors ${
                    !answered
                      ? 'bg-[#111214] border-[#303034] text-[#F2EBDD] hover:border-[#D6B15A] cursor-pointer'
                      : isCorrect
                        ? 'bg-[#43A779]/15 border-[#43A779] text-[#F2EBDD]'
                        : isSelected
                          ? 'bg-[#C9534F]/15 border-[#C9534F] text-[#F2EBDD]'
                          : 'bg-[#111214] border-[#303034] text-[#A7A29A]'
                  }`}
                >
                  <span className="font-mono text-[#D6B15A] mr-1">{opt.letter}.</span>
                  {opt.text}
                </button>
              );
            })}
          </div>
          {relatedSelectedIdx !== null && (
            <p
              className={`text-[11px] flex items-start gap-1.5 ${
                relatedSelectedIdx === relatedQ.correctIndex ? 'text-[#43A779]' : 'text-[#D69B44]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                {relatedSelectedIdx === relatedQ.correctIndex
                  ? `Correct (${formatAnswerWithRandomizedLetter(relatedQ, relatedOrder, relatedQ.correctIndex)}). `
                  : `Correct answer: ${formatAnswerWithRandomizedLetter(relatedQ, relatedOrder, relatedQ.correctIndex)}. `}
                {relatedQ.explanation}
              </span>
            </p>
          )}
        </div>
      )}

      {/* Action Links */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {onOpenLesson && (
          <button
            type="button"
            onClick={() => onOpenLesson(details.lessonId)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-[#E8D19A] font-medium cursor-pointer whitespace-nowrap"
          >
            <PlayCircle className="w-3.5 h-3.5 text-[#D6B15A]" />
            Open Lesson {String(details.lessonId).padStart(2, '0')}
          </button>
        )}
        {onOpenKnowledgeBase && (
          <button
            type="button"
            onClick={() => onOpenKnowledgeBase(details.topic)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-[#F2EBDD] cursor-pointer whitespace-nowrap"
          >
            <Library className="w-3.5 h-3.5 text-[#D6B15A]" />
            Search Knowledge Base
          </button>
        )}
      </div>
    </div>
  );
}
