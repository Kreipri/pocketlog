import { actions, hooks, store, type Screen } from '../app';
import { avatar } from '../lib/avatars';
import { logoIcon, WORDMARK } from '../lib/logo';
import { dayLabel, esc, money, addDays } from '../lib/format';
import { notices, todayKey } from '../data/selectors';
import { ICON, receiptCard } from '../ui';
let filter: string | null = null;
let trayId: string | null = null;
export let lastPop: { id: string; k: string } | null = null;
export const setPop = (v: typeof lastPop) => { lastPop = v; };
const DAYS_SHOWN = 6;

actions.filter = el => { const id = el.dataset.id!; void store.setFlag('seen:' + id, store.now().toISOString()); filter = filter === id ? null : id; hooks.rerender(); };
actions.tray = el => { trayId = trayId === el.dataset.id ? null : el.dataset.id!; hooks.rerender(); };
actions.clearfilter = () => { filter = null; hooks.rerender(); };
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
  const crew = `<div class="crew" role="list"><button class="mate" data-go="#/log" aria-label="Log a spend" role="listitem"><div class="ring seen">${avatar('me', '')}<span class="add">+</span></div>${esc(store.me().name)}</button>${friends.map(f => {
    const latest = store.posts().find(p => p.userId === f.id);
    const fresh = latest && Date.now() - +new Date(latest.loggedAt) < 36e5 * 24 && (!seenAt(f.id) || seenAt(f.id)! < latest.loggedAt);
    return `<button class="mate ${filter === f.id ? 'on' : ''}" data-act="filter" data-id="${f.id}" role="listitem" aria-pressed="${filter === f.id}"><div class="ring ${fresh ? '' : 'seen'}">${avatar(f.id, '')}</div>${esc(f.name)}</button>`;
  }).join('')}</div>`;

  const lastSeen = store.getFlag('notifSeen') ?? '';
  const unread = notices(store).some(n => n.at > lastSeen);
  const top = `<div class="top"><div class="logo"><span class="ic">${logoIcon()}</span><span>${WORDMARK}</span></div><div style="display:flex;gap:8px"><button class="ib" data-go="#/history" aria-label="Search receipts">${ICON.search}</button><button class="ib" data-go="#/notifications" aria-label="Notifications${unread ? ' (new)' : ''}">${ICON.bell}${unread ? '<span class="d"></span>' : ''}</button></div></div>`;

  const groups: [string, typeof posts][] = [];
  for (const p of posts) { const g = groups.find(x => x[0] === p.date); if (g) g[1].push(p); else groups.push([p.date, [p]]); }
  const body = groups.length ? groups.map(([d, ps]) => {
    const mine = ps.filter(p => p.userId === 'me').reduce((a, p) => a + p.cents, 0);
    const right = mine ? `you ${money(mine)} · ${ps.length} post${ps.length > 1 ? 's' : ''}` : `${ps.length} post${ps.length > 1 ? 's' : ''}`;
    return `<div class="day"><b>${dayLabel(d, today)}</b><span></span>${right}</div>${ps.map(p => receiptCard(p, { miniTray: trayId === p.id, pop: lastPop?.id === p.id ? lastPop.k : null })).join('')}`;
  }).join('') : `<div class="empty">nothing here yet ✿<br>tap + to log your first spend</div>`;
  lastPop = null;

  const fnote = filter ? `<div class="filt">showing ${esc(store.userName(filter))} <button data-act="clearfilter">clear</button></div>` : '';
  const more = `<button class="more-btn" data-go="#/history">see older receipts in history</button>`;
  return { html: top + crew + fnote + body + (filter ? '' : more), tab: 'feed' };
}

