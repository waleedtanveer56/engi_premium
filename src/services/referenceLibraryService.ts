import {
  WRITING_REFERENCE_ITEMS,
  WRITING_SELF_CHECKLIST,
  type ReferenceItem,
} from '../content/reference-library/writingReferences';
import type { ReferenceCategory, WritingSelfChecklistItem } from '../types';

export function filterReferenceItems(
  query: string,
  category: ReferenceCategory | 'all' = 'all'
): ReferenceItem[] {
  const q = query.trim().toLowerCase();
  return WRITING_REFERENCE_ITEMS.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    const haystack = [
      item.title,
      item.subGroup,
      item.phraseOrTemplate,
      item.incorrectOrInformal || '',
      item.explanation,
      item.exampleUsage,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function getChecklistForPart(part: 1 | 2 | 3 | 4): WritingSelfChecklistItem[] {
  return WRITING_SELF_CHECKLIST[part];
}

export function computeChecklistCompletion(
  checkedMap: Record<string, boolean>,
  part: 1 | 2 | 3 | 4
): { completed: number; total: number; percent: number } {
  const items = getChecklistForPart(part);
  const total = items.length;
  if (total === 0) return { completed: 0, total: 0, percent: 0 };
  const completed = items.filter((item) => Boolean(checkedMap[item.id])).length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}
