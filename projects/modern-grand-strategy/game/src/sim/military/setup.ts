// Stage 4 setup: map, armies, manpower, relations, and the fronts of the starting wars (design §3.6, §3.11).
import type { GameState, ScenarioInput } from '../state';
import { buildMilMap, capitalOf, computeSupply, enemyMap } from './map';
import { goalsPartRaw } from './war';
import { MIL, START_MIX, UNITS } from './rules';
import type { CountryMil, Division, MilitaryState, UnitType, WarMil } from './types';
import { nameInList, nameMatches } from '../provinceNames';

export function newDivision(state: GameState, country: string, type: UnitType, prov: number): Division {
  const mil = state.military!;
  const r = state.countries[country]?.econ?.indicators.military_readiness.value ?? 50;
  const d: Division = { id: mil.nextDivId++, country, type, prov, str: 1, org: UNITS[type].org * (0.5 + r / 200), eq: r / 100, path: [], prog: 0, dig: MIL.digInDays, fighting: 0 };
  mil.divisions.push(d);
  return d;
}

export function costUnits(state: GameState, c: string): number {
  let s = 0;
  for (const d of state.military!.divisions) if (d.country === c) s += UNITS[d.type].cost;
  for (const r of state.military!.recruiting) if (r.country === c && !r.built) s += UNITS[r.type].cost;
  return s;
}

/** Conscription law level -> manpower cap (people). */
export function manpowerCap(state: GameState, c: string): number {
  const econ = state.countries[c]?.econ;
  if (!econ) return 0;
  const lvl = state.countries[c].pol?.laws?.conscription?.level ?? 0;
  return econ.pop * MIL.manpowerShare[Math.max(0, Math.min(MIL.manpowerShare.length - 1, lvl))];
}

function startMix(n: number, income: string): UnitType[] {
  const mix = START_MIX[income] ?? START_MIX.low;
  const out: UnitType[] = [];
  if (n >= 10) out.push('special_forces');
  const rest = n - out.length;
  const types: UnitType[] = ['infantry', 'mechanised', 'armour', 'artillery'];
  const counts = mix.map((s) => Math.floor(s * rest));
  let left = rest - counts.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0; i = (i + 1) % 4) if (mix[i] > 0) ((counts[i] += 1), left--);
  types.forEach((t, i) => {
    for (let k = 0; k < counts[i]; k++) out.push(t);
  });
  return out;
}

function provByName(state: GameState, owner: string, name: string): number {
  const exact = state.provinces.findIndex((p) => p.owner === owner && p.econ?.name === name);
  if (exact >= 0) return exact;
  // Rework 4b: a unit cut into parts in the fair set -> its most populous part.
  let best = -1;
  state.provinces.forEach((p, i) => {
    if (p.owner === owner && p.econ && nameMatches(p.econ.name, name) && (best < 0 || p.econ.pop0 > state.provinces[best].econ!.pop0)) best = i;
  });
  return best;
}

/** Fronts of the starting wars (Games CEO choices, logged in status.md "Decisions to review"). */
interface StartFront {
  goalsA: string[];
  controllers: { owner: string; name: string; controller: string }[];
  forts: { owner: string; name: string; level: number }[];
  /** Share of each side's divisions placed in these provinces at the start. */
  placeA: { owner: string; name: string }[];
  placeB: { owner: string; name: string }[];
  shareA: number;
  shareB: number;
  /** Divisions of side A placed inside a province held by side B (a contested province). */
  contested?: { owner: string; name: string; divisions: number };
  occupationResistance?: Record<string, number>;
  commit?: Record<string, number>;
}

const START_FRONTS: Record<string, StartFront> = {
  'russia-ukraine': {
    goalsA: ['Luhansk', 'Donetsk', 'Zaporizhzhia', 'Kherson', 'Kharkiv', 'Crimea', 'Sevastopol'],
    controllers: [{ owner: 'UKR', name: 'Luhansk', controller: 'RUS' }],
    forts: [
      { owner: 'UKR', name: 'Donetsk', level: 3 },
      { owner: 'UKR', name: 'Zaporizhzhia', level: 3 },
      { owner: 'UKR', name: 'Kherson', level: 3 },
      { owner: 'UKR', name: 'Kharkiv', level: 3 },
      { owner: 'UKR', name: 'Sumy', level: 3 },
      { owner: 'UKR', name: 'Chernihiv', level: 1 },
      { owner: 'UKR', name: 'Dnipropetrovsk', level: 1 },
      { owner: 'UKR', name: 'Luhansk', level: 3 },
      { owner: 'UKR', name: 'Crimea', level: 3 },
      { owner: 'RUS', name: 'Belgorod', level: 2 },
      { owner: 'RUS', name: 'Kursk', level: 2 },
      { owner: 'RUS', name: 'Bryansk', level: 1 },
    ],
    placeA: ['Luhansk', 'Crimea', 'Belgorod', 'Kursk', 'Bryansk', 'Rostov', 'Voronezh'].map((name) => ({ owner: ['Luhansk', 'Crimea'].includes(name) ? 'UKR' : 'RUS', name })),
    placeB: ['Donetsk', 'Donetsk', 'Donetsk', 'Kharkiv', 'Kharkiv', 'Zaporizhzhia', 'Zaporizhzhia', 'Kherson', 'Sumy', 'Chernihiv', 'Dnipropetrovsk'].map((name) => ({ owner: 'UKR', name })),
    shareA: 0.45,
    shareB: 0.85,
    contested: { owner: 'UKR', name: 'Donetsk', divisions: 6 },
    occupationResistance: { Crimea: 15, Sevastopol: 10, Luhansk: 25 },
    commit: { PRK: 0.02 },
  },
  'israel-hamas': {
    goalsA: ['Gaza'],
    controllers: [{ owner: 'PSE', name: 'Gaza', controller: 'ISR' }],
    forts: [],
    placeA: [{ owner: 'PSE', name: 'Gaza' }],
    placeB: [],
    shareA: 0.25,
    shareB: 0,
    occupationResistance: { Gaza: 60 },
  },
};

export function setupMilitary(state: GameState, input: ScenarioInput): void {
  const mapIn = input.military;
  if (!mapIn || input.options?.military === false) return;
  const mil: MilitaryState = {
    map: buildMilMap(mapIn, state.provinces.length),
    divisions: [],
    nextDivId: 1,
    recruiting: [],
    countries: {},
    relMod: {},
    alliances: (input.blocs ?? []).map((b) => ({ id: b.id, military: b.type === 'military' || b.type === 'defence pact', members: [...b.members].sort() })),
    justifications: [],
    offers: [],
    nextOfferUid: 1,
    occupation: {},
    forts: {},
    tension: 0,
    supply: {},
    stats: { battles: 0, captures: 0, peaceDeals: 0 },
  };
  state.military = mil;
  // Starting occupations already in the data (Crimea, Sevastopol).
  state.provinces.forEach((p, i) => {
    if (p.controller !== p.owner) mil.occupation[i] = { resistance: MIL.resistanceStart, since: 0 };
  });

  const ids = Object.keys(state.countries).sort();
  const spendPerSoldier: number[] = [];
  for (const id of ids) {
    const econ = state.countries[id].econ;
    if (!econ) continue;
    const af = econ.armedForces ?? 0;
    const defMonth = ((econ.lines.def_army.share0 + econ.lines.def_procurement.share0) / 100) * (econ.gdp0 / 12);
    const def = ((econ.lines.def_army.share0 + econ.lines.def_navy.share0 + econ.lines.def_air.share0 + econ.lines.def_procurement.share0) / 100) * econ.gdp0;
    if (af > 0) spendPerSoldier.push(def / af);
    const n = af >= 5000 ? Math.max(1, Math.round(af / MIL.soldiersPerStartDivision)) : 0;
    const types = startMix(n, econ.incomeGroup);
    const units = types.reduce((s, t) => s + UNITS[t].cost, 0);
    const quality = af > 0 ? Math.min(1.5, Math.max(0.6, 1 + 0.25 * Math.log10(Math.max(1, def / af) / 50000))) : 1;
    const cm: CountryMil = {
      manpower: 0,
      // Countries with no defence budget in the data (Costa Rica, Panama...): 0.5% of GDP (est.).
      unitPrice: (defMonth > 0 ? defMonth : (0.005 * econ.gdp0) / 12) / Math.max(1, units),
      quality,
      funding: 1,
      lossesMonth: 0,
      lossesTotal: 0,
      pay: 0,
      reparations: [],
      occLoss0: 0,
    };
    mil.countries[id] = cm;
    cm.manpower = manpowerCap(state, id) * MIL.manpowerStart;
    placeArmy(state, id, types);
    cm.div0 = types.length;
  }

  // Starting wars with fronts (internal wars stay economic only).
  for (const w of state.wars) {
    const f = START_FRONTS[w.id];
    const wi = input.wars?.find((x) => x.id === w.id);
    if (!f || !wi || wi.internal) continue;
    const sideA = wi.sideA ?? [];
    const sideB = wi.sideB ?? [];
    const participants = w.participants.map((p) => p.country);
    const m: WarMil = {
      sideA: [...sideA, ...participants.filter((c) => !sideA.includes(c) && !sideB.includes(c))].filter((c) => state.countries[c]?.econ),
      sideB: sideB.filter((c) => state.countries[c]?.econ),
      startDay: 0,
      goalsA: state.provinces.map((p, i) => (p.econ && sideB.includes(p.owner) && nameInList(p.econ.name, f.goalsA) ? i : -1)).filter((i) => i >= 0),
      goalsB: state.provinces.map((p, i) => (sideB.includes(p.owner) ? i : -1)).filter((i) => i >= 0),
      battlesA: 0,
      battlesB: 0,
      justified: true,
      commit: f.commit,
    };
    w.mil = m;
    for (const c of f.controllers) {
      const i = provByName(state, c.owner, c.name);
      if (i >= 0) {
        state.provinces[i].controller = c.controller;
        mil.occupation[i] = { resistance: MIL.resistanceStart, since: 0 };
      }
    }
    for (const [name, r] of Object.entries(f.occupationResistance ?? {})) {
      state.provinces.forEach((p, i) => {
        if (p.econ && sideB.includes(p.owner) && nameMatches(p.econ.name, name) && mil.occupation[i]) mil.occupation[i].resistance = r;
      });
    }
    for (const fo of f.forts) {
      const i = provByName(state, fo.owner, fo.name);
      if (i >= 0) mil.forts[i] = fo.level;
    }
    const place = (leader: string, list: { owner: string; name: string }[], share: number) => {
      const targets = list.map((x) => provByName(state, x.owner, x.name)).filter((i) => i >= 0);
      if (targets.length === 0) return;
      const mine = mil.divisions.filter((d) => d.country === leader);
      const n = Math.round(mine.length * share);
      // Move the divisions furthest from the capital first? Simply: every k-th division, deterministic.
      const step = mine.length / Math.max(1, n);
      for (let k = 0; k < n; k++) mine[Math.floor(k * step)].prov = targets[k % targets.length];
    };
    place(m.sideA[0], f.placeA, f.shareA);
    if (m.sideB[0]) place(m.sideB[0], f.placeB, f.shareB);
    if (f.contested) {
      const i = provByName(state, f.contested.owner, f.contested.name);
      const mine = mil.divisions.filter((d) => d.country === m.sideA[0] && d.prov !== i);
      for (let k = 0; k < Math.min(f.contested.divisions, mine.length); k++) mine[k].prov = i;
    }
  }

  // Safety: no division starts inside a province held by an enemy unless it was placed there on purpose
  // (the contested province of a starting front).
  const contested = new Set(Object.values(START_FRONTS).map((f) => (f.contested ? provByName(state, f.contested.owner, f.contested.name) : -1)));
  const enemyOf = enemyMap(state);
  for (const d of mil.divisions) {
    const ctrl = state.provinces[d.prov].controller;
    if (contested.has(d.prov) || !enemyOf.get(d.country)?.has(ctrl)) continue;
    const cap = capitalOf(state, d.country);
    if (cap !== null) d.prov = cap;
  }
  for (const w of state.wars) if (w.mil) ((w.mil.v8 = true), (w.mil.scoreOffset = goalsPartRaw(state, w.mil)));
  // Occupation tax baseline (neutral start) and the first supply maps.
  for (const id of ids) if (mil.countries[id]) mil.countries[id].occLoss0 = occupiedTaxLoss(state, id);
  refreshSupply(state);
}

/** Capital gets a third; the rest go round-robin to border provinces (largest GDP first). */
function placeArmy(state: GameState, c: string, types: UnitType[]): void {
  if (types.length === 0) return;
  const mil = state.military!;
  const econ = state.countries[c].econ!;
  const cap = capitalOf(state, c) ?? econ.provinces[0];
  // Only provinces the country actually holds (not e.g. Russian-held Crimea for Ukraine).
  const border = econ.provinces
    .filter((i) => state.provinces[i].controller === c)
    .filter((i) => mil.map.nb[i].some(([q, , sea]) => !sea && state.provinces[q].owner !== c))
    .sort((a, b) => (state.provinces[b].econ?.gdp ?? 0) - (state.provinces[a].econ?.gdp ?? 0) || a - b);
  const nCap = border.length === 0 ? types.length : Math.ceil(types.length / 3);
  types.forEach((t, k) => newDivision(state, c, t, k < nCap ? cap : border[(k - nCap) % border.length]));
}

/** Share of the owner's tax base it cannot collect because others hold its provinces (GDP share). */
export function occupiedTaxLoss(state: GameState, c: string): number {
  const econ = state.countries[c]?.econ;
  if (!econ || econ.gdp <= 0) return 0;
  let lost = 0;
  for (const i of econ.provinces) if (state.provinces[i].controller !== c) lost += state.provinces[i].econ?.gdp ?? 0;
  return lost / econ.gdp;
}

/** Supply maps for countries at war (and anyone with divisions on the move). */
export function refreshSupply(state: GameState): void {
  const mil = state.military!;
  const need = new Set<string>();
  for (const w of state.wars) if (w.mil && !w.mil.ended) for (const c of [...w.mil.sideA, ...w.mil.sideB]) need.add(c);
  mil.supply = {};
  for (const c of [...need].sort()) {
    const m = computeSupply(state, c);
    const rec: Record<string, number> = {};
    for (const [p, v] of m) rec[p] = Math.round(v * 1000) / 1000;
    mil.supply[c] = rec;
  }
}
