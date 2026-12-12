// Builds the simulation's ScenarioInput from the processed data files (public/data/countries.json
// and the province properties of provinces.topo.json). Types only from the data layer: the sim stays pure.

import type { CountryData, ProvinceProps, War, WorldStart } from '../data/types';
import { RULES } from './defs';
import type { EconomyScenarioInput } from './input';
import type { ScenarioInput } from './state';
import type { MilitaryMapInput } from './military/types';

export interface ScenarioSource {
  countries: CountryData[];
  provinces: ProvinceProps[];
  wars?: War[];
  world?: WorldStart;
  military?: MilitaryMapInput;
  blocs?: { id: string; type: string; members: string[] }[];
}

export function countryEconomyInput(c: CountryData): EconomyScenarioInput {
  const e = c.economy;
  const est: string[] = [];
  const tr = c.taxRates;
  if (tr?.vat.estimated) est.push('tax_vat');
  if (tr?.incomeTop.estimated) est.push('tax_income');
  if (tr?.corporate.estimated) est.push('tax_corporate');
  const fs = c.fuelSubsidy;
  // Fuel subsidies: the IMF petroleum part if present, else all explicit subsidies (rules: fuelSubsidyData).
  const fuel = fs ? (fs.petroleumPctGdp ?? fs.explicitPctGdp) : null;
  return {
    name: c.name,
    govType: c.leader?.govType ?? null,
    gini: e.gini,
    population: e.population,
    gdpUsd: e.gdpUsd,
    gdpGrowthPct: e.gdpGrowthPct,
    inflationPct: e.inflationPct,
    unemploymentPct: e.unemploymentPct,
    popGrowthPct: e.popGrowthPct,
    govRevenuePctGdp: e.govRevenuePctGdp,
    govSpendingPctGdp: e.govSpendingPctGdp,
    govBalancePctGdp: e.govBalancePctGdp,
    govDebtPctGdp: e.govDebtPctGdp,
    taxRevenuePctGdp: e.taxRevenuePctGdp,
    interestPctRevenue: e.interestPctRevenue,
    taxIncomePctRevenue: e.taxIncomePctRevenue,
    taxGoodsPctRevenue: e.taxGoodsPctRevenue,
    taxTradePctRevenue: e.taxTradePctRevenue,
    socialContribPctRevenue: e.socialContribPctRevenue,
    resourceRentsPctGdp: e.resourceRentsPctGdp,
    oilRentsPctGdp: e.oilRentsPctGdp,
    gasRentsPctGdp: e.gasRentsPctGdp,
    taxRates: tr ? { vat: tr.vat.rate, income: tr.incomeTop.rate, corporate: tr.corporate.rate } : undefined,
    militarySpendPctGdp: e.militarySpendPctGdp,
    healthSpendPctGdp: e.healthSpendPctGdp,
    educationSpendPctGdp: e.educationSpendPctGdp,
    rndSpendPctGdp: e.rndSpendPctGdp,
    fuelSubsidyPctGdp: fuel,
    lifeExpectancy: e.lifeExpectancy,
    povertyPct: e.povertyPct,
    urbanPct: e.urbanPct,
    age65PlusPct: e.age65PlusPct,
    age0to14Pct: e.age0to14Pct,
    agricultureEmploymentPct: e.agricultureEmploymentPct,
    armedForces: e.armedForces,
    politicalStability: e.politicalStability,
    govEffectiveness: e.govEffectiveness,
    controlOfCorruption: e.controlOfCorruption,
    estimated: est,
  };
}

export function buildScenario(src: ScenarioSource): ScenarioInput {
  return {
    countries: src.countries.map((c) => ({
      id: c.id,
      econ: countryEconomyInput(c),
      leader: c.leader ? { name: c.leader.name ?? null, title: c.leader.title ?? null, party: c.leader.party ?? null } : null,
    })),
    provinces: src.provinces.map((p) => ({
      owner: p.owner,
      controller: p.controller ?? p.owner,
      econ: {
        name: p.name,
        areaKm2: p.area,
        population: p.population ?? null,
        gdpUsd: p.gdpUsd ?? null,
        urbanShare: p.urbanShare ?? null,
        infrastructure: p.infrastructure ?? null,
        coastal: p.coastal ?? false,
        estimated: p.estimated ?? [],
      },
    })),
    wars: (src.wars ?? [])
      .filter((w) => w.participants && w.participants.length > 0)
      .map((w) => ({ id: w.id, name: w.name, participants: w.participants!.map((p) => ({ country: p.country, kind: p.kind })), warZones: w.warZones, sideA: w.sideA, sideB: w.sideB, internal: w.internal })),
    military: src.military,
    blocs: src.blocs,
    world: { oilPrice: src.world?.oilPrice.brentUsdPerBarrel ?? RULES.economy.oil.start },
  };
}
