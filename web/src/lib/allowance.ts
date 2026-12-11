import { parseDay } from './format';

/** Monday through Sunday. A blank day is stored as 0 cents. */
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

/** Seven cents amounts, Monday first. Anything missing or not a positive number is 0. */
export function allowanceCentsOf(raw: unknown): number[] {
  const src = Array.isArray(raw) ? raw : [];
  return WEEKDAYS.map((_, i) => {
    const n = src[i];
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return 0;
    return Math.min(1_000_000_000, Math.round(n));
  });
}

/** 0 is Monday and 6 is Sunday, for a YYYY-MM-DD key. */
export function weekdayIndex(dateKey: string): number {
  const dow = parseDay(dateKey).getDay();
  return dow === 0 ? 6 : dow - 1;
}
