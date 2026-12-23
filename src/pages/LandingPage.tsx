import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  ExternalLink,
  PenTool,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { useState } from 'react';
import { EngiLogo } from '../components/EngiLogo';
import { SocialLinks } from '../components/SocialLinks';
import { ThemeToggle } from '../components/ThemeToggle';
import { WhatsAppChannelCard } from '../components/WhatsAppChannelCard';
import { YouTubeChannelCard } from '../components/YouTubeChannelCard';
import { MODULES, OFFICIAL_ICAP_ECS_GUIDE } from '../content/modules';
import {
  createOptionOrder,
  formatAnswerWithRandomizedLetter,
  getDisplayedOptions,
  loadOptionOrderHistory,
  saveOptionOrderHistory,
  toOriginalOptionIndex,
} from '../utils/mcqRandomizer';

interface Props {
  isAuthenticated: boolean;
  onSignIn: () => void;
  onOpenApp: () => void;
}

const SAMPLE_MCQ = {
  id: 'landing-sample-despite',
  prompt: '___ the unexpected venue change, attendance at Saturday’s briefing remained strong.',
  options: ['Although', 'Despite', 'However'],
  correctIndex: 1,
  explanation:
    '"Despite" is followed by a noun phrase ("the unexpected venue change"). "Although" requires a full clause (Subject + Verb), and "However" starts a new sentence or follows a semicolon.',
};

const FAQS = [
  {
    q: 'Does Engi Premium follow the exact official ICAP ECS examination format?',
    a: 'Yes. All Core, Reading, and Writing lessons, drills, three Term Tests, and three 110-minute Mock Examinations follow the official ICAP English Communication Skills (Aptis General) structure: Core (25 min, 50 questions), Reading (35 min, Parts 1–4), and Writing (50 min, Parts 1–4).',
  },
  {
    q: 'Can I start if my English grammar is at beginner level?',
    a: 'Yes. Module 2 teaches English from zero—starting with sentence structure, parts of speech, articles, and verb tenses—with clear explanations, optional Urdu clarifications, worked examples, and progressive exercises.',
  },
  {
    q: 'Does Engi Premium work offline once installed?',
    a: 'You can install Engi Premium to your phone or desktop for fast, full-screen app loading, and your study progress is stored privately in your browser. Protected lectures, question banks, and PDF resources require an online connection to verify your approved student account and registered device.',
  },
  {
    q: 'Is Engi Premium affiliated with ICAP or the British Council?',
    a: 'No. Engi Premium is an independent learning and examination-preparation resource built specifically for aspiring Chartered Accountants. Practice percentages and Engi rubric bands track study readiness and do not certify official Aptis scores or CEFR grades.',
  },
];

export function LandingPage({ isAuthenticated, onSignIn, onOpenApp }: Props) {
  const [samplePicked, setSamplePicked] = useState<number | null>(null);
  const [sampleOptionOrder] = useState<number[]>(() => {
    const prev = loadOptionOrderHistory('landing');
    const next = createOptionOrder(SAMPLE_MCQ.options.length, {
      previousOrder: prev[SAMPLE_MCQ.id],
    });
    saveOptionOrderHistory({ [SAMPLE_MCQ.id]: next }, 'landing');
    return next;
  });
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handlePrimaryAction = isAuthenticated ? onOpenApp : onSignIn;

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 h-16 bg-[#090A0D]/90 backdrop-blur-md border-b border-[#303034]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <EngiLogo size={34} />

          <nav className="hidden md:flex items-center gap-7 text-sm text-[#A7A29A]" aria-label="Landing sections">
            <a href="#syllabus" className="hover:text-[#F2EBDD] transition-colors">
              ICAP ECS Structure
            </a>
            <a href="#curriculum" className="hover:text-[#F2EBDD] transition-colors">
              34 Lectures
            </a>
            <a href="#preview" className="hover:text-[#F2EBDD] transition-colors">
              Sample Lesson
            </a>
            <a href="#mocks" className="hover:text-[#F2EBDD] transition-colors">
              Mock Exams
            </a>
            <a href="#faq" className="hover:text-[#F2EBDD] transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="px-3.5 sm:px-4 py-2 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Student Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative border-b border-[#303034]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#D6B15A]">
              Master English · Build Professional Confidence
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-[#F2EBDD]">
              Your English. Your Confidence. Your CA Career.
            </h1>
            <p className="text-base sm:text-lg text-[#A7A29A] leading-relaxed max-w-2xl">
              Prepare for ICAP English Communication Skills with structured lectures, a searchable Knowledge Base, structured Writing Workshop, exam-style practice, and complete mock examinations.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{isAuthenticated ? 'Open My Dashboard' : 'Sign In to Student Portal'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <a
                href="#curriculum"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#18191C] border border-[#303034] text-[#F2EBDD] font-medium text-sm hover:border-[#A98238] transition-colors whitespace-nowrap"
              >
                Explore 34 Lectures
              </a>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-6 border-t border-[#303034]">
              <div>
                <p className="font-display text-2xl font-semibold text-[#E8D19A] tabular-nums">34</p>
                <p className="text-xs text-[#A7A29A]">Structured Lectures</p>
              </div>
              <div>
                <p className="font-display text-2xl font-semibold text-[#E8D19A] tabular-nums">110m</p>
                <p className="text-xs text-[#A7A29A]">3 Full ECS Mocks</p>
              </div>
              <div>
                <p className="font-display text-2xl font-semibold text-[#E8D19A] tabular-nums">100%</p>
                <p className="text-xs text-[#A7A29A]">Offline-Capable Core</p>
              </div>
            </div>
          </div>

          {/* Right Architectural Exam Blueprint Card */}
          <div className="lg:col-span-5">
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-[#303034] pb-4">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#D6B15A]">
                    Official ICAP ECS Alignment
                  </p>
                  <h2 className="font-display text-xl text-[#F2EBDD] mt-0.5">
                    1 Hour 50 Minutes Format
                  </h2>
                </div>
                <Clock className="w-5 h-5 text-[#D6B15A]" />
              </div>

              <div className="space-y-3.5">
                {OFFICIAL_ICAP_ECS_GUIDE.components.map((c) => (
                  <div key={c.name} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#F2EBDD]">{c.name}</span>
                      <span className="font-mono text-xs text-[#E8D19A] tabular-nums">{c.minutes} min</span>
                    </div>
                    <p className="text-xs text-[#A7A29A] leading-relaxed">{c.tasks}</p>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[#303034] flex items-center justify-between text-xs text-[#A7A29A]">
                <span>Official B2 Benchmarks</span>
                <span className="font-mono text-[#E8D19A] tabular-nums">Reading 38 · Writing 40</span>
              </div>

              <div className="pt-2 border-t border-[#303034] space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#A7A29A]">
                  Verify Directly With Official Sources
                </p>
                <div className="flex flex-wrap gap-2">
                  {OFFICIAL_ICAP_ECS_GUIDE.officialLinks.slice(0, 5).map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-[11px] text-[#F2EBDD] transition-colors"
                    >
                      <span>{link.title.replace('ICAP ', '').replace(' (PDF — Nov 3, 2026)', '').replace(' (PDF)', '')}</span>
                      <ExternalLink className="w-3 h-3 text-[#D6B15A] shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Pillars */}
      <section id="syllabus" className="border-b border-[#303034] bg-[#111214]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
              Learn From Zero · Practise With Purpose · Master The Exam
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#F2EBDD]">
              Engineered specifically for aspiring Chartered Accountants
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: BookOpen,
                title: 'Zero-to-B2/C1 Teaching',
                body: 'Every lecture explains concepts clearly from first principles with optional Urdu clarifications, worked examples, and progressive drills.',
              },
              {
                icon: Target,
                title: 'All Official Reading Tasks',
                body: 'Interactive sentence completion, 6-sentence cohesion ordering, 4-person opinion matching, and 750-word heading matching.',
              },
              {
                icon: PenTool,
                title: 'Writing Workshop & Reference Library',
                body: 'Draft Parts 1–4 with live word limits, manual self-assessment checklists, side-by-side models, and reusable email templates.',
              },
              {
                icon: ClipboardCheck,
                title: '3 Term Tests + 3 Full Mocks',
                body: 'Timed computer-based exams with auto-save recovery, Error Notebook logging, and cross-mock progress analytics.',
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-3">
                  <div className="w-9 h-9 rounded-lg bg-[#202124] border border-[#303034] flex items-center justify-center">
                    <Icon className="w-4 h-4 text-[#D6B15A]" />
                  </div>
                  <h3 className="text-base font-semibold text-[#F2EBDD]">{f.title}</h3>
                  <p className="text-sm text-[#A7A29A] leading-relaxed">{f.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6-Module Curriculum Preview */}
      <section id="curriculum" className="border-b border-[#303034]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
                Complete 8-Week & Self-Paced Syllabus
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#F2EBDD]">
                6 Modules · 34 Comprehensive Lectures
              </h2>
            </div>
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="self-start md:self-auto inline-flex items-center gap-2 text-sm font-medium text-[#E8D19A] hover:text-[#D6B15A] cursor-pointer"
            >
              <span>Unlock full course workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {MODULES.map((mod) => (
              <div key={mod.id} className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono text-[#D6B15A]">
                    <span>MODULE 0{mod.id}</span>
                    <span className="tabular-nums">
                      Lessons {mod.lessonRange[0]}–{mod.lessonRange[1]}
                    </span>
                  </div>
                  <h3 className="font-display text-lg text-[#F2EBDD]">{mod.title.replace(/^Module \d — /, '')}</h3>
                  <p className="text-xs text-[#E8D19A]">{mod.subtitle}</p>
                  <p className="text-sm text-[#A7A29A] leading-relaxed">{mod.focus}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Sample Lesson Preview */}
      <section id="preview" className="border-b border-[#303034] bg-[#111214]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
              Interactive Sample Lesson
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#F2EBDD]">
              Experience how Engi Premium teaches
            </h2>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              From Lesson 10 (Prepositions, Conjunctions & Discourse Linkers): notice how one clean grammatical rule solves both Core Grammar MCQs and Writing Part 4 formal transitions.
            </p>
            <div className="bg-[#18191C] border border-[#303034] rounded-xl p-4 space-y-2 text-xs">
              <p className="font-semibold text-[#E8D19A]">Golden Contrast Rule</p>
              <p className="text-[#F2EBDD]">
                <strong>Although / Even though</strong> + Full Clause (Subject + Verb)
              </p>
              <p className="text-[#F2EBDD]">
                <strong>Despite / In spite of</strong> + Noun Phrase or -ing (never "Despite of")
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-wider text-[#A7A29A]">
              Try an Official-Style 3-Option Core Question
            </p>
            <p className="text-base text-[#F2EBDD] leading-relaxed font-medium">
              {SAMPLE_MCQ.prompt}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {getDisplayedOptions(SAMPLE_MCQ, sampleOptionOrder).map((opt) => {
                const isSelected = samplePicked === opt.originalIndex;
                const isCorrect = opt.originalIndex === SAMPLE_MCQ.correctIndex;
                let style = 'bg-[#111214] border-[#303034] text-[#F2EBDD] hover:border-[#A98238]';
                if (samplePicked !== null) {
                  if (isCorrect) style = 'bg-[#43A779]/15 border-[#43A779] text-[#43A779]';
                  else if (isSelected) style = 'bg-[#CF6666]/15 border-[#CF6666] text-[#CF6666]';
                }
                return (
                  <button
                    key={`${SAMPLE_MCQ.id}-${opt.originalIndex}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setSamplePicked(
                        toOriginalOptionIndex(
                          sampleOptionOrder,
                          opt.displayedIndex,
                          SAMPLE_MCQ.options.length
                        )
                      )
                    }
                    className={`py-3 px-4 rounded-xl border text-sm font-medium text-left transition-colors cursor-pointer ${style}`}
                  >
                    <span className="font-mono text-xs mr-2 opacity-75">
                      {opt.letter}.
                    </span>
                    {opt.text}
                  </button>
                );
              })}
            </div>
            {samplePicked !== null && (
              <div className="rounded-xl bg-[#111214] border border-[#303034] p-4 text-xs space-y-1.5">
                <p className={samplePicked === SAMPLE_MCQ.correctIndex ? 'text-[#43A779] font-semibold' : 'text-[#CF6666] font-semibold'}>
                  {samplePicked === SAMPLE_MCQ.correctIndex
                    ? `Correct (${formatAnswerWithRandomizedLetter(SAMPLE_MCQ, sampleOptionOrder, SAMPLE_MCQ.correctIndex)})! You spotted the noun-phrase clue immediately.`
                    : `Not quite — correct answer is ${formatAnswerWithRandomizedLetter(SAMPLE_MCQ, sampleOptionOrder, SAMPLE_MCQ.correctIndex)}. Check whether a verb follows the blank.`}
                </p>
                <p className="text-[#A7A29A] leading-relaxed">{SAMPLE_MCQ.explanation}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Mocks & Access Model */}
      <section id="mocks" className="border-b border-[#303034]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
              Three Independent 110-Minute Mocks
            </p>
            <h3 className="font-display text-2xl text-[#F2EBDD]">
              Simulate exam day before sitting ICAP ECS
            </h3>
            <ul className="space-y-2.5 text-sm text-[#A7A29A]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#43A779] shrink-0 mt-0.5" />
                <span><strong className="text-[#F2EBDD]">Mock 1:</strong> Professional Development Programme</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#43A779] shrink-0 mt-0.5" />
                <span><strong className="text-[#F2EBDD]">Mock 2:</strong> Community Learning & Sustainability Club</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#43A779] shrink-0 mt-0.5" />
                <span><strong className="text-[#F2EBDD]">Mock 3:</strong> Young Professionals Innovation Network</span>
              </li>
            </ul>
            <p className="text-xs text-[#A7A29A]">
              Includes live section timers, automatic IndexedDB session recovery if your browser refreshes, and cross-mock progression charts.
            </p>
          </div>

          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
                Approved Student Access &amp; Local Privacy
              </p>
              <ShieldCheck className="w-5 h-5 text-[#D6B15A]" />
            </div>
            <h3 className="font-display text-2xl text-[#F2EBDD]">
              Verified identity · Private local study records
            </h3>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              Sign in with your verified and administrator-approved student email to unlock all 34 lectures, mocks, and protected guides. Your study progress, notes, and drafts stay privately partitioned on your device.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="w-full py-3 px-5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
              >
                {isAuthenticated ? 'Return to Dashboard' : 'Sign In to Student Portal'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-b border-[#303034] bg-[#111214]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-8">
          <h2 className="font-display text-3xl font-semibold text-[#F2EBDD] text-center">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const open = openFaq === idx;
              return (
                <div key={item.q} className="bg-[#18191C] border border-[#303034] rounded-xl overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`faq-panel-${idx}`}
                    onClick={() => setOpenFaq(open ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <span className="text-sm font-medium text-[#F2EBDD]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#D6B15A] shrink-0 transition-transform ${
                        open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {open && (
                    <div
                      id={`faq-panel-${idx}`}
                      className="px-5 pb-4 text-sm text-[#A7A29A] leading-relaxed border-t border-[#303034]/60 pt-3"
                    >
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Learn. Connect. Grow. — Official CA Strategic Study Channels */}
      <section className="border-b border-[#303034]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
              Video Lectures · Audio Learning · Student Updates
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#F2EBDD]">
              LEARN. CONNECT. GROW.
            </h2>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              Every Engi Premium lecture pairs written mastery, offline Engi Listen audio, and official CA Strategic Study YouTube explanations. Stay connected for exam alerts and study resources.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <YouTubeChannelCard />
            <WhatsAppChannelCard />
          </div>
        </div>
      </section>

      {/* Footer & Official Independence Disclaimer */}
      <footer className="bg-[#090A0D]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <EngiLogo size={36} />
            <div className="flex flex-wrap items-center gap-3">
              <SocialLinks variant="footer" />
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="px-5 py-2.5 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer whitespace-nowrap"
              >
                {isAuthenticated ? 'Open Dashboard' : 'Student Sign In'}
              </button>
            </div>
          </div>
          <p className="text-xs text-[#A7A29A] leading-relaxed border-t border-[#303034] pt-5">
            {OFFICIAL_ICAP_ECS_GUIDE.disclaimer}
          </p>
        </div>
      </footer>
    </div>
  );
}
