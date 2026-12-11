import { actions, back, go, hooks, scroll, store } from '../app';
import { CATS, type CatKey } from '../data/types';
import { dayKey, esc, money } from '../lib/format';
import { currencySymbol } from '../lib/currency';
import { sticker } from '../lib/stickers';
import { frameImage, type PhotoFrame } from '../lib/image';
import { budgetLocked, currentMode } from '../data/mode';
import { pointsFor, streak } from '../data/selectors';

interface Draft { photo: Blob | null; preview: string; amount: string; item: string; cat: CatKey; caption: string; priv: boolean; date: string }
let d: Draft;
let editing: string | null = null;
let source: Blob | null = null;
let frame: PhotoFrame = 'phone';
let photoTouched = false;
const fresh = (): Draft => ({ photo: null, preview: '', amount: '', item: '', cat: 'food', caption: '', priv: false, date: dayKey(store.now()) });

export function openLog(id?: string) {
  editing = null;
  source = null;
  frame = 'phone';
  photoTouched = false;
  d = fresh();
  if (id) {
    const p = store.post(id);
    if (p && p.userId === 'me') {
      editing = id;
      d = {
        photo: null,
        preview: p.photo ? (store.photoUrl(p.photo) ?? '') : '',
        amount: (p.cents / 100).toFixed(2),
        item: p.item,
        cat: p.category,
        caption: p.caption ?? '',
        priv: p.private,
        date: p.date,
      };
    }
  }
  render();
}
function valid() { const n = parseFloat(d.amount.replace(',', '.')); return isFinite(n) && n > 0 && n < 1e7; }

function render() {
  const today = dayKey(store.now());
  const photo = d.preview
    ? `<div class="photo-prev"><img class="${photoTouched ? frame : ''}" src="${d.preview}" alt="Your photo"><button type="button" data-act="logphoto-clear" aria-label="Remove photo">✕</button><div class="framepick" role="group" aria-label="Photo shape"><button type="button" data-act="logframe" data-frame="phone" class="${frame === 'phone' && photoTouched ? 'on' : ''}" aria-pressed="${frame === 'phone' && photoTouched}">Phone</button><button type="button" data-act="logframe" data-frame="square" class="${frame === 'square' && photoTouched ? 'on' : ''}" aria-pressed="${frame === 'square' && photoTouched}">Square</button></div><p class="framehint">Phone is the usual portrait shape. Square is 1:1. Tap the photo later to expand it.</p></div>`
    : `<div class="photo-box"><p>add a photo and it becomes a receipt post ✿ (optional)</p><div class="acts"><label>📷 Take photo<input type="file" accept="image/*" capture="environment" data-file></label><label>🖼 Choose file<input type="file" accept="image/*" data-file></label></div></div>`;
  const title = editing ? 'edit this receipt' : 'log a spend';
  const saveLabel = editing ? 'Save' : 'Log it';
  hooks.sheet(`<div class="sheet-h"><h2>${title}</h2><button class="ib" data-act="logclose" aria-label="Close">✕</button></div>
  <form class="sheet-b" data-form="log" novalidate>
    ${photo}
    <div class="amt-box"><div class="k">Amount</div><div class="big">${currencySymbol()}<input id="l-amt" inputmode="decimal" placeholder="0.00" value="${esc(d.amount)}" aria-label="Amount" autocomplete="off"></div></div>
    <div class="field"><label for="l-item">What was it?</label><input class="inp" id="l-item" placeholder="e.g. Poke bowl" value="${esc(d.item)}" maxlength="40" autocomplete="off"></div>
    <div class="lbl" style="margin-bottom:6px">Category</div>
    <div class="catpick" role="group" aria-label="Category">${CATS.map(c => `<button type="button" data-act="logcat" data-k="${c.k}" class="${d.cat === c.k ? 'on' : ''}" aria-pressed="${d.cat === c.k}"><i style="background:${c.c}"></i>${c.n}</button>`).join('')}</div>
    <div class="field"><label for="l-cap">Caption (optional)</label><input class="inp cap-in" id="l-cap" placeholder="say something about it…" value="${esc(d.caption)}" maxlength="120" autocomplete="off"></div>
    <div class="box"><div class="row-sw"><div>Hide amount from friends<small>Only you see the number. Friends see 🔒 private.</small></div><button type="button" class="sw" role="switch" aria-checked="${d.priv}" aria-label="Hide amount from friends" data-act="logpriv"></button></div></div>
    <div class="field"><label for="l-date">Date</label><input class="inp" type="date" id="l-date" value="${d.date}" max="${today}"></div>
    <div class="lbl" style="margin-bottom:10px">${d.date === today ? 'On time: +5 points' : 'Late logs still count, just no on-time bonus'} · photo +5</div>
    <button class="btn block" type="submit" ${valid() ? '' : 'disabled'}>${saveLabel}${valid() && !editing ? ' · ' + money(Math.round(parseFloat(d.amount.replace(',', '.')) * 100)) : ''}</button>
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
    const label = editing ? 'Save' : 'Log it';
    btn.textContent = valid() && !editing ? `${label} · ${money(Math.round(parseFloat(d.amount.replace(',', '.')) * 100))}` : label;
  }));
  sh.querySelectorAll<HTMLInputElement>('input[data-file]').forEach(i => i.addEventListener('change', async () => {
    const f = i.files?.[0]; if (!f) return; sync();
    source = f;
    photoTouched = true;
    frame = 'phone';
    if (d.preview.startsWith('blob:')) URL.revokeObjectURL(d.preview);
    d.photo = await frameImage(f, frame);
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
actions['logphoto-clear'] = () => {
  syncNow();
  if (d.preview.startsWith('blob:')) URL.revokeObjectURL(d.preview);
  keep(() => { source = null; photoTouched = true; d.photo = null; d.preview = ''; })();
};
actions.logframe = el => {
  const next: PhotoFrame = el.dataset.frame === 'square' ? 'square' : 'phone';
  void (async () => {
    syncNow();
    const raw = source ?? await existingPhoto();
    if (!raw) return;
    if (!source) source = raw;
    frame = next;
    photoTouched = true;
    if (d.preview.startsWith('blob:')) URL.revokeObjectURL(d.preview);
    d.photo = await frameImage(source, frame);
    d.preview = URL.createObjectURL(d.photo);
    render();
  })();
};

async function existingPhoto(): Promise<Blob | null> {
  if (!d.preview) return null;
  try {
    const res = await fetch(d.preview);
    return await res.blob();
  } catch {
    return null;
  }
}

export async function submitLog() {
  if (budgetLocked() || (currentMode() === 'budget' && store.isDemo())) return;
  syncNow();
  if (!valid()) return;
  const cents = Math.round(parseFloat(d.amount.replace(',', '.')) * 100);
  const cat = CATS.find(c => c.k === d.cat)!;
  const fields = { item: d.item.trim() || cat.n, cents, category: d.cat, caption: d.caption.trim(), private: d.priv, date: d.date, photoBlob: photoTouched ? d.photo : undefined };
  if (editing) {
    const id = editing;
    await store.updateEntry(id, fields);
    hooks.sheet(null);
    const sc = document.querySelector<HTMLElement>('.scroll');
    if (sc) sc.scrollTop = 0;
    hooks.toast(`<div>Saved ${esc(fields.item.toLowerCase())}</div>`);
    return;
  }
  const before = streak(store).count;
  const p = await store.addEntry(fields);
  hooks.sheet(null);
  scroll.top = true;
  go('#/feed');
  const after = streak(store).count;
  hooks.toast(`${sticker('saved')}<div><b>+${pointsFor(p)} pts</b> · logged ${esc(p.item.toLowerCase())}${p.photo ? ' with a photo' : ''}${after > before && after >= 2 ? `<br>${after}-day streak, keep it going` : ''}</div>`);
  document.querySelector('.scroll')?.scrollTo({ top: 0 });
}
