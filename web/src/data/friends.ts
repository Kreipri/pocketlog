import { signedIn, supabase } from '../lib/auth';
import { setFriendLooks } from '../lib/avatars';
import { dataUrlToBlob } from '../lib/image';
import type { LocalStore } from './localStore';
import type { AvatarLook, Post, User } from './types';

interface FriendRow {
  id: string;
  username: string;
  display_name: string;
  look: Partial<AvatarLook> | null;
}

function asRows(data: unknown): FriendRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter((row): row is FriendRow => !!row && typeof row === 'object' && typeof (row as FriendRow).id === 'string');
}

/** Load posts from linked accounts. Named friends stay in the row even when this is missing. */
export async function loadCircle(local: LocalStore): Promise<void> {
  if (!supabase || !signedIn() || local.isDemo()) {
    setFriendLooks([]);
    local.setCircle([], []);
    return;
  }
  const me = signedIn()!.id;
  const friends = await supabase.rpc('my_friends');
  if (friends.error) {
    setFriendLooks([]);
    local.setCircle([], []);
    return;
  }
  const rows = asRows(friends.data);
  setFriendLooks(rows);
  const users: User[] = rows.map(row => ({ id: row.id, name: row.display_name || row.username }));
  const logs = await supabase.from('logs').select('id, user_id, payload, photo');
  if (logs.error) {
    local.setCircle(users, []);
    return;
  }
  const names = new Map(users.map(u => [u.id, u.name]));
  const posts: { post: Post; photo: Blob | null }[] = [];
  for (const row of (logs.data ?? []) as { id: string; user_id: string; payload: Partial<Post>; photo: string | null }[]) {
    if (!row || row.user_id === me || !names.has(row.user_id)) continue;
    const payload = row.payload ?? {};
    if (payload.private) continue;
    let photoBlob: Blob | null = null;
    let photo = typeof payload.photo === 'string' ? payload.photo : undefined;
    if (row.photo) {
      photoBlob = await dataUrlToBlob(row.photo);
      photo = 'idb:friend-' + row.id;
    }
    posts.push({
      photo: photoBlob,
      post: {
        id: row.id,
        userId: row.user_id,
        date: String(payload.date ?? ''),
        loggedAt: String(payload.loggedAt ?? new Date().toISOString()),
        item: String(payload.item ?? ''),
        category: (payload.category ?? 'food') as Post['category'],
        cents: Number(payload.cents ?? 0),
        caption: payload.caption,
        photo,
        private: false,
        reactions: [],
        comments: [],
      },
    });
  }
  local.setCircle(users, posts);
}

function cleanName(raw: string): string {
  return raw.trim().replace(/^@/, '').replace(/\s+/g, ' ').slice(0, 24);
}

/** A typed name joins the row immediately. A matching username is linked when that account exists. */
export async function addFriend(raw: string, local: LocalStore): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!signedIn() || local.isDemo()) return { ok: false, message: 'Sign in to add a friend.' };
  const name = cleanName(raw);
  if (!name) return { ok: false, message: 'Type a name.' };
  if (local.people().some(p => p.name.toLowerCase() === name.toLowerCase())) return { ok: false, message: 'They’re already in the row.' };
  const person = await local.addPerson(name);
  if (!supabase || !/^[A-Za-z0-9_]{2,24}$/.test(name)) return { ok: true };
  const res = await supabase.rpc('add_friend', { lookup: name });
  if (res.error) {
    if (res.error.message.toLowerCase().includes('that is you')) {
      await local.removePerson(person.id);
      return { ok: false, message: 'That’s you.' };
    }
    return { ok: true };
  }
  const row = res.data && typeof res.data === 'object' ? res.data as Partial<FriendRow> : null;
  if (!row?.id) return { ok: true };
  if (row.id === signedIn()!.id) {
    await local.removePerson(person.id);
    return { ok: false, message: 'That’s you.' };
  }
  await local.linkPerson(person.id, row.id, name);
  await loadCircle(local);
  return { ok: true };
}

export async function unlinkFriend(linkedId: string): Promise<void> {
  if (!supabase || !signedIn()) return;
  await supabase.from('friendships').delete().eq('user_id', signedIn()!.id).eq('friend_id', linkedId);
}
