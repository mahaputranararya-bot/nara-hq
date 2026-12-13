// Approval by group, national approval and stability (design §3.4), with "why" breakdowns (§3.4.5).

import { GROUP_IDS, GROUP_RULES, INDICATOR_IDS, INDICATOR_NAMES, LINE_BY_ID, PROJECT_BY_ID, PROJECT_RULES, RULES, TAX_IDS, TAX_NAMES, type GroupId } from '../defs';
import type { EconomyState, GroupState, PoliticsState } from '../economy/types';
import type { GameState } from '../state';
import { clamp, pushTerm, smoothLn, sumTerms, type Term } from '../util';
import { extraTerms } from './mods';
import { techMoodTerms } from '../research';
import { strainTerms } from './depth';

const A = RULES.approvalRules;
const GS = RULES.groupSizes;
const CA = RULES.coderAdditions;

/** Group sizes as shares of adults (§3.4.1). */
export function groupSizes(econ: EconomyState): Record<GroupId, number> {
  const ig = econ.incomeGroup;
  const retirees = clamp(econ.old / econ.adultShare, 0, 0.6);
  const youth = GS.youthShareOfAdults[ig];
  const W = Math.max(0.1, 1 - retirees - youth);
  const adults = econ.pop * econ.adultShare;
  const military =
    econ.armedForces !== null && adults > 0 ? Math.min(0.05, (3 * econ.armedForces) / adults) : CA.defaultMilitaryGroupShare;
  const farmers = W * econ.farmShare;
  const business = W * GS.businessShareOfW;
  const workers = Math.max(CA.minWorkersShare, W - farmers - business - military);
  const raw = { workers, business, farmers, youth, retirees, military };
  const s = Object.values(raw).reduce((a, b) => a + b, 0);
  return Object.fromEntries(GROUP_IDS.map((g) => [g, raw[g] / s])) as Record<GroupId, number>;
}

function setWeights(econ: EconomyState, pol: PoliticsState): void {
  const sizes = groupSizes(econ);
  let d = 0;
  let n = 0;
  for (const g of GROUP_IDS) {
    d += sizes[g] * GROUP_RULES[g].voice.democracy;
    n += sizes[g] * GROUP_RULES[g].voice.nonDemocracy;
  }
  for (const g of GROUP_IDS) {
    const gs = pol.groups[g];
    gs.size = sizes[g];
    gs.weight = (sizes[g] * GROUP_RULES[g].voice.democracy) / d;
    gs.powerWeight = (sizes[g] * GROUP_RULES[g].voice.nonDemocracy) / n;
  }
}

export function setupPolitics(econ: EconomyState, govType: string | null, politicalStability?: number): PoliticsState {
  const groups = {} as Record<GroupId, GroupState>;
  for (const g of GROUP_IDS) groups[g] = { size: 0, weight: 0, powerWeight: 0, approval: A.start, target: A.start, terms: [{ key: 'start', label: 'Start', value: A.start }] };
  // stability₀ = 55 + 20 × PS (public order starts at 50 + 20 × PS, so PS can be read back from it).
  const ps = politicalStability ?? (econ.indicators.public_order.start - 50) / 20;
  const s0 = clamp(55 + 20 * ps, 10, 95);
  const pol: PoliticsState = {
    democracy: !(govType && RULES.nonDemocracyGovTypes.includes(govType)),
    groups,
    approval: A.start,
    approvalTarget: A.start,
    approvalTerms: [],
    support: A.start,
    stability: s0,
    stability0: s0,
    stabilityTarget: s0,
    stabilityTerms: [{ key: 'start', label: 'Start', value: s0 }],
    habit: {
      growth: econ.growth.start,
      inflation: econ.inflation.start,
      unemployment: econ.unemployment.start,
      income: econ.taxes.income.rate0,
      corporate: econ.taxes.corporate.rate0,
      vat: econ.taxes.vat.rate0,
    },
  };
  setWeights(econ, pol);
  return pol;
}

/** Recompute group sizes (once a year, as the population ages). */
export function updateGroupSizes(econ: EconomyState, pol: PoliticsState): void {
  setWeights(econ, pol);
}

const good = (v: number) => (v > 0 ? v * A.goodNewsFactor : v);

export function politicsMonthly(state: GameState, countryId: string, econ: EconomyState, pol: PoliticsState): void {
  const atWar = econ.wars.length > 0;
  // Compared with what people are used to (§3.4.7 step 2); in month 1 that is the start value.
  const h = pol.habit;
  const g = econ.growth.g - h.growth;
  const infl = Math.max(-A.improvementCapPts, econ.inflation.value - h.inflation);
  const unemp = Math.max(-A.improvementCapPts, econ.unemployment.value - h.unemployment);

  // Budget lines: c per line, shared by all groups.
  const lineC: { id: string; c: number; name: string; defence: boolean }[] = [];
  for (const l of Object.values(econ.lines)) {
    const def = LINE_BY_ID[l.id];
    if (Object.keys(def.likes).length === 0) continue;
    let sm = 0.05 * l.setting0;
    if (sm <= 0) sm = 0.05 * (l.id === 'en_fuel_subsidy' ? CA.zeroStartSmoothing.fuelShare : CA.zeroStartSmoothing.discretionaryPctGdp);
    const c = clamp(Math.log((l.setting + sm) / (l.ref + sm)), A.budgetLineChangeMin, A.budgetLineChangeMax);
    lineC.push({ id: l.id, c, name: def.name, defence: l.ministry === 'defence' });
  }
  // Projects opened in the last 24 months.
  const projectAppr: Partial<Record<GroupId, number>> = {};
  for (const p of state.projects) {
    if (p.country !== countryId || p.status !== 'open' || p.approvalMonthsLeft <= 0) continue;
    const fade = p.approvalMonthsLeft / PROJECT_RULES.approvalFadeMonths;
    for (const [gid, v] of Object.entries(PROJECT_BY_ID[p.type].approval) as [GroupId, number][])
      projectAppr[gid] = (projectAppr[gid] ?? 0) + v * fade;
  }

  let approval = 0;
  let approvalTarget = 0;
  let support = 0;
  const natTerms: Term[] = [];
  for (const gid of GROUP_IDS) {
    const gs = pol.groups[gid];
    const w = GROUP_RULES[gid].w;
    const terms: Term[] = [];
    pushTerm(terms, 'growth', g >= 0 ? 'Growth higher than people are used to' : 'Growth lower than people are used to', w.growth * g);
    pushTerm(terms, 'inflation', infl >= 0 ? 'Prices rising faster' : 'Prices rising more slowly', good(w.inflation * infl));
    pushTerm(terms, 'unemployment', unemp >= 0 ? 'More people out of work' : 'Fewer people out of work', good(w.unemployment * unemp));
    for (const t of TAX_IDS) {
      const key = t === 'income' ? 'incomeTax' : t === 'corporate' ? 'corporateTax' : 'vat';
      const dt = econ.taxes[t].rate - h[t];
      pushTerm(terms, key, `${TAX_NAMES[t]} ${dt >= 0 ? '+' : ''}${dt.toFixed(1)} pts`, good(w[key] * dt));
    }
    for (const k of INDICATOR_IDS) {
      const wk = w[k];
      if (!wk) continue;
      const ind = econ.indicators[k];
      pushTerm(terms, k, INDICATOR_NAMES[k], (wk * (ind.value - ind.start)) / 10);
    }
    let lines = 0;
    const lineTerms: Term[] = [];
    for (const lc of lineC) {
      const like = LINE_BY_ID[lc.id].likes[gid];
      if (!like) continue;
      let v = good(A.budgetLineUnit * like * lc.c);
      if (gid === 'military' && atWar && lc.defence && v < 0) v *= A.warDefenceCutMultiplierForMilitary;
      lines += v;
      pushTerm(lineTerms, `line_${lc.id}`, `${lc.name} ${lc.c < 0 ? 'cut' : 'raised'}`, v);
    }
    const cap = A.budgetTotalCapPerGroup;
    if (Math.abs(lines) > cap) {
      const f = cap / Math.abs(lines);
      for (const t of lineTerms) t.value *= f;
    }
    terms.push(...lineTerms);
    const pa = clamp(projectAppr[gid] ?? 0, -5, 5);
    pushTerm(terms, 'projects', 'New projects opened', pa);
    // Stage 3: events, law changes, election honeymoon (fading) and laws in force.
    terms.push(...extraTerms(pol, gid));
    terms.push(...techMoodTerms(econ, gid));
    if (econ.res) pushTerm(terms, 'shortages', 'Shortages of food and fuel', econ.res.mood);
    const target = clamp(A.start + sumTerms(terms), A.targetMin, A.targetMax);
    gs.target = target;
    gs.approval = clamp(gs.approval + (target - gs.approval) * A.monthlyMove, 0, 100);
    gs.terms = [{ key: 'start', label: 'Start', value: A.start }, ...terms];
    approval += gs.weight * gs.approval;
    approvalTarget += gs.weight * target;
    // Rework 6d: one model. "Support of powerful groups" uses the faction power shares of the government
    // type (politics-depth.json voices); national approval keeps the popular weights (= the democracy voices,
    // which are also the faction power shares in a free democracy). The old nonDemocracy voice is only a
    // fallback for a state without a government type.
    if (pol.gov) gs.powerWeight = pol.gov.factions[gid].power;
    support += gs.powerWeight * gs.approval;
    pushTerm(natTerms, gid, GROUP_RULES[gid].name, gs.weight * gs.approval);
  }
  pol.approval = clamp(approval, 0, 100);
  pol.approvalTarget = approvalTarget;
  pol.approvalTerms = natTerms;
  pol.support = clamp(support, 0, 100);

  // People get used to budget settings (ref follows the setting over ~18 months).
  for (const l of Object.values(econ.lines)) l.ref += (l.setting - l.ref) / A.refFollowMonths;

  // People get used to taxes, prices, jobs and growth too, more slowly (~3 years).
  const hf = 1 / A.habitFollowMonths;
  h.growth += (econ.growth.g - h.growth) * hf;
  h.inflation += (econ.inflation.value - h.inflation) * hf;
  h.unemployment += (econ.unemployment.value - h.unemployment) * hf;
  for (const t of TAX_IDS) h[t] += (econ.taxes[t].rate - h[t]) * hf;

  // Stability (§3.4.4).
  const S = RULES.stability;
  const po = econ.indicators.public_order;
  const mr = econ.indicators.military_readiness;
  const st: Term[] = [{ key: 'start', label: 'Start', value: pol.stability0 }];
  if (pol.democracy) {
    pushTerm(st, 'approval', 'National approval', S.democracy.approval * (pol.approval - 50));
    pushTerm(st, 'public_order', 'Public order', S.democracy.publicOrder * (po.value - po.start));
  } else {
    pushTerm(st, 'support', 'Support of powerful groups', S.nonDemocracy.support * (pol.support - 50));
    pushTerm(st, 'public_order', 'Public order', S.nonDemocracy.publicOrder * (po.value - po.start));
    pushTerm(st, 'military_readiness', 'Military readiness', S.nonDemocracy.militaryReadiness * (mr.value - mr.start));
    pushTerm(st, 'intel', 'Intelligence spending', S.nonDemocracy.intelLog * smoothLn(econ.intelX, econ.intelX0));
  }
  // Oil-state cushion (§3.16): resource income offsets part of the loss from the terms above.
  const rc = S.rentierCushion;
  if (rc) {
    const share = rc.maxShare * clamp(((pol.resourceRents ?? 0) - rc.minRentsPct) / (rc.fullRentsPct - rc.minRentsPct), 0, 1);
    let loss = 0;
    for (const t of st) if (t.key !== 'start' && t.value < 0) loss += t.value;
    pushTerm(st, 'rentier', 'Oil and gas income cushion', -share * loss);
  }
  st.push(...extraTerms(pol, 'stability'));
  st.push(...strainTerms(pol));
  st.push(...techMoodTerms(econ, 'stability'));
  if (econ.res) pushTerm(st, 'shortages', 'Shortages of food and fuel', econ.res.stab);
  pol.stabilityTarget = clamp(sumTerms(st), 0, 100);
  pol.stabilityTerms = st;
  pol.stability = clamp(pol.stability + (pol.stabilityTarget - pol.stability) * S.monthlyMove, 0, 100);
}
