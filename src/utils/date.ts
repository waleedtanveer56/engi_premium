/**
 * Local calendar-date utilities (YYYY-MM-DD in the student's device timezone).
 * Prevents UTC midnight rollovers (e.g. PKT UTC+5 after 7:00 PM or before 5:00 AM UTC)
 * from miscounting study streaks, daily challenge logs, or backup filenames.
 */

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftLocalDateKey(daysOffset: number, baseDate: Date = new Date()): string {
  const shifted = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + daysOffset,
    12,
    0,
    0,
    0
  );
  return getLocalDateKey(shifted);
}

export function parseDateKeyToEpochDay(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim().slice(0, 10));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utcMs = Date.UTC(year, month - 1, day);
  return Math.floor(utcMs / 86400000);
}

export function diffCalendarDays(fromDateKey: string, toDateKey: string): number | null {
  const fromDay = parseDateKeyToEpochDay(fromDateKey);
  const toDay = parseDateKeyToEpochDay(toDateKey);
  if (fromDay === null || toDay === null) return null;
  return toDay - fromDay;
}
