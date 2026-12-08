import type { DataStore, NewEntry } from './store';
import type { Comment, Deposit, Goal, Post, Reaction, ReminderSettings, Settings, User } from './types';
import type { StickerKey } from '../lib/stickers';
import { buildSeed, type Seed } from './seed';
import { kvGet, kvSet, kvDel } from './idb';
import { dayKey } from '../lib/format';

export const DEFAULT_REMINDERS: ReminderSettings = {
  on: true, breakfast: '08:15', lunch: '12:30', shopping: '17:45', dinner: '19:30', wrap: '21:00', useLearned: true,
  enabled: { breakfast: true, lunch: true, shopping: true, dinner: false, wrap: true },
};

/** What we persist on this device. Seed content (friends + sample history) is regenerated each load. */
interface Persisted {
  v: 1;
  entries: Post[];                              // entries you logged (with their reactions/comments)
  reactions: Record<string, Reaction[]>;        // your reactions on any post (incl. seed posts)
  comments: Record<string, Comment[]>;          // your comments on any post
  overrides: Record<string, { private?: boolean; deleted?: boolean }>;
  goals: Goal[]; deposits: Deposit[];
  settings: Settings;
  flags: Record<string, string>;
}

const KEY = 'state';
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export class LocalStore implements DataStore {
  private seed!: Seed;
  private st!: Persisted;
  private subs = new Set<() => void>();
  private urls = new Map<string, string>();
  private cache: Post[] | null = null;

  async init() {
    this.seed = buildSeed(this.now());
    const saved = await kvGet<Persisted>(KEY);
    this.st = saved ?? {
      v: 1, entries: [], reactions: {}, comments: {}, overrides: {},
      goals: this.seed.goals, deposits: this.seed.deposits,
      settings: { name: 'Bea', budgetCents: 100000, reminders: DEFAULT_REMINDERS }, flags: {},
    };
    this.st.settings.reminders = { ...DEFAULT_REMINDERS, ...this.st.settings.reminders };
    for (const p of this.st.entries) if (p.photo?.startsWith('idb:')) await this.loadPhoto(p.photo);
    // the user can open the app without ever writing anything: persist the seeded goals once
    if (!saved) await this.persist();
  }
  private async loadPhoto(ref: string) {
    const blob = await kvGet<Blob>('photo:' + ref.slice(4));
    if (blob) this.urls.set(ref, URL.createObjectURL(blob));
  }
  private async persist() { await kvSet(KEY, this.st); }
  private notify() { this.cache = null; this.subs.forEach(f => f()); }
  subscribe(fn: () => void) { this.subs.add(fn); return () => this.subs.delete(fn); }
  now() { return new Date(); }

  me(): User { return { id: 'me', name: this.st?.settings.name ?? 'Bea', isMe: true }; }
  users(): User[] { return [this.me(), ...this.seed.users.filter(u => !u.isMe)]; }
  userName(id: string) { return this.users().find(u => u.id === id)?.name ?? id; }

  posts(): Post[] {
    if (this.cache) return this.cache;
    const all: Post[] = [];
    const merge = (p: Post): Post | null => {
      const o = this.st.overrides[p.id];
      if (o?.deleted) return null;
      return { ...p, private: o?.private ?? p.private,
        reactions: [...p.reactions, ...(this.st.reactions[p.id] ?? [])],
        comments: [...p.comments, ...(this.st.comments[p.id] ?? [])] };
    };
    for (const p of [...this.seed.posts, ...this.st.entries]) { const m = merge(p); if (m) all.push(m); }
    all.sort((a, b) => +new Date(b.loggedAt) - +new Date(a.loggedAt));
    return (this.cache = all);
  }
  post(id: string) { return this.posts().find(p => p.id === id); }
  canSeeAmount(p: Post, viewerId: string) { return !p.private || p.userId === viewerId; }

  photoUrl(ref?: string) {
    if (!ref) return undefined;
    if (ref.startsWith('seed:')) return `${import.meta.env.BASE_URL}photos/${ref.slice(5)}.jpg`;
    return this.urls.get(ref);
  }

  async addEntry(e: NewEntry): Promise<Post> {
    const id = 'u-' + uid();
    let photo: string | undefined;
    if (e.photoBlob) {
      photo = 'idb:' + id;
      await kvSet('photo:' + id, e.photoBlob);
      this.urls.set(photo, URL.createObjectURL(e.photoBlob));
    }
    const p: Post = { id, userId: 'me', date: e.date, loggedAt: this.now().toISOString(), item: e.item, category: e.category, cents: e.cents,
      caption: e.caption || undefined, photo, private: e.private, reactions: [], comments: [] };
    this.st.entries.push(p);
    await this.persist(); this.notify();
    return p;
  }
  async setPrivate(id: string, priv: boolean) {
    const mine = this.st.entries.find(p => p.id === id);
    if (mine) mine.private = priv; else this.st.overrides[id] = { ...this.st.overrides[id], private: priv };
    await this.persist(); this.notify();
  }
  async deleteEntry(id: string) {
    const i = this.st.entries.findIndex(p => p.id === id);
    if (i >= 0) { const [p] = this.st.entries.splice(i, 1); if (p.photo?.startsWith('idb:')) { await kvDel('photo:' + id); this.urls.delete(p.photo); } }
    else this.st.overrides[id] = { ...this.st.overrides[id], deleted: true };
    await this.persist(); this.notify();
  }
  async toggleReaction(postId: string, s: StickerKey) {
    const list = this.st.reactions[postId] ?? (this.st.reactions[postId] = []);
    const i = list.findIndex(r => r.sticker === s);
    if (i >= 0) list.splice(i, 1); else list.push({ userId: 'me', sticker: s, at: this.now().toISOString() });
    await this.persist(); this.notify();
  }
  async addComment(postId: string, text: string) {
    const c: Comment = { id: 'c-' + uid(), userId: 'me', text, at: this.now().toISOString() };
    (this.st.comments[postId] ??= []).push(c);
    await this.persist(); this.notify();
    return c;
  }

  goals() { return this.st.goals; }
  deposits() { return this.st.deposits; }
  async addGoal(g: Omit<Goal, 'id'>) { const goal = { ...g, id: 'g-' + uid() }; this.st.goals.push(goal); await this.persist(); this.notify(); return goal; }
  async addDeposit(goalId: string, cents: number) {
    this.st.deposits.push({ id: 'd-' + uid(), goalId, date: dayKey(this.now()), cents });
    await this.persist(); this.notify();
  }

  settings() { return this.st.settings; }
  async saveSettings(patch: Partial<Settings>) { this.st.settings = { ...this.st.settings, ...patch }; await this.persist(); this.notify(); }
  getFlag(k: string) { return this.st.flags[k]; }
  async setFlag(k: string, v: string) { this.st.flags[k] = v; await this.persist(); }
}
