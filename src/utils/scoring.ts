import type {
  BackupPayload,
  EngiPerformanceBand,
  ErrorRecord,
  LongTextTask,
  MCQQuestion,
  OpinionMatchTask,
  QuizAttemptRecord,
  SentenceOrderTask,
} from '../types';
import { diffCalendarDays, getLocalDateKey, parseDateKeyToEpochDay, shiftLocalDateKey } from './date';

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function checkWordLimit(
  text: string,
  minWords: number,
  maxWords: number
): { count: number; status: 'empty' | 'below_limit' | 'within_limit' | 'above_limit' } {
  const count = countWords(text);
  if (count === 0) return { count: 0, status: 'empty' };
  if (count < minWords) return { count, status: 'below_limit' };
  if (count > maxWords) return { count, status: 'above_limit' };
  return { count, status: 'within_limit' };
}

/**
 * Engi Premium internal performance bands.
 * Explicitly distinct from official Aptis skill scores or CEFR B1/B2 certification.
 */
export function getEngiPerformanceBand(percentage: number): EngiPerformanceBand {
  if (percentage >= 85) return 'Practice Ready';
  if (percentage >= 75) return 'Consistent';
  if (percentage >= 60) return 'Improving';
  if (percentage >= 45) return 'Developing';
  return 'Foundation';
}

export function gradeMCQSet(
  questions: MCQQuestion[],
  answers: Record<string, number>
): {
  total: number;
  correct: number;
  unanswered: number;
  accuracyPercent: number;
  missed: MCQQuestion[];
  weakTopics: string[];
} {
  let correct = 0;
  let unanswered = 0;
  const missed: MCQQuestion[] = [];
  const topicMissCounts: Record<string, number> = {};

  for (const q of questions) {
    const selected = answers[q.id];
    if (selected === undefined || selected === null) {
      unanswered++;
      missed.push(q);
      topicMissCounts[q.topic] = (topicMissCounts[q.topic] || 0) + 1;
    } else if (selected === q.correctIndex) {
      correct++;
    } else {
      missed.push(q);
      topicMissCounts[q.topic] = (topicMissCounts[q.topic] || 0) + 1;
    }
  }

  const total = questions.length;
  const accuracyPercent = total > 0 ? Math.round((correct / total) * 100) : 0;
  const weakTopics = Object.entries(topicMissCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([topic]) => topic);

  return { total, correct, unanswered, accuracyPercent, missed, weakTopics };
}

/**
 * Grades a 6-sentence Reading Part 2 task (sentence 1 fixed, 5 remaining sentences).
 * studentOrder holds the indices [0..4] referring to task.orderedSentences in the order placed by the student.
 */
export function gradeSentenceOrder(
  task: SentenceOrderTask,
  studentOrder: number[]
): { correctPositions: number; totalPositions: 5; isFullyCorrect: boolean } {
  let correctPositions = 0;
  for (let i = 0; i < 5; i++) {
    if (studentOrder[i] === i) {
      correctPositions++;
    }
  }
  return {
    correctPositions,
    totalPositions: 5,
    isFullyCorrect: correctPositions === 5,
  };
}

export function gradeOpinionMatch(
  task: OpinionMatchTask,
  answers: Record<string, 'A' | 'B' | 'C' | 'D'>
): { correct: number; total: number; accuracyPercent: number } {
  let correct = 0;
  for (const stmt of task.statements) {
    if (answers[stmt.id] === stmt.correctPerson) {
      correct++;
    }
  }
  const total = task.statements.length;
  return {
    correct,
    total,
    accuracyPercent: total > 0 ? Math.round((correct / total) * 100) : 0,
  };
}

export function gradeHeadingMatch(
  task: LongTextTask,
  answers: Record<string, string>
): { correct: number; total: number; accuracyPercent: number } {
  let correct = 0;
  for (const para of task.paragraphs) {
    if (answers[para.id] === para.correctHeadingId) {
      correct++;
    }
  }
  const total = task.paragraphs.length;
  return {
    correct,
    total,
    accuracyPercent: total > 0 ? Math.round((correct / total) * 100) : 0,
  };
}

/**
 * Mechanical word-count & completeness check for writing tasks.
 * Checks word limits and completion only — NOT grammar, register, or examiner quality.
 */
export function computeLocalWritingSelfCheck(responses: {
  part1: string[];
  part2: string;
  part3: string[];
  part4Informal: string;
  part4Formal: string;
}): {
  estimatedPercent: number;
  mechanicalCheckPercent: number;
  disclaimer: string;
  notes: string[];
  wordLimitBreakdown: Array<{
    task: string;
    wordCount: number;
    targetRange: string;
    withinTarget: boolean;
  }>;
} {
  const notes: string[] = [];
  const wordLimitBreakdown: Array<{
    task: string;
    wordCount: number;
    targetRange: string;
    withinTarget: boolean;
  }> = [];
  let earned = 0;
  const max = 100;

  // Part 1: 5 short responses (15 pts). Official Aptis rule marks communicative intelligibility (0–3); Engi pacing tip: 1–5 words.
  responses.part1.forEach((txt, idx) => {
    const wc = countWords(txt);
    const within = wc >= 1 && wc <= 5;
    wordLimitBreakdown.push({
      task: `Part 1 Reply ${idx + 1}`,
      wordCount: wc,
      targetRange: '1–5w (Engi pacing tip)',
      withinTarget: within,
    });
    if (within) {
      earned += 3;
    } else if (wc >= 6 && wc <= 8) {
      earned += 2;
      notes.push(`Part 1 reply ${idx + 1} (${wc}w) is slightly long for pacing—Engi recommends 1–5 words (official rule checks communicative clarity only).`);
    } else if (wc > 8) {
      earned += 1;
      notes.push(`Part 1 reply ${idx + 1} (${wc}w) is an extended sentence—official guidance specifies individual words/short replies.`);
    } else {
      notes.push(`Part 1 reply ${idx + 1} is empty.`);
    }
  });

  // Part 2: 20-30 words (15 pts)
  const p2 = checkWordLimit(responses.part2, 20, 30);
  wordLimitBreakdown.push({
    task: 'Part 2 Short Text',
    wordCount: p2.count,
    targetRange: '20–30w',
    withinTarget: p2.status === 'within_limit',
  });
  if (p2.status === 'within_limit') earned += 15;
  else if (p2.count >= 12) {
    earned += 9;
    notes.push(`Part 2 word count (${p2.count}) is outside the 20–30 word target.`);
  } else {
    notes.push('Part 2 needs a complete 20–30 word response.');
  }

  // Part 3: 3 responses, 30-40 words each (30 pts)
  responses.part3.forEach((txt, idx) => {
    const chk = checkWordLimit(txt, 30, 40);
    wordLimitBreakdown.push({
      task: `Part 3 Question ${idx + 1}`,
      wordCount: chk.count,
      targetRange: '30–40w',
      withinTarget: chk.status === 'within_limit',
    });
    if (chk.status === 'within_limit') earned += 10;
    else if (chk.count >= 18) {
      earned += 6;
      notes.push(`Part 3 Question ${idx + 1} (${chk.count} words) is outside the 30–40 word target.`);
    } else {
      notes.push(`Part 3 Question ${idx + 1} is incomplete.`);
    }
  });

  // Part 4 Informal: 40-50 words (15 pts)
  const p4i = checkWordLimit(responses.part4Informal, 40, 50);
  wordLimitBreakdown.push({
    task: 'Part 4 Informal Email',
    wordCount: p4i.count,
    targetRange: '40–50w',
    withinTarget: p4i.status === 'within_limit',
  });
  if (p4i.status === 'within_limit') earned += 15;
  else if (p4i.count >= 25) {
    earned += 9;
    notes.push(`Part 4 Informal Email (${p4i.count} words) is outside the 40–50 word target.`);
  } else {
    notes.push('Part 4 Informal Email needs 40–50 words.');
  }

  // Part 4 Formal: 120-150 words (25 pts)
  const p4f = checkWordLimit(responses.part4Formal, 120, 150);
  wordLimitBreakdown.push({
    task: 'Part 4 Formal Email',
    wordCount: p4f.count,
    targetRange: '120–150w',
    withinTarget: p4f.status === 'within_limit',
  });
  if (p4f.status === 'within_limit') earned += 25;
  else if (p4f.count >= 80) {
    earned += 15;
    notes.push(`Part 4 Formal Email (${p4f.count} words) is outside the 120–150 word target.`);
  } else {
    notes.push('Part 4 Formal Email needs 120–150 words.');
  }

  const pct = Math.min(max, Math.round(earned));
  return {
    estimatedPercent: pct,
    mechanicalCheckPercent: pct,
    disclaimer:
      'Mechanical word-count and completion check only (NOT grammar, register, or examiner grading). Verify intelligibility, grammar, cohesion, and tone using the Writing Workshop checklist and model answers.',
    notes,
    wordLimitBreakdown,
  };
}

export function resolveLessonIdForTopic(topic: string, skill?: string): number {
  const t = topic.toLowerCase();

  if (t.includes('structure') && (t.includes('exam') || t.includes('icap'))) return 1;
  if (t.includes('diagnostic') || t.includes('baseline')) return 2;

  // Writing & Exam Readiness topics (check specific multi-word topics before generic grammar/reading keywords)
  if (t.includes('paired email')) return 32;
  if (t.includes('writing fundamental') || t.includes('word-count control') || t.includes('rubric')) return 25;
  if (t.includes('writing part 1')) return 26;
  if (t.includes('writing part 2') || t.includes('word limit')) return 27;
  if (t.includes('writing part 3')) return 28;
  if (
    t.includes('advanced writing') ||
    t.includes('advanced sentence building') ||
    t.includes('complex clause') ||
    t.includes('sentence variety')
  ) {
    return 29;
  }
  if (t.includes('informal email')) return 30;
  if (t.includes('formal email') || t.includes('email convention')) return 31;
  if (t.includes('error analysis') || t.includes('trap') || t.includes('error')) return 33;
  if (
    t.includes('final exam') ||
    t.includes('timing & strategy') ||
    t.includes('readiness') ||
    t.includes('mock') ||
    t.includes('exam-day')
  ) {
    return 34;
  }

  // Reading topics
  if (t.includes('reading part 1') || t.includes('sentence comprehension')) return 19;
  if (t.includes('advanced text cohesion') || t.includes('reference chain') || t.includes('paragraph logic')) return 21;
  if (t.includes('reading part 2') || t.includes('ordering')) return 20;
  if (t.includes('reading part 4') || t.includes('heading')) return 23;
  if (t.includes('reading part 3') || t.includes('opinion matching')) return 22;
  if (
    t.includes('timed reading') ||
    (t.includes('reading') && (t.includes('speed') || t.includes('timing') || t.includes('integration')))
  ) {
    return 24;
  }
  if (
    t.includes('reading fundamental') ||
    t.includes('skimming') ||
    t.includes('scanning') ||
    t.includes('paraphrase')
  ) {
    return 18;
  }
  if (t.includes('cohesion')) return skill === 'grammar' || skill === 'writing' ? 29 : 20;

  // Core Grammar topics (Lessons 3–12)
  if (t.includes('sentence construction') || t.includes('parts of speech') || t.includes('subject')) {
    if (t.includes('agreement') || t.includes('question')) return 8;
    return 3;
  }
  if (
    t.includes('article') ||
    t.includes('determiner') ||
    t.includes('noun') ||
    t.includes('uncountable') ||
    t.includes('pronoun')
  ) {
    return 4;
  }
  if (t.includes('present')) return 5;
  if (t.includes('past')) return 6;
  if (t.includes('future')) return 7;
  if (t.includes('agreement') || t.includes('indirect question') || t.includes('question')) return 8;
  if (t.includes('modal') || t.includes('conditional')) return 9;
  if (t.includes('preposition') || t.includes('conjunction') || t.includes('linking') || t.includes('discourse linker')) {
    return 10;
  }
  if (t.includes('adjective') || t.includes('adverb') || t.includes('compar')) return 11;
  if (
    t.includes('passive') ||
    t.includes('reported') ||
    t.includes('relative') ||
    t.includes('gerund') ||
    t.includes('infinitive') ||
    t.includes('advanced grammar')
  ) {
    return 12;
  }

  // Core Vocabulary topics (Lessons 13–17)
  if (t.includes('synonym') || t.includes('antonym') || t.includes('precision meaning')) return 13;
  if (t.includes('definition') || t.includes('workplace')) return 14;
  if (t.includes('word usage') || t.includes('context') || t.includes('confused pair')) return 15;
  if (t.includes('collocation') || t.includes('word pair')) return 16;
  if (t.includes('word famil') || t.includes('phrasal') || t.includes('affix') || t.includes('prefix') || t.includes('suffix')) {
    return 17;
  }

  // Generic writing fallbacks
  if (t.includes('punctuation')) return 29;
  if (t.includes('register')) return 31;
  if (t.includes('proofreading') || t.includes('editing')) return 33;

  if (skill === 'vocabulary') return 14;
  if (skill === 'reading') return 19;
  if (skill === 'writing') return 25;
  return 3;
}

export function computeWeakestTopics(
  errors: ErrorRecord[],
  attempts: QuizAttemptRecord[]
): Array<{ topic: string; skill: string; mistakeCount: number; lessonId: number }> {
  const map = new Map<string, { topic: string; skill: string; mistakeCount: number; lessonId: number }>();

  for (const err of errors) {
    if (err.resolved) continue;
    const key = `${err.skill}:${err.topic}`;
    const resolvedLesson = err.lessonId === 2 ? resolveLessonIdForTopic(err.topic, err.skill) : err.lessonId;
    const existing = map.get(key);
    if (existing) {
      existing.mistakeCount += err.mistakeCount;
    } else {
      map.set(key, {
        topic: err.topic,
        skill: err.skill,
        mistakeCount: err.mistakeCount,
        lessonId: resolvedLesson,
      });
    }
  }

  for (const att of attempts) {
    if (att.accuracyPercent < 75 && att.weakTopics) {
      for (const topic of att.weakTopics) {
        const key = `${att.skill}:${topic}`;
        const existing = map.get(key);
        if (existing) {
          existing.mistakeCount += 1;
        } else {
          map.set(key, {
            topic,
            skill: att.skill === 'mixed' ? 'grammar' : att.skill,
            mistakeCount: 1,
            lessonId: resolveLessonIdForTopic(topic, att.skill),
          });
        }
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.mistakeCount - a.mistakeCount)
    .slice(0, 5);
}

export function computeStudyStreak(isoDates: string[], referenceDate: Date = new Date()): number {
  if (isoDates.length === 0) return 0;
  const validDays = isoDates
    .map((d) => String(d || '').trim().slice(0, 10))
    .filter((d) => parseDateKeyToEpochDay(d) !== null);
  if (validDays.length === 0) return 0;

  const uniqueDays = Array.from(new Set(validDays)).sort().reverse();
  const today = getLocalDateKey(referenceDate);
  const yesterday = shiftLocalDateKey(-1, referenceDate);

  if (uniqueDays[0] !== today && uniqueDays[0] !== yesterday) {
    return 0;
  }

  let streak = 1;
  for (let i = 1; i < uniqueDays.length; i++) {
    if (diffCalendarDays(uniqueDays[i], uniqueDays[i - 1]) === 1) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function validateBackupPayload(data: unknown): { valid: boolean; error?: string; payload?: BackupPayload } {
  if (!isObjectRecord(data)) {
    return { valid: false, error: 'Backup file is not a valid JSON object.' };
  }
  if (data.app !== 'ENGI_PREMIUM') {
    return { valid: false, error: 'This file is not an Engi Premium backup.' };
  }
  if (typeof data.schemaVersion !== 'number' || !Number.isInteger(data.schemaVersion) || data.schemaVersion < 1) {
    return { valid: false, error: 'Missing or invalid backup schema version.' };
  }
  if (data.profile !== null && data.profile !== undefined) {
    if (
      !isObjectRecord(data.profile) ||
      typeof data.profile.fullName !== 'string' ||
      !data.profile.fullName.trim() ||
      typeof data.profile.crn !== 'string' ||
      !data.profile.crn.trim()
    ) {
      return { valid: false, error: 'Backup contains a corrupted student profile record.' };
    }
  }

  const requiredArrays: Array<keyof BackupPayload> = [
    'lessonProgress',
    'quizAttempts',
    'mockAttempts',
    'errorRecords',
    'studentNotes',
    'bookmarks',
    'writingSubmissions',
    'studyActivity',
  ];

  for (const field of requiredArrays) {
    const arr = data[field];
    if (!Array.isArray(arr)) {
      return { valid: false, error: `Backup is missing required array "${field}".` };
    }
    if (!arr.every((item) => isObjectRecord(item))) {
      return { valid: false, error: `Backup contains invalid entries inside "${field}".` };
    }
  }

  if (data.videoProgress !== undefined) {
    if (!Array.isArray(data.videoProgress) || !data.videoProgress.every((item) => isObjectRecord(item))) {
      return { valid: false, error: 'Backup contains invalid entries inside "videoProgress".' };
    }
  }

  if (data.writingDrafts !== undefined) {
    if (!Array.isArray(data.writingDrafts) || !data.writingDrafts.every((item) => isObjectRecord(item))) {
      return { valid: false, error: 'Backup contains invalid entries inside "writingDrafts".' };
    }
  }

  if (data.savedPhrases !== undefined) {
    if (!Array.isArray(data.savedPhrases) || !data.savedPhrases.every((item) => isObjectRecord(item))) {
      return { valid: false, error: 'Backup contains invalid entries inside "savedPhrases".' };
    }
  }

  if (data.vocabularyProgress !== undefined) {
    if (
      !Array.isArray(data.vocabularyProgress) ||
      !data.vocabularyProgress.every(
        (item) =>
          isObjectRecord(item) && typeof item.wordId === 'string' && item.wordId.trim().length > 0
      )
    ) {
      return {
        valid: false,
        error: 'Backup contains invalid entries inside "vocabularyProgress" (missing wordId).',
      };
    }
  }

  if (data.vocabularySaved !== undefined) {
    if (
      !Array.isArray(data.vocabularySaved) ||
      !data.vocabularySaved.every(
        (item) =>
          isObjectRecord(item) && typeof item.wordId === 'string' && item.wordId.trim().length > 0
      )
    ) {
      return {
        valid: false,
        error: 'Backup contains invalid entries inside "vocabularySaved" (missing wordId).',
      };
    }
  }

  if (data.vocabularyReviewHistory !== undefined) {
    if (
      !Array.isArray(data.vocabularyReviewHistory) ||
      !data.vocabularyReviewHistory.every(
        (item) =>
          isObjectRecord(item) && typeof item.wordId === 'string' && item.wordId.trim().length > 0
      )
    ) {
      return {
        valid: false,
        error: 'Backup contains invalid entries inside "vocabularyReviewHistory" (missing wordId).',
      };
    }
  }

  const lessonProgress = data.lessonProgress as Array<Record<string, unknown>>;
  if (lessonProgress.some((r) => typeof r.lessonId !== 'number' || !Number.isFinite(r.lessonId))) {
    return { valid: false, error: 'Backup contains invalid lessonProgress entries (missing numeric lessonId).' };
  }

  const studyActivity = data.studyActivity as Array<Record<string, unknown>>;
  if (
    studyActivity.some(
      (r) => typeof r.date !== 'string' || parseDateKeyToEpochDay(r.date) === null
    )
  ) {
    return { valid: false, error: 'Backup contains invalid studyActivity date keys.' };
  }

  const normalizedPayload: BackupPayload = {
    app: 'ENGI_PREMIUM',
    schemaVersion: Math.max(4, Number(data.schemaVersion)),
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : new Date().toISOString(),
    profile: (data.profile ?? null) as BackupPayload['profile'],
    lessonProgress: data.lessonProgress as BackupPayload['lessonProgress'],
    quizAttempts: data.quizAttempts as BackupPayload['quizAttempts'],
    mockAttempts: data.mockAttempts as BackupPayload['mockAttempts'],
    errorRecords: data.errorRecords as BackupPayload['errorRecords'],
    studentNotes: data.studentNotes as BackupPayload['studentNotes'],
    bookmarks: data.bookmarks as BackupPayload['bookmarks'],
    writingSubmissions: data.writingSubmissions as BackupPayload['writingSubmissions'],
    studyActivity: data.studyActivity as BackupPayload['studyActivity'],
    videoProgress: Array.isArray(payloadVideoProgress(data.videoProgress))
      ? payloadVideoProgress(data.videoProgress)
      : [],
    writingDrafts: Array.isArray(data.writingDrafts)
      ? (data.writingDrafts as unknown as BackupPayload['writingDrafts'])
      : [],
    savedPhrases: Array.isArray(data.savedPhrases)
      ? (data.savedPhrases.filter(
          (p) => p && typeof p === 'object' && typeof (p as Record<string, unknown>).phraseId === 'string'
        ) as unknown as BackupPayload['savedPhrases'])
      : [],
    vocabularyProgress: Array.isArray(data.vocabularyProgress)
      ? (data.vocabularyProgress.filter(
          (v) => v && typeof v === 'object' && typeof (v as Record<string, unknown>).wordId === 'string'
        ) as unknown as BackupPayload['vocabularyProgress'])
      : [],
    vocabularySaved: Array.isArray(data.vocabularySaved)
      ? (data.vocabularySaved.filter(
          (v) => v && typeof v === 'object' && typeof (v as Record<string, unknown>).wordId === 'string'
        ) as unknown as BackupPayload['vocabularySaved'])
      : [],
    vocabularyReviewHistory: Array.isArray(data.vocabularyReviewHistory)
      ? (data.vocabularyReviewHistory.filter(
          (v) => v && typeof v === 'object' && typeof (v as Record<string, unknown>).wordId === 'string'
        ) as unknown as BackupPayload['vocabularyReviewHistory'])
      : [],
  };

  return { valid: true, payload: normalizedPayload };
}

function payloadVideoProgress(raw: unknown): BackupPayload['videoProgress'] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (v) => v && typeof v === 'object' && typeof (v as Record<string, unknown>).videoId === 'string'
  ) as unknown as BackupPayload['videoProgress'];
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createSeededRng(seedInput: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedInput.length; i++) {
    h ^= seedInput.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fisherYatesShuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function selectDailyQuestions(
  pool: readonly MCQQuestion[],
  dateKey: string,
  studentSeed = '',
  count = 10
): MCQQuestion[] {
  if (pool.length === 0) return [];
  const rng = createSeededRng(`daily:${dateKey}:${studentSeed}`);
  const grammar = fisherYatesShuffle(pool.filter((q) => q.skill === 'grammar'), rng);
  const vocab = fisherYatesShuffle(pool.filter((q) => q.skill === 'vocabulary'), rng);
  const reading = fisherYatesShuffle(pool.filter((q) => q.skill === 'reading'), rng);

  const selected: MCQQuestion[] = [];
  const usedIds = new Set<string>();
  const addFrom = (list: MCQQuestion[], target: number) => {
    for (const q of list) {
      if (selected.length >= count) break;
      if (target <= 0) break;
      if (!usedIds.has(q.id)) {
        usedIds.add(q.id);
        selected.push(q);
        target--;
      }
    }
  };

  if (count >= 10) {
    addFrom(grammar, 4);
    addFrom(vocab, 4);
    addFrom(reading, 2);
  }
  if (selected.length < count) {
    const remainder = fisherYatesShuffle(pool, rng);
    addFrom(remainder, count - selected.length);
  }
  return selected.slice(0, count);
}
