// The Desk panel (rework item 2, design v0.3 §1.3): the month's decision cards. Every option lists its
// effects in numbers before you choose; a choice is an order (applied when time runs). Ignored cards take
// their default option at the deadline.

import { dayToDate, formatDate } from '../sim/calendar';
import { desk as D, type DeskCard, type GameState } from '../sim';
import { sendOrder } from './actions';
import { escapeHtml } from './format';
import type { SidePanel } from './panels';

export interface DeskPanelHooks {
  toast(text: string, bad?: boolean): void;
  /** After a choice (rail count, etc.). */
  changed(): void;
  focusProvince(p: number): void;
}

/** Cards waiting (not yet answered with an order). */
export function deskWaiting(state: GameState, player: string): DeskCard[] {
  if (state.player !== player) return [];
  return (state.desk?.cards ?? []).filter((c) => !chosenOption(state, player, c.uid));
}

export function chosenOption(state: GameState, player: string, uid: number): string | null {
  const o = state.orders.find((x) => x.kind === 'choose_desk_option' && x.country === player && x.uid === uid);
  return o && o.kind === 'choose_desk_option' ? o.option : null;
}

export function chooseDesk(state: GameState, player: string, uid: number, option: string): void {
  sendOrder(state, { kind: 'choose_desk_option', country: player, uid, option });
}

function cardHtml(state: GameState, player: string, c: DeskCard): string {
  const left = Math.max(0, c.deadline - state.day);
  const chosen = chosenOption(state, player, c.uid);
  const def = c.options.find((o) => o.default);
  const where = c.province !== null ? state.provinces[c.province]?.econ?.name : null;
  const opts = c.options
    .map((o) => {
      const fx = D.describeOption(state, player, c, o)
        .map((l) => `<li class="dk-fx ${l.tone > 0 ? 'good' : l.tone < 0 ? 'bad' : ''}">${escapeHtml(l.text)}</li>`)
        .join('');
      const on = chosen === o.id;
      return `<button class="dk-opt${on ? ' on' : ''}" data-dk-card="${c.uid}" data-dk-opt="${escapeHtml(o.id)}"${chosen && !on ? ' disabled' : ''}>
        <b>${escapeHtml(o.text)}${o.default ? ' <em class="dk-def">(if you do nothing)</em>' : ''}</b>
        <ul>${fx}</ul></button>`;
    })
    .join('');
  return `<article class="dk-card${c.urgent ? ' urgent' : ''}${chosen ? ' chosen' : ''}">
    <div class="dk-meta"><span class="dk-src">${escapeHtml(D.SOURCE_NAMES[c.source])}</span>${where ? `<button class="dk-where" data-dk-prov="${c.province}" title="Show on the map">${escapeHtml(where)}</button>` : ''}
      <span class="dk-left${left <= 7 ? ' soon' : ''}">${chosen ? 'Decided: happens when time runs' : `${left} day${left === 1 ? '' : 's'} left`}</span></div>
    <div class="dk-title">${escapeHtml(c.title)}</div>
    <p class="dk-text">${escapeHtml(c.text)}</p>
    <div class="dk-opts">${opts}</div>
    ${!chosen && def ? `<div class="dk-foot">If you do not decide by ${escapeHtml(formatDate(dayToDate(c.deadline)))}: “${escapeHtml(def.text)}”.</div>` : ''}
  </article>`;
}

export class DeskPanel implements SidePanel {
  readonly id = 'desk';
  private list!: HTMLElement;
  private logEl!: HTMLElement;
  private sig = '';
  constructor(
    host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
    private readonly hooks: DeskPanelHooks,
  ) {
    host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Desk</div>
        <div class="panel-sub">Decisions from your ministries, regions, groups and foreign partners: 2 to 4 arrive each month. Every choice shows what it will do before you pick it.</div></div>
      <div data-dk-list></div>
      <div class="sp-sec">Recent decisions</div>
      <div data-dk-log></div>`;
    this.list = host.querySelector<HTMLElement>('[data-dk-list]')!;
    this.logEl = host.querySelector<HTMLElement>('[data-dk-log]')!;
    this.list.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const prov = t.closest<HTMLElement>('[data-dk-prov]');
      if (prov) return this.hooks.focusProvince(Number(prov.dataset.dkProv));
      const b = t.closest<HTMLButtonElement>('[data-dk-opt]');
      if (!b || b.disabled) return;
      const uid = Number(b.dataset.dkCard);
      const card = this.state.desk?.cards.find((c) => c.uid === uid);
      const opt = card?.options.find((o) => o.id === b.dataset.dkOpt);
      if (!card || !opt) return;
      chooseDesk(this.state, this.country, uid, opt.id);
      this.hooks.toast(`${card.title}: “${opt.text}”`);
      this.hooks.changed();
      this.update(true);
    });
    this.update(true);
  }

  update(force = false) {
    const st = this.state;
    const cards = st.player === this.country ? (st.desk?.cards ?? []) : [];
    // Re-render only when something visible changed (keeps hover and scroll steady while time runs).
    const sig = `${st.day}|${cards.map((c) => `${c.uid}:${chosenOption(st, this.country, c.uid) ?? ''}`).join(',')}|${st.desk?.log.length ?? 0}`;
    if (!force && sig === this.sig) return;
    this.sig = sig;
    this.list.innerHTML = cards.length
      ? [...cards].sort((a, b) => Number(!!chosenOption(st, this.country, a.uid)) - Number(!!chosenOption(st, this.country, b.uid)) || a.deadline - b.deadline).map((c) => cardHtml(st, this.country, c)).join('')
      : '<div class="muted dk-empty">Nothing waiting. New matters arrive during the month.</div>';
    const log = [...(st.desk?.log ?? [])].reverse().slice(0, 8);
    this.logEl.innerHTML = log.length
      ? `<ul class="dk-log">${log.map((l) => `<li><span class="muted">${escapeHtml(formatDate(dayToDate(l.day)))}</span> ${escapeHtml(l.title)}: “${escapeHtml(l.choice)}”${l.auto ? ' <em class="dk-auto">(no decision, default)</em>' : ''}</li>`).join('')}</ul>`
      : '<div class="muted">None yet.</div>';
  }
}
