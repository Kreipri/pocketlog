let uid = 0;
/** The pocketlog stamp-and-receipt icon. */
export function logoIcon(bg = '#3B2C24', fg = '#FCF8F0', coin = '#F29BB2'): string {
  const id = 'ic' + uid++;
  const h: string[] = [];
  for (let i = 0; i < 7; i++) { const t = 27 + i * 7.3; h.push(`<circle cx="${t}" cy="20" r="2.2"/><circle cx="26" cy="${t}" r="2.2"/><circle cx="74" cy="${t}" r="2.2"/>`); }
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><mask id="${id}"><rect width="100" height="100" fill="#fff"/><g fill="#000">${h.join('')}<rect x="33" y="27" width="34" height="27" rx="3"/><rect x="33" y="62" width="20" height="3" rx="1.5"/></g></mask></defs><rect width="100" height="100" fill="${bg}"/><path d="M26 20H74V78L70 74 66 78 62 74 58 78 54 74 50 78 46 74 42 78 38 74 34 78 30 74 26 78Z" fill="${fg}" mask="url(#${id})"/><circle cx="62" cy="63.5" r="3.6" fill="${coin}"/></svg>`;
}
export const WORDMARK = 'pocketlog<span class="wdot"></span>';
