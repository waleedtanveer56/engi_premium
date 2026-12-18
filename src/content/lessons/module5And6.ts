import type { Lesson } from '../../types';
import { buildLessonQuestionSets } from './lessonHelpers';

export const MODULE_5_AND_6_LESSONS: Lesson[] = [
  // ==================== MODULE 5: WRITING MASTERY (LESSONS 25–32) ====================
  {
    id: 25,
    numberLabel: 'Lesson 25',
    moduleId: 5,
    title: 'Writing Fundamentals: Official Rubric, Punctuation & Word-Count Control',
    skill: 'writing',
    level: 'Foundation',
    estimatedMinutes: 35,
    interactiveWritingTaskIds: ['wp2-1'],
    objectives: [
      'Understand exactly how British Council Aptis examiners score Writing Parts 1, 2, 3, and 4',
      'Master essential punctuation (capitalisation, full stops, commas, apostrophes, semicolons) and clean British/consistent spelling',
      'Adopt the official 50-minute Writing pacing plan (3m / 7m / 10m / 30m)',
    ],
    whatYouWillLearn: [
      'Why Part 1 is graded strictly on communicative clarity while Parts 2–4 test grammar, cohesion, vocabulary, and punctuation',
      'How staying inside official word limits protects both accuracy and timing',
      'Eliminating comma splices, missing capitals ("i" -> "I"), and run-on sentences',
    ],
    beginnerIntro:
      'For many ICAP candidates, Writing (B2 benchmark: 40) is the component that decides Pass or Fail. Unlike Core and Reading, Writing is marked by trained human examiners against published descriptors. The secret to reaching B2 and C1 is NOT using obscure dictionary words—it is answering every part of the prompt cleanly, keeping strictly within the target word range, linking sentences logically, proofreading punctuation/spelling, and displaying unmistakable contrast between informal and formal register in Part 4.',
    urduIntroNote:
      'ICAP ECS Writing میں کامیابی کا راز مشکل الفاظ رٹنا نہیں بلکہ: (1) سوال کا مکمل جواب دینا، (2) الفاظ کی مقررہ حد (Word Limit) میں رہنا، (3) درست گرامر اور Punctuation، اور (4) Part 4 میں Informal اور Formal لہجے کا واضح فرق رکھنا ہے۔',
    concepts: [
      {
        heading: 'Official Aptis Writing Structure & Marking Criteria (50 Minutes)',
        explanation: 'Every task tests a distinct skill level—treat each part according to its exact rubric:',
        comparisonTable: {
          headers: ['Part', 'Target Time', 'Word Limit', 'Primary Examiner Focus'],
          rows: [
            ['Part 1 (5 messages)', '≤ 3 min', 'Individual words (Engi tip: 1–5w)', 'Task fulfilment & communication (spelling/capitalisation/grammar not penalised)'],
            ['Part 2 (Short text)', '≤ 7 min', '20–30 words', 'On-topic full sentences, accurate grammar, punctuation, spelling, basic cohesion'],
            ['Part 3 (3 social Qs)', '≤ 10 min', '30–40 words each', 'All 3 answered on topic, linear cohesive flow, B1/B2 grammar & vocabulary accuracy'],
            ['Part 4 (2 emails)', '~ 30 min', '40–50w (Inf) + 120–150w (Frm)', 'TWO CLEARLY DIFFERENT REGISTERS, complex grammar, rich cohesion, full task fulfilment'],
          ],
        },
        examTrap: 'Writing 60 words for a 20–30 word task does NOT impress examiners—it doubles your error rate and steals Part 4 time!',
      },
    ],
    workedExamples: [
      {
        id: 'l25-we1',
        question: 'Which sentence has clean punctuation and capitalisation?',
        options: [
          'i joined the club last week, it has already helped my english.',
          'I joined the club last week, and it has already helped my English.',
          'I joined the club last week it has already helped my English',
        ],
        correctIndex: 1,
        reason: 'Capitalises "I" and "English", joins two clauses cleanly with ", and", and ends with a full stop.',
        wrongAnalysis: 'Option A has lowercase "i/english" plus a comma splice; Option C is a run-on missing a full stop.',
        ruleTested: 'Capitalisation & sentence boundaries',
        recognitionTip: 'Always capitalise "I", days/months, cities, and languages ("English").',
      },
    ],
    ...buildLessonQuestionSets(25, 'writing'),
    commonMistakes: [
      { incorrect: 'Writing lowercase "i" or "english" under typing speed', correct: 'Always capitalise "I", "English", "Monday", "Karachi"', why: 'Punctuation & capitalisation are explicitly assessed in Parts 2–4.', tip: 'Scan every sentence start and "I" during proofreading.' },
      { incorrect: 'Joining two full sentences with only a comma', correct: 'Use a full stop (.), semicolon (;), or comma + and/but/so', why: 'Comma splices lower grammar and punctuation scores.', tip: 'Check every comma.' },
      { incorrect: 'Exceeding word limits by 50%+', correct: 'Stay cleanly inside 20–30w, 30–40w, 40–50w, and 120–150w', why: 'Official syllabus warns over-writing causes extra mistakes.', tip: 'Monitor the live word counter.' },
      { incorrect: 'Using SMS shorthand ("u", "pls", "bcz")', correct: 'Write full standard English words in Parts 2–4', why: 'Text-message slang hurts spelling and register.', tip: 'Even Informal Email 1 uses real contractions ("I’m"), never "u/pls".' },
      { incorrect: 'Submitting without 3 minutes of proofreading', correct: 'Reserve the final 3–4 minutes to check verbs, articles, and spelling', why: 'Self-correcting 4–5 slips strengthens accuracy and prevents avoidable mark losses.', tip: 'Stop drafting at minute 46.' },
    ],
    summaryPoints: [
      'Budget your 50 minutes strictly: ≤3m (Part 1), ≤7m (Part 2), ≤10m (Part 3), ~30m (Part 4 + proofread).',
      'Respect word limits, clean punctuation, and exact rubric expectations for each part.',
    ],
    homework: {
      title: 'Punctuation & Clarity Polish',
      instructions: [
        'Use the interactive Writing practice prompt in this lesson or open Writing Workshop to practise and self-check a 20–30 word response.',
      ],
      expectedMinutes: 15,
    },
  },
  {
    id: 26,
    numberLabel: 'Lesson 26',
    moduleId: 5,
    title: 'Writing Part 1 Mastery: Word-Level Communicative Replies',
    skill: 'writing',
    level: 'Foundation',
    estimatedMinutes: 25,
    interactiveWritingTaskIds: ['wp1-set-1', 'wp1-set-2'],
    objectives: [
      'Complete all 5 Part 1 text-message prompts using individual words or ultra-short phrases (no extended sentences; Engi target: 1–5 words each) within 2–3 minutes',
      'Focus purely on direct, intelligible answers without wasting time on full sentences',
    ],
    whatYouWillLearn: [
      'Exact official Part 1 marking scale (0 to 3: task fulfilment and communicative competence)',
      'Fast, unmistakable answers for common club questions (city, hobby, food, time, weather, transport)',
      'Why brevity in Part 1 directly boosts your Part 4 time budget',
    ],
    beginnerIntro:
      'Writing Part 1 simulates five quick text messages from members of a club or course you have just joined ("What is your favourite sport?", "Where do you usually study?", "What drink would you like?"). Official British Council / ICAP syllabus guidance specifies NO extended sentence writing—just individual words (no grammar, spelling, or capitalisation penalty provided meaning is intelligible). As an Engi pacing strategy, keep replies concise (1 to 5 words per box), stay under 3 minutes, and move straight to Part 2.',
    urduIntroNote:
      'Writing Part 1 میں 5 مختصر سوالوں کے صرف الفاظ یا نہایت مختصر جوابات دینے ہوتے ہیں، پورے جملے نہیں۔ وقت بچانے کے لیے 1 سے 5 الفاظ میں واضح جواب دیں اور 3 منٹ سے کم میں مکمل کریں تاکہ Part 4 کے لیے بھرپور وقت بچ سکے۔',
    concepts: [
      {
        heading: 'Part 1: Ideal Answers vs. Time-Wasting Answers',
        explanation: 'Compare concise full-credit answers against unnecessarily long or off-topic ones:',
        comparisonTable: {
          headers: ['Club Message', 'Ideal 1–3 Word Reply (Full Credit)', 'What to Avoid'],
          rows: [
            ['What city do you live in?', 'Lahore', 'A 25-word biography of Lahore'],
            ['Which day suits you best?', 'Saturday evenings', 'Leaving it blank or writing "Yes"'],
            ['How do you travel to class?', 'By bus', '"I always go by bus because traffic is bad..."'],
            ['What drink would you like?', 'Green tea', '"Book" (off-topic / unintelligible)'],
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'l26-we1',
        question: 'Message: "What time do you usually wake up on weekdays?" Best Part 1 response?',
        options: ['6:30 am', 'Because I have early morning audit classes I wake up very early every single weekday.', 'Monday'],
        correctIndex: 0,
        reason: '"6:30 am" directly and intelligibly answers the question in 2 seconds.',
        wrongAnalysis: 'Option B wastes time; Option C ("Monday") answers the wrong question ("Which day?" instead of "What time?").',
        ruleTested: 'Part 1 direct task fulfilment',
        recognitionTip: 'Match the Wh-word (Where -> place, When -> time/day, What -> item).',
      },
    ],
    ...buildLessonQuestionSets(26, 'writing'),
    commonMistakes: [
      { incorrect: 'Answering "What time?" with a day ("Friday")', correct: 'Check the exact question word (Who/What/Where/When/How)', why: 'Off-topic replies lose intelligibility/fulfilment points.', tip: 'Match Wh-word to answer type.' },
      { incorrect: 'Writing 20-word sentences for all five boxes', correct: 'Use 1–5 clear words per box', why: 'Wastes 6–8 minutes needed for Part 4.', tip: 'Target 2 minutes total.' },
      { incorrect: 'Over-editing spelling for 3 minutes', correct: 'Keep words legible and move on quickly', why: 'Official Part 1 rubric prioritises communicative intelligibility.', tip: 'Save perfectionist editing for Parts 2–4.' },
      { incorrect: 'Leaving one of the five messages empty', correct: 'Always answer all 5 boxes', why: 'Score 3 requires all five responses to be intelligible.', tip: 'Count 5/5 before clicking Next.' },
      { incorrect: 'Answering "Yes/No" to a "Which / What" question', correct: 'Give a concrete noun or phrase', why: '"Yes" does not answer "What snack do you want?".', tip: 'Supply the specific item.' },
    ],
    summaryPoints: [
      'Give 5 direct, intelligible individual-word or ultra-short replies (Engi pacing target: 1–5 words) matching each question word.',
      'Finish Part 1 in ≤3 minutes so Parts 2, 3, and 4 have full breathing room.',
    ],
    homework: {
      title: '2-Minute Part 1 Speed Drill',
      instructions: [
        'Practise both Part 1 message sets in the Writing Workshop / Practice Arena under a 3-minute timer.',
      ],
      expectedMinutes: 10,
    },
  },
  {
    id: 27,
    numberLabel: 'Lesson 27',
    moduleId: 5,
    title: 'Writing Part 2 Mastery: Short Text Precision (20–30 Words)',
    skill: 'writing',
    level: 'Intermediate',
    estimatedMinutes: 35,
    interactiveWritingTaskIds: ['wp2-1', 'wp2-2', 'wp2-3'],
    objectives: [
      'Write a crisp, error-free, on-topic 20–30 word response within 7 minutes',
      'Link 2–3 accurate sentences using simple cohesion ("because", "so", "in addition", "also")',
      'Eliminate filler words that push responses past 30 words',
    ],
    whatYouWillLearn: [
      'The 2-Sentence Formula for hitting 24–28 words cleanly every time',
      'Comparing Weak, Acceptable, and Strong Part 2 model responses cleanly',
      'Live word-count self-editing before submitting',
    ],
    beginnerIntro:
      'Writing Part 2 asks one straightforward question linked to the club or course theme (for example: "Please tell us why you joined this programme and what you hope to gain. Write 20–30 words."). This is your first chance to demonstrate clean sentence grammar, punctuation, spelling, and cohesion. Use the 2-Sentence Formula: Sentence 1 directly answers Part A of the prompt (~13 words); Sentence 2 links with a connector ("In addition," / "I also hope...") to answer Part B (~13 words). Total = 26 words—right in the golden zone!',
    urduIntroNote:
      'Writing Part 2 میں 20 سے 30 الفاظ کے اندر 2 مکمل، مربوط اور درست جملے لکھیں۔ 30 الفاظ سے زیادہ لکھنے سے وقت ضائع ہوتا ہے اور گرامر کی غلطیوں کا امکان بڑھ جاتا ہے۔',
    concepts: [
      {
        heading: 'The 2-Sentence Golden Formula (24–28 Words)',
        explanation: 'Never write a disconnected shopping list of fragments—connect two complete sentences cleanly:',
        formula: 'Sentence 1 (Direct Answer + Reason, ~13w) + Connector + Sentence 2 (Second Detail / Goal, ~13w)',
        examples: [
          {
            sentence: 'I joined this club to improve my formal business writing and discuss practical case studies. I also hope to build confidence by practising regularly with motivated peers. (27 words)',
            note: 'Directly on topic, 27 words (ideal), linked with "also", zero errors.',
            incorrect: 'I join club for English. Good for CA. I want pass exam very fast and learn many things every day with friends in library. (24 words — broken grammar & choppy list)',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'l27-we1',
        question: 'Prompt: "Tell us about your free time and how often you can join club activities (20–30 words)." Which response hits ALL Part 2 rubric goals?',
        options: [
          'Free time Sunday only. Like reading.',
          'Although my weekdays are busy with audit training, I am usually free on Saturday afternoons and Sunday mornings. Therefore, I can attend club sessions every weekend. (26 words)',
          'I have many hobbies in my life and I have been studying chartered accountancy for three years in Karachi where traffic is always very heavy on weekdays and sometimes on weekends too so I am not sure. (38 words)',
        ],
        correctIndex: 1,
        reason: '26 words (exact sweet spot), answers BOTH parts of the prompt, uses complex concession ("Although...") and result linker ("Therefore,"), with spotless grammar.',
        wrongAnalysis: 'Option A is too short (6 words) and fragmentary; Option C exceeds 30 words and goes off-topic about traffic.',
        ruleTested: 'Writing Part 2 task fulfilment, word limit & cohesion',
        recognitionTip: 'Aim for 24–28 words so you never risk dropping under 20 or spilling over 30.',
      },
    ],
    ...buildLessonQuestionSets(27, 'writing'),
    commonMistakes: [
      { incorrect: 'Writing 45+ words to "sound impressive"', correct: 'Trim ruthlessly to 22–29 words', why: 'Official syllabus highlights over-writing as the #1 Part 2 error.', tip: 'Cut filler words like "actually, basically, in my opinion".' },
      { incorrect: 'Answering only ONE half of a two-part question', correct: 'Tick off every keyword in the prompt before typing', why: 'Missing half the prompt caps task fulfilment.', tip: 'Split Sentence 1 = half A, Sentence 2 = half B.' },
      { incorrect: 'Listing disconnected clauses without connectors', correct: 'Link sentences with "because, so, however, also, therefore"', why: 'Rubric explicitly rewards cohesive flow over flat sentence lists.', tip: 'Include at least 1–2 connectors.' },
      { incorrect: 'Dropping articles or verb endings ("I join club")', correct: 'Proofread tense, articles ("the club"), and subject–verb agreement', why: 'In a 25-word text, every single grammar mistake stands out.', tip: 'Spend 1 full minute proofreading Part 2.' },
      { incorrect: 'Writing under 20 words', correct: 'Expand with a concise reason or concrete example to reach 24–28 words', why: 'Under-length answers limit the grammar and vocabulary you can show.', tip: 'Check the live word counter.' },
    ],
    summaryPoints: [
      'Target 24–28 words using 2 linked, grammatically spotless sentences.',
      'Address every part of the prompt and spend 60 seconds proofreading before moving to Part 3.',
    ],
    homework: {
      title: 'Timed Part 2 Self-Checked Drill',
      instructions: [
        'Complete two Part 2 prompts in the Writing Workshop (aiming for 24–28 words each), run the manual checklist, and compare against the model answer.',
      ],
      expectedMinutes: 15,
    },
  },
  {
    id: 28,
    numberLabel: 'Lesson 28',
    moduleId: 5,
    title: 'Writing Part 3 Mastery: Three Social-Network Responses (30–40 Words Each)',
    skill: 'writing',
    level: 'Intermediate',
    estimatedMinutes: 40,
    interactiveWritingTaskIds: ['wp3-1', 'wp3-2'],
    objectives: [
      'Answer all THREE social-network questions on topic within 30–40 words each (total ~10 minutes)',
      'Use a warm, natural, conversational-yet-accurate tone appropriate for fellow club members',
      'Organise each 35-word reply as a cohesive mini-paragraph (Answer -> Reason/Example -> Link/Closing thought)',
    ],
    whatYouWillLearn: [
      'The A-R-E structure (Answer + Reason + Example/Detail) for effortless 34–38 word responses',
      'Why skipping or rushing Question 3 weakens Task Fulfilment across the entire Part 3 section',
      'Balancing natural friendliness with accurate grammar and punctuation',
    ],
    beginnerIntro:
      'In Writing Part 3, three fellow club or course members post questions in a social-network forum, and you must reply to ALL THREE within ~10 minutes (30–40 words per reply). Notice the core Aptis Writing criteria: answering all three questions clearly on topic with clean grammar, varied vocabulary, and logical cohesion is essential for strong Writing marks, whereas leaving one question off-topic or incomplete weakens Task Fulfilment across Part 3. Use the A-R-E template below so every reply hits 33–38 words smoothly.',
    urduIntroNote:
      'Writing Part 3 میں تین مختلف سوالات کے 30 سے 40 الفاظ میں الگ الگ جوابات دینے ہوتے ہیں۔ ہر جواب میں تین چیزیں شامل کریں: براہِ راست جواب (Answer) + وجہ (Reason) + مختصر مثال (Example)۔ تینوں سوالات کا مکمل جواب دینا لازمی ہے۔',
    concepts: [
      {
        heading: 'The A-R-E Formula for 35-Word Social Replies',
        explanation: 'Use this crisp 3-sentence pattern for every Part 3 box (~3 minutes per question):',
        formula: 'A (Direct friendly answer, ~11w) + R (Clear reason with "because/since", ~12w) + E (Specific example or brief question back, ~12w)',
        examples: [
          {
            sentence: 'I actually prefer studying in quiet evening slots after office hours. Since my mornings are packed with client work, evening sessions help me stay focused without interruptions. Recording lectures is also super helpful when deadlines get tight. (37 words)',
            note: '37 words, friendly yet grammatically sharp, cohesive ("Since", "also"), fully on topic.',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'l28-we1',
        question: 'Member Question: "Hi! What was the most helpful workshop you have attended recently, and why?" Which response scores highest?',
        options: [
          'Last month I attended an Excel workshop. It was good.',
          'Last month I joined a practical business-writing seminar at our centre. It was genuinely useful because the trainer broke down real client emails line by line. As a result, my own workplace messages became much clearer. (36 words)',
          'Dear Sir or Madam, I am writing to formally inform you that I attended a seminar on the fifteenth of last month. Yours faithfully,',
        ],
        correctIndex: 1,
        reason: '36 words (right inside 30–40w), answers both WHAT and WHY with natural tone, accurate Past Simple, and cohesive linkers ("because", "As a result").',
        wrongAnalysis: 'Option A is severely under-length (10 words); Option C uses an unnatural formal letter format for a social forum chat.',
        ruleTested: 'Part 3 register, cohesion & 30–40w control',
        recognitionTip: 'Part 3 tone = friendly peer conversation with spotless grammar.',
      },
    ],
    ...buildLessonQuestionSets(28, 'writing'),
    commonMistakes: [
      { incorrect: 'Spending 6 minutes on Q1 and leaving only 2 minutes for Q3', correct: 'Keep each question to ~3 minutes (9 min draft + 1 min check)', why: 'All 3 answers must be complete for top Part 3 bands.', tip: 'Watch the clock per question.' },
      { incorrect: 'Using stiff formal salutations ("Dear Sir") in social replies', correct: 'Write naturally as a friendly club member ("Hi Amina, I really enjoy...")', why: 'Part 3 is a social-network forum, not a formal complaint letter.', tip: 'Keep tone warm and clear.' },
      { incorrect: 'Repeating the exact same sentence starter across all 3 answers', correct: 'Vary openings ("Personally, I...", "Last month, I...", "In my view...")', why: 'Variety shows stronger B2 lexical and grammatical range.', tip: 'Start each of the 3 answers differently.' },
      { incorrect: 'Writing 55 words per box', correct: 'Aim for 33–38 words per reply', why: 'Over-writing eats into your crucial 30-minute Part 4 budget.', tip: 'Stop right at 35–38 words.' },
      { incorrect: 'Answering only part of a two-part question ("What... and why?")', correct: 'Make sure both halves of the member’s question are answered', why: 'Task fulfilment requires full coverage.', tip: 'Include "because / since" in every reply.' },
    ],
    summaryPoints: [
      'Use Answer + Reason + Example (A-R-E) to hit 33–38 words cleanly in ~3 minutes per question.',
      'Answer ALL THREE prompts on topic with varied openings and natural cohesion.',
    ],
    homework: {
      title: 'Full 3-Question Part 3 Simulation',
      instructions: [
        'Complete a full 3-question Part 3 set in the Writing Workshop within 10 minutes and inspect your checklist and model comparisons.',
      ],
      expectedMinutes: 15,
    },
  },
  {
    id: 29,
    numberLabel: 'Lesson 29',
    moduleId: 5,
    title: 'Advanced Writing: Complex Clauses, Cohesion & Proofreading Mastery',
    skill: 'writing',
    level: 'Exam Mastery',
    estimatedMinutes: 40,
    interactiveWritingTaskIds: ['wp2-4'],
    objectives: [
      'Upgrade choppy B1 sentences into natural B2/C1 complex sentences using although, whereas, which, while, and conditionals',
      'Use a disciplined 5-point proofreading pass to catch tense, agreement, article, spelling, and register slips',
      'Avoid forced "memorised templates" that sound robotic or off-topic',
    ],
    whatYouWillLearn: [
      'Turning three short simple sentences into one fluent, high-scoring complex sentence',
      'Natural cohesive devices vs. overused/awkward connectors',
      'The 3-Minute Proofreading Checklist for Writing Part 4',
    ],
    beginnerIntro:
      'What separates a B1 script from a B2/C1 script in Writing Part 4? Look at the official British Council descriptors: B1 relies on simple sentences and stumbles when attempting complex grammar, whereas B2/C1 uses a natural range of complex structures ("Although I appreciate...", "which would allow...", "If the organisers could...") and clear cohesive devices with only minor slips. You do NOT need twenty complex clauses—just 3 to 4 clean, natural ones inside a 135-word formal email make your script shine.',
    urduIntroNote:
      'B1 اور B2/C1 تحریر میں بنیادی فرق Complex Sentences (although, which, if, whereas) اور درست Cohesion کا ہوتا ہے۔ رٹے رٹائے غیر فطری جملوں کے بجائے 3 سے 4 قدرتی Complex جملے استعمال کریں اور آخر میں 3 منٹ Proofreading ضرور کریں۔',
    concepts: [
      {
        heading: 'Upgrading B1 Sentences to B2/C1 Fluency',
        explanation: 'Study how combining ideas cleanly elevates grammatical range without adding unnecessary words:',
        comparisonTable: {
          headers: ['Choppy B1 Version', 'Fluent B2/C1 Upgrade', 'Structure Used'],
          rows: [
            ['The date changed. I work on Saturday. I cannot come.', 'Although I was eager to attend, I cannot join because the new Saturday slot clashes with my office hours.', 'Concession (Although) + Cause (because)'],
            ['Please record the class. This will help absent trainees.', 'Recording the workshop, which requires minimal setup, would greatly assist trainees who cannot attend live.', 'Non-defining relative clause (which) + who'],
            ['Give a refund or change the time.', 'If rescheduling is not feasible, I would appreciate either a recorded version or a partial fee refund.', 'First Conditional + polite modal'],
          ],
        },
        examTrap: 'Never paste memorised generic sentences that do not fit the prompt—examiners immediately spot memorised scripts and deduct Task Fulfilment marks.',
      },
    ],
    workedExamples: [
      {
        id: 'l29-we1',
        question: 'Which combined sentence is grammatically accurate and natural for a formal email?',
        options: [
          'Despite the fee increased, I still want attend the course.',
          'Although the membership fee has increased, I remain keen to participate provided that the extra workshops are included.',
          'The fee increased, however I will join, it is good.',
        ],
        correctIndex: 1,
        reason: 'Combines "Although" + Present Perfect + formal lexis ("remain keen to participate") + conditional linker ("provided that") with zero errors.',
        wrongAnalysis: 'Option A misuses "Despite + clause" and drops "to" after "want"; Option C has two comma splices.',
        ruleTested: 'Complex clause accuracy & cohesion',
        recognitionTip: 'Accuracy + controlled complexity ALWAYS beats messy ambition.',
      },
    ],
    ...buildLessonQuestionSets(29, 'writing'),
    commonMistakes: [
      { incorrect: 'Forcing five fancy words into one unreadable 45-word sentence', correct: 'Keep sentences between 12 and 24 words with clear punctuation', why: 'Overlong sentences create grammar breakdowns.', tip: 'Mix crisp medium sentences with 3–4 smooth complex sentences.' },
      { incorrect: 'Starting every sentence with "Moreover / Furthermore / However"', correct: 'Use linkers only where the logic genuinely adds or contrasts', why: 'Mechanical linker stuffing hurts fluency.', tip: 'Also use pronoun/summary cohesion ("This adjustment...").' },
      { incorrect: 'Forgetting to proofread verb tenses across the email', correct: 'Check that past announcements use Past Simple/Present Perfect and requests use polite modals', why: 'Random tense switching confuses readers.', tip: 'Check every verb in your 3-minute proofread.' },
      { incorrect: 'Mixing UK and US spelling wildly ("organise" and "organization")', correct: 'Stay consistent (British spelling is ideal for ICAP)', why: 'Consistency improves spelling impression.', tip: 'Pick one standard (-ise, colour, programme) and stick to it.' },
      { incorrect: 'Skipping the final word count check', correct: 'Check exact word counts after editing', why: 'Editing often removes or adds 10 words.', tip: 'Verify word counts last.' },
    ],
    summaryPoints: [
      'Include 3–4 accurate complex structures (although, which, if, provided that, whereas) naturally inside your Part 4 formal email.',
      'Always finish with a 3-minute 5-point proofread: Word count, Verbs/SVA, Articles/Prepositions, Punctuation/Spelling, and Register.',
    ],
    homework: {
      title: 'Sentence Upgrade Exercise',
      instructions: [
        'Open Reference Library -> Incorrect vs. Improved Models and Writing Workshop -> Part 4 Formal Email, rewrite one of your older informal paragraphs into polished formal B2/C1 prose, and audit every sentence against the 5-point proofreading checklist.',
      ],
      expectedMinutes: 15,
    },
  },
  {
    id: 30,
    numberLabel: 'Lesson 30',
    moduleId: 5,
    title: 'Writing Part 4A: Informal Email to a Friend (40–50 Words)',
    skill: 'writing',
    level: 'Exam Mastery',
    estimatedMinutes: 35,
    interactiveWritingTaskIds: ['wp4-inf-1', 'wp4-inf-2', 'wp4-inf-3'],
    objectives: [
      'Write a natural, warm, genuinely informal email to a friend reacting to a club/course change in 40–50 words',
      'Use authentic informal markers: friendly greeting, contractions, everyday vocabulary, phrasal verbs, and warm sign-off',
      'Complete Email 1 cleanly in 7–8 minutes to preserve 20+ minutes for the Formal Email',
    ],
    whatYouWillLearn: [
      'The 4-Part Informal Email Blueprint (42–48 words)',
      'Exact informal phrases that contrast sharply against Email 2',
      'Three authentic informal email practice prompts with weak/acceptable/strong models',
    ],
    beginnerIntro:
      'In Writing Part 4, you receive a short notice about a change in your club or course (for example: a workshop moving online, a fee increase, or a guest speaker cancelling). First, you write a 40–50 word INFORMAL email to a friend who is also a member. Examiners look specifically for authentic friendly register: start with "Hi [First Name],", use contractions ("I’m", "can’t", "didn’t"), share your honest reaction, ask your friend what they plan to do, and end warmly ("Speak soon," / "Best,").',
    urduIntroNote:
      'Writing Part 4 کی پہلی ای میل دوست کے نام Informal Email ہوتی ہے جس کی حد 40 سے 50 الفاظ ہے۔ اس میں Contractions (I’m, can’t)، دوستانہ الفاظ اور بے تکلف لہجہ استعمال کریں—رسمی الفاظ (Dear Sir, Yours faithfully) یہاں ہرگز نہ لکھیں۔',
    concepts: [
      {
        heading: 'The 4-Move Informal Email Template (42–48 Words)',
        explanation: 'Keep it crisp, warm, and strictly inside 40–50 words:',
        rules: [
          '1. Greeting: Hi Bilal, / Hey Sara,',
          '2. Hook + News: Did you see the club’s email? They’ve moved Saturday’s session online.',
          '3. Honest Feeling + Suggestion/Question: I’m a bit annoyed because I wanted to practise face to face, though at least we’ll save commute time. Are you still joining, or should we message the organiser?',
          '4. Warm Sign-off: Speak soon, / Catch up soon, [First Name]',
        ],
        examTrap: 'Avoid formal stiffness like "I am writing to inform you regarding the alteration" in Email 1—that destroys the dual-register contrast!',
      },
    ],
    workedExamples: [
      {
        id: 'l30-we1',
        question: 'Notice: The club has raised the monthly membership fee by 30% without adding new sessions. Which Informal Email (40–50 words) is strongest?',
        options: [
          'Dear Friend, I am writing to express my dissatisfaction regarding the thirty percent fee increment. Kindly advise your stance. Yours sincerely, Ali',
          'Hi Hamza, Did you see the email about the 30% fee jump? Honestly, I’m pretty frustrated since they haven’t even added extra classes! I might drop out if they don’t explain why. What do you think—are you renewing next month? Best, Ali (44 words)',
          'Hi Hamza, Fee went up. Very bad. Bye Ali.',
        ],
        correctIndex: 1,
        reason: '44 words (ideal 40–50w), authentic contractions ("I’m", "haven’t", "don’t"), phrasal verb ("drop out"), natural reaction, friendly question, warm sign-off.',
        wrongAnalysis: 'Option A uses formal business register for a friend; Option C is only 9 words and fragmentary.',
        ruleTested: 'Informal register & 40–50 word precision',
        recognitionTip: 'Read Email 1 aloud—would you actually send it to a close friend?',
      },
    ],
    ...buildLessonQuestionSets(30, 'writing'),
    commonMistakes: [
      { incorrect: 'Writing "Dear Friend," and "Yours sincerely,"', correct: 'Use a real first name ("Hi Sana,") and casual sign-off ("Speak soon,")', why: '"Dear Friend" sounds artificial and formulaic.', tip: 'Invent any simple friend name (Ali, Bilal, Sara, Hina).' },
      { incorrect: 'Forgetting contractions in Email 1', correct: 'Use natural contractions: I’m, didn’t, can’t, we’ll, it’s', why: 'Contractions are a prime marker of informal register (while avoiding them in Email 2 creates clear contrast!).', tip: 'Contractions ON in Email 1; OFF in Email 2.' },
      { incorrect: 'Writing 75 words for Email 1', correct: 'Stay squarely between 42 and 48 words', why: 'Exceeding 50 words wastes precious Formal Email time.', tip: 'Spend max 8 minutes on Email 1.' },
      { incorrect: 'Using rude slang or SMS abbreviations ("lol", "u", "idk")', correct: 'Keep it friendly, natural standard English', why: 'Informal still requires proper spelling and punctuation.', tip: 'Friendly != careless.' },
      { incorrect: 'Forgetting to react to the SPECIFIC change in the notice', correct: 'Mention the exact change and your personal feeling about it', why: 'Task fulfilment requires clear reaction to the prompt’s notice.', tip: 'Name the change in line 1–2.' },
    ],
    summaryPoints: [
      'Hit 42–48 words in 7–8 minutes with a natural friend greeting, contractions, honest reaction, friendly question, and casual sign-off.',
      'Never let stiff formal business phrasing creep into Email 1.',
    ],
    homework: {
      title: 'Two Informal Email Drills',
      instructions: [
        'Write two 40–50 word Informal Emails in the Writing Workshop (from the Part 4 Informal presets) and compare them against the informal checklist.',
      ],
      expectedMinutes: 15,
    },
  },
  {
    id: 31,
    numberLabel: 'Lesson 31',
    moduleId: 5,
    title: 'Writing Part 4B: Formal Email to an Organisation (120–150 Words)',
    skill: 'writing',
    level: 'Exam Mastery',
    estimatedMinutes: 45,
    interactiveWritingTaskIds: ['wp4-frm-1', 'wp4-frm-2', 'wp4-frm-3'],
    objectives: [
      'Write a structured, persuasive, polite 120–150 word formal email reacting to the club/course change',
      'Organise cleanly into 3–4 paragraphs: Purpose -> Specific Impact/Concern -> Constructive Suggestion/Request -> Polite Closing',
      'Maintain strict formal register throughout: zero contractions, formal vocabulary, polite modals, and exact salutation/sign-off pairing',
    ],
    whatYouWillLearn: [
      'The 4-Paragraph Executive Structure for 130–145 word formal emails',
      'High-scoring polite complaint and suggestion phrases for B2/C1 tone',
      'Three complete formal email tasks with weak/acceptable/strong benchmark models',
    ],
    beginnerIntro:
      'Writing Part 4B (120–150 words) carries the heaviest weight in showcasing B2/C1 proficiency—and it mirrors the exact professional emails you will write as a Chartered Accountant to partners, regulators, and clients! Never write one giant wall of text or sound aggressive ("This is terrible!"). Instead, adopt calm, respectful professionalism: state why you are writing in the opening line, explain the practical impact of the change using complex sentences and formal vocabulary, propose a constructive solution, and close courteously.',
    urduIntroNote:
      'Writing Part 4 کی دوسری ای میل کسی ادارے یا آرگنائزر کے نام Formal Email (120 سے 150 الفاظ) ہوتی ہے۔ اس میں Contractions (I’m, don’t) بالکل نہ لکھیں، چار صاف پیراگراف بنائیں، شائستہ انداز میں اپنا مسئلہ بیان کریں اور ایک عملی تجویز پیش کریں۔',
    concepts: [
      {
        heading: 'The 4-Paragraph Formal Email Architecture (130–145 Words)',
        explanation: 'Use this clean layout every time so your structure, cohesion, and word count fall neatly into place:',
        comparisonTable: {
          headers: ['Paragraph', 'Word Target', 'Purpose & Model Openers'],
          rows: [
            ['Greeting', '3–4w', '"Dear Sir or Madam," (unknown name) OR "Dear Programme Coordinator,"'],
            ['Para 1: Opening Purpose', '~25w', '"I am writing with reference to your recent email announcing that..."'],
            ['Para 2: Impact & Concern', '~45w', '"While I appreciate the logistical reasons behind this decision, moving the workshop to weekday afternoons creates a significant difficulty for working trainees..."'],
            ['Para 3: Constructive Suggestion', '~45w', '"Therefore, I would be grateful if the committee could consider offering an evening recording or an alternative weekend slot. Should neither option be feasible, could you clarify whether a partial refund is available?"'],
            ['Para 4: Closing + Sign-off', '~18w', '"Thank you for your time and assistance. I look forward to hearing from you soon. Yours faithfully, [Full Name]"'],
          ],
        },
        examTrap: 'Pair salutations accurately: "Dear Sir or Madam," -> "Yours faithfully,". "Dear Ms Khan," -> "Yours sincerely,". NEVER use contractions ("I’m / can’t / won’t") in Formal Email 2!',
      },
    ],
    workedExamples: [
      {
        id: 'l31-we1',
        question: 'Which sentence expresses polite concern and a constructive request at C1 level?',
        options: [
          'You changed the date without asking us and I’m really mad so fix it now!',
          'Although I understand that venue renovations are unavoidable, the sudden relocation has created considerable inconvenience for commuting members; therefore, I would appreciate it if the organisers could provide either a live stream or a partial refund.',
          'I am writing to say the venue changed. It is far. Please help me soon. Thanks.',
        ],
        correctIndex: 1,
        reason: 'Balanced concession ("Although I understand..."), formal lexis ("considerable inconvenience", "unavoidable"), cohesive semicolon + "therefore,", and polite conditional request ("would appreciate it if...").',
        wrongAnalysis: 'Option A is rude and informal ("I’m", "mad", "fix it"); Option C is overly basic A2/B1 syntax.',
        ruleTested: 'Formal B2/C1 tone, register & complex syntax',
        recognitionTip: 'Acknowledge the organiser’s constraints briefly ("While I appreciate...") before stating your concern—it immediately strengthens your formal tone.',
      },
    ],
    ...buildLessonQuestionSets(31, 'writing'),
    commonMistakes: [
      { incorrect: 'Slipping contractions ("I’m", "don’t", "can’t") into Email 2', correct: 'Write full forms: "I am", "do not", "cannot"', why: 'Contractions break formal register consistency.', tip: 'Scan for apostrophes during your final 2-minute check.' },
      { incorrect: 'Writing one unbroken 140-word block with no paragraphs', correct: 'Break into 3–4 crisp paragraphs with blank lines', why: 'Paragraphing improves visual organisation and cohesion.', tip: 'Opening -> Concern -> Proposal -> Closing.' },
      { incorrect: 'Using "Yours sincerely" with "Dear Sir or Madam"', correct: 'Dear Sir/Madam -> Yours faithfully; Dear Mr/Ms X -> Yours sincerely', why: 'Classic British/ICAP correspondence convention.', tip: 'No name -> Faithfully; Name -> Sincerely.' },
      { incorrect: 'Writing 190 words and running out of time to proofread', correct: 'Stop drafting around 135–145 words and proofread carefully', why: '140 spotless words outperform 195 error-filled words.', tip: 'Target 130–145 words.' },
      { incorrect: 'Sounding angry or demanding instead of constructive', correct: 'Use indirect polite modals ("Could you kindly clarify...", "I would be grateful if...")', why: 'Professional tone is central to formal register appropriateness.', tip: 'Where appropriate, propose a constructive solution.' },
    ],
    summaryPoints: [
      'Follow the 4-paragraph executive structure to hit 130–145 words cleanly.',
      'Zero contractions, formal vocabulary, polite indirect modals, complex clauses, and exact salutation/sign-off pairing.',
    ],
    homework: {
      title: 'Self-Assessed Formal Email Drill',
      instructions: [
        'Draft a 120–150 word formal email in the Writing Workshop, review it using the Reference Library and manual checklist, and write an improved second version.',
      ],
      expectedMinutes: 25,
    },
  },
  {
    id: 32,
    numberLabel: 'Lesson 32',
    moduleId: 5,
    title: 'Paired Email Register Contrast & Term Test 3 Prep',
    skill: 'writing',
    level: 'Exam Mastery',
    estimatedMinutes: 45,
    interactiveWritingTaskIds: ['pair-1', 'pair-2', 'pair-3'],
    objectives: [
      'Write BOTH Part 4 emails back-to-back reacting to the same change with unmistakable register contrast within 30 minutes',
      'Check six visible register markers separating Email 1 (informal) from Email 2 (formal)',
      'Benchmark your complete 50-minute writing endurance on Term Test 3 (Writing)',
    ],
    whatYouWillLearn: [
      'Side-by-side comparison of Informal vs. Formal phrasing for the exact same situation',
      '30-minute Part 4 time split: Plan (3m) -> Email 1 (7m) -> Email 2 (16m) -> Proofread Both (4m)',
      'Three paired-email exam scenarios for back-to-back practice',
    ],
    beginnerIntro:
      'In the real ICAP ECS exam, you never write the informal and formal emails on separate days—you write BOTH in the same 30-minute window reacting to the exact same announcement! Examiners read your two emails side by side specifically checking for "two clearly different registers". Use the contrast checklist below so any examiner sees the shift in tone within three seconds.',
    urduIntroNote:
      'امتحان میں ممتحن آپ کی دونوں ای میلز ایک ساتھ رکھ کر دیکھتا ہے کہ آیا دوست اور ادارے کے لیے زبان، انداز اور الفاظ میں واضح فرق ہے یا نہیں۔ اس سبق میں دونوں ای میلز ایک ساتھ 30 منٹ میں لکھنے کی مشق کریں۔',
    concepts: [
      {
        heading: 'The 6-Point Register Contrast Matrix',
        explanation: 'Verify all six contrasts between your Email 1 and Email 2 before submitting:',
        comparisonTable: {
          headers: ['Feature', 'Email 1 — Friend (40–50w)', 'Email 2 — Organisation (120–150w)'],
          rows: [
            ['Greeting', 'Hi Bilal, / Hey Sara,', 'Dear Sir or Madam, / Dear Coordinator,'],
            ['Contractions', 'YES (I’m, didn’t, can’t, we’ll)', 'Avoid contractions (use full forms: I am, did not, cannot, we will)'],
            ['Vocabulary', 'Everyday + phrasal verbs (put off, drop out, let me know)', 'Formal single-word lexis (postpone, withdraw, kindly clarify)'],
            ['Sentence Tone', 'Direct, personal, warm questions ("Are you still going?")', 'Polite indirect modals ("I would be grateful if you could...")'],
            ['Organisation', 'One lively short paragraph', '3–4 clear structured paragraphs'],
            ['Sign-off', 'Speak soon, / Best, [First Name]', 'Yours faithfully, / Yours sincerely, [Full Name]'],
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'l32-we1',
        question: 'Same idea expressed in two registers: "Ask if the Saturday session can be recorded." Which pair shows the clearest contrast?',
        options: [
          'Email 1: "Could you kindly clarify whether recordings will be made?" | Email 2: "Could you kindly clarify whether recordings will be made?"',
          'Email 1: "Hope they record it for us—are you going to ask?" | Email 2: "I would be grateful if you could confirm whether a recording will be made available to registered members."',
          'Email 1: "Record it pls." | Email 2: "Hey, please record it for me!"',
        ],
        correctIndex: 1,
        reason: 'Option B demonstrates crisp, authentic contrast in tone, vocabulary, contractions, and grammatical complexity.',
        wrongAnalysis: 'Option A copies formal language into both emails; Option C is too casual in Email 2.',
        ruleTested: 'Dual-register contrast',
        recognitionTip: 'If you can swap a sentence from Email 1 into Email 2 without noticing, the contrast is too weak!',
      },
    ],
    ...buildLessonQuestionSets(32, 'writing'),
    commonMistakes: [
      { incorrect: 'Copying the exact same sentences from Email 1 into Email 2', correct: 'Rephrase the same points in genuinely different vocabulary and grammar', why: 'Identical phrasing weakens the dual-register contrast.', tip: 'Switch phrasal verbs -> formal verbs.' },
      { incorrect: 'Spending 15 minutes on Email 1 and rushing Email 2 in 10 minutes', correct: 'Cap Email 1 at 7–8 minutes; invest 16 minutes in Email 2 + 4 min proofreading', why: 'Email 2 is three times longer and showcases your highest grammar/cohesion range.', tip: 'Watch the 30-minute split.' },
      { incorrect: 'Forgetting to address the prompt’s change in BOTH emails', correct: 'React clearly to the specific announcement in both Email 1 and Email 2', why: 'Both emails respond to the same change notice.', tip: 'Check all bullet points in the prompt.' },
      { incorrect: 'Leaving contractions inside Email 2 after writing Email 1', correct: 'Mentally switch off contractions the moment you type "Dear Sir or Madam,"', why: 'Carryover contractions are the most common paired-email slip.', tip: 'Audit every apostrophe in Email 2.' },
      { incorrect: 'Skipping Term Test 3 before moving to full mocks', correct: 'Complete Term Test 3 (50-min Writing) to build typing stamina', why: 'Writing all four parts in 50 minutes builds real exam endurance.', tip: 'Treat Term Test 3 like exam day.' },
    ],
    summaryPoints: [
      'Ensure all 6 register markers visibly separate Informal Email 1 from Formal Email 2.',
      'You have finished Module 5! Attempt Term Test 3 (Writing — 50 minutes) next.',
    ],
    homework: {
      title: 'Attempt Term Test 3 (Writing)',
      instructions: [
        'Launch Term Test 3 — Writing (50 minutes) from Term Tests & Mocks and review your responses against the model answers and self-assessment checklist.',
      ],
      expectedMinutes: 55,
    },
  },

  // ==================== MODULE 6: EXAM READINESS (LESSONS 33–34) ====================
  {
    id: 33,
    numberLabel: 'Lesson 33',
    moduleId: 6,
    title: 'Systematic Error Analysis & Eliminating Recurring Mistakes',
    skill: 'readiness',
    level: 'Exam Mastery',
    estimatedMinutes: 35,
    objectives: [
      'Audit your personal Error Notebook across Grammar, Vocabulary, Reading, and Writing to isolate your top 5 recurring leaks',
      'Apply targeted micro-fixes for the top 10 errors Pakistani CA candidates make on ICAP ECS',
      'Use "Fix My Weaknesses" drills to convert recurring mistakes into resolved strengths',
    ],
    whatYouWillLearn: [
      'Why fixing 5 recurring mistakes lifts your score faster than memorising 200 rare words',
      'The Top 10 ICAP ECS Error Checklist (tenses, articles, despite of, indirect questions, comma splices, register slips)',
      'How to run a structured post-mock review cycle between Mocks 1, 2, and 3',
    ],
    beginnerIntro:
      'Every student makes mistakes—high scorers simply refuse to make the SAME mistake twice. At this stage of your preparation, you have already built your entire Grammar, Vocabulary, Reading, and Writing foundation. Now open your Error Notebook and look for patterns. If 40% of your errors come from Present Perfect vs. Past Simple, uncountable nouns, and comma splices, eliminating just those three habits immediately transforms every score across Core and Writing.',
    urduIntroNote:
      'اب نئے موضوعات کے بجائے اپنی پرانی غلطیوں کو جڑ سے ختم کرنے کا وقت ہے۔ اپنا Error Notebook کھولیں—صرف 5 بار بار ہونے والی غلطیوں کو درست کر لینے سے Core اور Writing دونوں کے نتائج میں نمایاں بہتری آتی ہے۔',
    concepts: [
      {
        heading: 'The Top 10 Recurring ICAP ECS Leaks — Final Audit',
        explanation: 'Check off every single one of these ten classic traps before sitting Mock 1:',
        comparisonTable: {
          headers: ['#', 'Frequent Mistake', 'Exact Fix'],
          rows: [
            ['1', 'Despite of the delay...', 'Despite the delay... / In spite of the delay...'],
            ['2', 'I am living here since 2021.', 'I have lived / have been living here since 2021.'],
            ['3', 'He gave me an advice / informations.', 'He gave me useful advice / information.'],
            ['4', 'Could you tell me where is the hall?', 'Could you tell me where the hall is?'],
            ['5', 'I look forward to hear from you.', 'I look forward to hearing from you.'],
            ['6', 'Although it rained, but we went.', 'Although it rained, we went.'],
            ['7', 'Did you received the email?', 'Did you receive the email?'],
            ['8', 'The list of topics are ready.', 'The list of topics is ready.'],
            ['9', 'Comma splice: "It moved, I cannot attend."', '"It moved, so I cannot attend." / "; therefore,"'],
            ['10', 'Contractions in Formal Email 2 ("I’m")', 'Full forms only ("I am", "cannot", "do not")'],
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'l33-we1',
        question: 'Identify the TWO errors in: "Despite of the short notice, I look forward to attend the seminar."',
        options: [
          'Remove "of" after Despite AND change "attend" to "attending"',
          'Change "notice" to "notices" AND remove "the"',
          'Change "look" to "looking" AND add "will"',
        ],
        correctIndex: 0,
        reason: '"Despite" never takes "of", and "look forward to" takes a gerund ("attending").',
        wrongAnalysis: 'Notice is singular here and "look forward to" is a standard fixed phrase.',
        ruleTested: 'Multi-error proofreading',
        recognitionTip: 'Read sentences slowly for fixed prepositions and gerunds.',
      },
    ],
    ...buildLessonQuestionSets(33, 'readiness'),
    commonMistakes: [
      { incorrect: 'Taking Mock 2 ten minutes after finishing Mock 1', correct: 'Spend 24–48 hours diagnosing every Mock 1 error first', why: 'Without review, Mock 2 repeats Mock 1’s exact errors.', tip: 'Mock -> Diagnose -> Drill Weak Topics -> Next Mock.' },
      { incorrect: 'Marking mistakes "Resolved" without re-testing', correct: 'Run "Fix My Weaknesses" to prove mastery on fresh questions', why: 'Reading an explanation feels easy; solving a new item proves retention.', tip: 'Re-test on unseen questions.' },
      { incorrect: 'Ignoring Writing checklist notes after comparing with the model', correct: 'Rewrite your draft fixing every register, tone, and structure gap', why: 'Rewriting builds muscle memory for accurate phrasing.', tip: 'Always write Version 2.' },
      { incorrect: 'Overlooking Reading Part 4 distractor reasons', correct: 'Note WHY the unused heading did not fit', why: 'Exposing distractors sharpens your next passage.', tip: 'Inspect every extra heading.' },
      { incorrect: 'Panicking over one weak mock section', correct: 'Treat weak scores as a treasure map showing exactly where to gain marks', why: 'Every mistake found in practice is one saved on exam day.', tip: 'Progress beats perfection.' },
    ],
    summaryPoints: [
      'Audit your Error Notebook and clear your top 5 recurring grammar, vocabulary, reading, and writing habits.',
      'Always space out Mocks 1, 2, and 3 with focused weakness drills in between.',
    ],
    homework: {
      title: 'Clear Your Error Notebook',
      instructions: [
        'Open Error Notebook, click "Fix My Weaknesses", and resolve at least 5 active error entries before Lesson 34.',
      ],
      expectedMinutes: 25,
    },
  },
  {
    id: 34,
    numberLabel: 'Lesson 34',
    moduleId: 6,
    title: '110-Minute Timed Exam Strategy, Mocks 1–3 & Exam-Day Readiness',
    skill: 'readiness',
    level: 'Exam Mastery',
    estimatedMinutes: 35,
    objectives: [
      'Master the complete 110-minute computer-based exam workflow across Core (25m), Reading (35m), and Writing (50m)',
      'Execute Mocks 1, 2, and 3 sequentially and track your cross-mock growth on the Dashboard',
      'Follow a calm, practical 48-hour exam-day readiness checklist',
    ],
    whatYouWillLearn: [
      'Full 110-minute pacing dashboard and energy management across all three sections',
      'What to do if you encounter an unfamiliar passage or lose 3 minutes',
      'Practical ICAP exam-day logistics (admit card, original CNIC, early arrival, British Council Candidate Report email)',
    ],
    beginnerIntro:
      'You have completed all 34 lectures of Engi Premium! You now possess a structured foundation from zero-level grammar all the way to 750-word Reading strategies and dual-register Writing mastery. Your final mission is execution: sit Mock 1, Mock 2, and Mock 3 under genuine 110-minute timed conditions without distractions, analyse your cross-mock charts, and walk into your official ICAP ECS examination calm, familiar with every screen, and professionally confident.',
    urduIntroNote:
      'مبارک ہو! آپ نے تمام 34 اسباق مکمل کر لیے ہیں۔ اب Mock 1، Mock 2 اور Mock 3 کو اصل امتحان کی طرح پورے 110 منٹ کے اندر بغیر وقفے کے حل کریں تاکہ امتحان کے دن آپ مکمل اعتماد کے ساتھ بیٹھیں۔',
    concepts: [
      {
        heading: 'Master 110-Minute Exam-Day Pacing Card',
        explanation: 'Internalise these exact checkpoints so you never feel rushed:',
        comparisonTable: {
          headers: ['Section', 'Duration', 'Internal Pacing', 'Golden Habit'],
          rows: [
            ['1. Core', '25 min', '25 Grammar (~12m) + 25 Vocab (~12m) + 1m check', '30s/item; never leave a blank'],
            ['2. Reading', '35 min', 'P1 (4m) · P2 (7m) · P3 (10m) · P4 (14m)', 'Preview 8 headings first in P4'],
            ['3. Writing', '50 min', 'P1 (≤3m) · P2 (≤7m) · P3 (≤10m) · P4 (26m + 4m proofread)', 'Two clearly different registers in P4'],
          ],
        },
        rules: [
          '48 hours before exam: Stop cramming new grammar—review your Revision Cards and Error Notebook lightly.',
          'Night before: Prepare your printed admit card, original CNIC, and get 7–8 hours of sleep.',
          'Exam morning: Arrive 30+ minutes early, breathe calmly, and remember that you know every task layout already.',
          'After results: Remember ICAP shows Pass/Fail while the British Council emails your detailed Aptis Candidate Report (contact examinations@icap.org.pk if missing after 7 days).',
        ],
      },
    ],
    workedExamples: [
      {
        id: 'l34-we1',
        question: 'During the official 110-minute exam, Reading Part 4 feels slightly tougher than usual. What is the smartest response?',
        options: [
          'Panic and carry stress into the 50-minute Writing test',
          'Do your best using heading elimination, leave zero blanks, take a 10-second deep breath when Reading closes, and enter Writing with a fresh mind',
          'Spend Writing Part 1 thinking about Reading answers',
        ],
        correctIndex: 1,
        reason: 'Each section is scored independently—resetting mentally before Writing protects your Writing score (and compensatory average!).',
        wrongAnalysis: 'Carrying anxiety across sections hurts performance on tasks you have mastered.',
        ruleTested: 'Exam-room composure & reset',
        recognitionTip: 'New section = fresh clean slate.',
      },
    ],
    ...buildLessonQuestionSets(34, 'readiness'),
    commonMistakes: [
      { incorrect: 'Cramming until 3:00 am before the exam', correct: 'Light revision + full sleep the night before', why: 'Reading Part 4 and Writing proofreading demand sharp focus.', tip: 'Rest is part of preparation.' },
      { incorrect: 'Skipping full timed mocks and only doing untimed drills', correct: 'Complete all three 110-minute mocks in full', why: 'Stamina and time control only develop under real timers.', tip: 'Sit Mock 1, Mock 2, and Mock 3 in order.' },
      { incorrect: 'Forgetting to back up local study progress before clearing browser data', correct: 'Export a JSON backup and download your Progress Report from Profile', why: 'Your progress lives privately on your device.', tip: 'Keep a backup copy.' },
      { incorrect: 'Expecting official Aptis scores from practice apps', correct: 'Use Engi Practice Ready consistency as your preparation indicator', why: 'Only the official British Council sitting issues certified scores.', tip: 'Focus on consistent 80%+ execution.' },
      { incorrect: 'Stopping English growth after ECS', correct: 'Keep applying formal email clarity and reading precision throughout your CA career', why: 'Clear communication distinguishes leading Chartered Accountants.', tip: 'Master English. Build Professional Confidence.' },
    ],
    summaryPoints: [
      'Complete Mock 1, Mock 2, and Mock 3 under full 110-minute timing with Error Notebook review between each attempt.',
      'Walk into ICAP ECS calm, rested, and equipped with exact pacing and register mastery.',
    ],
    homework: {
      title: 'Final Mock Sequence (Mocks 1 -> 2 -> 3)',
      instructions: [
        'Open Term Tests & Mocks and start Complete Mock 1 (110 minutes).',
        'Review your results and weak topics, clear mistakes in Error Notebook, then progress to Mock 2 and Mock 3.',
      ],
      expectedMinutes: 110,
    },
  },
];
