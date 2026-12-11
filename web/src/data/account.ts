import type { Session } from '@supabase/supabase-js';
import { metadataUsername, setSignedIn, setUsernameChosen, supabase, usernameIsChosen } from '../lib/auth';
import { allowanceCentsOf } from '../lib/allowance';
import { knownCurrency } from '../lib/currency';
import { blobToDataUrl, dataUrlToBlob } from '../lib/image';
import type { AvatarLook, Post, Reaction, Settings } from './types';
import { LocalStore, type AccountSync, type RemoteBundle } from './localStore';

interface ProfileRow {
  username: string;
  display_name: string;
  look: Partial<AvatarLook> | null;
  settings: Partial<Settings> | null;
}
interface LogRow { id: string; payload: Partial<Post>; photo: string | null }
interface ReactionRow { post_id: string; sticker: string; x: number | null; y: number | null; tilt: number | null; at: string }
interface StickerRow { id: string; name: string; image: string }

let attached = '';
let pullGen = 0;
let faceChosen = false;

/** Username first, then the face, then the rest of My budget. Sample never asks. */
export function setupStep(): 'username' | 'face' | 'ready' {
  if (!usernameIsChosen()) return 'username';
  if (!faceChosen) return 'face';
  return 'ready';
}

export function markFaceChosen() { faceChosen = true; }

function lookOf(raw: Partial<AvatarLook> | null): AvatarLook | null {
  if (!raw || typeof raw.style !== 'string') return null;
  return raw as AvatarLook;
}

async function loadBundle(userId: string): Promise<{ bundle: RemoteBundle; username: string; email: string }> {
  const sb = supabase!;
  const [profile, logs, reactions, stickers] = await Promise.all([
    sb.from('profiles').select('username, display_name, look, settings').eq('id', userId).maybeSingle(),
    sb.from('logs').select('id, payload, photo').eq('user_id', userId),
    sb.from('reactions').select('post_id, sticker, x, y, tilt, at').eq('user_id', userId),
    sb.from('custom_stickers').select('id, name, image').eq('user_id', userId),
  ]);
  const err = profile.error || logs.error || reactions.error || stickers.error;
  if (err) throw new Error(err.message);

  const prof = profile.data as ProfileRow | null;
  const logRows = (logs.data ?? []) as LogRow[];
  const reactionRows = (reactions.data ?? []) as ReactionRow[];
  const stickerRows = (stickers.data ?? []) as StickerRow[];

  const remoteLogs = await Promise.all(logRows.map(async row => {
    const payload = row.payload ?? {};
    let photo = typeof payload.photo === 'string' ? payload.photo : undefined;
    let photoBlob: Blob | null = null;
    if (row.photo) {
      photoBlob = await dataUrlToBlob(row.photo);
      if (!photo?.startsWith('idb:') && !photo?.startsWith('seed:')) photo = 'idb:' + row.id;
    }
    const post: Post = {
      id: row.id,
      userId: 'me',
      date: String(payload.date ?? ''),
      loggedAt: String(payload.loggedAt ?? new Date().toISOString()),
      item: String(payload.item ?? ''),
      category: (payload.category ?? 'food') as Post['category'],
      cents: Number(payload.cents ?? 0),
      caption: payload.caption,
      photo,
      private: !!payload.private,
      reactions: [],
      comments: [],
    };
    return { post, photoBlob };
  }));

  const byPost: Record<string, Reaction[]> = {};
  for (const row of reactionRows) {
    const rec: Reaction = {
      userId: 'me', sticker: row.sticker, at: row.at,
      x: row.x ?? undefined, y: row.y ?? undefined, tilt: row.tilt ?? undefined,
    };
    (byPost[row.post_id] ??= []).push(rec);
  }

  const remoteStickers = await Promise.all(stickerRows.filter(s => s.id.startsWith('c-')).map(async s => ({
    id: s.id, name: s.name, blob: await dataUrlToBlob(s.image),
  })));

  return {
    username: prof?.username ?? '',
    email: '',
    bundle: {
      profile: prof ? { displayName: prof.display_name, look: lookOf(prof.look), settings: prof.settings } : null,
      logs: remoteLogs,
      reactions: byPost,
      stickers: remoteStickers,
    },
  };
}

function syncFor(userId: string): AccountSync {
  const sb = supabase!;
  const stamp = () => new Date().toISOString();
  return {
    async entry(p, photo) {
      const photoData = photo ? await blobToDataUrl(photo) : null;
      const payload = { ...p, reactions: [], comments: [] };
      const row = { id: p.id, user_id: userId, payload, photo: photoData, updated_at: stamp() };
      const first = await sb.from('logs').upsert(row);
      if (first.error && photoData) {
        const retry = await sb.from('logs').upsert({ ...row, photo: null });
        if (retry.error) throw new Error(retry.error.message);
        return;
      }
      if (first.error) throw new Error(first.error.message);
    },
    async deleteEntry(id) {
      const { error } = await sb.from('logs').delete().eq('id', id).eq('user_id', userId);
      if (error) throw new Error(error.message);
    },
    async privacy(id, priv) {
      const cur = await sb.from('logs').select('payload').eq('id', id).eq('user_id', userId).maybeSingle();
      if (cur.error) throw new Error(cur.error.message);
      if (!cur.data) return;
      const payload = { ...(cur.data.payload as object), private: priv };
      const { error } = await sb.from('logs').update({ payload, updated_at: stamp() }).eq('id', id).eq('user_id', userId);
      if (error) throw new Error(error.message);
    },
    async reaction(postId, reaction, stickerId) {
      if (!reaction) {
        const { error } = await sb.from('reactions').delete().eq('user_id', userId).eq('post_id', postId).eq('sticker', stickerId);
        if (error) throw new Error(error.message);
        return;
      }
      const { error } = await sb.from('reactions').upsert({
        user_id: userId, post_id: postId, sticker: reaction.sticker,
        x: reaction.x ?? null, y: reaction.y ?? null, tilt: reaction.tilt ?? null, at: reaction.at,
      });
      if (error) throw new Error(error.message);
    },
    async stickerPut(s, image) {
      const { error } = await sb.from('custom_stickers').upsert({
        id: s.id, user_id: userId, name: s.name, image: await blobToDataUrl(image), updated_at: stamp(),
      });
      if (error) throw new Error(error.message);
    },
    async stickerRename(id, name) {
      const { error } = await sb.from('custom_stickers').update({ name, updated_at: stamp() }).eq('id', id).eq('user_id', userId);
      if (error) throw new Error(error.message);
    },
    async stickerDelete(id) {
      const { error } = await sb.from('custom_stickers').delete().eq('id', id).eq('user_id', userId);
      if (error) throw new Error(error.message);
    },
    async profile(s) {
      const { error } = await sb.from('profiles').update({
        display_name: s.name,
        look: s.look,
        settings: { budgetCents: s.budgetCents, currency: knownCurrency(s.currency), allowanceCents: allowanceCentsOf(s.allowanceCents), reminders: s.reminders, people: s.people ?? [] },
        updated_at: stamp(),
      }).eq('id', userId);
      if (error) throw new Error(error.message);
    },
  };
}

export function detachAccount(local: LocalStore) {
  pullGen++;
  attached = '';
  faceChosen = false;
  setUsernameChosen(false);
  local.setSync(null);
  setSignedIn(null);
}

/** Load this person's rows into the on-device store, then mirror later writes. Sample friends stay local. */
export async function attachAccount(local: LocalStore, session: Session, onError: () => void): Promise<void> {
  if (!supabase) return;
  const userId = session.user.id;
  const gen = ++pullGen;
  attached = userId;
  const email = session.user.email ?? '';
  setUsernameChosen(!!metadataUsername(session.user.user_metadata));
  faceChosen = false;
  setSignedIn({ id: userId, email, username: '' });
  try {
    const { bundle, username } = await loadBundle(userId);
    if (gen !== pullGen) return;
    setSignedIn({ id: userId, email, username: username || email.split('@')[0] || 'you' });
    faceChosen = !!bundle.profile?.look?.style;
    const pending = await local.importAccount(bundle);
    if (gen !== pullGen) return;
    const sync = syncFor(userId);
    local.setSync(sync, onError);
    await Promise.all([
      ...pending.entries.map(e => sync.entry(e.post, e.photo)),
      ...pending.reactions.map(r => sync.reaction(r.postId, r.r, r.r.sticker)),
      ...pending.stickers.map(s => sync.stickerPut(s.sticker, s.blob)),
      pending.pushProfile ? sync.profile(local.settings()) : Promise.resolve(),
    ]);
  } catch {
    if (gen !== pullGen) return;
    faceChosen = true;
    local.setSync(syncFor(userId), onError);
    onError();
  }
}

export function attachedUser(): string { return attached; }
