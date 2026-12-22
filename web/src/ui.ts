import { store } from './app';
import { avatar } from './lib/avatars';
import { defaultSpot, renderSticker, STICKER_KEYS, stickerName } from './lib/stickers';
import { CAT, type Post } from './data/types';
import { ago, esc, money, receiptDate } from './lib/format';

export const ICON = {
  feed: '<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" stroke-width="2"/><path d="M4 14l4-3 4 3 3-2 5 4" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none"><path d="M5 19V12M10 19V6M15 19v-8M20 19V9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="5" width="16" height="15" rx="4" stroke="currentColor" stroke-width="2"/><path d="M4 10h16M9 3v4M15 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  saved: '<svg viewBox="0 0 24 24" fill="none"><path d="M6 9h12l-1 10a2 2 0 0 1-2 1.8H9A2 2 0 0 1 7 19Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><rect x="7.5" y="4" width="9" height="3" rx="1" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="14" r="2" fill="currentColor"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="2"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none"><path d="M6 17h12l-1.5-2V11a4.5 4.5 0 0 0-9 0v4Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 20h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none"><path d="M14.5 6l-6 6 6 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

export function tabbar(on?: string): string {
  const t = (k: 'feed' | 'stats' | 'calendar' | 'saved', n: string) => `<a class="tab ${on === k ? 'on' : ''}" href="#/${k}" ${on === k ? 'aria-current="page"' : ''}>${ICON[k]}${n}</a>`;
  return `<nav class="tabbar" aria-label="Main">${t('feed', 'Feed')}${t('stats', 'Stats')}<a class="plus" href="#/log" aria-label="Log a spend">+</a>${t('calendar', 'Calendar')}${t('saved', 'Saved')}</nav>`;
}

export function head(title: string, right?: string): string {
  return `<div class="top"><h2>${title}</h2>${right ?? `<a class="me" href="#/settings" aria-label="You, settings">${avatar('me', '')}</a>`}</div>`;
}

export const monthNav = (label: string, prevOff: boolean, nextOff: boolean) =>
  `<div class="month">${label}<button data-act="month" data-d="-1" aria-label="Previous month" ${prevOff ? 'disabled' : ''}>‹</button><button data-act="month" data-d="1" aria-label="Next month" ${nextOff ? 'disabled' : ''}>›</button></div>`;

/** reactions grouped by sticker, most used first */
export function reactionCounts(p: Post): [string, number][] {
  const m = new Map<string, number>();
  for (const r of p.reactions) m.set(r.sticker, (m.get(r.sticker) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export interface CardOpts { open?: boolean; asFriend?: boolean; miniTray?: boolean; pop?: string | null; link?: boolean; hint?: boolean }

/** Tray buttons: built-ins, your stickers, and a control to add one. Drag starts from data-sticker-src. */
export function stickerButtons(postId: string, withLabels: boolean): string {
  const mine = new Set((store.post(postId)?.reactions ?? []).filter(r => r.userId === 'me').map(r => r.sticker));
  const btn = (id: string, label: string) => {
    const on = mine.has(id);
    return `<button type="button" data-act="react" data-sticker-src="1" data-id="${esc(postId)}" data-k="${esc(id)}" class="${on ? 'mine' : ''}" aria-pressed="${on}" aria-label="${esc(label)}">${renderSticker(id)}${withLabels ? esc(label) : ''}</button>`;
  };
  const built = STICKER_KEYS.map(k => btn(k, stickerName(k))).join('');
  const custom = store.customStickers().map(s => btn(s.id, s.name)).join('');
  const add = `<label class="addstk" data-stop aria-label="Add your own sticker">${withLabels ? 'yours' : '+'}<input type="file" accept="image/*" data-act="addsticker"></label>`;
  return built + custom + add;
}

function stuckMarkup(p: Post, pop: string | null): string {
  const mine = p.reactions.filter(r => r.userId === 'me');
  const mineIds = new Set(mine.map(r => r.sticker));
  const others: string[] = [];
  for (const r of p.reactions) {
    if (r.userId === 'me' || mineIds.has(r.sticker) || others.includes(r.sticker)) continue;
    others.push(r.sticker);
  }
  const bits: string[] = [];
  for (const id of others.slice(0, 3)) {
    const spot = defaultSpot(id);
    bits.push(`<div class="stuck${pop === id ? ' pop' : ''}" style="--x:${spot.x}%;--y:${spot.y}%;--r:${spot.tilt}deg">${renderSticker(id)}</div>`);
  }
  for (const r of mine) {
    const fallback = defaultSpot(r.sticker);
    const x = r.x ?? fallback.x, y = r.y ?? fallback.y, tilt = r.tilt ?? fallback.tilt;
    bits.push(`<div class="stuck mine${pop === r.sticker ? ' pop' : ''}" data-post="${esc(p.id)}" data-k="${esc(r.sticker)}" role="button" tabindex="0" aria-label="${esc(store.stickerName(r.sticker))}, drag to move, tap to peel it off" style="--x:${x}%;--y:${y}%;--r:${tilt}deg">${renderSticker(r.sticker)}</div>`);
  }
  return bits.join('');
}

/** A tappable row used by history and the calendar day list. */
export function entryRow(p: Post): string {
  const see = store.canSeeAmount(p, 'me');
  const src = store.photoUrl(p.photo);
  const ph = src ? `<img class="th" src="${src}" alt="">` : `<span class="th">LOG</span>`;
  const who = p.userId === 'me' ? '' : `${esc(store.userName(p.userId))} · `;
  const amt = see ? money(p.cents) : '<span class="priv">🔒 private</span>';
  const lock = p.private && see ? ' · 🔒 private' : '';
  return `<button class="r" data-go="#/post/${p.id}">${ph}<div class="t"><span class="n">${esc(p.item)}</span><small><i style="background:${CAT[p.category].c}"></i>${who}${esc(CAT[p.category].n)}${lock}</small></div><span class="a">${amt}</span></button>`;
}

export function bindTips(card: HTMLElement, label: (el: Element) => string) {
  const tip = card.querySelector<HTMLElement>('.tip');
  if (!tip) return;
  const hide = () => tip.classList.remove('on');
  card.querySelectorAll('.hit').forEach(el => {
    const show = () => {
      const a = card.getBoundingClientRect(), b = el.getBoundingClientRect();
      tip.textContent = label(el);
      tip.style.left = (b.left - a.left + b.width / 2) + 'px';
      tip.style.top = (b.top - a.top + 8) + 'px';
      tip.classList.add('on');
    };
    el.addEventListener('pointerenter', show);
    el.addEventListener('pointerdown', show);
    el.addEventListener('pointerleave', hide);
  });
}

export function receiptCard(p: Post, o: CardOpts = {}): string {
  const isMine = p.userId === 'me';
  const visible = !p.private || (isMine && !o.asFriend);
  const ownerNote = isMine && p.private && !o.asFriend;
  const counts = reactionCounts(p);
  const amt = visible ? money(p.cents) : '<span class="priv">🔒 private</span>';
  const name = isMine ? 'You' : store.userName(p.userId);
  const open = `data-go="#/post/${p.id}"`;
  const head = `<div class="who">${avatar(p.userId)}<div><div class="nm">${esc(name)}</div><div class="tm">${ago(p.loggedAt, store.now().getTime())}</div></div>${o.open ? '' : `<button class="more" ${open} aria-label="Open post">···</button>`}</div>`;
  const lines = `<div class="ln"><span class="item">${esc(p.item)}</span><span class="dots"></span><b>${amt}</b></div><div class="ln s"><span class="catdot"><i style="background:${CAT[p.category].c}"></i>${CAT[p.category].n.toUpperCase()}</span><span class="dots"></span><span>${receiptDate(p.date)}</span></div>${ownerNote ? '<div class="only">🔒 only you see it</div>' : ''}`;
  const cap = p.caption ? `<div class="cap">${esc(p.caption)}</div>` : '';
  const pills = counts.slice(0, 3).map(([k, n]) => `<span class="pill" title="${esc(store.stickerName(k))}">${renderSticker(k)}${n}</span>`).join('');
  const bar = `<div class="bar">${pills}${o.open ? '' : `<button class="cm" ${open} aria-label="${p.comments.length} comments">💬 ${p.comments.length}</button><button class="addst" data-act="tray" data-id="${p.id}" aria-label="Add a sticker">+ sticker</button>`}</div>`;
  const mini = o.miniTray ? `<div class="minitray">${o.hint ? '<p class="draghint">Hold a sticker and drag it onto the photo.</p>' : ''}${stickerButtons(p.id, false)}</div>` : '';

  const go = o.open ? '' : ` data-go="#/post/${p.id}" role="link" tabindex="0"`;
  if (!p.photo) {
    const big = visible ? money(p.cents) : '<span class="priv">🔒 private</span>';
    return `<article class="post"${go}><div class="rc slipc" style="--n:42%;border-radius:18px 18px 0 0">${head}<div class="tt">— QUICK LOG —</div><div class="big">${big}</div><div class="cut"></div>${lines}${cap}<div class="barcode" aria-hidden="true"></div>${bar}${mini}</div><div class="zz"></div></article>`;
  }
  const stuck = stuckMarkup(p, o.pop ?? null);
  const zoom = `<button type="button" class="zoom" data-act="zoom" data-id="${esc(p.id)}" aria-label="Expand photo">⤢</button>`;
  return `<article class="post"${go}><div class="rc">${head}<div class="ph" data-post="${esc(p.id)}"><img src="${store.photoUrl(p.photo) ?? ''}" alt="${esc(p.item)}" loading="lazy">${zoom}${stuck}</div><div class="cut"></div>${lines}${cap}<div class="barcode" aria-hidden="true"></div>${bar}${mini}</div></article>`;
}

/** compact "who did what" money text used in lists */
export const amountText = (p: Post, viewer = 'me') => store.canSeeAmount(p, viewer) ? money(p.cents) : '🔒 private';
