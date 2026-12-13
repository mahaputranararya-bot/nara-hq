// Rework 8 (design v0.3 §5): war you can see. The top-bar war-score bar with its four parts, battle
// report toasts and lists, war goals (held / contested / not held) with peace costs, the score chart
// and the monthly War bulletin. The UI only reads the state.
import type { WorldData } from '../data/world';
import type { GameState } from '../sim';
import { attackArrows, frontPairs } from '../sim/military/battles';
import { goalProvinces, goalValue, LAND_POINTS, warScoreParts, type ScoreParts } from '../sim/military/war';
import type { BattleReport, WarMil } from '../sim/military/types';
import { wearyOf } from '../sim/diplomacy/hooks';
import { MIL } from '../sim/military/rules';
import type { AttackArrowView } from '../map/MapView';
import { escapeHtml, formatPopulation } from './format';
import { dayToDate, formatDate } from '../sim/calendar';

const nameOf = (world: WorldData, id: string) => world.countryById.get(id)?.name ?? id;
const hexNum = (hex: string | undefined) => parseInt((hex ?? '#777777').replace('#', ''), 16);
const sgn = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(0)}`;

/** The side of c in a war: 'A' or 'B'. */
const sideOf = (m: WarMil, c: string): 'A' | 'B' => (m.sideA.includes(c) ? 'A' : 'B');

/** Score parts from c's side (positive = good for c). */
export function partsFor(state: GameState, m: WarMil, c: string): ScoreParts {
  const p = warScoreParts(state, m);
  if (sideOf(m, c) === 'A') return p;
  return { goals: -p.goals, battles: -p.battles, casualties: -p.casualties, seaAir: -p.seaAir, total: -p.total };
}

export const PART_INFO: { key: keyof Omit<ScoreParts, 'total'>; name: string; max: number; colour: string; tip: string }[] = [
  { key: 'goals', name: 'War goals', max: 50, colour: '#e0b04a', tip: 'War goals held: ours minus theirs, by value (changes since the war began)' },
  { key: 'battles', name: 'Battles', max: 20, colour: '#6fa8dc', tip: 'Battles won minus lost, divided by battles fought (at least 5)' },
  { key: 'casualties', name: 'Casualties', max: 15, colour: '#c27ba0', tip: 'Their losses minus ours, divided by both' },
  { key: 'seaAir', name: 'Sea & air', max: 15, colour: '#76c7c0', tip: 'Sea supremacy near both coasts and air share over the front' },
];

/** A stacked bar: each part grows from the centre to its side (right = good). */
export function scoreBarHtml(parts: ScoreParts, big = false): string {
  let right = 50;
  let left = 50;
  const segs: string[] = [];
  for (const p of PART_INFO) {
    const v = parts[p.key] / 2; // −50…+50 % of the bar
    if (Math.abs(v) < 0.05) continue;
    if (v > 0) {
      segs.push(`<i style="left:${right.toFixed(2)}%;width:${v.toFixed(2)}%;background:${p.colour}"></i>`);
      right += v;
    } else {
      left += v;
      segs.push(`<i style="left:${left.toFixed(2)}%;width:${(-v).toFixed(2)}%;background:${p.colour};opacity:.75"></i>`);
    }
  }
  return `<div class="wsb${big ? ' wsb-big' : ''}">${segs.join('')}<b class="wsb-mid"></b><b class="wsb-mark" style="left:${(50 + parts.total / 2).toFixed(2)}%"></b></div>`;
}

export function partsTip(parts: ScoreParts): string {
  return PART_INFO.map((p) => `${p.name} ${sgn(parts[p.key])} (of ±${p.max}): ${p.tip}`).join('\n');
}

export function partsListHtml(parts: ScoreParts): string {
  return `<div class="ws-parts">${PART_INFO.map((p) => `<span title="${escapeHtml(p.tip)}"><i style="background:${p.colour}"></i>${p.name} <b class="${parts[p.key] >= 0.5 ? 'good' : parts[p.key] <= -0.5 ? 'bad' : ''}">${sgn(parts[p.key])}</b><em>/±${p.max}</em></span>`).join('')}</div>`;
}

/** Top bar: the player's main war (the one with the most fighting) as a bar with the score. */
export function topWarHtml(state: GameState, c: string, world: WorldData): string {
  const wars = state.wars.filter((w) => w.mil && !w.mil.ended && (w.mil.sideA.includes(c) || w.mil.sideB.includes(c)));
  if (!wars.length) return '';
  const w = wars.slice().sort((a, b) => b.mil!.battlesA + b.mil!.battlesB - (a.mil!.battlesA + a.mil!.battlesB))[0];
  const m = w.mil!;
  const parts = partsFor(state, m, c);
  const foe = sideOf(m, c) === 'A' ? m.sideB[0] : m.sideA[0];
  const tip = `${w.name}: war score ${sgn(parts.total)} (−100 to +100, yours positive)\n${partsTip(parts)}${wars.length > 1 ? `\n(+${wars.length - 1} more war${wars.length > 2 ? 's' : ''} in the War panel)` : ''}\nClick to open the War panel (W).`;
  return `<button class="tb-war" data-open-war title="${escapeHtml(tip)}">
    <span class="tbw-l">War vs ${escapeHtml(nameOf(world, foe))}${wars.length > 1 ? ` +${wars.length - 1}` : ''}</span>
    <span class="tbw-row">${scoreBarHtml(parts)}<b class="tbw-v ${parts.total >= 0 ? 'good' : 'bad'}">${sgn(parts.total)}</b></span></button>`;
}

/** Short toast for a finished battle seen from c's side. */
export function battleToastText(state: GameState, world: WorldData, b: BattleReport, more: number, friendOf: (x: string) => boolean): { text: string; bad: boolean } {
  const won = friendOf(b.winner);
  const where = state.provinces[b.prov]?.econ?.name ?? world.provinces[b.prov]?.name ?? 'the front';
  const foe = nameOf(world, won ? b.loser : b.winner);
  let text = `${won ? 'Battle won' : 'Battle lost'} at ${where} against ${foe}`;
  if (b.divisions && b.losses && b.attacker) {
    const weAtt = friendOf(b.attacker);
    const [ad, dd] = b.divisions;
    const [al, dl] = b.losses;
    const our = weAtt ? [ad, al] : [dd, dl];
    const their = weAtt ? [dd, dl] : [ad, al];
    text += ` · ${our[0]} vs ${their[0]} div. · lost ${formatPopulation(our[1])} vs ${formatPopulation(their[1])}`;
    const why = (b.why ?? []).find((x) => !x.endsWith(' divisions'));
    if (why) text += ` · ${why}`;
  }
  if (more > 0) text += ` (+${more} more)`;
  return { text, bad: !won };
}

/** One row of the battle list in the War panel. */
export function battleRowHtml(state: GameState, world: WorldData, b: BattleReport, friendOf: (x: string) => boolean): string {
  const won = friendOf(b.winner);
  const where = state.provinces[b.prov]?.econ?.name ?? world.provinces[b.prov]?.name ?? '?';
  const date = formatDate(dayToDate(b.day));
  const detail = b.divisions && b.losses && b.attacker && b.defender
    ? `${escapeHtml(nameOf(world, b.attacker))} attacked with ${b.divisions[0]} div. vs ${b.divisions[1]} · lost ${formatPopulation(b.losses[0])} vs ${formatPopulation(b.losses[1])} · ${b.days ?? 1} day${(b.days ?? 1) === 1 ? '' : 's'}`
    : '';
  return `<div class="br-row ${won ? 'won' : 'lost'}" data-focus-prov="${b.prov}" title="${escapeHtml((b.why ?? []).join('\n'))}">
    <div class="br-top"><b>${won ? 'Won' : 'Lost'}</b> <span>${escapeHtml(where)}</span><em>${escapeHtml(date)}</em></div>
    ${detail ? `<div class="br-det">${detail}</div>` : ''}
    ${b.why?.length ? `<div class="br-why">Why: ${b.why.map(escapeHtml).join(' · ')}</div>` : ''}</div>`;
}

export type GoalState = 'held' | 'contested' | 'not held';

/** War goals of c's side: province, value, state and the share of the score it is worth. */
export function warGoals(state: GameState, m: WarMil, c: string): { prov: number; name: string; value: number; state: GoalState; points: number }[] {
  const side = sideOf(m, c);
  const mine = side === 'A' ? m.sideA : m.sideB;
  const provs = goalProvinces(state, m, side);
  const total = provs.reduce((s, p) => s + goalValue(state, p), 0);
  const fights = state.military?.fights ?? {};
  const enemyNear = (p: number) => (state.military?.map.nb[p] ?? []).some(([q]) => mine.includes(state.provinces[q]?.controller));
  return provs
    .map((p) => {
      const v = goalValue(state, p);
      const held = mine.includes(state.provinces[p].controller);
      const contested = !held && (!!fights[p] || enemyNear(p));
      return { prov: p, name: state.provinces[p].econ?.name ?? `#${p}`, value: v, state: (held ? 'held' : contested ? 'contested' : 'not held') as GoalState, points: total > 0 ? (50 * v) / total : 0 };
    })
    .sort((a, b) => (a.state === b.state ? b.value - a.value : ['held', 'contested', 'not held'].indexOf(a.state) - ['held', 'contested', 'not held'].indexOf(b.state)));
}

/** War goals panel (top goals; 'all' wars list the most valuable 12). */
export function goalsHtml(state: GameState, m: WarMil, c: string, money: (n: number) => string): string {
  const goals = warGoals(state, m, c);
  const shown = goals.slice(0, 12);
  const n = { held: 0, contested: 0, 'not held': 0 } as Record<GoalState, number>;
  for (const g of goals) n[g.state]++;
  const score = partsFor(state, m, c).total;
  return `<div class="wg-head">War goals: <b class="good">${n.held} held</b> · <b class="wg-c">${n.contested} contested</b> · <b>${n['not held']} not held</b>${goals.length > shown.length ? ` <span class="muted">(top ${shown.length} of ${goals.length} by value)</span>` : ''}</div>
    <div class="wg-list">${shown
      .map((g) => {
        // Peace cost: the score needed to demand this province in a peace (its share of the land points).
        const cost = Math.max(1, Math.round((LAND_POINTS * g.value) / Math.max(1, sumOwner(state, g.prov))));
        const can = score >= cost;
        return `<div class="wg-row wg-${g.state.replace(' ', '-')}" data-focus-prov="${g.prov}"><span>${escapeHtml(g.name)}</span><span class="muted">${money(g.value)}</span><b>${g.state}</b><em class="${g.state === 'held' ? (can ? 'good' : 'muted') : 'muted'}" title="War score needed to demand it in a peace: ${cost}">${g.state === 'held' ? (can ? `can demand (${cost})` : `needs ${cost}`) : `${cost} pts`}</em></div>`;
      })
      .join('')}</div>`;
}

function sumOwner(state: GameState, p: number): number {
  const owner = state.provinces[p].owner;
  return state.countries[owner]?.econ?.gdp ?? 1;
}

/** Monthly score chart (SVG), from c's side. */
export function scoreChartHtml(m: WarMil, c: string, now?: number): string {
  const h = (m.hist ?? []).map((v) => (sideOf(m, c) === 'A' ? v : -v));
  if (now !== undefined) h.push(now);
  if (h.length < 2) return '<div class="muted ws-chart-empty">The chart starts after the first month of the war.</div>';
  const W = 300;
  const H = 70;
  const lo = Math.min(-20, ...h);
  const hi = Math.max(20, ...h);
  const x = (i: number) => (i / (h.length - 1)) * W;
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const pts = h.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return `<svg class="ws-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="War score by month">
    <line x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" class="z"/>
    <polyline points="${pts}" class="l"/></svg>
    <div class="ws-chart-axis"><span>${h.length - 1} month${h.length === 2 ? '' : 's'} ago</span><span>now ${sgn(h[h.length - 1])}</span></div>`;
}

/** Monthly War bulletin (head of the report): score change, land, top battles, casualties, weariness. */
export function warBulletin(state: GameState, world: WorldData, c: string, friendOf: (x: string) => boolean): string[] {
  const out: string[] = [];
  for (const w of state.wars) {
    const m = w.mil;
    if (!m || m.ended || (!m.sideA.includes(c) && !m.sideB.includes(c))) continue;
    const a = sideOf(m, c) === 'A';
    const h = m.hist ?? [];
    const now = partsFor(state, m, c).total;
    const before = h.length >= 2 ? (a ? h[h.length - 2] : -h[h.length - 2]) : null;
    const sn = m.snap ?? [];
    const s1 = sn[sn.length - 1];
    const s0 = sn[sn.length - 2];
    let line = `${w.name}: score ${sgn(now)}${before !== null ? ` (${sgn(now - before)} this month)` : ''}`;
    if (s1 && s0) {
      const ours1 = a ? s1.heldA : s1.heldB;
      const ours0 = a ? s0.heldA : s0.heldB;
      const th1 = a ? s1.heldB : s1.heldA;
      const th0 = a ? s0.heldB : s0.heldA;
      const gained = ours1 - ours0;
      const lost = th1 - th0;
      line += ` · land: ${gained > 0 ? `${gained} province${gained === 1 ? '' : 's'} taken` : gained < 0 ? `${-gained} lost back` : 'no gains'}${lost > 0 ? `, ${lost} of ours lost` : lost < 0 ? `, ${-lost} of ours freed` : ''}`;
      const ourL = (a ? s1.lossA - s0.lossA : s1.lossB - s0.lossB);
      const thL = (a ? s1.lossB - s0.lossB : s1.lossA - s0.lossA);
      line += ` · casualties ${formatPopulation(Math.max(0, ourL))} ours, ${formatPopulation(Math.max(0, thL))} theirs`;
    }
    const foe = a ? m.sideB[0] : m.sideA[0];
    line += ` · weariness: we are ${wearyOf(state, c, m) ? 'tired' : 'not tired'}, ${nameOf(world, foe)} about ${wearyOf(state, foe, m) ? 'tired' : 'not tired'} (estimate)`;
    out.push(line);
    const side = new Set([...m.sideA, ...m.sideB]);
    const big = (state.military?.log ?? [])
      .filter((b) => b.day > state.day - 31 && side.has(b.winner) && side.has(b.loser))
      .sort((x, y) => (y.divisions ? y.divisions[0] + y.divisions[1] : 0) - (x.divisions ? x.divisions[0] + x.divisions[1] : 0))
      .slice(0, 3);
    for (const b of big) {
      const where = state.provinces[b.prov]?.econ?.name ?? '?';
      const weAtt = !!b.attacker && friendOf(b.attacker);
      const div = b.divisions ? ` (our ${weAtt ? b.divisions[0] : b.divisions[1]} vs their ${weAtt ? b.divisions[1] : b.divisions[0]} divisions, we ${weAtt ? 'attacked' : 'defended'})` : '';
      const why = (b.why ?? []).find((x) => !x.endsWith(' divisions'));
      out.push(`  ${friendOf(b.winner) ? 'Won' : 'Lost'} at ${where}${div}${why ? `: ${why}` : ''}`);
    }
  }
  return out;
}

/** Front line and attack arrows for the map. */
export function frontView(state: GameState, world: WorldData, friendOf: (x: string) => boolean): { pairs: [number, number][]; arrows: AttackArrowView[] } {
  if (!state.military) return { pairs: [], arrows: [] };
  return {
    pairs: frontPairs(state),
    arrows: attackArrows(state).map((a) => ({ from: a.from, to: a.to, colour: hexNum(world.countryById.get(a.country)?.colour), progress: a.progress, battle: a.battle, ours: friendOf(a.country) })),
  };
}

/** Occupation line for the province panel: "Occupied 84 days · resistance 35% · output 40%". */
export function occupationLine(state: GameState, p: number): string {
  const o = state.military?.occupation[p];
  if (!o) return '';
  const days = Math.max(0, state.day - o.since);
  const tax = Math.round(MIL.occupierTaxShare * (1 - o.resistance / 100) * 100);
  return `Occupied ${o.since <= 0 ? 'since before 2025' : `${days} day${days === 1 ? '' : 's'}`} · resistance ${Math.round(o.resistance)}% · the occupier collects about ${tax}% of its normal tax`;
}
