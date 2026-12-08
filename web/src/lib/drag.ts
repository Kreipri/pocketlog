import { store } from '../app';

const THRESH = 8;
let swallowClick = false;

export function takeSwallowClick(): boolean {
  if (!swallowClick) return false;
  swallowClick = false;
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

function photoAt(x: number, y: number): HTMLElement | null {
  for (const el of document.elementsFromPoint(x, y)) {
    if (!(el instanceof Element)) continue;
    const ph = el.closest('.ph');
    if (ph instanceof HTMLElement) return ph;
  }
  return null;
}

function track(pid: number, move: (ev: PointerEvent) => void, up: (ev: PointerEvent) => void) {
  const onMove = (ev: PointerEvent) => { if (ev.pointerId === pid) move(ev); };
  const onUp = (ev: PointerEvent) => {
    if (ev.pointerId !== pid) return;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    up(ev);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}

function onTrayDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const btn = e.currentTarget as HTMLElement;
  const startX = e.clientX, startY = e.clientY;
  let ghost: HTMLElement | null = null;
  let dragged = false;
  const move = (ev: PointerEvent) => {
    if (!dragged && Math.hypot(ev.clientX - startX, ev.clientY - startY) < THRESH) return;
    dragged = true;
    ev.preventDefault();
    if (!ghost) {
      ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.innerHTML = btn.querySelector('svg')?.outerHTML ?? '';
      document.body.append(ghost);
    }
    ghost.style.left = ev.clientX + 'px';
    ghost.style.top = ev.clientY + 'px';
    document.querySelectorAll('.ph.drop-hot').forEach(n => n.classList.remove('drop-hot'));
    photoAt(ev.clientX, ev.clientY)?.classList.add('drop-hot');
  };
  const up = (ev: PointerEvent) => {
    ghost?.remove();
    document.querySelectorAll('.ph.drop-hot').forEach(n => n.classList.remove('drop-hot'));
    if (!dragged) return;
    swallowClick = true;
    btn.dataset.suppress = '1';
    const ph = photoAt(ev.clientX, ev.clientY);
    const postId = ph?.dataset.post;
    const sticker = btn.dataset.k;
    if (!ph || !postId || !sticker) return;
    const pos = centerPct(ph, ev.clientX, ev.clientY);
    void store.placeReaction(postId, sticker, pos.x, pos.y);
  };
  try { btn.setPointerCapture(e.pointerId); } catch { /* already released */ }
  track(e.pointerId, move, up);
}

function onStuckDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  const el = e.currentTarget as HTMLElement;
  const photo = el.closest('.ph');
  if (!(photo instanceof HTMLElement)) return;
  const startX = e.clientX, startY = e.clientY;
  const rect = photo.getBoundingClientRect();
  const cx = rect.left + (parseFloat(el.style.getPropertyValue('--x')) / 100) * rect.width;
  const cy = rect.top + (parseFloat(el.style.getPropertyValue('--y')) / 100) * rect.height;
  const grabX = startX - cx;
  const grabY = startY - cy;
  let dragged = false;
  const move = (ev: PointerEvent) => {
    if (!dragged && Math.hypot(ev.clientX - startX, ev.clientY - startY) < THRESH) return;
    dragged = true;
    ev.preventDefault();
    const pos = centerPct(photo, ev.clientX, ev.clientY, grabX, grabY);
    el.style.setProperty('--x', pos.x + '%');
    el.style.setProperty('--y', pos.y + '%');
    el.classList.add('dragging');
  };
  const up = (ev: PointerEvent) => {
    swallowClick = true;
    const postId = el.dataset.post;
    const sticker = el.dataset.k;
    if (!postId || !sticker) return;
    if (ev.type === 'pointercancel') return;
    if (dragged) {
      const pos = centerPct(photo, ev.clientX, ev.clientY, grabX, grabY);
      void store.placeReaction(postId, sticker, pos.x, pos.y);
    } else {
      void store.removeReaction(postId, sticker);
    }
  };
  try { el.setPointerCapture(e.pointerId); } catch { /* already released */ }
  track(e.pointerId, move, up);
}

/** Pointer drag for the tray and for stickers already on a photo. A drag is not a peel. */
export function bindStickerDrag(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('[data-sticker-src]').forEach(btn => {
    btn.addEventListener('pointerdown', onTrayDown);
  });
  root.querySelectorAll<HTMLElement>('.stuck.mine').forEach(el => {
    el.addEventListener('pointerdown', onStuckDown);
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
