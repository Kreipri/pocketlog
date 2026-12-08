import { actions, go, hooks, type Screen } from '../app';
import { ICON } from '../ui';
import { logoIcon, WORDMARK } from '../lib/logo';
import {
  authConfigured, NOT_CONNECTED, signInWithEmail, signInWithGoogle, signUpWithEmail, signedIn,
} from '../lib/auth';

function note(): string {
  return authConfigured
    ? 'Email and Google use your Supabase project. A username is unique on that project.'
    : NOT_CONNECTED;
}

function shell(title: string, body: string, alt: string): Screen {
  const html = `<div class="back"><button class="ib" data-act="back" data-to="#/settings" aria-label="Back">${ICON.back}</button>${title}</div>
    <div class="auth-brand"><span class="ic">${logoIcon()}</span><span class="logo">${WORDMARK}</span></div>
    <div class="card set">
      <p class="note auth-note" style="margin:0 0 12px">${note()}</p>
      ${body}
      <p class="auth-err" role="alert"></p>
      <button class="btn ghost block gbtn" type="button" data-act="google">Continue with Google</button>
      <p class="auth-switch">${alt}</p>
    </div>`;
  return { html, bare: true };
}

function showError(message: string) {
  const el = document.querySelector('.auth-err');
  if (el) el.textContent = message;
  else hooks.toast(`<div>${message}</div>`);
}

function fields(form: HTMLFormElement) {
  const value = (name: string) => (form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value ?? '');
  return { email: value('email'), username: value('username'), id: value('id'), password: value('password') };
}

actions.signup = async (_el, ev) => {
  const form = (ev.target as HTMLElement | null)?.closest('form');
  if (!form) return;
  if (!authConfigured) { showError(NOT_CONNECTED); return; }
  const btn = form.querySelector<HTMLButtonElement>('button[type=submit]');
  if (btn) btn.disabled = true;
  const f = fields(form);
  const res = await signUpWithEmail(f.email, f.username, f.password);
  if (btn) btn.disabled = false;
  if (!res.ok) { showError(res.message); return; }
  if (res.pendingEmail) { showError('Check your email to confirm, then log in.'); return; }
  go('#/feed');
};

actions.login = async (_el, ev) => {
  const form = (ev.target as HTMLElement | null)?.closest('form');
  if (!form) return;
  if (!authConfigured) { showError(NOT_CONNECTED); return; }
  const btn = form.querySelector<HTMLButtonElement>('button[type=submit]');
  if (btn) btn.disabled = true;
  const f = fields(form);
  const res = await signInWithEmail(f.id, f.password);
  if (btn) btn.disabled = false;
  if (!res.ok) { showError(res.message); return; }
  go('#/feed');
};

actions.google = async el => {
  if (!authConfigured) { showError(NOT_CONNECTED); return; }
  const btn = el as HTMLButtonElement;
  btn.disabled = true;
  const res = await signInWithGoogle();
  if (!res.ok) { btn.disabled = false; showError(res.message); }
};

export function signupScreen(): Screen {
  if (signedIn()) return { html: `<div class="empty">you’re signed in ✿</div><button class="more-btn" data-go="#/feed">back to the feed</button>`, bare: true };
  const body = `<form data-form="signup" novalidate>
    <div class="field"><label for="su-email">Email</label><input class="inp" id="su-email" name="email" type="email" autocomplete="email" inputmode="email" required></div>
    <div class="field"><label for="su-user">Username</label><input class="inp" id="su-user" name="username" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="24" required></div>
    <div class="field"><label for="su-pass">Password</label><input class="inp" id="su-pass" name="password" type="password" autocomplete="new-password" minlength="6" required></div>
    <button class="btn block" type="submit">Create account</button>
  </form>`;
  return shell('sign up', body, 'Already have an account? <a href="#/login">Log in</a>');
}

export function loginScreen(): Screen {
  if (signedIn()) return { html: `<div class="empty">you’re signed in ✿</div><button class="more-btn" data-go="#/feed">back to the feed</button>`, bare: true };
  const body = `<form data-form="login" novalidate>
    <div class="field"><label for="li-id">Email or username</label><input class="inp" id="li-id" name="id" autocomplete="username" autocapitalize="off" spellcheck="false" required></div>
    <div class="field"><label for="li-pass">Password</label><input class="inp" id="li-pass" name="password" type="password" autocomplete="current-password" required></div>
    <button class="btn block" type="submit">Log in</button>
  </form>`;
  return shell('log in', body, 'New here? <a href="#/signup">Sign up</a>');
}
