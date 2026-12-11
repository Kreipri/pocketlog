import { store, type Screen } from '../app';
import { monthStats } from '../data/selectors';
import { addMonths, money, monthName } from '../lib/format';
import { sticker } from '../lib/stickers';
import { CATS } from '../data/types';
import { bindTips, head, monthNav } from '../ui';
import { currentMonth, viewMonth } from './navmonth';

const niceMax = (v: number) => {
  if (v <= 10) return 10;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const f = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return f * p;
};

export function statsScreen(): Screen {
  const mk = viewMonth();
  const cur = currentMonth();
  const st = monthStats(store, mk);
  const prev = monthStats(store, addMonths(mk, -1));
  const budget = store.settings().budgetCents;
  const prevCompare = st.isCurrent ? prev.byDay.slice(0, st.elapsed).reduce((a, b) => a + b, 0) : prev.total;
  const delta = st.total - prevCompare;
  const pct = prevCompare ? Math.round((delta / prevCompare) * 100) : null;
  const daysLeft = st.isCurrent ? st.days - st.elapsed + 1 : 0;
  const left = budget - st.total;
  const perDay = st.days ? budget / st.days : 0;
  const avg = st.elapsed ? st.total / st.elapsed : 0;
  const pace = perDay * st.elapsed;
  const catTotal = Math.max(1, st.total);
  const shares = CATS.map(c => st.byCat[c.k] / catTotal);

  const dollars = st.byDay.map(c => c / 100);
  const max = niceMax(Math.max(perDay / 100 * 1.5, ...dollars, 10));
  const W = 290, H = 130, pad = 26;
  const bw = (W - pad) / st.days;
  const y = (v: number) => H - 18 - (v / max) * (H - 34);
  const todayN = st.isCurrent ? st.elapsed : -1;
  let bars = '';
  for (let i = 0; i < st.days; i++) {
    const x = pad + i * bw + 1;
    const future = st.isCurrent && i + 1 > st.elapsed;
    const v = dollars[i];
    if (!future && v > 0) {
      const top = y(v);
      bars += `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${Math.max(1.4, bw - 2.2).toFixed(1)}" height="${Math.max(2, H - 18 - top).toFixed(1)}" rx="1.6" fill="${i + 1 === todayN ? '#147A58' : '#1FA77A'}"/>`;
    } else if (!future || st.isFuture) {
      bars += `<rect x="${x.toFixed(1)}" y="${H - 21}" width="${Math.max(1.2, bw - 2.2).toFixed(1)}" height="3" rx="1.5" fill="#D5E5DB"/>`;
    } else {
      bars += `<rect x="${x.toFixed(1)}" y="${H - 21}" width="${Math.max(1.2, bw - 2.2).toFixed(1)}" height="3" rx="1.5" fill="#D5E5DB"/>`;
    }
    bars += `<rect class="hit" data-i="${i}" x="${(x - 1).toFixed(1)}" y="8" width="${bw.toFixed(1)}" height="${H - 26}" fill="transparent"/>`;
  }
  const grid = [0, max / 2, max].map(v => `<line x1="${pad}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#E6EFEA" stroke-width="1"/><text x="${pad - 4}" y="${y(v) + 3}" text-anchor="end" style="font-family:var(--mono)" font-size="8" fill="#5F7369">${Math.round(v)}</text>`).join('');
  const ticks = [1, 8, 15, 22, st.days].filter((d, i, a) => d <= st.days && a.indexOf(d) === i).map(d => `<text x="${pad + (d - 1) * bw + bw / 2}" y="${H - 4}" text-anchor="middle" style="font-family:var(--mono)" font-size="8" fill="#5F7369">${d}</text>`).join('');
  const py = y(Math.min(max, perDay / 100));
  const paceLine = `<line x1="${pad}" x2="${W - 2}" y1="${py}" y2="${py}" stroke="#1D2B24" stroke-width="1.2" stroke-dasharray="3 3"/><text x="${W - 2}" y="${py - 4}" text-anchor="end" style="font-family:var(--mono)" font-size="8" fill="#1D2B24">daily budget ${money(Math.round(perDay))}</text>`;

  const ratio = pace > 0 ? st.total / pace : 1;
  const note = !st.count
    ? `<div class="note">nothing logged this month yet ✿</div>`
    : ratio < 0.95
      ? `<div class="note">${sticker('worth')}under pace so far, nice ✿</div>`
      : ratio > 1.05
        ? `<div class="note">a little ahead of pace — no fuss ✿</div>`
        : `<div class="note">right on pace so far ✿</div>`;
  const vs = pct === null
    ? `<div class="v">—</div><div class="d" style="color:var(--muted)">no ${monthName(prev.mk)} yet</div>`
    : `<div class="v">${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%</div><div class="d ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '▲' : '▼'} ${money(Math.abs(Math.round(delta)))} ${delta > 0 ? 'more' : 'less'}</div>`;
  const leftLine = st.isFuture
    ? `<div class="sub"><span>this month hasn’t started</span></div>`
    : st.isCurrent
      ? `<div class="sub"><span><b>${left >= 0 ? money(left) : money(Math.abs(left))}</b> ${left >= 0 ? 'left' : 'over'}</span><span>${daysLeft} days to go${left >= 0 ? ` · <b>${money(Math.round(left / Math.max(1, daysLeft)))}</b>/day` : ''}</span></div>`
      : `<div class="sub"><span><b>${money(st.total)}</b> spent</span><span>budget was <b>${money(budget)}</b></span></div>`;

  const html = `${head('stats', monthNav(monthName(mk), mk <= addMonths(cur, -18), mk >= cur))}
    <div class="card"><div class="k">Spent in ${monthName(mk)}</div><div class="hero">${money(st.total)} <small>/ ${money(budget)}</small></div>
      <div class="prog"><i style="width:${Math.min(100, budget ? st.total / budget * 100 : 0)}%"></i></div>
      ${leftLine}${note}</div>
    <div class="minis"><div class="card"><div class="k">vs ${monthName(prev.mk)}</div>${vs}</div>
      <div class="card"><div class="k">Avg / day</div><div class="v">${money(Math.round(avg))}</div><div class="d" style="color:var(--muted)">budget ${money(Math.round(perDay))}</div></div></div>
    <div class="card" id="daily"><div class="ch-h"><h3>Daily spending</h3><span>${store.settings().currency} · ${monthName(mk).slice(0, 3)}</span></div>
      <svg class="chart" viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Daily spending in ${monthName(mk)}">${grid}${bars}${paceLine}${ticks}</svg>
      <div class="tip"></div></div>
    <div class="card"><div class="ch-h"><h3>By category</h3><span>${money(st.total)}</span></div>
      <div class="stack">${CATS.map((c, i) => shares[i] ? `<i style="width:${shares[i] * 100}%;background:${c.c}" title="${c.n}"></i>` : '').join('')}</div>
      <div class="cats">${CATS.map((c, i) => `<div class="cat"><span class="sw2" style="background:${c.c}"></span><span class="n">${c.n}</span><span class="p">${st.total ? Math.round(shares[i] * 100) : 0}%</span><span class="a">${money(st.byCat[c.k])}</span></div>`).join('')}</div></div>
    <div class="tbl"><a href="#/history">see every receipt</a></div>`;
  return {
    html, tab: 'stats', after: root => {
      const card = root.querySelector<HTMLElement>('#daily');
      if (!card) return;
      bindTips(card, el => {
        const i = Number((el as HTMLElement).dataset.i);
        const future = st.isCurrent && i + 1 > st.elapsed;
        const v = st.byDay[i] ?? 0;
        return `${monthName(mk).slice(0, 3)} ${i + 1} · ${future ? 'not yet' : v ? money(v) : 'nothing logged'}`;
      });
    },
  };
}
