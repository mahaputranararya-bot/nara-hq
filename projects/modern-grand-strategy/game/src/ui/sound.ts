// Rework item 11: sound controls (volume sliders in the game menu, the speaker button, the main menu switch).

import { audio } from '../audio/engine';

export const SOUND_CREDIT = 'All music and sound effects are original, made in code for Daulat (Web Audio, no recordings).';

export function speakerSvg(on: boolean): string {
  const waves = on ? '<path d="M11 5.5a4 4 0 0 1 0 5M12.8 3.6a6.6 6.6 0 0 1 0 8.8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' : '<path d="M11 6l4 4M15 6l-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>';
  return `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 6h2.6L8 3v10L4.6 10H2z" fill="currentColor"/>${waves}</svg>`;
}

/** The Sound block of the in-game menu. */
export function soundMenuHtml(): string {
  const s = audio.settings;
  const row = (k: 'master' | 'music' | 'effects', name: string) =>
    `<label class="snd-row"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${Math.round(s[k] * 100)}" data-vol="${k}" aria-label="${name} volume"/><b data-vol-val="${k}">${Math.round(s[k] * 100)}</b></label>`;
  return `<div class="snd-box" data-sound-box>
    <div class="snd-head"><span>Sound</span><label class="check snd-on"><input type="checkbox" data-sound-on ${s.on ? 'checked' : ''}/> On <kbd>Shift+M</kbd></label></div>
    ${row('master', 'Master')}${row('music', 'Music')}${row('effects', 'Effects')}
    <div class="snd-credit muted">${SOUND_CREDIT}</div>
  </div>`;
}

/** Wires the sliders and the on/off box inside `root`, and keeps them in step with Shift+M. */
export function wireSoundMenu(root: HTMLElement) {
  root.querySelectorAll<HTMLInputElement>('[data-vol]').forEach((inp) =>
    inp.addEventListener('input', () => {
      const k = inp.dataset.vol as 'master' | 'music' | 'effects';
      audio.setVolume(k, Number(inp.value) / 100);
      const v = root.querySelector(`[data-vol-val="${k}"]`);
      if (v) v.textContent = inp.value;
    }),
  );
  root.querySelector<HTMLInputElement>('[data-sound-on]')?.addEventListener('change', (e) => audio.setOn((e.target as HTMLInputElement).checked));
}

/** Refreshes every sound control on screen (after Shift+M or the speaker button). */
export function syncSoundControls(root: ParentNode = document) {
  const on = audio.settings.on;
  root.querySelectorAll<HTMLInputElement>('[data-sound-on]').forEach((c) => (c.checked = on));
  root.querySelectorAll<HTMLElement>('[data-sound]').forEach((b) => {
    b.innerHTML = speakerSvg(on);
    b.classList.toggle('off', !on);
    b.title = on ? 'Sound on: click or press Shift+M to mute' : 'Sound off: click or press Shift+M to turn it on';
    b.setAttribute('aria-pressed', on ? 'false' : 'true');
  });
  root.querySelectorAll<HTMLElement>('[data-menu-sound]').forEach((b) => (b.querySelector('small')!.textContent = on ? 'On' : 'Off'));
}

let wired = false;
/** One listener for the whole page: any change of the sound settings refreshes the controls. */
export function watchSoundControls() {
  if (wired) return;
  wired = true;
  audio.onChange(() => syncSoundControls());
}
