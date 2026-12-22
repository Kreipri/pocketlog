import { actions, go, hooks, store, type Screen } from '../app';
import { avatar } from '../lib/avatars';
import { logoIcon, WORDMARK } from '../lib/logo';
import { dayLabel, esc, longDay, money, addDays } from '../lib/format';
import { allowanceSnapshot, notices, todayKey } from '../data/selectors';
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
actions.mode = el => { filter = null; trayId = null; hooks.sheet(null); setMode(el.dataset.mode ?? ''); };
actions.logmenu = () => openLogMenu();
actions.logsettings = () => { hooks.sheet(null); go('#/settings'); };
actions.dayreceipt = el => openDayReceipt(el.dataset.date ?? '', el.dataset.all === '1');
actions.tillpost = el => { const id = el.dataset.id; hooks.sheet(null); if (id) go('#/post/' + id); };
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

function modeNote(): string {
  const sample = currentMode() === 'sample';
  if (sample) return 'Sample is a demo. It does not change your real budget.';
  if (signedIn()) return 'My budget is saved to your account.';
  return 'My budget needs a sign-in. Sample stays a demo.';
}

/** The wordmark opens this. The feed itself stays the diary. */
function openLogMenu() {
  const sample = currentMode() === 'sample';
  hooks.sheet(`<div class="sheet-h"><h2>This log</h2><button class="ib" data-act="sheetclose" aria-label="Close">✕</button></div>
    <div class="sheet-b"><div class="modes" role="group" aria-label="Which log"><button type="button" data-act="mode" data-mode="sample" class="${sample ? 'on' : ''}" aria-pressed="${sample}">Sample</button><button type="button" data-act="mode" data-mode="budget" class="${sample ? '' : 'on'}" aria-pressed="${!sample}">My budget</button></div><p class="mode-note">${modeNote()}</p><button type="button" class="btn ghost block" data-act="logsettings">You, budget &amp; allowances</button></div>`);
}

function tillCode(seed: string): string {
  let n = 2166136261;
  for (let i = 0; i < seed.length; i++) n = Math.imul(n ^ seed.charCodeAt(i), 16777619);
  let x = 0;
  let rects = '';
  for (let i = 0; i < 56; i++) {
    n = Math.imul(n ^ (n >>> 13), 2246822519) >>> 0;
    const w = 1 + (n % 3);
    if ((n >>> 8) % 5 !== 0) rects += `<rect x="${x}" y="0" width="${w}" height="48" fill="#3B2C24"/>`;
    x += w + 1;
  }
  return `<svg class="till-code" viewBox="0 0 ${x} 48" preserveAspectRatio="none" aria-hidden="true">${rects}</svg>`;
}

export function openDayReceipt(date: string, ignoreFilter = false) {
  const today = todayKey(store);
  const posts = store.posts().filter(p => p.date === date && (ignoreFilter || !filter || p.userId === filter));
  if (!posts.length) return;
  const mine = posts.filter(p => p.userId === 'me').reduce((a, p) => a + p.cents, 0);
  const hidden = posts.some(p => !store.canSeeAmount(p, 'me'));
  const rows = posts.map(p => {
    const see = store.canSeeAmount(p, 'me');
    const url = p.photo ? store.photoUrl(p.photo) : '';
    const thumb = url ? `<img src="${esc(url)}" alt="">` : '<span class="till-slip">slip</span>';
    const who = p.userId === 'me' ? 'You' : store.userName(p.userId);
    const amt = see ? money(p.cents) : '🔒 private';
    return `<button type="button" class="till-row" data-act="tillpost" data-id="${esc(p.id)}"><span class="till-ph">${thumb}</span><span><span class="till-name">${esc(who)}</span><span class="till-item">${esc(p.item)}</span></span><b class="till-amt">${amt}</b></button>`;
  }).join('');
  const label = dayLabel(date, today);
  hooks.sheet(`<div class="sheet-h"><h2>${label}</h2><button class="ib" data-act="sheetclose" aria-label="Close">✕</button></div>
    <div class="sheet-b"><div class="till-wrap"><article class="till"><h3>${label}</h3><p class="when">${esc(longDay(date))}</p>${rows}<div class="till-foot"><span>${posts.length} item${posts.length === 1 ? '' : 's'}</span><span>Yours ${money(mine)}</span></div>${hidden ? '<p class="till-note">A private amount stays off this total.</p>' : ''}<p class="till-thanks">thank you ✿</p>${tillCode(date)}</article><div class="zz"></div></div></div>`);
}

function spentOf(spent: number, allowance: number): string {
  return `${money(spent)} / ${allowance > 0 ? money(allowance) : '0'}`;
}

/** Today, this week, and this month. The week cap is the seven weekday allowances added up. */
function allowanceLines(): string {
  const a = allowanceSnapshot(store);
  const row = (label: string, spent: number, allowance: number) =>
    `<p><span>${label}</span><b>${spentOf(spent, allowance)}</b></p>`;
  return `<button type="button" class="allow-slip" data-go="#/settings" aria-label="Spent and allowance, tap to edit budget and allowances"><div class="allow-head"><span>Allowances</span><em>edit ✎</em></div><div class="allow">${row('Today', a.todaySpent, a.todayAllowance)}${row('This week', a.weekSpent, a.weekAllowance)}${row('This month', a.monthSpent, a.monthAllowance)}</div></button>`;
}

function feedTop(): string {
  const lastSeen = store.getFlag('notifSeen') ?? '';
  const unread = notices(store).some(n => n.at > lastSeen);
  const sample = currentMode() === 'sample';
  const tag = `<span class="mode-tag${sample ? '' : ' real'}">${sample ? 'sample' : 'my budget'}</span>`;
  return `<div class="top"><button type="button" class="logo" data-act="logmenu" aria-haspopup="dialog" aria-label="Sample or My budget"><span class="ic">${logoIcon()}</span><span>${WORDMARK}</span>${tag}</button><div class="top-acts"><button class="ib" data-go="#/history" aria-label="Search receipts">${ICON.search}</button><button class="ib" data-go="#/notifications" aria-label="Notifications${unread ? ' (new)' : ''}">${ICON.bell}${unread ? '<span class="d"></span>' : ''}</button><a class="me" href="#/settings" aria-label="You, settings">${avatar('me', '')}</a></div></div>`;
}

export function budgetGate(): Screen {
  const html = `${feedTop()}<div class="card set"><div class="ch-h"><h3>My budget</h3></div><p class="note" style="margin:0 0 10px">Sign in to keep your monthly budget, receipts, stickers, and face on your account. Opening Sample does not change them.</p><div class="auth-links"><a class="btn block" href="#/login">Log in</a><a class="btn ghost block" href="#/signup">Sign up</a></div></div>`;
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

  const top = feedTop();

  const groups: [string, typeof posts][] = [];
  for (const p of posts) { const g = groups.find(x => x[0] === p.date); if (g) g[1].push(p); else groups.push([p.date, [p]]); }
  const placed = store.posts().some(p => p.reactions.some(r => r.userId === 'me'));
  const hint = placed ? '' : `<p class="draghint">Hold a sticker and drag it onto the photo.</p>`;
  const body = groups.length ? groups.map(([d, ps]) => {
    const mine = ps.filter(p => p.userId === 'me').reduce((a, p) => a + p.cents, 0);
    const right = mine ? `you ${money(mine)} · ${ps.length} post${ps.length > 1 ? 's' : ''}` : `${ps.length} post${ps.length > 1 ? 's' : ''}`;
    return `<button type="button" class="day" data-act="dayreceipt" data-date="${d}" aria-label="${dayLabel(d, today)} receipt, ${right}"><b>${dayLabel(d, today)}</b><span></span><em>${right}</em></button>${ps.map(p => receiptCard(p, { miniTray: trayId === p.id, hint: !placed && trayId === p.id, pop: lastPop?.id === p.id ? lastPop.k : null })).join('')}`;
  }).join('') : `<div class="empty">nothing here yet ✿<br>tap + to log your first spend</div>`;
  lastPop = null;

  const fnote = filter ? `<div class="filt">showing ${esc(store.userName(filter))} <button data-act="clearfilter">clear</button></div>` : '';
  const allow = allowanceLines();
  const add = !store.isDemo() && signedIn()
    ? `<form class="addfriend" data-form="friend"><label for="friend-name">Add a friend</label><input class="inp" id="friend-name" name="friend" placeholder="Their name" maxlength="24" aria-label="Friend name"><button class="btn" type="submit">Add</button></form>${friendMsg ? `<p class="friend-err" role="alert">${esc(friendMsg)}</p>` : ''}`
    : '';
  const more = `<button class="more-btn" data-go="#/history">see older receipts in history</button>`;
  return { html: top + crew + add + hint + fnote + allow + body + (filter ? '' : more), tab: 'feed' };
}

