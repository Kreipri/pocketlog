import { actions, back, hooks, store, type Screen } from '../app';
import { avatar } from '../lib/avatars';
import { esc, ago } from '../lib/format';
import { ICON, receiptCard, stickerButtons } from '../ui';
import { renderSticker } from '../lib/stickers';
import { lastPop, setPop } from './feed';
import { openLog } from './log';
import { pointsFor } from '../data/selectors';

let asFriend = false;
let curId = '';
let draft = '';
let scrollEnd = false;
let armId = '';

actions.viewas = el => { asFriend = el.dataset.v === 'friend'; hooks.rerender(); };
actions.editpost = () => { if (curId) openLog(curId); };
actions.setprivate = el => { const p = store.post(curId); if (p) void store.setPrivate(curId, !p.private); void el; };
actions.delete = () => {
  if (armId !== curId) { armId = curId; hooks.rerender(); return; }
  armId = '';
  void store.deleteEntry(curId).then(() => back('#/feed'));
};
actions.back = el => back(el.dataset.to ?? '#/feed');
actions.comment = () => {
  const inp = document.querySelector<HTMLInputElement>('#cin');
  const t = inp?.value.trim();
  if (!t) return;
  draft = ''; scrollEnd = true;
  void store.addComment(curId, t);
};

export function postScreen(id: string): Screen {
  if (id !== curId) { curId = id; asFriend = false; draft = ''; armId = ''; }
  const p = store.post(id);
  if (!p) return { html: `<div class="back"><button class="ib" data-act="back" aria-label="Back">${ICON.back}</button>Post</div><div class="empty">this receipt is gone ✿</div>`, bare: true };
  const mine = p.userId === 'me';
  const pop = lastPop?.id === id ? lastPop.k : null;
  setPop(null);
  const title = mine ? 'Your post' : `${esc(store.userName(p.userId))}’s post`;
  const meta = mine ? (asFriend ? 'seen as a friend' : 'seen as you') : 'seen as a friend';
  const owner = mine ? `<div class="owner"><div><div class="k" style="margin-bottom:6px">Preview</div><div class="seg" role="group" aria-label="Preview as"><button class="${asFriend ? '' : 'on'}" data-act="viewas" data-v="me" aria-pressed="${!asFriend}">As you</button><button class="${asFriend ? 'on' : ''}" data-act="viewas" data-v="friend" aria-pressed="${asFriend}">As a friend</button></div></div>
    <div class="row-sw"><div>Hide amount from friends<small>Friends see “🔒 private” instead of the number.</small></div><button class="sw" role="switch" aria-checked="${p.private}" aria-label="Hide amount from friends" data-act="setprivate"></button></div>
    <div class="lbl">+${pointsFor(p)} points earned</div>
    <button class="btn block" type="button" data-act="editpost">Edit this receipt</button>
    <button class="linkbtn" data-act="delete">${armId === p.id ? 'Tap again to delete' : 'Delete this receipt'}</button></div>` : '';
  const tray = `<div class="tray"><h4>stick a reaction</h4><p class="draghint">Drag one onto the photo. Tap a sticker that’s already there to peel it off.</p><div class="row">${stickerButtons(p.id, true)}</div></div>`;
  const rx = p.reactions.map(r => `<span>${avatar(r.userId, '')}${r.userId === 'me' ? 'You' : esc(store.userName(r.userId))}${renderSticker(r.sticker, 's')}</span>`).join('');
  const cms = p.comments.map(c => `<div class="c">${avatar(c.userId, '')}<div class="b"><b>${c.userId === 'me' ? 'You' : esc(store.userName(c.userId))}</b>${esc(c.text)}<small>${ago(c.at, store.now().getTime())}</small></div></div>`).join('');
  const html = `<div class="back"><button class="ib" data-act="back" aria-label="Back">${ICON.back}</button>${title}<span class="meta">${meta}</span></div>
    ${receiptCard(p, { open: true, asFriend: mine ? asFriend : false, pop })}${owner}${tray}
    ${rx ? `<div class="who-st">${rx}</div>` : ''}
    <div class="comments"><h4>comments · ${p.comments.length}</h4>${cms || '<div class="empty" style="padding:12px 0">no comments yet, say something nice ✿</div>'}</div>`;
  const fixed = `<form class="compose" data-form="comment">${avatar('me', '')}<input id="cin" placeholder="Say something nice…" aria-label="Comment" autocomplete="off" value="${esc(draft)}" maxlength="280"><button type="submit">Send</button></form>`;
  return { html, bare: true, fixed, after: root => {
    const inp = root.querySelector<HTMLInputElement>('#cin');
    inp?.addEventListener('input', () => { draft = inp.value; });
    if (scrollEnd) { scrollEnd = false; const sc = root.querySelector('.scroll'); if (sc) sc.scrollTop = sc.scrollHeight; }
  } };
}
