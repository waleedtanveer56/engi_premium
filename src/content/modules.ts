import type { ModuleInfo, RevisionCard, TermTestDefinition } from '../types';

export const MODULES: ModuleInfo[] = [
  {
    id: 1,
    slug: 'start-here',
    title: 'Module 1 — Start Here',
    subtitle: 'Introduction to ICAP ECS and Diagnostic Baseline',
    focus: 'Exam format, official benchmarks, and personal baseline analysis',
    lessonRange: [1, 2],
    skill: 'foundation',
  },
  {
    id: 2,
    slug: 'grammar-from-zero',
    title: 'Module 2 — Grammar From Zero',
    subtitle: 'Complete English Grammar from Foundations to B2/C1 Accuracy',
    focus: 'Sentence structure, articles, tenses, agreement, modals, connectors, and advanced clauses',
    lessonRange: [3, 12],
    skill: 'grammar',
  },
  {
    id: 3,
    slug: 'vocabulary-development',
    title: 'Module 3 — Vocabulary Development',
    subtitle: 'Meaning, Register, Collocations, and Word Families',
    focus: 'All four Aptis Core vocabulary formats: synonyms, definitions, context usage, and word pairs',
    lessonRange: [13, 17],
    skill: 'vocabulary',
  },
  {
    id: 4,
    slug: 'reading-mastery',
    title: 'Module 4 — Reading Mastery',
    subtitle: 'Exact Strategies for All Four Official Reading Parts',
    focus: 'Sentence comprehension, text cohesion, opinion matching, and 750-word heading matching',
    lessonRange: [18, 24],
    skill: 'reading',
  },
  {
    id: 5,
    slug: 'writing-mastery',
    title: 'Module 5 — Writing Mastery',
    subtitle: 'Word-Level, Short Text, Social Responses, and Paired Emails',
    focus: 'Task fulfilment, strict word limits, register control, accuracy, and cohesion across Parts 1–4',
    lessonRange: [25, 32],
    skill: 'writing',
  },
  {
    id: 6,
    slug: 'exam-readiness',
    title: 'Module 6 — Exam Readiness',
    subtitle: 'Error Correction, Revision, and 110-Minute Timed Strategy',
    focus: 'Recurring mistake elimination, timed exam pacing, and final mock sequencing',
    lessonRange: [33, 34],
    skill: 'readiness',
  },
];

export interface StudyPlanWeek {
  week: number;
  title: string;
  lessonIds: number[];
  focusAreas: string[];
  milestone: string;
  recommendedAssessment?: string;
}

export const EIGHT_WEEK_PLAN: StudyPlanWeek[] = [
  {
    week: 1,
    title: 'Foundations & Core Sentence Building',
    lessonIds: [1, 2, 3, 4],
    focusAreas: [
      'Understand the 110-minute ICAP ECS structure and B2 passing routes',
      'Complete the placement diagnostic to map weak areas',
      'Master complete sentence construction, parts of speech, nouns, pronouns, and articles',
    ],
    milestone: 'Diagnostic report completed and basic sentence accuracy established',
  },
  {
    week: 2,
    title: 'Verb Tenses, Agreement & Modals',
    lessonIds: [5, 6, 7, 8, 9],
    focusAreas: [
      'Present, past, and future tenses in real academic and workplace contexts',
      'Subject–verb agreement traps with long subjects and indefinite pronouns',
      'Modal verbs of obligation, advice, deduction, and conditional sentences (0–3)',
    ],
    milestone: 'Consistent accuracy across Core verb and sentence-structure MCQs',
  },
  {
    week: 3,
    title: 'Connectors, Advanced Grammar & Complete Vocabulary',
    lessonIds: [10, 11, 12, 13, 14, 15, 16, 17],
    focusAreas: [
      'Prepositions, linking expressions, comparisons, gerunds/infinitives, passive voice, reported speech',
      'Synonyms, definitions, context usage, collocations, word families, and phrasal verbs',
      'Attempt Term Test 1 (Core — 25 minutes) after Lesson 17',
    ],
    milestone: 'Core Grammar & Vocabulary complete + Term Test 1 benchmarked',
    recommendedAssessment: 'term-core',
  },
  {
    week: 4,
    title: 'Reading Strategy, Part 1 & Part 2 Cohesion',
    lessonIds: [18, 19, 20],
    focusAreas: [
      'Skimming, scanning, paraphrasing recognition, and avoiding keyword traps',
      'Reading Part 1 five-sentence completion drills',
      'Reading Part 2 six-sentence text cohesion ordering exercises',
    ],
    milestone: 'Confident clue recognition in Part 1 and logical sequencing in Part 2',
  },
  {
    week: 5,
    title: 'Reading Part 3, Part 4 & Timed Reading Mastery',
    lessonIds: [21, 22, 23, 24],
    focusAreas: [
      'Advanced paragraph flow and reference chains',
      'Reading Part 3 four-person, seven-statement opinion matching',
      'Reading Part 4 750-word passage heading matching (7 paragraphs, 8 headings)',
    ],
    milestone: 'All four Reading tasks practised under 35-minute pacing + Term Test 2',
    recommendedAssessment: 'term-reading',
  },
  {
    week: 6,
    title: 'Writing Foundations & Parts 1–3',
    lessonIds: [25, 26, 27, 28],
    focusAreas: [
      'Audience, purpose, punctuation, spelling, and live word-count control',
      'Part 1 word-level communicative replies (3-minute target)',
      'Part 2 short text (20–30 words) and Part 3 three social-network answers (30–40 words each)',
    ],
    milestone: 'Accurate, on-topic Part 1–3 answers reviewed via Writing Workshop checklists and model answers',
  },
  {
    week: 7,
    title: 'Advanced Writing, Informal & Formal Emails',
    lessonIds: [29, 30, 31, 32],
    focusAreas: [
      'Complex sentence building, cohesion, and error proofreading',
      'Part 4 Informal email to a friend (40–50 words) vs Formal email to an organisation (120–150 words)',
      'Paired-email contrast practice + Term Test 3 (Writing — 50 minutes)',
    ],
    milestone: 'Clear register distinction across paired emails + Term Test 3 completed',
    recommendedAssessment: 'term-writing',
  },
  {
    week: 8,
    title: 'Error Elimination & Three Full Timed Mocks',
    lessonIds: [33, 34],
    focusAreas: [
      'Clear recurring entries in your Error Notebook using Fix My Weaknesses',
      'Attempt Mock 1, review errors, then Mock 2, then Mock 3 under full 110-minute exam timing',
      'Complete final exam-day readiness checklist',
    ],
    milestone: 'Three full 110-minute timed ECS practice mocks analysed',
    recommendedAssessment: 'mock-1',
  },
];

export const TERM_TESTS: TermTestDefinition[] = [
  {
    id: 'term-core',
    title: 'Term Test 1 — Core (Grammar & Vocabulary)',
    component: 'core',
    durationMinutes: 25,
    description:
      '25 three-option Grammar MCQs and 25 Vocabulary questions spanning word matching, definitions, context usage, and collocations under official 25-minute timing.',
    recommendedAfterLesson: 17,
  },
  {
    id: 'term-reading',
    title: 'Term Test 2 — Reading (Parts 1–4)',
    component: 'reading',
    durationMinutes: 35,
    description:
      'Complete four-part Reading assessment: 5 sentence-completion items, two 6-sentence ordering tasks, 4-person/7-statement opinion matching, and one ~750-word heading-matching passage.',
    recommendedAfterLesson: 24,
  },
  {
    id: 'term-writing',
    title: 'Term Test 3 — Writing (Parts 1–4)',
    component: 'writing',
    durationMinutes: 50,
    description:
      'Full 50-minute ECS Writing simulation with a unified club/course context: 5 short replies, 20–30 word text, three 30–40 word responses, 40–50 word informal email, and 120–150 word formal email.',
    recommendedAfterLesson: 32,
  },
];

export const OFFICIAL_ICAP_ECS_GUIDE = {
  totalMinutes: 110,
  faqDate: 'November 3, 2026',
  lastVerifiedDate: 'December 2026',
  officialSources: [
    'ICAP English Communication Skills Course Resource Portal',
    'ICAP English Communication Skills Syllabus (PDF)',
    'ICAP ECS Official FAQs (dated November 3, 2026)',
    'ICAP Official ECS Practice Test & Writing Answer Key',
    'British Council Aptis General Official Overview & Marking Scales',
    'British Council – EAQUALS Core Inventory for General English',
  ],
  officialLinks: [
    {
      title: 'ICAP English Communication Skills Resource Page',
      organisation: 'ICAP',
      category: 'Official ICAP Specification',
      url: 'https://icap.org.pk/students/study-resources/english-communication-skills-course/',
    },
    {
      title: 'ICAP ECS Syllabus (PDF)',
      organisation: 'ICAP',
      category: 'Official ICAP Specification',
      url: 'https://icap.org.pk/view/?add=per/students/edu-training/english-skills/&file=English-Communication-Skills-Syllabus.pdf',
    },
    {
      title: 'ICAP ECS Official FAQs (PDF — Nov 3, 2026)',
      organisation: 'ICAP',
      category: 'Official ICAP Specification',
      url: 'https://icap.org.pk/view/?add=per/students/edu-training/english-skills/&file=faqs.pdf',
    },
    {
      title: 'ICAP Official ECS Practice Test (PDF)',
      organisation: 'ICAP',
      category: 'Official ICAP Specification',
      url: 'https://icap.org.pk/view/?add=per/students/edu-training/english-skills/&file=practice-test-english-communication-course.pdf',
    },
    {
      title: 'British Council Aptis General Overview',
      organisation: 'British Council',
      category: 'Official British Council Resource',
      url: 'https://www.britishcouncil.org/exam/aptis',
    },
    {
      title: 'Aptis General Answer Key — Grammar & Vocabulary (PDF)',
      organisation: 'British Council',
      category: 'Official British Council Resource',
      url: 'https://www.britishcouncil.org/sites/default/files/aptis_general_-_practice_test_answer_key_grammar_and_vocabulary_0.pdf',
    },
    {
      title: 'Aptis General Answer Key — Reading (PDF)',
      organisation: 'British Council',
      category: 'Official British Council Resource',
      url: 'https://www.britishcouncil.org/sites/default/files/aptis_general_-_practice_test_answer_key_reading.pdf',
    },
    {
      title: 'Aptis General Answer Key — Writing (PDF)',
      organisation: 'British Council',
      category: 'Official British Council Resource',
      url: 'https://www.britishcouncil.org/sites/default/files/aptis_general_-_practice_test_answer_key_writing.pdf',
    },
    {
      title: 'British Council – EAQUALS Core Inventory for General English',
      organisation: 'British Council / EAQUALS',
      category: 'Official Curriculum Reference',
      url: 'https://www.teachingenglish.org.uk/article/british-council-eaquals-core-inventory-general-english',
    },
  ],
  engiPacingTips: [
    'Writing Part 1: Keep replies to 1–5 clear words in <=3 minutes so you reserve ~30 minutes for Part 4 (the official prompt asks for individual words/short messages without full sentences).',
    'Core (25 min): Spend ~30 seconds per question so all 50 items receive an answer without rushing.',
    'Reading (35 min): Complete Parts 1–2 inside ~11 minutes to preserve ~24 minutes for Reading Part 3 (4 opinions) and Part 4 (750-word passage).',
    'Self-Checks & Bands: Engi performance bands (Foundation to Practice Ready) and word-count checks are internal study aids—not official Aptis scores or examiner grading.',
  ],
  components: [
    {
      name: 'Core (Grammar & Vocabulary)',
      minutes: 25,
      tasks: '25 Grammar MCQs (3 options each) + 25 Vocabulary items across 4 formats (word matching, word definitions, word usage, and word pairs / word combinations). Total: 50 items.',
      purpose: 'Stabilises overall CEFR boundary calibration and contributes to the ICAP average-score compensatory passing route when one skill is B1 and the other is B2.',
    },
    {
      name: 'Reading',
      minutes: 35,
      tasks: 'Part 1: 5 independent sentence-completion questions (3 options each) · Part 2: Two 6-sentence ordering tasks (1st sentence fixed) · Part 3: 4 opinions matched to 7 statements · Part 4: ~750-word passage, 7 target paragraphs, 8 headings (1 unused distractor).',
      purpose: 'Assesses sentence-level comprehension, text cohesion, opinion/attitude inference, and paragraph main-idea matching.',
    },
    {
      name: 'Writing',
      minutes: 50,
      tasks: 'Part 1: 5 text messages (individual words, no extended sentence writing) · Part 2: 20–30 words · Part 3: 3 questions (30–40 words each) · Part 4: Informal email (40–50 words) + Formal email (120–150 words) reacting to the same change.',
      purpose: 'Examiner-marked assessment. Part 1 (0–3 scale) checks task fulfilment and communicative competence (spelling/capitalisation/grammar are not penalised there); Parts 2–4 assess task fulfilment, grammatical accuracy and range, vocabulary, cohesion, punctuation, spelling, and register.',
    },
  ],
  passingRoutes: [
    {
      title: 'Standard Passing Route',
      detail: 'Achieve an Aptis skill score equivalent to CEFR grade B2 or higher in BOTH Reading (benchmark: 38) and Writing (benchmark: 40).',
    },
    {
      title: 'Average-Score Compensatory Route',
      detail: 'Achieve at least CEFR grade B2 in one component (Reading or Writing) and grade B1 in the other, PROVIDED the average Aptis skill score across Reading, Writing, and Grammar & Vocabulary meets or exceeds the B2 benchmark of the B1 component (38 if Reading is B1; 40 if Writing is B1).',
    },
  ],
  benchmarks: {
    readingB2: 38,
    writingB2: 40,
  },
  reportNote:
    'ICAP’s ECS Result Card shows Pass/Fail only. The British Council emails the detailed Aptis Candidate Report showing individual skill scores and CEFR grades directly to examinees (if not received within 7 days of ICAP result declaration, contact examinations@icap.org.pk).',
  disclaimer:
    'Engi Premium is an independent learning and examination-preparation platform and is not affiliated with ICAP or the British Council. All practice questions, mock papers, and rubrics are independently created preparation materials; Engi practice percentages and readiness bands cannot compute official Aptis skill scores or predict official CEFR grades.',
};

export const REVISION_CARDS: RevisionCard[] = [
  {
    id: 'rc-1',
    category: 'grammar',
    front: 'Present Perfect vs. Past Simple',
    back: 'Use Past Simple for finished past time expressions (yesterday, in 2023, last month). Use Present Perfect for unfinished time, life experience, or past actions with present results (since, for, yet, already).',
    example: 'I completed the audit last Friday. / I have worked at this firm since 2024.',
    lessonId: 5,
  },
  {
    id: 'rc-2',
    category: 'grammar',
    front: 'Despite / In spite of vs. Although / Even though',
    back: 'Despite and In spite of are followed by a NOUN, pronoun, or -ing verb. Although and Even though are followed by a full CLAUSE (Subject + Verb). Never write "Despite of".',
    example: 'Despite the delay, we met the deadline. / Although there was a delay, we met the deadline.',
    lessonId: 10,
  },
  {
    id: 'rc-3',
    category: 'grammar',
    front: 'Subject–Verb Agreement with Indefinite Pronouns',
    back: 'Everyone, somebody, nobody, and each take a singular verb—even when "each" is followed by a plural "of" phrase (note: "every" is used before a singular noun like "every trainee", never directly before "of").',
    example: 'Each of the trainees submits a weekly summary. / Everyone in the offices has received the memo.',
    lessonId: 8,
  },
  {
    id: 'rc-4',
    category: 'grammar',
    front: 'Second vs. Third Conditional',
    back: 'Second Conditional (If + Past Simple, would + base verb) expresses unreal present/future situations. Third Conditional (If + Past Perfect, would have + V3) expresses unreal past regrets.',
    example: 'If I had more time today, I would revise Part 4. / If she had checked the venue, she would not have been late.',
    lessonId: 9,
  },
  {
    id: 'rc-5',
    category: 'grammar',
    front: 'Countable vs. Uncountable Nouns (Exam Traps)',
    back: 'Information, advice, equipment, furniture, news, research, and feedback are UNCOUNTABLE in English. Never use "a/an" or add "-s" to them.',
    example: 'She gave me useful advice (NOT "an advice" or "advices").',
    lessonId: 4,
  },
  {
    id: 'rc-6',
    category: 'grammar',
    front: 'Gerund (-ing) vs. Infinitive (to + verb)',
    back: 'Enjoy, avoid, consider, suggest, recommend, and finish take a gerund (-ing). Decide, agree, offer, promise, manage, and refuse take to + infinitive.',
    example: 'We suggested reviewing the draft early. / They agreed to postpone the workshop.',
    lessonId: 12,
  },
  {
    id: 'rc-7',
    category: 'collocations',
    front: 'Make vs. Do vs. Take (Core Exam Collocations)',
    back: 'MAKE: a decision, progress, an effort, a complaint, an arrangement. DO: research, homework, business, a favour. TAKE: responsibility, notes, part in, advantage of, measures.',
    example: 'The committee must make a decision after doing thorough research.',
    lessonId: 16,
  },
  {
    id: 'rc-8',
    category: 'collocations',
    front: 'High-Frequency Business & Academic Collocations',
    back: 'Meet a deadline · Conduct research · Raise awareness · Reach an agreement · Gain experience · Heavy rain/traffic · Strong evidence · Deep concern · Highly effective.',
    example: 'There is strong evidence that regular practice leads to steady improvement.',
    lessonId: 16,
  },
  {
    id: 'rc-9',
    category: 'vocabulary',
    front: 'Formal vs. Informal Vocabulary Pairs',
    back: 'Informal -> Formal: ask -> enquire/request; tell -> inform; sorry -> apologise; fix -> resolve; get -> receive/obtain; start -> commence; help -> assist; enough -> sufficient.',
    example: 'Informal: Can you tell me the new time? / Formal: Could you kindly inform me of the revised schedule?',
    lessonId: 15,
  },
  {
    id: 'rc-10',
    category: 'vocabulary',
    front: 'Commonly Confused Words',
    back: 'Affect (verb) vs. Effect (noun) · Advice (noun) vs. Advise (verb) · Economic (related to economy) vs. Economical (cost-saving) · Borrow (take) vs. Lend (give).',
    example: 'The policy change will affect attendance, and its effect will be reviewed next month.',
    lessonId: 13,
  },
  {
    id: 'rc-11',
    category: 'connectors',
    front: 'Contrast & Concession Connectors',
    back: 'However, nevertheless, nonetheless (new sentence or after semicolon); whereas, while, although (joining two clauses); despite, in spite of (before noun/-ing).',
    example: 'The seminar was moved online. Nevertheless, participation remained strong.',
    lessonId: 10,
  },
  {
    id: 'rc-12',
    category: 'connectors',
    front: 'Cause, Result & Addition Connectors',
    back: 'Cause: because, since, as, due to (+ noun). Result: therefore, consequently, as a result. Addition: furthermore, moreover, in addition.',
    example: 'Attendance dropped due to the sudden change; consequently, the organiser recorded the session.',
    lessonId: 21,
  },
  {
    id: 'rc-13',
    category: 'emails',
    front: 'Writing Part 4 — Informal Email Checklist (40–50 words)',
    back: 'Greeting: Hi/Hey [Name], · Use contractions (I’m, didn’t, can’t) · Express natural reaction to the change · Ask a friendly question or suggest a plan · Sign off: Best, / Speak soon, [First Name].',
    example: 'Hi Bilal, Did you see the club email? Saturday’s workshop moved online. I’m a bit disappointed because I wanted to meet everyone, but at least we’ll save travel time. Are you still joining? Speak soon, Hamza',
    lessonId: 30,
  },
  {
    id: 'rc-14',
    category: 'emails',
    front: 'Writing Part 4 — Formal Email Checklist (120–150 words)',
    back: 'Greeting: Dear Sir/Madam, or Dear [Title + Surname], · State purpose in line 1 · No contractions · Use polite modals (Could you clarify..., I would appreciate...) · Propose a constructive solution · Sign off: Yours faithfully (unknown name) / Yours sincerely (known name).',
    example: 'I am writing regarding your recent announcement that the workshop has been relocated. While I appreciate the logistical reasons, I would be grateful if you could clarify whether the session will be recorded.',
    lessonId: 31,
  },
  {
    id: 'rc-15',
    category: 'errors',
    front: 'Comma Splice & Run-on Sentences',
    back: 'Two independent clauses CANNOT be joined with only a comma. Fix them using a full stop (.), a semicolon (;), or a comma + coordinating conjunction (and, but, so, yet).',
    example: 'Wrong: The course is helpful, it starts on Monday. -> Right: The course is helpful, and it starts on Monday.',
    lessonId: 29,
  },
  {
    id: 'rc-16',
    category: 'errors',
    front: 'Indirect Questions Word Order',
    back: 'After polite openers (Could you tell me..., I would like to know...), use STATEMENT word order (Subject + Verb), NOT question inversion.',
    example: 'Wrong: Could you tell me where is the venue? -> Right: Could you tell me where the venue is?',
    lessonId: 8,
  },
];
