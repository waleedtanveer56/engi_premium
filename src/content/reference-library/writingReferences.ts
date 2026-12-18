import type { ReferenceCategory, WritingSelfChecklistItem } from '../../types';

export interface ReferenceItem {
  id: string;
  category: ReferenceCategory;
  subGroup: string;
  title: string;
  register: 'formal' | 'informal' | 'neutral' | 'contrast';
  phraseOrTemplate: string;
  incorrectOrInformal?: string;
  explanation: string;
  exampleUsage: string;
}

export const REFERENCE_CATEGORY_META: Array<{ id: ReferenceCategory; label: string }> = [
  { id: 'email-templates', label: 'Email Templates' },
  { id: 'openings-closings', label: 'Openings & Closings' },
  { id: 'communicative-functions', label: 'Communicative Functions' },
  { id: 'formal-vocabulary', label: 'Formal Vocabulary' },
  { id: 'connectors', label: 'Connectors' },
  { id: 'incorrect-vs-improved', label: 'Incorrect vs Improved' },
];

export const WRITING_REFERENCE_ITEMS: ReferenceItem[] = [
  // 1. EMAIL TEMPLATES
  {
    id: 'ref-tpl-formal-change',
    category: 'email-templates',
    subGroup: 'Part 4B — Formal (120–150 words)',
    title: 'Formal Email Responding to a Schedule / Policy Change',
    register: 'formal',
    phraseOrTemplate: `Dear [Role Title / Surname],

I am writing regarding your recent announcement that [state exact change].

While I understand that [acknowledge practical reason briefly], this adjustment creates a difficulty for members who [state concrete impact].

Could you kindly confirm whether [question 1]? Additionally, I would be grateful if the committee could consider [constructive alternative].

Thank you for your time and assistance. I look forward to your reply.

Yours [faithfully/sincerely],
[Full Name]`,
    explanation:
      'Proven 3-paragraph Part 4B blueprint: Purpose -> Diplomatic impact -> Polite questions + constructive alternative.',
    exampleUsage: 'Target 120–150 words. Avoid all contractions ("don’t", "I’m") and imperatives.',
  },
  {
    id: 'ref-tpl-informal-change',
    category: 'email-templates',
    subGroup: 'Part 4A — Informal (40–50 words)',
    title: 'Informal Email to a Friend About a Club Change',
    register: 'informal',
    phraseOrTemplate: `Hi [First Name],

Did you see the email about [event/change]? I’m [brief reaction—excited/annoyed/surprised] because [short reason], though [quick silver lining]. Are you still planning to go? Maybe we could [friendly suggestion].

Speak soon,
[First Name]`,
    explanation:
      'Conversational Part 4A frame hitting greeting, contractions, natural emotional reaction, question, and sign-off in ~45 words.',
    exampleUsage: 'Ideal when targeting the strict 40–50 word Part 4A informal email window.',
  },
  {
    id: 'ref-tpl-part2-part3',
    category: 'email-templates',
    subGroup: 'Parts 2 & 3 — Guided Response',
    title: 'Part 3 Social Forum Reply (A-R-E Structure, 30–40 words)',
    register: 'neutral',
    phraseOrTemplate:
      '[Direct answer to the member’s question]. This works well for me because [specific reason]. For instance / However, [short real example or balanced point].',
    explanation:
      'Keeps every Part 3 forum reply focused, connected, and safely inside the 30–40 word window.',
    exampleUsage:
      'Answer directly -> Give one reason -> Add one brief example or contrast.',
  },

  // 2. OPENINGS & CLOSINGS
  {
    id: 'ref-oc-unknown-name',
    category: 'openings-closings',
    subGroup: 'Formal (Unknown Recipient Name)',
    title: 'Unknown Recipient Salutation & Sign-Off',
    register: 'formal',
    phraseOrTemplate: 'Dear Sir or Madam, ... Yours faithfully, [Full Name]',
    incorrectOrInformal: 'Dear Sir, ... Yours sincerely, [First Name]',
    explanation:
      'When you do not know the person’s surname (e.g., Dear Sir/Madam or Dear Coordinator), British/ICAP standard formal closing is "Yours faithfully,".',
    exampleUsage: 'Dear Programme Coordinator, ... Yours faithfully, Hamza Tariq',
  },
  {
    id: 'ref-oc-known-name',
    category: 'openings-closings',
    subGroup: 'Formal (Named Recipient)',
    title: 'Named Recipient Salutation & Sign-Off',
    register: 'formal',
    phraseOrTemplate: 'Dear Ms Khan, ... Yours sincerely, [Full Name]',
    incorrectOrInformal: 'Dear Respected Ma’am, ... Thanks & Regards',
    explanation:
      'When the recipient’s title and surname are known, pair "Dear Mr/Ms/Dr [Surname]," with "Yours sincerely,".',
    exampleUsage: 'Dear Dr Qureshi, ... Yours sincerely, Ayesha Raza',
  },
  {
    id: 'ref-oc-informal',
    category: 'openings-closings',
    subGroup: 'Informal (Friend / Classmate)',
    title: 'Friendly Opening & Casual Sign-Off',
    register: 'informal',
    phraseOrTemplate: 'Hi [Name], / Hey [Name], ... Speak soon, / Best, / Cheers, [First Name]',
    explanation:
      'Signal clear informal tone immediately from line one using first names only and warm sign-offs.',
    exampleUsage: 'Hi Bilal, ... Speak soon, Saad',
  },

  // 3. COMMUNICATIVE FUNCTIONS
  {
    id: 'ref-fn-request-info',
    category: 'communicative-functions',
    subGroup: 'Requesting Information',
    title: 'Polite Indirect Information Requests',
    register: 'formal',
    phraseOrTemplate:
      'Could you kindly confirm whether [detail]? / I would appreciate clarification regarding [topic].',
    incorrectOrInformal: 'Tell me what is the new fee? / I want to know when does it start.',
    explanation:
      'Uses indirect statement word order ("when it starts", not "when does it start") and polite modal framing.',
    exampleUsage: 'Could you kindly confirm whether a digital recording will be uploaded afterwards?',
  },
  {
    id: 'ref-fn-suggestions',
    category: 'communicative-functions',
    subGroup: 'Making Suggestions',
    title: 'Diplomatic Formal & Friendly Suggestions',
    register: 'contrast',
    phraseOrTemplate:
      'Formal: Might it be possible to consider [option]? / One practical alternative would be to [action]. | Informal: How about [verb-ing]? / Why don’t we [verb]?',
    explanation:
      'Offer constructive solutions rather than complaints alone—examiners reward proactive problem-solving.',
    exampleUsage:
      'One practical alternative would be to open two unused study rooms between 6:00 pm and 8:00 pm.',
  },
  {
    id: 'ref-fn-opinions',
    category: 'communicative-functions',
    subGroup: 'Expressing Opinions',
    title: 'Balanced Opinion Starters',
    register: 'neutral',
    phraseOrTemplate:
      'From my perspective, ... / I am convinced that ... / While I see the advantage of X, I believe Y is more effective.',
    incorrectOrInformal: 'In my point of view / According to me, ...',
    explanation:
      'Avoid "according to me" (used for outside sources, not self) and "in my point of view" (use "from my point of view" or "in my view").',
    exampleUsage: 'In my view, timed mock practice builds exam stamina faster than passive reading.',
  },
  {
    id: 'ref-fn-agree',
    category: 'communicative-functions',
    subGroup: 'Agreeing',
    title: 'Expressing Agreement Naturally',
    register: 'neutral',
    phraseOrTemplate:
      'I strongly agree that ... / That is a valid point, particularly because ... / I share the view that ...',
    incorrectOrInformal: 'I am agree with this point.',
    explanation:
      '"Agree" is an action verb ("I agree"), never an adjective requiring "am".',
    exampleUsage: 'I completely agree that concise communication saves client time.',
  },
  {
    id: 'ref-fn-disagree',
    category: 'communicative-functions',
    subGroup: 'Disagreeing Politely',
    title: 'Tactful Formal Disagreement (Concession + Contrast)',
    register: 'formal',
    phraseOrTemplate:
      'While I appreciate the rationale behind [decision], I have some reservations regarding [impact].',
    incorrectOrInformal: 'Your idea is totally wrong and unhelpful.',
    explanation:
      'Acknowledge the other side first with "While..." or "Although..." before stating your objection objectively.',
    exampleUsage:
      'While I understand rising venue costs, an immediate fee increase may discourage full-time students.',
  },
  {
    id: 'ref-fn-apologise',
    category: 'communicative-functions',
    subGroup: 'Apologising',
    title: 'Professional Apology & Next Step',
    register: 'formal',
    phraseOrTemplate:
      'Please accept my apologies for the inconvenience caused by [issue]. To resolve this promptly, I have [action].',
    incorrectOrInformal: 'Sorry for late, please forgive.',
    explanation:
      'Pairs a polite apology noun ("my apologies for...") with concrete corrective action.',
    exampleUsage:
      'Please accept my sincere apologies for the delayed submission; the verified schedule is attached below.',
  },
  {
    id: 'ref-fn-explain-problem',
    category: 'communicative-functions',
    subGroup: 'Explaining Problems',
    title: 'Neutral Problem Description',
    register: 'formal',
    phraseOrTemplate:
      'Unfortunately, [situation] creates a scheduling conflict for [group], as [concise reason].',
    incorrectOrInformal: 'Because of your fault, we have big tension.',
    explanation:
      'Focuses factually on practical impact without emotional exaggeration or blame.',
    exampleUsage:
      'Unfortunately, relocating the workshop to 8:30 am creates transport difficulties for out-of-town trainees.',
  },

  // 4. FORMAL VS INFORMAL VOCABULARY PAIRS
  {
    id: 'ref-voc-enquire',
    category: 'formal-vocabulary',
    subGroup: 'Core Communication Verbs',
    title: 'ask -> enquire / request | tell -> inform',
    register: 'contrast',
    phraseOrTemplate: 'Formal: enquire, request, inform, confirm, clarify',
    incorrectOrInformal: 'Informal: ask, say, tell, check up on',
    explanation: 'Using precise verbs elevates Part 4B emails cleanly above B1 threshold.',
    exampleUsage: 'Informal: Can you tell me the timing? -> Formal: Could you kindly confirm the revised timing?',
  },
  {
    id: 'ref-voc-resolve',
    category: 'formal-vocabulary',
    subGroup: 'Problem & Action Verbs',
    title: 'fix -> resolve | start -> commence | help -> assist',
    register: 'contrast',
    phraseOrTemplate: 'Formal: resolve, commence, assist, postpone, relocate, obtain',
    incorrectOrInformal: 'Informal: fix, start, help, push back, move, get',
    explanation: 'Match verb register to audience: conversational phrasal verbs for Part 4A; Latinate precision for Part 4B.',
    exampleUsage: 'Formal: We would appreciate your assistance in resolving this registration issue.',
  },
  {
    id: 'ref-voc-sufficient',
    category: 'formal-vocabulary',
    subGroup: 'Quantifiers & Nouns',
    title: 'enough -> sufficient | need -> require | sorry -> apologise',
    register: 'contrast',
    phraseOrTemplate: 'Formal: sufficient, require, apologise, unforeseen, prior commitments',
    incorrectOrInformal: 'Informal: enough, need, sorry, sudden, busy plans',
    explanation: 'Natural academic and workplace phrasing suitable for ICAP correspondence.',
    exampleUsage: 'Formal: Several attendees have prior commitments on Sunday afternoon.',
  },

  // 5. SENTENCE CONNECTORS
  {
    id: 'ref-con-contrast',
    category: 'connectors',
    subGroup: 'Contrast & Concession',
    title: 'However · Nevertheless · Although · Despite',
    register: 'neutral',
    phraseOrTemplate:
      'Clause connectors: Although / Even though / While + S+V | Prepositions: Despite / In spite of + Noun/-ing | Sentence transitions: However; Nevertheless,',
    explanation: 'Choose connector grammar carefully—never write "Despite of" or join two clauses with a bare comma + "however".',
    exampleUsage: 'Although the notice arrived late, participation remained high. / The notice arrived late; however, participation remained high.',
  },
  {
    id: 'ref-con-cause-result',
    category: 'connectors',
    subGroup: 'Cause, Result & Purpose',
    title: 'Due to · Therefore · Consequently · In order to',
    register: 'formal',
    phraseOrTemplate:
      'Cause: owing to / due to (+ noun), because / since (+ clause) | Result: therefore, consequently, as a result',
    explanation: 'Connects problems to consequences smoothly in Reading Part 2 and Writing Parts 3–4.',
    exampleUsage: 'Attendance dropped owing to heavy fog; consequently, the organiser extended registration.',
  },
  {
    id: 'ref-con-addition',
    category: 'connectors',
    subGroup: 'Addition & Sequencing',
    title: 'Furthermore · Additionally · First · Finally',
    register: 'formal',
    phraseOrTemplate: 'Furthermore, ... / Additionally, ... / Moreover, ...',
    explanation: 'Introduces a second polite request or supporting argument in Part 4B without repeating "Also".',
    exampleUsage: 'Additionally, might it be possible to share the slides beforehand?',
  },

  // 6. INCORRECT VS IMPROVED TRANSFORMATIONS
  {
    id: 'ref-fix-tone',
    category: 'incorrect-vs-improved',
    subGroup: 'Tone Upgrade',
    title: 'Blunt Demand -> Diplomatic Formal Request',
    register: 'formal',
    phraseOrTemplate:
      'Could you kindly clarify whether a partial refund or alternative session date can be arranged?',
    incorrectOrInformal: 'Why did you change the date? Give my fees back right now.',
    explanation: 'Replaces accusation and command ("Give") with indirect polite modal inquiry.',
    exampleUsage: 'Protects tone marks in Writing Part 4B even when raising a complaint.',
  },
  {
    id: 'ref-fix-grammar-traps',
    category: 'incorrect-vs-improved',
    subGroup: 'Grammar Cleanup',
    title: 'Common Error Cluster -> Accurate B2 Sentence',
    register: 'formal',
    phraseOrTemplate:
      'Despite the short notice, I look forward to discussing the updated syllabus with the coordinator.',
    incorrectOrInformal: 'Despite of short notice, I am agree and look forward to discuss about syllabus.',
    explanation:
      'Fixes four simultaneous traps: removes "of" after Despite, uses "look forward to + -ing", removes "about" after discuss, and removes "am" before agree.',
    exampleUsage: 'Always scan drafts specifically for these four recurring structures.',
  },
  {
    id: 'ref-fix-choppy',
    category: 'incorrect-vs-improved',
    subGroup: 'Cohesion Upgrade',
    title: 'Choppy Short Sentences -> Linked Relative Clause',
    register: 'neutral',
    phraseOrTemplate:
      'The workshop moved to North Campus, which adds forty minutes to my daily commute.',
    incorrectOrInformal: 'The workshop moved to North Campus. It is very far. It takes forty minutes.',
    explanation: 'Combining choppy lines with "which" demonstrates grammatical range cleanly.',
    exampleUsage: 'Keep each sentence readable (12–22 words) rather than forcing over-long chains.',
  },
];

export const WRITING_SELF_CHECKLIST: Record<1 | 2 | 3 | 4, WritingSelfChecklistItem[]> = {
  1: [
    {
      id: 'p1-task',
      criterion: 'Task completion',
      question: 'Did I answer all 5 short messages directly with relevant, intelligible facts?',
      tip: 'Official syllabus marks task fulfilment & communication across all 5 messages; leave none blank.',
    },
    {
      id: 'p1-words',
      criterion: 'Vocabulary',
      question: 'Are replies individual words or ultra-short phrases (Engi pacing target: 1–5 words) with no extended sentences?',
      tip: 'Short answers ("At home", "Green tea") avoid wasting Part 4 email time.',
    },
    {
      id: 'p1-spell',
      criterion: 'Punctuation & spelling',
      question: 'Even though Part 1 does not penalise minor spelling/capitalisation slips if intelligible, are key nouns and proper names clear?',
      tip: 'Practise clean spelling and capitals ("Saturday", "Lahore") as good habit for Parts 2–4.',
    },
  ],
  2: [
    {
      id: 'p2-task',
      criterion: 'Task completion',
      question: 'Did I answer every part of the prompt within 20–30 words?',
      tip: 'Check the live word counter sits cleanly between 20 and 30.',
    },
    {
      id: 'p2-grammar',
      criterion: 'Grammar',
      question: 'Does every sentence have a clear Subject + Verb with consistent tense?',
      tip: 'Avoid sentence fragments or comma splices.',
    },
    {
      id: 'p2-vocab',
      criterion: 'Vocabulary',
      question: 'Did I give at least one specific detail instead of vague adjectives ("good", "nice")?',
      tip: 'Example: "strengthen written accuracy" instead of "make English good".',
    },
    {
      id: 'p2-cohesion',
      criterion: 'Cohesion',
      question: 'Do sentences connect naturally using a linker ("because", "so that", "also")?',
      tip: 'Follow the A-R Formula (Answer + Reason).',
    },
    {
      id: 'p2-punct',
      criterion: 'Punctuation & spelling',
      question: 'Are capitals, full stops, and spellings checked without text-speak abbreviations?',
      tip: 'No "u", "bcoz", or missing final full stop.',
    },
    {
      id: 'p2-reg',
      criterion: 'Register',
      question: 'Is the tone polite, clear, and appropriate for a club/course profile form?',
      tip: 'Neutral standard English fits Part 2 best.',
    },
  ],
  3: [
    {
      id: 'p3-task',
      criterion: 'Task completion',
      question: 'Did I answer all 3 forum questions individually inside 30–40 words each?',
      tip: 'Address the exact angle asked by each member.',
    },
    {
      id: 'p3-grammar',
      criterion: 'Grammar',
      question: 'Did I match verb tenses to each prompt (past narrative vs general opinion vs conditional)?',
      tip: 'Check subject–verb agreement and articles.',
    },
    {
      id: 'p3-vocab',
      criterion: 'Vocabulary',
      question: 'Did I use varied, natural collocations across the three replies?',
      tip: 'Prefer "meet deadlines", "digital access", "practical habit".',
    },
    {
      id: 'p3-cohesion',
      criterion: 'Cohesion',
      question: 'Does each reply follow Answer + Reason + Example/Contrast (A-R-E) smoothly?',
      tip: 'Use linkers such as "However", "Moreover", "For example".',
    },
    {
      id: 'p3-punct',
      criterion: 'Punctuation & spelling',
      question: 'Did I fix any comma splices before "however" or "therefore"?',
      tip: 'Use a semicolon or full stop before conjunctive adverbs.',
    },
    {
      id: 'p3-reg',
      criterion: 'Register',
      question: 'Is the register friendly yet articulate and conversational without slang?',
      tip: 'Warm, clear community tone matches Part 3.',
    },
  ],
  4: [
    {
      id: 'p4-task',
      criterion: 'Task completion',
      question: 'Did BOTH emails react to the announcement (40–50w Informal AND 120–150w Formal)?',
      tip: 'Check both word counts and confirm you covered reaction + request + suggestion.',
    },
    {
      id: 'p4-register',
      criterion: 'Register',
      question: 'Is there a sharp, unmistakable register contrast between Friend (4A) and Official (4B)?',
      tip: '4A uses "Hi", contractions, casual plan; 4B uses "Dear...", ZERO contractions, "Yours faithfully/sincerely".',
    },
    {
      id: 'p4-grammar',
      criterion: 'Grammar',
      question: 'Are indirect questions ("confirm whether...", "know where the hall is") grammatically accurate?',
      tip: 'Avoid question inversion after "Could you tell me...".',
    },
    {
      id: 'p4-vocab',
      criterion: 'Vocabulary',
      question: 'Did the formal email upgrade informal verbs ("ask -> enquire", "tell -> inform", "fix -> resolve")?',
      tip: 'Avoid repeating basic verbs across both emails.',
    },
    {
      id: 'p4-cohesion',
      criterion: 'Cohesion',
      question: 'Does the formal email flow cleanly across 3 clear paragraphs with linking words?',
      tip: 'Opening purpose -> Diplomatic impact -> Polite questions/solutions.',
    },
    {
      id: 'p4-punct',
      criterion: 'Punctuation & spelling',
      question: 'Are salutation commas, apostrophes, capitalisations, and formal sign-off punctuation verified?',
      tip: 'Double-check "Yours faithfully," / "Yours sincerely," matching your greeting.',
    },
  ],
};
