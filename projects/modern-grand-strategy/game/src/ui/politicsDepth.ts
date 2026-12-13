// Rework 6c (design v0.3 §4.1): the Politics screen that shows HOW the system can change. Ideology compass
// (government, society, factions, parties), strain and its stability cost, the government type card with a
// reform preview for each neighbouring type, factions with power / loyalty / demand, the parliament
// (hemicycle, majority and two-thirds lines, vote trends), and a history of type and ruling-party changes.
// Helpers return HTML strings only (no DOM), so they can be tested.

import { GROUP_IDS, GROUP_RULES, LAW_BY_ID, LAWS, type GameState, type GroupId } from '../sim';
import { DEMAND_BY_ID } from '../sim/politics/demands';
import { DEPTH, GOV_TYPE, governmentPosition, neighbourTypes, previewReform, reformSupport, strainOf, strainTerms, type ReformPreview } from '../sim/politics/depth';
import { coalitionSeats, hasParliament, lawSupport, partyName, targetShares, type ParliamentCheck } from '../sim/politics/parties';
import { lawGateReason } from '../sim/politics/laws';
import type { PoliticsState } from '../sim/economy/types';
import { escapeHtml } from './format';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mLabel = (mi: number) => `${MONTHS[((mi % 12) + 12) % 12]} ${2025 + Math.floor(mi / 12)}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;
export const typeName = (t: string) => GOV_TYPE[t]?.name ?? t;
const fName = (g: GroupId) => GROUP_RULES[g].name.replace(' & security', '');

/** Faction colours on the compass and in the list. */
export const FACTION_COLOURS: Record<GroupId, string> = {
  workers: '#e08a6b',
  business: '#6fb3e0',
  farmers: '#9fcf6f',
  youth: '#c58be0',
  retirees: '#e0c46f',
  military: '#a3a8ad',
};

/** Plain words for a position, e.g. "state-led, a bit toward order". */
export function positionWords(pos: [number, number]): string {
  const side = (v: number, neg: string, posW: string) => {
    const a = Math.abs(v);
    if (a < 10) return null;
    const w = v < 0 ? neg : posW;
    return a < 30 ? `a bit ${w}` : a < 60 ? w : `strongly ${w}`;
  };
  const e = side(pos[0], 'state-led', 'market-led');
  const a = side(pos[1], 'open', 'order');
  if (!e && !a) return 'near the middle';
  return [e ?? 'centre on the economy', a ?? 'centre on authority'].join(', ');
}

const axisNum = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))}`;

// ---------------------------------------------------------------- compass

export interface CompassDot {
  kind: 'government' | 'society' | 'faction' | 'party';
  label: string;
  short: string;
  pos: [number, number];
  colour: string;
  tip: string;
}

export function compassDots(state: GameState, id: string): CompassDot[] {
  const pol = state.countries[id]?.pol;
  const gov = pol?.gov;
  if (!pol || !gov) return [];
  const out: CompassDot[] = [];
  const ps = pol.parties;
  if (ps && pol.democracy)
    for (const p of ps.list)
      out.push({
        kind: 'party',
        label: partyName(p),
        short: p.letter,
        pos: p.pos,
        colour: p.colour,
        tip: `${partyName(p)}: ${p.share.toFixed(1)}% of the vote, ${p.seats} seats${p.id === ps.ruling ? ', ruling party' : ps.coalition.includes(p.id) ? ', in the coalition' : ''}. Sits ${positionWords(p.pos)} (${axisNum(p.pos[0])}, ${axisNum(p.pos[1])}).`,
      });
  for (const g of GROUP_IDS) {
    const f = gov.factions[g];
    out.push({
      kind: 'faction',
      label: fName(g),
      short: fName(g).slice(0, 2),
      pos: f.pos,
      colour: FACTION_COLOURS[g],
      tip: `${fName(g)} (faction): ${pct(f.power)} of power, loyalty ${Math.round(f.loyalty)}. Wants ${positionWords(f.pos)} (${axisNum(f.pos[0])}, ${axisNum(f.pos[1])}). Society's dot is the average of the factions, weighted by power.`,
    });
  }
  out.push({ kind: 'society', label: 'Society', short: 'S', pos: gov.socPos, colour: '#ffffff', tip: `Society: where the factions are on average, weighted by their power: ${positionWords(gov.socPos)} (${axisNum(gov.socPos[0])}, ${axisNum(gov.socPos[1])}). It moves when factions gain or lose power (a new government type changes who has a voice).` });
  out.push({ kind: 'government', label: 'Government', short: 'G', pos: gov.govPos, colour: '#e7c26d', tip: `Your government: the average of your laws: ${positionWords(gov.govPos)} (${axisNum(gov.govPos[0])}, ${axisNum(gov.govPos[1])}). Change laws (Laws panel, L) to move this dot.` });
  return out;
}

/** SVG compass: x = economy (state-led left, market-led right), y = authority (order top, open bottom). */
export function compassSvg(dots: CompassDot[]): string {
  const W = 300;
  const H = 230;
  const cx = W / 2;
  const cy = H / 2;
  const R = 92;
  // Zoom in when every dot is near the middle (most countries): the box edge is then ±50 or ±75, not ±100.
  const ext = Math.max(...dots.map((d) => Math.max(Math.abs(d.pos[0]), Math.abs(d.pos[1]))), 1);
  const Z = ext <= 45 ? 50 : ext <= 70 ? 75 : 100;
  const X = (v: number) => cx + (v / Z) * R * 1.45;
  const Y = (v: number) => cy - (v / Z) * R;
  const gov = dots.find((d) => d.kind === 'government');
  const soc = dots.find((d) => d.kind === 'society');
  const shapes = dots
    .map((d, i) => {
      const x = X(d.pos[0]).toFixed(1);
      const y = Y(d.pos[1]).toFixed(1);
      const attr = `data-dot="${i}" class="pc-dot pc-${d.kind}" tabindex="0"`;
      if (d.kind === 'party') return `<g ${attr}><rect x="${(+x - 6).toFixed(1)}" y="${(+y - 6).toFixed(1)}" width="12" height="12" rx="2" fill="${d.colour}" stroke="#0b1520" stroke-width="1"/><text x="${x}" y="${(+y + 3).toFixed(1)}" text-anchor="middle" class="pc-t pc-dark">${escapeHtml(d.short)}</text><title>${escapeHtml(d.tip)}</title></g>`;
      if (d.kind === 'faction') return `<g ${attr}><circle cx="${x}" cy="${y}" r="8" fill="${d.colour}" fill-opacity="0.9" stroke="#0b1520"/><text x="${x}" y="${(+y + 3).toFixed(1)}" text-anchor="middle" class="pc-t pc-dark">${escapeHtml(d.short)}</text><title>${escapeHtml(d.tip)}</title></g>`;
      if (d.kind === 'society') return `<g ${attr}><path d="M${x} ${(+y - 9).toFixed(1)} l9 9 l-9 9 l-9 -9 z" fill="#fff" stroke="#0b1520" stroke-width="1.5"/><text x="${x}" y="${(+y + 3.5).toFixed(1)}" text-anchor="middle" class="pc-t pc-dark">S</text><title>${escapeHtml(d.tip)}</title></g>`;
      return `<g ${attr}><circle cx="${x}" cy="${y}" r="9.5" fill="${d.colour}" stroke="#0b1520" stroke-width="1.5"/><text x="${x}" y="${(+y + 3.5).toFixed(1)}" text-anchor="middle" class="pc-t pc-dark">G</text><title>${escapeHtml(d.tip)}</title></g>`;
    })
    .join('');
  const link = gov && soc ? `<line x1="${X(gov.pos[0]).toFixed(1)}" y1="${Y(gov.pos[1]).toFixed(1)}" x2="${X(soc.pos[0]).toFixed(1)}" y2="${Y(soc.pos[1]).toFixed(1)}" class="pc-gap"/>` : '';
  return `<svg class="pc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ideology compass">
    <rect x="${X(-Z)}" y="${Y(Z)}" width="${X(Z) - X(-Z)}" height="${Y(-Z) - Y(Z)}" class="pc-box"/>
    <line x1="${X(-Z)}" y1="${cy}" x2="${X(Z)}" y2="${cy}" class="pc-axis"/>
    <line x1="${cx}" y1="${Y(Z)}" x2="${cx}" y2="${Y(-Z)}" class="pc-axis"/>
    <text x="${cx}" y="${Y(Z) - 5}" text-anchor="middle" class="pc-lab">▲ Order (central authority)</text>
    <text x="${cx}" y="${Y(-Z) + 13}" text-anchor="middle" class="pc-lab">▼ Open (individual freedom)</text>
    <text x="${X(-Z) + 3}" y="${cy - 5}" class="pc-lab">◀ State-led</text>
    <text x="${X(Z) - 3}" y="${cy - 5}" text-anchor="end" class="pc-lab">Market-led ▶</text>
    ${Z < 100 ? `<text x="${X(Z) - 3}" y="${Y(-Z) - 4}" text-anchor="end" class="pc-lab pc-zoom">zoomed: edges at ±${Z} of 100</text>` : ''}
    ${link}${shapes}
  </svg>`;
}

/** One law step that moves the government toward society (the biggest strain cut first). */
export function strainSuggestions(state: GameState, id: string, n = 3): { law: string; from: number; to: number; cut: number }[] {
  const pol = state.countries[id]?.pol;
  const gov = pol?.gov;
  if (!pol?.laws || !gov) return [];
  const out: { law: string; from: number; to: number; cut: number }[] = [];
  for (const def of LAWS) {
    const s = pol.laws[def.id];
    if (!s || s.progress < 1) continue;
    for (const to of [s.level - 1, s.level + 1]) {
      if (to < 0 || to >= def.levels.length || lawGateReason(pol, def.id, to)) continue;
      const laws = { ...pol.laws, [def.id]: { ...s, level: to, from: to, progress: 1 } };
      const strain = strainOf(governmentPosition({ ...pol, laws } as PoliticsState), gov.socPos);
      if (strain < gov.strain - 0.05) out.push({ law: def.id, from: s.level, to, cut: gov.strain - strain });
    }
  }
  return out.sort((a, b) => b.cut - a.cut).slice(0, n);
}

export function strainHtml(state: GameState, id: string): string {
  const pol = state.countries[id]!.pol!;
  const gov = pol.gov!;
  const term = strainTerms(pol)[0]?.value ?? 0;
  const max = DEPTH.strain.max;
  const dist = Math.round(gov.strain * DEPTH.strain.divisor);
  const dE = gov.socPos[0] - gov.govPos[0];
  const dA = gov.socPos[1] - gov.govPos[1];
  const dir = [Math.abs(dE) >= 5 ? (dE < 0 ? 'more state-led' : 'more market-led') : null, Math.abs(dA) >= 5 ? (dA < 0 ? 'more open' : 'more order') : null].filter(Boolean).join(' and ');
  const why =
    term < -0.05
      ? `Your laws are ${dist} points away from society (strain ${gov.strain.toFixed(1)}; ${gov.strain0.toFixed(1)} at the start, which counts as normal). Each point of strain above the start costs 1 stability, up to −${max}.`
      : term > 0.05
        ? `Your laws are closer to society than at the start (strain ${gov.strain.toFixed(1)}, was ${gov.strain0.toFixed(1)}), so stability gets a bonus.`
        : `Your laws are ${dist} points from society (strain ${gov.strain.toFixed(1)}), the same as at the start: no stability cost.`;
  const sug = strainSuggestions(state, id);
  return `<div class="pc-strain">
    <div class="pc-strain-top"><span class="stat-label">Ideology strain</span><b>${gov.strain.toFixed(1)}</b><span class="stat-label">Stability effect</span><b class="${term < -0.05 ? 'bad' : term > 0.05 ? 'good' : ''}">${term >= 0 ? '+' : '−'}${Math.abs(term).toFixed(1)}</b></div>
    <div class="muted">${escapeHtml(why)}${dir ? ` Society wants ${escapeHtml(dir)} laws.` : ''}</div>
    ${sug.length ? `<div class="pc-sug"><span class="stat-label">Law steps toward society</span>${sug.map((s) => `<div><b>${escapeHtml(LAW_BY_ID[s.law].name)}</b>: ${escapeHtml(LAW_BY_ID[s.law].levels[s.from].name)} → ${escapeHtml(LAW_BY_ID[s.law].levels[s.to].name)} <span class="good">strain −${s.cut.toFixed(1)}</span></div>`).join('')}</div>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- government type and reforms

const ELECTIONS_WORDS = { free: 'Free elections', limited: 'Limited elections', none: 'No elections' } as const;
const SPEED_WORDS = { fast: 'fast', medium: 'medium', slow: 'slow' } as const;

/** Rework 6d: how close the country is to mass protests (design §4.4 road 3), in plain words. */
export function protestRiskHtml(pol: PoliticsState): string {
  const gov = pol.gov!;
  const R = DEPTH.revolution;
  if (gov.protestDeal) return `<b class="bad">talks under way</b> <small>(the protest leaders' terms are on your Desk)</small>`;
  const low = pol.stability < R.stabilityBelow;
  const months = low ? `stability under ${R.stabilityBelow} for ${Math.min(gov.lowStab, R.months)} of ${R.months} months` : `only if stability stays under ${R.stabilityBelow} for ${R.months} months (now ${pol.stability.toFixed(0)})`;
  // The faction closest to leading them: strong enough (35%+ of power) and how far its loyalty is from 25.
  let best: GroupId | null = null;
  for (const g of GROUP_IDS) {
    const f = gov.factions[g];
    if (f.power >= R.minPower && (!best || f.loyalty < gov.factions[best].loyalty)) best = g;
  }
  const leader = best
    ? gov.factions[best].loyalty < R.loyaltyBelow
      ? `<b class="bad">${escapeHtml(GROUP_RULES[best].name)} would lead them</b> (loyalty ${Math.round(gov.factions[best].loyalty)}, under ${R.loyaltyBelow})`
      : `${escapeHtml(GROUP_RULES[best].name)} could lead them if loyalty fell under ${R.loyaltyBelow} (now ${Math.round(gov.factions[best].loyalty)})`
    : `no faction has the ${Math.round(R.minPower * 100)}% of power needed to lead them`;
  const state = low && best && gov.factions[best].loyalty < R.loyaltyBelow ? '<b class="bad">likely soon</b>' : low ? '<b>pressure building</b>' : 'calm';
  return `${state} <small>(${months}; ${leader})</small>`;
}

export function govTypeHtml(state: GameState, id: string, open: string | null, queued: string | null): string {
  const pol = state.countries[id]!.pol!;
  const gov = pol.gov!;
  const t = GOV_TYPE[gov.type];
  const months = DEPTH.reformMonths[t?.reform ?? 'medium'];
  const coup = gov.coupChance * 12;
  const info = `<dl class="bp-grid">
      <dt>Elections</dt><dd>${ELECTIONS_WORDS[t?.elections ?? 'none']}</dd>
      <dt>Main score</dt><dd>${t?.mainScore === 'approval' ? 'Approval (voters judge you)' : 'Stability (keep the country calm)'}</dd>
      <dt>Reform speed</dt><dd>${SPEED_WORDS[t?.reform ?? 'medium']}: a change of type takes ${months} months</dd>
      <dt>Coup risk</dt><dd>×${(t?.coupRisk ?? 0).toFixed(1)} · now <b class="${coup > 0.05 ? 'bad' : ''}">${coup < 0.001 ? '0%' : `${(coup * 100).toFixed(coup < 0.1 ? 1 : 0)}%`} a year</b> <small>(army loyalty ${Math.round(gov.factions.military.loyalty)}; coups need it under ${DEPTH.coup.loyaltyLine})</small></dd>
      <dt>Mass protests</dt><dd>${protestRiskHtml(pol)}</dd>
      ${t?.note ? `<dt>Note</dt><dd><small>${escapeHtml(t.note)}</small></dd>` : ''}
    </dl>`;
  let body: string;
  if (gov.reform) {
    const r = gov.reform;
    const sup = reformSupport(state, id, r.target).reduce((s, f) => s + (f.supports ? f.power : 0), 0);
    body = `<div class="pg-reform">
      <div><b>Reform under way: ${escapeHtml(typeName(gov.type))} → ${escapeHtml(typeName(r.target))}</b></div>
      <div class="bar"><i style="width:${Math.round((100 * r.done) / r.months)}%"></i></div>
      <div class="muted">${r.done} of ${r.months} months · stability −${(DEPTH.reform.stabilityCost / r.months).toFixed(1)} a month</div>
      ${
        r.forced
          ? '<div class="muted">Promised to the protesters: it cannot be cancelled.</div>'
          : `<div>Support now: <b class="${sup < DEPTH.reform.cancelBelow ? 'bad' : sup < 0.5 ? '' : 'good'}">${pct(sup)} of power</b>. <span class="muted">It is cancelled if support falls under ${pct(DEPTH.reform.cancelBelow)} (stability ${DEPTH.reform.cancelStability}).</span></div>
             <div class="bp-act"><button class="btn btn-small btn-ghost" data-cancel-reform>Call off the reform</button></div>`
      }
    </div>`;
  } else {
    const targets = neighbourTypes(gov.type).filter((x) => !GOV_TYPE[x]?.monarchy || gov.monarch);
    body = `<div class="muted pg-how">A reform can only go one step on the ladder. Pick a type to see every check before you start.</div>
      ${targets
        .map((x) => {
          const pv = previewReform(state, id, x, true);
          const sel = open === x;
          const ok = pv && pv.allowed && (!pv.parliament || pv.parliament.ok);
          return `<button class="bd-row pg-target${sel ? ' sel' : ''}" data-reform-open="${x}" aria-expanded="${sel}">
            <span class="bd-name">${escapeHtml(typeName(x))}</span>
            <span class="bd-cost">${pv?.months ?? months} mo</span>
            <span class="bd-why">${queued === x ? '<span class="pending">Ordered</span>' : ok ? '<span class="good">All checks pass</span>' : escapeHtml(pv?.reasons[0] ?? (pv?.parliament && !pv.parliament.ok ? 'Parliament: two thirds needed' : ''))}</span>
          </button>${sel && pv ? reformCardHtml(state, id, pv, queued === x) : ''}`;
        })
        .join('')}`;
  }
  return `<div class="pg-type">${info}<div class="sp-sec">Change government</div>${body}</div>`;
}

export function reformCardHtml(state: GameState, id: string, pv: ReformPreview, queued: boolean): string {
  const pol = state.countries[id]!.pol!;
  const gov = pol.gov!;
  const parl = pv.parliament;
  const checks: { ok: boolean; text: string }[] = [
    { ok: true, text: `Next to ${typeName(pv.from)} on the reform ladder` },
    { ok: !gov.reform, text: 'No other reform under way' },
    { ok: pol.stability >= DEPTH.reform.minStability, text: `Stability ${DEPTH.reform.minStability}+ (now ${pol.stability.toFixed(0)})` },
    { ok: pv.support >= pv.needed, text: `Factions with ${pct(pv.needed)} of power support it (now ${pct(pv.support)})` },
  ];
  if (parl) checks.push({ ok: parl.ok, text: `Two thirds of parliament (now ${pct(parl.support)}, ${Math.round(parl.support * (pol.parties?.seats ?? 300))} of ${pol.parties?.seats ?? 300} seats)` });
  const losers = pv.factions.filter((f) => f.powerAfter < f.power - 0.01);
  const gainers = pv.factions.filter((f) => f.powerAfter > f.power + 0.01);
  const sup = pv.factions.filter((f) => f.supports).map((f) => fName(f.id));
  const against = pv.factions.filter((f) => !f.supports).map((f) => fName(f.id));
  const tgt = GOV_TYPE[pv.to];
  const otherOk = pv.allowed;
  const dealParty = parl && !parl.ok ? pol.parties?.list.find((p) => p.id === parl.dealParty) : null;
  let act: string;
  if (queued) act = '<span class="pending">Ordered: it starts when the game runs</span>';
  else if (!otherOk) act = `<div class="bp-blocked">Cannot start: ${escapeHtml(pv.reasons[0])}</div><button class="btn btn-primary btn-small" disabled>Start reform</button>`;
  else if (parl && !parl.ok && !dealParty) act = `<div class="bp-blocked">Cannot start: parliament has ${pct(parl.support)}, two thirds needed, and no single party can tip it.</div><button class="btn btn-primary btn-small" disabled>Start reform</button>`;
  else if (parl && !parl.ok && dealParty) act = `<div class="bp-blocked">Parliament is short (${pct(parl.support)} of seats). ${escapeHtml(partyName(dealParty))} could tip it: asking puts a deal on your Desk.</div><button class="btn btn-primary btn-small" data-reform="${pv.to}">Ask parliament (make a deal)</button>`;
  else act = `<button class="btn btn-primary btn-small" data-reform="${pv.to}">Start reform (${pv.months} months)</button>`;
  return `<div class="bp-card pg-card" data-reform-card="${pv.to}">
    <div class="bp-title">${escapeHtml(typeName(pv.from))} <span class="muted">→ ${escapeHtml(typeName(pv.to))}</span></div>
    <dl class="bp-grid">
      <dt>Afterwards</dt><dd>${ELECTIONS_WORDS[tgt?.elections ?? 'none']}; main score ${tgt?.mainScore ?? 'stability'}; coup risk ×${(tgt?.coupRisk ?? 0).toFixed(1)}</dd>
      <dt>Time</dt><dd>${pv.months} months</dd>
      <dt>Stability</dt><dd class="bad">−${pv.stabilityCost} spread over the reform</dd>
      <dt>Lose power</dt><dd>${losers.length ? `<span class="bad">${escapeHtml(losers.map((f) => `${fName(f.id)} ${pct(f.power)} → ${pct(f.powerAfter)}`).join(', '))}</span> <small>(loyalty ${DEPTH.loyalty.reformLoser})</small>` : 'none'}</dd>
      <dt>Gain power</dt><dd>${gainers.length ? `<span class="good">${escapeHtml(gainers.map((f) => `${fName(f.id)} ${pct(f.power)} → ${pct(f.powerAfter)}`).join(', '))}</span>` : 'none'}</dd>
      <dt>For / against</dt><dd>${escapeHtml(sup.join(', ') || 'nobody')} <span class="muted">/ ${escapeHtml(against.join(', ') || 'nobody')}</span></dd>
    </dl>
    <div class="bp-sub">Checks</div>
    <ul class="bp-needs">${checks.map((c) => `<li class="${c.ok ? 'ok' : 'no'}"><span>${c.ok ? '✓' : '✗'}</span>${escapeHtml(c.text)}</li>`).join('')}</ul>
    <div class="bp-sub">Laws that will be forced</div>
    ${
      pv.forcedLaws.length
        ? `<ul class="bp-needs">${pv.forcedLaws.map((f) => `<li><span>→</span>${escapeHtml(LAW_BY_ID[f.law]?.name ?? f.law)}: ${escapeHtml(LAW_BY_ID[f.law]?.levels[f.from].name ?? '')} → <b>${escapeHtml(LAW_BY_ID[f.law]?.levels[f.to].name ?? '')}</b></li>`).join('')}</ul>`
        : '<div class="muted">None: your laws already fit.</div>'
    }
    <div class="muted pg-note">If support falls under ${pct(DEPTH.reform.cancelBelow)} of power on the way, the reform is cancelled.</div>
    <div class="bp-act pg-act">${act}</div>
  </div>`;
}

// ---------------------------------------------------------------- factions

export function factionsHtml(state: GameState, id: string, mi: number, onDesk: Set<string>): string {
  const pol = state.countries[id]!.pol!;
  const gov = pol.gov!;
  const L = DEPTH.loyalty;
  const rows = [...GROUP_IDS]
    .sort((a, b) => gov.factions[b].power - gov.factions[a].power)
    .map((g) => {
      const f = gov.factions[g];
      const d = f.demand ? DEMAND_BY_ID[f.demand.id] : null;
      const left = f.demand ? Math.max(0, f.demand.until - mi) : 0;
      const loy = Math.round(f.loyalty);
      const demand = d
        ? `<div class="pf-dem"><b>Wants:</b> ${escapeHtml(d.title)} <span class="muted">· ${left} mo left</span>
            <div class="muted">Meet it: loyalty +${L.met} (${escapeHtml(d.meetText)}). Ignore it: ${L.ignored}. Refuse: ${L.refused}.</div>
            ${onDesk.has(`desk_demand_${g}`) ? `<button class="btn btn-ghost btn-small" data-open-desk>Decide on the Desk (J)</button>` : f.demand?.carded ? '<span class="muted">Already answered or waiting.</span>' : '<span class="muted">Arrives on your Desk soon.</span>'}</div>`
        : `<div class="pf-dem muted">No demand now${f.nextDemand > mi ? ` (next in about ${f.nextDemand - mi} mo)` : ''}.</div>`;
      return `<div class="pf" data-faction="${g}">
        <div class="pf-top"><span class="pf-sw" style="background:${FACTION_COLOURS[g]}"></span><b>${escapeHtml(fName(g))}</b>
          <span class="pf-pow" title="Share of power under a ${escapeHtml(typeName(gov.type).toLowerCase())}"><i style="width:${Math.round(f.power * 100)}%;background:${FACTION_COLOURS[g]}"></i></span><span class="pf-num">${pct(f.power)}</span>
          <span class="pf-loy ${loy < 25 ? 'bad' : loy < 40 ? 'warn' : loy >= 60 ? 'good' : ''}" title="Loyalty 0-100: their approval plus remembered favours and slights">loyalty ${loy}</span></div>
        <div class="muted pf-pos">${escapeHtml(positionWords(f.pos))}</div>
        ${demand}
      </div>`;
    })
    .join('');
  return `<div class="pf-list">${rows}</div><div class="muted pf-foot">Danger signs: army loyalty under ${DEPTH.coup.loyaltyLine} (coup risk); a faction with ${pct(DEPTH.revolution.minPower)}+ of power under loyalty ${DEPTH.revolution.loyaltyBelow} while stability stays under ${DEPTH.revolution.stabilityBelow} for ${DEPTH.revolution.months} months (mass protests).</div>`;
}

// ---------------------------------------------------------------- parliament

/** Half-donut wedge path from angle a0 to a1 (radians, 0 = left, π = right). */
function wedge(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const p = (r: number, a: number) => `${(cx - r * Math.cos(a)).toFixed(2)} ${(cy - r * Math.sin(a)).toFixed(2)}`;
  const big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r1, a0)} A${r1} ${r1} 0 ${big} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${big} 0 ${p(r0, a0)} Z`;
}

export function parliamentHtml(state: GameState, id: string, election: { date: string; monthsLeft: number } | null): string {
  const pol = state.countries[id]!.pol!;
  const ps = pol.parties;
  if (!ps || !pol.democracy) {
    const t = typeName(pol.gov?.type ?? '').toLowerCase();
    return `<div class="muted pp-none">No elected parliament under a ${escapeHtml(t)}. Power sits with the factions below; the ruler answers to them, not to voters.</div>`;
  }
  const co = ps.list.filter((p) => ps.coalition.includes(p.id)).sort((a, b) => (a.id === ps.ruling ? -1 : b.id === ps.ruling ? 1 : b.seats - a.seats));
  const opp = ps.list.filter((p) => !ps.coalition.includes(p.id)).sort((a, b) => b.seats - a.seats);
  const order = [...co, ...opp];
  const cx = 150;
  const cy = 124;
  let acc = 0;
  const arcs = order
    .map((p) => {
      const a0 = (Math.PI * acc) / ps.seats;
      acc += p.seats;
      const a1 = (Math.PI * acc) / ps.seats;
      if (p.seats <= 0) return '';
      return `<path d="${wedge(cx, cy, 52, 100, a0, a1)}" fill="${p.colour}" ${ps.coalition.includes(p.id) ? '' : 'fill-opacity="0.5"'} stroke="#0b1520" stroke-width="1"><title>${escapeHtml(partyName(p))}: ${p.seats} seats</title></path>`;
    })
    .join('');
  const line = (frac: number, label: string, cls: string) => {
    const a = Math.PI * frac;
    const x0 = cx - 46 * Math.cos(a);
    const y0 = cy - 46 * Math.sin(a);
    const x1 = cx - 108 * Math.cos(a);
    const y1 = cy - 108 * Math.sin(a);
    return `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" class="pp-line ${cls}"/><text x="${(cx - 114 * Math.cos(a)).toFixed(1)}" y="${(cy - 114 * Math.sin(a) - 2).toFixed(1)}" text-anchor="${frac > 0.55 ? 'start' : 'middle'}" class="pc-lab">${label}</text>`;
  };
  const coSeats = coalitionSeats(ps);
  const ruling = ps.list.find((p) => p.id === ps.ruling)!;
  const target = targetShares(state, id, pol, ps);
  const rows = order
    .map((p) => {
      const tag = p.id === ps.ruling ? 'ruling' : ps.coalition.includes(p.id) ? 'partner' : 'opposition';
      const tr = (target[p.id] ?? p.share) - p.share;
      const arrow = Math.abs(tr) < 0.3 ? '<span class="muted" title="Steady">→</span>' : tr > 0 ? `<span class="good" title="Polls say it is rising toward ${target[p.id].toFixed(1)}%">▲ ${tr.toFixed(1)}</span>` : `<span class="bad" title="Polls say it is falling toward ${target[p.id].toFixed(1)}%">▼ ${Math.abs(tr).toFixed(1)}</span>`;
      return `<div class="pol-party" data-party="${p.id}"><span class="pp-sw" style="background:${p.colour}"></span><span class="pp-name">${escapeHtml(partyName(p))} <span class="muted">${tag}</span></span><b>${p.share.toFixed(1)}%</b><span class="pp-tr">${arrow}</span><span class="muted pp-seats">${p.seats}</span></div>`;
    })
    .join('');
  const half = Math.floor(ps.seats / 2) + 1;
  const twoThirds = Math.ceil((2 * ps.seats) / 3);
  return `<div class="pp">
    <svg class="pp-svg" viewBox="0 0 300 134" role="img" aria-label="Seats in parliament">${arcs}${line(0.5, `Majority ${half}`, 'maj')}${line(2 / 3, `⅔ ${twoThirds}`, 'two')}
      <text x="${cx}" y="${cy - 14}" text-anchor="middle" class="pp-big">${coSeats}</text><text x="${cx}" y="${cy - 1}" text-anchor="middle" class="pc-lab">of ${ps.seats} seats</text></svg>
    <div class="pp-sum">Government: <b>${escapeHtml(partyName(ruling))}</b>${co.length > 1 ? ` + ${co.length - 1} partner${co.length > 2 ? 's' : ''}` : ''} · <b class="${coSeats >= half ? 'good' : 'bad'}">${coSeats}</b> seats: ${coSeats >= twoThirds ? 'enough for constitution changes (⅔)' : coSeats >= half ? 'a majority for laws, not for constitution changes (⅔)' : 'no majority: every law needs other parties'}.${election ? ` Next election <b>${escapeHtml(election.date)}</b> (${election.monthsLeft === 0 ? 'this month' : `in ${election.monthsLeft} mo`}).` : ''}</div>
    <div class="pp-head"><span>Party</span><span>Vote</span><span title="Where the polls are heading">Trend</span><span>Seats</span></div>
    <div class="pol-parties">${rows}</div>
  </div>`;
}

// ---------------------------------------------------------------- history

export function historyHtml(state: GameState, id: string, dateOf: (day: number) => string): string {
  const pol = state.countries[id]!.pol!;
  const items: { day: number; text: string }[] = [];
  const kindWords = { reform: 'reform', coup: 'coup', revolution: 'revolution' } as const;
  for (const h of pol.gov?.history ?? []) items.push({ day: h.day, text: `${typeName(h.from)} → ${typeName(h.to)} (${kindWords[h.kind]})` });
  for (const n of state.politics?.news ?? []) if (n.country === id && n.kind === 'election' && /lost the election/.test(n.text)) items.push({ day: n.day, text: `Ruling party changed: ${n.text.replace(/^[^:]+: /, '')}` });
  items.sort((a, b) => b.day - a.day);
  return items.length
    ? `<div class="pol-hist pg-hist">${items.map((i) => `<div class="pol-news mine"><span class="muted">${escapeHtml(dateOf(i.day))}</span> ${escapeHtml(i.text)}</div>`).join('')}</div>`
    : `<div class="muted">No change of government type or ruling party yet. Start: ${escapeHtml(typeName(pol.gov?.history[0]?.from ?? pol.gov?.type ?? ''))}.</div>`;
}

// ---------------------------------------------------------------- laws panel helpers

export interface LawGate {
  /** Not allowed under the government type (reason), or null. */
  typeBlock: string | null;
  /** Parliament vote, or null when there is no parliament. */
  parl: ParliamentCheck | null;
  dealParty: string | null;
}

export function lawGate(state: GameState, id: string, law: string, level: number): LawGate {
  const pol = state.countries[id]!.pol!;
  const typeBlock = lawGateReason(pol, law, level);
  const parl = !typeBlock && hasParliament(pol) ? lawSupport(pol, law, level) : null;
  const dp = parl && !parl.ok && parl.dealParty ? pol.parties!.list.find((p) => p.id === parl.dealParty) : null;
  return { typeBlock, parl, dealParty: dp ? partyName(dp) : null };
}

export function lawGateHtml(g: LawGate): string {
  if (g.typeBlock) return `<span class="lg no">✗ ${escapeHtml(g.typeBlock)}: change the government type first</span>`;
  const parts = ['<span class="lg ok">✓ Allowed by the government type</span>'];
  if (g.parl) {
    const need = g.parl.needed > 0.6 ? 'two thirds' : 'more than half';
    if (g.parl.ok) parts.push(`<span class="lg ok">✓ Parliament ${pct(g.parl.support)} (${need} needed)</span>`);
    else if (g.dealParty) parts.push(`<span class="lg no">✗ Parliament ${pct(g.parl.support)} (${need} needed). ${escapeHtml(g.dealParty)} could tip it: make a deal</span>`);
    else parts.push(`<span class="lg no">✗ Parliament ${pct(g.parl.support)} (${need} needed); no single party can tip it</span>`);
  }
  return parts.join('');
}

export { mLabel };
