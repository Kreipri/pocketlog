// Die-cut sticker reactions, ported from the design prototype.
export type StickerKey = 'love' | 'worth' | 'oops' | 'yum' | 'saved' | 'same';
const OUT = 'stroke="#fff" stroke-width="6" stroke-linejoin="round" paint-order="stroke"';
const face = (x: number, y: number) => `<g transform="translate(${x} ${y})"><circle cx="-4" cy="0" r="1.6" fill="#3B2C24"/><circle cx="4" cy="0" r="1.6" fill="#3B2C24"/><path d="M-2.4 3Q0 5.2 2.4 3" fill="none" stroke="#3B2C24" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="-7" cy="3" rx="2" ry="1.2" fill="#F29BB2" opacity=".75"/><ellipse cx="7" cy="3" rx="2" ry="1.2" fill="#F29BB2" opacity=".75"/></g>`;

export const STICKERS: Record<StickerKey, { label: string; svg: string }> = {
  love: { label: 'love it', svg: `<path d="M30 52C28 50.5 8 38 8 23.5 8 15.5 13.5 10.5 20 10.5c4.5 0 8 2.6 10 6.2 2-3.6 5.5-6.2 10-6.2 6.5 0 12 5 12 13 0 14.5-20 27-22 28.5Z" fill="#F29BB2" ${OUT}/>${face(30, 28)}<path d="M47 8l1.6 3.6 3.6 1.6-3.6 1.6L47 18.4l-1.6-3.6-3.6-1.6 3.6-1.6Z" fill="#F5CE67" ${OUT.replace('"6"', '"3"')}/>` },
  worth: { label: 'worth it', svg: `<path d="M30 6l6.6 14.2 15.4 1.8-11.4 10.5 3.1 15.3L30 40.2 16.3 47.8l3.1-15.3L8 22l15.4-1.8Z" fill="#F5CE67" ${OUT}/>${face(30, 28)}` },
  oops: { label: 'oops', svg: `<path d="M30 6C30 6 12 27 12 37a18 18 0 0 0 36 0C48 27 30 6 30 6Z" fill="#94C5EC" ${OUT}/>${face(30, 38)}<path d="M21 31q1-5 4-8" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/>` },
  yum: { label: 'yum', svg: `<path d="M30 7C35 7 52 37 52 44c0 6-6 8-22 8S8 50 8 44C8 37 25 7 30 7Z" fill="#FCF8F0" ${OUT}/><path d="M30 7C35 7 52 37 52 44c0 6-6 8-22 8S8 50 8 44C8 37 25 7 30 7Z" fill="none" stroke="#DFD0B8" stroke-width="1.2"/><rect x="21" y="38" width="18" height="14" rx="2" fill="#3B2C24"/>${face(30, 31)}` },
  saved: { label: 'saved!', svg: `<circle cx="30" cy="30" r="21" fill="#578E6F" ${OUT}/><circle cx="30" cy="30" r="16" fill="none" stroke="#C5E2CE" stroke-width="2" stroke-dasharray="3 3"/>${face(30, 26)}<text x="30" y="45" text-anchor="middle" font-family="Gluten" font-weight="900" font-size="11" fill="#F5CE67">$</text>` },
  same: { label: 'same', svg: `<path d="M8 14a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H26l-10 9v-9h-2a6 6 0 0 1-6-6Z" fill="#C7B2ED" ${OUT}/><text x="30" y="30" text-anchor="middle" font-family="Gluten" font-weight="900" font-size="14" fill="#3B2C24">same!</text>` },
};
export const STICKER_KEYS = Object.keys(STICKERS) as StickerKey[];

export function sticker(k: StickerKey, cls = ''): string {
  return `<svg viewBox="0 0 60 60" class="${cls}" aria-hidden="true" style="filter:drop-shadow(0 2px 3px rgba(78,55,36,.22))">${STICKERS[k].svg}</svg>`;
}

/** Center of a sticker on a photo, as a percentage, plus tilt. Only stickers tilt. */
export const SPOTS: Record<StickerKey, [number, number, number]> = {
  love: [22, 24, 10], worth: [76, 30, 12], oops: [22, 72, -8], yum: [74, 66, -10], saved: [78, 48, 8], same: [64, 74, 8],
};

const customSrc = new Map<string, { url: string; name: string }>();
let clipSeq = 0;
const BLOB = 'M30 7C40 6 50 12 52 22C54 32 50 40 44 46C38 52 34 54 30 53C22 54 14 50 10 42C6 34 6 24 12 16C16 10 22 7 30 7Z';

export function isBuiltIn(id: string): id is StickerKey {
  return Object.prototype.hasOwnProperty.call(STICKERS, id);
}

export function setCustomStickers(list: { id: string; name: string; url?: string }[]) {
  customSrc.clear();
  for (const s of list) customSrc.set(s.id, { url: s.url ?? '', name: s.name });
}

export function stickerName(id: string): string {
  if (isBuiltIn(id)) return STICKERS[id].label;
  return customSrc.get(id)?.name || 'sticker';
}

export function defaultSpot(id: string): { x: number; y: number; tilt: number } {
  if (isBuiltIn(id)) {
    const [x, y, tilt] = SPOTS[id];
    return { x, y, tilt };
  }
  const n = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return { x: 58 + (n % 16), y: 48 + (n % 18), tilt: (n % 17) - 8 };
}

function customStickerSvg(url: string, cls: string): string {
  const id = 'cs' + (++clipSeq).toString(36);
  const href = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const art = href
    ? `<image href="${href}" x="8" y="8" width="44" height="44" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect x="14" y="14" width="32" height="32" rx="8" fill="#F5ECDC"/>`;
  return `<svg viewBox="0 0 60 60" class="${cls}" aria-hidden="true" style="filter:drop-shadow(0 2px 3px rgba(78,55,36,.22))"><defs><clipPath id="${id}"><path d="${BLOB}"/></clipPath></defs><path d="${BLOB}" fill="#fff"/><path d="${BLOB}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>${art}</svg>`;
}

/** Built-in die-cut, or a photo sticker with the same white edge. */
export function renderSticker(id: string, cls = ''): string {
  if (isBuiltIn(id)) return sticker(id, cls);
  return customStickerSvg(customSrc.get(id)?.url ?? '', cls);
}
