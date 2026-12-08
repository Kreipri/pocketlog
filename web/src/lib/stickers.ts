// Die-cut sticker reactions, ported from the design prototype.
export type StickerKey = 'love' | 'worth' | 'oops' | 'yum' | 'saved' | 'same';
const OUT = 'stroke="#fff" stroke-width="6" stroke-linejoin="round" paint-order="stroke"';
const face = (x: number, y: number) => `<g transform="translate(${x} ${y})"><circle cx="-4" cy="0" r="1.6" fill="#1D2B24"/><circle cx="4" cy="0" r="1.6" fill="#1D2B24"/><path d="M-2.4 3Q0 5.2 2.4 3" fill="none" stroke="#1D2B24" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="-7" cy="3" rx="2" ry="1.2" fill="#FF7A9C" opacity=".6"/><ellipse cx="7" cy="3" rx="2" ry="1.2" fill="#FF7A9C" opacity=".6"/></g>`;

export const STICKERS: Record<StickerKey, { label: string; svg: string }> = {
  love: { label: 'love it', svg: `<path d="M30 52C28 50.5 8 38 8 23.5 8 15.5 13.5 10.5 20 10.5c4.5 0 8 2.6 10 6.2 2-3.6 5.5-6.2 10-6.2 6.5 0 12 5 12 13 0 14.5-20 27-22 28.5Z" fill="#FF8FB1" ${OUT}/>${face(30, 28)}<path d="M47 8l1.6 3.6 3.6 1.6-3.6 1.6L47 18.4l-1.6-3.6-3.6-1.6 3.6-1.6Z" fill="#FFD84D" ${OUT.replace('"6"', '"3"')}/>` },
  worth: { label: 'worth it', svg: `<path d="M30 6l6.6 14.2 15.4 1.8-11.4 10.5 3.1 15.3L30 40.2 16.3 47.8l3.1-15.3L8 22l15.4-1.8Z" fill="#FFD84D" ${OUT}/>${face(30, 28)}` },
  oops: { label: 'oops', svg: `<path d="M30 6C30 6 12 27 12 37a18 18 0 0 0 36 0C48 27 30 6 30 6Z" fill="#8FD3FF" ${OUT}/>${face(30, 38)}<path d="M21 31q1-5 4-8" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/>` },
  yum: { label: 'yum', svg: `<path d="M30 7C35 7 52 37 52 44c0 6-6 8-22 8S8 50 8 44C8 37 25 7 30 7Z" fill="#FFFDF5" ${OUT}/><path d="M30 7C35 7 52 37 52 44c0 6-6 8-22 8S8 50 8 44C8 37 25 7 30 7Z" fill="none" stroke="#E6DDC8" stroke-width="1.2"/><rect x="21" y="38" width="18" height="14" rx="2" fill="#1D2B24"/>${face(30, 31)}` },
  saved: { label: 'saved!', svg: `<circle cx="30" cy="30" r="21" fill="#1FA77A" ${OUT}/><circle cx="30" cy="30" r="16" fill="none" stroke="#9EE6C4" stroke-width="2" stroke-dasharray="3 3"/>${face(30, 26)}<text x="30" y="45" text-anchor="middle" font-family="Gluten" font-weight="900" font-size="11" fill="#FFD84D">$</text>` },
  same: { label: 'same', svg: `<path d="M8 14a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H26l-10 9v-9h-2a6 6 0 0 1-6-6Z" fill="#C8B6FF" ${OUT}/><text x="30" y="30" text-anchor="middle" font-family="Gluten" font-weight="900" font-size="14" fill="#1D2B24">same!</text>` },
};
export const STICKER_KEYS = Object.keys(STICKERS) as StickerKey[];

export function sticker(k: StickerKey, cls = ''): string {
  return `<svg viewBox="0 0 60 60" class="${cls}" aria-hidden="true" style="filter:drop-shadow(0 2px 3px rgba(20,60,40,.25))">${STICKERS[k].svg}</svg>`;
}
// where each sticker lands on a photo: [left %, top %, tilt deg]
export const SPOTS: Record<StickerKey, [number, number, number]> = {
  yum: [70, 58, -10], worth: [80, 38, 12], oops: [4, 58, -8], same: [76, 60, 8], love: [6, 8, 10], saved: [78, 54, 10],
};
