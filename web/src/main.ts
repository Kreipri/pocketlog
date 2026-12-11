import '@fontsource/azeret-mono/latin-500.css';
import '@fontsource/azeret-mono/latin-600.css';
import '@fontsource/hanken-grotesk/latin-400.css';
import '@fontsource/hanken-grotesk/latin-500.css';
import '@fontsource/hanken-grotesk/latin-600.css';
import '@fontsource/shantell-sans/latin-400-italic.css';
import '@fontsource/shantell-sans/latin-600-italic.css';
import '@fontsource/gluten/latin-900.css';
import './styles.css';

import { actions, go, hooks, nav, scroll, setStore, store, type Screen } from './app';
import { attachAccount, attachedUser, detachAccount, setupStep } from './data/account';
import { LocalStore } from './data/localStore';
import { reminderMessage, reminderTimes, todayKey } from './data/selectors';
import { setMeLook } from './lib/avatars';
import { setCurrency } from './lib/currency';
import { authFailure, signedIn, supabase, takeAuthError } from './lib/auth';
import { budgetLocked, currentMode, onMode, setMode } from './data/mode';
import { loadCircle } from './data/friends';
import { bindStickerDrag, takeSwallowClick } from './lib/drag';
import { esc } from './lib/format';
import { setCustomStickers, sticker } from './lib/stickers';
import { tabbar } from './ui';
import { budgetGate, feedScreen } from './screens/feed';
import { faceScreen } from './screens/face';
import { historyScreen } from './screens/history';
import { openLog, submitLog } from './screens/log';
import { notificationsScreen } from './screens/notifications';
import { postScreen } from './screens/post';
import { calendarScreen } from './screens/calendar';
import { submitDeposit, submitGoal, savingsScreen } from './screens/savings';
import { loginScreen, signupScreen } from './screens/auth';
import { usernameScreen } from './screens/username';
import { settingsScreen } from './screens/settings';
import { statsScreen } from './screens/stats';

/** Reload once when a newer service worker takes control. A first install does not reload. */
function followServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const key = 'pocketlog-sw-reload';
  const justReloaded = sessionStorage.getItem(key) === '1';
  if (justReloaded) sessionStorage.removeItem(key);
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || justReloaded) return;
    window.setTimeout(() => {
      if (sessionStorage.getItem(key) === '1') return;
      sessionStorage.setItem(key, '1');
      window.location.reload();
    }, 800);
  });
  const check = () => {
    navigator.serviceWorker.getRegistration().then(reg => reg?.update()).catch(() => {});
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  window.addEventListener('pageshow', check);
}
followServiceWorker();

const app = document.getElementById('app')!;
const stage = document.createElement('div');
const overlay = document.createElement('div');
const toast = document.createElement('div');
stage.id = 'stage';
overlay.id = 'overlay';
toast.id = 'toast';
app.append(stage, overlay, toast);

let sheetHtml: string | null = null;
let sheetFull = false;
let toastTimer = 0;
let behind = '#/feed';
let lastKey = '';
const scrollPos = new Map<string, number>();

hooks.sheet = (html, full) => {
  sheetHtml = html;
  sheetFull = !!full;
  paintSheet();
};
hooks.toast = html => {
  toast.innerHTML = `<div class="toast" role="status">${html}</div>`;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.innerHTML = ''; }, 4600);
};
hooks.rerender = () => paint(false);
actions.sheetclose = () => hooks.sheet(null);
toast.addEventListener('click', () => { toast.innerHTML = ''; });

function parse(hash: string): { name: string; id?: string } {
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  return { name: parts[0] || 'feed', id: parts[1] ? decodeURIComponent(parts[1]) : undefined };
}

function accountSetup(): 'username' | 'face' | 'ready' {
  if (store.isDemo() || !signedIn()) return 'ready';
  return setupStep();
}

/** After a session exists: username, then the face, then the feed. Sample is never sent here. */
function landAfterAuth() {
  if (!signedIn() || store.isDemo()) { hooks.rerender(); return; }
  const step = setupStep();
  const hash = location.hash || '#/feed';
  const dest = step === 'username' ? '#/username' : step === 'face' ? '#/face' : (hash === '#/login' || hash === '#/signup' || hash === '#/username' ? '#/feed' : hash);
  if (location.hash !== dest) go(dest);
  else hooks.rerender();
}

function screenFor(name: string, id?: string): Screen {
  if (budgetLocked() && name !== 'login' && name !== 'signup') return budgetGate();
  const setup = accountSetup();
  if (setup === 'username') return usernameScreen();
  if (setup === 'face') return faceScreen(true);
  switch (name) {
    case 'face': return (store.isDemo() || !signedIn()) ? feedScreen() : faceScreen(false);
    case 'stats': return statsScreen();
    case 'calendar': return calendarScreen();
    case 'saved': return savingsScreen();
    case 'history': return historyScreen();
    case 'settings': return settingsScreen();
    case 'login': return loginScreen();
    case 'signup': return signupScreen();
    case 'notifications': return notificationsScreen();
    case 'post': return postScreen(id ?? '');
    case 'feed': return feedScreen();
    default: return {
      html: `<div class="empty">that page isn’t here ✿</div><button class="more-btn" data-go="#/feed">back to the feed</button>`,
      bare: true,
    };
  }
}

function paintSheet() {
  if (!sheetHtml) { overlay.innerHTML = ''; return; }
  const close = location.hash === '#/log' ? 'logclose' : 'sheetclose';
  overlay.innerHTML = `<div class="sheet-bg" data-act="${close}"></div><div class="sheet ${sheetFull ? 'full' : ''}" role="dialog" aria-modal="true">${sheetHtml}</div>`;
}

function paint(focus: boolean) {
  const hash = location.hash || '#/feed';
  const logging = hash === '#/log';
  const shown = logging ? behind : hash;
  const route = parse(shown);
  setMeLook(store.settings().look);
  setCurrency(store.settings().currency);
  setCustomStickers(store.customStickers().map(s => ({ id: s.id, name: s.name, url: store.customStickerUrl(s.id) })));
  const scr = screenFor(route.name, route.id);
  const key = `${route.name}:${route.id ?? ''}`;
  const prev = stage.querySelector('.scroll');
  const sameScreen = lastKey === key;
  const forceTop = scroll.top;
  const anchor = prev?.querySelector<HTMLElement>('.ph[data-post]');
  const anchorId = anchor?.dataset.post ?? '';
  const anchorRel = anchor && prev ? anchor.getBoundingClientRect().top - prev.getBoundingClientRect().top : 0;
  if (scroll.top) { scroll.top = false; scrollPos.set(key, 0); }
  else if (prev && lastKey) scrollPos.set(lastKey, prev.scrollTop);
  lastKey = key;
  const pad = scr.fixed || !scr.bare ? '' : ' nobar';
  stage.innerHTML = `<div class="scroll${pad} screen-in" data-screen="${route.name}">${scr.html}</div>${scr.fixed ?? ''}${scr.bare ? '' : tabbar(scr.tab)}`;
  const next = stage.querySelector<HTMLElement>('.scroll');
  if (next) next.scrollTop = scrollPos.get(key) ?? 0;
  // The first sticker removes the hint above the feed. Restoring the same
  // scrollTop would slide the photo, and the sticker, out from under the finger.
  if (next && sameScreen && !forceTop && anchorId) {
    const again = next.querySelector<HTMLElement>(`.ph[data-post="${CSS.escape(anchorId)}"]`);
    if (again) {
      const delta = again.getBoundingClientRect().top - next.getBoundingClientRect().top - anchorRel;
      if (Math.abs(delta) > 0.5) next.scrollTop += delta;
    }
  }
  scr.after?.(stage);
  bindStickerDrag(stage);
  document.title = route.name === 'feed' ? 'pocketlog' : `${route.name} · pocketlog`;
  if (focus) {
    const head = stage.querySelector<HTMLElement>('h2, .back');
    if (head) { head.tabIndex = -1; head.focus({ preventScroll: true }); }
  }
}

function sync(focus: boolean) {
  const hash = location.hash || '#/feed';
  const setup = accountSetup();
  if (hash === '#/log' && (budgetLocked() || setup !== 'ready')) {
    if (sheetHtml) hooks.sheet(null);
    const dest = budgetLocked() ? '#/feed' : (setup === 'username' ? '#/username' : '#/face');
    if (location.hash !== dest) { go(dest); return; }
  }
  if ((hash === '#/face' || hash.startsWith('#/face/')) && (store.isDemo() || !signedIn())) {
    go('#/feed');
    return;
  }
  if (hash !== '#/log') behind = hash;
  if (hash === '#/log') openLog();
  else if (sheetHtml) hooks.sheet(null);
  paint(focus);
}

actions.zoom = el => {
  const post = store.post(el.dataset.id ?? '');
  const url = post?.photo ? store.photoUrl(post.photo) : undefined;
  if (!url) return;
  let box = document.querySelector<HTMLElement>('.lightbox');
  if (!box) {
    box = document.createElement('div');
    box.className = 'lightbox';
    box.hidden = true;
    document.body.appendChild(box);
    const close = () => { if (box) box.hidden = true; };
    box.addEventListener('click', ev => {
      const t = ev.target as HTMLElement | null;
      if (t === box || t?.closest('.lightbox-x')) close();
    });
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape') close(); });
  }
  box.innerHTML = `<button type="button" class="lightbox-x" aria-label="Close photo">✕</button><img src="${esc(url)}" alt="${esc(post?.item ?? 'Photo')}">`;
  box.hidden = false;
};

app.addEventListener('click', e => {
  const target = e.target as HTMLElement | null;
  if (target?.closest('[data-stop]')) return;
  if (takeSwallowClick()) { e.preventDefault(); e.stopPropagation(); return; }
  const hit = target?.closest<HTMLElement>('[data-act],[data-go]');
  if (!hit) return;
  const tag = hit.tagName;
  if (hit.dataset.act && tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') {
    e.preventDefault();
    actions[hit.dataset.act]?.(hit, e);
    return;
  }
  if (hit.dataset.go) {
    e.preventDefault();
    location.hash = hit.dataset.go;
  }
});
app.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target as HTMLElement;
  if (el.matches('article[data-go]') && el.dataset.go) {
    e.preventDefault();
    location.hash = el.dataset.go;
  }
});
app.addEventListener('submit', e => {
  const form = (e.target as HTMLElement).closest('form');
  if (!form) return;
  e.preventDefault();
  if (form.dataset.form === 'log') void submitLog();
  else if (form.dataset.form === 'signup') void actions.signup?.(form, e);
  else if (form.dataset.form === 'login') void actions.login?.(form, e);
  else if (form.dataset.form === 'username') void actions.pickname?.(form, e);
  else if (form.dataset.form === 'comment') actions.comment?.(form, e);
  else if (form.dataset.form === 'deposit') void submitDeposit();
  else if (form.dataset.form === 'goal') void submitGoal();
  else if (form.dataset.form === 'friend') actions.addfriend?.(form, e);
});
app.addEventListener('change', e => {
  const el = e.target as HTMLElement;
  if (!el.dataset.act) return;
  if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') actions[el.dataset.act]?.(el, e);
});

const REM_KEYS = ['breakfast', 'lunch', 'shopping', 'dinner', 'wrap'] as const;
function checkReminders() {
  if (!store.settings().reminders.on) return;
  const times = reminderTimes(store);
  const today = todayKey(store);
  const now = store.now();
  const mins = now.getHours() * 60 + now.getMinutes();
  let due: typeof REM_KEYS[number] | null = null;
  for (const k of REM_KEYS) {
    if (!times.enabled[k]) continue;
    const [h, m] = times[k].split(':').map(Number);
    const t = h * 60 + m;
    if (mins >= t && mins <= t + 1 && store.getFlag(`rem:${today}:${k}`) !== '1') due = k;
  }
  if (!due) return;
  void store.setFlag(`rem:${today}:${due}`, '1');
  const text = reminderMessage(store, due);
  hooks.toast(`${sticker('worth')}<div>${esc(text)}</div>`);
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification('pocketlog', { body: text, icon: `${import.meta.env.BASE_URL}icon-192.png` }); } catch { /* the in-app toast already showed */ }
  }
}

async function boot() {
  stage.innerHTML = `<div class="scroll" data-screen="loading"><div class="empty">opening your pocketlog…</div></div>`;
  const sample = new LocalStore({ key: 'sample', demo: true });
  const budget = new LocalStore({ key: 'state', demo: false });
  setStore(sample);
  try {
    await sample.init();
    await budget.init();
  }
  catch {
    stage.innerHTML = `<div class="scroll"><div class="empty">couldn’t open your log on this device ✿</div></div>`;
    return;
  }
  sample.subscribe(() => { if (store === sample) paint(false); });
  budget.subscribe(() => { if (store === budget) paint(false); });
  const applyMode = () => {
    const next = currentMode() === 'budget' && signedIn() ? budget : sample;
    if (store !== next) setStore(next);
    hooks.rerender();
  };
  onMode(applyMode);
  let authProblem = takeAuthError();
  if (supabase) {
    const fail = () => hooks.toast(`<div>Saved on this phone. Couldn’t reach your account.</div>`);
    const { data, error } = await supabase.auth.getSession();
    if (error && !authProblem) authProblem = authFailure(error.message);
    if (data.session) {
      await attachAccount(budget, data.session, fail);
      setMode('budget');
      await loadCircle(budget);
    }
    supabase.auth.onAuthStateChange((event, session) => {
      if (!session || event === 'SIGNED_OUT') {
        if (event === 'SIGNED_OUT') { detachAccount(budget); applyMode(); }
        return;
      }
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return;
      if (attachedUser() === session.user.id) return;
      window.setTimeout(() => {
        void attachAccount(budget, session, fail).then(async () => {
          setMode('budget');
          await loadCircle(budget);
          landAfterAuth();
        });
      }, 0);
    });
  }
  if (authProblem) {
    const url = new URL(window.location.href);
    url.hash = '#/login';
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  } else if (signedIn()) {
    const step = setupStep();
    const dest = step === 'username' ? '#/username' : step === 'face' ? '#/face' : '#/feed';
    if ((location.hash || '#/feed') !== dest) {
      const url = new URL(window.location.href);
      url.hash = dest;
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  } else if (!location.hash) {
    history.replaceState(null, '', '#/feed');
  }
  window.addEventListener('hashchange', () => { nav.count++; sync(true); });
  sync(true);
  if (authProblem) hooks.toast(`<div>${esc(authProblem)}</div>`);
  window.setInterval(checkReminders, 20000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkReminders(); });
}
void boot();
