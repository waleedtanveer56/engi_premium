import type { KnowledgeBaseArticle } from '../../types';

export const KNOWLEDGE_BASE_ARTICLES: KnowledgeBaseArticle[] = [
  // 1. GRAMMAR
  {
    id: 'kb-grammar-svopt',
    title: 'Sentence Word Order (SVOPT) & Complete Clauses',
    category: 'grammar',
    difficulty: 'Foundation',
    tags: ['sentence structure', 'SVOPT', 'fragments', 'parts of speech', 'clauses'],
    summary: 'How English sentences arrange Subject, Verb, Object, Place, and Time, and how to avoid subjectless fragments.',
    explanation:
      'Every complete independent English sentence requires at least a finite subject and verb. Standard affirmative word order follows SVOPT: Subject -> Verb -> Object -> Place -> Time. Unlike Urdu (SOV), English places the main verb immediately after the subject.',
    keyRules: [
      'Follow Subject + Verb + Object + Place + Time in neutral statements.',
      'Time expressions (yesterday, next week) may open a sentence with a comma, never split a verb from its direct object.',
      'Never drop dummy subjects "It" or "There" in weather, time, or existence statements.',
    ],
    examples: [
      {
        label: 'Word order',
        incorrect: 'I in the library my notes revised yesterday.',
        correct: 'I revised my notes in the library yesterday.',
        note: 'Keep "revised" directly before "my notes", then Place, then Time.',
      },
      {
        label: 'Dummy subject',
        incorrect: 'Is very important to proofread every email.',
        correct: 'It is very important to proofread every email.',
        note: 'English clauses require an explicit grammatical subject ("It").',
      },
    ],
    examTraps: [
      'Do not write "Because I was late." as a standalone sentence—attach a main clause.',
      'Watch indirect questions after "Could you tell me...": use Subject + Verb order, not question inversion.',
    ],
    relatedLessonIds: [3, 4],
    relatedPracticeModes: ['grammar'],
  },
  {
    id: 'kb-grammar-articles-nouns',
    title: 'Articles (a, an, the, zero article) & Uncountable Nouns',
    category: 'grammar',
    difficulty: 'Foundation',
    tags: ['articles', 'a', 'an', 'the', 'uncountable', 'advice', 'information'],
    summary: 'Choosing definite, indefinite, or zero articles and spotting high-frequency uncountable exam nouns.',
    explanation:
      'Use "a/an" before singular countable nouns mentioned for the first time (choosing "an" by vowel sound, e.g. "an MBA", "an honest mistake", "a university"). Use "the" for specific, unique, or previously identified items. Never put "a/an" or plural "-s" on uncountable business nouns.',
    keyRules: [
      'Choose "a" vs "an" by pronunciation sound, not spelling ("an hour", "a uniform").',
      'Core uncountable nouns take singular verbs and zero indefinite article: advice, information, feedback, research, equipment, furniture, news.',
      'Use zero article for general plural or uncountable nouns ("Accountants rely on accurate data.").',
    ],
    examples: [
      {
        label: 'Vowel sound vs letter',
        incorrect: 'He gave me an useful advice before a exam.',
        correct: 'He gave me useful advice before the exam.',
        note: '"Useful" starts with a /j/ consonant sound, and "advice" is uncountable.',
      },
      {
        label: 'Specific reference',
        correct: 'The audit report you sent yesterday resolved the issue.',
        note: 'Both nouns are defined specifically for writer and reader.',
      },
    ],
    examTraps: [
      'ICAP Core MCQs frequently test "informations", "advices", "equipments", and "a research".',
      'Plural job titles in general statements drop articles ("Chartered Accountants follow ethics"), singular titles keep "a/an" ("She is a Chartered Accountant").',
    ],
    relatedLessonIds: [4],
    relatedPracticeModes: ['grammar'],
  },
  {
    id: 'kb-grammar-tenses-perfect',
    title: 'Present Perfect vs. Past Simple & Duration (for / since)',
    category: 'grammar',
    difficulty: 'Intermediate',
    tags: ['tenses', 'present perfect', 'past simple', 'for', 'since', 'yet'],
    summary: 'Distinguishing finished past time markers from ongoing or present-result actions.',
    explanation:
      'Past Simple describes completed events anchored to a finished past time (yesterday, last week, in 2022, five minutes ago). Present Perfect (have/has + past participle) connects past actions to the present via life experience, unfinished time periods (today, this week), or duration continuing up to now.',
    keyRules: [
      'Never pair Present Perfect with finished past time words like "yesterday" or "in 2021".',
      'Use "for" + length of time ("for three months") and "since" + starting point ("since January").',
      'For an action that began in the past and continues right now, use Present Perfect / Present Perfect Continuous—NOT Present Continuous.',
    ],
    examples: [
      {
        label: 'Finished past time',
        incorrect: 'I have submitted the mock exam yesterday evening.',
        correct: 'I submitted the mock exam yesterday evening.',
        note: '"Yesterday evening" is closed past time, requiring Past Simple.',
      },
      {
        label: 'Ongoing duration',
        incorrect: 'I am preparing for ECS since six weeks.',
        correct: 'I have been preparing for ECS for six weeks.',
        note: '"Six weeks" is a duration ("for") continuing to the present ("have been preparing").',
      },
    ],
    examTraps: [
      'Spot "since + duration" ("since two years") in error correction and Reading Part 1.',
      '"Already", "yet", "just", and "so far" strongly signal Present Perfect.',
    ],
    relatedLessonIds: [5, 6],
    relatedPracticeModes: ['grammar', 'reading'],
  },
  {
    id: 'kb-grammar-agreement-conditionals',
    title: 'Subject–Verb Agreement, Modals & Conditionals (0–3)',
    category: 'grammar',
    difficulty: 'Intermediate',
    tags: ['subject verb agreement', 'conditionals', 'modals', 'would', 'indefinite pronouns'],
    summary: 'Matching verbs with complex subjects and avoiding "would" inside "if" clauses.',
    explanation:
      'A verb must agree with its true head subject, ignoring intervening prepositional phrases ("The quality of the reports is...", NOT "are"). Similarly, conditional sentences follow fixed tense pairings to separate general facts, real future plans, and unreal hypotheses.',
    keyRules: [
      'Everyone, someone, anybody, each, and neither take singular verbs ("Each of the students has...").',
      'Never write "would" in a standard conditional if-clause (avoid "If I would have time...").',
      'Zero: If + Present, Present | First: If + Present, will + V1 | Second: If + Past, would + V1 | Third: If + had V3, would have V3.',
    ],
    examples: [
      {
        label: 'Long noun phrase',
        incorrect: 'A list of revised seminar venues were emailed today.',
        correct: 'A list of revised seminar venues was emailed today.',
        note: 'Head noun is singular "list", not plural "venues".',
      },
      {
        label: 'Second conditional',
        incorrect: 'If I would live closer, I would attend every evening class.',
        correct: 'If I lived closer, I would attend every evening class.',
        note: 'Past Simple inside the "if" clause expresses unreal present condition.',
      },
    ],
    examTraps: [
      '"Neither the manager nor the trainees were..." — with "either/or" and "neither/nor", match the closer noun.',
      '"Must have + V3" expresses logical deduction about the past, while "should have + V3" expresses regret.',
    ],
    relatedLessonIds: [7, 8, 9],
    relatedPracticeModes: ['grammar'],
  },
  {
    id: 'kb-grammar-connectors-advanced',
    title: 'Connectors (Although vs. Despite), Passive & Gerund/Infinitive',
    category: 'grammar',
    difficulty: 'Exam Mastery',
    tags: ['although', 'despite', 'in spite of', 'passive voice', 'gerund', 'infinitive'],
    summary: 'Using grammatical complement patterns accurately after linking words, prepositions, and reporting verbs.',
    explanation:
      'High-scoring B2/C1 responses combine ideas smoothly without breaking grammar. Every connector requires a specific grammatical structure: conjunctions take full Subject + Verb clauses, whereas prepositions take nouns or -ing forms.',
    keyRules: [
      'Although / Even though / While + Subject + Verb.',
      'Despite / In spite of / Due to + Noun or Verb-ing (never "Despite of" and never a finite verb clause directly).',
      'Enjoy, suggest, recommend, avoid, consider + Verb-ing; decide, agree, manage, refuse, offer + to + Verb.',
    ],
    examples: [
      {
        label: 'Contrast connector',
        incorrect: 'Despite of the rain, we reached on time.',
        correct: 'Despite the rain, we arrived on time.',
        note: 'Never insert "of" after "despite". Use "arrive on time" rather than "reach" without an object.',
      },
      {
        label: 'Suggest pattern',
        incorrect: 'I suggest to reschedule the meeting.',
        correct: 'I suggest rescheduling the meeting.',
        note: '"Suggest" takes a gerund (-ing) or "that + subject + verb", never "to + verb".',
      },
    ],
    examTraps: [
      'Watch "used to + V1" (past habit) vs "be/get used to + V-ing/noun" (accustomed to).',
      'Look for "to" acting as a preposition in "look forward to hearing from you" (-ing required).',
    ],
    relatedLessonIds: [10, 11, 12],
    relatedPracticeModes: ['grammar', 'writing'],
  },

  // 2. VOCABULARY
  {
    id: 'kb-vocab-core-formats',
    title: 'Aptis Core Vocabulary: The Four Official Question Types',
    category: 'vocabulary',
    difficulty: 'Foundation',
    tags: ['word matching', 'definitions', 'word usage', 'word pairs', 'core vocabulary'],
    summary: 'How the 25 Core Vocabulary items test synonyms, definitions, context gaps, and collocations.',
    explanation:
      'The 25 vocabulary questions in ICAP ECS Core do not test isolated dictionary memorisation alone. They examine four practical lexical skills: matching near-synonyms, connecting a word to its precise definition, completing a natural sentence context, and pairing words that belong together (collocations).',
    keyRules: [
      'In Word Matching / Synonyms, confirm both meaning AND part of speech (noun-noun, verb-verb, adj-adj).',
      'In Context Usage, check prepositions immediately before or after the blank.',
      'In Word Pairs / Collocations, choose the conventional natural partner rather than a literal translation.',
    ],
    examples: [
      {
        label: 'Part-of-speech check',
        incorrect: 'Choose "accurate" (adjective) as a synonym for "verify" (verb).',
        correct: 'Match "verify" (verb) with "confirm" (verb).',
        note: 'Core synonym pairs always share word class.',
      },
      {
        label: 'Context clue',
        correct: 'Please ___ the attached agenda prior to tomorrow’s briefing. -> review',
        note: 'Notice "agenda" + formal briefing tone.',
      },
    ],
    examTraps: [
      'Distractors often share a topic (e.g. "salary", "receipt", "budget") even though only one fits the grammar slot.',
      'Read all options before locking in—Core vocabulary moves quickly, averaging under 30 seconds per question.',
    ],
    relatedLessonIds: [13, 14, 15],
    relatedPracticeModes: ['vocabulary', 'collocations'],
  },
  {
    id: 'kb-vocab-collocations-pairs',
    title: 'High-Frequency Collocations: Make, Do, Take & Business Pairs',
    category: 'vocabulary',
    difficulty: 'Intermediate',
    tags: ['collocations', 'make', 'do', 'take', 'meet a deadline', 'word pairs'],
    summary: 'Master natural English word partnerships that turn B1 writing into natural B2 communication.',
    explanation:
      'Collocations are words that frequently appear together. Translating word-for-word from Urdu often creates unnatural verb-noun pairs such as "do a mistake" or "give an exam". Mastering core business and academic collocations boosts both Core Vocabulary scores and Writing lexical range.',
    keyRules: [
      'MAKE: make a decision, make progress, make an effort, make a complaint, make an appointment, make a mistake.',
      'DO: do research, do homework, do business, do a favour, do your best.',
      'TAKE: take responsibility, take notes, take part in, take advantage of, take measures, take an exam.',
      'Business pairs: meet a deadline, reach an agreement, raise awareness, conduct an audit, heavy traffic.',
    ],
    examples: [
      {
        label: 'Exam verb trap',
        incorrect: 'I am going to give my ICAP exam next week.',
        correct: 'I am going to take / sit my ICAP exam next week.',
        note: 'Candidates "take" or "sit" an exam; examiners "give" or "set" an exam.',
      },
    ],
    examTraps: [
      'Never write "strong rain" or "high traffic"—English uses "heavy rain" and "heavy traffic".',
      'Watch adjective–noun strength: "strong evidence", "deep concern", "close attention".',
    ],
    relatedLessonIds: [16],
    relatedPracticeModes: ['collocations', 'vocabulary'],
  },
  {
    id: 'kb-vocab-word-families-confused',
    title: 'Word Families, Prefixes & Commonly Confused Pairs',
    category: 'vocabulary',
    difficulty: 'Intermediate',
    tags: ['word families', 'prefixes', 'affect effect', 'lend borrow', 'economic economical'],
    summary: 'Using suffixes to spot nouns vs adjectives and eliminating look-alike word confusion.',
    explanation:
      'Suffixes quickly reveal what grammar slot a word fills (-tion/-ment/-ness = noun; -ive/-ous/-able = adjective; -ise/-ify/-ate = verb). Meanwhile, negative prefixes (un-, in-, im-, dis-, ir-) shift meaning cleanly when paraphrasing Reading options.',
    keyRules: [
      'Affect (verb: influence) vs Effect (noun: result).',
      'Advice (uncountable noun) vs Advise (verb).',
      'Borrow (receive temporarily: borrow FROM) vs Lend (give temporarily: lend TO).',
      'Economic (relating to the economy) vs Economical (saving money/resources).',
    ],
    examples: [
      {
        label: 'Affect vs Effect',
        incorrect: 'The transport strike will effect attendance.',
        correct: 'The transport strike will affect attendance, and its effect may last two days.',
        note: 'After modal "will", a base verb ("affect") is required.',
      },
    ],
    examTraps: [
      'Negative prefix traps: "legal -> illegal", "responsible -> irresponsible", "polite -> impolite".',
      '"Principle" (rule/value) vs "Principal" (head of college / main amount).',
    ],
    relatedLessonIds: [14, 15, 17],
    relatedPracticeModes: ['vocabulary'],
  },

  // 3. READING
  {
    id: 'kb-reading-overview-timing',
    title: 'ICAP ECS Reading Timing & 35-Minute Attack Plan',
    category: 'reading',
    difficulty: 'Foundation',
    tags: ['reading strategy', 'timing', 'skimming', 'scanning', 'paraphrase'],
    summary: 'How to pace all four official Reading parts across 35 minutes without running out of time on Part 4.',
    explanation:
      'Reading lasts 35 minutes and climbs steadily in difficulty from Part 1 (short sentences) to Part 4 (a ~750-word passage). Spending too long re-reading Part 2 or Part 3 leaves too little time for Part 4, which carries seven high-value heading items.',
    keyRules: [
      'Recommended pace: Part 1 (~4 min) · Part 2 (~7 min) · Part 3 (~9 min) · Part 4 (~13–14 min + 1–2 min check).',
      'Never leave a blank—there is no negative marking in Aptis/ICAP ECS.',
      'Look for paraphrased ideas rather than identical surface words, which examiners often use as traps.',
    ],
    examples: [
      {
        label: 'Paraphrase recognition',
        correct: 'Text: "Attendance fell sharply after the fee doubled." <-> Statement: "Fewer members joined once the price rose."',
        note: 'Correct answers reword meaning ("fell sharply" -> "fewer", "fee doubled" -> "price rose").',
      },
    ],
    examTraps: [
      'Exact word matching between an option and a paragraph is frequently a distractor saying the opposite.',
    ],
    relatedLessonIds: [18, 24],
    relatedPracticeModes: ['reading'],
  },
  {
    id: 'kb-reading-part1-part2',
    title: 'Reading Parts 1 & 2: Gap Clues and Cohesion Links',
    category: 'reading',
    difficulty: 'Intermediate',
    tags: ['reading part 1', 'reading part 2', 'sentence ordering', 'pronouns', 'cohesion'],
    summary: 'Solving 3-option sentence gaps and sequencing 6-sentence texts via pronoun and tense chains.',
    explanation:
      'Part 1 tests vocabulary and grammar cues inside short workplace/daily notes (5 items). Part 2 gives two separate 6-sentence stories or processes where Sentence 1 is fixed and you must arrange Sentences 2–6 logically using reference words and chronology.',
    keyRules: [
      'Part 1: Check preposition/grammar patterns immediately after the gap before deciding by meaning.',
      'Part 2: Pair definite pronouns ("he", "this decision", "such changes", "those documents") back to the noun first introduced in the preceding sentence.',
      'Follow time markers ("First", "Later that afternoon", "As a result", "Finally") across the narrative arc.',
    ],
    examples: [
      {
        label: 'Pronoun anchor (Part 2)',
        correct: 'Sentence A: "The committee announced a new digital portal." -> Sentence B: "This platform allows students to download receipts immediately."',
        note: '"This platform" cannot appear before "a new digital portal" is introduced.',
      },
    ],
    examTraps: [
      'Never place a sentence opening with "However," or "Therefore," right after an unrelated sentence—verify the exact contrast or cause it links to.',
    ],
    relatedLessonIds: [19, 20, 21],
    relatedPracticeModes: ['reading'],
  },
  {
    id: 'kb-reading-part3-part4',
    title: 'Reading Parts 3 & 4: Opinion Inference & 750-Word Heading Matching',
    category: 'reading',
    difficulty: 'Exam Mastery',
    tags: ['reading part 3', 'reading part 4', 'opinions', 'headings', 'long text'],
    summary: 'Distinguishing four speakers’ attitudes in Part 3 and matching 7 paragraphs to 8 headings in Part 4.',
    explanation:
      'Part 3 shows four people’s short paragraphs (A–D) on one theme and asks which person expresses each of 7 statements. Part 4 presents a ~750-word passage with 7 numbered target paragraphs and 8 headings (one extra unused heading).',
    keyRules: [
      'Part 3: Track each speaker’s overall attitude (supportive, sceptical, mixed, indifferent) and verify the FULL claim, not half a sentence.',
      'Part 4: Read the 8 headings first (15 seconds) to activate topic keywords, then read each paragraph’s opening and closing sentences plus middle turning points ("However", "In contrast").',
      'Identify the whole paragraph’s MAIN purpose—not a minor detail mentioned in passing inside one sentence.',
    ],
    examples: [
      {
        label: 'Main idea vs detail',
        correct: 'Paragraph discusses 3 reasons remote audits save cost, mentioning coffee breaks in one phrase -> Heading focuses on financial/operational benefits, not refreshments.',
        note: 'One-sentence examples are common heading distractors.',
      },
    ],
    examTraps: [
      'Eliminate headings progressively, and always confirm why the 8th extra heading does NOT match any paragraph.',
    ],
    relatedLessonIds: [22, 23, 24],
    relatedPracticeModes: ['reading'],
  },

  // 4. WRITING
  {
    id: 'kb-writing-overview-wordlimits',
    title: 'Writing Component Architecture, Timing & Strict Word Limits',
    category: 'writing',
    difficulty: 'Foundation',
    tags: ['writing strategy', 'word limits', '50 minutes', 'task completion'],
    summary: 'Official word budgets and 50-minute pacing across Writing Parts 1, 2, 3, and 4.',
    explanation:
      'The 50-minute Writing test is human-marked across four escalating tasks sharing a club/society context. Staying comfortably within the published word window ensures you give enough evidence of B2 grammar and vocabulary without rambling into errors.',
    keyRules: [
      'Part 1: 5 short message replies — official syllabus expects individual words (no extended sentence writing) focused on communicative clarity; Engi Premium recommends 1–5 words each in <= 3 minutes.',
      'Part 2: 1 short form answer (20–30 words) · Target <= 7 minutes.',
      'Part 3: 3 forum/chat replies (30–40 words each) · Target <= 10 minutes.',
      'Part 4: 2 emails reacting to a sudden change — Informal (40–50 words) + Formal (120–150 words) · Reserve ~30 minutes including proofreading.',
    ],
    examples: [
      {
        label: 'Part 2 sweet spot',
        correct: 'Aim for 25–29 words cleanly formatted into 2–3 accurate sentences.',
        note: 'Under 20 words misses detail; over 35 words risks repetition and extra slips.',
      },
    ],
    examTraps: [
      'Spending 20 minutes polishing Parts 1–3 leaves under-developed Part 4 formal emails, which carry heavy communicative weight.',
    ],
    relatedLessonIds: [25, 26],
    relatedPracticeModes: ['writing'],
  },
  {
    id: 'kb-writing-part2-part3-formulas',
    title: 'Formulas for Writing Part 2 (20–30w) & Part 3 (30–40w)',
    category: 'writing',
    difficulty: 'Intermediate',
    tags: ['part 2', 'part 3', 'A-R formula', 'A-R-E formula', 'social network'],
    summary: 'Simple paragraph structures that keep short and forum answers direct, linked, and within word limits.',
    explanation:
      'Because word budgets in Part 2 and Part 3 are tight, every sentence must earn its place. Structured mini-formulas prevent off-topic introductions while guaranteeing complete answers and clear linking.',
    keyRules: [
      'Part 2 A-R Formula (Answer + Reason/Detail): Sentence 1 answers directly; Sentence 2 adds one specific reason or goal.',
      'Part 3 A-R-E Formula (Answer + Reason + Example/Nuance): Answer clearly in sentence 1, explain why with a connector ("because", "since"), add a concrete example or concession ("However").',
      'Read each Part 3 member question carefully: respond directly to what THAT person asked (past experience vs preference vs suggestion).',
    ],
    examples: [
      {
        label: 'Part 3 (37 words)',
        correct: 'I generally prefer sending emails for study matters because they create a clear written record of dates and instructions. However, if an issue is urgent, a brief phone call resolves it much faster.',
        note: 'Direct answer + reason + practical exception inside 30–40 words.',
      },
    ],
    examTraps: [
      'Never use text-speak abbreviations ("u", "pls", "bcoz", emojis) in Part 1–3 responses.',
    ],
    relatedLessonIds: [27, 28],
    relatedPracticeModes: ['writing'],
  },
  {
    id: 'kb-writing-complex-proofreading',
    title: 'Cohesion, Complex Sentences & 5-Point Proofreading Routine',
    category: 'writing',
    difficulty: 'Exam Mastery',
    tags: ['cohesion', 'complex sentences', 'proofreading', 'punctuation', 'spelling'],
    summary: 'Demonstrating B2 sentence variety and catching avoidable slips in the final 3–4 minutes.',
    explanation:
      'Examiners reward clear cohesion and varied grammatical structures (subordinate clauses, non-defining relative clauses, conditionals) only when punctuation and accuracy stay intact. A fast, systematic proofreading routine recovers lost accuracy marks.',
    keyRules: [
      'Upgrade two choppy simple sentences using "because", "although", "which", or "so that".',
      'Check 5 areas in order: (1) Word count window, (2) Verb tense consistency, (3) Subject–verb agreement, (4) Capital letters & full stops / no comma splices, (5) Formal email contractions check.',
    ],
    examples: [
      {
        label: 'Combining clauses',
        incorrect: 'The seminar moved to North Campus. This is far from my home. Many students are worried.',
        correct: 'The seminar has been relocated to North Campus, which creates a significantly longer commute for many students.',
        note: 'Combines cause and result concisely with a relative clause.',
      },
    ],
    examTraps: [
      'Do not force overly long 40-word sentences that lose grammar control—balance 1–2 complex sentences with crisp clear statements.',
    ],
    relatedLessonIds: [29, 33, 34],
    relatedPracticeModes: ['writing', 'grammar'],
  },

  // 5. EMAIL WRITING
  {
    id: 'kb-email-part4-informal',
    title: 'Writing Part 4A: Informal Email to a Friend (40–50 Words)',
    category: 'email-writing',
    difficulty: 'Intermediate',
    tags: ['part 4', 'informal email', 'friend', 'contractions', 'tone'],
    summary: 'Achieving natural conversational warmth, contractions, reaction, and a friendly suggestion in 40–50 words.',
    explanation:
      'In Part 4, both emails react to the exact same club/society change notice. The first email is addressed to a friend who also belongs to the club. Examiners expect an unmistakably friendly, relaxed register clearly distinct from the formal email.',
    keyRules: [
      'Greeting: "Hi [First Name]," or "Hey [Name],".',
      'Use natural contractions ("I’m", "didn’t", "can’t", "we’ll") and friendly reactions.',
      'React to the exact announcement and ask a question or propose a shared plan.',
      'Sign off casually: "Best,", "Cheers,", or "Speak soon," + First Name.',
    ],
    examples: [
      {
        label: '46-word model',
        correct: 'Hi Hamza, Did you see the society’s email? They’ve moved Saturday’s workshop to Sunday afternoon at North Campus! It’s annoying because I had family plans, though Sunday gives us extra revision time. Are you still going? Maybe we can share a ride. Best, Saad',
        note: 'Natural contractions, emotional reaction, practical suggestion, exact 40–50 word fit.',
      },
    ],
    examTraps: [
      'Writing "Dear Sir" or "I would be grateful" to your friend collapses the Part 4 register contrast.',
    ],
    relatedLessonIds: [30, 32],
    relatedPracticeModes: ['writing'],
  },
  {
    id: 'kb-email-part4-formal',
    title: 'Writing Part 4B: Formal Email to an Organisation (120–150 Words)',
    category: 'email-writing',
    difficulty: 'Exam Mastery',
    tags: ['part 4', 'formal email', 'yours faithfully', 'polite requests', 'register'],
    summary: 'Structuring a diplomatic 3-paragraph formal email with polite modals, zero contractions, and constructive solutions.',
    explanation:
      'The second Part 4 task requires writing to a club secretary, coordinator, or institution manager about the same announcement. To hit B2/C1 descriptors, maintain respectful diplomacy, clear paragraphing, zero contractions, and actionable suggestions.',
    keyRules: [
      'Greeting: "Dear Sir or Madam," or "Dear Programme Coordinator," (if no name given) or "Dear Mr/Ms [Surname],".',
      'Paragraph 1: State clearly why you are writing, referencing the specific announcement.',
      'Paragraph 2: Acknowledge practical constraints tactfully, then explain how the change affects members.',
      'Paragraph 3: Make polite indirect requests ("Could you kindly confirm...", "I would be grateful if...") and propose a constructive alternative.',
      'Sign-off: "Yours faithfully," (unknown name) or "Yours sincerely," (named recipient) + Full Name.',
    ],
    examples: [
      {
        label: 'Diplomatic opening',
        incorrect: 'Why did you shift the timing? This is very unfair for us.',
        correct: 'While I understand that unforeseen logistical issues can require adjustments, the revised timing creates a difficulty for participants travelling from outside the city.',
        note: 'Concession + polite impact statement sounds genuinely professional.',
      },
    ],
    examTraps: [
      'Never use contractions ("don’t", "I’m", "won’t") or casual closings ("Cheers", "Bye") in Part 4B.',
      'Demanding a refund aggressively without offering alternatives weakens communicative tone.',
    ],
    relatedLessonIds: [31, 32],
    relatedPracticeModes: ['writing'],
  },
  {
    id: 'kb-email-salutations-contrast',
    title: 'Part 4 Dual-Register Contrast & Sign-Off Rules',
    category: 'email-writing',
    difficulty: 'Exam Mastery',
    tags: ['register contrast', 'yours sincerely', 'yours faithfully', 'paired emails'],
    summary: 'Side-by-side comparison of greetings, tone, vocabulary, and closings between Part 4A and Part 4B.',
    explanation:
      'The core diagnostic criterion of Writing Part 4 is whether you convincingly write for two completely different audiences. Preparing equivalent pairs in advance ensures instant tone switching under time pressure.',
    keyRules: [
      'Unknown recipient ("Dear Sir/Madam" or role title) -> "Yours faithfully,".',
      'Named recipient ("Dear Ms Khan,") -> "Yours sincerely,".',
      'Never mix "Dear" + "Cheers" or "Hi" + "Yours faithfully".',
    ],
    examples: [
      {
        label: 'Equivalent message contrast',
        incorrect: 'Formal: "Can you tell me if there’s a recording? Thanks."',
        correct: 'Informal: "Do you know if there’s a recording?" | Formal: "Could you kindly confirm whether a recording will be made available?"',
        note: 'Same communicative request shifted cleanly across registers.',
      },
    ],
    examTraps: [
      'Do not repeat the exact same sentence phrasing verbatim across both emails.',
    ],
    relatedLessonIds: [30, 31, 32],
    relatedPracticeModes: ['writing'],
  },

  // 6. ENGLISH COMMUNICATION
  {
    id: 'kb-comm-register-audience',
    title: 'Register Control & Audience Awareness in Workplace English',
    category: 'english-communication',
    difficulty: 'Intermediate',
    tags: ['register', 'audience', 'tone', 'professional communication'],
    summary: 'Adapting vocabulary, contractions, and sentence directness for peers vs managers or examiners.',
    explanation:
      'Effective business and academic communication depends on matching language to the reader. Polite indirectness, hedged criticism, and precision signal professionalism with senior stakeholders, whereas warmth and brevity suit colleagues you know well.',
    keyRules: [
      'Use neutral/formal register in client emails, audit queries, and institutional requests.',
      'Soften negative news with objective phrasing ("creates a scheduling conflict") rather than personal blame ("you ruined our plans").',
      'Keep requests explicit, polite, and actionable so the reader knows exactly how to reply.',
    ],
    examples: [
      {
        label: 'Reporting an issue',
        incorrect: 'Your portal is broken and I cannot log in.',
        correct: 'I am experiencing difficulty accessing the student portal and would appreciate your assistance in restoring access.',
        note: 'Focuses factually on the symptom and desired resolution.',
      },
    ],
    examTraps: [
      'Overusing archaic phrases ("Respected Sir, I beg to state...") sounds unnatural in modern business English—aim for clear, polite standard phrasing.',
    ],
    relatedLessonIds: [15, 25, 31],
    relatedPracticeModes: ['writing', 'vocabulary'],
  },
  {
    id: 'kb-comm-polite-requests-disagreement',
    title: 'Polite Requests, Suggestions & Constructive Disagreement',
    category: 'english-communication',
    difficulty: 'Exam Mastery',
    tags: ['indirect questions', 'suggestions', 'disagree politely', 'apologising'],
    summary: 'Diplomatic sentence frames for questioning decisions, recommending options, and apologising clearly.',
    explanation:
      'In both Aptis Writing tasks and Chartered Accountancy workplace communication, expressing disagreement or making a complaint politely requires modal verbs (could, would, might), acknowledgement clauses, and solution-oriented wording.',
    keyRules: [
      'Polite information request: "I would appreciate clarification on whether..." / "Could you kindly confirm...".',
      'Constructive suggestion: "Would the committee consider..." / "One practical option might be to...".',
      'Tactful disagreement: "While I recognise the benefit of X, I have a concern regarding Y."',
    ],
    examples: [
      {
        label: 'Polite indirect order',
        incorrect: 'Could you please tell me when does the library open?',
        correct: 'Could you please tell me when the library opens?',
        note: 'Drop auxiliary "does" and keep Subject + Verb order after "tell me".',
      },
    ],
    examTraps: [
      'Watch word order after "I would like to know where..." ("...where the hall is", never "...where is the hall").',
    ],
    relatedLessonIds: [8, 28, 31],
    relatedPracticeModes: ['grammar', 'writing'],
  },
  {
    id: 'kb-comm-clarifying-summarising',
    title: 'Clarity, Conciseness & Summarising Action Points',
    category: 'english-communication',
    difficulty: 'Foundation',
    tags: ['conciseness', 'clarity', 'purpose', 'action points'],
    summary: 'Eliminating wordy filler so every business message states its purpose in line one.',
    explanation:
      'Busy readers skim the opening sentence first to understand why a message was sent. Replacing circular introductions with concrete verbs, exact dates, and concise action questions improves comprehension immediately.',
    keyRules: [
      'State purpose immediately in sentence 1 ("I am writing regarding the revised workshop date...").',
      'Prefer active, clear verbs ("confirm", "enquire", "suggest", "attend") over vague filler phrases.',
      'Close formal messages with a polite forward-looking sentence ("I look forward to your guidance.").',
    ],
    examples: [
      {
        label: 'Cutting filler',
        incorrect: 'With reference to the subject cited above, I hereby humbly wish to inform your good office that...',
        correct: 'I am writing regarding the notice published on 12 May announcing the schedule change.',
        note: 'Modern, direct, and polite without unnecessary clutter.',
      },
    ],
    examTraps: [
      'Wordy filler consumes your 120–150 word formal budget before you explain the issue or ask key questions.',
    ],
    relatedLessonIds: [25, 29, 31],
    relatedPracticeModes: ['writing'],
  },

  // 7. EXAMINATION PREPARATION
  {
    id: 'kb-exam-icap-ecs-structure',
    title: 'ICAP ECS Assessment Blueprint: 110 Minutes & Three Components',
    category: 'exam-preparation',
    difficulty: 'Foundation',
    tags: ['ICAP ECS', 'Aptis General', 'exam structure', '110 minutes', 'timing'],
    summary: 'Official structure, question counts, and time limits of Core, Reading, and Writing in ICAP ECS.',
    explanation:
      'The ICAP English Communication Skills (ECS) assessment uses the British Council Aptis General Core (Grammar & Vocabulary), Reading, and Writing modules totalling 110 minutes (1 hour 50 minutes). Speaking and Listening are not part of this 3-component ICAP ECS sitting format described in the syllabus & FAQs.',
    keyRules: [
      'Core (Grammar & Vocabulary): 25 minutes · 25 Grammar 3-option MCQs + 25 Vocabulary items (50 total).',
      'Reading: 35 minutes · 4 parts (Sentence completion, Two 6-sentence orders, 4-person Opinion match, 750-word Heading match).',
      'Writing: 50 minutes · 4 parts (Word replies, 20–30w short text, 3x 30–40w chat replies, 40–50w informal + 120–150w formal email).',
    ],
    examples: [
      {
        label: 'Full timed mock pacing',
        correct: 'Complete Core (25m) -> Reading (35m) -> Writing (50m) in one uninterrupted sitting.',
        note: 'Use Engi Mocks 1–3 to practise switching mentally between rapid Core items and sustained Writing.',
      },
    ],
    examTraps: [
      'Time does NOT roll over from Reading into Writing—practise finishing each section independently on time.',
    ],
    relatedLessonIds: [1, 34],
    relatedPracticeModes: ['grammar', 'vocabulary', 'reading', 'writing'],
  },
  {
    id: 'kb-exam-passing-routes-reports',
    title: 'ICAP ECS Passing Routes, B2 Benchmarks & Candidate Reports',
    category: 'exam-preparation',
    difficulty: 'Foundation',
    tags: ['passing marks', 'B2 benchmark', '38', '40', 'compensatory route', 'candidate report'],
    summary: 'How the Standard B2 route and Average-Score Compensatory Route work, and how results are issued.',
    explanation:
      'According to official ICAP ECS FAQs, candidates pass either by achieving CEFR B2 or higher in both Reading (benchmark 38) and Writing (benchmark 40), OR via an Average-Score Compensatory Route using Core (Grammar & Vocabulary).',
    keyRules: [
      'Standard Route: Achieve >= B2 in BOTH Reading (benchmark: 38) and Writing (benchmark: 40).',
      'Average-Score Route: Achieve B2 in one skill and B1 in the other, PROVIDED the average Aptis skill score across Reading, Writing, and Core reaches the B2 benchmark of the B1 skill (38 if Reading is B1; 40 if Writing is B1).',
      'ICAP Result Card states Pass/Fail; British Council emails the detailed Aptis Candidate Report with numerical skill scores and CEFR grades.',
    ],
    examples: [
      {
        label: 'Compensatory average illustration',
        correct: 'Reading B2 (42) + Core (40) + Writing B1 (38) -> Average = 40.0, meeting Writing’s 40 B2 threshold.',
        note: 'A strong Core score protects you if one primary skill lands slightly below B2.',
      },
    ],
    examTraps: [
      'Do not neglect Core Grammar & Vocabulary assuming only Reading and Writing count.',
    ],
    relatedLessonIds: [1, 2],
    relatedPracticeModes: ['grammar', 'vocabulary'],
    contentGapNote:
      'British Council Aptis uses proprietary item-response scaling (0–50 skill scores) and human Writing examiner calibration that are NOT publicly disclosed. Engi Premium practice percentages measure question accuracy and word-count discipline locally and cannot predict official Aptis scaled scores or certify CEFR grades.',
  },
  {
    id: 'kb-exam-study-rhythm',
    title: '8-Week Study Strategy, Error Notebook & Exam-Day Checklist',
    category: 'exam-preparation',
    difficulty: 'Intermediate',
    tags: ['study plan', 'mock exams', 'error notebook', 'readiness'],
    summary: 'Turning diagnostic results, Error Notebook logs, and timed mocks into systematic score gains.',
    explanation:
      'Steady preparation beats last-minute cramming because English grammar control, reading speed, and email fluency build through spaced repetition. Pair each curriculum module with targeted drills and resolve recurring mistakes before each full Mock.',
    keyRules: [
      'Week 1–3: Module 1–3 (Core Foundations, Grammar, Vocabulary) -> Term Test 1 (Core).',
      'Week 4–5: Module 4 (Reading Parts 1–4) -> Term Test 2 (Reading).',
      'Week 6–7: Module 5 (Writing Parts 1–4 + Paired Emails) -> Term Test 3 (Writing).',
      'Week 8: Resolve Error Notebook items + complete Mocks 1, 2, and 3 in timed conditions.',
    ],
    examples: [
      {
        label: 'Post-mock review loop',
        correct: 'Finish Mock 1 -> Review every missed rule in Knowledge Base -> Drill weak topic in Practice Arena -> Attempt Mock 2.',
        note: 'Analysing errors between mocks drives larger score gains than taking mocks back-to-back.',
      },
    ],
    examTraps: [
      'Avoid attempting Mock 2 immediately after Mock 1 without clearing recurring grammar or cohesion errors first.',
    ],
    relatedLessonIds: [2, 33, 34],
    relatedPracticeModes: ['grammar', 'reading', 'writing'],
  },

  // 8. COMMON STUDENT MISTAKES
  {
    id: 'kb-mistakes-top-icap-traps',
    title: 'Top Grammar & Vocabulary Mistakes Among CA Candidates',
    category: 'common-mistakes',
    difficulty: 'Exam Mastery',
    tags: ['common mistakes', 'despite of', 'advices', 'discuss about', 'return back'],
    summary: 'High-frequency errors that repeatedly cost B2 marks in Core and Writing scripts.',
    explanation:
      'Many capable Pakistani CA students lose accuracy marks on a predictable shortlist of preposition, noun-countability, and redundancy errors. Eliminating these top traps immediately raises writing accuracy.',
    keyRules: [
      'Write "Despite X" or "In spite of X" (never "Despite of X").',
      'Write "discuss a topic" (never "discuss about"), "return" (never "return back"), "comprise" (never "comprise of").',
      'Write "information / advice / feedback / research" without "-s" or "a/an".',
      'Write "I look forward to hearing from you" (gerund after preposition "to").',
    ],
    examples: [
      {
        label: 'Redundant preposition',
        incorrect: 'We discussed about the new audit schedule in detail.',
        correct: 'We discussed the new audit schedule in detail.',
        note: '"Discuss" takes a direct object ("discuss + noun").',
      },
      {
        label: 'Look forward to',
        incorrect: 'I look forward to hear from you soon.',
        correct: 'I look forward to hearing from you soon.',
        note: '"To" here is a preposition requiring noun or "-ing".',
      },
    ],
    examTraps: [
      'In Formal Emails, proofread specifically for "discuss about", "advices", and "I am agree" ("agree" is a verb: write "I agree", not "I am agree").',
    ],
    relatedLessonIds: [3, 10, 33],
    relatedPracticeModes: ['grammar', 'writing'],
  },
  {
    id: 'kb-mistakes-urdu-interference',
    title: 'Urdu-to-English Translation Traps to Avoid',
    category: 'common-mistakes',
    difficulty: 'Intermediate',
    tags: ['Urdu interference', 'translation errors', 'since for', 'give exam', 'cousin brother'],
    summary: 'Why literal word-for-word translation from Urdu produces unnatural collocations and tense errors.',
    explanation:
      'Urdu uses Subject-Object-Verb order, omits dummy subjects, and shares one postposition where English separates duration ("for") from starting points ("since"). Thinking in English clause structures eliminates these interference patterns.',
    keyRules: [
      'Say "take / sit an exam" (never "give an exam" as a candidate).',
      'Say "have been waiting for two hours" (never "am waiting since two hours").',
      'Say "my cousin" (never "cousin brother / cousin sister") and "real brother" -> "brother".',
      'Say "I agree" (never "I am agree") and "It is raining" (never "Is raining").',
    ],
    examples: [
      {
        label: 'Missing dummy subject + tense',
        incorrect: 'From morning it is raining, so is difficult to reach.',
        correct: 'It has been raining since morning, so it is difficult to arrive on time.',
        note: 'Includes explicit "It", Present Perfect Continuous for duration to now, and "since" + start point.',
      },
    ],
    examTraps: [
      'Watch "revert back" and "kindly do the needful"—replace with standard international English ("reply", "could you please assist").',
    ],
    relatedLessonIds: [5, 16, 33],
    relatedPracticeModes: ['grammar', 'collocations', 'writing'],
  },
  {
    id: 'kb-mistakes-comma-splice-runon',
    title: 'Comma Splices, Run-On Sentences & Capitalisation Errors',
    category: 'common-mistakes',
    difficulty: 'Foundation',
    tags: ['comma splice', 'run-on sentence', 'punctuation', 'capitalisation'],
    summary: 'How to fix two joined sentences without losing punctuation accuracy in Writing Parts 2–4.',
    explanation:
      'Joining two complete independent clauses with only a comma ("The venue changed, students are worried.") is a comma splice. Aptis Writing descriptors specifically penalise persistent punctuation slips that blur sentence boundaries.',
    keyRules: [
      'Fix comma splices in 3 ways: (1) Full stop ("...changed. Students..."), (2) Semicolon ("...changed; however, students..."), (3) Comma + FANBOYS ("...changed, so students...").',
      'Always capitalise the pronoun "I", days/months ("Monday", "November"), cities/organisations, and sentence openings.',
      'Words like "however", "therefore", and "moreover" CANNOT join two independent clauses after a mere comma—use a full stop or semicolon before them.',
    ],
    examples: [
      {
        label: 'However comma splice',
        incorrect: 'The library closes early, however we can study online.',
        correct: 'The library closes early; however, we can study online.',
        note: '"However" is a conjunctive adverb, so place a semicolon or full stop before it.',
      },
    ],
    examTraps: [
      'Check every "however" and "therefore" during your final 3-minute proofreading pass.',
    ],
    relatedLessonIds: [25, 29, 33],
    relatedPracticeModes: ['writing', 'grammar'],
  },
];
