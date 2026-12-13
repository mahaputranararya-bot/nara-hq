// Rework 6d: politics balance report.
// Usage: npx tsx scripts/politics-balance-report.ts world [seed] [years]   (all countries, AI only, land war on)
//        npx tsx scripts/politics-balance-report.ts player [seed] [years] [country]   (player country, Desk volume)
// World: coups / revolutions / mass protests per decade split by fragile states and stable democracies,
// AI reforms, ideology strain and its stability cost, ruling-party change rate.
// Player: Desk cards a year by source (the player answers nothing, so defaults happen), and how often a
// random one-step law change would be blocked by parliament.
import { createInitialState, tick } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';
import { GOV_TYPE, strainTerms } from '../src/sim/politics/depth';
import { lawSupport } from '../src/sim/politics/parties';
import { LAWS } from '../src/sim/politics/data';
import { nextFloat, seedRng } from '../src/sim/rng';

const mode = process.argv[2] ?? 'world';
const seed = Number(process.argv[3] ?? 7);
const years = Number(process.argv[4] ?? (mode === 'world' ? 10 : 2));
const player = mode === 'player' ? (process.argv[5] ?? 'IDN') : null;
const s = createInitialState(realWarScenario(), seed, player);
const pct = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0);

const start: Record<string, { type: string; stab: number }> = {};
for (const [id, c] of Object.entries(s.countries)) if (c.pol?.gov) start[id] = { type: c.pol.gov.type, stab: c.pol.stability };
const FREE = ['parliamentary', 'presidential', 'constitutional_monarchy'];
const fragile = (id: string) => start[id] && (start[id].stab < 40 || ['military', 'interim'].includes(start[id].type));
const stableDem = (id: string) => start[id] && FREE.includes(start[id].type) && start[id].stab >= 55;

const t0 = Date.now();
const days = Math.round(365.25 * years);
const bySource: Record<string, number> = {};
const seen = new Set<number>();
let blockTries = 0;
let blocked = 0;
let dealable = 0;
const rng = seedRng(seed * 31 + 5);
for (let d = 0; d < days; d++) {
  tick(s);
  if (!player) continue;
  for (const c of s.desk?.cards ?? []) {
    if (seen.has(c.uid)) continue;
    seen.add(c.uid);
    const k = c.def.startsWith('desk_demand_') ? 'faction demand' : c.source;
    bySource[k] = (bySource[k] ?? 0) + 1;
  }
  // Once a month: would a random one-step law change pass parliament?
  if (d % 30 === 15) {
    const pol = s.countries[player].pol!;
    const law = LAWS[Math.floor(nextFloat(rng) * LAWS.length)];
    const lv = pol.laws?.[law.id]?.level;
    if (lv === undefined) continue;
    const to = lv + (nextFloat(rng) < 0.5 && lv > 0 ? -1 : lv < law.levels.length - 1 ? 1 : -1);
    const chk = lawSupport(pol, law.id, to);
    if (!chk) continue;
    blockTries++;
    if (!chk.ok) {
      blocked++;
      if (chk.dealParty) dealable++;
    }
  }
}
const secs = (Date.now() - t0) / 1000;

if (player) {
  const total = Object.values(bySource).reduce((a, b) => a + b, 0);
  console.log(`player ${player}, seed ${seed}, ${years} years (${secs}s): Desk cards ${total} = ${(total / years).toFixed(1)} a year`);
  for (const [k, v] of Object.entries(bySource).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(16)} ${(v / years).toFixed(1)} a year`);
  console.log(`  parliament: ${blocked} of ${blockTries} random law steps blocked (${((100 * blocked) / Math.max(1, blockTries)).toFixed(0)}%), ${dealable} of them dealable`);
  const pol = s.countries[player].pol!;
  console.log(`  end: stability ${pol.stability.toFixed(1)}, approval ${pol.approval.toFixed(1)}, type ${pol.gov!.type}, mil loyalty ${pol.gov!.factions.military.loyalty.toFixed(0)}`);
}

const st = s.politics!.depth!;
const kinds: Record<string, { fragile: number; stableDem: number; other: number }> = {};
for (const l of st.log) {
  const k = (kinds[l.kind] ??= { fragile: 0, stableDem: 0, other: 0 });
  if (fragile(l.country)) k.fragile++;
  else if (stableDem(l.country)) k.stableDem++;
  else k.other++;
}
const strains: number[] = [];
const costs: number[] = [];
let rulingChanges = 0;
let freeElections = 0;
let warMil: number[] = [];
let nan = 0;
for (const [id, c] of Object.entries(s.countries)) {
  const pol = c.pol;
  const g = pol?.gov;
  if (!g) continue;
  if (!Number.isFinite(g.strain) || !Number.isFinite(pol.stability)) nan++;
  strains.push(g.strain - g.strain0);
  costs.push(strainTerms(pol).reduce((a, t) => a + t.value, 0));
  if (pol.parties && FREE.includes(g.type)) {
    rulingChanges += pol.parties.changes;
    freeElections += pol.election?.held ?? 0;
  }
  if ((c.econ?.wars.length ?? 0) > 0) warMil.push(Math.round(g.factions.military.loyalty));
  void id;
}
console.log(`world, seed ${seed}, ${years} years (${secs}s): coup attempts ${st.coupAttempts}, coups ${st.coups}, revolutions ${st.revolutions}, reforms ${st.reforms}, type changes ${st.typeChanges}; NaN ${nan}`);
for (const [k, v] of Object.entries(kinds)) console.log(`  ${k.padEnd(20)} fragile ${v.fragile}  stable democracies ${v.stableDem}  other ${v.other}`);
console.log(`  strain change p10/p50/p90 ${pct(strains, 0.1).toFixed(1)} / ${pct(strains, 0.5).toFixed(1)} / ${pct(strains, 0.9).toFixed(1)}; stability term p10/p50/p90 ${pct(costs, 0.1).toFixed(1)} / ${pct(costs, 0.5).toFixed(1)} / ${pct(costs, 0.9).toFixed(1)}`);
console.log(`  ruling party changed in ${rulingChanges} of ${freeElections} free elections (${((100 * rulingChanges) / Math.max(1, freeElections)).toFixed(0)}%)`);
console.log(`  military loyalty in countries at war: ${warMil.join(', ')}`);
const reformLog = st.log.filter((l) => l.kind === 'reform').map((l) => `${l.country} ${l.from}->${l.to}`);
console.log(`  reforms: ${reformLog.join('; ') || 'none'}`);
console.log(`  coups: ${st.log.filter((l) => l.kind === 'coup').map((l) => `${l.country}(${GOV_TYPE[l.from]?.id})`).join(', ') || 'none'}`);
