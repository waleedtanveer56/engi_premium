import type { MCQQuestion, MockExamDefinition } from '../../types';
import { CORE_GRAMMAR_BANK, CORE_VOCABULARY_BANK } from '../question-banks/coreQuestionBank';
import {
  READING_PART1_BANK,
  READING_PART2_TASKS,
  READING_PART3_TASKS,
  READING_PART4_TASKS,
} from '../question-banks/readingTasks';

/**
 * Term Test 1 (Core — 25 min): 25 Grammar + 25 Vocabulary items curated across all lessons
 * Term Test 2 (Reading — 35 min): Dedicated Part 1 (5) + Part 2 (2x6) + Part 3 (4/7) + Part 4 (7/8)
 * Term Test 3 (Writing — 50 min): Dedicated unified theme ("ICAP Career & Communication Society")
 */
export interface TermExamPackage {
  id: 'term-core' | 'term-reading' | 'term-writing';
  title: string;
  component: 'core' | 'reading' | 'writing';
  durationMinutes: number;
  description: string;
  core?: MockExamDefinition['core'];
  reading?: MockExamDefinition['reading'];
  writing?: MockExamDefinition['writing'];
}

function selectBalancedItems(pool: MCQQuestion[], count: number, step = 3): MCQQuestion[] {
  const result: MCQQuestion[] = [];
  const used = new Set<string>();
  let idx = 1;
  while (result.length < count && used.size < pool.length) {
    const candidate = pool[idx % pool.length];
    if (!used.has(candidate.id)) {
      used.add(candidate.id);
      result.push({ ...candidate, id: `tt-${candidate.id}` });
    }
    idx += step;
    if (idx > pool.length * 4) {
      for (const item of pool) {
        if (!used.has(item.id) && result.length < count) {
          used.add(item.id);
          result.push({ ...item, id: `tt-${item.id}` });
        }
      }
      break;
    }
  }
  return result;
}

export const TERM_TEST_PACKAGES: Record<'term-core' | 'term-reading' | 'term-writing', TermExamPackage> = {
  'term-core': {
    id: 'term-core',
    title: 'Term Test 1 — Core (Grammar & Vocabulary)',
    component: 'core',
    durationMinutes: 25,
    description: '25 Grammar MCQs + 25 Vocabulary items (all four official formats) under strict 25-minute timing.',
    core: {
      durationMinutes: 25,
      grammarQuestions: selectBalancedItems(
        CORE_GRAMMAR_BANK.filter((q) => q.lessonId >= 3),
        25,
        5
      ),
      vocabularyQuestions: selectBalancedItems(CORE_VOCABULARY_BANK, 25, 2),
    },
  },
  'term-reading': {
    id: 'term-reading',
    title: 'Term Test 2 — Reading (Parts 1–4)',
    component: 'reading',
    durationMinutes: 35,
    description: 'Full 35-minute four-part Reading assessment featuring fresh Part 1–4 tasks.',
    reading: {
      durationMinutes: 35,
      part1: READING_PART1_BANK.slice(10, 15).map((q) => ({ ...q, id: `tt-${q.id}` })),
      part2: [READING_PART2_TASKS[7], READING_PART2_TASKS[8]],
      part3: READING_PART3_TASKS[2],
      part4: READING_PART4_TASKS[1],
    },
  },
  'term-writing': {
    id: 'term-writing',
    title: 'Term Test 3 — Writing (Parts 1–4)',
    component: 'writing',
    durationMinutes: 50,
    description: 'Full 50-minute unified Writing exam centred on the ICAP Career & Communication Society.',
    writing: {
      durationMinutes: 50,
      context:
        'You have joined the ICAP Student Career & Communication Society, which organises bi-weekly presentation workshops, mock interview clinics, and alumni Q&A evenings.',
      changeNotice:
        'SOCIETY NOTICE: Beginning next week, all mock interview clinics will shift from small four-person practice tables to a single 90-minute auditorium lecture with no individual written feedback.',
      part1: {
        instructions: 'Answer five quick onboarding messages from a society volunteer using individual words/ultra-short phrases with no extended sentence writing (Engi pacing tip: 1–5 words each, ≤3 minutes).',
        messages: [
          'What CA stage are you currently preparing for?',
          'Which skill makes you most nervous in interviews?',
          'What day of the week is best for campus events?',
          'How long is your usual journey to the study centre?',
          'What refreshment would you prefer at evening talks?',
        ],
        sampleAnswers: ['CAF', 'Speaking smoothly', 'Saturday', 'Thirty minutes', 'Tea and biscuits'],
      },
      part2: {
        prompt: 'Tell the society organisers why you joined the Career & Communication Society and what practical improvement you hope to see within two months. (20–30 words)',
        minWords: 20,
        maxWords: 30,
        modelAnswer:
          'I joined the society to improve my formal business communication and interview clarity. Within two months, I hope to write concise emails confidently and speak more calmly under pressure.',
      },
      part3: {
        instructions: 'Three fellow society members posted questions in the welcome thread. Reply to ALL THREE in 30–40 words each. Target time: ≤10 minutes.',
        questions: [
          'Sana: Hi! What kind of mock interview feedback helps you improve the fastest?',
          'Bilal: Do you prefer practising communication skills with peers at your own level or with senior chartered accountants?',
          'Hassan: How do you calm your nerves right before a timed writing assessment or formal presentation?',
        ],
        minWords: 30,
        maxWords: 40,
        modelAnswers: [
          'Specific line-by-line examples help me far more than vague praise. Knowing exactly which sentence sounded unclear—and seeing a stronger alternative right beside it—lets me fix the habit immediately in my next practice attempt.',
          'Practising with peers builds everyday comfort because nobody feels judged when making early mistakes. However, periodic check-ins with senior Chartered Accountants are invaluable for calibrating genuine workplace tone and professional standards.',
          'I always spend the first ninety seconds reading the prompt carefully and jotting down three quick bullet points. Having a clear road map immediately replaces nervous rushing with calm, structured typing.',
        ],
      },
      part4: {
        informalPrompt:
          'Write an INFORMAL email to your friend (who also joined the society) reacting to the notice replacing small mock interview tables with a large lecture and no individual feedback. Share how you feel and ask what they think. (40–50 words)',
        informalMinWords: 40,
        informalMaxWords: 50,
        informalModel:
          'Hey Usman,\n\nDid you see the society notice? They’re scrapping our small mock interview tables and switching to a huge lecture with zero personal feedback! I’m honestly really disappointed since individual practice was the whole point of joining. Are you still going next week?\n\nBest,\nTaha',
        formalPrompt:
          'Write a FORMAL email to the Society Secretary (unknown name) reacting to the same notice. Politely explain why replacing small interactive clinics with a passive lecture reduces learning value, and suggest practical ways to preserve individual feedback. (120–150 words)',
        formalMinWords: 120,
        formalMaxWords: 150,
        formalModel:
          'Dear Sir or Madam,\n\nI am writing with reference to your recent announcement that the society’s small-group mock interview clinics will be replaced by a single auditorium lecture without individual written feedback.\n\nWhile I appreciate the logistical challenge of accommodating rising student numbers, interactive practice and personalised critique are the primary reasons many trainees joined the society. Passive lectures rarely build real interview confidence or reveal recurring language mistakes.\n\nTherefore, I would be grateful if the committee could consider dividing members into fortnightly rotational batches or recruiting final-year trainees as volunteer peer reviewers so small-table clinics can continue. Even brief five-minute written checklists would add immense value compared with a lecture-only format.\n\nThank you for your attention, and I look forward to hearing from you.\n\nYours faithfully,\nTaha Rehman',
      },
    },
  },
};
