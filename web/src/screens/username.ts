import { actions, go, type Screen } from '../app';
import { ICON } from '../ui';
import { claimUsername, defaultUsername, signedIn } from '../lib/auth';
import { esc } from '../lib/format';

function showError(message: string) {
  const el = document.querySelector('.auth-err');
  if (el) el.textContent = message;
}

actions.keepname = async el => {
  const btn = el as HTMLButtonElement;
  btn.disabled = true;
  const res = await claimUsername(defaultUsername(signedIn()?.username));
  btn.disabled = false;
  if (!res.ok) { showError(res.message); return; }
  go('#/face');
};

actions.pickname = async (_el, ev) => {
  const form = (ev.target as HTMLElement | null)?.closest('form');
  if (!form) return;
  const input = form.querySelector<HTMLInputElement>('input[name="username"]');
  const btn = form.querySelector<HTMLButtonElement>('button[type=submit]');
  const typed = input?.value ?? '';
  const name = typed.trim() ? typed : defaultUsername(signedIn()?.username);
  if (btn) btn.disabled = true;
  const res = await claimUsername(name);
  if (btn) btn.disabled = false;
  if (!res.ok) { showError(res.message); return; }
  go('#/face');
};

export function usernameScreen(): Screen {
  const fallback = defaultUsername(signedIn()?.username);
  const html = `<div class="back"><span class="ib" aria-hidden="true">${ICON.back}</span>your username</div>
    <div class="card set">
      <p class="note" style="margin:0 0 12px">A default is ready: <b>@${esc(fallback)}</b>. Keep it, or type your own. It is unique, and it is saved on your account.</p>
      <button class="btn block" type="button" data-act="keepname">Keep @${esc(fallback)}</button>
      <form data-form="username" novalidate>
        <div class="field"><label for="pick-user">Or type a username</label><input class="inp" id="pick-user" name="username" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="24" value="${esc(fallback)}"></div>
        <button class="btn ghost block" type="submit">Save username</button>
      </form>
      <p class="auth-err" role="alert"></p>
      <button class="btn ghost block" type="button" data-act="logout">Log out</button>
    </div>`;
  return { html, bare: true };
}
