import { actions, go, store, type Screen } from '../app';
import { markFaceChosen } from '../data/account';
import { ACCENT_COLOURS, HAIR_COLOURS, HAIR_STYLES, renderLook, SKIN_TONES, type HairStyle } from '../lib/avatars';
import { ICON } from '../ui';
import { esc } from '../lib/format';
import type { AvatarLook } from '../data/types';

function dots(part: 'skin' | 'hair' | 'acc', label: string, values: string[], cur: string): string {
  return `<div class="lbl">${label}</div><div class="dots" role="group" aria-label="${label}">${values.map(v => `<button type="button" class="dot${cur === v ? ' on' : ''}" style="background:${v}" data-act="look" data-part="${part}" data-v="${v}" aria-pressed="${cur === v}" aria-label="${label} ${v}"></button>`).join('')}</div>`;
}

actions.look = el => {
  const part = el.dataset.part;
  const v = el.dataset.v ?? '';
  const cur = store.settings().look;
  const next: AvatarLook = { ...cur };
  if (part === 'style' && (HAIR_STYLES as string[]).includes(v)) next.style = v as HairStyle;
  else if (part === 'skin' && (SKIN_TONES as string[]).includes(v)) next.skin = v;
  else if (part === 'hair' && (HAIR_COLOURS as string[]).includes(v)) next.hair = v;
  else if (part === 'acc' && (ACCENT_COLOURS as string[]).includes(v)) next.acc = v;
  else return;
  void store.saveSettings({ look: next });
};

actions.faceok = async () => {
  const input = document.querySelector<HTMLInputElement>('#face-name');
  const name = input?.value.trim().slice(0, 24) || store.settings().name;
  await store.saveSettings({ name, look: store.settings().look });
  markFaceChosen();
  go('#/feed');
};

export function faceScreen(required = false): Screen {
  const s = store.settings();
  const look = s.look;
  const hair = HAIR_STYLES.map(style => `<button type="button" class="facebtn${look.style === style ? ' on' : ''}" data-act="look" data-part="style" data-v="${style}" aria-pressed="${look.style === style}" aria-label="${style} hair">${renderLook({ ...look, style }, 'mini')}</button>`).join('');
  const back = required
    ? '<span class="ib" aria-hidden="true"></span>'
    : `<button class="ib" data-act="back" data-to="#/feed" aria-label="Back">${ICON.back}</button>`;
  const done = required ? '<button class="btn block" type="button" data-act="faceok">Continue</button>' : '';
  const where = required
    ? 'This is saved on your account. It shows in the friends row and on your posts.'
    : 'This face is saved with your account. It shows in the friends row and on your posts.';
  const html = `<div class="back">${back}your face</div>
    <div class="card set">
      <div class="you-face">${renderLook(look, 'big')}<div class="face-picks"><div class="lbl">Hair</div><div class="faces">${hair}</div>${dots('hair', 'Hair colour', HAIR_COLOURS, look.hair)}${dots('skin', 'Skin', SKIN_TONES, look.skin)}${dots('acc', 'Accent', ACCENT_COLOURS, look.acc)}</div></div>
      <div class="field"><label for="face-name">Display name</label><input class="inp" id="face-name" maxlength="24" value="${esc(s.name)}" data-act="name"></div>
      <p class="note" style="margin:0 0 12px">${where}</p>
      ${done}
    </div>`;
  return { html, bare: true };
}
