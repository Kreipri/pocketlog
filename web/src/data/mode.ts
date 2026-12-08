import { signedIn } from '../lib/auth';

export type Mode = 'sample' | 'budget';

const KEY = 'pocketlog-mode';
let mode: Mode = localStorage.getItem(KEY) === 'budget' ? 'budget' : 'sample';
let onChange: (mode: Mode) => void = () => {};

export function currentMode(): Mode { return mode; }

export function setMode(next: string) {
  if (next !== 'sample' && next !== 'budget') return;
  mode = next;
  localStorage.setItem(KEY, next);
  onChange(next);
}

export function onMode(fn: (mode: Mode) => void) { onChange = fn; }

/** Signed out, My budget is a gate. The demo store stays underneath and is not written. */
export function budgetLocked(): boolean {
  return mode === 'budget' && !signedIn();
}
