import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

/** True only when the browser was given a project URL and an anon (or publishable) key. */
export const authConfigured = url.length > 0 && anonKey.length > 0;

export const NOT_CONNECTED = 'Sign-in turns on once the Supabase project is connected.';

export const supabase: SupabaseClient | null = authConfigured
  ? createClient(url, anonKey, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export interface SignedIn { id: string; email: string; username: string }

let signed: SignedIn | null = null;
export function signedIn(): SignedIn | null { return signed; }
export function setSignedIn(next: SignedIn | null) { signed = next; }

/** Where Supabase should send the browser after email confirmation or Google. No hash, so it does not fight the app's routes. */
export function authRedirect(): string {
  const u = new URL(import.meta.env.BASE_URL || './', window.location.href);
  u.search = '';
  u.hash = '';
  if (!u.pathname.endsWith('/')) u.pathname += '/';
  return u.href;
}

export function takeAuthError(): string | null {
  const search = new URLSearchParams(window.location.search);
  const hashBody = window.location.hash.replace(/^#/, '');
  const hashIsAuth = hashBody.startsWith('error') || hashBody.includes('error_description') || hashBody.includes('error_code');
  const hash = hashIsAuth ? new URLSearchParams(hashBody) : new URLSearchParams();
  const desc = search.get('error_description') || hash.get('error_description');
  const err = search.get('error') || hash.get('error') || hash.get('error_code');
  if (!err && !desc) return null;
  const url = new URL(window.location.href);
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  url.searchParams.delete('error_code');
  if (hashIsAuth) url.hash = '#/login';
  history.replaceState(null, '', url.pathname + url.search + url.hash);
  return (desc ?? 'Sign-in didn’t finish.').replace(/\+/g, ' ');
}

export type AuthResult = { ok: true; pendingEmail?: boolean } | { ok: false; message: string };

const USER_RE = /^[A-Za-z0-9_]{2,24}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The person picked this username. The profile trigger's automatic name does not count. */
let usernameChosen = false;
export function usernameIsChosen(): boolean { return usernameChosen; }
export function setUsernameChosen(next: boolean) { usernameChosen = next; }

export function metadataUsername(meta: unknown): string | null {
  if (!meta || typeof meta !== 'object') return null;
  const name = (meta as { username?: unknown }).username;
  return typeof name === 'string' && USER_RE.test(name) ? name : null;
}

export function authFailure(message: string): string {
  return friendly(message);
}

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('could not find the function') || m.includes('schema cache') || m.includes('does not exist')) {
    return 'The account database is not set up yet. Your log on this phone is unchanged.';
  }
  if (m.includes('duplicate') || m.includes('unique') || m.includes('profiles_username')) return 'That username is taken.';
  if (m.includes('password')) return message;
  if (m.includes('invalid login') || m.includes('invalid credentials') || m.includes('email not confirmed')) {
    return m.includes('not confirmed') ? 'Confirm your email first, then log in.' : 'Those details don’t match.';
  }
  if (m.includes('already registered') || m.includes('already been registered')) return 'That email already has an account. Log in instead.';
  return 'Couldn’t finish that. Your log on this phone is unchanged.';
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, message: NOT_CONNECTED };
  const mail = email.trim();
  if (!EMAIL_RE.test(mail)) return { ok: false, message: 'Enter an email address.' };
  if (password.length < 6) return { ok: false, message: 'Password should be at least 6 characters.' };
  const { data, error } = await supabase.auth.signUp({
    email: mail,
    password,
    options: { emailRedirectTo: authRedirect() },
  });
  if (error) return { ok: false, message: friendly(error.message) };
  if (!data.session) return { ok: true, pendingEmail: true };
  return { ok: true };
}

/** A usable default from the name the account already has. */
export function defaultUsername(raw: string | undefined): string {
  const cleaned = (raw ?? '').trim().replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 24);
  return USER_RE.test(cleaned) ? cleaned : 'friend';
}

/** Save the username this person chose. Their current automatic name is already theirs. */
export async function claimUsername(raw: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, message: NOT_CONNECTED };
  const who = signedIn();
  if (!who) return { ok: false, message: 'Log in first.' };
  const user = raw.trim().replace(/^@/, '');
  if (!USER_RE.test(user)) return { ok: false, message: 'Username: 2–24 letters, numbers, or underscores.' };
  const mine = who.username.toLowerCase() === user.toLowerCase();
  if (!mine) {
    const avail = await supabase.rpc('username_available', { lookup: user });
    if (avail.error) return { ok: false, message: friendly(avail.error.message) };
    if (avail.data === false) return { ok: false, message: 'That username is taken.' };
  }
  const saved = await supabase.from('profiles').update({ username: user }).eq('id', who.id);
  if (saved.error) return { ok: false, message: friendly(saved.error.message) };
  const meta = await supabase.auth.updateUser({ data: { username: user } });
  if (meta.error) return { ok: false, message: friendly(meta.error.message) };
  setSignedIn({ ...who, username: user });
  setUsernameChosen(true);
  return { ok: true };
}

export async function signInWithEmail(id: string, password: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, message: NOT_CONNECTED };
  const who = id.trim();
  if (!who || !password) return { ok: false, message: 'Enter your email or username, and a password.' };
  let email = who;
  if (!who.includes('@')) {
    if (!USER_RE.test(who)) return { ok: false, message: 'Those details don’t match.' };
    const found = await supabase.rpc('email_for_username', { lookup: who });
    if (found.error) return { ok: false, message: friendly(found.error.message) };
    if (typeof found.data !== 'string' || !found.data) return { ok: false, message: 'Those details don’t match.' };
    email = found.data;
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, message: friendly(error.message) };
  return { ok: true };
}

export async function signInWithGoogle(): Promise<AuthResult> {
  if (!supabase) return { ok: false, message: NOT_CONNECTED };
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: authRedirect() },
  });
  if (error) return { ok: false, message: friendly(error.message) };
  if (!data.url) return { ok: false, message: 'Sign-in didn’t finish.' };
  return { ok: true };
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}
