export type TypeSet = 'mint' | 'trial';

const KEY = 'pocketlog-type';

/** Mint is the shipping set. Trial is the other pairing on the You screen. */
export function typeSet(): TypeSet {
  try { return localStorage.getItem(KEY) === 'trial' ? 'trial' : 'mint'; }
  catch { return 'mint'; }
}

export function applyType(next: TypeSet = typeSet()) {
  document.documentElement.dataset.type = next;
}

export function setTypeSet(next: TypeSet) {
  try { localStorage.setItem(KEY, next); }
  catch { /* private mode still applies for this visit */ }
  applyType(next);
}
