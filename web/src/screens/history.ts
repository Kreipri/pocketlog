import { actions, hooks, scroll, store, type Screen } from '../app';
import { CATS } from '../data/types';
import { dayLabel, esc, money } from '../lib/format';
import { todayKey } from '../data/selectors';
import { ICON, entryRow, head } from '../ui';

let q = '';
let filt = 'all';
let who: 'me' | 'all' = 'me';
let refocus = false;
let caret = 0;

actions.hfilter = el => { filt = el.dataset.f ?? 'all'; scroll.top = true; hooks.rerender(); };
actions.hwho = el => { who = el.dataset.v === 'all' ? 'all' : 'me'; scroll.top = true; hooks.rerender(); };

export function historyScreen(): Screen {
  const today = todayKey(store);
  const query = q.trim().toLowerCase();
  const posts = store.posts().filter(p => {
    if (who === 'me' && p.userId !== 'me') return false;
    if (filt !== 'all' && p.category !== filt) return false;
    if (!query) return true;
    const blob = `${p.item} ${p.caption ?? ''} ${CATS.find(c => c.k === p.category)?.n ?? ''} ${store.userName(p.userId)}`.toLowerCase();
    return blob.includes(query);
  });
  const days: string[] = [];
  for (const p of posts) if (!days.includes(p.date)) days.push(p.date);
  const body = days.length ? days.map(d => {
    const di = posts.filter(p => p.date === d);
    const visible = di.reduce((a, p) => a + (store.canSeeAmount(p, 'me') ? p.cents : 0), 0);
    const hidden = di.some(p => !store.canSeeAmount(p, 'me'));
    return `<div class="dh">${dayLabel(d, today)}<span>${money(visible)}${hidden ? ' · excl. private' : ''}</span></div><div class="hist dayl">${di.map(entryRow).join('')}</div>`;
  }).join('') : `<div class="empty">nothing here yet ✿</div>`;

  const html = `${head('history')}
    <div class="search">${ICON.search}<input id="hq" placeholder="Search receipts, notes, places…" aria-label="Search receipts" value="${esc(q)}" autocomplete="off"></div>
    <div class="seg" role="group" aria-label="Whose receipts" style="background:var(--paper);margin-bottom:10px"><button data-act="hwho" data-v="me" class="${who === 'me' ? 'on' : ''}" aria-pressed="${who === 'me'}">You</button><button data-act="hwho" data-v="all" class="${who === 'all' ? 'on' : ''}" aria-pressed="${who === 'all'}">Everyone</button></div>
    <div class="chips"><button data-act="hfilter" data-f="all" class="${filt === 'all' ? 'on' : ''}">All</button>${CATS.map(c => `<button data-act="hfilter" data-f="${c.k}" class="${filt === c.k ? 'on' : ''}"><i style="background:${c.c}"></i>${c.n}</button>`).join('')}</div>
    ${body}`;
  return {
    html, after: root => {
      const inp = root.querySelector<HTMLInputElement>('#hq');
      if (!inp) return;
      inp.addEventListener('input', () => {
        q = inp.value;
        caret = inp.selectionStart ?? q.length;
        refocus = true;
        hooks.rerender();
      });
      if (refocus) {
        refocus = false;
        inp.focus();
        inp.setSelectionRange(caret, caret);
      }
    },
  };
}
