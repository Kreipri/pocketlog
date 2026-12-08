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
  const q = new URLSearchParams(window.location.search);
  const desc = q.get('error_description');
  if (!q.get('error') && !desc) return null;
  const url = new URL(window.location.href);
  url.search = '';
  history.replaceState(null, '', url.pathname + url.hash);
  return (desc ?? 'Sign-in didn’t finish.').replace(/\+/g, ' ');
}

export type AuthResult = { ok: true; pendingEmail?: boolean } | { ok: false; message: string };

const USER_RE = /^[A-Za-z0-9_]{2,24}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export async function signUpWithEmail(email: string, username: string, password: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, message: NOT_CONNECTED };
  const mail = email.trim();
  const user = username.trim();
  if (!EMAIL_RE.test(mail)) return { ok: false, message: 'Enter an email address.' };
  if (!USER_RE.test(user)) return { ok: false, message: 'Username: 2–24 letters, numbers, or underscores.' };
  if (password.length < 6) return { ok: false, message: 'Password should be at least 6 characters.' };
  const avail = await supabase.rpc('username_available', { lookup: user });
  if (avail.error) return { ok: false, message: friendly(avail.error.message) };
  if (avail.data === false) return { ok: false, message: 'That username is taken.' };
  const { data, error } = await supabase.auth.signUp({
    email: mail,
    password,
    options: {
      data: { username: user, display_name: user },
      emailRedirectTo: authRedirect(),
    },
  });
  if (error) return { ok: false, message: friendly(error.message) };
  if (!data.session) return { ok: true, pendingEmail: true };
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
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: authRedirect() },
  });
  if (error) return { ok: false, message: friendly(error.message) };
  return { ok: true };
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}
