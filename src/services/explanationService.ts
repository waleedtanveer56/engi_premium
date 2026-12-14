import { findIndexedQuestion, getAllIndexedQuestions } from '../content/explanations';
import { getLessonById } from '../content/lessons';
import type { MistakeExplanationDetails, MCQQuestion, SkillCategory } from '../types';

export interface MistakeLookupInput {
  questionId: string;
  questionText: string;
  studentAnswer: string;
  correctAnswer: string;
  storedExplanation?: string;
  ruleTested?: string;
  topic: string;
  skill: SkillCategory;
  lessonId: number;
}

export function buildStaticMistakeExplanation(
  input: MistakeLookupInput
): MistakeExplanationDetails {
  const indexed = findIndexedQuestion(input.questionId, input.questionText);
  const resolvedLesson =
    indexed?.lesson ?? getLessonById(indexed?.question.lessonId ?? input.lessonId);
  const lessonId = resolvedLesson?.id ?? input.lessonId;

  const storedExplanation =
    (indexed?.question.explanation || input.storedExplanation || '').trim() ||
    'No stored explanation was provided for this item. Open the linked lesson concepts below to review the rule directly.';

  const ruleTested = (indexed?.question.ruleTested || input.ruleTested || '').trim();
  const hasRuleMetadata = Boolean(ruleTested || indexed?.question.explanation || input.storedExplanation);

  const topicLower = (indexed?.question.topic || input.topic || '').toLowerCase();
  const ruleLower = ruleTested.toLowerCase();

  // Match a relevant worked example from the linked lesson without inventing content
  const matchedWorked = resolvedLesson?.workedExamples.find((ex) => {
    const target = `${ex.ruleTested} ${ex.question} ${ex.reason}`.toLowerCase();
    return (
      (ruleLower && target.includes(ruleLower.split(' ')[0])) ||
      (topicLower && target.includes(topicLower.split(' ')[0]))
    );
  }) ?? resolvedLesson?.workedExamples[0];

  // Match a common mistake tip from the linked lesson
  const matchedCommonMistake = resolvedLesson?.commonMistakes.find((cm) => {
    const combined = `${cm.incorrect} ${cm.correct} ${cm.why} ${cm.tip}`.toLowerCase();
    return (
      (ruleLower && ruleLower.split(/\s+/).some((w) => w.length > 3 && combined.includes(w))) ||
      (topicLower && topicLower.split(/\s+/).some((w) => w.length > 3 && combined.includes(w)))
    );
  }) ?? resolvedLesson?.commonMistakes[0];

  // Find a related unseen MCQ question from the same topic or lesson (different ID)
  const allQuestions = getAllIndexedQuestions();
  const relatedPracticeQuestion: MCQQuestion | undefined =
    allQuestions.find(
      (q) =>
        q.id !== input.questionId &&
        q.topic.toLowerCase() === topicLower &&
        q.skill === (input.skill === 'writing' ? 'grammar' : input.skill)
    ) ??
    allQuestions.find(
      (q) => q.id !== input.questionId && q.lessonId === lessonId
    );

  return {
    questionId: input.questionId,
    questionText: indexed?.question.prompt || input.questionText,
    studentAnswer: input.studentAnswer,
    correctAnswer:
      indexed?.question.options?.[indexed.question.correctIndex] || input.correctAnswer,
    storedExplanation,
    ruleTested: ruleTested || 'Rule metadata not tagged for this item',
    topic: indexed?.question.topic || input.topic,
    skill: input.skill,
    lessonId,
    lessonTitle: resolvedLesson
      ? `${resolvedLesson.numberLabel} — ${resolvedLesson.title}`
      : `Lesson ${String(lessonId).padStart(2, '0')}`,
    workedExample: matchedWorked
      ? {
          question: matchedWorked.question,
          correctOption: matchedWorked.options[matchedWorked.correctIndex],
          reason: matchedWorked.reason,
          recognitionTip: matchedWorked.recognitionTip,
        }
      : undefined,
    commonMistakeTip: matchedCommonMistake,
    urduClarification: resolvedLesson?.urduIntroNote,
    hasRuleMetadata,
    relatedPracticeQuestion,
  };
}
