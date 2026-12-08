import { store, type Screen } from '../app';
import { notices, reminderMessage, reminderTimes, REMINDER_TEXT } from '../data/selectors';
import { ago, esc } from '../lib/format';
import { ICON } from '../ui';

const KEYS = ['breakfast', 'lunch', 'shopping', 'dinner', 'wrap'] as const;

export function notificationsScreen(): Screen {
  const list = notices(store);
  const seen = store.getFlag('notifSeen') ?? '';
  const newest = list[0]?.at ?? '';
  if (newest && seen < newest) void store.setFlag('notifSeen', newest);
  const times = reminderTimes(store);
  const rows = list.length
    ? list.map(n => `<button class="nt${n.at > seen ? ' new' : ''}" ${n.postId ? `data-go="#/post/${n.postId}"` : ''}><span class="e">${n.emoji}</span><span>${esc(n.text)}<small>${ago(n.at, store.now().getTime())}</small></span></button>`).join('')
    : `<div class="empty" style="padding:12px 0">all quiet ✿</div>`;
  const voice = KEYS.filter(k => times.enabled[k]).map(k => `<div class="nt"><span class="e">${REMINDER_TEXT[k].emoji}</span><span>${esc(reminderMessage(store, k))}<small>${times[k]} · ${REMINDER_TEXT[k].label}</small></span></div>`).join('');
  const html = `<div class="back"><button class="ib" data-act="back" data-to="#/feed" aria-label="Back">${ICON.back}</button>notices</div>
    <div class="card"><div class="ch-h"><h3>How reminders sound</h3><span>${times.on ? 'on' : 'off'}</span></div>${times.on ? voice : '<div class="empty" style="padding:8px 0">reminders are off — turn them on in settings</div>'}
      <div class="tbl"><a href="#/settings">reminder times</a></div></div>
    <div class="card"><div class="k" style="margin-bottom:6px">For you</div>${rows}</div>`;
  return { html, bare: true };
}
