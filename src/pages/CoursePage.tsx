import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Layers,
  RotateCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MODULES, OFFICIAL_ICAP_ECS_GUIDE, REVISION_CARDS } from '../content/modules';
import { getProtectedLessons, getProtectedVocabulary } from '../services/protectedContentStore';
import type { VocabularyLaunchOptions } from '../App';
import { db } from '../storage/db';
import type { BookmarkRecord, LessonProgressRecord } from '../types';

interface Props {
  onOpenLesson: (lessonId: number) => void;
  onOpenVocabulary?: (options?: VocabularyLaunchOptions) => void;
}

type CourseTab = 'curriculum' | 'flashcards' | 'bookmarks' | 'official-guide';

export function CoursePage({ onOpenLesson, onOpenVocabulary }: Props) {
  const [tab, setTab] = useState<CourseTab>('curriculum');
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<number | 'all'>('all');
  const [progressMap, setProgressMap] = useState<Record<number, LessonProgressRecord>>({});
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [cardCategory, setCardCategory] = useState<string>('all');
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      const [prog, bms] = await Promise.all([
        db.lessonProgress.toArray(),
        db.bookmarks.orderBy('createdAt').reverse().toArray(),
      ]);
      const map: Record<number, LessonProgressRecord> = {};
      for (const p of prog) map[p.lessonId] = p;
      setProgressMap(map);
      setBookmarks(bms);
    };
    load();
  }, [tab]);

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MODULES.filter((m) => moduleFilter === 'all' || m.id === moduleFilter).map((mod) => {
      const lessons = getProtectedLessons().filter((l) => l.moduleId === mod.id).filter((l) => {
        if (!q) return true;
        return (
          l.title.toLowerCase().includes(q) ||
          l.numberLabel.toLowerCase().includes(q) ||
          l.skill.toLowerCase().includes(q)
        );
      });
      return { mod, lessons };
    });
  }, [search, moduleFilter]);

  const masteredCount = Object.values(progressMap).filter((p) => p.mastered).length;
  const startedCount = Object.keys(progressMap).length;

  const removeBookmark = async (id?: number) => {
    if (id === undefined) return;
    await db.bookmarks.delete(id);
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  };

  const filteredCards = REVISION_CARDS.filter(
    (c) => cardCategory === 'all' || c.category === cardCategory
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
            Complete ICAP ECS Syllabus
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
            My Course — 6 Modules, 34 Lectures
          </h1>
          <p className="text-sm text-[#A7A29A] mt-1 tabular-nums">
            {masteredCount} of 34 lectures mastered · {startedCount} started
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'curriculum' as CourseTab, label: 'All 34 Lectures', icon: BookOpen },
            { id: 'flashcards' as CourseTab, label: 'Revision Cards', icon: Layers },
            { id: 'bookmarks' as CourseTab, label: `Bookmarks (${bookmarks.length})`, icon: Bookmark },
            { id: 'official-guide' as CourseTab, label: 'Official ECS Guide', icon: FileText },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D6B15A] text-[#090A0D] border-[#D6B15A] font-semibold'
                    : 'bg-[#18191C] text-[#A7A29A] border-[#303034] hover:text-[#F2EBDD]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: FULL 34-LECTURE CURRICULUM */}
      {tab === 'curriculum' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#A7A29A] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter lectures by title, skill, or lesson number..."
                className="w-full bg-[#18191C] border border-[#303034] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none focus:border-[#D6B15A]"
              />
            </div>
            <select
              aria-label="Filter by module"
              value={moduleFilter}
              onChange={(e) =>
                setModuleFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="bg-[#18191C] border border-[#303034] rounded-xl px-4 py-2.5 text-sm text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
            >
              <option value="all">All 6 Modules</option>
              {MODULES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-8">
            {filteredModules.map(({ mod, lessons }) => {
              if (lessons.length === 0) return null;
              const modMastered = lessons.filter((l) => progressMap[l.id]?.mastered).length;
              return (
                <section key={mod.id} className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#303034]">
                    <div>
                      <h2 className="font-display text-xl text-[#E8D19A]">{mod.title}</h2>
                      <p className="text-xs text-[#A7A29A]">{mod.subtitle}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {mod.id === 3 && onOpenVocabulary && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenVocabulary({ tab: 'browse' })}
                            className="px-3 py-1.5 rounded-lg bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] transition-colors cursor-pointer"
                          >
                            Open {getProtectedVocabulary().length.toLocaleString()}-Word Library
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenVocabulary({ tab: 'practice', practiceFormat: 'mixed-ecs' })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#D6B15A]/50 text-[#E8D19A] text-xs font-medium hover:border-[#D6B15A] transition-colors cursor-pointer"
                          >
                            Practise 10 Formats
                          </button>
                        </>
                      )}
                      <span className="text-xs font-mono text-[#A7A29A] tabular-nums">
                        {modMastered}/{lessons.length} mastered
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {lessons.map((lesson) => {
                      const rec = progressMap[lesson.id];
                      const isMastered = rec?.mastered;
                      const isInProgress = Boolean(rec && !isMastered);
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => onOpenLesson(lesson.id)}
                          className="text-left bg-[#18191C] border border-[#303034] hover:border-[#A98238] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-mono text-[#D6B15A]">
                                {lesson.numberLabel}
                              </span>
                              {isMastered ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#43A779]">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Mastered ({rec.bestQuizScore}%)
                                </span>
                              ) : isInProgress ? (
                                <span className="text-xs text-[#E8D19A] font-medium tabular-nums">
                                  In Progress · Best {rec?.bestQuizScore ?? 0}%
                                </span>
                              ) : (
                                <span className="text-xs text-[#A7A29A]">{lesson.level}</span>
                              )}
                            </div>
                            <h3 className="text-sm sm:text-base font-semibold text-[#F2EBDD] leading-snug">
                              {lesson.title}
                            </h3>
                            <p className="text-xs text-[#A7A29A] line-clamp-2 leading-relaxed">
                              {lesson.objectives[0]}
                            </p>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-[#303034]/60 text-[11px] text-[#A7A29A]">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3 h-3" />
                              ~{lesson.estimatedMinutes} min
                            </span>
                            <span className="uppercase tracking-wider">{lesson.skill}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: REVISION FLASHCARDS */}
      {tab === 'flashcards' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {['all', 'grammar', 'collocations', 'vocabulary', 'connectors', 'emails', 'errors'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCardCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs capitalize border cursor-pointer ${
                  cardCategory === cat
                    ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                    : 'bg-[#18191C] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {onOpenVocabulary && (
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
                  Spaced Vocabulary Revision
                </p>
                <p className="text-sm text-[#F2EBDD] font-medium mt-0.5">
                  Practise {getProtectedVocabulary().length.toLocaleString()} ICAP ECS vocabulary entries with British IPA, collocations, and 10 exam drill formats.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenVocabulary({ tab: 'practice', practicePool: 'due' })}
                  className="px-3.5 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold hover:bg-[#E8D19A] cursor-pointer"
                >
                  Open Spaced Revision
                </button>
                <button
                  type="button"
                  onClick={() => onOpenVocabulary({ tab: 'browse' })}
                  className="px-3.5 py-2 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-xs text-[#F2EBDD] cursor-pointer"
                >
                  Browse Full Library
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCards.map((card) => {
              const flipped = flippedCardId === card.id;
              return (
                <div
                  key={card.id}
                  onClick={() => setFlippedCardId(flipped ? null : card.id)}
                  className="bg-[#18191C] border border-[#303034] hover:border-[#A98238] rounded-2xl p-5 space-y-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono uppercase text-[#D6B15A]">{card.category}</span>
                    <span className="inline-flex items-center gap-1 text-[#A7A29A]">
                      <RotateCw className="w-3 h-3" />
                      {flipped ? 'Hide answer' : 'Tap to reveal'}
                    </span>
                  </div>
                  <h3 className="font-display text-lg text-[#F2EBDD]">{card.front}</h3>
                  {flipped ? (
                    <div className="space-y-2 pt-2 border-t border-[#303034]">
                      <p className="text-sm text-[#F2EBDD] leading-relaxed">{card.back}</p>
                      <p className="text-xs text-[#E8D19A] bg-[#111214] border border-[#303034] rounded-lg p-3">
                        Example: {card.example}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenLesson(card.lessonId);
                        }}
                        className="text-xs text-[#D6B15A] hover:underline cursor-pointer"
                      >
                        Open Lesson {String(card.lessonId).padStart(2, '0')} →
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#A7A29A]">
                      Recall the exact rule and an example sentence, then click to verify.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: BOOKMARKS */}
      {tab === 'bookmarks' && (
        <div className="space-y-3">
          {bookmarks.length === 0 ? (
            <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-8 text-center space-y-2">
              <Bookmark className="w-6 h-6 text-[#D6B15A] mx-auto" />
              <p className="text-sm font-medium text-[#F2EBDD]">No bookmarks saved yet</p>
              <p className="text-xs text-[#A7A29A]">
                Click the Bookmark button inside any lecture to pin tricky grammar rules or email guides here.
              </p>
            </div>
          ) : (
            bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="bg-[#18191C] border border-[#303034] rounded-xl p-4 flex items-center justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => onOpenLesson(bm.lessonId)}
                  className="text-left flex-1 cursor-pointer"
                >
                  <p className="text-xs font-mono text-[#D6B15A]">
                    Lesson {String(bm.lessonId).padStart(2, '0')} · {bm.sectionTitle}
                  </p>
                  <p className="text-sm font-semibold text-[#F2EBDD] mt-0.5">{bm.title}</p>
                </button>
                <button
                  type="button"
                  onClick={() => removeBookmark(bm.id)}
                  aria-label="Remove bookmark"
                  className="p-2 rounded-lg text-[#A7A29A] hover:text-[#CF6666] hover:bg-[#202124] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: OFFICIAL ICAP ECS GUIDE */}
      {tab === 'official-guide' && (
        <div className="space-y-5">
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <span className="inline-block text-[11px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#43A779]/15 border border-[#43A779]/40 text-[#43A779]">
                  Official Specification
                </span>
                <h2 className="font-display text-2xl text-[#E8D19A]">
                  Official ICAP ECS Exam Specification (110 Minutes)
                </h2>
              </div>
              <span className="text-xs font-mono text-[#A7A29A]">
                Verified {OFFICIAL_ICAP_ECS_GUIDE.lastVerifiedDate} · ICAP FAQ: {OFFICIAL_ICAP_ECS_GUIDE.faqDate}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {OFFICIAL_ICAP_ECS_GUIDE.components.map((c) => (
                <div key={c.name} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#F2EBDD]">{c.name}</h3>
                    <span className="text-xs font-mono text-[#D6B15A] tabular-nums">{c.minutes} min</span>
                  </div>
                  <p className="text-xs text-[#F2EBDD] leading-relaxed">{c.tasks}</p>
                  <p className="text-xs text-[#A7A29A] leading-relaxed">{c.purpose}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl text-[#F2EBDD]">Official Passing Routes</h3>
              <span className="text-[11px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#43A779]/15 border border-[#43A779]/40 text-[#43A779]">
                ICAP FAQ Verified
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {OFFICIAL_ICAP_ECS_GUIDE.passingRoutes.map((route) => (
                <div key={route.title} className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1.5">
                  <p className="text-sm font-semibold text-[#E8D19A]">{route.title}</p>
                  <p className="text-xs text-[#A7A29A] leading-relaxed">{route.detail}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-[#F2EBDD] bg-[#111214] border border-[#303034] rounded-xl p-4 leading-relaxed">
              {OFFICIAL_ICAP_ECS_GUIDE.reportNote}
            </p>
          </div>

          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl text-[#F2EBDD]">
                Engi Premium Pacing &amp; Study Recommendations
              </h3>
              <span className="text-[11px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#D6B15A]/15 border border-[#D6B15A]/40 text-[#D6B15A]">
                Engi Study Tips
              </span>
            </div>
            <p className="text-xs text-[#A7A29A] leading-relaxed">
              These practical pacing targets and self-check scales are Engi Premium study strategies—they complement, rather than replace, official ICAP and British Council rules.
            </p>
            <ul className="space-y-2 text-xs text-[#F2EBDD] bg-[#111214] border border-[#303034] rounded-xl p-4 list-disc pl-6">
              {OFFICIAL_ICAP_ECS_GUIDE.engiPacingTips.map((tip) => (
                <li key={tip} className="leading-relaxed">{tip}</li>
              ))}
            </ul>
          </div>

          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-xl text-[#E8D19A]">
              Verified Official ICAP &amp; British Council Sources
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {OFFICIAL_ICAP_ECS_GUIDE.officialLinks.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#111214] border border-[#303034] hover:border-[#D6B15A] rounded-xl p-3.5 flex items-start justify-between gap-3 transition-colors"
                >
                  <div className="space-y-0.5 min-w-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#D6B15A] block">
                      {link.organisation} · {link.category}
                    </span>
                    <span className="text-xs font-medium text-[#F2EBDD] block leading-snug">
                      {link.title}
                    </span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-[#D6B15A] shrink-0 mt-1" aria-hidden="true" />
                </a>
              ))}
            </div>
            <p className="text-xs text-[#A7A29A] leading-relaxed pt-1 border-t border-[#303034]">
              {OFFICIAL_ICAP_ECS_GUIDE.disclaimer}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
