import { actions, hooks, store, type Screen } from '../app';
import { learnedTimes, reminderMessage, REMINDER_TEXT } from '../data/selectors';
import { ICON } from '../ui';
import { esc } from '../lib/format';
import { sticker } from '../lib/stickers';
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
actions.name = el => {
  const v = (el as HTMLInputElement).value.trim();
  if (v) void store.saveSettings({ name: v.slice(0, 24) });
};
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
    <div class="card set">
      <div class="field"><label for="me-name">Name</label><input class="inp" id="me-name" maxlength="24" value="${esc(s.name)}" data-act="name"></div>
      <div class="field"><label for="me-budget">Monthly budget</label><input class="inp mono" id="me-budget" inputmode="decimal" value="${(s.budgetCents / 100).toFixed(2)}" data-act="budget" aria-label="Monthly budget in dollars"></div>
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
    <div class="card"><div class="note" style="margin:0">Your receipts stay on this device. Add pocketlog to your home screen and it works offline.</div></div>`;
  return { html, bare: true };
}
