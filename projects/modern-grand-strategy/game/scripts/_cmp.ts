import { createInitialState, runDays } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';
for (const navy of [false, true]) for (const seed of [1, 2]) {
  const s = createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy } }, seed, null);
  const out: string[] = [];
  for (let m = 0; m < 36; m += 3) {
    runDays(s, 91);
    out.push(String(s.provinces.filter((p) => p.owner === 'UKR' && p.controller !== 'UKR').length) + '/' + s.provinces.filter((p) => p.owner === 'RUS' && p.controller !== 'RUS').length);
  }
  const wars = s.wars.filter((w) => w.mil && !w.mil.ended).map((w) => w.id);
  console.log(`navy ${navy} seed ${seed}: ${out.join(' ')} | wars ${wars.join(',')} | battles ${s.military!.stats.battles}`);
}
