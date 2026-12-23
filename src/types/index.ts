export type SkillCategory = 'grammar' | 'vocabulary' | 'reading' | 'writing';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'exam' | 'challenging';

export type EngiPerformanceBand =
  | 'Foundation'
  | 'Developing'
  | 'Improving'
  | 'Consistent'
  | 'Practice Ready';

export interface StudentProfile {
  uid?: string;
  email?: string;
  fullName: string;
  crn: string;
  createdAt: string;
  lastActiveAt: string;
  targetExamDate: string;
  dailyTargetMinutes: number;
  studyPace: 'eight-week' | 'self-paced';
}

export interface LicenceStatus {
  active: boolean;
  mode: 'demo' | 'licensed' | 'locked';
  code?: string;
  planName: string;
  activatedAt?: string;
  expiresAt?: string;
}

export interface ModuleInfo {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  focus: string;
  lessonRange: [number, number];
  skill: SkillCategory | 'foundation' | 'readiness';
}

export interface ConceptBlock {
  heading: string;
  explanation: string;
  urduClarification?: string;
  formula?: string;
  rules?: string[];
  examples?: Array<{
    sentence: string;
    note: string;
    incorrect?: string;
  }>;
  comparisonTable?: {
    headers: string[];
    rows: string[][];
  };
  examTrap?: string;
}

export interface WorkedExample {
  id: string;
  question: string;
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
  reason: string;
  wrongAnalysis: string;
  ruleTested: string;
  recognitionTip: string;
}

export interface MCQQuestion {
  id: string;
  skill: 'grammar' | 'vocabulary' | 'reading';
  subType?:
    | 'grammar_mcq'
    | 'word_matching'
    | 'word_definition'
    | 'word_usage'
    | 'collocation'
    | 'reading_part_1';
  lessonId: number;
  topic: string;
  difficulty: DifficultyLevel;
  prompt: string;
  options: string[];
  correctIndex: number;
  hint?: string;
  explanation: string;
  ruleTested: string;
}

export interface SentenceOrderTask {
  id: string;
  title: string;
  lessonId: number;
  topic: string;
  firstSentence: string;
  /** Correct order of the remaining 5 sentences (indices 0..4) */
  orderedSentences: [string, string, string, string, string];
  /** Deterministic scrambled presentation indices into orderedSentences */
  scrambledOrder: [number, number, number, number, number];
  explanations: [string, string, string, string, string];
}

export interface OpinionMatchTask {
  id: string;
  title: string;
  topic: string;
  lessonId: number;
  people: [
    { id: 'A'; name: string; text: string },
    { id: 'B'; name: string; text: string },
    { id: 'C'; name: string; text: string },
    { id: 'D'; name: string; text: string }
  ];
  statements: Array<{
    id: string;
    text: string;
    correctPerson: 'A' | 'B' | 'C' | 'D';
    evidence: string;
    whyOthersWrong: string;
  }>;
}

export interface LongTextTask {
  id: string;
  title: string;
  topic: string;
  lessonId: number;
  introParagraph: string;
  paragraphs: Array<{
    id: string;
    number: number;
    text: string;
    correctHeadingId: string;
    explanation: string;
  }>;
  /** 8 headings: 7 used + 1 unused extra heading */
  headings: Array<{
    id: string;
    text: string;
  }>;
  extraHeadingId: string;
  extraHeadingReason: string;
}

export interface WritingTaskPrompt {
  id: string;
  part: 1 | 2 | 3 | 4;
  lessonId: number;
  title: string;
  context: string;
  instruction: string;
  minWords: number;
  maxWords: number;
  register: 'short' | 'neutral' | 'informal' | 'formal';
  subQuestions?: string[];
  modelWeak?: string;
  modelAcceptable?: string;
  modelStrong: string;
  modelNotes: string;
}

export interface CommonMistakeItem {
  incorrect: string;
  correct: string;
  why: string;
  tip: string;
}

export interface Lesson {
  id: number;
  numberLabel: string;
  moduleId: number;
  title: string;
  skill: SkillCategory | 'foundation' | 'readiness';
  level: 'Foundation' | 'Intermediate' | 'Exam Mastery';
  estimatedMinutes: number;
  objectives: string[];
  whatYouWillLearn: string[];
  beginnerIntro: string;
  urduIntroNote: string;
  concepts: ConceptBlock[];
  workedExamples: WorkedExample[];
  guidedPractice: MCQQuestion[];
  independentPractice: MCQQuestion[];
  assessmentQuiz: MCQQuestion[];
  commonMistakes: CommonMistakeItem[];
  summaryPoints: string[];
  homework: {
    title: string;
    instructions: string[];
    expectedMinutes: number;
  };
  interactiveReadingTaskIds?: string[];
  interactiveWritingTaskIds?: string[];
  isDiagnostic?: boolean;
}

export interface MockExamDefinition {
  id: 'mock-1' | 'mock-2' | 'mock-3';
  number: 1 | 2 | 3;
  title: string;
  theme: string;
  difficultyLabel: string;
  description: string;
  core: {
    durationMinutes: 25;
    grammarQuestions: MCQQuestion[]; // 25 MCQs (3 options each)
    vocabularyQuestions: MCQQuestion[]; // 25 questions across 4 vocab types
  };
  reading: {
    durationMinutes: 35;
    part1: MCQQuestion[]; // 5 sentences, 3 options each
    part2: [SentenceOrderTask, SentenceOrderTask]; // 2 six-sentence tasks
    part3: OpinionMatchTask; // 4 people, 7 statements
    part4: LongTextTask; // ~750 words, 7 target paragraphs, 8 headings
  };
  writing: {
    durationMinutes: 50;
    context: string;
    changeNotice: string;
    part1: {
      instructions: string;
      messages: [string, string, string, string, string];
      sampleAnswers: [string, string, string, string, string];
    };
    part2: {
      prompt: string;
      minWords: 20;
      maxWords: 30;
      modelAnswer: string;
    };
    part3: {
      instructions: string;
      questions: [string, string, string];
      minWords: 30;
      maxWords: 40;
      modelAnswers: [string, string, string];
    };
    part4: {
      informalPrompt: string;
      informalMinWords: 40;
      informalMaxWords: 50;
      informalModel: string;
      formalPrompt: string;
      formalMinWords: 120;
      formalMaxWords: 150;
      formalModel: string;
    };
  };
}

export interface TermTestDefinition {
  id: 'term-core' | 'term-reading' | 'term-writing';
  title: string;
  component: 'core' | 'reading' | 'writing';
  durationMinutes: number;
  description: string;
  recommendedAfterLesson: number;
}

export interface WritingFeedback {
  taskType: string;
  wordCount: number;
  wordLimit: 'below_limit' | 'within_limit' | 'above_limit' | string;
  taskCompletion: {
    score: number;
    feedback: string;
  };
  criteria: Array<{
    name: string;
    score: number;
    feedback: string;
  }>;
  corrections: Array<{
    original: string;
    corrected: string;
    explanation: string;
  }>;
  strengths: string[];
  mainWeaknesses: string[];
  improvedVersion: string;
  nextExercise: string;
}

export interface LessonProgressRecord {
  lessonId: number;
  visited?: boolean;
  readCompleted: boolean;
  guidedCompleted: boolean;
  independentCompleted: boolean;
  quizCompleted: boolean;
  bestQuizScore: number;
  quizAttempts: number;
  mastered: boolean;
  lastVisitedAt: string;
}

export interface QuizAttemptRecord {
  id?: number;
  source: 'lesson_quiz' | 'practice_arena' | 'diagnostic' | 'term_test' | 'daily_challenge';
  sourceId: string;
  skill: SkillCategory | 'mixed';
  topic: string;
  totalQuestions: number;
  correctCount: number;
  accuracyPercent: number;
  timeSpentSeconds: number;
  completedAt: string;
  weakTopics?: string[];
}

export interface MockAttemptRecord {
  id?: number;
  mockId: 'mock-1' | 'mock-2' | 'mock-3' | 'term-core' | 'term-reading' | 'term-writing';
  title: string;
  completedAt: string;
  totalTimeSeconds: number;
  coreGrammarCorrect?: number;
  coreGrammarTotal?: number;
  coreVocabCorrect?: number;
  coreVocabTotal?: number;
  corePercent?: number;
  readingPart1Correct?: number;
  readingPart2Correct?: number;
  readingPart3Correct?: number;
  readingPart4Correct?: number;
  readingPercent?: number;
  writingRubricPercent?: number;
  writingWordCheckPercent?: number;
  writingWordCheckNotes?: string[];
  writingAiEvaluated?: boolean;
  writingResponses?: Record<string, string>;
  writingFeedbackByPart?: Record<string, WritingFeedback>;
  overallPercent: number;
  weakestComponent: string;
  weakTopics: string[];
  recommendedLessons: number[];
}

export interface ActiveExamSession {
  examId: string;
  startedAt: string;
  currentSection: 'core' | 'reading' | 'writing';
  sectionRemainingSeconds: {
    core: number;
    reading: number;
    writing: number;
  };
  sectionDeadlines?: Partial<Record<'core' | 'reading' | 'writing', number>>;
  coreAnswers: Record<string, number>;
  readingPart1Answers: Record<string, number>;
  mcqOptionOrders?: Record<string, number[]>;
  readingPart2Orders: Record<string, number[]>;
  readingPart3Answers: Record<string, 'A' | 'B' | 'C' | 'D'>;
  readingPart4Answers: Record<string, string>;
  writingAnswers: {
    part1: [string, string, string, string, string];
    part2: string;
    part3: [string, string, string];
    part4Informal: string;
    part4Formal: string;
  };
  updatedAt: string;
}

export interface ErrorRecord {
  id?: number;
  questionId: string;
  skill: SkillCategory;
  topic: string;
  lessonId: number;
  questionText: string;
  studentAnswer: string;
  correctAnswer: string;
  explanation: string;
  mistakeCount: number;
  lastAttemptAt: string;
  resolved: boolean;
  aiFeedback?: WritingFeedback;
}

export interface StudentNoteRecord {
  lessonId: number;
  content: string;
  updatedAt: string;
}

export interface BookmarkRecord {
  id?: number;
  lessonId: number;
  title: string;
  sectionTitle: string;
  createdAt: string;
}

export interface WritingSubmissionRecord {
  id?: number;
  taskType: string;
  promptTitle: string;
  lessonId: number;
  studentText: string;
  wordCount: number;
  feedback?: WritingFeedback;
  createdAt: string;
}

export interface StudyActivityRecord {
  date: string; // YYYY-MM-DD
  minutesStudied: number;
  questionsAnswered: number;
  lessonsTouched: number[];
}

export interface RevisionCard {
  id: string;
  category: 'grammar' | 'vocabulary' | 'collocations' | 'connectors' | 'emails' | 'errors';
  front: string;
  back: string;
  example: string;
  lessonId: number;
}

export type VideoWatchStatus = 'not_started' | 'watching' | 'completed';

export type VideoMatchStatus =
  | 'metadata_matched'
  | 'content_reviewed'
  | 'verified'
  | 'needs_review'
  | 'supplementary'
  | 'unavailable';

export interface YouTubeVideoRecord {
  videoId: string;
  playlistPosition: number;
  title: string;
  url: string;
  thumbnail: string;
  duration: string;
  durationSeconds: number;
  publishedAt: string | null;
  description: string;
  availability: 'public' | 'private' | 'unavailable';
  embeddable: boolean;
  lessonIds: number[];
  matchStatus: VideoMatchStatus;
  topicTag: string;
  matchNote?: string;
}

export interface YouTubePlaylistManifest {
  playlistId: string;
  playlistTitle: string;
  playlistUrl: string;
  channelName: string;
  channelUrl: string;
  channelId?: string;
  inspectedAt: string;
  sourceMethod: string;
  totalVideos: number;
  notes?: string;
  videos: YouTubeVideoRecord[];
}

export interface VideoProgressRecord {
  videoId: string;
  status: VideoWatchStatus;
  watchedSeconds: number;
  durationSeconds: number;
  updatedAt: string;
}

export type ListeningMode = 'full' | 'section' | 'revision';

export interface AudioPreferences {
  speed: number;
  voiceURI: string;
  autoHighlight: boolean;
  lastMode: ListeningMode;
}

export type KnowledgeBaseCategory =
  | 'grammar'
  | 'vocabulary'
  | 'reading'
  | 'writing'
  | 'email-writing'
  | 'english-communication'
  | 'exam-preparation'
  | 'common-mistakes';

export interface KnowledgeBaseExample {
  label?: string;
  incorrect?: string;
  correct: string;
  note: string;
}

export interface KnowledgeBaseArticle {
  id: string;
  title: string;
  category: KnowledgeBaseCategory;
  difficulty: 'Foundation' | 'Intermediate' | 'Exam Mastery';
  tags: string[];
  summary: string;
  explanation: string;
  keyRules: string[];
  examples: KnowledgeBaseExample[];
  examTraps: string[];
  relatedLessonIds: number[];
  relatedPracticeModes: Array<'grammar' | 'vocabulary' | 'collocations' | 'reading' | 'writing'>;
  contentGapNote?: string;
}

export interface WritingDraftRecord {
  id?: number;
  promptId: string;
  part: 1 | 2 | 3 | 4;
  title: string;
  context?: string;
  studentText: string;
  part1Texts?: [string, string, string, string, string];
  part3Texts?: [string, string, string];
  informalText?: string;
  formalText?: string;
  wordCount: number;
  selfChecklist: Record<string, boolean>;
  checklistPercent: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WritingSelfChecklistItem {
  id: string;
  criterion:
    | 'Task completion'
    | 'Grammar'
    | 'Vocabulary'
    | 'Cohesion'
    | 'Punctuation & spelling'
    | 'Register';
  question: string;
  tip: string;
}

export interface SavedPhraseRecord {
  phraseId: string;
  category: string;
  title: string;
  phrase: string;
  contextNote: string;
  savedAt: string;
}

export type ReferenceCategory =
  | 'email-templates'
  | 'openings-closings'
  | 'communicative-functions'
  | 'formal-vocabulary'
  | 'connectors'
  | 'incorrect-vs-improved';

export interface MistakeExplanationDetails {
  questionId: string;
  questionText: string;
  studentAnswer: string;
  correctAnswer: string;
  storedExplanation: string;
  ruleTested: string;
  topic: string;
  skill: SkillCategory;
  lessonId: number;
  lessonTitle: string;
  workedExample?: {
    question: string;
    correctOption: string;
    reason: string;
    recognitionTip: string;
  };
  commonMistakeTip?: CommonMistakeItem;
  urduClarification?: string;
  hasRuleMetadata: boolean;
  relatedPracticeQuestion?: MCQQuestion;
}

export type StudyPriorityLevel = 'high' | 'medium' | 'low';

export interface StudyRecommendation {
  id: string;
  priority: StudyPriorityLevel;
  category:
    | 'weak-skill'
    | 'unresolved-errors'
    | 'schedule-gap'
    | 'mock-readiness'
    | 'writing-practice';
  title: string;
  reason: string;
  metricLabel: string;
  actionLabel: string;
  actionRoute:
    | 'lesson'
    | 'practice'
    | 'vocabulary'
    | 'writing-workshop'
    | 'mocks'
    | 'error-notebook'
    | 'knowledge-base';
  lessonId?: number;
  practiceMode?: 'grammar' | 'vocabulary' | 'collocations' | 'reading' | 'mistakes';
  vocabTab?: 'browse' | 'practice' | 'daily';
  vocabPool?: VocabularyPracticePool;
  vocabFormat?: VocabularyPracticeFormat;
  kbTopic?: string;
}

export interface StudyPlannerReport {
  generatedAt: string;
  hasAnyActivity: boolean;
  recommendations: StudyRecommendation[];
  todaysFocus: StudyRecommendation[];
  recommendedLessonIds: number[];
  suggestedPracticeDrills: Array<{
    label: string;
    reason: string;
    mode: 'grammar' | 'vocabulary' | 'collocations' | 'reading' | 'mistakes';
  }>;
  weeklyRevisionGoals: Array<{
    id: string;
    label: string;
    completed: boolean;
    progressText: string;
  }>;
  skillSnapshot: {
    grammarAccuracy: number | null;
    vocabAccuracy: number | null;
    readingAccuracy: number | null;
    unresolvedErrors: number;
    completedLessons: number;
    totalLessons: number;
    completedMocks: number;
    writingDraftsCount: number;
    activeWeek: number;
    dueVocabularyCount?: number;
    difficultVocabularyCount?: number;
    learnedVocabularyCount?: number;
  };
}

export type VocabularyCategory =
  | 'academic'
  | 'business'
  | 'workplace'
  | 'communication'
  | 'general'
  | 'opinions'
  | 'reading'
  | 'writing'
  | 'phrasal-verbs'
  | 'word-pairs';

export type VocabularyEntryType =
  | 'word'
  | 'phrasal_verb'
  | 'word_pair'
  | 'collocation_expression';

export type VocabularyDifficulty = 'beginner' | 'intermediate' | 'advanced';

export type VocabularyPartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'preposition'
  | 'conjunction'
  | 'phrasal verb'
  | 'phrase'
  | 'word pair';

export interface VocabularyEntry {
  id: string;
  word: string;
  entryType: VocabularyEntryType;
  pronunciation?: string;
  pronunciationGuide?: string;
  partOfSpeech: VocabularyPartOfSpeech;
  definition: string;
  example: string;
  contrastiveExample?: string;
  grammarPattern?: string;
  register?: 'formal' | 'neutral' | 'informal';
  synonyms: string[];
  antonyms: string[];
  collocations: string[];
  wordFamily: string[];
  category: VocabularyCategory;
  level: VocabularyDifficulty;
  tags: string[];
  urduMeaning?: string;
}

export type VocabularyLearningStatus = 'new' | 'learning' | 'known' | 'mastered';

export type VocabularyPracticeFormat =
  | 'word-to-definition'
  | 'definition-to-word'
  | 'synonym-matching'
  | 'antonym-matching'
  | 'contextual-usage'
  | 'collocations'
  | 'word-family'
  | 'phrasal-verbs'
  | 'word-pairs'
  | 'mixed-ecs';

export type VocabularyPracticePool =
  | 'all'
  | 'new'
  | 'learning'
  | 'difficult'
  | 'saved'
  | 'due'
  | 'single';

export interface VocabularyProgressRecord {
  wordId: string;
  status: VocabularyLearningStatus;
  stage: number; // 0..5 spaced repetition box (intervals: 1, 3, 7, 14, 30 days)
  reviewCount: number;
  correctCount: number;
  incorrectCount: number;
  lastReviewedAt?: string;
  nextReviewAt?: string;
  masteredSuggested?: boolean;
  updatedAt: string;
}

export interface VocabularySavedRecord {
  wordId: string;
  savedAt: string;
}

export interface VocabularyReviewHistoryRecord {
  id?: number;
  wordId: string;
  mode: VocabularyPracticeFormat;
  correct: boolean;
  reviewedAt: string;
  previousStage: number;
  nextStage: number;
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  app: 'ENGI_PREMIUM';
  profile: StudentProfile | null;
  lessonProgress: LessonProgressRecord[];
  quizAttempts: QuizAttemptRecord[];
  mockAttempts: MockAttemptRecord[];
  errorRecords: ErrorRecord[];
  studentNotes: StudentNoteRecord[];
  bookmarks: BookmarkRecord[];
  writingSubmissions: WritingSubmissionRecord[];
  studyActivity: StudyActivityRecord[];
  videoProgress?: VideoProgressRecord[];
  writingDrafts?: WritingDraftRecord[];
  savedPhrases?: SavedPhraseRecord[];
  vocabularyProgress?: VocabularyProgressRecord[];
  vocabularySaved?: VocabularySavedRecord[];
  vocabularyReviewHistory?: VocabularyReviewHistoryRecord[];
}
