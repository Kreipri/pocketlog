// Sample data: a few friends with realistic posts, plus ~7 weeks of "your" history so
// stats/calendar/history have something to show. Everything is generated relative to "now".
import type { CatKey, Comment, Deposit, Entry, Goal, Post, Reaction, User } from './types';
import type { StickerKey } from '../lib/stickers';
import { addDays, dayKey } from '../lib/format';

export const ME: User = { id: 'me', name: 'Bea', isMe: true };
export const FRIENDS: User[] = [
  { id: 'mika', name: 'Mika' }, { id: 'jo', name: 'Jo' }, { id: 'sam', name: 'Sam' },
  { id: 'lou', name: 'Lou' }, { id: 'rin', name: 'Rin' },
];

type R = [string, StickerKey, number?]; // user, sticker, minutes after post
type C = [string, string, number];       // user, text, minutes after post
interface FP { id: string; u: string; min: number; item: string; cat: CatKey; cents: number; photo?: string; cap?: string; priv?: boolean; r?: R[]; c?: C[] }

const FRIEND_POSTS: FP[] = [
  { id: 'f1', u: 'mika', min: 120, item: 'Poke bowl', cat: 'food', cents: 1240, photo: 'lunch', cap: 'treat yo self tuesday',
    r: [['lou', 'yum'], ['jo', 'yum'], ['sam', 'yum'], ['rin', 'yum'], ['jo', 'worth'], ['lou', 'worth']],
    c: [['lou', 'ok that looks unreal', 10], ['jo', 'where is this?? asking for tomorrow', 25], ['mika', 'the place by the station! go go go', 31]] },
  { id: 'f3', u: 'sam', min: 300, item: 'Train pass', cat: 'trans', cents: 2000, cap: 'commute era', r: [['mika', 'saved'], ['lou', 'saved']] },
  { id: 'f4', u: 'jo', min: 420, item: 'Market haul', cat: 'groc', cents: 3820, photo: 'groceries', r: [['mika', 'saved'], ['sam', 'saved'], ['rin', 'saved'], ['lou', 'love']], c: [['sam', 'those peaches 😍', 40]] },
  { id: 'f5', u: 'lou', min: 640, item: 'Mochi box', cat: 'treat', cents: 900, cap: 'for science', r: [['rin', 'yum'], ['mika', 'same']] },
  { id: 'f6', u: 'rin', min: 1500, item: 'Matcha latte', cat: 'cafe', cents: 620, photo: 'coffee', cap: 'new spot!!', priv: true, r: [['lou', 'love'], ['jo', 'love']], c: [['lou', 'you said you would stop at 3 a week', 55]] },
  { id: 'f7', u: 'mika', min: 1700, item: 'Weekly groceries', cat: 'groc', cents: 4150, photo: 'groceries', r: [['sam', 'worth']] },
  { id: 'f8', u: 'jo', min: 1860, item: 'Ramen', cat: 'food', cents: 1490, photo: 'lunch', cap: 'it was raining so it counts as self care', r: [['mika', 'yum'], ['rin', 'yum'], ['lou', 'same']], c: [['mika', 'valid', 12]] },
  { id: 'f9', u: 'sam', min: 1990, item: 'Bus fare', cat: 'trans', cents: 280, r: [['jo', 'same']] },
  { id: 'f10', u: 'lou', min: 2900, item: 'Flat white', cat: 'cafe', cents: 450, photo: 'coffee', cap: 'monday fuel', r: [['rin', 'same'], ['sam', 'same'], ['mika', 'love']] },
  { id: 'f11', u: 'rin', min: 3100, item: 'Boba', cat: 'treat', cents: 640, cap: 'extra pearls', r: [['mika', 'yum'], ['lou', 'oops']] },
  { id: 'f12', u: 'mika', min: 4300, item: 'Dumplings', cat: 'food', cents: 1020, photo: 'lunch', cap: 'sunday ritual', r: [['jo', 'yum'], ['lou', 'yum'], ['sam', 'love']] },
  { id: 'f13', u: 'sam', min: 4600, item: 'Bookshop find', cat: 'treat', cents: 1400, photo: 'groceries', cap: 'not a grocery, it is a book', r: [['rin', 'worth'], ['jo', 'worth']] },
];

const MY_FEATURED = [
  { id: 'm-latte', min: 240, item: 'Iced oat latte', cat: 'cafe' as CatKey, cents: 575, photo: 'coffee', cap: '3rd one this week… oops', priv: true,
    r: [['mika', 'oops'], ['jo', 'oops'], ['lou', 'oops'], ['rin', 'same'], ['sam', 'same'], ['lou', 'love']] as R[],
    c: [['mika', 'the oat latte loyalty is real 😭', 6], ['jo', 'ok but that cup is so cute', 18], ['lou', 'café date this weekend? my treat', 52]] as C[] },
  { id: 'm-train', min: 480, item: 'Train pass', cat: 'trans' as CatKey, cents: 2000, r: [] as R[], c: [] as C[] },
];

// small deterministic PRNG so the sample history is stable
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

const POOL: Record<CatKey, { item: string; cents: number[]; photo?: string; caps?: string[] }[]> = {
  food: [
    { item: 'Poke bowl', cents: [1240, 1290], photo: 'lunch', caps: ['lunch break', ''] }, { item: 'Ramen', cents: [1490, 1550], photo: 'lunch' },
    { item: 'Burrito', cents: [980, 1050] }, { item: 'Toast & eggs', cents: [600, 650] }, { item: 'Pad thai', cents: [1150], photo: 'lunch', caps: ['no regrets'] },
    { item: 'Salad box', cents: [890, 920] }, { item: 'Dumplings', cents: [1020] }, { item: 'Pizza slice', cents: [450, 500] },
  ],
  cafe: [
    { item: 'Iced oat latte', cents: [575], photo: 'coffee', caps: ['the usual'] }, { item: 'Flat white', cents: [450] },
    { item: 'Matcha latte', cents: [620], photo: 'coffee' }, { item: 'Cold brew', cents: [480] }, { item: 'Croissant & coffee', cents: [730], photo: 'coffee', caps: ['breakfast of champions'] },
  ],
  groc: [
    { item: 'Weekly groceries', cents: [4150, 3860, 4420], photo: 'groceries' }, { item: 'Market haul', cents: [2070, 2540], photo: 'groceries', caps: ['peaches!!'] },
    { item: 'Fruit & veg', cents: [1430] }, { item: 'Corner shop', cents: [890, 760] },
  ],
  trans: [{ item: 'Train pass', cents: [2000, 2040] }, { item: 'Bus fare', cents: [280, 530] }, { item: 'Rideshare', cents: [1160, 1480] }, { item: 'Bike share', cents: [350] }],
  treat: [
    { item: 'Mochi box', cents: [900], caps: ['for science'] }, { item: 'Ice cream', cents: [550] }, { item: 'Bookshop find', cents: [1400] },
    { item: 'Boba', cents: [640] }, { item: 'Cinema', cents: [1200], caps: ['popcorn was extra'] },
  ],
};
const HOURS: Record<CatKey, [number, number]> = { cafe: [8, 30], food: [12, 40], groc: [18, 10], trans: [8, 10], treat: [15, 30] };

function at(day: string, h: number, m: number, jitter: number): string {
  const [y, mo, d] = day.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m + Math.round(jitter * 40 - 20)).toISOString();
}

export interface Seed { users: User[]; posts: Post[]; goals: Goal[]; deposits: Deposit[] }

export function buildSeed(now: Date): Seed {
  const today = dayKey(now);
  const posts: Post[] = [];
  const mkR = (list: R[] | undefined, base: Date): Reaction[] =>
    (list ?? []).map(([userId, sticker, mins], i) => ({ userId, sticker, at: new Date(base.getTime() + ((mins ?? 5 + i * 9) * 60000)).toISOString() }));
  const mkC = (pid: string, list: C[] | undefined, base: Date): Comment[] =>
    (list ?? []).map(([userId, text, mins], i) => ({ id: `${pid}-c${i}`, userId, text, at: new Date(base.getTime() + mins * 60000).toISOString() }));

  for (const f of FRIEND_POSTS) {
    const when = new Date(now.getTime() - f.min * 60000);
    posts.push({ id: f.id, userId: f.u, date: dayKey(when), loggedAt: when.toISOString(), item: f.item, category: f.cat, cents: f.cents,
      caption: f.cap, photo: f.photo ? 'seed:' + f.photo : undefined, private: !!f.priv, reactions: mkR(f.r, when).filter(r => +new Date(r.at) <= +now), comments: mkC(f.id, f.c, when).filter(c => +new Date(c.at) <= +now) });
  }

  // my featured posts today, clamped so they stay on today's date
  const sinceMidnight = Math.max(2, Math.floor((now.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 60000) - 1);
  for (const m of MY_FEATURED) {
    const when = new Date(now.getTime() - Math.min(m.min, sinceMidnight) * 60000);
    posts.push({ id: m.id, userId: 'me', date: dayKey(when), loggedAt: when.toISOString(), item: m.item, category: m.cat, cents: m.cents,
      caption: 'cap' in m ? m.cap : undefined, photo: 'photo' in m && m.photo ? 'seed:' + m.photo : undefined, private: !!('priv' in m && m.priv),
      reactions: mkR(m.r, when).filter(r => +new Date(r.at) <= +now), comments: mkC(m.id, m.c, when).filter(c => +new Date(c.at) <= +now) });
  }

  // my history: past 50 days
  for (let off = 1; off <= 50; off++) {
    const day = addDays(today, -off);
    const r = rng(off * 7919 + 13);
    const dow = new Date(day + 'T12:00').getDay();
    const skip = off === 5 || off === 19 || off === 33 || (off > 3 && r() < 0.05); // a few missed days
    if (skip) continue;
    const weekday = dow >= 1 && dow <= 5;
    const picks: CatKey[] = [];
    if (weekday && r() < 0.6) picks.push('trans');
    if (r() < 0.6) picks.push('cafe');
    if (r() < 0.8) picks.push('food');
    if (off % 3 === 0 || r() < 0.12) picks.push('groc');
    if (r() < 0.28) picks.push('treat');
    if (r() < 0.3) picks.push('food');
    if (!picks.length) picks.push('food');
    picks.forEach((cat, i) => {
      const opts = POOL[cat]; const o = opts[Math.floor(r() * opts.length)];
      const cents = o.cents[Math.floor(r() * o.cents.length)];
      const [h, m] = HOURS[cat];
      const withPhoto = !!o.photo && r() < 0.5;
      const cap = withPhoto && o.caps ? o.caps[Math.floor(r() * o.caps.length)] : '';
      const isLate = r() < 0.12; // a few logged the next morning ("late")
      const loggedAt = isLate ? at(addDays(day, 1), 9, 0, r()) : at(day, h + (i > 2 ? 3 : 0), m, r());
      const e: Entry = { id: `m-${off}-${i}`, userId: 'me', date: day, loggedAt, item: o.item, category: cat, cents,
        caption: cap || undefined, photo: withPhoto ? 'seed:' + o.photo : undefined, private: cat === 'cafe' && r() < 0.15 };
      posts.push({ ...e, reactions: [], comments: [] });
    });
  }

  // a couple of friend reactions on my recent photo posts so the feed feels alive
  const mine = posts.filter(p => p.userId === 'me' && p.photo && p.reactions.length === 0).slice(0, 5);
  const friendIds = FRIENDS.map(f => f.id);
  const kinds: StickerKey[] = ['yum', 'love', 'worth', 'same'];
  mine.forEach((p, i) => { p.reactions.push({ userId: friendIds[i % 5], sticker: kinds[i % 4], at: new Date(+new Date(p.loggedAt) + 600000).toISOString() }); });

  const goals: Goal[] = [
    { id: 'g1', emoji: '✈️', name: 'Tokyo trip', targetCents: 150000 },
    { id: 'g2', emoji: '💻', name: 'New laptop', targetCents: 120000 },
    { id: 'g3', emoji: '☔', name: 'Rainy-day fund', targetCents: 50000 },
  ];
  // Deposits over 6 months. Totals match the savings prototype: 620 / 428.50 / 200 = 1,248.50.
  // Month deltas (oldest first): 120, 190, 145, 235, 290, 268.50.
  const mk = (n: number) => { const d = new Date(now.getFullYear(), now.getMonth() - n, 8); return dayKey(d); };
  const dep = (id: string, goalId: string, n: number, cents: number): Deposit => ({ id, goalId, date: mk(n), cents });
  const deposits: Deposit[] = [
    dep('d1', 'g1', 5, 8000), dep('d2', 'g2', 5, 4000),
    dep('d3', 'g1', 4, 10000), dep('d4', 'g2', 4, 4000), dep('d5', 'g3', 4, 5000),
    dep('d6', 'g1', 3, 7000), dep('d7', 'g2', 3, 4500), dep('d8', 'g3', 3, 3000),
    dep('d9', 'g1', 2, 12000), dep('d10', 'g2', 2, 6500), dep('d11', 'g3', 2, 5000),
    dep('d12', 'g1', 1, 15000), dep('d13', 'g2', 1, 9000), dep('d14', 'g3', 1, 5000),
    dep('d15', 'g1', 0, 10000), dep('d16', 'g2', 0, 14850), dep('d17', 'g3', 0, 2000),
  ];
  return { users: [ME, ...FRIENDS], posts, goals, deposits };
}
