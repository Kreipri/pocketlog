import { actions, hooks, store, scroll, type Screen } from '../app';
import { monthStats, myPosts, streak, totalPoints, todayKey } from '../data/selectors';
import { addMonths, dayKey, money, monthName } from '../lib/format';
import { STICKERS } from '../lib/stickers';
import { entryRow, head, monthNav } from '../ui';
import { currentMonth, viewMonth } from './navmonth';

const SEQ = ['#F6EAD2', '#F7D6B5', '#F3B8BC', '#98C7AA', '#4F8A6B'];
const bucket = (dollars: number) => dollars <= 0 ? -1 : dollars < 10 ? 0 : dollars < 20 ? 1 : dollars < 35 ? 2 : dollars < 55 ? 3 : 4;

let sel = '';
actions.day = el => { sel = el.dataset.date ?? sel; scroll.top = false; hooks.rerender(); };

export function calendarScreen(): Screen {
  const mk = viewMonth();
  const cur = currentMonth();
  const today = todayKey(store);
  const st = monthStats(store, mk);
  const [y, m] = mk.split('-').map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  if (!sel.startsWith(mk)) {
    if (today.slice(0, 7) === mk) sel = today;
    else {
      let pick = 1;
      for (let i = st.days; i >= 1; i--) if (st.byDay[i - 1]) { pick = i; break; }
      sel = dayKey(new Date(y, m - 1, pick));
    }
  }
  const sk = streak(store);
  const mine = myPosts(store);
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="h">${d}</div>`).join('');
  cells += '<div></div>'.repeat(offset);
  for (let d = 1; d <= st.days; d++) {
    const date = dayKey(new Date(y, m - 1, d));
    const future = date > today;
    const v = st.byDay[d - 1] / 100;
    const b = bucket(v);
    const dark = b >= 4;
    const cls = [future ? 'fut' : '', date === sel ? 'sel' : '', date === today ? 'today' : '', !future && dark ? 'dark' : ''].filter(Boolean).join(' ');
    const bg = future || b < 0 ? 'transparent' : SEQ[b];
    const stickerBit = sk.saved.has(date) ? `<span class="stk"><svg viewBox="0 0 60 60" aria-hidden="true" style="filter:drop-shadow(0 1px 1px rgba(78,55,36,.22))">${STICKERS.saved.svg}</svg></span>` : '';
    const label = future ? '' : v > 0 ? `<small>${Math.round(v)}</small>` : '';
    cells += future
      ? `<button class="fut" disabled>${d}</button>`
      : `<button data-act="day" data-date="${date}" class="${cls}" style="background:${bg}" aria-label="${monthName(mk)} ${d}: ${v ? money(st.byDay[d - 1]) : 'nothing logged'}" aria-pressed="${date === sel}">${d}${label}${stickerBit}</button>`;
  }
  const dayPosts = mine.filter(p => p.date === sel).sort((a, b) => +new Date(a.loggedAt) - +new Date(b.loggedAt));
  const dayTotal = dayPosts.reduce((a, p) => a + p.cents, 0);
  const selN = Number(sel.slice(8));
  const when = sel === today ? ` · today` : '';
  const missed = sk.saved.has(sel);
  const list = dayPosts.length
    ? dayPosts.map(entryRow).join('')
    : `<div class="empty" style="padding:8px 0">${missed ? 'streak saver covered this day' : 'nothing logged ✿'}</div>`;
  const saverNote = sk.saved.size
    ? `you missed ${[...sk.saved].slice(-2).map(d => `${monthName(d.slice(0, 7)).slice(0, 3)} ${Number(d.slice(8))}`).join(' and ')}, but a streak saver kept it going`
    : sk.loggedToday ? `${sk.savers} streak saver${sk.savers === 1 ? '' : 's'} in your pocket` : 'log something today to keep it going';

  const html = `${head('calendar', monthNav(monthName(mk), mk <= addMonths(cur, -18), mk >= cur))}
    <div class="card"><div class="cal">${cells}</div>
      <div class="scale">less${SEQ.map(c => `<i style="background:${c}"></i>`).join('')}more · ${store.settings().currency} per day</div></div>
    <div class="card"><div class="ch-h"><h3>${monthName(mk).slice(0, 3)} ${selN}${when}</h3><div style="display:flex;align-items:center;gap:8px">${dayPosts.length ? `<button type="button" class="pillbtn" data-act="dayreceipt" data-date="${sel}" data-all="1">day receipt</button>` : ''}<span style="font-weight:600;color:var(--ink);font-size:13px">${money(dayTotal)}</span></div></div>
      <div class="dayl">${list}</div></div>
    <div class="card"><div class="streak"><svg viewBox="0 0 60 60" width="46" height="46" aria-hidden="true" style="overflow:visible;flex:none;filter:drop-shadow(0 2px 3px rgba(78,55,36,.22))">${STICKERS.love.svg}</svg><div><div class="k">Logging streak</div><div class="big">${sk.count} day${sk.count === 1 ? '' : 's'}</div></div><div class="pts"><div class="k">Points</div><b>${totalPoints(store)}</b></div></div>
      <div class="note" style="margin-top:4px">${saverNote}</div></div>`;
  return { html, tab: 'calendar' };
}
