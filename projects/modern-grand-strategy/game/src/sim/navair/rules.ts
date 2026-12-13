// Stage 6 navy and air numbers (design §3.6). All are Games CEO estimates ("est.") unless a source is named.

export const NAV = {
  /** Start strength: 1 point per US$1 billion a year of the Navy / Air force line, capped at a share of GDP
   *  (war budgets like Ukraine's 34% of GDP would otherwise give a huge fleet). */
  navyCapPctGdp: 0.6,
  airCapPctGdp: 0.8,
  /** A country gets a navy / air force from this many points (US$20 million a year). */
  minPoints: 0.02,
  maxFleets: 7,
  maxWings: 8,
  /** Fleet speed (km a day) and the detour factor (ships sail around land, zones are joined directly). */
  fleetKmPerDay: 600,
  detour: 1.4,
  /** Supremacy: our share of the naval power in a zone (us and co-belligerents vs enemies). */
  supremacyShare: 0.6,
  enemySupremacyShare: 0.4,
  /** A landing with our naval supremacy removes this share of the sea-crossing penalty (gunfire support; 0.25 → 0.5 in Stage 6 step 6). */
  landingSupport: 0.5,
  /** Naval battle per day: organisation and strength lost × enemy share of the zone's power. */
  navalOrgLoss: 0.12,
  navalStrLoss: 0.02,
  orgBreak: 0.2,
  orgRecovery: 0.05,
  /** A fleet stays in port when the enemy has more than this × its power in its zone (AI). */
  portRatio: 2,
  /** Blockade: growth lost (points a year) per unit of blockaded coastal share; tariff revenue lost (share). */
  blockadeGrowth: 3,
  blockadeTariff: 0.8,
  /** Air: the land-combat bonus at full air superiority (attack and defence, ±). */
  airBonus: 0.25,
  /** Air combat per day: strength lost × enemy share of the airspace's power. */
  airStrLoss: 0.004,
  /** Extra loss a day for wings attacking an airspace with modern air defence. */
  adAttrition: 0.002,
  /** Ground air defence points per US$1 billion a year of army + procurement money. */
  adPerBn: 0.08,
  /** Air range (km) from the base; aerial refuelling multiplies it. */
  rangeKm: 1500,
  tankerRange: 1.6,
  /** Air wings on a naval mission count this share of their power at sea. */
  airAtSea: 0.5,
  /** Strike: organisation an enemy division at the front loses a day (per point of strike power, capped). */
  strikeOrg: 0.5,
  strikeOrgCap: 3,
  /** Bombing slows the target's growth (points a year at full bombing). */
  bombGrowth: 1.5,
  /** Upkeep and building: surplus money builds new points at this many months of upkeep per point. */
  navyBuildMonths: 18,
  airBuildMonths: 12,
  /** Underfunded forces shrink (share a month at zero funding). */
  shrinkPerMonth: 0.015,
  /** New fleet / wing (Procurement line): size = this share of the current force (min 1 point),
   *  cost = this many months of its upkeep, built in this many months. */
  newShare: 0.15,
  newFleetCostMonths: 18,
  newFleetMonths: 12,
  newWingCostMonths: 12,
  newWingMonths: 6,
};

/** Naval / air tech bonuses (Stage 6 research, navy & air branch). */
export const NAVAL_TECH: Record<string, number> = { a_surveillance: 0.1, a_submarines: 0.15, a_carriers: 0.2, a_naval_drones: 0.1, a_amphibious: 0.05 };
export const AIR_TECH: Record<string, number> = { a_stealth: 0.25, a_sixth_gen: 0.25, a_satellites: 0.1, a_hypersonic: 0.1 };
/** Without these the force is older and weaker. */
export const NO_PATROL_Q = 0.7;
export const NO_JETS_Q = 0.6;
/** Ground air defence techs: share of attacking air power stopped. */
export const AD_TECH: Record<string, number> = { l_air_defence: 0.3, l_ew: 0.1 };

/** Real forward deployments of US fleets (7th Fleet Japan, 5th Fleet Bahrain, 6th Fleet Mediterranean).
 *  Each entry lists area ids to try: rework 7a sea areas first, then the old circle zones. */
export const FORWARD: Record<string, string[][]> = {
  USA: [
    ['philippine_sea_off_japan', 'philippine'],
    ['persian_gulf'],
    ['ionian_sea', 'mediterranean_sea', 'c_med'],
  ],
  // Russia's Black Sea Fleet (Sevastopol / Novorossiysk) and Northern Fleet (Severomorsk) (rework 7a: real seas).
  RUS: [['black_sea'], ['barents_sea']],
};

/** Rework 7a: sea areas and straits. */
export const SEA = {
  /** Detour factor on the area graph (centre-to-centre links already follow the sea). */
  graphDetour: 1.15,
  /** A rerouted trade flow keeps (direct km ÷ long-way km) ^ this of its weight. */
  rerouteWeightPow: 2,
  /** Freight cost: world price target × (1 + this × average extra sea distance of traded volume). */
  detourPrice: 0.6,
  /** Rework 7b: relations change with each country whose sea trade a closed strait sends the long way / stops (game values). */
  closeRelation: -10,
  closeRelationCut: -25,
};

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${s}`;
}
