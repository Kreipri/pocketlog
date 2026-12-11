import type { DataStore, NewEntry } from './store';
import type { AvatarLook, Comment, CustomSticker, Deposit, Goal, Person, Post, Reaction, ReminderSettings, Settings, User } from './types';
import { DEFAULT_LOOK } from '../lib/avatars';
import { defaultSpot, isBuiltIn, stickerName as labelFor } from '../lib/stickers';
import { buildSeed, type Seed } from './seed';
import { kvGet, kvSet, kvDel } from './idb';
import { allowanceCentsOf } from '../lib/allowance';
import { knownCurrency } from '../lib/currency';
import { dayKey } from '../lib/format';

export const DEFAULT_REMINDERS: ReminderSettings = {
  on: true, breakfast: '08:15', lunch: '12:30', shopping: '17:45', dinner: '19:30', wrap: '21:00', useLearned: true,
  enabled: { breakfast: true, lunch: true, shopping: true, dinner: false, wrap: true },
};

/** Optional mirror of this phone's own log onto the signed-in account. Failures stay on the phone. */
export interface AccountSync {
  entry(p: Post, photo: Blob | null): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  privacy(id: string, priv: boolean): Promise<void>;
  reaction(postId: string, reaction: Reaction | null, stickerId: string): Promise<void>;
  stickerPut(s: CustomSticker, image: Blob): Promise<void>;
  stickerRename(id: string, name: string): Promise<void>;
  stickerDelete(id: string): Promise<void>;
  profile(s: Settings): Promise<void>;
}

export interface RemoteLog { post: Post; photoBlob: Blob | null }
export interface RemoteSticker { id: string; name: string; blob: Blob }
export interface RemoteProfile { displayName: string; look: AvatarLook | null; settings: Partial<Settings> | null }
export interface RemoteBundle {
  profile: RemoteProfile | null;
  logs: RemoteLog[];
  reactions: Record<string, Reaction[]>;
  stickers: RemoteSticker[];
}
export interface PendingPush {
  entries: { post: Post; photo: Blob | null }[];
  reactions: { postId: string; r: Reaction }[];
  stickers: { sticker: CustomSticker; blob: Blob }[];
  pushProfile: boolean;
}

/** What we persist on this device. Seed content (friends + sample history) is regenerated each load. */
interface Persisted {
  v: 2;
  entries: Post[];
  reactions: Record<string, Reaction[]>;
  comments: Record<string, Comment[]>;
  overrides: Record<string, {
    private?: boolean; deleted?: boolean;
    item?: string; cents?: number; category?: Post['category'];
    caption?: string; date?: string; photo?: string | null;
  }>;
  goals: Goal[];
  deposits: Deposit[];
  settings: Settings;
  flags: Record<string, string>;
  stickers: CustomSticker[];
}

interface Saved {
  v?: number;
  entries?: Post[];
  reactions?: Record<string, Reaction[]>;
  comments?: Record<string, Comment[]>;
  overrides?: Persisted['overrides'];
  goals?: Goal[];
  deposits?: Deposit[];
  settings?: Partial<Settings> & { reminders?: Partial<ReminderSettings>; look?: Partial<AvatarLook> };
  flags?: Record<string, string>;
  stickers?: CustomSticker[];
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export interface StoreOptions {
  /** IndexedDB key. The real budget uses `state`. Sample uses its own key. */
  key?: string;
  /** Demo friends and demo posts. Writes never sync to an account. */
  demo?: boolean;
}

function peopleOf(settings: Partial<Settings> | null | undefined): Person[] {
  const raw = settings?.people;
  if (!Array.isArray(raw)) return [];
  const out: Person[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const id = row.id;
    const name = row.name;
    if (typeof id !== 'string' || !id.startsWith('p-') || typeof name !== 'string') continue;
    const clean = name.trim().slice(0, 24);
    if (!clean) continue;
    const linked = row.linkedId;
    out.push(typeof linked === 'string' && linked ? { id, name: clean, linkedId: linked } : { id, name: clean });
  }
  return out;
}

function samePeople(a: Person[], b: Person[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((p, i) => p.id === b[i].id && p.name === b[i].name && p.linkedId === b[i].linkedId);
}

function mergePeople(local: Person[], remote: Person[]): Person[] {
  const ids = new Set(local.map(p => p.id));
  return [...local, ...remote.filter(p => !ids.has(p.id))];
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 50;
  return Math.round(Math.min(94, Math.max(6, n)) * 10) / 10;
}

export class LocalStore implements DataStore {
  private seed!: Seed;
  private st!: Persisted;
  private subs = new Set<() => void>();
  private urls = new Map<string, string>();
  private stickerUrls = new Map<string, string>();
  private cache: Post[] | null = null;
  private sync: AccountSync | null = null;
  private syncError: (() => void) | null = null;
  private syncToastAt = 0;
  private circle: User[] = [];
  private circlePosts: Post[] = [];

  constructor(private readonly opts: StoreOptions = {}) {}

  private bucket() { return this.opts.key ?? 'state'; }
  private photoBlobKey(ref: string) {
    const id = ref.startsWith('idb:') ? ref.slice(4) : ref;
    return (this.opts.demo ? 'photo:sample:' : 'photo:') + id;
  }
  private stickerBlobKey(id: string) {
    return (this.opts.demo ? 'sticker:sample:' : 'sticker:') + id;
  }

  setSync(sync: AccountSync | null, onError?: () => void) {
    if (this.opts.demo) return;
    this.sync = sync;
    this.syncError = onError ?? null;
  }

  /** Friends and the posts they have shared. Not persisted; the account is fetched again on the next visit. */
  setCircle(users: User[], posts: { post: Post; photo: Blob | null }[]) {
    this.circle = users.filter(u => !u.isMe);
    this.circlePosts = [];
    for (const item of posts) {
      const post: Post = { ...item.post, reactions: item.post.reactions ?? [], comments: item.post.comments ?? [] };
      if (item.photo) {
        const ref = post.photo?.startsWith('idb:') ? post.photo : 'idb:friend-' + post.id;
        post.photo = ref;
        const prev = this.urls.get(ref);
        if (prev) URL.revokeObjectURL(prev);
        this.urls.set(ref, URL.createObjectURL(item.photo));
      }
      this.circlePosts.push(post);
    }
    this.cache = null;
    this.notify();
  }

  async init() {
    this.seed = buildSeed(this.now());
    const saved = await kvGet<Saved>(this.bucket());
    this.st = this.normalize(saved);
    for (const p of this.st.entries) if (p.photo?.startsWith('idb:')) await this.loadPhoto(p.photo);
    for (const o of Object.values(this.st.overrides)) if (o.photo?.startsWith('idb:')) await this.loadPhoto(o.photo);
    for (const s of this.st.stickers) await this.loadSticker(s.id);
    // Sample keeps its own key. An empty My budget stays unwritten until a real save.
    if (!saved && this.opts.demo) await this.persist();
  }

  private normalize(saved: Saved | undefined): Persisted {
    const lookSrc = saved?.settings?.look;
    const look: AvatarLook = lookSrc?.style
      ? { ...DEFAULT_LOOK, ...lookSrc, style: lookSrc.style }
      : { ...DEFAULT_LOOK };
    const reminders: ReminderSettings = {
      ...DEFAULT_REMINDERS,
      ...saved?.settings?.reminders,
      enabled: { ...DEFAULT_REMINDERS.enabled, ...saved?.settings?.reminders?.enabled },
    };
    return {
      v: 2,
      entries: saved?.entries ?? [],
      reactions: saved?.reactions ?? {},
      comments: saved?.comments ?? {},
      overrides: saved?.overrides ?? {},
      goals: saved?.goals ?? (this.opts.demo ? this.seed.goals : []),
      deposits: saved?.deposits ?? (this.opts.demo ? this.seed.deposits : []),
      settings: {
        name: saved?.settings?.name || 'Bea',
        budgetCents: saved?.settings?.budgetCents ?? 100000,
        currency: knownCurrency(saved?.settings?.currency),
        allowanceCents: allowanceCentsOf(saved?.settings?.allowanceCents),
        reminders,
        look,
        people: peopleOf(saved?.settings),
      },
      flags: saved?.flags ?? {},
      stickers: (saved?.stickers ?? []).filter(s => s.id.startsWith('c-')),
    };
  }

  private async loadPhoto(ref: string) {
    const blob = await kvGet<Blob>(this.photoBlobKey(ref));
    if (blob) this.urls.set(ref, URL.createObjectURL(blob));
  }
  private async loadSticker(id: string) {
    const blob = await kvGet<Blob>(this.stickerBlobKey(id));
    if (blob) this.stickerUrls.set(id, URL.createObjectURL(blob));
  }
  private async persist() { await kvSet(this.bucket(), this.st); }
  private notify() { this.cache = null; this.subs.forEach(f => f()); }
  private mirror(task: Promise<void> | undefined) {
    if (!task) return;
    void task.catch(() => {
      const now = Date.now();
      if (now - this.syncToastAt < 8000) return;
      this.syncToastAt = now;
      this.syncError?.();
    });
  }
  subscribe(fn: () => void) { this.subs.add(fn); return () => this.subs.delete(fn); }
  now() { return new Date(); }

  me(): User { return { id: 'me', name: this.st?.settings.name ?? 'Bea', isMe: true }; }
  isDemo() { return !!this.opts.demo; }
  people(): Person[] { return this.st?.settings.people ?? []; }
  users(): User[] {
    const people = this.people();
    const linked = new Set(people.map(p => p.linkedId).filter((id): id is string => !!id));
    const named: User[] = people.map(p => ({ id: p.linkedId ?? p.id, name: p.name, personId: p.id }));
    const others = (this.opts.demo ? this.seed.users.filter(u => !u.isMe) : this.circle)
      .filter(u => !linked.has(u.id));
    return [this.me(), ...named, ...others];
  }
  async addPerson(name: string): Promise<{ ok: true; person: Person } | { ok: false; message: string }> {
    const clean = name.trim().replace(/^@/, '').slice(0, 24);
    if (!clean) return { ok: false, message: 'Enter a name.' };
    const people = this.people();
    if (people.some(p => p.name.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, message: 'They’re already in the row.' };
    }
    const person: Person = { id: 'p-' + uid(), name: clean };
    this.st.settings = { ...this.st.settings, people: [...people, person] };
    await this.persist();
    this.notify();
    this.mirror(this.sync?.profile(this.st.settings));
    return { ok: true, person };
  }
  async removePerson(id: string): Promise<Person | null> {
    const people = this.people();
    const person = people.find(p => p.id === id) ?? null;
    if (!person) return null;
    this.st.settings = { ...this.st.settings, people: people.filter(p => p.id !== id) };
    await this.persist();
    this.notify();
    this.mirror(this.sync?.profile(this.st.settings));
    return person;
  }
  async linkPerson(id: string, linkedId: string): Promise<void> {
    const people = this.people();
    if (!people.some(p => p.id === id)) return;
    this.st.settings = {
      ...this.st.settings,
      people: people.map(p => p.id === id ? { ...p, linkedId } : p),
    };
    await this.persist();
    this.notify();
    this.mirror(this.sync?.profile(this.st.settings));
  }
  userName(id: string) { return this.users().find(u => u.id === id)?.name ?? id; }

  posts(): Post[] {
    if (this.cache) return this.cache;
    const all: Post[] = [];
    const merge = (p: Post): Post | null => {
      const o = this.st.overrides[p.id];
      if (o?.deleted) return null;
      return {
        ...p,
        private: o?.private ?? p.private,
        item: o?.item ?? p.item,
        cents: o?.cents ?? p.cents,
        category: o?.category ?? p.category,
        caption: o?.caption !== undefined ? (o.caption || undefined) : p.caption,
        date: o?.date ?? p.date,
        photo: o?.photo !== undefined ? (o.photo ?? undefined) : p.photo,
        reactions: [...p.reactions, ...(this.st.reactions[p.id] ?? [])],
        comments: [...p.comments, ...(this.st.comments[p.id] ?? [])],
      };
    };
    const sources = this.opts.demo ? [...this.seed.posts, ...this.st.entries] : [...this.st.entries, ...this.circlePosts];
    for (const p of sources) { const m = merge(p); if (m) all.push(m); }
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
      await kvSet(this.photoBlobKey(id), e.photoBlob);
      this.urls.set(photo, URL.createObjectURL(e.photoBlob));
    }
    const p: Post = { id, userId: 'me', date: e.date, loggedAt: this.now().toISOString(), item: e.item, category: e.category, cents: e.cents,
      caption: e.caption || undefined, photo, private: e.private, reactions: [], comments: [] };
    this.st.entries.push(p);
    await this.persist(); this.notify();
    this.mirror(this.sync?.entry(p, e.photoBlob ?? null));
    return p;
  }

  private async putPhoto(id: string, current: string | undefined, blob: Blob | null): Promise<string | undefined> {
    if (blob) {
      const ref = current?.startsWith('idb:') ? current : 'idb:' + id;
      await kvSet(this.photoBlobKey(ref), blob);
      const prev = this.urls.get(ref);
      if (prev) URL.revokeObjectURL(prev);
      this.urls.set(ref, URL.createObjectURL(blob));
      return ref;
    }
    if (current?.startsWith('idb:')) {
      await kvDel(this.photoBlobKey(current));
      const prev = this.urls.get(current);
      if (prev) URL.revokeObjectURL(prev);
      this.urls.delete(current);
    }
    return undefined;
  }

  async updateEntry(id: string, e: NewEntry): Promise<void> {
    this.cache = null;
    const mine = this.st.entries.find(p => p.id === id && p.userId === 'me');
    if (mine) {
      mine.item = e.item;
      mine.cents = e.cents;
      mine.category = e.category;
      mine.caption = e.caption || undefined;
      mine.private = e.private;
      mine.date = e.date;
      const over = this.st.overrides[id];
      if (over) over.private = e.private;
      let blob: Blob | null = null;
      if (e.photoBlob !== undefined) {
        mine.photo = await this.putPhoto(id, mine.photo, e.photoBlob);
        blob = e.photoBlob;
      } else if (mine.photo?.startsWith('idb:')) {
        blob = (await kvGet<Blob>(this.photoBlobKey(mine.photo))) ?? null;
      }
      await this.persist();
      this.notify();
      this.mirror(this.sync?.entry(mine, blob));
      return;
    }
    if (!this.opts.demo) return;
    const seeded = this.seed.posts.find(p => p.id === id && p.userId === 'me');
    if (!seeded) return;
    const prev = this.st.overrides[id] ?? {};
    const next: Persisted['overrides'][string] = {
      ...prev,
      item: e.item,
      cents: e.cents,
      category: e.category,
      caption: e.caption || '',
      date: e.date,
      private: e.private,
    };
    if (e.photoBlob !== undefined) {
      const current = prev.photo !== undefined ? (prev.photo ?? undefined) : seeded.photo;
      next.photo = (await this.putPhoto(id, current, e.photoBlob)) ?? null;
    }
    this.st.overrides[id] = next;
    await this.persist();
    this.notify();
  }

  async setPrivate(id: string, priv: boolean) {
    const mine = this.st.entries.find(p => p.id === id);
    if (mine) mine.private = priv;
    else this.st.overrides[id] = { ...this.st.overrides[id], private: priv };
    await this.persist(); this.notify();
    if (mine) this.mirror(this.sync?.privacy(id, priv));
  }
  async deleteEntry(id: string) {
    const i = this.st.entries.findIndex(p => p.id === id);
    if (i >= 0) {
      const [p] = this.st.entries.splice(i, 1);
      if (p.photo?.startsWith('idb:')) { await kvDel(this.photoBlobKey(p.photo)); this.urls.delete(p.photo); }
      this.mirror(this.sync?.deleteEntry(id));
    } else this.st.overrides[id] = { ...this.st.overrides[id], deleted: true };
    await this.persist(); this.notify();
  }

  async toggleReaction(postId: string, sticker: string) {
    const list = this.st.reactions[postId] ?? [];
    if (list.some(r => r.sticker === sticker)) await this.removeReaction(postId, sticker);
    else { const spot = defaultSpot(sticker); await this.placeReaction(postId, sticker, spot.x, spot.y); }
  }
  async placeReaction(postId: string, sticker: string, x: number, y: number) {
    const list = this.st.reactions[postId] ?? (this.st.reactions[postId] = []);
    const i = list.findIndex(r => r.sticker === sticker);
    const tilt = i >= 0 && list[i].tilt != null ? list[i].tilt! : defaultSpot(sticker).tilt;
    const rec: Reaction = { userId: 'me', sticker, at: this.now().toISOString(), x: clampPct(x), y: clampPct(y), tilt };
    if (i >= 0) list[i] = rec; else list.push(rec);
    await this.persist(); this.notify();
    this.mirror(this.sync?.reaction(postId, rec, sticker));
  }
  async removeReaction(postId: string, sticker: string) {
    const list = this.st.reactions[postId];
    if (!list) return;
    const i = list.findIndex(r => r.sticker === sticker);
    if (i < 0) return;
    list.splice(i, 1);
    if (!list.length) delete this.st.reactions[postId];
    await this.persist(); this.notify();
    this.mirror(this.sync?.reaction(postId, null, sticker));
  }
  async addComment(postId: string, text: string) {
    const c: Comment = { id: 'c-' + uid(), userId: 'me', text, at: this.now().toISOString() };
    (this.st.comments[postId] ??= []).push(c);
    await this.persist(); this.notify();
    return c;
  }

  customStickers() { return this.st.stickers; }
  customStickerUrl(id: string) { return this.stickerUrls.get(id); }
  stickerName(id: string) {
    return this.st.stickers.find(s => s.id === id)?.name || labelFor(id);
  }
  async addCustomSticker(name: string, blob: Blob): Promise<CustomSticker> {
    const s: CustomSticker = { id: 'c-' + uid(), name: (name.trim() || 'sticker').slice(0, 24) };
    await kvSet(this.stickerBlobKey(s.id), blob);
    this.stickerUrls.set(s.id, URL.createObjectURL(blob));
    this.st.stickers.push(s);
    await this.persist(); this.notify();
    this.mirror(this.sync?.stickerPut(s, blob));
    return s;
  }
  async renameCustomSticker(id: string, name: string) {
    const s = this.st.stickers.find(x => x.id === id);
    const next = name.trim().slice(0, 24);
    if (!s || !next) return;
    s.name = next;
    await this.persist(); this.notify();
    this.mirror(this.sync?.stickerRename(id, next));
  }
  async deleteCustomSticker(id: string) {
    if (isBuiltIn(id)) return;
    const i = this.st.stickers.findIndex(s => s.id === id);
    if (i < 0) return;
    this.st.stickers.splice(i, 1);
    await kvDel(this.stickerBlobKey(id));
    const url = this.stickerUrls.get(id);
    if (url) URL.revokeObjectURL(url);
    this.stickerUrls.delete(id);
    for (const [postId, list] of Object.entries(this.st.reactions)) {
      const next = list.filter(r => r.sticker !== id);
      if (next.length === list.length) continue;
      if (next.length) this.st.reactions[postId] = next;
      else delete this.st.reactions[postId];
      this.mirror(this.sync?.reaction(postId, null, id));
    }
    await this.persist(); this.notify();
    this.mirror(this.sync?.stickerDelete(id));
  }

  /** Pull the account over this phone, and return anything the account does not have yet. */
  async importAccount(remote: RemoteBundle): Promise<PendingPush> {
    const look = remote.profile?.look;
    let pushProfile = false;
    if (remote.profile && look?.style) {
      const extra = { ...(remote.profile.settings ?? {}) };
      const remotePeople = peopleOf(extra);
      delete extra.people;
      const merged = mergePeople(peopleOf(this.st.settings), remotePeople);
      if (!samePeople(merged, remotePeople)) pushProfile = true;
      this.st.settings = {
        ...this.st.settings,
        ...extra,
        name: remote.profile.displayName || this.st.settings.name,
        look: { ...DEFAULT_LOOK, ...look },
        people: merged,
        reminders: {
          ...DEFAULT_REMINDERS,
          ...this.st.settings.reminders,
          ...extra.reminders,
          enabled: { ...DEFAULT_REMINDERS.enabled, ...extra.reminders?.enabled },
        },
      };
      this.st.settings.currency = knownCurrency(this.st.settings.currency);
      this.st.settings.allowanceCents = allowanceCentsOf(this.st.settings.allowanceCents);
    }

    const remoteEntryIds = new Set(remote.logs.map(l => l.post.id));
    for (const log of remote.logs) {
      const post: Post = { ...log.post, userId: 'me', reactions: [], comments: [] };
      if (log.photoBlob && post.photo?.startsWith('idb:')) {
        await kvSet(this.photoBlobKey(post.photo), log.photoBlob);
        const prev = this.urls.get(post.photo);
        if (prev) URL.revokeObjectURL(prev);
        this.urls.set(post.photo, URL.createObjectURL(log.photoBlob));
      }
      const i = this.st.entries.findIndex(e => e.id === post.id);
      if (i >= 0) this.st.entries[i] = post;
      else this.st.entries.push(post);
    }
    const entries: PendingPush['entries'] = [];
    for (const post of this.st.entries) {
      if (remoteEntryIds.has(post.id)) continue;
      let photo: Blob | null = null;
      if (post.photo?.startsWith('idb:')) photo = (await kvGet<Blob>(this.photoBlobKey(post.photo))) ?? null;
      entries.push({ post, photo });
    }

    const reactions: PendingPush['reactions'] = [];
    const remotePosts = new Set(Object.keys(remote.reactions));
    for (const [postId, remoteList] of Object.entries(remote.reactions)) {
      const local = this.st.reactions[postId] ?? [];
      const remoteKeys = new Set(remoteList.map(r => r.sticker));
      const onlyLocal = local.filter(r => !remoteKeys.has(r.sticker));
      this.st.reactions[postId] = [...remoteList.map(r => ({ ...r, userId: 'me' })), ...onlyLocal];
      for (const r of onlyLocal) reactions.push({ postId, r });
    }
    for (const [postId, list] of Object.entries(this.st.reactions)) {
      if (remotePosts.has(postId)) continue;
      for (const r of list) reactions.push({ postId, r });
    }

    const remoteStickerIds = new Set(remote.stickers.map(s => s.id));
    for (const s of remote.stickers) {
      if (!s.id.startsWith('c-')) continue;
      await kvSet(this.stickerBlobKey(s.id), s.blob);
      const prev = this.stickerUrls.get(s.id);
      if (prev) URL.revokeObjectURL(prev);
      this.stickerUrls.set(s.id, URL.createObjectURL(s.blob));
      const meta = { id: s.id, name: s.name.slice(0, 24) || 'sticker' };
      const i = this.st.stickers.findIndex(x => x.id === s.id);
      if (i >= 0) this.st.stickers[i] = meta;
      else this.st.stickers.push(meta);
    }
    const stickers: PendingPush['stickers'] = [];
    for (const s of this.st.stickers) {
      if (remoteStickerIds.has(s.id)) continue;
      const blob = await kvGet<Blob>(this.stickerBlobKey(s.id));
      if (blob) stickers.push({ sticker: s, blob });
    }

    await this.persist();
    this.notify();
    return { entries, reactions, stickers, pushProfile };
  }

  goals() { return this.st.goals; }
  deposits() { return this.st.deposits; }
  async addGoal(g: Omit<Goal, 'id'>) { const goal = { ...g, id: 'g-' + uid() }; this.st.goals.push(goal); await this.persist(); this.notify(); return goal; }
  async addDeposit(goalId: string, cents: number) {
    this.st.deposits.push({ id: 'd-' + uid(), goalId, date: dayKey(this.now()), cents });
    await this.persist(); this.notify();
  }

  settings() { return this.st.settings; }
  async saveSettings(patch: Partial<Settings>) {
    this.st.settings = { ...this.st.settings, ...patch };
    await this.persist(); this.notify();
    this.mirror(this.sync?.profile(this.st.settings));
  }
  getFlag(k: string) { return this.st.flags[k]; }
  async setFlag(k: string, v: string) { this.st.flags[k] = v; await this.persist(); }
}
