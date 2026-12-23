import { REVISION_CARDS } from '../content/modules';
import type { KnowledgeBaseArticle, KnowledgeBaseCategory, Lesson, RevisionCard } from '../types';
import { KB_CATEGORIES } from '../utils/contentMeta';
import { getProtectedKnowledgeBaseArticles, getProtectedLessons } from './protectedContentStore';

export interface KnowledgeSearchResult {
  type: 'article' | 'lesson' | 'revision';
  id: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  score: number;
  article?: KnowledgeBaseArticle;
  lesson?: Lesson;
  revisionCard?: RevisionCard;
}

export const POPULAR_KB_ARTICLE_IDS: string[] = [
  'kb-exam-passing-routes-reports',
  'kb-email-part4-formal',
  'kb-grammar-tenses-perfect',
  'kb-mistakes-top-icap-traps',
  'kb-reading-part3-part4',
  'kb-vocab-collocations-pairs',
];

export const KB_SEARCH_SUGGESTIONS: string[] = [
  'B2 passing route',
  'formal email',
  'despite of',
  'present perfect',
  'comma splice',
  'make vs do',
  'reading part 4',
  'indirect questions',
];

function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .trim()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
}

function scoreField(text: string, queryLower: string, tokens: string[], weight: number): number {
  if (!text) return 0;
  const lower = text.toLowerCase();
  let score = 0;
  if (lower === queryLower) score += weight * 3;
  else if (lower.includes(queryLower)) score += weight * 1.8;

  for (const tok of tokens) {
    if (lower.includes(tok)) score += weight * 0.55;
  }
  return score;
}

export function getKnowledgeBaseCategoryLabel(category: KnowledgeBaseCategory): string {
  return KB_CATEGORIES.find((c) => c.id === category)?.label ?? category;
}

export function getKnowledgeBaseArticleById(id: string): KnowledgeBaseArticle | undefined {
  return getProtectedKnowledgeBaseArticles().find((a) => a.id === id);
}

export function getPopularKnowledgeBaseArticles(): KnowledgeBaseArticle[] {
  return POPULAR_KB_ARTICLE_IDS.map((id) => getKnowledgeBaseArticleById(id)).filter(
    (a): a is KnowledgeBaseArticle => Boolean(a)
  );
}

export function searchKnowledgeBase(
  rawQuery: string,
  categoryFilter: KnowledgeBaseCategory | 'all' = 'all'
): KnowledgeSearchResult[] {
  const queryLower = rawQuery.trim().toLowerCase();
  const tokens = tokenize(rawQuery);
  const allArticles = getProtectedKnowledgeBaseArticles();

  const filteredArticles =
    categoryFilter === 'all'
      ? allArticles
      : allArticles.filter((a) => a.category === categoryFilter);

  if (!queryLower) {
    return filteredArticles.map((article) => ({
      type: 'article' as const,
      id: article.id,
      title: article.title,
      subtitle: article.summary,
      categoryLabel: getKnowledgeBaseCategoryLabel(article.category),
      score: 1,
      article,
    }));
  }

  const results: KnowledgeSearchResult[] = [];

  for (const article of filteredArticles) {
    const score =
      scoreField(article.title, queryLower, tokens, 12) +
      scoreField(article.tags.join(' '), queryLower, tokens, 9) +
      scoreField(article.summary, queryLower, tokens, 6) +
      scoreField(article.explanation, queryLower, tokens, 4) +
      scoreField(article.keyRules.join(' '), queryLower, tokens, 4) +
      scoreField(article.examTraps.join(' '), queryLower, tokens, 3);

    if (score > 0) {
      results.push({
        type: 'article',
        id: article.id,
        title: article.title,
        subtitle: article.summary,
        categoryLabel: getKnowledgeBaseCategoryLabel(article.category),
        score,
        article,
      });
    }
  }

  // Also search the 34 curriculum lessons when viewing all or matching skill category
  for (const lesson of getProtectedLessons()) {
    if (categoryFilter !== 'all') {
      const catMatch =
        (categoryFilter === 'grammar' && lesson.skill === 'grammar') ||
        (categoryFilter === 'vocabulary' && lesson.skill === 'vocabulary') ||
        (categoryFilter === 'reading' && lesson.skill === 'reading') ||
        ((categoryFilter === 'writing' || categoryFilter === 'email-writing') &&
          lesson.skill === 'writing') ||
        (categoryFilter === 'exam-preparation' &&
          (lesson.skill === 'foundation' || lesson.skill === 'readiness')) ||
        (categoryFilter === 'common-mistakes' && lesson.id === 33);
      if (!catMatch) continue;
    }

    const conceptText = lesson.concepts.map((c) => `${c.heading} ${c.explanation}`).join(' ');
    const mistakeText = lesson.commonMistakes.map((m) => `${m.incorrect} ${m.correct} ${m.why}`).join(' ');
    const score =
      scoreField(lesson.title, queryLower, tokens, 10) +
      scoreField(lesson.objectives.join(' '), queryLower, tokens, 6) +
      scoreField(lesson.beginnerIntro, queryLower, tokens, 4) +
      scoreField(conceptText, queryLower, tokens, 3) +
      scoreField(mistakeText, queryLower, tokens, 2);

    if (score > 4) {
      results.push({
        type: 'lesson',
        id: `lesson-${lesson.id}`,
        title: `${lesson.numberLabel} — ${lesson.title}`,
        subtitle: lesson.objectives[0] || lesson.beginnerIntro.slice(0, 140),
        categoryLabel: `${lesson.level} Lesson`,
        score,
        lesson,
      });
    }
  }

  // Include matching revision cards when viewing all categories
  if (categoryFilter === 'all') {
    for (const card of REVISION_CARDS) {
      const score =
        scoreField(card.front, queryLower, tokens, 9) +
        scoreField(card.back, queryLower, tokens, 5) +
        scoreField(card.example, queryLower, tokens, 3);
      if (score > 4) {
        results.push({
          type: 'revision',
          id: card.id,
          title: card.front,
          subtitle: card.back,
          categoryLabel: 'Quick Rule Card',
          score,
          revisionCard: card,
        });
      }
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
