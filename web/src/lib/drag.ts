import { actions, store } from '../app';

const THRESH = 8;
let swallowClick = false;
let swallowTimer = 0;

/** A drag is not a click. The click that follows pointerup is ignored, and only that click. */
function armSwallow() {
  swallowClick = true;
  window.clearTimeout(swallowTimer);
  swallowTimer = window.setTimeout(() => { swallowClick = false; }, 700);
}

document.addEventListener('pointerdown', () => { swallowClick = false; }, true);

export function takeSwallowClick(): boolean {
  if (!swallowClick) return false;
  swallowClick = false;
  window.clearTimeout(swallowTimer);
  return true;
}

function clamp(n: number): number {
  return Math.round(Math.min(94, Math.max(6, n)) * 10) / 10;
}

function centerPct(photo: HTMLElement, clientX: number, clientY: number, grabX = 0, grabY = 0) {
  const r = photo.getBoundingClientRect();
  return {
    x: clamp(((clientX - grabX - r.left) / Math.max(1, r.width)) * 100),
    y: clamp(((clientY - grabY - r.top) / Math.max(1, r.height)) * 100),
  };
}

/** Hide the ghost while hit-testing. It is position:fixed and can sit above the photo. */
function photoAt(x: number, y: number): HTMLElement | null {
  const ghost = document.querySelector('.drag-ghost');
  if (ghost instanceof HTMLElement) ghost.hidden = true;
  let found: HTMLElement | null = null;
  for (const el of document.elementsFromPoint(x, y)) {
    if (!(el instanceof Element)) continue;
    const ph = el.closest('.ph');
    if (ph instanceof HTMLElement) { found = ph; break; }
  }
  if (ghost instanceof HTMLElement) ghost.hidden = false;
  return found;
}

function photoForDrop(x: number, y: number, last: HTMLElement | null): HTMLElement | null {
  const hit = (x === 0 && y === 0) ? null : photoAt(x, y);
  if (hit) return hit;
  if (!last) return null;
  if (x === 0 && y === 0) return last;
  const r = last.getBoundingClientRect();
  if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return last;
  return null;
}

interface Point { x: number; y: number }

function usablePoint(x: number, y: number, last: Point | null): Point {
  if ((x === 0 && y === 0) && last) return last;
  return { x, y };
}

/**
 * iOS Safari decides to scroll on the first touchmove unless touchstart already
 * called preventDefault. Doing it later, or toggling overflow mid-gesture, lets
 * the feed slide away and cancels the pointer before the sticker can drop.
 */
function claimTouch(e: TouchEvent) {
  if (e.touches.length !== 1) return;
  if (e.cancelable) e.preventDefault();
}

document.addEventListener('touchstart', e => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  if (!t.closest('[data-sticker-src], .stuck.mine')) return;
  claimTouch(e);
}, { capture: true, passive: false });

function trackTouch(start: Point, move: (p: Point) => void, up: (p: Point) => void) {
  let last = start;
  const onMove = (ev: TouchEvent) => {
    const t = ev.touches[0] || ev.changedTouches[0];
    if (!t) return;
    if (ev.cancelable) ev.preventDefault();
    last = { x: t.clientX, y: t.clientY };
    move(last);
  };
  const onEnd = (ev: TouchEvent) => {
    window.removeEventListener('touchmove', onMove);
    window.removeEventListener('touchend', onEnd);
    window.removeEventListener('touchcancel', onEnd);
    const t = ev.changedTouches[0];
    const raw = t ? { x: t.clientX, y: t.clientY } : last;
    up(usablePoint(raw.x, raw.y, last));
  };
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onEnd);
  window.addEventListener('touchcancel', onEnd);
}

function trackPointer(pid: number, start: Point, move: (p: Point) => void, up: (p: Point) => void) {
  let last = start;
  const onMove = (ev: PointerEvent) => {
    if (ev.pointerId !== pid) return;
    last = { x: ev.clientX, y: ev.clientY };
    move(last);
  };
  const onEnd = (ev: PointerEvent) => {
    if (ev.pointerId !== pid) return;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onEnd);
    window.removeEventListener('pointercancel', onEnd);
    up(usablePoint(ev.clientX, ev.clientY, last));
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onEnd);
}

function ghostAt(ghost: HTMLElement | null, source: HTMLElement, p: Point): HTMLElement {
  let g = ghost;
  if (!g) {
    g = document.createElement('div');
    g.className = 'drag-ghost';
    g.innerHTML = source.querySelector('svg')?.outerHTML ?? '';
    document.body.append(g);
  }
  g.style.left = p.x + 'px';
  g.style.top = p.y + 'px';
  document.querySelectorAll('.ph.drop-hot').forEach(n => n.classList.remove('drop-hot'));
  photoAt(p.x, p.y)?.classList.add('drop-hot');
  return g;
}

function clearHot(ghost: HTMLElement | null) {
  ghost?.remove();
  document.querySelectorAll('.ph.drop-hot').forEach(n => n.classList.remove('drop-hot'));
}

let touchOwns = false;

function beginTray(btn: HTMLElement, start: Point, ownTap: boolean, track: (move: (p: Point) => void, up: (p: Point) => void) => void) {
  let ghost: HTMLElement | null = null;
  let dragged = false;
  let lastPhoto: HTMLElement | null = null;
  track(p => {
    if (!dragged && Math.hypot(p.x - start.x, p.y - start.y) < THRESH) return;
    dragged = true;
    ghost = ghostAt(ghost, btn, p);
    const ph = photoAt(p.x, p.y);
    if (ph) lastPhoto = ph;
  }, p => {
    clearHot(ghost);
    touchOwns = false;
    const sticker = btn.dataset.k;
    const fromPost = btn.dataset.id;
    if (!sticker || !fromPost) return;
    if (!dragged) {
      // A finger never gets a click after preventDefault. A mouse click still will.
      if (!ownTap) return;
      actions.react?.(btn, new Event('click'));
      btn.dataset.suppress = '1';
      armSwallow();
      return;
    }
    btn.dataset.suppress = '1';
    armSwallow();
    const ph = photoForDrop(p.x, p.y, lastPhoto);
    const postId = ph?.dataset.post;
    if (!ph || !postId) return;
    const pos = centerPct(ph, p.x, p.y);
    void store.placeReaction(postId, sticker, pos.x, pos.y);
  });
}

function onTrayTouch(e: TouchEvent) {
  if (e.touches.length !== 1) return;
  touchOwns = true;
  claimTouch(e);
  const t = e.touches[0];
  const start = { x: t.clientX, y: t.clientY };
  beginTray(e.currentTarget as HTMLElement, start, true, (move, up) => trackTouch(start, move, up));
}

function onTrayPointer(e: PointerEvent) {
  if (touchOwns || e.pointerType !== 'mouse' || e.button !== 0) return;
  const btn = e.currentTarget as HTMLElement;
  const start = { x: e.clientX, y: e.clientY };
  try { btn.setPointerCapture(e.pointerId); } catch { /* already released */ }
  beginTray(btn, start, false, (move, up) => trackPointer(e.pointerId, start, move, up));
}

function beginStuck(el: HTMLElement, start: Point, track: (move: (p: Point) => void, up: (p: Point) => void) => void) {
  const photo = el.closest('.ph');
  if (!(photo instanceof HTMLElement)) return;
  const rect = photo.getBoundingClientRect();
  const cx = rect.left + (parseFloat(el.style.getPropertyValue('--x')) / 100) * rect.width;
  const cy = rect.top + (parseFloat(el.style.getPropertyValue('--y')) / 100) * rect.height;
  const grabX = start.x - cx;
  const grabY = start.y - cy;
  let dragged = false;
  let last = start;
  track(p => {
    last = p;
    if (!dragged && Math.hypot(p.x - start.x, p.y - start.y) < THRESH) return;
    dragged = true;
    const pos = centerPct(photo, p.x, p.y, grabX, grabY);
    el.style.setProperty('--x', pos.x + '%');
    el.style.setProperty('--y', pos.y + '%');
    el.classList.add('dragging');
  }, p => {
    armSwallow();
    const postId = el.dataset.post;
    const sticker = el.dataset.k;
    if (!postId || !sticker) return;
    const at = usablePoint(p.x, p.y, last);
    if (dragged) {
      const pos = centerPct(photo, at.x, at.y, grabX, grabY);
      void store.placeReaction(postId, sticker, pos.x, pos.y);
    } else {
      void store.removeReaction(postId, sticker);
    }
  });
}

function onStuckTouch(e: TouchEvent) {
  if (e.touches.length !== 1) return;
  touchOwns = true;
  claimTouch(e);
  e.stopPropagation();
  const t = e.touches[0];
  const start = { x: t.clientX, y: t.clientY };
  beginStuck(e.currentTarget as HTMLElement, start, (move, up) => {
    trackTouch(start, move, p => { touchOwns = false; up(p); });
  });
}

function onStuckPointer(e: PointerEvent) {
  if (touchOwns || e.pointerType !== 'mouse' || e.button !== 0) return;
  e.stopPropagation();
  const el = e.currentTarget as HTMLElement;
  const start = { x: e.clientX, y: e.clientY };
  try { el.setPointerCapture(e.pointerId); } catch { /* already released */ }
  beginStuck(el, start, (move, up) => trackPointer(e.pointerId, start, move, up));
}

/** Mouse uses pointers. A finger uses touch so the feed cannot scroll the gesture away. */
export function bindStickerDrag(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('[data-sticker-src]').forEach(btn => {
    btn.addEventListener('touchstart', onTrayTouch, { passive: false });
    btn.addEventListener('pointerdown', onTrayPointer);
  });
  root.querySelectorAll<HTMLElement>('.stuck.mine').forEach(el => {
    el.addEventListener('touchstart', onStuckTouch, { passive: false });
    el.addEventListener('pointerdown', onStuckPointer);
    el.addEventListener('click', ev => { takeSwallowClick(); ev.preventDefault(); ev.stopPropagation(); });
    el.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      ev.stopPropagation();
      const postId = el.dataset.post, sticker = el.dataset.k;
      if (postId && sticker) void store.removeReaction(postId, sticker);
    });
  });
}
