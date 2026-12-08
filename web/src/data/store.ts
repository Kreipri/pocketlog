// The data layer boundary. UI code only talks to `DataStore`.
// LocalStore (data/localStore.ts) keeps everything on this device. A future
// RemoteStore can implement the same interface against a shared backend:
// reads stay synchronous from a cache the store keeps fresh (call notify() when
// it changes), writes return promises.
import type { Comment, Deposit, Entry, Goal, Post, Settings, User } from './types';
import type { StickerKey } from '../lib/stickers';

export interface NewEntry {
  item: string; cents: number; category: Entry['category']; caption?: string;
  private: boolean; date: string; photoBlob?: Blob | null;
}

export interface DataStore {
  init(): Promise<void>;
  subscribe(fn: () => void): () => void;
  now(): Date;

  me(): User;
  users(): User[];
  userName(id: string): string;

  /** Everything the viewer can see, newest first. Amounts of other people's private posts are still
   *  present here; use canSeeAmount() — a real backend should redact them server-side. */
  posts(): Post[];
  post(id: string): Post | undefined;
  canSeeAmount(p: Post, viewerId: string): boolean;
  photoUrl(ref: string | undefined): string | undefined;

  addEntry(e: NewEntry): Promise<Post>;
  setPrivate(id: string, priv: boolean): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  toggleReaction(postId: string, s: StickerKey): Promise<void>;
  addComment(postId: string, text: string): Promise<Comment>;

  goals(): Goal[];
  deposits(): Deposit[];
  addGoal(g: Omit<Goal, 'id'>): Promise<Goal>;
  addDeposit(goalId: string, cents: number): Promise<void>;

  settings(): Settings;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  /** small per-device bookkeeping (e.g. which reminders already fired today) */
  getFlag(k: string): string | undefined;
  setFlag(k: string, v: string): Promise<void>;
}
