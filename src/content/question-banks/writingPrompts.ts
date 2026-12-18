import type { WritingTaskPrompt } from '../../types';

export interface WritingPart1MessageSet {
  id: string;
  context: string;
  messages: Array<{
    prompt: string;
    acceptableExamples: string[];
    note: string;
  }>;
}

export const WRITING_PART1_SETS: WritingPart1MessageSet[] = [
  {
    id: 'wp1-set-1',
    context: 'You have joined the ICAP Student Reading Circle. Answer five short messages from the club secretary using individual words or ultra-short phrases (no extended sentences; Engi target: 1–5 words each).',
    messages: [
      { prompt: 'What is your favourite type of book?', acceptableExamples: ['Biographies', 'History books', 'Business non-fiction'], note: 'Direct noun or short phrase. No full sentence needed.' },
      { prompt: 'Where do you usually like to read?', acceptableExamples: ['At home', 'In the library', 'My bedroom'], note: 'Short place phrase communicates clearly.' },
      { prompt: 'Which day of the week suits you best for meetings?', acceptableExamples: ['Saturday', 'Sunday evenings', 'Friday'], note: 'Single day or short time phrase.' },
      { prompt: 'How do you usually travel to the study centre?', acceptableExamples: ['By bus', 'Car', 'On foot'], note: 'Short transport phrase.' },
      { prompt: 'What drink would you like during the break?', acceptableExamples: ['Green tea', 'Coffee', 'Water'], note: 'Simple item name.' },
    ],
  },
  {
    id: 'wp1-set-2',
    context: 'You have registered for a Weekend Finance & Communication Workshop. Reply to five quick registration messages.',
    messages: [
      { prompt: 'What city do you live in?', acceptableExamples: ['Lahore', 'Karachi', 'Islamabad'], note: 'Proper noun—no sentence required.' },
      { prompt: 'What time do you usually wake up on weekdays?', acceptableExamples: ['6:30 am', 'Seven o’clock', '6 am'], note: 'Direct time answer.' },
      { prompt: 'What is your favourite season of the year?', acceptableExamples: ['Winter', 'Spring', 'Autumn'], note: 'One-word response is ideal.' },
      { prompt: 'Which device do you use most for studying?', acceptableExamples: ['Laptop', 'My phone', 'Tablet'], note: 'Clear single noun.' },
      { prompt: 'What snack should we order for the group?', acceptableExamples: ['Sandwiches', 'Biscuits', 'Fresh fruit'], note: 'Concise food choice.' },
    ],
  },
  {
    id: 'wp1-set-3',
    context: 'You joined a Campus Fitness & Walking Group. Answer five quick onboarding questions.',
    messages: [
      { prompt: 'What sport do you enjoy watching?', acceptableExamples: ['Cricket', 'Football', 'Tennis'], note: 'One word communicates fully.' },
      { prompt: 'Do you prefer morning or evening walks?', acceptableExamples: ['Morning', 'Evening walks', 'Mornings'], note: 'Clear preference.' },
      { prompt: 'What colour T-shirt would you like for the club?', acceptableExamples: ['Dark blue', 'Black', 'White'], note: 'Simple colour phrase.' },
      { prompt: 'How many kilometres can you walk comfortably?', acceptableExamples: ['Five kilometres', '3 km', 'About four'], note: 'Direct quantity.' },
      { prompt: 'Who usually encourages you to exercise?', acceptableExamples: ['My brother', 'My best friend', 'My father'], note: 'Short person phrase.' },
    ],
  },
  {
    id: 'wp1-set-4',
    context: 'You signed up for a Photography & Travel Society. Reply to five member messages.',
    messages: [
      { prompt: 'Which place in Pakistan would you love to visit?', acceptableExamples: ['Hunza', 'Skardu', 'Swat Valley'], note: 'Place name.' },
      { prompt: 'What do you like photographing most?', acceptableExamples: ['Landscapes', 'Old buildings', 'Nature'], note: 'Direct topic.' },
      { prompt: 'What month is best for you to join a day trip?', acceptableExamples: ['November', 'March', 'December'], note: 'Month name.' },
      { prompt: 'What is your favourite meal when travelling?', acceptableExamples: ['Biryani', 'Grilled chicken', 'Pasta'], note: 'Food choice.' },
      { prompt: 'How many hours a week do you spend on hobbies?', acceptableExamples: ['Three hours', 'About five', 'Two'], note: 'Number/duration.' },
    ],
  },
  {
    id: 'wp1-set-5',
    context: 'You joined an Online Debate & Presentation Club. Answer five introductory messages.',
    messages: [
      { prompt: 'What subject did you enjoy most at school?', acceptableExamples: ['Mathematics', 'Economics', 'Accounting'], note: 'Subject name.' },
      { prompt: 'What is your main career goal?', acceptableExamples: ['Chartered Accountant', 'Financial analyst', 'Auditor'], note: 'Short job title.' },
      { prompt: 'Which language do you speak at home?', acceptableExamples: ['Urdu', 'Punjabi', 'Pashto'], note: 'Language name.' },
      { prompt: 'What kind of news do you read most often?', acceptableExamples: ['Business news', 'Technology', 'Sports'], note: 'Short category.' },
      { prompt: 'What music helps you relax after studying?', acceptableExamples: ['Instrumental', 'Soft acoustic', 'Classical'], note: 'Direct preference.' },
    ],
  },
  {
    id: 'wp1-set-6',
    context: 'You joined a Neighbourhood Volunteer & Sustainability Group. Reply to five brief messages.',
    messages: [
      { prompt: 'How did you hear about our group?', acceptableExamples: ['From a friend', 'Social media', 'College noticeboard'], note: 'Short source phrase.' },
      { prompt: 'Which activity interests you most: planting or recycling?', acceptableExamples: ['Tree planting', 'Recycling', 'Planting'], note: 'Clear choice.' },
      { prompt: 'What weather do you dislike most?', acceptableExamples: ['Extreme heat', 'Heavy rain', 'Fog'], note: 'Short weather noun.' },
      { prompt: 'What size volunteer jacket do you wear?', acceptableExamples: ['Medium', 'Large', 'Small'], note: 'Single word.' },
      { prompt: 'What is the nearest landmark to your home?', acceptableExamples: ['Central Park', 'Model Town Market', 'Main Station'], note: 'Short landmark name.' },
    ],
  },
];

export const WRITING_PART2_PROMPTS: WritingTaskPrompt[] = [
  {
    id: 'wp2-1',
    part: 2,
    lessonId: 27,
    title: 'Why You Joined the English Club',
    context: 'You have just registered for the CA Students English Communication Club.',
    instruction: 'Please tell us why you decided to join this club and what you hope to improve. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelWeak: 'I join club because English good for CA and I want pass exam soon and speak good.',
    modelAcceptable: 'I joined this club to improve my English for my CA studies. I want to practise reading and writing so that I feel more confident.',
    modelStrong: 'I joined this club to strengthen my written English for my Chartered Accountancy career. I especially want to improve my email tone, reading speed, and grammatical accuracy.',
    modelNotes: '27 words. On-topic, complete sentences, accurate verb forms, and specific details without exceeding 30 words.',
  },
  {
    id: 'wp2-2',
    part: 2,
    lessonId: 27,
    title: 'Your Ideal Study Routine',
    context: 'You are completing a profile form for a Student Study Skills Workshop.',
    instruction: 'Describe when and where you study best during a normal week. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelWeak: 'I study night in room. It quiet and no noise. I read books every day.',
    modelStrong: 'I study most effectively early in the morning at my desk at home. The house is completely quiet then, which helps me focus on difficult accounting and English tasks.',
    modelNotes: '29 words. Uses natural adverbials ("early in the morning"), a relative clause ("which helps me"), and stays inside 20–30 words.',
  },
  {
    id: 'wp2-3',
    part: 2,
    lessonId: 27,
    title: 'Favourite Way to Relax After Exams',
    context: 'You joined a Campus Wellbeing Society.',
    instruction: 'Tell other members how you usually relax after a stressful week of studying. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelStrong: 'After a demanding week of classes, I unwind by taking a long evening walk with my friends and sharing dinner together. Stepping away from screens quickly restores my energy.',
    modelNotes: '29 words. Accurate punctuation, cohesive link between sentences, and clear vocabulary ("demanding", "unwind", "restores").',
  },
  {
    id: 'wp2-4',
    part: 2,
    lessonId: 27,
    title: 'A Useful Book or Article You Read',
    context: 'You are filling out the registration form for a Business Reading Circle.',
    instruction: 'Briefly describe one book or article that taught you something valuable. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelStrong: 'I recently read an insightful article on effective time management for exam candidates. It taught me to break large syllabuses into realistic daily targets rather than cramming late at night.',
    modelNotes: '30 words. Exact upper bound, accurate past tense, strong vocabulary, and clear cause-and-effect structure.',
  },
  {
    id: 'wp2-5',
    part: 2,
    lessonId: 27,
    title: 'Your Preferred Learning Style',
    context: 'You registered for an Online Skills Academy.',
    instruction: 'Explain whether you prefer learning alone or in a group and why. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelStrong: 'I prefer learning in a small study group because discussing complex topics aloud helps me spot gaps in my understanding. However, I still revise my own notes quietly afterwards.',
    modelNotes: '29 words. Balanced opinion using "because" and "However" cleanly.',
  },
  {
    id: 'wp2-6',
    part: 2,
    lessonId: 27,
    title: 'Your Hometown’s Best Feature',
    context: 'You joined a National Student Exchange Network.',
    instruction: 'Describe one thing visitors usually enjoy about your city or town. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelStrong: 'Visitors to my city always admire its historic architecture and warm hospitality. Walking through the old gardens at sunset and sampling traditional local dishes creates an unforgettable experience.',
    modelNotes: '28 words. Vivid yet concise nouns and gerund subject structure.',
  },
  {
    id: 'wp2-7',
    part: 2,
    lessonId: 27,
    title: 'An Important Skill for Young Professionals',
    context: 'You are joining a Career Readiness Forum.',
    instruction: 'Explain which professional skill you think matters most today and why. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelStrong: 'Clear written communication is the most essential skill for young professionals today. Even strong technical work loses value if you cannot explain your findings accurately to clients and managers.',
    modelNotes: '29 words. Conditional sentence + professional register.',
  },
  {
    id: 'wp2-8',
    part: 2,
    lessonId: 27,
    title: 'Why You Enjoy a Hobby',
    context: 'You registered for a Weekend Creative Club.',
    instruction: 'Tell the club about a hobby you enjoy in your free time and why you like it. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelStrong: 'In my free time, I enjoy landscape photography because it encourages me to notice quiet details outdoors. Exploring parks with my camera gives me a refreshing break from desk study.',
    modelNotes: '30 words. Clear reasoning and accurate spelling/punctuation.',
  },
  {
    id: 'wp2-9',
    part: 2,
    lessonId: 27,
    title: 'A Place You Want to Visit',
    context: 'You joined a Student Travel Society.',
    instruction: 'Name a place you would like to visit in the future and explain why. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelStrong: 'I would love to visit Skardu in northern Pakistan because its peaceful valleys and dramatic mountain lakes look extraordinary. Travelling there would allow me to experience local culture and nature.',
    modelNotes: '30 words. Uses "would love to" + clear explanation.',
  },
  {
    id: 'wp2-10',
    part: 2,
    lessonId: 27,
    title: 'Your Experience with Online Classes',
    context: 'You signed up for a Digital Learning Community.',
    instruction: 'Share one advantage of studying through online lessons. Write 20–30 words.',
    minWords: 20,
    maxWords: 30,
    register: 'neutral',
    modelStrong: 'Online lessons save hours of daily commuting, which leaves me more energy for practice exercises. I can also pause and replay difficult explanations whenever I need extra review.',
    modelNotes: '28 words. Smooth connector ("also") and relative clause.',
  },
];

export const WRITING_PART3_SETS: WritingTaskPrompt[] = [
  {
    id: 'wp3-1',
    part: 3,
    lessonId: 28,
    title: 'Workplace Technology & Communication Forum',
    context: 'You are chatting in the online forum of the Young Professionals Communication Club. Answer all three member questions (30–40 words per answer).',
    instruction: 'Write 30–40 words for each of the three questions below. Stay strictly on-topic and link your ideas smoothly.',
    minWords: 30,
    maxWords: 40,
    register: 'neutral',
    subQuestions: [
      'Sana: Welcome to the forum! Do you prefer sending emails or making phone calls for study and work matters? Why?',
      'Tariq: How has technology changed the way students prepare for professional exams compared to five years ago?',
      'Nadia: Tell us about a time when a clear message helped you solve a problem quickly.',
    ],
    modelStrong: `1) I generally prefer sending emails for academic and work matters because they create a clear written record of dates and instructions. However, if a problem is urgent or confusing, a short phone call resolves it much faster. (37 words)

2) Technology has transformed exam preparation by giving students instant access to structured lectures, digital question banks, and timed simulations from home. Five years ago, learners depended mostly on printed books and fixed classroom schedules, which offered far less flexibility. (39 words)

3) Last month, our group presentation time was changed unexpectedly. I immediately sent a brief message listing the new room, revised time, and each member’s section. Because everyone read the exact details, we arrived prepared and avoided confusion. (37 words)`,
    modelNotes: 'Each response stays between 37–39 words, directly answers the specific question, and uses connectors ("because", "However", "which").',
  },
  {
    id: 'wp3-2',
    part: 3,
    lessonId: 28,
    title: 'Reading & Learning Habits Network',
    context: 'You are participating in an online discussion for a Student Reading Network.',
    instruction: 'Respond to all three questions below. Keep each response between 30 and 40 words.',
    minWords: 30,
    maxWords: 40,
    register: 'neutral',
    subQuestions: [
      'Bilal: Do you prefer reading printed books or digital articles on a screen? Explain your choice.',
      'Hira: What makes a long article easy or difficult for you to follow?',
      'Usman: How do you remember new English vocabulary that you encounter while reading?',
    ],
    modelStrong: `1) I prefer printed books for deep study because turning physical pages helps me concentrate without digital notifications. Nevertheless, digital articles are very convenient during commutes when I want to read business news quickly on my phone. (36 words)

2) A long article is much easier to follow when each paragraph starts with a clear topic sentence and uses logical linking words. Conversely, dense walls of text without clear headings make it harder to identify the writer’s main argument. (39 words)

3) Whenever I meet an unfamiliar word, I first guess its meaning from the sentence before checking a dictionary. Then I write the word in a personal notebook along with a natural example sentence and review it twice a week. (39 words)`,
    modelNotes: 'Well-paced 36–39 word answers with clear contrast markers ("Nevertheless", "Conversely") and sequence markers ("first", "Then").',
  },
  {
    id: 'wp3-3',
    part: 3,
    lessonId: 28,
    title: 'Community Volunteering & City Life Group',
    context: 'You are replying to three posts in the Green Campus Volunteer Group.',
    instruction: 'Answer each question in 30–40 words.',
    minWords: 30,
    maxWords: 40,
    register: 'neutral',
    subQuestions: [
      'Amina: Why do you think students should participate in community or environmental activities alongside their studies?',
      'Farhan: What is one simple habit every student can adopt to reduce waste on campus?',
      'Zainab: Describe an event or project you attended that left a positive impression on you.',
    ],
    modelStrong: `1) Volunteering alongside academic studies helps students develop teamwork, empathy, and leadership skills that textbooks alone cannot teach. Moreover, contributing to local projects provides a refreshing sense of purpose and reduces the stress of constant exam preparation. (36 words)

2) One simple habit is carrying a reusable water bottle and coffee flask instead of buying single-use plastic every day. If even half the students on campus made this small change, daily plastic waste would drop dramatically. (36 words)

3) Last spring, I joined a neighbourhood tree-planting morning organised by local students. Seeing people of all ages working cheerfully together inspired me greatly, and passing those growing saplings every week still reminds me of what teamwork can achieve. (38 words)`,
    modelNotes: 'Every answer is 36–38 words, accurate in conditional and narrative tenses, and fully addresses the prompt.',
  },
  {
    id: 'wp3-4',
    part: 3,
    lessonId: 28,
    title: 'Career Development & Teamwork Club',
    context: 'You are replying to three members of the Aspiring Accountants Forum.',
    instruction: 'Write 30–40 words for each question.',
    minWords: 30,
    maxWords: 40,
    register: 'neutral',
    subQuestions: [
      'Kamran: What qualities make someone a reliable teammate during a group assignment?',
      'Mehwish: How do you stay motivated when preparing for a challenging examination?',
      'Salman: Would you rather work in a large international firm or a small local practice first? Why?',
    ],
    modelStrong: `1) A reliable teammate communicates openly, respects shared deadlines, and listens carefully to different viewpoints. Just as importantly, they admit early if they face an obstacle so the group can redistribute tasks instead of panicking at the last minute. (38 words)

2) I stay motivated by tracking small weekly milestones rather than staring at the entire syllabus at once. Reviewing my mistake log each Sunday shows measurable improvement, which keeps me disciplined even when a topic feels demanding. (36 words)

3) I would prefer starting my training in a large international firm because it offers structured mentorship and exposure to diverse industries. Although the workload is intense, learning standardised procedures early would build a solid foundation for my career. (38 words)`,
    modelNotes: 'Strong B2-level lexical variety ("redistribute", "measurable", "standardised") while staying comfortably inside 30–40 words (36–38 words).',
  },
];

export const WRITING_PART4_INFORMAL: WritingTaskPrompt[] = [
  {
    id: 'wp4-inf-1',
    part: 4,
    lessonId: 30,
    title: 'Workshop Date & Venue Change (Email to a Friend)',
    context: 'You received an announcement from the Student Skills Society saying that Saturday’s Communication Workshop has been moved from Saturday morning at the City Hall to Sunday afternoon at the North Campus Auditorium.',
    instruction: 'Write an informal email to a friend who also registered for the workshop. Tell them how you feel about the change and suggest what you both should do. Write 40–50 words.',
    minWords: 40,
    maxWords: 50,
    register: 'informal',
    modelWeak: 'Dear Sir, I inform you workshop changed to Sunday. I am very sad. What will we do? Regards, Ali.',
    modelStrong: `Hi Hamza,

Did you see the society’s email? They’ve moved Saturday’s workshop to Sunday afternoon at North Campus! It’s annoying because I had family plans, though Sunday gives us extra revision time. Are you still going? Maybe we can share a ride there together.

Best,
Saad`,
    modelNotes: '46 words. Clearly informal (Hi, contractions "They’ve"/"It’s", friendly question, natural suggestion, casual sign-off).',
  },
  {
    id: 'wp4-inf-2',
    part: 4,
    lessonId: 30,
    title: 'Library Evening Hours Reduced (Email to a Friend)',
    context: 'Your college library announced it will close at 6:00 pm instead of 9:00 pm for the next two weeks due to electrical maintenance.',
    instruction: 'Write an email to a classmate explaining your reaction to the shorter hours and suggesting an alternative place to study. Write 40–50 words.',
    minWords: 40,
    maxWords: 50,
    register: 'informal',
    modelStrong: `Hey Ayesha,

Have you heard the library is closing at 6 pm for the next two weeks? That’s terrible timing with our mock tests coming up! Since we can’t stay late there, do you want to study at my place or try that quiet café nearby?

See you soon,
Hina`,
    modelNotes: '50 words. Natural conversational phrasing, contractions, clear reaction + practical suggestion.',
  },
  {
    id: 'wp4-inf-3',
    part: 4,
    lessonId: 30,
    title: 'Club Field Trip Moved Online (Email to a Friend)',
    context: 'The Business Innovation Club announced that next week’s company visit has been replaced with an online webinar because of heavy rain forecasts.',
    instruction: 'Write an informal email to your friend reacting to the change and saying whether you will attend. Write 40–50 words.',
    minWords: 40,
    maxWords: 50,
    register: 'informal',
    modelStrong: `Hi Bilal,

I just saw that next week’s company visit has been switched to an online webinar because of the rain. I’m pretty disappointed since I wanted to tour the office, but I’ll still log in for the Q&A. Shall we watch it together?

Cheers,
Omer`,
    modelNotes: '46 words. Distinctly friendly tone, contractions, reacts to the exact change, and invites a response.',
  },
];

export const WRITING_PART4_FORMAL: WritingTaskPrompt[] = [
  {
    id: 'wp4-frm-1',
    part: 4,
    lessonId: 31,
    title: 'Workshop Date & Venue Change (Email to Programme Coordinator)',
    context: 'You received an announcement from the Student Skills Society saying that Saturday’s Communication Workshop has been moved from Saturday morning at the City Hall to Sunday afternoon at the North Campus Auditorium.',
    instruction: 'Write a formal email to the Programme Coordinator explaining how the change affects you, requesting relevant details, and suggesting a helpful arrangement. Write 120–150 words.',
    minWords: 120,
    maxWords: 150,
    register: 'formal',
    modelWeak: 'Hi Coordinator, Why did you change the workshop to Sunday? North Campus is very far for me. Please send recording or give refund. Thanks, Saad.',
    modelStrong: `Dear Programme Coordinator,

I am writing in response to your recent announcement regarding the rescheduling of the Communication Workshop from Saturday morning to Sunday afternoon at the North Campus Auditorium.

While I understand that unforeseen logistical issues can require adjustments, the revised timing creates a difficulty for several participants, including myself, who have prior commitments on Sunday afternoons. Furthermore, the North Campus venue requires a significantly longer commute for students travelling from the city centre.

Could you kindly confirm whether the workshop will be recorded for registered attendees who are unable to attend in person? Additionally, if sufficient interest exists, might it be possible to offer a brief online recap session next week?

Thank you for your time and assistance. I look forward to your reply.

Yours faithfully,
Saad Mahmood`,
    modelNotes: '130 words. Formal salutation and closing ("Yours faithfully"), zero contractions, polite modals ("Could you kindly confirm", "might it be possible"), clear paragraphing, and cohesive connectors ("While", "Furthermore", "Additionally").',
  },
  {
    id: 'wp4-frm-2',
    part: 4,
    lessonId: 31,
    title: 'Library Evening Hours Reduced (Email to Head Librarian)',
    context: 'Your college library announced it will close at 6:00 pm instead of 9:00 pm for the next two weeks due to electrical maintenance.',
    instruction: 'Write a formal email to the Head Librarian expressing your concern during exam season and proposing a practical solution. Write 120–150 words.',
    minWords: 120,
    maxWords: 150,
    register: 'formal',
    modelStrong: `Dear Head Librarian,

I am writing regarding the notice that the main library will close at 6:00 pm for the next two weeks due to electrical maintenance.

Although I fully appreciate the importance of completing safety upgrades promptly, this temporary reduction in evening hours coincides with a critical examination preparation period. Many students who attend daytime lectures rely heavily on the quiet evening sessions between 6:00 pm and 9:00 pm to complete mock assessments and group revision.

I would be grateful if the administration could consider opening two unused lecture rooms in the East Wing as temporary quiet study spaces during the maintenance period. Alternatively, extending weekend opening hours would greatly assist students preparing for upcoming assessments.

Thank you for considering this request. I look forward to your guidance on any alternative arrangements.

Yours faithfully,
Hina Siddiqui`,
    modelNotes: '137 words. Professional tone, acknowledges the institution’s reason respectfully, explains student impact clearly, and offers two constructive alternatives.',
  },
  {
    id: 'wp4-frm-3',
    part: 4,
    lessonId: 31,
    title: 'Club Field Trip Moved Online (Email to Club Organiser)',
    context: 'The Business Innovation Club announced that next week’s company visit has been replaced with an online webinar because of heavy rain forecasts.',
    instruction: 'Write a formal email to the Club Organiser responding politely to the change, asking for technical details, and suggesting a future in-person visit. Write 120–150 words.',
    minWords: 120,
    maxWords: 150,
    register: 'formal',
    modelStrong: `Dear Club Organiser,

Thank you for informing members promptly that next week’s corporate visit has been converted into an online webinar owing to the severe weather forecast. Prioritising participant safety is certainly the most sensible decision under these circumstances.

However, as many members were particularly eager to observe workplace operations first-hand, I would like to enquire whether an in-person tour might be rescheduled later in the term once weather conditions improve.

In the meantime, could you kindly clarify whether the webinar link will be emailed twenty-four hours in advance and whether participants may submit questions beforehand for the guest speakers? Furthermore, it would be helpful to know if the transport fee already collected will be refunded or credited towards a future event.

Thank you for your continued efforts. I look forward to hearing from you.

Yours faithfully,
Omer Farooq`,
    modelNotes: '139 words. High register control ("owing to", "enquire", "first-hand", "credited towards"), logical paragraph transitions, and exact word-count discipline.',
  },
];

export interface PairedEmailScenario {
  id: string;
  title: string;
  announcement: string;
  informalInstruction: string;
  formalInstruction: string;
  keyDifferences: string[];
  informalModel: string;
  formalModel: string;
}

export const PAIRED_EMAIL_SCENARIOS: PairedEmailScenario[] = [
  {
    id: 'pair-1',
    title: 'Mock Exam Centre Relocated',
    announcement:
      'Notice from the Study Academy: Due to building renovations, Friday’s timed English mock exam has been moved to the Riverside Conference Centre (30 minutes further away) and will now start at 8:30 am instead of 10:00 am.',
    informalInstruction: 'Write an email to your study partner reacting to the earlier start time and new venue (40–50 words).',
    formalInstruction: 'Write an email to the Academy Administrator expressing concern about travel time and requesting clarification on seating and late arrival policy (120–150 words).',
    keyDifferences: [
      'Informal uses "Hi [Name]", contractions ("We’ll", "that’s"), and a casual suggestion to carpool.',
      'Formal uses "Dear Administrator", avoids contractions, acknowledges the renovation reason, and makes polite indirect requests.',
      'Word budgets differ sharply: 40–50 words (brief reaction) vs. 120–150 words (structured 3-paragraph message).',
    ],
    informalModel: `Hi Zain,

Did you read the academy’s update? Friday’s mock has been moved to Riverside Centre at 8:30 am! That’s super early and quite far, so we’ll need to leave by 7:30. Want to share a cab so we don’t miss the start?

Speak soon,
Danish`,
    formalModel: `Dear Academy Administrator,

I am writing regarding your recent notice relocating Friday’s timed English mock examination to the Riverside Conference Centre with a revised start time of 8:30 am.

While I understand that the ongoing building renovations make this change necessary, the earlier schedule and longer travel distance may create morning traffic difficulties for candidates commuting across the city.

Could you kindly confirm whether the examination hall will open thirty minutes prior to the start time for registration? Additionally, I would appreciate clarification on whether a brief grace period will be permitted for students affected by public transport delays, or if an afternoon sitting could be arranged for those unable to reach Riverside by 8:30 am.

Thank you for your assistance in this matter. I look forward to your prompt reply.

Yours faithfully,
Danish Raza`,
  },
  {
    id: 'pair-2',
    title: 'Annual Student Seminar Fee Increase',
    announcement:
      'Notice from the Career Development Society: Because of rising venue and catering costs, the registration fee for next month’s Annual Leadership Seminar has increased from PKR 1,500 to PKR 2,800, though lunch is now included.',
    informalInstruction: 'Write an email to your friend discussing whether the seminar is still worth attending (40–50 words).',
    formalInstruction: 'Write an email to the Society Treasurer questioning the sudden increase politely and suggesting an affordable option for students without lunch (120–150 words).',
    keyDifferences: [
      'Informal shares personal budget feelings candidly ("a bit pricey") and asks the friend’s opinion.',
      'Formal maintains diplomatic professionalism ("understand rising operational expenses", "respectfully suggest").',
    ],
    informalModel: `Hey Mariam,

Have you seen the new fee for the Leadership Seminar? It jumped from 1,500 to 2,800 rupees! I know lunch is included now, but it still feels pretty steep for students. Are you still planning to register, or should we skip it?

Best,
Sana`,
    formalModel: `Dear Society Treasurer,

I am writing in connection with your recent announcement increasing the registration fee for next month’s Annual Leadership Seminar from PKR 1,500 to PKR 2,800.

Although I appreciate that venue and catering expenses have risen considerably, an eighty-five percent increase at short notice may prevent many full-time students from participating in what is otherwise a highly valuable academic event.

Would the organising committee consider introducing a two-tier ticket structure? Specifically, offering a lower-priced "sessions-only" pass without catering would enable budget-conscious students to attend the keynote talks while allowing others to opt for the full lunch package. Furthermore, could you confirm whether students who already submitted their forms will be charged the original rate?

Thank you for considering this suggestion. I look forward to your response.

Yours faithfully,
Sana Khalid`,
  },
  {
    id: 'pair-3',
    title: 'Reading Club Book Selection Changed',
    announcement:
      'Notice from the English Reading Circle: Because the originally selected biography is out of stock at local bookstores, this month’s discussion book has been replaced with a collection of modern short stories.',
    informalInstruction: 'Write an email to a fellow member sharing your thoughts on the sudden book switch (40–50 words).',
    formalInstruction: 'Write an email to the Club Chairperson responding to the change, asking where to obtain the new book, and requesting a slight extension before the discussion meeting (120–150 words).',
    keyDifferences: [
      'Informal focuses on personal excitement/relief ("short stories are quicker to read").',
      'Formal asks structured logistical questions (edition details, e-book availability, schedule adjustment).',
    ],
    informalModel: `Hi Tariq,

Did you see that the Reading Circle switched our book to modern short stories? Honestly, I’m kind of relieved because the biography was huge and impossible to find! Short stories will be much easier to finish before exams. Have you got a copy yet?

Cheers,
Bilal`,
    formalModel: `Dear Club Chairperson,

I am writing regarding your email informing members that this month’s selected biography has been replaced with a collection of modern short stories due to local stock shortages.

While the substitution is entirely understandable, several members had already started reading library copies of the original biography and will now need extra time to obtain and read the replacement title.

Could you kindly specify the exact edition and publisher of the short-story collection so that members purchase the matching text? Additionally, it would be most helpful to know whether an authorised digital copy is available for students studying remotely. Finally, might the committee consider postponing our discussion meeting by five days to ensure everyone has sufficient reading time?

Thank you for organising the club so thoughtfully. I look forward to your reply.

Yours faithfully,
Bilal Ahmed`,
  },
];
