import { actions, store, type Screen } from '../app';
import { ACCENT_COLOURS, HAIR_COLOURS, HAIR_STYLES, renderLook, setMeLook, SKIN_TONES, type HairStyle } from '../lib/avatars';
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
  setMeLook(next);
  void store.saveSettings({ look: next });
};

export function faceScreen(): Screen {
  const s = store.settings();
  const look = s.look;
  const hair = HAIR_STYLES.map(style => `<button type="button" class="facebtn${look.style === style ? ' on' : ''}" data-act="look" data-part="style" data-v="${style}" aria-pressed="${look.style === style}" aria-label="${style} hair">${renderLook({ ...look, style }, 'mini')}</button>`).join('');
  const where = store.isDemo() ? 'This face is only in Sample.' : 'This face is saved with your account.';
  const html = `<div class="back"><button class="ib" data-act="back" data-to="#/feed" aria-label="Back">${ICON.back}</button>your face</div>
    <div class="card set">
      <div class="you-face">${renderLook(look, 'big')}<div class="face-picks"><div class="lbl">Hair</div><div class="faces">${hair}</div>${dots('hair', 'Hair colour', HAIR_COLOURS, look.hair)}${dots('skin', 'Skin', SKIN_TONES, look.skin)}${dots('acc', 'Accent', ACCENT_COLOURS, look.acc)}</div></div>
      <div class="field"><label for="face-name">Display name</label><input class="inp" id="face-name" maxlength="24" value="${esc(s.name)}" data-act="name"></div>
      <p class="note" style="margin:0">${where} The face in the top row changes as soon as you pick one.</p>
    </div>`;
  return { html, bare: true };
}
