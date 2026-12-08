import { actions, hooks, store, type Screen } from '../app';
import { avatar } from '../lib/avatars';
import { logoIcon, WORDMARK } from '../lib/logo';
import { dayLabel, esc, money, addDays } from '../lib/format';
import { notices, todayKey } from '../data/selectors';
import { addFriend, removeFriend } from '../data/friends';
import { currentMode, setMode } from '../data/mode';
import { LocalStore } from '../data/localStore';
import { signedIn } from '../lib/auth';
import { ICON, receiptCard } from '../ui';
let filter: string | null = null;
let trayId: string | null = null;
export let lastPop: { id: string; k: string } | null = null;
export const setPop = (v: typeof lastPop) => { lastPop = v; };
const DAYS_SHOWN = 6;

let friendMsg = '';

actions.filter = el => { const id = el.dataset.id!; void store.setFlag('seen:' + id, store.now().toISOString()); filter = filter === id ? null : id; hooks.rerender(); };
actions.tray = el => {
  const id = el.dataset.id!;
  trayId = trayId === id ? null : id;
  hooks.rerender();
  if (!trayId) return;
  const sc = document.querySelector<HTMLElement>('.scroll');
  const ph = document.querySelector<HTMLElement>(`.ph[data-post="${CSS.escape(trayId)}"]`);
  if (!sc || !ph) return;
  const port = sc.getBoundingClientRect();
  const keepPhoto = () => {
    const top = ph.getBoundingClientRect().top;
    if (top < port.top + 16) sc.scrollTop -= (port.top + 16) - top;
  };
  keepPhoto();
  const tray = ph.closest('article')?.querySelector('.minitray');
  if (!tray) return;
  const hidden = tray.getBoundingClientRect().bottom - (port.bottom - 88);
  if (hidden > 0) sc.scrollTop += hidden;
  keepPhoto();
};
actions.clearfilter = () => { filter = null; hooks.rerender(); };
actions.mode = el => { filter = null; trayId = null; setMode(el.dataset.mode ?? ''); };
actions.addfriend = (el, ev) => {
  const form = (ev.target as HTMLElement | null)?.closest('form') ?? el.closest('form');
  const input = form?.querySelector<HTMLInputElement>('input[name="friend"]');
  const name = input?.value ?? '';
  if (!(store instanceof LocalStore)) { friendMsg = 'Sign in to add a friend.'; hooks.rerender(); return; }
  void addFriend(store, name).then(res => {
    friendMsg = res.ok ? '' : res.message;
    if (!res.ok) hooks.rerender();
  });
};
actions.unfriend = el => {
  const id = el.dataset.id ?? '';
  if (store instanceof LocalStore && id) void removeFriend(store, id);
};

function modeSwitch(): string {
  const mode = currentMode();
  const sample = mode === 'sample';
  const note = sample
    ? 'Sample is a demo. It does not change your real budget.'
    : signedIn()
      ? 'My budget is saved to your account.'
      : 'My budget needs a sign-in. Sample stays a demo.';
  return `<div class="modes" role="group" aria-label="Which log"><button type="button" data-act="mode" data-mode="sample" class="${sample ? 'on' : ''}" aria-pressed="${sample}">Sample</button><button type="button" data-act="mode" data-mode="budget" class="${sample ? '' : 'on'}" aria-pressed="${!sample}">My budget</button></div><p class="mode-note">${note}</p>`;
}

export function budgetGate(): Screen {
  const html = `${modeSwitch()}<div class="card set"><div class="ch-h"><h3>My budget</h3></div><p class="note" style="margin:0 0 10px">Sign in to keep your monthly budget, receipts, stickers, and face on your account. Opening Sample does not change them.</p><div class="auth-links"><a class="btn block" href="#/login">Log in</a><a class="btn ghost block" href="#/signup">Sign up</a></div></div>`;
  return { html, tab: 'feed' };
}
actions.react = el => {
  if (el.dataset.suppress) { delete el.dataset.suppress; return; }
  const id = el.dataset.id!, k = el.dataset.k ?? '';
  if (!k) return;
  const had = store.post(id)?.reactions.some(r => r.userId === 'me' && r.sticker === k);
  lastPop = had ? null : { id, k };
  void store.toggleReaction(id, k);
};

export function feedScreen(): Screen {
  const today = todayKey(store);
  const cutoff = addDays(today, -(DAYS_SHOWN - 1));
  const posts = store.posts().filter(p => p.date >= cutoff && (!filter || p.userId === filter));
  const seenAt = (id: string) => store.getFlag('seen:' + id);
  const friends = store.users().filter(u => !u.isMe);
  const meEditable = !store.isDemo() && !!signedIn();
  const me = meEditable
    ? `<button class="mate" data-go="#/face" aria-label="Edit your face" role="listitem"><div class="ring seen">${avatar('me', '')}</div>${esc(store.me().name)}</button>`
    : `<div class="mate" role="listitem" aria-label="${esc(store.me().name)}"><div class="ring seen">${avatar('me', '')}</div>${esc(store.me().name)}</div>`;
  const crew = `<div class="crew" role="list">${me}${friends.map(f => {
    const latest = store.posts().find(p => p.userId === f.id);
    const fresh = latest && Date.now() - +new Date(latest.loggedAt) < 36e5 * 24 && (!seenAt(f.id) || seenAt(f.id)! < latest.loggedAt);
    const btn = `<button class="mate ${filter === f.id ? 'on' : ''}" data-act="filter" data-id="${f.id}" ${f.personId ? '' : 'role="listitem"'} aria-pressed="${filter === f.id}"><div class="ring ${fresh ? '' : 'seen'}">${avatar(f.id, '')}</div>${esc(f.name)}</button>`;
    if (!f.personId) return btn;
    return `<div class="mate-wrap" role="listitem">${btn}<button type="button" class="unfriend" data-act="unfriend" data-id="${esc(f.personId)}" aria-label="Remove ${esc(f.name)}">Remove</button></div>`;
  }).join('')}</div>`;

  const lastSeen = store.getFlag('notifSeen') ?? '';
  const unread = notices(store).some(n => n.at > lastSeen);
  const top = `<div class="top"><div class="logo"><span class="ic">${logoIcon()}</span><span>${WORDMARK}</span></div><div style="display:flex;gap:8px"><button class="ib" data-go="#/history" aria-label="Search receipts">${ICON.search}</button><button class="ib" data-go="#/notifications" aria-label="Notifications${unread ? ' (new)' : ''}">${ICON.bell}${unread ? '<span class="d"></span>' : ''}</button></div></div>`;

  const groups: [string, typeof posts][] = [];
  for (const p of posts) { const g = groups.find(x => x[0] === p.date); if (g) g[1].push(p); else groups.push([p.date, [p]]); }
  const placed = store.posts().some(p => p.reactions.some(r => r.userId === 'me'));
  const hint = placed ? '' : `<p class="draghint">Hold a sticker and drag it onto the photo.</p>`;
  const body = groups.length ? groups.map(([d, ps]) => {
    const mine = ps.filter(p => p.userId === 'me').reduce((a, p) => a + p.cents, 0);
    const right = mine ? `you ${money(mine)} · ${ps.length} post${ps.length > 1 ? 's' : ''}` : `${ps.length} post${ps.length > 1 ? 's' : ''}`;
    return `<div class="day"><b>${dayLabel(d, today)}</b><span></span>${right}</div>${ps.map(p => receiptCard(p, { miniTray: trayId === p.id, hint: !placed && trayId === p.id, pop: lastPop?.id === p.id ? lastPop.k : null })).join('')}`;
  }).join('') : `<div class="empty">nothing here yet ✿<br>tap + to log your first spend</div>`;
  lastPop = null;

  const fnote = filter ? `<div class="filt">showing ${esc(store.userName(filter))} <button data-act="clearfilter">clear</button></div>` : '';
  const add = !store.isDemo() && signedIn()
    ? `<form class="addfriend" data-form="friend"><label for="friend-name">Add a friend</label><input class="inp" id="friend-name" name="friend" placeholder="Their name" maxlength="24" aria-label="Friend name"><button class="btn" type="submit">Add</button></form>${friendMsg ? `<p class="friend-err" role="alert">${esc(friendMsg)}</p>` : ''}`
    : '';
  const more = `<button class="more-btn" data-go="#/history">see older receipts in history</button>`;
  return { html: top + modeSwitch() + crew + add + hint + fnote + body + (filter ? '' : more), tab: 'feed' };
}

