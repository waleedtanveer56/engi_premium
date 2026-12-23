import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Info,
  Library,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getProtectedLessons } from '../services/protectedContentStore';
import { KB_CATEGORIES } from '../utils/contentMeta';
import {
  getKnowledgeBaseArticleById,
  getKnowledgeBaseCategoryLabel,
  getPopularKnowledgeBaseArticles,
  KB_SEARCH_SUGGESTIONS,
  searchKnowledgeBase,
} from '../services/knowledgeBaseService';
import { getRecentKnowledgeBaseIds, recordRecentKnowledgeBaseId } from '../storage/preferences';
import type { KnowledgeBaseArticle, KnowledgeBaseCategory } from '../types';

interface Props {
  initialQuery?: string;
  initialArticleId?: string;
  onOpenLesson: (lessonId: number) => void;
  onStartPractice: (mode: 'grammar' | 'vocabulary' | 'collocations' | 'reading') => void;
  onOpenWritingWorkshop: () => void;
}

export function KnowledgeBasePage({
  initialQuery = '',
  initialArticleId,
  onOpenLesson,
  onStartPractice,
  onOpenWritingWorkshop,
}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<KnowledgeBaseCategory | 'all'>('all');
  const [activeArticleId, setActiveArticleId] = useState<string | null>(initialArticleId ?? null);
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentKnowledgeBaseIds());

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      setActiveArticleId(null);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (initialArticleId) {
      setActiveArticleId(initialArticleId);
      setRecentIds(recordRecentKnowledgeBaseId(initialArticleId));
    }
  }, [initialArticleId]);

  const activeArticle: KnowledgeBaseArticle | undefined = useMemo(
    () => (activeArticleId ? getKnowledgeBaseArticleById(activeArticleId) : undefined),
    [activeArticleId]
  );

  const searchResults = useMemo(
    () => searchKnowledgeBase(query, selectedCategory),
    [query, selectedCategory]
  );

  const popularArticles = useMemo(() => getPopularKnowledgeBaseArticles(), []);
  const recentArticles = useMemo(
    () =>
      recentIds
        .map((id) => getKnowledgeBaseArticleById(id))
        .filter((a): a is KnowledgeBaseArticle => Boolean(a))
        .slice(0, 4),
    [recentIds]
  );

  const openArticle = (articleId: string) => {
    setActiveArticleId(articleId);
    setRecentIds(recordRecentKnowledgeBaseId(articleId));
  };

  const handlePracticeClick = (
    mode: 'grammar' | 'vocabulary' | 'collocations' | 'reading' | 'writing'
  ) => {
    if (mode === 'writing') {
      onOpenWritingWorkshop();
    } else {
      onStartPractice(mode);
    }
  };

  if (activeArticle) {
    const relatedLessons = activeArticle.relatedLessonIds
      .map((id) => getProtectedLessons().find((l) => l.id === id))
      .filter((l): l is NonNullable<typeof l> => Boolean(l));

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveArticleId(null)}
            className="inline-flex items-center gap-2 text-xs text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Knowledge Base
          </button>

          <span className="text-xs font-mono text-[#D6B15A]">
            {getKnowledgeBaseCategoryLabel(activeArticle.category)} · {activeArticle.difficulty}
          </span>
        </div>

        <article className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-3 pb-5 border-b border-[#303034]">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F2EBDD]">
              {activeArticle.title}
            </h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">{activeArticle.summary}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeArticle.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#111214] border border-[#303034] text-[11px] font-mono text-[#A7A29A]"
                >
                  <Tag className="w-2.5 h-2.5 text-[#D6B15A]" />
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-[#E8D19A] uppercase tracking-wider font-mono">
              Detailed Explanation
            </h2>
            <p className="text-sm text-[#F2EBDD] leading-relaxed">{activeArticle.explanation}</p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[#E8D19A] uppercase tracking-wider font-mono">
              Key Rules &amp; Patterns
            </h2>
            <ul className="space-y-2">
              {activeArticle.keyRules.map((rule, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 bg-[#111214] border border-[#303034] rounded-xl p-3 text-sm text-[#F2EBDD]"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#43A779] shrink-0 mt-0.5" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-[#E8D19A] uppercase tracking-wider font-mono">
              Worked Examples &amp; Contrasts
            </h2>
            <div className="grid grid-cols-1 gap-3">
              {activeArticle.examples.map((ex, idx) => (
                <div
                  key={idx}
                  className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-1.5 text-sm"
                >
                  {ex.label && (
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#D6B15A]">
                      {ex.label}
                    </span>
                  )}
                  {ex.incorrect && (
                    <p className="text-[#C9534F] line-through text-xs sm:text-sm">
                      Incorrect: {ex.incorrect}
                    </p>
                  )}
                  <p className="text-[#43A779] font-medium">Correct: {ex.correct}</p>
                  <p className="text-xs text-[#A7A29A]">{ex.note}</p>
                </div>
              ))}
            </div>
          </section>

          {activeArticle.examTraps.length > 0 && (
            <section className="bg-[#111214] border border-[#D69B44]/40 rounded-xl p-4 space-y-2">
              <h2 className="text-xs font-mono uppercase tracking-wider text-[#D69B44] inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Common Exam Traps
              </h2>
              <ul className="space-y-1 text-xs sm:text-sm text-[#F2EBDD]">
                {activeArticle.examTraps.map((trap, idx) => (
                  <li key={idx}>• {trap}</li>
                ))}
              </ul>
            </section>
          )}

          {activeArticle.contentGapNote && (
            <section className="bg-[#111214] border border-[#303034] rounded-xl p-4 flex items-start gap-2.5 text-xs text-[#A7A29A]">
              <Info className="w-4 h-4 text-[#D6B15A] shrink-0 mt-0.5" />
              <p>{activeArticle.contentGapNote}</p>
            </section>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[#303034]">
            <div className="space-y-2">
              <h3 className="text-xs font-mono uppercase tracking-wider text-[#A7A29A]">
                Related Course Lectures
              </h3>
              <div className="space-y-2">
                {relatedLessons.map((lesson) => (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => onOpenLesson(lesson.id)}
                    className="w-full text-left bg-[#111214] border border-[#303034] hover:border-[#D6B15A] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-mono text-[#D6B15A] block">
                        {lesson.numberLabel}
                      </span>
                      <span className="text-xs font-medium text-[#F2EBDD] truncate block">
                        {lesson.title}
                      </span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#A7A29A] shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-mono uppercase tracking-wider text-[#A7A29A]">
                Related Practice Modes
              </h3>
              <div className="flex flex-wrap gap-2">
                {activeArticle.relatedPracticeModes.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handlePracticeClick(mode)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] transition-colors cursor-pointer capitalize whitespace-nowrap"
                  >
                    <Dumbbell className="w-3.5 h-3.5" />
                    Practise {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="pb-5 border-b border-[#303034] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
              Structured Offline Reference
            </p>
            <h1 className="font-display text-3xl font-semibold text-[#F2EBDD] mt-1">
              ICAP ECS Knowledge Base
            </h1>
            <p className="text-sm text-[#A7A29A] mt-1">
              Instant deterministic search across grammar rules, vocabulary patterns, reading tactics, email templates, exam rules, and all 34 course lectures.
            </p>
          </div>
          <div className="text-xs bg-[#18191C] border border-[#303034] rounded-xl px-4 py-2 text-[#A7A29A] shrink-0">
            Works 100% offline · Instant local index
          </div>
        </div>

        {/* Large Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#D6B15A] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search grammar rules, B2 passing marks, formal emails, collocations, or lecture topics..."
            aria-label="Search Knowledge Base"
            className="w-full bg-[#18191C] border border-[#303034] focus:border-[#D6B15A] rounded-2xl pl-11 pr-10 py-3.5 text-sm text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Search Suggestions */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[#A7A29A] mr-1">Try:</span>
          {KB_SEARCH_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setQuery(suggestion)}
              className="px-2.5 py-1 rounded-lg bg-[#111214] border border-[#303034] hover:border-[#D6B15A] text-[#E8D19A] cursor-pointer whitespace-nowrap"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>

      {/* Category Filter Bar (8 Required Categories + All) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[#202124] border-[#D6B15A] text-[#F2EBDD]'
              : 'bg-[#18191C] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
          }`}
        >
          <p className="text-xs font-semibold text-[#E8D19A]">All Categories</p>
          <p className="text-[11px] text-[#A7A29A] mt-0.5">Full repository</p>
        </button>

        {KB_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#202124] border-[#D6B15A] text-[#F2EBDD]'
                  : 'bg-[#18191C] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
              }`}
            >
              <p className="text-xs font-semibold text-[#F2EBDD] truncate">{cat.label}</p>
              <p className="text-[11px] text-[#A7A29A] mt-0.5 line-clamp-1">{cat.description}</p>
            </button>
          );
        })}
      </div>

      {/* Recently Viewed & Popular Topics (shown when not typing a search query) */}
      {!query.trim() && selectedCategory === 'all' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-3">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D6B15A] inline-flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              Popular Exam Topics
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {popularArticles.map((article) => (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => openArticle(article.id)}
                  className="text-left p-3 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] transition-colors cursor-pointer"
                >
                  <p className="text-[10px] font-mono uppercase text-[#D6B15A]">
                    {getKnowledgeBaseCategoryLabel(article.category)}
                  </p>
                  <p className="text-xs font-medium text-[#F2EBDD] mt-0.5 line-clamp-2">
                    {article.title}
                  </p>
                </button>
              ))}
            </div>
          </section>

          <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-5 space-y-3">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#E8D19A] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#D6B15A]" />
              Recently Viewed Topics
            </h2>
            {recentArticles.length > 0 ? (
              <div className="space-y-2">
                {recentArticles.map((article) => (
                  <button
                    key={article.id}
                    type="button"
                    onClick={() => openArticle(article.id)}
                    className="w-full text-left p-3 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#D6B15A] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-mono uppercase text-[#D6B15A]">
                        {getKnowledgeBaseCategoryLabel(article.category)}
                      </p>
                      <p className="text-xs font-medium text-[#F2EBDD] truncate">{article.title}</p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#A7A29A] shrink-0" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[#111214] border border-[#303034] text-xs text-[#A7A29A]">
                Open any Knowledge Base guide below to build your quick-access revision history.
              </div>
            )}
          </section>
        </div>
      )}

      {/* Search Results / Article Directory */}
      <section className="space-y-3">
        <div className="flex items-center justify-between text-xs text-[#A7A29A]">
          <span className="inline-flex items-center gap-1.5">
            <Library className="w-3.5 h-3.5 text-[#D6B15A]" />
            Showing <span className="text-[#F2EBDD] font-semibold tabular-nums">{searchResults.length}</span>{' '}
            {query.trim() ? `matches for "${query.trim()}"` : 'Knowledge Base guides'}
          </span>
          {selectedCategory !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className="text-[#D6B15A] hover:text-[#E8D19A] cursor-pointer"
            >
              Show all categories
            </button>
          )}
        </div>

        {searchResults.length === 0 ? (
          <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-[#F2EBDD] font-medium">
              No Knowledge Base guides or lectures matched "{query}".
            </p>
            <p className="text-xs text-[#A7A29A]">
              Try broader terms like "tenses", "email", "reading", "articles", or browse one of the 8 categories above.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedCategory('all');
              }}
              className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] text-xs font-semibold cursor-pointer"
            >
              Reset Search
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {searchResults.map((res) => {
              if (res.type === 'article' && res.article) {
                const art = res.article;
                return (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => openArticle(art.id)}
                    className="text-left bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] rounded-2xl p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#D6B15A]">{res.categoryLabel}</span>
                        <span className="text-[#A7A29A]">{art.difficulty}</span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-[#F2EBDD]">
                        {art.title}
                      </h3>
                      <p className="text-xs text-[#A7A29A] line-clamp-2">{art.summary}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#E8D19A] pt-2 border-t border-[#303034]">
                      <span>{art.keyRules.length} rules · {art.examples.length} examples</span>
                      <span className="inline-flex items-center gap-1">
                        Read guide <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              }

              if (res.type === 'lesson' && res.lesson) {
                const lesson = res.lesson;
                return (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => onOpenLesson(lesson.id)}
                    className="text-left bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] rounded-2xl p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#43A779]">{res.categoryLabel}</span>
                        <span className="text-[#A7A29A]">{lesson.estimatedMinutes} min</span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-[#F2EBDD]">
                        {res.title}
                      </h3>
                      <p className="text-xs text-[#A7A29A] line-clamp-2">{res.subtitle}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#E8D19A] pt-2 border-t border-[#303034]">
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="w-3.5 h-3.5 text-[#43A779]" /> Curriculum Lecture
                      </span>
                      <span className="inline-flex items-center gap-1">
                        Open lecture <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              }

              if (res.type === 'revision' && res.revisionCard) {
                const card = res.revisionCard;
                return (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => onOpenLesson(card.lessonId)}
                    className="text-left bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] rounded-2xl p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-mono text-[#D69B44]">{res.categoryLabel}</span>
                      <h3 className="font-display text-base font-semibold text-[#F2EBDD]">
                        {card.front}
                      </h3>
                      <p className="text-xs text-[#A7A29A] line-clamp-2">{card.back}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#E8D19A] pt-2 border-t border-[#303034]">
                      <span>Example: {card.example.slice(0, 48)}...</span>
                      <span className="inline-flex items-center gap-1">
                        Lesson {card.lessonId} <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              }

              return null;
            })}
          </div>
        )}
      </section>
    </div>
  );
}
