import { actions, hooks, store } from '../app';
import { addMonths, monthKey } from '../lib/format';
import { todayKey } from '../data/selectors';

let mk: string | null = null;
export const viewMonth = () => mk ?? monthKey(todayKey(store));
export const currentMonth = () => monthKey(todayKey(store));

actions.month = el => {
  const dir = Number(el.dataset.d);
  const next = addMonths(viewMonth(), dir);
  const cur = currentMonth();
  if (next > cur || next < addMonths(cur, -18)) return;
  mk = next;
  hooks.rerender();
};
