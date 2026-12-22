import { actions, hooks, store, type Screen } from '../app';
import { monthStats, todayKey } from '../data/selectors';
import { currencySymbol } from '../lib/currency';
import { addMonths, esc, money, mon3, monthKey, monthName } from '../lib/format';
import { STICKERS, sticker } from '../lib/stickers';
import { bindTips, head } from '../ui';

let adding = false;
let draft = { emoji: '✨', name: '', target: '' };
let depositFor: string | null = null;
let depositAmt = '';

const savedOf = (id: string) => store.deposits().filter(d => d.goalId === id).reduce((a, d) => a + d.cents, 0);
const parseMoney = (s: string) => {
  const n = parseFloat(s.replace(/[^0-9.]/g, ''));
  return isFinite(n) ? Math.round(n * 100) : 0;
};

actions.goalform = () => { adding = !adding; hooks.rerender(); };
actions.deposit = el => {
  depositFor = el.dataset.id ?? null;
  depositAmt = '';
  openDeposit();
};
actions.depamt = el => { depositAmt = el.dataset.v ?? depositAmt; openDeposit(); };
actions.depcancel = () => { depositFor = null; hooks.sheet(null); };
actions.sweep = () => {
  const mk = monthKey(todayKey(store));
  if (store.getFlag('sweep:' + mk)) return;
  const st = monthStats(store, mk);
  const left = store.settings().budgetCents - st.total;
  const goal = store.goals().find(g => g.id === 'g3') ?? store.goals()[0];
  if (!goal || left <= 0) return;
  void store.addDeposit(goal.id, left).then(() => store.setFlag('sweep:' + mk, '1'));
};

function openDeposit() {
  const g = store.goals().find(x => x.id === depositFor);
  if (!g) { hooks.sheet(null); return; }
  const have = savedOf(g.id);
  hooks.sheet(`<div class="sheet-h"><h2>add to ${esc(g.name)}</h2><button class="ib" data-act="depcancel" aria-label="Close">✕</button></div>
    <form class="sheet-b" data-form="deposit">
      <div class="amt-box"><div class="k">${money(have)} of ${money(g.targetCents)}</div><div class="big">${currencySymbol()}<input id="dep-amt" inputmode="decimal" placeholder="0.00" value="${esc(depositAmt)}" aria-label="Amount to add" autocomplete="off"></div></div>
      <div class="sweep"><div class="opts">${[10, 20, 50, 100].map(n => `<button type="button" data-act="depamt" data-v="${n}">${currencySymbol()}${n}</button>`).join('')}</div></div>
      <button class="btn block" type="submit" style="margin-top:14px" ${parseMoney(depositAmt) > 0 ? '' : 'disabled'}>Add ${parseMoney(depositAmt) > 0 ? money(parseMoney(depositAmt)) : ''}</button>
    </form>`);
  const inp = document.querySelector<HTMLInputElement>('#dep-amt');
  inp?.addEventListener('input', () => {
    depositAmt = inp.value;
    const btn = document.querySelector<HTMLButtonElement>('form[data-form="deposit"] button[type=submit]');
    if (btn) { const ok = parseMoney(depositAmt) > 0; btn.disabled = !ok; btn.textContent = ok ? `Add ${money(parseMoney(depositAmt))}` : 'Add'; }
  });
}

export async function submitDeposit() {
  if (!depositFor) return;
  const cents = parseMoney(depositAmt);
  if (cents <= 0) return;
  await store.addDeposit(depositFor, cents);
  depositFor = null;
  hooks.sheet(null);
  hooks.toast(`${sticker('saved')}<div>tucked away <b>${money(cents)}</b>. nice ✿</div>`);
}

export async function submitGoal() {
  const card = document.querySelector('#goalform');
  const emoji = (card?.querySelector<HTMLInputElement>('#g-emoji')?.value || '✨').trim().slice(0, 4) || '✨';
  const name = card?.querySelector<HTMLInputElement>('#g-name')?.value.trim() ?? draft.name;
  const target = parseMoney(card?.querySelector<HTMLInputElement>('#g-target')?.value ?? draft.target);
  if (!name || target <= 0) { hooks.toast(`${sticker('oops')}<div>add a name and a target first</div>`); return; }
  await store.addGoal({ emoji, name, targetCents: target });
  adding = false;
  draft = { emoji: '✨', name: '', target: '' };
  hooks.toast(`${sticker('saved')}<div>new goal: <b>${esc(name)}</b></div>`);
}

export function savingsScreen(): Screen {
  const goals = store.goals();
  const deposits = store.deposits();
  const total = deposits.reduce((a, d) => a + d.cents, 0);
  const today = todayKey(store);
  const cur = monthKey(today);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(cur, i - 5));
  let run = deposits.filter(d => monthKey(d.date) < months[0]).reduce((a, d) => a + d.cents, 0);
  const series = months.map(mk => {
    run += deposits.filter(d => monthKey(d.date) === mk).reduce((a, d) => a + d.cents, 0);
    return run;
  });
  const thisMonth = deposits.filter(d => monthKey(d.date) === cur).reduce((a, d) => a + d.cents, 0);
  const max = Math.max(100, ...series) / 100;
  const nice = Math.ceil(max / 100) * 100 || 100;
  const W = 290, H = 130, pl = 32;
  const x = (i: number) => pl + i * ((W - pl - 8) / 5);
  const y = (dollars: number) => H - 20 - (dollars / nice) * (H - 36);
  const path = series.map((c, i) => `${i ? 'L' : 'M'}${x(i)} ${y(c / 100)}`).join('');
  const grid = [0, nice / 2, nice].map(n => `<line x1="${pl}" x2="${W}" y1="${y(n)}" y2="${y(n)}" stroke="#2A3348"/><text x="${pl - 4}" y="${y(n) + 3}" text-anchor="end" style="font-family:var(--mono)" font-size="8" fill="#93A3B8">${n >= 1000 ? (n / 1000) + 'k' : Math.round(n)}</text>`).join('');
  const labs = months.map((mk, i) => `<text x="${x(i)}" y="${H - 5}" text-anchor="middle" style="font-family:var(--mono)" font-size="8" fill="#93A3B8">${mon3(mk)}</text>`).join('');
  const dots = series.map((c, i) => `<circle cx="${x(i)}" cy="${y(c / 100)}" r="${i === 5 ? 5 : 3.5}" fill="${i === 5 ? '#7DFFD2' : '#141824'}" stroke="#3DFFC2" stroke-width="2"/>`).join('');
  const hits = series.map((_, i) => `<rect class="hit" data-i="${i}" x="${x(i) - 22}" y="0" width="44" height="${H - 18}" fill="transparent"/>`).join('');
  const last = series[5] / 100;

  const st = monthStats(store, cur);
  const left = store.settings().budgetCents - st.total;
  const swept = store.getFlag('sweep:' + cur) === '1';
  const rain = goals.find(g => g.id === 'g3') ?? goals[0];
  const lastDay = today.slice(0, 7) === cur && Number(today.slice(8)) === st.days;
  const sweep = swept
    ? `<div class="note">${monthName(cur)}’s leftover is already tucked into ${esc(rain?.name ?? 'savings')} ✿</div>`
    : lastDay && left > 0
      ? `<div class="note">whatever’s left of ${monthName(cur)}’s budget moves here today</div><button class="addg" data-act="sweep" style="margin-top:10px">Move ${money(left)} into ${esc(rain?.name ?? 'savings')}</button>`
      : `<div class="note">whatever’s left of ${monthName(cur)}’s budget moves here on ${mon3(cur)} ${st.days}</div>`;

  const form = adding ? `<form id="goalform" data-form="goal" style="margin-top:8px">
      <div class="field"><label for="g-name">Goal</label><input class="inp" id="g-name" maxlength="32" placeholder="e.g. Weekend away" value="${esc(draft.name)}"></div>
      <div class="field"><label for="g-target">Target</label><input class="inp mono" id="g-target" inputmode="decimal" placeholder="200" value="${esc(draft.target)}"></div>
      <div class="field"><label for="g-emoji">Emoji</label><input class="inp" id="g-emoji" maxlength="4" value="${esc(draft.emoji)}" style="width:72px"></div>
      <button class="btn block" type="submit">Save goal</button></form>` : `<button class="addg" data-act="goalform">+ New goal</button>`;

  const html = `${head('saved')}
    <div class="card"><div class="jarrow"><svg class="s" viewBox="0 0 60 60" aria-hidden="true" style="filter:drop-shadow(0 2px 3px rgba(20,60,40,.25))">${STICKERS.saved.svg}</svg><div><div class="k">Total saved</div><div class="hero" style="font-size:32px">${money(total)}</div><div class="d down" style="font:600 12px var(--body)">▲ ${money(thisMonth)} this month</div></div></div>
      ${sweep}</div>
    <div class="card" id="saveline"><div class="ch-h"><h3>Savings over time</h3><span>${store.settings().currency} · 6 months</span></div>
      <svg class="chart" viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Savings over the last 6 months">${grid}<path d="${path}L${x(5)} ${y(0)}L${x(0)} ${y(0)}Z" fill="#3DFFC2" opacity=".16"/><path d="${path}" fill="none" stroke="#3DFFC2" stroke-width="2.4" stroke-linejoin="round"/>${dots}<text x="${x(5) - 8}" y="${y(last) - 8}" text-anchor="end" style="font-family:var(--mono)" font-size="9" font-weight="600" fill="#E9FFF6">${money(series[5])}</text>${hits}${labs}</svg>
      <div class="tip"></div></div>
    <div class="card"><div class="ch-h"><h3>Goals</h3><span>${goals.length} active</span></div>
      ${goals.map(g => {
        const have = savedOf(g.id);
        const pct = Math.min(100, g.targetCents ? have / g.targetCents * 100 : 0);
        return `<button class="goal" data-act="deposit" data-id="${g.id}"><span class="e">${g.emoji}</span><div class="b"><div>${esc(g.name)}<span>${money(have)} / ${money(g.targetCents)}</span></div><div class="prog"><i style="width:${pct}%"></i></div></div></button>`;
      }).join('')}${form}</div>`;

  return {
    html, tab: 'saved', after: root => {
      const card = root.querySelector<HTMLElement>('#saveline');
      if (!card) return;
      bindTips(card, el => {
        const i = Number((el as HTMLElement).dataset.i);
        return `${mon3(months[i])} · ${money(series[i])}`;
      });
      const f = root.querySelector('#goalform');
      f?.querySelectorAll('input').forEach(inp => inp.addEventListener('input', () => {
        draft = {
          emoji: (f.querySelector<HTMLInputElement>('#g-emoji')?.value ?? draft.emoji),
          name: f.querySelector<HTMLInputElement>('#g-name')?.value ?? '',
          target: f.querySelector<HTMLInputElement>('#g-target')?.value ?? '',
        };
      }));
    },
  };
}
