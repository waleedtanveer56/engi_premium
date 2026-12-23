/**
 * Centralized, reusable MCQ option randomization utility.
 *
 * Core invariant:
 * - Source question arrays and `question.options` are NEVER mutated.
 * - Each presented question carries a stable `optionOrder` permutation mapping:
 *     displayedIndex -> originalIndex  (i.e. `originalIndex = optionOrder[displayedIndex]`)
 * - All selections, grading, Error Notebook logs, and saved attempts use ORIGINAL indices.
 * - All displayed letters (A, B, C, D...) and highlights use DISPLAYED positions derived from `optionOrder`.
 */

export interface MCQOptionSource {
  id: string;
  options: readonly string[];
  correctIndex: number;
}

export interface PresentedMCQ<T extends MCQOptionSource = MCQOptionSource> {
  question: T;
  optionOrder: number[];
}

export interface DisplayedOption {
  displayedIndex: number;
  originalIndex: number;
  letter: string;
  text: string;
}

export interface CreateOptionOrderOptions {
  rng?: () => number;
  previousOrder?: readonly number[];
  maxRetries?: number;
}

export const MCQ_OPTION_HISTORY_PREFIX = 'engi_mcq_option_order_history_v1';
const MAX_HISTORY_ENTRIES = 1500;

export function getOptionLetter(displayedIndex: number): string {
  if (!Number.isInteger(displayedIndex) || displayedIndex < 0) {
    return '?';
  }
  if (displayedIndex < 26) {
    return String.fromCharCode(65 + displayedIndex);
  }
  return String(displayedIndex + 1);
}

export function isValidOptionOrder(
  order: readonly number[] | undefined | null,
  optionCount: number
): order is number[] {
  if (!Array.isArray(order) || optionCount < 0 || order.length !== optionCount) {
    return false;
  }
  const seen = new Set<number>();
  for (const idx of order) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= optionCount || seen.has(idx)) {
      return false;
    }
    seen.add(idx);
  }
  return seen.size === optionCount;
}

export function ordersEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function fisherYatesIndices(count: number, rng: () => number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const raw = rng();
    const bounded = Number.isFinite(raw) ? Math.min(0.999999999999, Math.max(0, raw)) : 0;
    const j = Math.floor(bounded * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Generates an unbiased Fisher-Yates permutation of `[0 .. optionCount - 1]`.
 * When `previousOrder` is valid and `optionCount > 1`, avoids repeating the
 * immediately preceding permutation whenever an alternative exists.
 */
export function createOptionOrder(
  optionCount: number,
  options?: CreateOptionOrderOptions
): number[] {
  if (!Number.isInteger(optionCount) || optionCount <= 0) {
    return [];
  }
  if (optionCount === 1) {
    return [0];
  }

  const rng = options?.rng ?? Math.random;
  const previousOrder = options?.previousOrder;
  const shouldAvoidPrevious = isValidOptionOrder(previousOrder, optionCount);
  const maxRetries = Math.max(1, options?.maxRetries ?? 12);

  let candidate = fisherYatesIndices(optionCount, rng);
  if (!shouldAvoidPrevious) {
    return candidate;
  }

  let attempt = 1;
  while (ordersEqual(candidate, previousOrder) && attempt < maxRetries) {
    candidate = fisherYatesIndices(optionCount, rng);
    attempt += 1;
  }

  if (ordersEqual(candidate, previousOrder)) {
    // Rotate left by 1: guaranteed distinct because all permutation indices are unique
    candidate = [...candidate.slice(1), candidate[0]];
  }

  return candidate;
}

export function presentMCQ<T extends MCQOptionSource>(
  question: T,
  options?: CreateOptionOrderOptions
): PresentedMCQ<T> {
  const optionCount = Array.isArray(question.options) ? question.options.length : 0;
  return {
    question,
    optionOrder: createOptionOrder(optionCount, options),
  };
}

export function presentMCQSet<T extends MCQOptionSource>(
  questions: readonly T[],
  options?: {
    rng?: () => number;
    previousOrders?: Readonly<Record<string, readonly number[]>>;
  }
): PresentedMCQ<T>[] {
  return questions.map((question) =>
    presentMCQ(question, {
      rng: options?.rng,
      previousOrder: options?.previousOrders?.[question.id],
    })
  );
}

export function buildOptionOrderMap(
  questions: readonly MCQOptionSource[],
  options?: {
    rng?: () => number;
    previousOrders?: Readonly<Record<string, readonly number[]>>;
  }
): Record<string, number[]> {
  const map: Record<string, number[]> = {};
  for (const q of questions) {
    const count = Array.isArray(q.options) ? q.options.length : 0;
    map[q.id] = createOptionOrder(count, {
      rng: options?.rng,
      previousOrder: options?.previousOrders?.[q.id],
    });
  }
  return map;
}

/**
 * Preserves valid existing option orders (critical for active-session recovery),
 * and repairs any missing or invalid entries (critical for legacy saved sessions).
 */
export function ensureOptionOrders(
  questions: readonly MCQOptionSource[],
  existingOrders?: Readonly<Record<string, readonly number[]>> | null,
  options?: {
    rng?: () => number;
    previousOrders?: Readonly<Record<string, readonly number[]>>;
  }
): { optionOrders: Record<string, number[]>; repaired: boolean } {
  const next: Record<string, number[]> = {};
  let repaired = false;

  for (const q of questions) {
    const count = Array.isArray(q.options) ? q.options.length : 0;
    const candidate = existingOrders?.[q.id];
    if (isValidOptionOrder(candidate, count)) {
      next[q.id] = [...candidate];
    } else {
      next[q.id] = createOptionOrder(count, {
        rng: options?.rng,
        previousOrder: options?.previousOrders?.[q.id],
      });
      repaired = true;
    }
  }

  return { optionOrders: next, repaired };
}

export function getDisplayedOptions(
  question: MCQOptionSource,
  optionOrder?: readonly number[]
): DisplayedOption[] {
  const opts = Array.isArray(question.options) ? question.options : [];
  const effectiveOrder = isValidOptionOrder(optionOrder, opts.length)
    ? optionOrder
    : Array.from({ length: opts.length }, (_, i) => i);

  return effectiveOrder.map((originalIndex, displayedIndex) => ({
    displayedIndex,
    originalIndex,
    letter: getOptionLetter(displayedIndex),
    text: opts[originalIndex],
  }));
}

export function toOriginalOptionIndex(
  optionOrder: readonly number[] | undefined,
  displayedIndex: number,
  optionCount?: number
): number {
  const expectedCount = optionCount ?? optionOrder?.length ?? 0;
  if (
    isValidOptionOrder(optionOrder, expectedCount) &&
    Number.isInteger(displayedIndex) &&
    displayedIndex >= 0 &&
    displayedIndex < optionOrder.length
  ) {
    return optionOrder[displayedIndex];
  }
  return displayedIndex;
}

export function toDisplayedOptionIndex(
  optionOrder: readonly number[] | undefined,
  originalIndex: number,
  optionCount?: number
): number {
  const expectedCount = optionCount ?? optionOrder?.length ?? 0;
  if (isValidOptionOrder(optionOrder, expectedCount)) {
    return optionOrder.indexOf(originalIndex);
  }
  return Number.isInteger(originalIndex) && originalIndex >= 0 ? originalIndex : -1;
}

export function formatAnswerWithRandomizedLetter(
  question: MCQOptionSource,
  optionOrder: readonly number[] | undefined,
  originalIndex: number | undefined
): string {
  if (originalIndex === undefined || !Number.isInteger(originalIndex)) {
    return 'Unanswered';
  }
  const text = question.options[originalIndex];
  if (text === undefined) {
    return 'Unanswered';
  }
  const displayedIdx = toDisplayedOptionIndex(optionOrder, originalIndex, question.options.length);
  if (displayedIdx < 0) {
    return text;
  }
  return `${getOptionLetter(displayedIdx)}. ${text}`;
}

function getStorageKey(scope: string, uid?: string | null): string {
  const safeScope = scope.trim() || 'global';
  const safeUid = uid && uid.trim() ? `uid_${uid.trim()}` : 'anon';
  return `${MCQ_OPTION_HISTORY_PREFIX}:${safeUid}:${safeScope}`;
}

export function loadOptionOrderHistory(
  scope = 'global',
  uid?: string | null
): Record<string, number[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getStorageKey(scope, uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(v) && v.every((n) => Number.isInteger(n))) {
        out[k] = v as number[];
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveOptionOrderHistory(
  newOrders: Readonly<Record<string, readonly number[]>>,
  scope = 'global',
  uid?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadOptionOrderHistory(scope, uid);
    const merged: Record<string, number[]> = { ...existing };
    for (const [k, v] of Object.entries(newOrders)) {
      if (Array.isArray(v) && v.every((n) => Number.isInteger(n))) {
        merged[k] = [...v];
      }
    }
    const entries = Object.entries(merged);
    const pruned =
      entries.length > MAX_HISTORY_ENTRIES
        ? Object.fromEntries(entries.slice(entries.length - MAX_HISTORY_ENTRIES))
        : merged;
    window.localStorage.setItem(getStorageKey(scope, uid), JSON.stringify(pruned));
  } catch {
    // Ignore storage quota or private-browsing failures
  }
}
