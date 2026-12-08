// The data layer boundary. UI code only talks to `DataStore`.
// LocalStore (data/localStore.ts) keeps everything on this device. A future
// RemoteStore can implement the same interface against a shared backend:
// reads stay synchronous from a cache the store keeps fresh (call notify() when
// it changes), writes return promises.
import type { Comment, CustomSticker, Deposit, Entry, Goal, Person, Post, Settings, User } from './types';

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
  /** Friends added by name on My budget. Sample does not use this list. */
  people(): Person[];
  addPerson(name: string): Promise<Person>;
  removePerson(id: string): Promise<void>;
  linkPerson(id: string, linkedId: string, name: string): Promise<void>;
  /** Sample is the demo. My budget is the signed-in log and never includes the demo friends. */
  isDemo(): boolean;

  /** Everything the viewer can see, newest first. Amounts of other people's private posts are still
   *  present here; use canSeeAmount() — a real backend should redact them server-side. */
  posts(): Post[];
  post(id: string): Post | undefined;
  canSeeAmount(p: Post, viewerId: string): boolean;
  photoUrl(ref: string | undefined): string | undefined;

  addEntry(e: NewEntry): Promise<Post>;
  setPrivate(id: string, priv: boolean): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  /** Tap a tray sticker: add it at its default spot, or peel it off. */
  toggleReaction(postId: string, sticker: string): Promise<void>;
  /** Drop a sticker on a photo. x and y are the center, as a percentage of the photo. */
  placeReaction(postId: string, sticker: string, x: number, y: number): Promise<void>;
  removeReaction(postId: string, sticker: string): Promise<void>;
  addComment(postId: string, text: string): Promise<Comment>;

  customStickers(): CustomSticker[];
  customStickerUrl(id: string): string | undefined;
  stickerName(id: string): string;
  addCustomSticker(name: string, blob: Blob): Promise<CustomSticker>;
  renameCustomSticker(id: string, name: string): Promise<void>;
  /** Refuses built-in stickers. Only a sticker this person added can be deleted. */
  deleteCustomSticker(id: string): Promise<void>;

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
