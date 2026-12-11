import type { Look } from '../lib/avatars';

export type CatKey = 'food' | 'cafe' | 'groc' | 'trans' | 'treat';
export const CATS: { k: CatKey; n: string; c: string }[] = [
  { k: 'food', n: 'Food', c: '#178F68' },
  { k: 'cafe', n: 'Café', c: '#E2588C' },
  { k: 'groc', n: 'Groceries', c: '#2F7FD0' },
  { k: 'trans', n: 'Transport', c: '#C9861E' },
  { k: 'treat', n: 'Treats', c: '#7D5FD6' },
];
export const CAT = Object.fromEntries(CATS.map(c => [c.k, c])) as Record<CatKey, (typeof CATS)[number]>;

export interface User { id: string; name: string; isMe?: boolean; personId?: string }

/** A friend kept on this account. `linkedId` is set when the name matches a real username. */
export interface Person { id: string; name: string; linkedId?: string }

/** A face the signed-in person, or the local you, can change. Colours come from the drawn set. */
export type AvatarLook = Look;

export interface CustomSticker { id: string; name: string }

/** A spend. `photo` is 'seed:<name>' (bundled sample photo) or 'idb:<id>' (user photo stored on this device). */
export interface Entry {
  id: string;
  userId: string;
  date: string;       // YYYY-MM-DD the spend belongs to (local)
  loggedAt: string;   // ISO timestamp of when it was logged
  item: string;
  category: CatKey;
  cents: number;
  caption?: string;
  photo?: string;
  private: boolean;   // amount hidden from friends
}
export interface Reaction {
  userId: string;
  sticker: string;
  at: string;
  /** Center of the sticker, as a percentage of the photo. Missing on friends' sample reactions. */
  x?: number;
  y?: number;
  tilt?: number;
}
export interface Comment { id: string; userId: string; text: string; at: string }
export interface Post extends Entry { reactions: Reaction[]; comments: Comment[] }

export interface Goal { id: string; emoji: string; name: string; targetCents: number }
export interface Deposit { id: string; goalId: string; date: string; cents: number }

export interface ReminderSettings {
  on: boolean;
  breakfast: string; lunch: string; shopping: string; dinner: string; wrap: string; // HH:MM
  useLearned: boolean; // follow the times you usually log at
  enabled: Record<'breakfast' | 'lunch' | 'shopping' | 'dinner' | 'wrap', boolean>;
}
export interface Settings {
  name: string;
  budgetCents: number;
  currency: string;
  /** Monday through Sunday, in cents. 0 means that weekday has no allowance. */
  allowanceCents: number[];
  reminders: ReminderSettings;
  look: AvatarLook;
  people: Person[];
}

export interface Notice { id: string; at: string; emoji: string; text: string; postId?: string }
