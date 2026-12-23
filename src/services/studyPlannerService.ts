import { EIGHT_WEEK_PLAN } from '../content/modules';
import { getProtectedLessons } from './protectedContentStore';
import type { DiagnosticReportData } from '../storage/preferences';
import type {
  ErrorRecord,
  LessonProgressRecord,
  MockAttemptRecord,
  QuizAttemptRecord,
  StudentProfile,
  StudyActivityRecord,
  StudyPlannerReport,
  StudyRecommendation,
  VocabularyProgressRecord,
  WritingDraftRecord,
  WritingSubmissionRecord,
} from '../types';
import { resolveLessonIdForTopic } from '../utils/scoring';
import { isWordDifficult, isWordDueForRevision } from './vocabularyService';

export interface StudyPlannerInput {
  lessonProgress: LessonProgressRecord[];
  quizAttempts: QuizAttemptRecord[];
  mockAttempts: MockAttemptRecord[];
  errorRecords: ErrorRecord[];
  writingDrafts: WritingDraftRecord[];
  writingSubmissions: WritingSubmissionRecord[];
  studyActivity: StudyActivityRecord[];
  vocabularyProgress?: VocabularyProgressRecord[];
  vocabularySavedCount?: number;
  nowMs?: number;
  diagnosticReport?: DiagnosticReportData | null;
  profile?: StudentProfile | null;
}

function average(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round(nums.reduce((acc, n) => acc + n, 0) / nums.length);
}

export function generateStudyRecommendations(input: StudyPlannerInput): StudyPlannerReport {
  const masteredSet = new Set(
    input.lessonProgress.filter((p) => p.mastered).map((p) => p.lessonId)
  );
  const visitedSet = new Set(input.lessonProgress.map((p) => p.lessonId));
  const unresolvedErrors = input.errorRecords.filter((e) => !e.resolved);

  const vocabProgress = input.vocabularyProgress ?? [];
  const nowMs = input.nowMs ?? Date.now();
  const dueVocabularyCount = vocabProgress.filter((v) => isWordDueForRevision(v, nowMs)).length;
  const difficultVocabularyCount = vocabProgress.filter((v) => isWordDifficult(v)).length;
  const learnedVocabularyCount = vocabProgress.filter(
    (v) => v.status === 'known' || v.status === 'mastered'
  ).length;

  const hasAnyActivity =
    input.lessonProgress.length > 0 ||
    input.quizAttempts.length > 0 ||
    input.mockAttempts.length > 0 ||
    unresolvedErrors.length > 0 ||
    input.writingDrafts.length > 0 ||
    input.writingSubmissions.length > 0 ||
    vocabProgress.length > 0 ||
    Boolean(input.diagnosticReport);

  // Skill accuracies derived deterministically from real attempts + mocks + diagnostic
  const grammarScores = input.quizAttempts
    .filter((a) => a.skill === 'grammar')
    .map((a) => a.accuracyPercent);
  for (const m of input.mockAttempts) {
    if (m.coreGrammarCorrect !== undefined && m.coreGrammarTotal) {
      grammarScores.push(Math.round((m.coreGrammarCorrect / m.coreGrammarTotal) * 100));
    }
  }
  if (grammarScores.length === 0 && input.diagnosticReport) {
    grammarScores.push(input.diagnosticReport.grammarPercent);
  }

  const vocabScores = input.quizAttempts
    .filter((a) => a.skill === 'vocabulary')
    .map((a) => a.accuracyPercent);
  for (const m of input.mockAttempts) {
    if (m.coreVocabCorrect !== undefined && m.coreVocabTotal) {
      vocabScores.push(Math.round((m.coreVocabCorrect / m.coreVocabTotal) * 100));
    }
  }
  if (vocabScores.length === 0 && input.diagnosticReport) {
    vocabScores.push(input.diagnosticReport.vocabPercent);
  }

  const readingScores = input.quizAttempts
    .filter((a) => a.skill === 'reading')
    .map((a) => a.accuracyPercent);
  for (const m of input.mockAttempts) {
    if (m.readingPercent !== undefined) {
      readingScores.push(m.readingPercent);
    }
  }
  if (readingScores.length === 0 && input.diagnosticReport) {
    readingScores.push(input.diagnosticReport.readingPercent);
  }

  const grammarAccuracy = average(grammarScores);
  const vocabAccuracy = average(vocabScores);
  const readingAccuracy = average(readingScores);

  // Determine current active week in 8-week schedule
  const activeWeekObj =
    EIGHT_WEEK_PLAN.find((w) => w.lessonIds.some((id) => !masteredSet.has(id))) ??
    EIGHT_WEEK_PLAN[EIGHT_WEEK_PLAN.length - 1];

  const recommendations: StudyRecommendation[] = [];
  const suggestedPracticeDrills: StudyPlannerReport['suggestedPracticeDrills'] = [];
  const recommendedLessonIds: number[] = [];
  const pushLesson = (id: number) => {
    if (!recommendedLessonIds.includes(id)) recommendedLessonIds.push(id);
  };

  // Rule 1: Diagnostic recommendation if completely fresh
  if (!input.diagnosticReport && !visitedSet.has(2)) {
    pushLesson(2);
    recommendations.push({
      id: 'rec-diagnostic',
      priority: 'high',
      category: 'schedule-gap',
      title: 'Complete Lesson 02 Baseline Diagnostic',
      reason:
        'You have not logged a baseline diagnostic yet. Establishing your Grammar, Vocabulary, and Reading baseline unlocks tailored intervention tracking.',
      metricLabel: 'Baseline missing',
      actionLabel: 'Start Lesson 02',
      actionRoute: 'lesson',
      lessonId: 2,
    });
  }

  const findWeakLessonForSkill = (skillName: 'grammar' | 'vocabulary' | 'reading', fallbackId: number): number => {
    const matchingErr = unresolvedErrors
      .filter((e) => e.skill === skillName)
      .sort((a, b) => b.mistakeCount - a.mistakeCount)[0];
    if (matchingErr) {
      return matchingErr.lessonId === 2
        ? resolveLessonIdForTopic(matchingErr.topic, matchingErr.skill)
        : matchingErr.lessonId;
    }
    const diagLesson = input.diagnosticReport?.recommendedLessons?.find((id) => {
      if (skillName === 'grammar') return id >= 3 && id <= 12;
      if (skillName === 'vocabulary') return id >= 13 && id <= 17;
      return id >= 18 && id <= 24;
    });
    return diagLesson ?? fallbackId;
  };

  // Rule 2: Weak skill thresholds (< 60% high priority, < 75% medium)
  if (grammarAccuracy !== null && grammarAccuracy < 75) {
    const priority = grammarAccuracy < 60 ? 'high' : 'medium';
    const targetGrammarLesson = findWeakLessonForSkill('grammar', 5);
    pushLesson(targetGrammarLesson);
    const targetLessonMeta = getProtectedLessons().find((l) => l.id === targetGrammarLesson);
    recommendations.push({
      id: 'rec-weak-grammar',
      priority,
      category: 'weak-skill',
      title:
        grammarAccuracy < 60
          ? 'Urgent Grammar Foundations Review (< 60%)'
          : 'Strengthen Core Grammar Accuracy',
      reason: `Your recorded Grammar average is ${grammarAccuracy}%. Revisit ${
        targetLessonMeta ? `${targetLessonMeta.numberLabel} (${targetLessonMeta.title})` : 'core grammar rules'
      }, then complete a 10-question Grammar Drill.`,
      metricLabel: `Grammar avg: ${grammarAccuracy}%`,
      actionLabel: `Open Lesson ${String(targetGrammarLesson).padStart(2, '0')}`,
      actionRoute: 'lesson',
      lessonId: targetGrammarLesson,
    });
    suggestedPracticeDrills.push({
      label: 'Grammar MCQ Drill',
      reason: `Grammar average is ${grammarAccuracy}% (target ≥ 75%).`,
      mode: 'grammar',
    });
  }

  if (dueVocabularyCount > 0) {
    recommendations.push({
      id: 'rec-vocab-due',
      priority: dueVocabularyCount >= 5 ? 'high' : 'medium',
      category: 'weak-skill',
      title: `Complete ${dueVocabularyCount} Due Spaced-Revision Word(s)`,
      reason:
        'Spaced repetition intervals lock difficult ICAP ECS terms into long-term recall before exam week. Review your due queue now.',
      metricLabel: `${dueVocabularyCount} words due`,
      actionLabel: 'Practise Due Words',
      actionRoute: 'vocabulary',
      vocabTab: 'practice',
      vocabPool: 'due',
      vocabFormat: 'mixed-ecs',
    });
  } else if (difficultVocabularyCount > 0) {
    recommendations.push({
      id: 'rec-vocab-difficult',
      priority: 'medium',
      category: 'weak-skill',
      title: `Re-Drill ${difficultVocabularyCount} Difficult Vocabulary Word(s)`,
      reason:
        'Words you missed in earlier drills benefit from a targeted contextual and definition quiz.',
      metricLabel: `${difficultVocabularyCount} difficult`,
      actionLabel: 'Drill Difficult Words',
      actionRoute: 'vocabulary',
      vocabTab: 'practice',
      vocabPool: 'difficult',
      vocabFormat: 'mixed-ecs',
    });
  }

  if (vocabAccuracy !== null && vocabAccuracy < 75) {
    const priority = vocabAccuracy < 60 ? 'high' : 'medium';
    const targetVocabLesson = findWeakLessonForSkill('vocabulary', 16);
    pushLesson(targetVocabLesson);
    recommendations.push({
      id: 'rec-weak-vocab',
      priority,
      category: 'weak-skill',
      title:
        vocabAccuracy < 60
          ? 'Vocabulary & Collocations Boost Needed (< 60%)'
          : 'Sharpen Business Collocations & Register Pairs',
      reason: `Your Vocabulary average sits at ${vocabAccuracy}%. Revise Lesson ${String(targetVocabLesson).padStart(
        2,
        '0'
      )} and practise word pairs, collocations, and contextual vocabulary clues.`,
      metricLabel: `Vocabulary avg: ${vocabAccuracy}%`,
      actionLabel: 'Practise Collocations',
      actionRoute: 'practice',
      practiceMode: 'collocations',
    });
    suggestedPracticeDrills.push({
      label: 'Collocations & Word Pairs Drill',
      reason: `Vocabulary average is ${vocabAccuracy}% (target ≥ 75%).`,
      mode: 'collocations',
    });
  }

  if (readingAccuracy !== null && readingAccuracy < 75) {
    const priority = readingAccuracy < 60 ? 'high' : 'medium';
    const targetReadingLesson = findWeakLessonForSkill('reading', 19);
    pushLesson(targetReadingLesson);
    recommendations.push({
      id: 'rec-weak-reading',
      priority,
      category: 'weak-skill',
      title:
        readingAccuracy < 60
          ? 'Reading Comprehension Recovery (< 60%)'
          : 'Build Speed Across Reading Parts 1–4',
      reason: `Your Reading average is ${readingAccuracy}%. Focus on Lesson ${String(targetReadingLesson).padStart(
        2,
        '0'
      )} plus paraphrase clues, pronoun linking in Part 2, and heading matching in Part 4.`,
      metricLabel: `Reading avg: ${readingAccuracy}%`,
      actionLabel: 'Practise Reading',
      actionRoute: 'practice',
      practiceMode: 'reading',
    });
    suggestedPracticeDrills.push({
      label: 'Reading Tactics Drill',
      reason: `Reading average is ${readingAccuracy}% (target ≥ 75%).`,
      mode: 'reading',
    });
  }

  // Rule 3: Repeated unresolved mistakes (>= 2 on same topic or >= 3 unresolved overall)
  const topicErrors = new Map<string, { count: number; lessonId: number; skill: string }>();
  for (const err of unresolvedErrors) {
    const curr = topicErrors.get(err.topic);
    if (curr) {
      curr.count += Math.max(1, err.mistakeCount);
    } else {
      topicErrors.set(err.topic, {
        count: Math.max(1, err.mistakeCount),
        lessonId: err.lessonId,
        skill: err.skill,
      });
    }
  }

  const repeatedTopic = Array.from(topicErrors.entries()).sort((a, b) => b[1].count - a[1].count)[0];
  if (repeatedTopic && repeatedTopic[1].count >= 2) {
    const targetRepeatedLesson =
      repeatedTopic[1].lessonId === 2
        ? resolveLessonIdForTopic(repeatedTopic[0], repeatedTopic[1].skill)
        : repeatedTopic[1].lessonId;
    pushLesson(targetRepeatedLesson);
    recommendations.push({
      id: 'rec-repeated-errors',
      priority: 'high',
      category: 'unresolved-errors',
      title: `Resolve Repeated Errors in "${repeatedTopic[0]}"`,
      reason: `You have ${repeatedTopic[1].count} logged error occurrences on this topic. Review the static rule breakdown in your Error Notebook and clear them via Fix My Weaknesses.`,
      metricLabel: `${repeatedTopic[1].count} unresolved hits`,
      actionLabel: 'Open Error Notebook',
      actionRoute: 'error-notebook',
    });
    suggestedPracticeDrills.push({
      label: 'Fix My Weaknesses Drill',
      reason: `${unresolvedErrors.length} unresolved mistake(s) logged in your Error Notebook.`,
      mode: 'mistakes',
    });
  } else if (unresolvedErrors.length > 0) {
    recommendations.push({
      id: 'rec-open-errors',
      priority: 'medium',
      category: 'unresolved-errors',
      title: `Review ${unresolvedErrors.length} Open Error Notebook Item(s)`,
      reason:
        'Clearing logged mistakes promptly prevents the same grammar or vocabulary slip from reappearing in timed mocks.',
      metricLabel: `${unresolvedErrors.length} open errors`,
      actionLabel: 'Review Mistakes',
      actionRoute: 'error-notebook',
    });
  }

  // Rule 4: Next unmastered lesson in active 8-week schedule
  const nextLessonId = activeWeekObj.lessonIds.find((id) => !masteredSet.has(id));
  if (nextLessonId !== undefined) {
    const nextLesson = getProtectedLessons().find((l) => l.id === nextLessonId);
    pushLesson(nextLessonId);
    recommendations.push({
      id: `rec-next-lesson-${nextLessonId}`,
      priority: recommendations.length === 0 ? 'high' : 'medium',
      category: 'schedule-gap',
      title: `Continue Week ${activeWeekObj.week}: ${nextLesson?.numberLabel ?? `Lesson ${nextLessonId}`}`,
      reason: nextLesson
        ? `Complete "${nextLesson.title}" (${nextLesson.estimatedMinutes} min) to advance Week ${activeWeekObj.week}: ${activeWeekObj.title}.`
        : 'Advance your next scheduled syllabus lecture.',
      metricLabel: `Week ${activeWeekObj.week} target`,
      actionLabel: `Open ${nextLesson?.numberLabel ?? 'Lesson'}`,
      actionRoute: 'lesson',
      lessonId: nextLessonId,
    });
  }

  // Rule 5: Writing Workshop practice check
  const writingCount = input.writingDrafts.length + input.writingSubmissions.length;
  if (writingCount === 0) {
    pushLesson(31);
    recommendations.push({
      id: 'rec-writing-start',
      priority: 'medium',
      category: 'writing-practice',
      title: 'Draft a Timed Email in Writing Workshop',
      reason:
        'You have zero Writing Workshop drafts saved yet. Practise Part 4 (Informal 40–50w & Formal 120–150w), check off the manual proofreading list, and compare with model answers.',
      metricLabel: '0 drafts saved',
      actionLabel: 'Open Writing Workshop',
      actionRoute: 'writing-workshop',
    });
  }

  // Rule 6: Mock Exam Readiness
  const completedMockIds = new Set(input.mockAttempts.map((m) => m.mockId));
  const fullMocksDone = ['mock-1', 'mock-2', 'mock-3'].filter((id) =>
    completedMockIds.has(id as MockAttemptRecord['mockId'])
  ).length;
  const latestMock = input.mockAttempts[input.mockAttempts.length - 1];

  if (latestMock && latestMock.overallPercent < 65) {
    for (const lid of latestMock.recommendedLessons.slice(0, 2)) pushLesson(lid);
    recommendations.push({
      id: 'rec-mock-remediation',
      priority: 'high',
      category: 'mock-readiness',
      title: `Review Weakest Area From ${latestMock.title}`,
      reason: `Your latest objective simulation score was ${latestMock.overallPercent}% (weakest: ${latestMock.weakestComponent}). Remediate weak topics before taking the next full mock.`,
      metricLabel: `Last mock: ${latestMock.overallPercent}%`,
      actionLabel: 'Open Knowledge Base',
      actionRoute: 'knowledge-base',
      kbTopic: latestMock.weakTopics[0] || latestMock.weakestComponent,
    });
  } else if (masteredSet.size >= 15 && fullMocksDone === 0) {
    recommendations.push({
      id: 'rec-take-mock-1',
      priority: 'medium',
      category: 'mock-readiness',
      title: 'Attempt Full Timed Mock Examination 1 (110 min)',
      reason:
        'You have built substantial lesson mastery. Benchmark stamina across Core (25m), Reading (35m), and Writing (50m).',
      metricLabel: `${masteredSet.size}/34 mastered`,
      actionLabel: 'Go to Mocks Hub',
      actionRoute: 'mocks',
    });
  }

  // Fallback drills if user has strong scores everywhere
  if (suggestedPracticeDrills.length === 0) {
    suggestedPracticeDrills.push(
      {
        label: 'Grammar Accuracy Drill',
        reason: 'Maintain B2 speed on Core 3-option sentence grammar.',
        mode: 'grammar',
      },
      {
        label: 'Vocabulary Usage Drill',
        reason: 'Keep synonyms, definitions, and register sharp.',
        mode: 'vocabulary',
      }
    );
  }

  const priorityOrder = { high: 0, medium: 1, low: 2 };
  const sortedRecs = [...recommendations].sort(
    (a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]
  );

  // Weekly revision goals for active week
  const weekCompleted = activeWeekObj.lessonIds.filter((id) => masteredSet.has(id)).length;
  const weeklyRevisionGoals: StudyPlannerReport['weeklyRevisionGoals'] = [
    {
      id: 'goal-week-lessons',
      label: `Master all Week ${activeWeekObj.week} lectures (${activeWeekObj.title})`,
      completed: weekCompleted === activeWeekObj.lessonIds.length,
      progressText: `${weekCompleted}/${activeWeekObj.lessonIds.length} lectures`,
    },
    {
      id: 'goal-errors',
      label: 'Clear unresolved items in Error Notebook',
      completed: unresolvedErrors.length === 0 && input.errorRecords.length > 0,
      progressText:
        unresolvedErrors.length === 0
          ? '0 open errors'
          : `${unresolvedErrors.length} open`,
    },
    {
      id: 'goal-writing',
      label: 'Complete at least 1 checked draft in Writing Workshop',
      completed: writingCount >= 1,
      progressText: `${writingCount} draft(s)`,
    },
    {
      id: 'goal-assessment',
      label: 'Complete at least 1 Term Test or Full Mock Examination',
      completed: input.mockAttempts.length >= 1,
      progressText: `${input.mockAttempts.length} completed`,
    },
    {
      id: 'goal-vocabulary',
      label: 'Practise Vocabulary Library words and clear due revisions',
      completed: learnedVocabularyCount >= 10 && dueVocabularyCount === 0,
      progressText:
        dueVocabularyCount > 0
          ? `${dueVocabularyCount} due (${learnedVocabularyCount} learned)`
          : `${learnedVocabularyCount} learned`,
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    hasAnyActivity,
    recommendations: sortedRecs,
    todaysFocus: sortedRecs.slice(0, 3),
    recommendedLessonIds,
    suggestedPracticeDrills,
    weeklyRevisionGoals,
    skillSnapshot: {
      grammarAccuracy,
      vocabAccuracy,
      readingAccuracy,
      unresolvedErrors: unresolvedErrors.length,
      completedLessons: masteredSet.size,
      totalLessons: getProtectedLessons().length || 34,
      completedMocks: fullMocksDone,
      writingDraftsCount: writingCount,
      activeWeek: activeWeekObj.week,
      dueVocabularyCount,
      difficultVocabularyCount,
      learnedVocabularyCount,
    },
  };
}
