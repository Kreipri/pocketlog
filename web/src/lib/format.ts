import { currencyCode } from './currency';

export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** cents -> "12.40" */
export const num = (c: number) => (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function formatMoney(cents: number, digits: 0 | 2): string {
  const body = new Intl.NumberFormat('en', {
    style: 'currency',
    currency: currencyCode(),
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Math.abs(cents) / 100);
  return (cents < 0 ? '−' : '') + body.replace(/^-/, '');
}

export const money = (c: number) => formatMoney(c, 2);
export const moneyShort = (c: number) => formatMoney(c, 0);

const pad = (n: number) => String(n).padStart(2, '0');
/** Local date key YYYY-MM-DD */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDay = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k: string, n: number) => { const d = parseDay(k); d.setDate(d.getDate() + n); return dayKey(d); };
export const monthKey = (k: string) => k.slice(0, 7);
export const addMonths = (mk: string, n: number) => { const [y, m] = mk.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const daysInMonth = (mk: string) => { const [y, m] = mk.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MON3 = MONTHS.map(m => m.slice(0, 3));
export const monthName = (mk: string) => MONTHS[Number(mk.slice(5)) - 1];
export const mon3 = (mk: string) => MON3[Number(mk.slice(5)) - 1];
/** "07 DEC" */
export const receiptDate = (k: string) => `${k.slice(8)} ${MON3[Number(k.slice(5, 7)) - 1].toUpperCase()}`;
export const dayLabel = (k: string, today: string) => k === today ? 'today' : k === addDays(today, -1) ? 'yesterday' : `${MON3[Number(k.slice(5, 7)) - 1]} ${Number(k.slice(8))}`;
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** "Tuesday, December 9" */
export const longDay = (k: string) => { const d = parseDay(k); return `${WEEK[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`; };
export const hhmm = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function ago(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d}d ago`;
}
