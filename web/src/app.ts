import type { DataStore } from './data/store';

export interface Screen {
  html: string;
  tab?: 'feed' | 'stats' | 'calendar' | 'saved';
  bare?: boolean;                       // no tab bar (opened post, settings…)
  fixed?: string;                       // html pinned over the scroll area (comment composer)
  after?: (root: HTMLElement) => void;  // wire up charts etc. after render
}

export let store: DataStore;
export const setStore = (s: DataStore) => { store = s; };

/** click actions, referenced from markup via data-act="name" */
export const actions: Record<string, (el: HTMLElement, ev: Event) => void> = {};
export const hooks = { rerender: () => {}, toast: (_html: string) => {}, sheet: (_html: string | null, _full?: boolean) => {} };
export const go = (hash: string) => { if (location.hash === hash) hooks.rerender(); else location.hash = hash; };
export const nav = { count: 0 };
/** Set before a rerender when the next paint should start at the top of the screen. */
export const scroll = { top: false };
export const back = (fallback: string) => { if (nav.count > 0) history.back(); else go(fallback); };
