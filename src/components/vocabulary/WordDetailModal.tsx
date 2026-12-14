import {
  Bookmark,
  CheckCircle2,
  Clock,
  Dumbbell,
  ExternalLink,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { cancelGlobalSpeech, pickBestVoice } from '../../services/speechService';
import {
  describeAntonymsForEntry,
  getCategoryFullLabel,
  getEffectiveWordStatus,
  getNextReviewDaysForStage,
  isWordDifficult,
  isWordDueForRevision,
  resolveWordFamilyLinks,
} from '../../services/vocabularyService';
import type {
  VocabularyEntry,
  VocabularyLearningStatus,
  VocabularyProgressRecord,
} from '../../types';

interface Props {
  entry: VocabularyEntry | null;
  progress?: VocabularyProgressRecord;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (wordId: string) => void;
  onChangeStatus: (wordId: string, status: VocabularyLearningStatus) => void;
  onSelectLinkedWord: (entry: VocabularyEntry) => void;
  onPractiseWord: (entry: VocabularyEntry) => void;
}

const STATUS_OPTIONS: Array<{ id: VocabularyLearningStatus; label: string }> = [
  { id: 'new', label: 'New' },
  { id: 'learning', label: 'Learning' },
  { id: 'known', label: 'Known' },
  { id: 'mastered', label: 'Mastered' },
];

export function WordDetailModal({
  entry,
  progress,
  isSaved,
  onClose,
  onToggleSave,
  onChangeStatus,
  onSelectLinkedWord,
  onPractiseWord,
}: Props) {
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  useEffect(() => {
    setSpeechNotice(null);
  }, [entry?.id]);

  useEffect(() => {
    if (!entry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelGlobalSpeech();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      cancelGlobalSpeech();
    };
  }, [entry, onClose]);

  if (!entry) return null;

  const status = getEffectiveWordStatus(progress);
  const due = isWordDueForRevision(progress);
  const difficult = isWordDifficult(progress);
  const antonymInfo = describeAntonymsForEntry(entry);
  const familyLinks = resolveWordFamilyLinks(entry);

  const handleSpeakWord = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechNotice('Browser audio pronunciation is unavailable on this device.');
      return;
    }
    try {
      cancelGlobalSpeech();
      const spokenText = entry.word.replace(/\s+vs\s+/gi, ' versus ');
      const utterance = new SpeechSynthesisUtterance(spokenText);
      const voices = window.speechSynthesis.getVoices();
      const ukVoice = pickBestVoice(voices);
      if (ukVoice) {
        utterance.voice = ukVoice;
        utterance.lang = ukVoice.lang;
      } else {
        utterance.lang = 'en-GB';
      }
      utterance.rate = 0.92;
      window.speechSynthesis.speak(utterance);
      setSpeechNotice(null);
    } catch {
      setSpeechNotice('Unable to play audio in this browser context.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      onClick={() => {
        cancelGlobalSpeech();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="word-detail-title"
        className="w-full max-w-2xl bg-[#111214] border border-[#303034] rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#18191C] border-b border-[#303034] flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#D6B15A]">
              {getCategoryFullLabel(entry.category)} · {entry.level}
              {entry.register ? ` · ${entry.register}` : ''}
            </p>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2
                id="word-detail-title"
                className="text-xl sm:text-2xl font-serif font-semibold text-[#F2EBDD] break-words"
              >
                {entry.word}
              </h2>
              {entry.pronunciation && (
                <span className="text-sm font-mono text-[#A7A29A]">{entry.pronunciation}</span>
              )}
              <span className="text-xs italic text-[#D6B15A]">{entry.partOfSpeech}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSpeakWord}
              aria-label={`Hear pronunciation of ${entry.word}`}
              className="p-2 rounded-lg bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-[#E8D19A] cursor-pointer"
              title="Hear British English pronunciation"
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onToggleSave(entry.id)}
              aria-label={isSaved ? `Remove ${entry.word} from saved words` : `Save ${entry.word}`}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                isSaved
                  ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#E8D19A]'
                  : 'bg-[#202124] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#D6B15A] text-[#D6B15A]' : ''}`} />
              <span>{isSaved ? 'Saved' : 'Save Word'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                cancelGlobalSpeech();
                onClose();
              }}
              aria-label="Close word details"
              className="p-2 rounded-lg text-[#A7A29A] hover:text-[#F2EBDD] hover:bg-[#202124] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-sm">
          {speechNotice && (
            <p className="text-xs text-[#A7A29A] bg-[#18191C] border border-[#303034] rounded-lg px-3 py-2">
              {speechNotice}
            </p>
          )}

          {/* Definition & Example */}
          <div className="space-y-3">
            <div>
              <h3 className="text-xs font-mono uppercase tracking-wider text-[#A7A29A] mb-1">
                Definition
              </h3>
              <p className="text-[#F2EBDD] leading-relaxed text-base">{entry.definition}</p>
            </div>

            <div className="bg-[#18191C] border border-[#303034] rounded-xl p-4 space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#D6B15A]">
                Practical Example
              </p>
              <p className="text-[#F2EBDD] leading-relaxed">“{entry.example}”</p>
              {entry.contrastiveExample && (
                <div className="pt-2 border-t border-[#303034]">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#A7A29A] mb-0.5">
                    Contrastive Example
                  </p>
                  <p className="text-[#E8D19A] leading-relaxed">“{entry.contrastiveExample}”</p>
                </div>
              )}
              {entry.grammarPattern && (
                <p className="text-xs font-mono text-[#A7A29A] pt-1">
                  Grammar Pattern: <span className="text-[#E8D19A]">{entry.grammarPattern}</span>
                </p>
              )}
            </div>
          </div>

          {/* Synonyms, Antonyms & Urdu */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="bg-[#18191C] border border-[#303034] rounded-xl p-4 space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#A7A29A]">
                Synonyms
              </p>
              <p className="text-[#F2EBDD]">
                {entry.synonyms.length > 0 ? entry.synonyms.join(', ') : 'None listed for this exact sense'}
              </p>
            </div>

            <div className="bg-[#18191C] border border-[#303034] rounded-xl p-4 space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#A7A29A]">
                Antonyms
              </p>
              <p className={antonymInfo.mode === 'list' ? 'text-[#F2EBDD]' : 'text-[#A7A29A] text-xs'}>
                {antonymInfo.label}
              </p>
            </div>
          </div>

          {/* Collocations & Word Family */}
          {(entry.collocations.length > 0 || familyLinks.length > 0 || entry.urduMeaning) && (
            <div className="space-y-4">
              {entry.collocations.length > 0 && (
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#A7A29A] mb-1.5">
                    Common Collocations &amp; Pairs
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {entry.collocations.map((col) => (
                      <span
                        key={col}
                        className="px-2.5 py-1 rounded-lg bg-[#18191C] border border-[#303034] text-xs text-[#E8D19A]"
                      >
                        {col}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {familyLinks.length > 0 && (
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#A7A29A] mb-1.5">
                    Word Family
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {familyLinks.map((item) =>
                      item.linkedEntry ? (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => onSelectLinkedWord(item.linkedEntry!)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#202124] border border-[#D6B15A]/50 hover:border-[#D6B15A] text-xs text-[#E8D19A] cursor-pointer"
                        >
                          <span>{item.label}</span>
                          <ExternalLink className="w-3 h-3 text-[#D6B15A]" />
                        </button>
                      ) : (
                        <span
                          key={item.label}
                          className="px-2.5 py-1 rounded-lg bg-[#18191C] border border-[#303034] text-xs text-[#A7A29A]"
                        >
                          {item.label}
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}

              {entry.urduMeaning && (
                <div className="flex items-center justify-between gap-4 bg-[#18191C] border border-[#303034] rounded-xl px-4 py-3">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#A7A29A]">
                    Urdu Meaning
                  </span>
                  <span className="text-base text-[#F2EBDD] font-medium" dir="rtl">
                    {entry.urduMeaning}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Learning Progress & Manual Control */}
          <div className="bg-[#18191C] border border-[#303034] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[#A7A29A]">
                  Learning &amp; Spaced Revision Status
                </p>
                <p className="text-xs text-[#A7A29A] mt-0.5">
                  {progress
                    ? `Recall stage ${progress.stage}/5 · ${progress.correctCount} correct, ${progress.incorrectCount} incorrect`
                    : 'Not yet tested in practice quizzes'}
                  {due ? ' · Due for revision now' : ''}
                  {difficult ? ' · Marked difficult from missed answers' : ''}
                </p>
              </div>
              {progress?.nextReviewAt && !due && (
                <span className="inline-flex items-center gap-1 text-xs font-mono text-[#A7A29A]">
                  <Clock className="w-3.5 h-3.5 text-[#D6B15A]" />
                  Next review in ~{getNextReviewDaysForStage(Math.max(1, progress.stage))}d
                </span>
              )}
            </div>

            {progress?.masteredSuggested && status !== 'mastered' && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#D6B15A]/10 border border-[#D6B15A]/40 rounded-lg px-3 py-2">
                <p className="text-xs text-[#E8D19A]">
                  Consistent accurate recall across spaced reviews! Ready to confirm mastery?
                </p>
                <button
                  type="button"
                  onClick={() => onChangeStatus(entry.id, 'mastered')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#D6B15A] text-[#090A0D] text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Confirm Mastered
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const active = status === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeStatus(entry.id, opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#D6B15A] border-[#D6B15A] text-[#090A0D] font-semibold'
                        : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 bg-[#18191C] border-t border-[#303034] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-mono text-[#A7A29A]">
            Tags: {entry.tags.join(' · ')}
          </p>
          <button
            type="button"
            onClick={() => {
              cancelGlobalSpeech();
              onPractiseWord(entry);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6B15A] hover:bg-[#E8D19A] text-[#090A0D] text-xs font-semibold cursor-pointer transition-colors"
          >
            <Dumbbell className="w-3.5 h-3.5" />
            Practise This Word
          </button>
        </div>
      </div>
    </div>
  );
}
