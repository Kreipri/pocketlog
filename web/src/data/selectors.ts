import type { DataStore } from './store';
import type { CatKey, Notice, Post, ReminderSettings } from './types';
import { allowanceCentsOf, weekdayIndex } from '../lib/allowance';
import { addDays, dayKey, daysInMonth, monthKey, money } from '../lib/format';


export const myPosts = (s: DataStore) => s.posts().filter(p => p.userId === 'me');
export const todayKey = (s: DataStore) => dayKey(s.now());

export interface AllowanceSnapshot {
  todaySpent: number;
  todayAllowance: number;
  weekSpent: number;
  weekAllowance: number;
  monthSpent: number;
  monthAllowance: number;
}

/** Own logs only, private amounts included. The week allowance is the seven weekdays added up. */
export function allowanceSnapshot(s: DataStore): AllowanceSnapshot {
  const today = todayKey(s);
  const days = allowanceCentsOf(s.settings().allowanceCents);
  const index = weekdayIndex(today);
  const start = addDays(today, -index);
  const end = addDays(start, 6);
  const mk = monthKey(today);
  let todaySpent = 0, weekSpent = 0, monthSpent = 0;
  for (const p of myPosts(s)) {
    if (p.date === today) todaySpent += p.cents;
    if (p.date >= start && p.date <= end) weekSpent += p.cents;
    if (monthKey(p.date) === mk) monthSpent += p.cents;
  }
  const budget = s.settings().budgetCents;
  return {
    todaySpent,
    todayAllowance: days[index] ?? 0,
    weekSpent,
    weekAllowance: days.reduce((sum, n) => sum + n, 0),
    monthSpent,
    monthAllowance: typeof budget === 'number' && budget > 0 ? budget : 0,
  };
}

export interface MonthStats {
  mk: string; days: number; byDay: number[]; total: number; byCat: Record<CatKey, number>; count: number; elapsed: number; isCurrent: boolean; isFuture: boolean;
}
export function monthStats(s: DataStore, mk: string): MonthStats {
  const today = todayKey(s), tmk = monthKey(today);
  const days = daysInMonth(mk);
  const byDay = Array<number>(days).fill(0);
  const byCat: Record<CatKey, number> = { food: 0, cafe: 0, groc: 0, trans: 0, treat: 0 };
  let total = 0, count = 0;
  for (const p of myPosts(s)) {
    if (monthKey(p.date) !== mk) continue;
    byDay[Number(p.date.slice(8)) - 1] += p.cents; byCat[p.category] += p.cents; total += p.cents; count++;
  }
  const isCurrent = mk === tmk;
  return { mk, days, byDay, total, byCat, count, isCurrent, isFuture: mk > tmk, elapsed: isCurrent ? Number(today.slice(8)) : mk < tmk ? days : 0 };
}

export interface Streak { count: number; saved: Set<string>; savers: number; loggedToday: boolean }
/** Forgiving streak: a missed day is covered by a "streak saver". You start with one and earn another every 7 logged days (max 2). */
export function streak(s: DataStore): Streak {
  const mine = myPosts(s);
  const logged = new Set(mine.map(p => p.date));
  const today = todayKey(s);
  const dates = [...logged].sort();
  const saved = new Set<string>();
  if (!dates.length) return { count: 0, saved, savers: 1, loggedToday: false };
  let count = 0, savers = 1, loggedRun = 0, savedInRun: string[] = [];
  for (let d = dates[0]; d <= today; d = addDays(d, 1)) {
    if (logged.has(d)) {
      count++; loggedRun++;
      if (loggedRun % 7 === 0) savers = Math.min(2, savers + 1);
    } else if (d === today) { /* the day isn't over yet */ }
    else if (savers > 0) { savers--; savedInRun.push(d); count++; }
    else { count = 0; savers = 1; loggedRun = 0; savedInRun = []; }
  }
  savedInRun.forEach(d => saved.add(d));
  return { count, saved, savers, loggedToday: logged.has(today) };
}

export function pointsFor(p: Post) {
  const onTime = dayKey(new Date(p.loggedAt)) === p.date;
  return 10 + (p.photo ? 5 : 0) + (onTime ? 5 : 0);
}
export const totalPoints = (s: DataStore) => myPosts(s).reduce((a, p) => a + pointsFor(p), 0);

type Meal = 'breakfast' | 'lunch' | 'shopping' | 'dinner';
/** Median log time (minutes since midnight) per habit, from your own on-time logs. */
export function learnedTimes(s: DataStore): Partial<Record<Meal, string>> {
  const buckets: Record<Meal, number[]> = { breakfast: [], lunch: [], shopping: [], dinner: [] };
  for (const p of myPosts(s)) {
    const d = new Date(p.loggedAt);
    if (dayKey(d) !== p.date) continue;
    const m = d.getHours() * 60 + d.getMinutes();
    if (p.category === 'cafe' && m < 11 * 60) buckets.breakfast.push(m);
    else if (p.category === 'food' && m >= 11 * 60 && m < 15 * 60) buckets.lunch.push(m);
    else if (p.category === 'groc') buckets.shopping.push(m);
    else if (p.category === 'food' && m >= 17 * 60) buckets.dinner.push(m);
  }
  const out: Partial<Record<Meal, string>> = {};
  (Object.keys(buckets) as Meal[]).forEach(k => {
    const a = buckets[k].sort((x, y) => x - y);
    if (a.length < 3) return;
    const med = a[Math.floor(a.length / 2)];
    const r = Math.max(0, Math.round(med / 5) * 5 - 5); // remind a few minutes before you usually log
    out[k] = `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`;
  });
  return out;
}
export function reminderTimes(s: DataStore): ReminderSettings {
  const r = s.settings().reminders;
  if (!r.useLearned) return r;
  return { ...r, ...learnedTimes(s) };
}

export const REMINDER_TEXT: Record<'breakfast' | 'lunch' | 'shopping' | 'dinner' | 'wrap', { label: string; emoji: string }> = {
  breakfast: { label: 'Morning coffee / breakfast', emoji: '☕' },
  lunch: { label: 'Lunch break', emoji: '🍙' },
  shopping: { label: 'Shopping time', emoji: '🛒' },
  dinner: { label: 'Dinner', emoji: '🍜' },
  wrap: { label: 'Evening wrap-up', emoji: '🌙' },
};

export function reminderMessage(s: DataStore, key: keyof typeof REMINDER_TEXT): string {
  if (key === 'breakfast') return 'Good morning! Coffee or breakfast to log? ☕';
  if (key === 'lunch') return 'Lunch break! Anything to log? 🍙';
  if (key === 'shopping') return 'Heading to the shops? Snap it when you’re done 🛒';
  if (key === 'dinner') return 'Dinner time! Anything to log? 🍜';
  const today = myPosts(s).filter(p => p.date === todayKey(s));
  if (!today.length) return 'Anything today? Even a quick note counts ✿';
  return `Today: ${money(today.reduce((a, p) => a + p.cents, 0))} across ${today.length} receipt${today.length > 1 ? 's' : ''}. Anything else today?`;
}

/** The in-app notification inbox: friendly summaries built from your data. */
export function notices(s: DataStore): Notice[] {
  const out: Notice[] = [];
  const now = s.now(), today = todayKey(s);
  const mine = myPosts(s);
  for (const p of mine.slice(0, 12)) {
    for (const r of p.reactions) if (r.userId !== 'me') out.push({ id: `r-${p.id}-${r.userId}-${r.sticker}`, at: r.at, emoji: '✿', postId: p.id, text: `${s.userName(r.userId)} stuck a “${s.stickerName(r.sticker)}” on your ${p.item.toLowerCase()}` });
    for (const c of p.comments) if (c.userId !== 'me') out.push({ id: c.id, at: c.at, emoji: '💬', postId: p.id, text: `${s.userName(c.userId)} commented on your ${p.item.toLowerCase()}` });
  }
  const sk = streak(s);
  if (sk.count >= 3) out.push({ id: 'streak', at: now.toISOString(), emoji: '🔥', text: `${sk.count}-day streak, keep it going` });
  const ms = monthStats(s, monthKey(today));
  const budget = s.settings().budgetCents;
  const perDay = budget / ms.days;
  const todaySpent = ms.byDay[Number(today.slice(8)) - 1];
  if (todaySpent && todaySpent < perDay) out.push({ id: 'under', at: new Date(now.getTime() - 60000).toISOString(), emoji: '✿', text: `You’re ${money(Math.round(perDay - todaySpent))} under today’s budget. Nice ✿` });
  out.sort((a, b) => +new Date(b.at) - +new Date(a.at));
  return out.slice(0, 20);
}
