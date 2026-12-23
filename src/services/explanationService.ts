import type { MistakeExplanationDetails, MCQQuestion, SkillCategory } from '../types';
import {
  findProtectedIndexedQuestion,
  getAllProtectedIndexedQuestions,
  getProtectedLesson,
  getProtectedLessons,
} from './protectedContentStore';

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
  let indexedQuestion = findProtectedIndexedQuestion(input.questionId);
  if (!indexedQuestion && input.questionText.trim()) {
    const target = input.questionText.trim().toLowerCase();
    indexedQuestion = getAllProtectedIndexedQuestions().find(
      (q) => q.prompt.trim().toLowerCase() === target
    );
  }
  const resolvedLesson =
    getProtectedLesson(indexedQuestion?.lessonId ?? input.lessonId) ??
    getProtectedLessons().find(
      (l) =>
        indexedQuestion &&
        (l.guidedPractice.some((q) => q.id === indexedQuestion!.id) ||
          l.independentPractice.some((q) => q.id === indexedQuestion!.id) ||
          l.assessmentQuiz.some((q) => q.id === indexedQuestion!.id))
    );
  const lessonId = resolvedLesson?.id ?? input.lessonId;

  const storedExplanation =
    (indexedQuestion?.explanation || input.storedExplanation || '').trim() ||
    'No stored explanation was provided for this item. Open the linked lesson concepts below to review the rule directly.';

  const ruleTested = (indexedQuestion?.ruleTested || input.ruleTested || '').trim();
  const hasRuleMetadata = Boolean(ruleTested || indexedQuestion?.explanation || input.storedExplanation);

  const topicLower = (indexedQuestion?.topic || input.topic || '').toLowerCase();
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
  const allQuestions = getAllProtectedIndexedQuestions();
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
    questionText: indexedQuestion?.prompt || input.questionText,
    studentAnswer: input.studentAnswer,
    correctAnswer:
      indexedQuestion?.options?.[indexedQuestion.correctIndex] || input.correctAnswer,
    storedExplanation,
    ruleTested: ruleTested || 'Rule metadata not tagged for this item',
    topic: indexedQuestion?.topic || input.topic,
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
