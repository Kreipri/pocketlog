// Illustrated avatars, ported from the design prototype.
export type HairStyle = 'bun' | 'bob' | 'curly' | 'beanie' | 'short' | 'pigtails';
export interface Look { bg: string; skin: string; hair: string; style: HairStyle; acc: string }

export const LOOKS: Record<string, Look> = {
  me: { bg: '#FFD84D', skin: '#F6C7A6', hair: '#3B2A22', style: 'bun', acc: '#FF8FB1' },
  mika: { bg: '#FF8FB1', skin: '#F2C29E', hair: '#1D1B1A', style: 'bob', acc: '#fff' },
  jo: { bg: '#8FD3FF', skin: '#9A6447', hair: '#2B1A12', style: 'curly', acc: '#FFD84D' },
  sam: { bg: '#C8B6FF', skin: '#E8B894', hair: '#7A4A2A', style: 'beanie', acc: '#1FA77A' },
  lou: { bg: '#9EE6C4', skin: '#FBD9C0', hair: '#C9733A', style: 'short', acc: '#FF8FB1' },
  rin: { bg: '#FFB38A', skin: '#F1C9A5', hair: '#5B3F8F', style: 'pigtails', acc: '#FFD84D' },
};

export const HAIR_STYLES: HairStyle[] = ['bun', 'bob', 'curly', 'beanie', 'short', 'pigtails'];
export const DEFAULT_LOOK: Look = { ...LOOKS.me };
const OTHER_LOOKS = Object.entries(LOOKS).filter(([id]) => id !== 'me').map(([, look]) => look);

/** A stable face for someone who has no saved look, so two names do not share one face. */
export function hashedLook(id: string): Look {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return OTHER_LOOKS[h % OTHER_LOOKS.length] ?? DEFAULT_LOOK;
}
export const SKIN_TONES = [...new Set(Object.values(LOOKS).map(l => l.skin))];
export const HAIR_COLOURS = [...new Set(Object.values(LOOKS).map(l => l.hair))];
export const ACCENT_COLOURS = [...new Set(Object.values(LOOKS).map(l => l.acc))];

let meLook: Look = { ...DEFAULT_LOOK };
const friendLooks = new Map<string, Look>();
export function setMeLook(look?: Partial<Look> | null) { meLook = { ...DEFAULT_LOOK, ...(look ?? {}) }; }
export function setFriendLooks(list: { id: string; look?: Partial<Look> | null }[]) {
  friendLooks.clear();
  for (const row of list) {
    if (row.look && typeof row.look.style === 'string') friendLooks.set(row.id, { ...DEFAULT_LOOK, ...row.look });
  }
}
export function currentMeLook(): Look { return meLook; }

export function renderLook(p: Look, cls = 'av'): string {
  let back = '', front = '', top = '';
  if (p.style === 'bob') { back = `<path d="M8 23Q8 8 20 8Q32 8 32 23V31H8Z" fill="${p.hair}"/>`; front = `<path d="M9 21Q10 10 20 10Q30 10 31 21Q26 15.5 21 16.5Q14 15 9 21Z" fill="${p.hair}"/>`; }
  if (p.style === 'bun') { top = `<circle cx="20" cy="8.5" r="5" fill="${p.hair}"/><circle cx="24" cy="6" r="1.8" fill="${p.acc}"/>`; front = `<path d="M9 22Q9 11 20 11Q31 11 31 22Q27 15.5 20 15.5Q13 15.5 9 22Z" fill="${p.hair}"/>`; }
  if (p.style === 'curly') { front = [[10, 18], [13, 13], [18, 10], [23, 10], [28, 13], [30, 18]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="${p.hair}"/>`).join(''); }
  if (p.style === 'beanie') { front = `<path d="M8.5 21Q8.5 7 20 7Q31.5 7 31.5 21Z" fill="${p.acc}"/><rect x="8" y="18" width="24" height="4.5" rx="2.2" fill="#147A58"/><circle cx="20" cy="6" r="3.2" fill="#fff"/>`; }
  if (p.style === 'short') { front = `<path d="M9 20Q9.5 9.5 20 9.5Q30.5 9.5 31 20Q29 14 23 14Q19 16 15 14Q11 15 9 20Z" fill="${p.hair}"/>`; }
  if (p.style === 'pigtails') { back = `<circle cx="7.5" cy="24" r="4.5" fill="${p.hair}"/><circle cx="32.5" cy="24" r="4.5" fill="${p.hair}"/>`; front = `<path d="M9 21Q9 10 20 10Q31 10 31 21Q24 13 20 17Q16 13 9 21Z" fill="${p.hair}"/><circle cx="9" cy="19.5" r="1.8" fill="${p.acc}"/><circle cx="31" cy="19.5" r="1.8" fill="${p.acc}"/>`; }
  return `<svg class="${cls}" viewBox="0 0 40 40" aria-hidden="true" data-style="${p.style}" data-skin="${p.skin}" data-hair="${p.hair}" data-acc="${p.acc}"><circle cx="20" cy="20" r="20" fill="${p.bg}"/>${back}<path d="M12 40Q12 32 20 32Q28 32 28 40Z" fill="#fff" opacity=".85"/><circle cx="20" cy="22.5" r="10.5" fill="${p.skin}"/>${top}${front}<circle cx="16.3" cy="23.5" r="1.3" fill="#1D2B24"/><circle cx="23.7" cy="23.5" r="1.3" fill="#1D2B24"/><ellipse cx="13.6" cy="26.6" rx="2" ry="1.2" fill="#FF7A9C" opacity=".55"/><ellipse cx="26.4" cy="26.6" rx="2" ry="1.2" fill="#FF7A9C" opacity=".55"/><path d="M18 27.6Q20 29.6 22 27.6" fill="none" stroke="#1D2B24" stroke-width="1.2" stroke-linecap="round"/></svg>`;
}

export function avatar(userId: string, cls = 'av'): string {
  const p = userId === 'me' ? meLook : (LOOKS[userId] ?? friendLooks.get(userId) ?? hashedLook(userId));
  return renderLook(p, cls);
}
