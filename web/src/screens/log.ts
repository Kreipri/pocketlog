import { actions, back, go, hooks, scroll, store } from '../app';
import { CATS, type CatKey } from '../data/types';
import { dayKey, esc, money } from '../lib/format';
import { sticker } from '../lib/stickers';
import { pointsFor, streak } from '../data/selectors';

interface Draft { photo: Blob | null; preview: string; amount: string; item: string; cat: CatKey; caption: string; priv: boolean; date: string }
let d: Draft;
const fresh = (): Draft => ({ photo: null, preview: '', amount: '', item: '', cat: 'food', caption: '', priv: false, date: dayKey(store.now()) });

/** Downscale a camera photo so it stays small in local storage. */
async function shrink(file: File, max = 1100): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('blob')), 'image/jpeg', 0.82));
  } catch { return file; }
}

export function openLog() {
  d = fresh();
  render();
}
function valid() { const n = parseFloat(d.amount.replace(',', '.')); return isFinite(n) && n > 0 && n < 1e7; }

function render() {
  const today = dayKey(store.now());
  const photo = d.preview
    ? `<div class="photo-prev"><img src="${d.preview}" alt="Your photo"><button type="button" data-act="logphoto-clear" aria-label="Remove photo">✕</button></div>`
    : `<div class="photo-box"><p>add a photo and it becomes a receipt post ✿ (optional)</p><div class="acts"><label>📷 Take photo<input type="file" accept="image/*" capture="environment" data-file></label><label>🖼 Choose file<input type="file" accept="image/*" data-file></label></div></div>`;
  hooks.sheet(`<div class="sheet-h"><h2>log a spend</h2><button class="ib" data-act="logclose" aria-label="Close">✕</button></div>
  <form class="sheet-b" data-form="log" novalidate>
    ${photo}
    <div class="amt-box"><div class="k">Amount</div><div class="big">$<input id="l-amt" inputmode="decimal" placeholder="0.00" value="${esc(d.amount)}" aria-label="Amount in dollars" autocomplete="off"></div></div>
    <div class="field"><label for="l-item">What was it?</label><input class="inp" id="l-item" placeholder="e.g. Poke bowl" value="${esc(d.item)}" maxlength="40" autocomplete="off"></div>
    <div class="lbl" style="margin-bottom:6px">Category</div>
    <div class="catpick" role="group" aria-label="Category">${CATS.map(c => `<button type="button" data-act="logcat" data-k="${c.k}" class="${d.cat === c.k ? 'on' : ''}" aria-pressed="${d.cat === c.k}"><i style="background:${c.c}"></i>${c.n}</button>`).join('')}</div>
    <div class="field"><label for="l-cap">Caption (optional)</label><input class="inp cap-in" id="l-cap" placeholder="say something about it…" value="${esc(d.caption)}" maxlength="120" autocomplete="off"></div>
    <div class="box"><div class="row-sw"><div>Hide amount from friends<small>Only you see the number. Friends see 🔒 private.</small></div><button type="button" class="sw" role="switch" aria-checked="${d.priv}" aria-label="Hide amount from friends" data-act="logpriv"></button></div></div>
    <div class="field"><label for="l-date">Date</label><input class="inp" type="date" id="l-date" value="${d.date}" max="${today}"></div>
    <div class="lbl" style="margin-bottom:10px">${d.date === today ? 'On time: +5 points' : 'Late logs still count, just no on-time bonus'} · photo +5</div>
    <button class="btn block" type="submit" ${valid() ? '' : 'disabled'}>Log it ${valid() ? '· ' + money(Math.round(parseFloat(d.amount.replace(',', '.')) * 100)) : ''}</button>
  </form>`, true);
  bind();
}
function bind() {
  const sh = document.querySelector('.sheet')!;
  const sync = () => {
    d.amount = (sh.querySelector<HTMLInputElement>('#l-amt')!).value.replace(/[^0-9.,]/g, '');
    d.item = sh.querySelector<HTMLInputElement>('#l-item')!.value;
    d.caption = sh.querySelector<HTMLInputElement>('#l-cap')!.value;
    d.date = sh.querySelector<HTMLInputElement>('#l-date')!.value || dayKey(store.now());
  };
  sh.querySelectorAll<HTMLInputElement>('input:not([type=file])').forEach(i => i.addEventListener('input', () => {
    sync();
    const btn = sh.querySelector<HTMLButtonElement>('button[type=submit]')!;
    btn.disabled = !valid();
    btn.textContent = valid() ? `Log it · ${money(Math.round(parseFloat(d.amount.replace(',', '.')) * 100))}` : 'Log it';
  }));
  sh.querySelectorAll<HTMLInputElement>('input[data-file]').forEach(i => i.addEventListener('change', async () => {
    const f = i.files?.[0]; if (!f) return; sync();
    d.photo = await shrink(f);
    d.preview = URL.createObjectURL(d.photo);
    render();
  }));
  (sh as HTMLElement).dataset.bound = '1';
}
const keep = (fn: () => void) => () => { const sh = document.querySelector('.sheet'); if (sh) { fn(); render(); } };
function syncNow() {
  const sh = document.querySelector('.sheet'); if (!sh) return;
  d.amount = (sh.querySelector<HTMLInputElement>('#l-amt'))?.value ?? d.amount;
  d.item = sh.querySelector<HTMLInputElement>('#l-item')?.value ?? d.item;
  d.caption = sh.querySelector<HTMLInputElement>('#l-cap')?.value ?? d.caption;
  d.date = sh.querySelector<HTMLInputElement>('#l-date')?.value ?? d.date;
}
actions.logclose = () => { hooks.sheet(null); if (location.hash === '#/log') back('#/feed'); };
actions.logcat = el => { syncNow(); keep(() => { d.cat = el.dataset.k as CatKey; })(); };
actions.logpriv = () => { syncNow(); keep(() => { d.priv = !d.priv; })(); };
actions['logphoto-clear'] = () => { syncNow(); keep(() => { d.photo = null; d.preview = ''; })(); };

export async function submitLog() {
  syncNow();
  if (!valid()) return;
  const cents = Math.round(parseFloat(d.amount.replace(',', '.')) * 100);
  const cat = CATS.find(c => c.k === d.cat)!;
  const before = streak(store).count;
  const p = await store.addEntry({ item: d.item.trim() || cat.n, cents, category: d.cat, caption: d.caption.trim(), private: d.priv, date: d.date, photoBlob: d.photo });
  hooks.sheet(null);
  scroll.top = true;
  go('#/feed');
  const after = streak(store).count;
  hooks.toast(`${sticker('saved')}<div><b>+${pointsFor(p)} pts</b> · logged ${esc(p.item.toLowerCase())}${p.photo ? ' with a photo' : ''}${after > before && after >= 2 ? `<br>${after}-day streak, keep it going` : ''}</div>`);
  document.querySelector('.scroll')?.scrollTo({ top: 0 });
}
