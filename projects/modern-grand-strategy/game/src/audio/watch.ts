// Rework item 11: looks at what happened in the game since the last update and returns the sounds to play
// (only things that concern the player). Reads the game state; never changes it.

import type { Cue } from './mood';

const UPHEAVAL = new Set(['coup', 'coup_failed', 'revolution', 'revolution_crushed', 'revolution_deal', 'revolution_concede']);

/** Items after `last` in a capped list (when `last` rolled off the list, nothing is counted as new). */
function after<T>(list: T[], last: T | undefined): T[] {
  if (!list.length) return [];
  if (last === undefined) return list;
  const i = list.lastIndexOf(last);
  return i < 0 ? [] : list.slice(i + 1);
}

export class CueWatcher {
  private battleSeq: number;
  private strikeSeq: number;
  private deskUid: number;
  private lastEvent: any;
  private lastDepth: any;

  constructor(state: any, private readonly player: string) {
    this.battleSeq = state?.military?.logSeq ?? 0;
    this.strikeSeq = state?.missiles?.seq ?? 0;
    this.deskUid = Math.max(0, ...(state?.desk?.cards ?? []).map((c: any) => c.uid ?? 0));
    this.lastEvent = state?.events?.[state.events.length - 1];
    const dl = state?.politics?.depth?.log ?? [];
    this.lastDepth = dl[dl.length - 1];
  }

  /** Cues for what happened since the last call. `newMonth` = the monthly report just came. */
  check(state: any, newMonth: boolean): Cue[] {
    const me = this.player;
    const out: Cue[] = [];
    if (newMonth) out.push('page');
    // Desk cards (urgent ones get the stronger bell).
    const cards: any[] = state?.desk?.cards ?? [];
    const fresh = cards.filter((c) => (c.uid ?? 0) > this.deskUid);
    for (const c of fresh) this.deskUid = Math.max(this.deskUid, c.uid ?? 0);
    if (fresh.length) out.push(fresh.some((c) => c.urgent) ? 'desk_urgent' : 'desk');
    // The player's own land battles (not allies' battles: too many at war).
    const mil = state?.military;
    if (mil?.log) {
      const mine = (mil.log as any[]).filter((b) => b.seq > this.battleSeq && (b.winner === me || b.loser === me));
      this.battleSeq = mil.logSeq ?? this.battleSeq;
      const b = mine[mine.length - 1];
      if (b) out.push(b.winner === me ? 'battle_won' : 'battle_lost');
    }
    // Missiles landing on the player's country.
    const ms = state?.missiles;
    if (ms?.log) {
      if ((ms.log as any[]).some((r) => r.seq > this.strikeSeq && r.target === me)) out.push('strike');
      this.strikeSeq = ms.seq ?? this.strikeSeq;
    }
    // Buildings opened and elections (game events), coups and revolutions (politics log).
    const ev: any[] = state?.events ?? [];
    for (const e of after(ev, this.lastEvent)) {
      if (e.country !== me) continue;
      if (e.kind === 'project_opened') out.push('building');
      else if (e.kind === 'election') out.push('sting_election');
    }
    this.lastEvent = ev[ev.length - 1];
    const dl: any[] = state?.politics?.depth?.log ?? [];
    if (after(dl, this.lastDepth).some((x) => x.country === me && UPHEAVAL.has(x.kind))) out.push('sting_upheaval');
    this.lastDepth = dl[dl.length - 1];
    return out;
  }
}

/** Order kinds that get the confirm chime (build, law, budget and other decisions). */
export const CONFIRM_ORDERS = new Set([
  'start_project',
  'set_law',
  'set_tax',
  'set_line',
  'set_entitlement',
  'reform_government',
  'choose_desk_option',
  'choose_event_option',
  'recruit',
  'build_fleet',
  'build_wing',
  'launch_strike',
  'offer_peace',
  'declare_war',
  'research',
]);
