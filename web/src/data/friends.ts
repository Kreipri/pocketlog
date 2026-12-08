import { signedIn, supabase } from '../lib/auth';
import { setFriendLooks } from '../lib/avatars';
import { dataUrlToBlob } from '../lib/image';
import type { LocalStore } from './localStore';
import type { AvatarLook, Post, User } from './types';

const SETUP = 'Adding a friend turns on once the database update is applied.';

interface FriendRow {
  id: string;
  username: string;
  display_name: string;
  look: Partial<AvatarLook> | null;
}

function missing(message: string): boolean {
  const m = message.toLowerCase();
  return m.includes('could not find the function') || m.includes('schema cache') || m.includes('does not exist') || m.includes('friendships');
}

function asRows(data: unknown): FriendRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter((row): row is FriendRow => !!row && typeof row === 'object' && typeof (row as FriendRow).id === 'string');
}

/** Load friends and the posts they have shared. A missing function leaves the row empty. */
export async function loadCircle(local: LocalStore): Promise<void> {
  if (!supabase || !signedIn()) {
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

export async function addFriend(raw: string): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!supabase || !signedIn()) return { ok: false, message: 'Sign in to add a friend.' };
  const lookup = raw.trim().replace(/^@/, '');
  if (!/^[A-Za-z0-9_]{2,24}$/.test(lookup)) return { ok: false, message: 'Username: 2–24 letters, numbers, or underscores.' };
  const res = await supabase.rpc('add_friend', { lookup });
  if (res.error) {
    const message = res.error.message;
    if (missing(message) || res.error.code === 'PGRST202') return { ok: false, message: SETUP };
    if (message.toLowerCase().includes('that is you')) return { ok: false, message: 'That’s you.' };
    return { ok: false, message: 'Couldn’t add that friend.' };
  }
  if (res.data == null) return { ok: false, message: 'No one has that username.' };
  return { ok: true };
}
