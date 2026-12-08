// Guided tutorial (Stage 6 step 4): a card with short text, a gold ring around the button to use and an
// arrow from the card to it. Steps live in tutorialSteps.ts; this file only draws them and watches the
// game (every 200 ms) to move on when the player has done the step. Also: the help overlay ("?").

import { escapeHtml } from './format';
import { HELP_KEYS, PANEL_KEYS, SHORTCUTS } from './keys';
import { TUTORIAL_STEPS, writeTutorialStatus, type StepStart, type TutorialCtx, type TutorialStep } from './tutorialSteps';

export interface TutorialHooks {
  /** Pause the game (reading steps keep it paused). */
  pause(): void;
  /** A popup (event, election, peace) or the help overlay is open: the tutorial waits behind it. */
  blocked(): boolean;
  /** The tutorial closed: finished or skipped. */
  onEnd(finished: boolean): void;
  /** Stage 6 step 6: close the province panel; fly the map to a country (left of the open side panel). */
  closeProvince?(): void;
  flyTo?(country: string): void;
}

type Side = 'right' | 'left' | 'below' | 'above' | 'corner';

/** Panels and bars the card should not cover (it may, if there is no other room). */
const AVOID = ['.side-panel:not(.hidden)', '.info-panel:not(.hidden)', '.report-wrap:not(.hidden) .report', '.modes', '.badges .report-badge:not(.hidden)'];
/** Buttons the card must never cover (the player needs them during the tour). */
const NEVER = ['.topbar', '.rail', '.map-controls'];

function visibleRect(el: Element | null): DOMRect | null {
  if (!el || el.closest('.hidden')) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

function overlap(a: { left: number; top: number; right: number; bottom: number }, b: { left: number; top: number; right: number; bottom: number }): number {
  return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
}

export class Tutorial {
  private card: HTMLElement;
  private ring: HTMLElement;
  private arrow: HTMLElement;
  private i = -1;
  private start: StepStart = { zoom: 1, saves: 0 };
  private timer = 0;
  private stopped = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly ctx: TutorialCtx,
    private readonly hooks: TutorialHooks,
    readonly steps: TutorialStep[] = TUTORIAL_STEPS,
  ) {
    this.ring = document.createElement('div');
    this.ring.className = 'tut-ring hidden';
    this.arrow = document.createElement('div');
    this.arrow.className = 'tut-arrow hidden';
    this.card = document.createElement('div');
    this.card.className = 'tut-card';
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-label', 'Tutorial');
    this.root.append(this.ring, this.arrow, this.card);
    this.card.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tut]');
      if (!b) return;
      b.blur();
      const what = b.dataset.tut;
      if (what === 'next') this.go(this.i + 1);
      else if (what === 'back') this.go(Math.max(0, this.i - 1));
      else if (what === 'skip') this.end(false);
    });
    writeTutorialStatus('started');
    this.go(0);
    this.timer = window.setInterval(() => this.tick(), 200);
  }

  /** Index of the step shown now. */
  get index() {
    return this.i;
  }

  get stepId() {
    return this.steps[this.i]?.id ?? '';
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.timer);
    this.card.remove();
    this.ring.remove();
    this.arrow.remove();
  }

  private end(finished: boolean) {
    writeTutorialStatus(finished ? 'done' : 'skipped');
    this.stop();
    this.hooks.onEnd(finished);
  }

  private go(i: number) {
    if (i >= this.steps.length) return this.end(true);
    const prev = this.i;
    this.i = i;
    this.start = { zoom: this.ctx.zoom(), saves: this.ctx.saves() };
    const s = this.steps[i];
    if (!s.run && !this.ctx.paused()) this.hooks.pause();
    // Only when moving forward (Back should not undo what the player set up).
    if (s.enter && i > prev) {
      if (s.enter.closeProvince) this.hooks.closeProvince?.();
      if (s.enter.flyTo) this.hooks.flyTo?.(s.enter.flyTo);
    }
    const n = this.steps.length;
    const last = i === n - 1;
    this.card.innerHTML = `
      <div class="tut-head"><span class="tut-count">Tutorial · ${i + 1} of ${n}</span><button class="tut-skip" data-tut="skip" title="Close the tutorial (restart it from the ? button)">Skip tutorial</button></div>
      <div class="tut-bar"><i style="width:${(((i + 1) / n) * 100).toFixed(1)}%"></i></div>
      <div class="tut-title">${escapeHtml(s.title)}</div>
      ${s.text.map((t) => `<p>${escapeHtml(t)}</p>`).join('')}
      ${s.todo ? `<div class="tut-todo"><span class="tut-dot"></span>${escapeHtml(s.todo)}</div>` : ''}
      <div class="tut-btns">
        ${i > 0 ? '<button class="btn btn-small btn-ghost" data-tut="back">Back</button>' : '<span></span>'}
        ${s.done ? '<button class="link-btn tut-later" data-tut="next" title="Go on without doing it">Skip this step</button>' : `<button class="btn btn-small btn-primary" data-tut="next">${last ? 'Finish' : i === 0 ? 'Start the tour' : 'Next'}</button>`}
      </div>`;
    this.card.dataset.step = s.id;
    this.layout();
  }

  private tick() {
    if (this.stopped) return;
    if (!this.root.isConnected) return this.stop();
    const s = this.steps[this.i];
    const blocked = this.hooks.blocked();
    this.card.classList.toggle('hidden', blocked);
    if (blocked) {
      this.ring.classList.add('hidden');
      this.arrow.classList.add('hidden');
      return;
    }
    if (s.done?.(this.ctx, this.start)) return this.go(this.i + 1);
    if (s.needs && !s.needs(this.ctx) && this.i > 0) return this.go(this.i - 1);
    if (!s.run && !this.ctx.paused()) this.hooks.pause();
    this.layout();
  }

  /** Step whose target was already scrolled into view (once per step, so the player can scroll freely). */
  private scrolledFor = -1;

  private targetRect(): DOMRect | null {
    for (const sel of this.steps[this.i].target ?? []) {
      const el = this.root.querySelector(sel);
      let r = visibleRect(el);
      if (!r || !el) continue;
      // A target inside a scrolling panel (e.g. the nickel row): bring it into view once.
      const box = el.closest('.side-body, .info-panel');
      if (box && this.scrolledFor !== this.i && box !== el && !this.steps[this.i].noScroll) {
        this.scrolledFor = this.i;
        const b = box.getBoundingClientRect();
        if (r.top < b.top || r.bottom > b.bottom) {
          el.scrollIntoView({ block: 'nearest' });
          r = el.getBoundingClientRect();
        }
      }
      // Only the part inside its scrolling panel is shown.
      if (box && box !== el) {
        const b = box.getBoundingClientRect();
        const top = Math.max(r.top, b.top);
        const bottom = Math.min(r.bottom, b.bottom);
        if (bottom - top < 8) continue;
        r = new DOMRect(r.left, top, r.width, bottom - top);
      }
      return r;
    }
    return null;
  }

  /** Puts the ring on the target and the card next to it, where it covers the least. */
  private layout() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const t = this.targetRect();
    const cw = this.card.offsetWidth || 320;
    const ch = this.card.offsetHeight || 200;
    const m = 8; // margin from the screen edge
    const gap = 16;
    const clampX = (x: number) => Math.max(m, Math.min(W - cw - m, x));
    const clampY = (y: number) => Math.max(60, Math.min(H - ch - m, y));
    const cands: { x: number; y: number; side: Side }[] = [];
    if (t) {
      const cy = t.top + t.height / 2 - ch / 2;
      const cx = t.left + t.width / 2 - cw / 2;
      // Targets in the top bar: the card hangs below them first.
      if (t.bottom < 70 && t.bottom + gap + ch <= H - m) cands.push({ x: clampX(cx), y: t.bottom + gap, side: 'below' });
      if (t.right + gap + cw <= W - m) cands.push({ x: t.right + gap, y: clampY(cy), side: 'right' });
      if (t.left - gap - cw >= m) cands.push({ x: t.left - gap - cw, y: clampY(cy), side: 'left' });
      if (t.bottom + gap + ch <= H - m) cands.push({ x: clampX(cx), y: t.bottom + gap, side: 'below' });
      if (t.top - gap - ch >= 60) cands.push({ x: clampX(cx), y: t.top - gap - ch, side: 'above' });
    }
    // Corners of the map area (always possible).
    cands.push({ x: W - cw - 16, y: 70, side: 'corner' }, { x: W - cw - 16, y: H - ch - 90, side: 'corner' }, { x: 100, y: H - ch - 90, side: 'corner' }, { x: 100, y: 70, side: 'corner' });
    const rects = (list: string[]) => list.map((s) => visibleRect(this.root.querySelector(s))).filter((r): r is DOMRect => !!r);
    const avoid = rects(AVOID);
    const never = rects(NEVER);
    let best = cands[0];
    let bestScore = Infinity;
    for (const c of cands) {
      const box = { left: c.x, top: c.y, right: c.x + cw, bottom: c.y + ch };
      let score = t ? overlap(box, t) * 50 : 0;
      for (const a of avoid) score += overlap(box, a);
      for (const a of never) score += overlap(box, a) * 40;
      if (c.side === 'corner' && t) score += 4000; // an arrow next to the target is clearer
      if (t && t.bottom < 70 && (c.side === 'left' || c.side === 'right')) score += 200000; // top bar: hang below, arrow up
      if (score < bestScore - 0.5) ((best = c), (bestScore = score));
    }
    this.card.style.left = `${Math.round(best.x)}px`;
    this.card.style.top = `${Math.round(best.y)}px`;
    if (!t) {
      this.ring.classList.add('hidden');
      this.arrow.classList.add('hidden');
      return;
    }
    const pad = 4;
    Object.assign(this.ring.style, { left: `${Math.round(t.left - pad)}px`, top: `${Math.round(t.top - pad)}px`, width: `${Math.round(t.width + 2 * pad)}px`, height: `${Math.round(t.height + 2 * pad)}px` });
    this.ring.classList.remove('hidden');
    if (best.side === 'corner') return this.arrow.classList.add('hidden');
    // Arrow: a small triangle on the card edge facing the target, lined up with the target's centre.
    const a = 10;
    let ax: number;
    let ay: number;
    if (best.side === 'right' || best.side === 'left') {
      ax = best.side === 'right' ? best.x - a : best.x + cw;
      ay = Math.max(best.y + 12, Math.min(best.y + ch - 12 - a * 2, t.top + t.height / 2 - a));
    } else {
      ay = best.side === 'below' ? best.y - a : best.y + ch;
      ax = Math.max(best.x + 12, Math.min(best.x + cw - 12 - a * 2, t.left + t.width / 2 - a));
    }
    this.arrow.className = `tut-arrow tut-arrow-${best.side}`;
    this.arrow.style.left = `${Math.round(ax)}px`;
    this.arrow.style.top = `${Math.round(ay)}px`;
  }
}

/** The help overlay: every keyboard shortcut and a button to (re)start the tutorial. */
export function helpHtml(tutorialLabel: string): string {
  const kbd = (k: string) => `<kbd>${escapeHtml(k)}</kbd>`;
  const groups = SHORTCUTS.map(
    (g) => `<div class="help-group"><div class="sp-sec">${escapeHtml(g.group)}</div>${g.items
      .map((it) => `<div class="help-row"><span class="help-keys">${it.keys.map(kbd).join(' ')}</span><span>${escapeHtml(it.what)}</span></div>`)
      .join('')}</div>`,
  );
  const panels = `<div class="help-group help-panels"><div class="sp-sec">Panels</div>${PANEL_KEYS.map(
    (p) => `<div class="help-row" data-help-key="${p.key}"><span class="help-keys">${kbd(p.key.toUpperCase())}</span><span><b>${escapeHtml(p.name)}</b>: ${escapeHtml(p.what)}</span></div>`,
  ).join('')}</div>`;
  return `<div class="help" role="dialog" aria-label="Help and keyboard shortcuts">
    <button class="panel-close" data-close-help aria-label="Close help" title="Close (Esc)">×</button>
    <div class="modal-title">Help and keys</div>
    <div class="help-cols">${panels}<div>${groups.join('')}</div></div>
    <div class="help-foot">
      <span class="muted">Press ${HELP_KEYS.map((k) => kbd(k.toUpperCase())).join(' or ')} to open or close this help.</span>
      <span class="help-btns"><button class="btn btn-small" data-help-tutorial>${escapeHtml(tutorialLabel)}</button><button class="btn btn-small btn-primary" data-close-help>Close</button></span>
    </div>
  </div>`;
}
