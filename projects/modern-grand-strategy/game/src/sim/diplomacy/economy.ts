// Trade deals and sanctions in the economy (design §3.5): growth points and tariff revenue.
// Measured against the start (sanctions already in force on 1 January 2025 are inside the starting
// growth), so the start stays neutral.
import type { GameState } from '../state';
import { clamp, pushTerm, type Term } from '../util';
import { ramp } from './relations';
import { DIPLO } from './rules';

interface Raw {
  hit: number;
  cost: number;
  share: number;
  trade: number;
  deals: number;
}

function rawEffects(state: GameState): Record<string, Raw> {
  const d = state.diplomacy!;
  const E = DIPLO.econ;
  const gdp = (c: string) => state.countries[c]?.econ?.gdp ?? 0;
  let world = 0;
  for (const c of Object.values(state.countries)) world += c.econ?.gdp ?? 0;
  const out: Record<string, Raw> = {};
  const get = (c: string) => (out[c] ??= { hit: 0, cost: 0, share: 0, trade: 0, deals: 0 });
  for (const c of Object.keys(state.countries)) if (state.countries[c].econ) get(c);
  for (const s of d.sanctions) {
    if (!out[s.target] || !out[s.by]) continue;
    const r = s.start ? 1 : ramp(state, s.since, E.sanctionRampDays);
    get(s.target).share += (gdp(s.by) / Math.max(1, world)) * r;
    get(s.by).cost -= E.sanctionCostPts * Math.min(1, (E.sanctionCostSize * gdp(s.target)) / Math.max(1, gdp(s.by))) * r;
  }
  for (const t of d.tradeDeals) {
    if (!out[t.a] || !out[t.b]) continue;
    const r = ramp(state, t.since, DIPLO.rel.tradeRampDays);
    for (const [me, other] of [
      [t.a, t.b],
      [t.b, t.a],
    ]) {
      get(me).trade += E.tradePerDeal * Math.min(1, (E.tradeSizeFactor * gdp(other)) / Math.max(1, gdp(me))) * r;
      get(me).deals += r;
    }
  }
  for (const r of Object.values(out)) {
    r.hit = 0 - Math.min(E.sanctionTargetMax, E.sanctionTargetPts * r.share);
    r.cost = Math.max(-E.sanctionCostMax, r.cost);
    r.trade = Math.min(E.tradeMax, r.trade);
  }
  return out;
}

/** Monthly (and once at the start with `setBase`): growth and tariff effects for every country. */
export function updateDiploEconomy(state: GameState, setBase = false): void {
  const d = state.diplomacy!;
  const raw = rawEffects(state);
  for (const c of Object.keys(raw).sort()) {
    const econ = state.countries[c].econ!;
    const cd = d.countries[c];
    if (!cd) continue;
    const r = raw[c];
    if (setBase) {
      cd.sanctionHit0 = r.hit;
      cd.sanctionCost0 = r.cost;
      cd.sanctionShare0 = r.share;
    }
    const hit = r.hit - cd.sanctionHit0;
    const cost = r.cost - cd.sanctionCost0;
    const terms: Term[] = [];
    pushTerm(terms, 'trade_deals', 'Trade deals', r.trade);
    pushTerm(terms, 'sanctions_on_us', 'Sanctions on us (vs 1 Jan 2025)', hit);
    pushTerm(terms, 'our_sanctions', 'Our sanctions on others (vs 1 Jan 2025)', cost);
    const growth = r.trade + hit + cost;
    const tariffFactor = clamp(1 - DIPLO.econ.sanctionTariffCut * (r.share - cd.sanctionShare0) - DIPLO.econ.tradeTariffCut * r.deals, 0.3, 1.2);
    econ.diplo = { growth, tariffFactor, terms };
  }
}
