import { actions, hooks, store, type Screen } from '../app';
import { learnedTimes, reminderMessage, REMINDER_TEXT } from '../data/selectors';
import { ICON } from '../ui';
import { esc } from '../lib/format';
import { renderSticker, sticker } from '../lib/stickers';
import { renderLook } from '../lib/avatars';
import { nameFromFile, shrinkImage } from '../lib/image';
import { authConfigured, NOT_CONNECTED, signedIn, signOut } from '../lib/auth';
import { allowanceCentsOf, WEEKDAYS } from '../lib/allowance';
import { CURRENCIES, currencySymbol, knownCurrency } from '../lib/currency';
import type { ReminderSettings } from '../data/types';

const KEYS = ['breakfast', 'lunch', 'shopping', 'dinner', 'wrap'] as const;

function saveRem(patch: Partial<ReminderSettings>) {
  const cur = store.settings().reminders;
  void store.saveSettings({ reminders: { ...cur, ...patch, enabled: patch.enabled ?? cur.enabled } });
}

actions.remon = () => saveRem({ on: !store.settings().reminders.on });
actions.remlearn = () => saveRem({ useLearned: !store.settings().reminders.useLearned });
actions.remkey = el => {
  const k = el.dataset.k as typeof KEYS[number];
  const enabled = { ...store.settings().reminders.enabled, [k]: !store.settings().reminders.enabled[k] };
  saveRem({ enabled });
};
actions.remtime = el => {
  const k = el.dataset.k as typeof KEYS[number];
  const v = (el as HTMLInputElement).value;
  if (v) saveRem({ [k]: v });
};
actions.budget = el => {
  const n = parseFloat((el as HTMLInputElement).value);
  if (isFinite(n) && n >= 0 && n < 1e7) void store.saveSettings({ budgetCents: Math.round(n * 100) });
};
actions.allowance = el => {
  const i = Number(el.dataset.day);
  if (!Number.isInteger(i) || i < 0 || i >= WEEKDAYS.length) return;
  const raw = (el as HTMLInputElement).value.trim();
  const n = raw === '' ? 0 : parseFloat(raw);
  if (!isFinite(n) || n < 0 || n >= 1e7) return;
  const next = allowanceCentsOf(store.settings().allowanceCents);
  next[i] = Math.round(n * 100);
  void store.saveSettings({ allowanceCents: next });
};
actions.currency = el => {
  void store.saveSettings({ currency: knownCurrency((el as HTMLSelectElement).value) });
};
actions.name = el => {
  const v = (el as HTMLInputElement).value.trim();
  if (v) void store.saveSettings({ name: v.slice(0, 24) });
};
let armSticker = '';
actions.addsticker = async el => {
  const input = el as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const blob = await shrinkImage(file, 320, 0.86);
  const made = await store.addCustomSticker(nameFromFile(file.name), blob);
  hooks.toast(`${renderSticker(made.id)}<div>added “${esc(made.name)}”. drag it onto a photo.</div>`);
};
actions.renamesticker = el => {
  const name = (el as HTMLInputElement).value;
  const id = el.dataset.id;
  if (id) void store.renameCustomSticker(id, name);
};
actions.delsticker = el => {
  const id = el.dataset.id ?? '';
  if (!id.startsWith('c-')) return;
  if (armSticker !== id) { armSticker = id; hooks.rerender(); return; }
  armSticker = '';
  void store.deleteCustomSticker(id);
};
actions.logout = () => { void signOut().then(() => hooks.rerender()); };
actions.previewrem = () => {
  hooks.toast(`${sticker('worth')}<div>${reminderMessage(store, 'wrap')}</div>`);
};
actions.asknotify = async () => {
  if (!('Notification' in window)) { hooks.toast(`${sticker('oops')}<div>this browser can’t show system reminders. in-app ones still work.</div>`); return; }
  const perm = await Notification.requestPermission();
  hooks.rerender();
  if (perm === 'granted') hooks.toast(`${sticker('saved')}<div>reminders can ping this device while pocketlog is installed.</div>`);
};

export function settingsScreen(): Screen {
  const s = store.settings();
  const r = s.reminders;
  const look = s.look;
  const canEditFace = !store.isDemo() && !!signedIn();
  const face = canEditFace
    ? `<div class="you-face">${renderLook(look, 'big')}<div><p class="note" style="margin:0 0 8px">Hair, colours, and your display name.</p><a class="btn block" href="#/face">Edit your face</a></div></div>`
    : '';
  const account = signedIn();
  const accountCard = `<div class="card set"><div class="ch-h"><h3>Account</h3></div>${account
    ? `<p class="note" style="margin:0 0 8px">Signed in as @${esc(account.username || 'you')}</p><button class="btn ghost block" type="button" data-act="logout">Log out</button>`
    : `<p class="note" style="margin:0 0 10px">${authConfigured ? 'Sign in and this phone’s log, stickers and face stay with your account.' : NOT_CONNECTED + ' Your log stays on this phone.'}</p><div class="auth-links"><a class="btn block" href="#/login">Log in</a><a class="btn ghost block" href="#/signup">Sign up</a></div>`}</div>`;
  const own = store.customStickers();
  const stickerRows = own.length
    ? own.map(st => `<div class="ownstk">${renderSticker(st.id)}<input class="inp" maxlength="24" value="${esc(st.name)}" data-act="renamesticker" data-id="${st.id}" aria-label="Name for ${esc(st.name)}"><button type="button" data-act="delsticker" data-id="${st.id}">${armSticker === st.id ? 'Tap again' : 'Delete'}</button></div>`).join('')
    : `<p class="note" style="margin:0 0 8px">None yet. Add one from a photo, then drag it from the tray.</p>`;
  const stickerCard = `<div class="card set"><div class="ch-h"><h3>Your stickers</h3></div><p class="note" style="margin:0 0 8px">The built-in set stays. These are only yours.</p>${stickerRows}<label class="btn ghost block addfile">Add a sticker<input type="file" accept="image/*" data-act="addsticker"></label></div>`;
  const learned = learnedTimes(store);
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const rows = KEYS.map(k => {
    const meta = REMINDER_TEXT[k];
    const learnedAt = k === 'wrap' ? undefined : learned[k];
    const following = !!(r.useLearned && learnedAt);
    const hint = following ? 'from when you usually log' : k === 'wrap' ? 'anything else today?' : 'your chosen time';
    return `<div class="row-sw"><div>${meta.emoji} ${meta.label}<small>${hint}</small></div>
      <input class="time" type="time" aria-label="${meta.label} time" data-act="remtime" data-k="${k}" value="${following ? learnedAt : r[k]}" ${following ? 'disabled' : ''}><button class="sw" role="switch" aria-checked="${r.enabled[k]}" aria-label="Enable ${meta.label}" data-act="remkey" data-k="${k}"></button></div>`;
  }).join('');
  const html = `<div class="back"><button class="ib" data-act="back" data-to="#/feed" aria-label="Back">${ICON.back}</button>you</div>
    ${accountCard}
    <div class="card set">
      ${face}
      <div class="field"><label for="me-name">Name</label><input class="inp" id="me-name" maxlength="24" value="${esc(s.name)}" data-act="name"></div>
      <div class="field"><label for="me-cur">Currency</label><select class="inp" id="me-cur" data-act="currency" aria-label="Currency">${CURRENCIES.map(c => `<option value="${c.code}" ${knownCurrency(s.currency) === c.code ? 'selected' : ''}>${c.code} · ${esc(c.name)}</option>`).join('')}</select><p class="note" style="margin:8px 0 0">The symbol changes. Amounts stay the numbers you logged.</p></div>
      <div class="field"><label for="me-budget">Monthly budget (${currencySymbol()})</label><input class="inp mono" id="me-budget" inputmode="decimal" value="${(s.budgetCents / 100).toFixed(2)}" data-act="budget" aria-label="Monthly budget"></div>
      <div class="field"><span class="lbl">Daily allowance (${currencySymbol()})</span><p class="note" style="margin:0">Monday through Sunday. A blank day is 0. The week on the feed adds these seven up.</p><div class="wdays">${WEEKDAYS.map((name, i) => {
        const cents = allowanceCentsOf(s.allowanceCents)[i] ?? 0;
        return `<label>${name}<input class="inp mono" inputmode="decimal" value="${cents ? (cents / 100).toFixed(2) : ''}" data-act="allowance" data-day="${i}" aria-label="${name} allowance"></label>`;
      }).join('')}</div></div>
      <p class="note" style="margin:0 0 8px">10 points for logging, +5 with a photo, +5 when you log it the same day. A missed day spends a streak saver instead of breaking the run.</p>
    </div>
    <div class="card set">
      <div class="ch-h"><h3>Reminders</h3><span>${r.on ? 'on' : 'off'}</span></div>
      <div class="row-sw"><div>Nudge me<small>At meal and shopping times, plus an evening wrap-up. Never guilt.</small></div><button class="sw" role="switch" aria-checked="${r.on}" aria-label="Reminders" data-act="remon"></button></div>
      <div class="row-sw"><div>Use my usual times<small>After a few logs, breakfast, lunch and shopping follow when you actually log.</small></div><button class="sw" role="switch" aria-checked="${r.useLearned}" aria-label="Use learned times" data-act="remlearn"></button></div>
      ${rows}
      <button class="btn ghost block" type="button" data-act="previewrem" style="margin-top:8px">Preview tonight’s wrap-up</button>
      <button class="btn ghost block" type="button" data-act="asknotify" style="margin-top:8px">${perm === 'granted' ? 'System reminders are on' : perm === 'denied' ? 'System reminders are blocked' : 'Allow reminders on this device'}</button>
    </div>
    ${stickerCard}
    <div class="card"><div class="note" style="margin:0">${store.isDemo() ? 'Sample is a demo on this phone. It does not change My budget.' : 'My budget keeps your monthly budget, receipts, stickers, and face on your account.'}</div></div>`;
  return { html, bare: true };
}
