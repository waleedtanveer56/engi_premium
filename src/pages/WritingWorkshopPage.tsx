import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  CheckSquare,
  Copy,
  FileText,
  FolderOpen,
  Info,
  PenTool,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getProtectedQuestionBanks } from '../services/protectedContentStore';
import { REFERENCE_CATEGORY_META } from '../utils/contentMeta';
import {
  computeChecklistCompletion,
  filterReferenceItems,
  getChecklistForPart,
} from '../services/referenceLibraryService';
import { db, deleteWritingDraft, saveWritingDraft, toggleSavedPhrase } from '../storage/db';
import type { ReferenceCategory, SavedPhraseRecord, WritingDraftRecord } from '../types';
import { checkWordLimit, countWords } from '../utils/scoring';

interface Props {
  initialTab?: 'studio' | 'library';
}

type StudioPartMode = 'part1' | 'part2' | 'part3' | 'part4-single' | 'part4-paired' | 'custom';

export function WritingWorkshopPage({ initialTab = 'studio' }: Props) {
  const [activeTab, setActiveTab] = useState<'studio' | 'library'>(initialTab);

  // Studio prompt mode & selection
  const [partMode, setPartMode] = useState<StudioPartMode>('part4-single');
  const [selectedPromptId, setSelectedPromptId] = useState<string>('wp4-frm-1');
  const [customTitle, setCustomTitle] = useState('Custom Writing Practice');
  const [customInstruction, setCustomInstruction] = useState(
    'Write a clear, structured response addressing all points of your prompt.'
  );
  const [customPart, setCustomPart] = useState<1 | 2 | 3 | 4>(4);
  const [customMinWords, setCustomMinWords] = useState(120);
  const [customMaxWords, setCustomMaxWords] = useState(150);

  // Draft editor state
  const [activeDraftId, setActiveDraftId] = useState<number | undefined>(undefined);
  const [studentText, setStudentText] = useState('');
  const [part1Texts, setPart1Texts] = useState<[string, string, string, string, string]>(['', '', '', '', '']);
  const [part3Texts, setPart3Texts] = useState<[string, string, string]>(['', '', '']);
  const [informalText, setInformalText] = useState('');
  const [formalText, setFormalText] = useState('');
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [showModels, setShowModels] = useState(false);
  const [savedDrafts, setSavedDrafts] = useState<WritingDraftRecord[]>([]);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Reference Library state
  const [libQuery, setLibQuery] = useState('');
  const [libCategory, setLibCategory] = useState<ReferenceCategory | 'all' | 'saved'>('all');
  const [savedPhrases, setSavedPhrases] = useState<SavedPhraseRecord[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadPersistedData = async () => {
    const [drafts, phrases] = await Promise.all([
      db.writingDrafts.orderBy('updatedAt').reverse().toArray(),
      db.savedPhrases.orderBy('savedAt').reverse().toArray(),
    ]);
    setSavedDrafts(drafts);
    setSavedPhrases(phrases);
  };

  useEffect(() => {
    loadPersistedData();
  }, []);

  // Resolve current prompt definition
  const qb = getProtectedQuestionBanks();
  const WRITING_PART1_SETS = qb.writingPart1Sets;
  const WRITING_PART2_PROMPTS = qb.writingPart2Prompts;
  const WRITING_PART3_SETS = qb.writingPart3Sets;
  const WRITING_PART4_FORMAL = qb.writingPart4Formal;
  const WRITING_PART4_INFORMAL = qb.writingPart4Informal;
  const PAIRED_EMAIL_SCENARIOS = qb.pairedEmailScenarios;

  const singlePartPrompts = useMemo(
    () => [...WRITING_PART4_FORMAL, ...WRITING_PART4_INFORMAL],
    [WRITING_PART4_FORMAL, WRITING_PART4_INFORMAL]
  );

  const currentMeta = useMemo(() => {
    if (partMode === 'part1') {
      const set = WRITING_PART1_SETS.find((s) => s.id === selectedPromptId) || WRITING_PART1_SETS[0];
      return {
        promptId: set.id,
        part: 1 as const,
        title: `Part 1 Set — ${set.context.slice(0, 48)}...`,
        context: set.context,
        instruction:
          'Official ICAP ECS rule: individual words / ultra-short phrases, no extended sentences. Engi pacing tip: 1–5 words per message.',
        subQuestions: set.messages.map((m) => m.prompt),
        part1Messages: set.messages,
        minWords: 1,
        maxWords: 5,
        modelWeak: undefined,
        modelAcceptable: undefined,
        modelStrong: set.messages
          .map((m, i) => `${i + 1}) ${m.acceptableExamples[0]} (${m.note})`)
          .join('\n'),
        modelNotes: 'Each Part 1 reply should answer directly using individual words or a brief phrase.',
      };
    }

    if (partMode === 'part2') {
      const p =
        WRITING_PART2_PROMPTS.find((x) => x.id === selectedPromptId) || WRITING_PART2_PROMPTS[0];
      return {
        promptId: p.id,
        part: 2 as const,
        title: p.title,
        context: p.context,
        instruction: p.instruction,
        subQuestions: undefined,
        minWords: p.minWords,
        maxWords: p.maxWords,
        modelWeak: p.modelWeak,
        modelAcceptable: p.modelAcceptable,
        modelStrong: p.modelStrong,
        modelNotes: p.modelNotes,
      };
    }

    if (partMode === 'part3') {
      const p = WRITING_PART3_SETS.find((x) => x.id === selectedPromptId) || WRITING_PART3_SETS[0];
      return {
        promptId: p.id,
        part: 3 as const,
        title: p.title,
        context: p.context,
        instruction: p.instruction,
        subQuestions: p.subQuestions,
        minWords: 30,
        maxWords: 40,
        modelWeak: undefined,
        modelAcceptable: undefined,
        modelStrong: p.modelStrong,
        modelNotes: p.modelNotes,
      };
    }

    if (partMode === 'part4-single') {
      const p =
        singlePartPrompts.find((x) => x.id === selectedPromptId) || WRITING_PART4_FORMAL[0];
      return {
        promptId: p.id,
        part: 4 as const,
        title: p.title,
        context: p.context,
        instruction: p.instruction,
        subQuestions: undefined,
        minWords: p.minWords,
        maxWords: p.maxWords,
        modelWeak: p.modelWeak,
        modelAcceptable: p.modelAcceptable,
        modelStrong: p.modelStrong,
        modelNotes: p.modelNotes,
      };
    }

    if (partMode === 'part4-paired') {
      const pair =
        PAIRED_EMAIL_SCENARIOS.find((x) => x.id === selectedPromptId) || PAIRED_EMAIL_SCENARIOS[0];
      return {
        promptId: pair.id,
        part: 4 as const,
        title: `Paired Part 4 — ${pair.title}`,
        context: pair.announcement,
        instruction: `4A Informal (40–50w): ${pair.informalInstruction} | 4B Formal (120–150w): ${pair.formalInstruction}`,
        subQuestions: pair.keyDifferences,
        minWords: 160,
        maxWords: 200,
        informalModel: pair.informalModel,
        formalModel: pair.formalModel,
        modelStrong: `${pair.informalModel}\n\n---\n\n${pair.formalModel}`,
        modelNotes: pair.keyDifferences.join(' '),
      };
    }

    return {
      promptId: 'custom-prompt',
      part: customPart,
      title: customTitle.trim() || 'Custom Writing Practice',
      context: 'Self-entered practice prompt',
      instruction: customInstruction,
      subQuestions: undefined,
      minWords: Math.max(1, customMinWords),
      maxWords: Math.max(customMinWords, customMaxWords),
      modelWeak: undefined,
      modelAcceptable: undefined,
      modelStrong: '',
      modelNotes: 'Custom prompt — verify against the manual self-assessment checklist and Reference Library.',
    };
  }, [partMode, selectedPromptId, singlePartPrompts, customTitle, customInstruction, customPart, customMinWords, customMaxWords]);

  const handleModeSwitch = (mode: StudioPartMode) => {
    setPartMode(mode);
    setActiveDraftId(undefined);
    setChecklist({});
    setShowModels(false);
    if (mode === 'part1') setSelectedPromptId(WRITING_PART1_SETS[0]?.id || '');
    if (mode === 'part2') setSelectedPromptId(WRITING_PART2_PROMPTS[0]?.id || '');
    if (mode === 'part3') setSelectedPromptId(WRITING_PART3_SETS[0]?.id || '');
    if (mode === 'part4-single') setSelectedPromptId(WRITING_PART4_FORMAL[0]?.id || '');
    if (mode === 'part4-paired') setSelectedPromptId(PAIRED_EMAIL_SCENARIOS[0]?.id || '');
  };

  const singleWordStatus = useMemo(
    () => checkWordLimit(studentText, currentMeta.minWords, currentMeta.maxWords),
    [studentText, currentMeta.minWords, currentMeta.maxWords]
  );

  const informalStatus = useMemo(() => checkWordLimit(informalText, 40, 50), [informalText]);
  const formalStatus = useMemo(() => checkWordLimit(formalText, 120, 150), [formalText]);

  const activeChecklistItems = useMemo(
    () => getChecklistForPart(currentMeta.part),
    [currentMeta.part]
  );

  const checklistSummary = useMemo(
    () => computeChecklistCompletion(checklist, currentMeta.part),
    [checklist, currentMeta.part]
  );

  const totalDraftWords =
    partMode === 'part1'
      ? part1Texts.reduce((sum, t) => sum + countWords(t), 0)
      : partMode === 'part3'
      ? part3Texts.reduce((sum, t) => sum + countWords(t), 0)
      : partMode === 'part4-paired'
      ? countWords(informalText) + countWords(formalText)
      : countWords(studentText);

  const parseLegacyPart1 = (raw: string): [string, string, string, string, string] => {
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*(?:\d+[.)]\s*|Answer:\s*)/i, '').trim())
      .filter(Boolean);
    return [lines[0] || '', lines[1] || '', lines[2] || '', lines[3] || '', lines[4] || ''];
  };

  const parseLegacyPart3 = (raw: string): [string, string, string] => {
    const blocks = raw
      .split(/\n{2,}|(?=^\s*\d+[.)]\s*)/m)
      .map((b) => b.replace(/^\s*\d+[.)]\s*/, '').trim())
      .filter(Boolean);
    return [blocks[0] || '', blocks[1] || '', blocks[2] || ''];
  };

  const handleSaveDraft = async () => {
    if (totalDraftWords === 0) {
      setSaveMessage('Write a few words first before saving a draft.');
      setTimeout(() => setSaveMessage(null), 2500);
      return;
    }

    const serializedStudentText =
      partMode === 'part1'
        ? part1Texts.map((t, i) => `${i + 1}) ${t.trim()}`).join('\n')
        : partMode === 'part3'
        ? part3Texts.map((t, i) => `${i + 1}) ${t.trim()}`).join('\n\n')
        : partMode === 'part4-paired'
        ? ''
        : studentText;

    const saved = await saveWritingDraft({
      id: activeDraftId,
      promptId: currentMeta.promptId,
      part: currentMeta.part,
      title: currentMeta.title,
      context: currentMeta.context,
      studentText: serializedStudentText,
      part1Texts: partMode === 'part1' ? part1Texts : undefined,
      part3Texts: partMode === 'part3' ? part3Texts : undefined,
      informalText: partMode === 'part4-paired' ? informalText : undefined,
      formalText: partMode === 'part4-paired' ? formalText : undefined,
      wordCount: totalDraftWords,
      selfChecklist: checklist,
      checklistPercent: checklistSummary.percent,
    });
    setActiveDraftId(saved.id);
    await loadPersistedData();
    setSaveMessage('Draft saved locally to your notebook.');
    setTimeout(() => setSaveMessage(null), 2500);
  };

  const handleLoadDraft = (draft: WritingDraftRecord) => {
    setActiveDraftId(draft.id);
    setChecklist(draft.selfChecklist || {});
    if (draft.promptId.startsWith('pair-')) {
      setPartMode('part4-paired');
      setSelectedPromptId(draft.promptId);
      setInformalText(draft.informalText || '');
      setFormalText(draft.formalText || '');
      setStudentText('');
    } else if (draft.promptId === 'custom-prompt') {
      setPartMode('custom');
      setCustomPart(draft.part);
      setCustomTitle(draft.title);
      setStudentText(draft.studentText);
    } else {
      if (draft.part === 1) {
        setPartMode('part1');
        setPart1Texts(draft.part1Texts ?? parseLegacyPart1(draft.studentText));
      } else if (draft.part === 2) {
        setPartMode('part2');
      } else if (draft.part === 3) {
        setPartMode('part3');
        setPart3Texts(draft.part3Texts ?? parseLegacyPart3(draft.studentText));
      } else {
        setPartMode('part4-single');
      }
      setSelectedPromptId(draft.promptId);
      setStudentText(draft.studentText);
      setInformalText(draft.informalText || '');
      setFormalText(draft.formalText || '');
    }
    setActiveTab('studio');
  };

  const handleNewBlankDraft = () => {
    setActiveDraftId(undefined);
    setStudentText('');
    setPart1Texts(['', '', '', '', '']);
    setPart3Texts(['', '', '']);
    setInformalText('');
    setFormalText('');
    setChecklist({});
  };

  const handleDeleteDraft = async (id: number) => {
    await deleteWritingDraft(id);
    if (activeDraftId === id) {
      setActiveDraftId(undefined);
    }
    await loadPersistedData();
  };

  const filteredReferences = useMemo(() => {
    if (libCategory === 'saved') {
      const q = libQuery.trim().toLowerCase();
      return savedPhrases.filter((p) =>
        !q || `${p.title} ${p.phrase} ${p.contextNote}`.toLowerCase().includes(q)
      );
    }
    return filterReferenceItems(libQuery, libCategory);
  }, [libQuery, libCategory, savedPhrases]);

  const savedPhraseIdSet = useMemo(
    () => new Set(savedPhrases.map((s) => s.phraseId)),
    [savedPhrases]
  );

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback ignored if clipboard restricted
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleToggleSavePhrase = async (item: {
    id: string;
    category: string;
    title: string;
    phraseOrTemplate: string;
    explanation: string;
  }) => {
    await toggleSavedPhrase({
      phraseId: item.id,
      category: item.category,
      title: item.title,
      phrase: item.phraseOrTemplate,
      contextNote: item.explanation,
    });
    await loadPersistedData();
  };

  const handleInsertIntoDraft = (phrase: string) => {
    if (partMode === 'part4-paired') {
      setFormalText((prev) => (prev.trim() ? `${prev.trim()}\n\n${phrase}` : phrase));
    } else if (partMode === 'part3') {
      setPart3Texts((prev) => {
        const idx = prev.findIndex((t) => !t.trim());
        const target = idx >= 0 ? idx : 0;
        const next = [...prev] as [string, string, string];
        next[target] = next[target].trim() ? `${next[target].trim()} ${phrase}` : phrase;
        return next;
      });
    } else if (partMode === 'part1') {
      setPart1Texts((prev) => {
        const idx = prev.findIndex((t) => !t.trim());
        const target = idx >= 0 ? idx : 0;
        const next = [...prev] as [string, string, string, string, string];
        next[target] = phrase;
        return next;
      });
    } else {
      setStudentText((prev) => (prev.trim() ? `${prev.trim()}\n\n${phrase}` : phrase));
    }
    setActiveTab('studio');
  };

  const renderWordBadge = (
    status: 'empty' | 'below_limit' | 'within_limit' | 'above_limit',
    count: number,
    min: number,
    max: number
  ) => (
    <span
      className={`text-xs font-mono px-2.5 py-1 rounded-md border tabular-nums whitespace-nowrap ${
        status === 'within_limit'
          ? 'bg-[#43A779]/15 border-[#43A779] text-[#43A779]'
          : status === 'above_limit' || status === 'below_limit'
            ? 'bg-[#D69B44]/15 border-[#D69B44] text-[#D69B44]'
            : 'bg-[#111214] border-[#303034] text-[#A7A29A]'
      }`}
    >
      {count} words · Target {min}–{max}
    </span>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#303034]">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
            Structured Writing Studio
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
            Writing Workshop &amp; Reference Library
          </h1>
          <p className="text-sm text-[#A7A29A] mt-1">
            Draft Parts 1–4 or custom prompts with live word-limit checks, persistent local drafts, manual self-assessment checklists, and model comparisons.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeTab === 'studio'
                ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                : 'bg-[#18191C] text-[#A7A29A] border-[#303034] hover:text-[#F2EBDD]'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            Writing Studio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeTab === 'library'
                ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                : 'bg-[#18191C] text-[#A7A29A] border-[#303034] hover:text-[#F2EBDD]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Reference Library
          </button>
        </div>
      </div>

      {activeTab === 'studio' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Task Prompt, Editor & Models */}
          <div className="lg:col-span-8 space-y-5">
            {/* Part Selector Bar */}
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'part1', label: 'Part 1 (1–5w)' },
                    { id: 'part2', label: 'Part 2 (20–30w)' },
                    { id: 'part3', label: 'Part 3 (3×30–40w)' },
                    { id: 'part4-single', label: 'Part 4 Email' },
                    { id: 'part4-paired', label: 'Part 4 Paired Dual' },
                    { id: 'custom', label: 'Custom Prompt' },
                  ] as Array<{ id: StudioPartMode; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleModeSwitch(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      partMode === tab.id
                        ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                        : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {partMode !== 'custom' ? (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <label className="sm:col-span-3 text-xs text-[#A7A29A]">
                    Select Practice Prompt
                  </label>
                  <select
                    value={selectedPromptId}
                    onChange={(e) => {
                      setSelectedPromptId(e.target.value);
                      setActiveDraftId(undefined);
                    }}
                    className="sm:col-span-9 bg-[#111214] border border-[#303034] rounded-xl px-3 py-2 text-xs sm:text-sm text-[#F2EBDD]"
                  >
                    {partMode === 'part1' &&
                      WRITING_PART1_SETS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.id.toUpperCase()} — {s.context.slice(0, 68)}
                        </option>
                      ))}
                    {partMode === 'part2' &&
                      WRITING_PART2_PROMPTS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} ({p.minWords}–{p.maxWords}w)
                        </option>
                      ))}
                    {partMode === 'part3' &&
                      WRITING_PART3_SETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    {partMode === 'part4-single' &&
                      singlePartPrompts.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.register.toUpperCase()}] {p.title} ({p.minWords}–{p.maxWords}w)
                        </option>
                      ))}
                    {partMode === 'part4-paired' &&
                      PAIRED_EMAIL_SCENARIOS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} (Informal + Formal)
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Custom prompt title"
                    className="sm:col-span-2 bg-[#111214] border border-[#303034] rounded-lg px-3 py-2 text-xs text-[#F2EBDD]"
                  />
                  <select
                    value={customPart}
                    onChange={(e) => setCustomPart(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="bg-[#111214] border border-[#303034] rounded-lg px-3 py-2 text-xs text-[#F2EBDD]"
                  >
                    <option value={1}>Checklist: Part 1</option>
                    <option value={2}>Checklist: Part 2</option>
                    <option value={3}>Checklist: Part 3</option>
                    <option value={4}>Checklist: Part 4</option>
                  </select>
                  <textarea
                    rows={2}
                    value={customInstruction}
                    onChange={(e) => setCustomInstruction(e.target.value)}
                    placeholder="Enter your writing task instructions..."
                    className="sm:col-span-2 bg-[#111214] border border-[#303034] rounded-lg px-3 py-2 text-xs text-[#F2EBDD]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-[#A7A29A] block">Min Words</label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={customMinWords}
                        onChange={(e) => setCustomMinWords(Number(e.target.value) || 20)}
                        className="w-full bg-[#111214] border border-[#303034] rounded-lg px-2 py-1.5 text-xs text-[#F2EBDD]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#A7A29A] block">Max Words</label>
                      <input
                        type="number"
                        min={5}
                        max={500}
                        value={customMaxWords}
                        onChange={(e) => setCustomMaxWords(Number(e.target.value) || 150)}
                        className="w-full bg-[#111214] border border-[#303034] rounded-lg px-2 py-1.5 text-xs text-[#F2EBDD]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Active Prompt Context Box */}
              <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2 text-xs">
                <p className="font-semibold text-[#E8D19A] text-sm">{currentMeta.title}</p>
                {currentMeta.context && (
                  <p className="text-[#A7A29A] leading-relaxed">{currentMeta.context}</p>
                )}
                <p className="text-[#F2EBDD]">{currentMeta.instruction}</p>
                {currentMeta.subQuestions && currentMeta.subQuestions.length > 0 && (
                  <ul className="space-y-1 pt-1 text-[#A7A29A]">
                    {currentMeta.subQuestions.map((sq, idx) => (
                      <li key={idx}>
                        <span className="font-mono text-[#D6B15A] mr-1.5">{idx + 1}.</span>
                        {sq}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Editor Panel */}
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
              {partMode === 'part1' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#E8D19A]">
                      Part 1 — 5 Separate Form Replies (Official: individual words · Engi tip: 1–5w each)
                    </span>
                    <span className="text-xs font-mono text-[#D6B15A] tabular-nums">
                      {part1Texts.filter((t) => countWords(t) >= 1).length}/5 answered
                    </span>
                  </div>
                  {(currentMeta.subQuestions || ['Message 1', 'Message 2', 'Message 3', 'Message 4', 'Message 5']).map(
                    (promptText, idx) => {
                      const val = part1Texts[idx] || '';
                      const wc = countWords(val);
                      const statusCls =
                        wc >= 1 && wc <= 5
                          ? 'bg-[#43A779]/15 border-[#43A779] text-[#43A779]'
                          : wc > 5
                          ? 'bg-[#D69B44]/15 border-[#D69B44] text-[#D69B44]'
                          : 'bg-[#111214] border-[#303034] text-[#A7A29A]';
                      return (
                        <div key={idx} className="bg-[#111214] border border-[#303034] rounded-xl p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <label htmlFor={`p1-input-${idx}`} className="font-medium text-[#F2EBDD]">
                              {idx + 1}. {promptText}
                            </label>
                            <span className={`font-mono text-[11px] px-2 py-0.5 rounded border tabular-nums shrink-0 ${statusCls}`}>
                              {wc}w · 1–5w
                            </span>
                          </div>
                          <input
                            id={`p1-input-${idx}`}
                            type="text"
                            value={val}
                            onChange={(e) => {
                              const next = [...part1Texts] as [string, string, string, string, string];
                              next[idx] = e.target.value;
                              setPart1Texts(next);
                            }}
                            placeholder="Write individual words / ultra-short reply..."
                            className="w-full bg-[#18191C] border border-[#303034] focus:border-[#D6B15A] rounded-lg px-3 py-2 text-sm text-[#F2EBDD] focus:outline-none"
                          />
                        </div>
                      );
                    }
                  )}
                </div>
              ) : partMode === 'part3' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#E8D19A]">
                      Part 3 — Three Separate Forum Replies (30–40 words each)
                    </span>
                    <span className="text-xs font-mono text-[#D6B15A] tabular-nums">
                      {part3Texts.filter((t) => checkWordLimit(t, 30, 40).status === 'within_limit').length}/3 within 30–40w
                    </span>
                  </div>
                  {(currentMeta.subQuestions || ['Question 1', 'Question 2', 'Question 3']).map((sq, idx) => {
                    const val = part3Texts[idx] || '';
                    const qStatus = checkWordLimit(val, 30, 40);
                    return (
                      <div key={idx} className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor={`p3-input-${idx}`} className="text-xs font-semibold text-[#E8D19A]">
                            Reply {idx + 1}: {sq}
                          </label>
                          {renderWordBadge(qStatus.status, qStatus.count, 30, 40)}
                        </div>
                        <textarea
                          id={`p3-input-${idx}`}
                          rows={4}
                          value={val}
                          onChange={(e) => {
                            const next = [...part3Texts] as [string, string, string];
                            next[idx] = e.target.value;
                            setPart3Texts(next);
                          }}
                          placeholder={`Write 30–40 words answering Reply ${idx + 1}...`}
                          className="w-full bg-[#111214] border border-[#303034] focus:border-[#D6B15A] rounded-xl p-3.5 text-sm text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none leading-relaxed"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : partMode === 'part4-paired' ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#E8D19A]">
                        Part 4A — Informal Email to Friend (40–50 words)
                      </label>
                      {renderWordBadge(informalStatus.status, informalStatus.count, 40, 50)}
                    </div>
                    <textarea
                      rows={5}
                      value={informalText}
                      onChange={(e) => setInformalText(e.target.value)}
                      placeholder="Hi [Friend's Name], Did you see the email? ..."
                      className="w-full bg-[#111214] border border-[#303034] focus:border-[#D6B15A] rounded-xl p-3.5 text-sm text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#E8D19A]">
                        Part 4B — Formal Email to Organisation (120–150 words)
                      </label>
                      {renderWordBadge(formalStatus.status, formalStatus.count, 120, 150)}
                    </div>
                    <textarea
                      rows={8}
                      value={formalText}
                      onChange={(e) => setFormalText(e.target.value)}
                      placeholder="Dear Coordinator, I am writing regarding..."
                      className="w-full bg-[#111214] border border-[#303034] focus:border-[#D6B15A] rounded-xl p-3.5 text-sm text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[#E8D19A]">
                      Your Response Draft
                    </label>
                    {renderWordBadge(
                      singleWordStatus.status,
                      singleWordStatus.count,
                      currentMeta.minWords,
                      currentMeta.maxWords
                    )}
                  </div>
                  <textarea
                    rows={partMode === 'part2' ? 5 : 9}
                    value={studentText}
                    onChange={(e) => setStudentText(e.target.value)}
                    placeholder="Draft your response here. Watch the live word-limit badge above..."
                    className="w-full bg-[#111214] border border-[#303034] focus:border-[#D6B15A] rounded-xl p-4 text-sm text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none leading-relaxed"
                  />
                </div>
              )}

              {/* Editor Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {activeDraftId ? 'Update Draft' : 'Save Draft Locally'}
                  </button>
                  <button
                    type="button"
                    onClick={handleNewBlankDraft}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('library')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#D6B15A]" />
                    Phrase Reference Library
                  </button>
                </div>

                {currentMeta.modelStrong && (
                  <button
                    type="button"
                    onClick={() => setShowModels((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-semibold text-[#E8D19A] cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#D6B15A]" />
                    {showModels ? 'Hide Model Comparison' : 'Compare With Model Answers'}
                  </button>
                )}
              </div>

              {saveMessage && (
                <p className="text-xs text-[#43A779] font-medium">{saveMessage}</p>
              )}
            </div>

            {/* Side-by-Side Model Comparison Panel */}
            {showModels && currentMeta.modelStrong && (
              <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-[#F2EBDD]">
                    Side-by-Side Model Answer Comparison
                  </h2>
                  <span className="text-[11px] font-mono text-[#D6B15A]">
                    Compare against your draft above
                  </span>
                </div>

                {currentMeta.modelWeak && (
                  <div className="bg-[#111214] border border-[#C9534F]/40 rounded-xl p-4 space-y-1">
                    <span className="text-[11px] font-mono uppercase text-[#C9534F]">
                      Weak Attempt (Why It Loses Marks)
                    </span>
                    <p className="text-xs sm:text-sm text-[#F2EBDD] whitespace-pre-line">
                      {currentMeta.modelWeak}
                    </p>
                  </div>
                )}

                {currentMeta.modelAcceptable && (
                  <div className="bg-[#111214] border border-[#D69B44]/40 rounded-xl p-4 space-y-1">
                    <span className="text-[11px] font-mono uppercase text-[#D69B44]">
                      Acceptable Pass-Level Response
                    </span>
                    <p className="text-xs sm:text-sm text-[#F2EBDD] whitespace-pre-line">
                      {currentMeta.modelAcceptable}
                    </p>
                  </div>
                )}

                <div className="bg-[#111214] border border-[#43A779]/50 rounded-xl p-4 space-y-1.5">
                  <span className="text-[11px] font-mono uppercase text-[#43A779]">
                    Strong Model Reference (Target Tone &amp; Accuracy)
                  </span>
                  <p className="text-xs sm:text-sm text-[#F2EBDD] whitespace-pre-line leading-relaxed">
                    {currentMeta.modelStrong}
                  </p>
                </div>

                {currentMeta.modelNotes && (
                  <p className="text-xs text-[#A7A29A] bg-[#111214] border border-[#303034] rounded-xl p-3">
                    <span className="text-[#E8D19A] font-semibold">Key Takeaways: </span>
                    {currentMeta.modelNotes}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Manual Self-Assessment Checklist & Saved Drafts */}
          <div className="lg:col-span-4 space-y-5">
            {/* Manual Self-Assessment Checklist */}
            <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#F2EBDD] inline-flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-[#D6B15A]" />
                    Self-Assessment Checklist
                  </h2>
                  <p className="text-[11px] text-[#A7A29A] mt-0.5">
                    Part {currentMeta.part} proofreading criteria
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#D6B15A] tabular-nums">
                  {checklistSummary.percent}%
                </span>
              </div>

              <div className="bg-[#111214] border border-[#303034] rounded-xl p-3 flex items-start gap-2 text-[11px] text-[#A7A29A]">
                <Info className="w-3.5 h-3.5 text-[#D6B15A] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#E8D19A]">Manual Self-Assessment — NOT AI grading.</strong>{' '}
                  Check each item as you proofread your own draft against the model answer and rules.
                </span>
              </div>

              <div className="space-y-2.5">
                {activeChecklistItems.map((item) => {
                  const checked = Boolean(checklist[item.id]);
                  return (
                    <label
                      key={item.id}
                      className={`block p-3 rounded-xl border transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[#43A779]/10 border-[#43A779]/50'
                          : 'bg-[#111214] border-[#303034] hover:border-[#A98238]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setChecklist((prev) => ({ ...prev, [item.id]: e.target.checked }))
                          }
                          className="accent-[#D6B15A] mt-0.5 shrink-0"
                        />
                        <div className="space-y-0.5 text-xs">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[#D6B15A] block">
                            {item.criterion}
                          </span>
                          <span className="text-[#F2EBDD] block">{item.question}</span>
                          <span className="text-[11px] text-[#A7A29A] block">{item.tip}</span>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>

            {/* Saved Local Drafts */}
            <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F2EBDD] inline-flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-[#D6B15A]" />
                  Saved Local Drafts
                </h2>
                <span className="text-xs font-mono text-[#A7A29A] tabular-nums">
                  {savedDrafts.length}
                </span>
              </div>

              {savedDrafts.length === 0 ? (
                <p className="text-xs text-[#A7A29A]">
                  No saved drafts yet. Write a response above and click Save Draft Locally to keep it across sessions.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {savedDrafts.map((d) => (
                    <div
                      key={d.id}
                      className={`p-3 rounded-xl border text-xs space-y-2 ${
                        activeDraftId === d.id
                          ? 'bg-[#202124] border-[#D6B15A]'
                          : 'bg-[#111214] border-[#303034]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-[#F2EBDD] truncate">{d.title}</p>
                          <p className="text-[11px] font-mono text-[#A7A29A]">
                            Part {d.part} · {d.wordCount} words · {d.checklistPercent}% checked
                          </p>
                        </div>
                        {d.id !== undefined && (
                          <button
                            type="button"
                            onClick={() => handleDeleteDraft(d.id!)}
                            aria-label="Delete draft"
                            className="p-1 text-[#A7A29A] hover:text-[#C9534F] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLoadDraft(d)}
                        className="w-full py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-[11px] font-medium text-[#E8D19A] cursor-pointer"
                      >
                        Resume &amp; Edit Draft
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        /* TAB 2: WRITING REFERENCE LIBRARY */
        <div className="space-y-5">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#D6B15A] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={libQuery}
                onChange={(e) => setLibQuery(e.target.value)}
                placeholder="Search formal templates, openings, connectors, polite requests, or vocabulary upgrades..."
                aria-label="Search Writing Reference Library"
                className="w-full bg-[#111214] border border-[#303034] focus:border-[#D6B15A] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setLibCategory('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
                  libCategory === 'all'
                    ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                    : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                }`}
              >
                All References
              </button>
              {REFERENCE_CATEGORY_META.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setLibCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
                    libCategory === cat.id
                      ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                      : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setLibCategory('saved')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  libCategory === 'saved'
                    ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A]'
                    : 'bg-[#111214] border-[#303034] text-[#E8D19A] hover:border-[#D6B15A]'
                }`}
              >
                <Bookmark className="w-3 h-3" />
                Saved Phrases ({savedPhrases.length})
              </button>
            </div>
          </div>

          {filteredReferences.length === 0 ? (
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-8 text-center text-sm text-[#A7A29A]">
              {libCategory === 'saved'
                ? 'No saved phrases yet. Click "Save Phrase" on any template or connector below to keep your personal toolkit.'
                : `No writing references matched "${libQuery}".`}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredReferences.map((entry) => {
                // Normalize between ReferenceItem and SavedPhraseRecord
                const isSavedRecord = 'phraseId' in entry;
                const id = isSavedRecord ? entry.phraseId : entry.id;
                const title = entry.title;
                const phrase = isSavedRecord ? entry.phrase : entry.phraseOrTemplate;
                const note = isSavedRecord ? entry.contextNote : entry.explanation;
                const subGroup = isSavedRecord ? entry.category : entry.subGroup;
                const isSaved = savedPhraseIdSet.has(id);

                return (
                  <div
                    key={id}
                    className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#D6B15A]">{subGroup}</span>
                        {!isSavedRecord && (
                          <span className="px-2 py-0.5 rounded bg-[#111214] border border-[#303034] text-[#A7A29A] uppercase">
                            {entry.register}
                          </span>
                        )}
                      </div>

                      <h3 className="font-display text-base font-semibold text-[#F2EBDD]">
                        {title}
                      </h3>

                      {!isSavedRecord && entry.incorrectOrInformal && (
                        <div className="bg-[#111214] border border-[#C9534F]/40 rounded-lg p-2.5 text-xs text-[#C9534F]">
                          Avoid / Informal: {entry.incorrectOrInformal}
                        </div>
                      )}

                      <div className="bg-[#111214] border border-[#303034] rounded-xl p-3 text-xs sm:text-sm text-[#F2EBDD] whitespace-pre-line leading-relaxed">
                        {phrase}
                      </div>

                      <p className="text-xs text-[#A7A29A]">{note}</p>

                      {!isSavedRecord && (
                        <p className="text-xs text-[#43A779]">
                          Example: {entry.exampleUsage}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#303034]">
                      <button
                        type="button"
                        onClick={() => handleCopyText(id, phrase)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#43A779]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#D6B15A]" />
                            Copy
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleToggleSavePhrase({
                            id,
                            category: entry.category,
                            title,
                            phraseOrTemplate: phrase,
                            explanation: note,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer whitespace-nowrap ${
                          isSaved
                            ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#E8D19A]'
                            : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        {isSaved ? 'Saved' : 'Save Phrase'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleInsertIntoDraft(phrase)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer whitespace-nowrap ml-auto"
                      >
                        <ArrowRight className="w-3.5 h-3.5 text-[#D6B15A]" />
                        Insert into Draft
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
