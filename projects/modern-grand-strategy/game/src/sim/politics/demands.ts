// Rework 6a (design v0.3 §4.5): what each faction can demand. One demand at a time per faction, lasting
// 6 months. Met: +10 loyalty; ignored: -8; refused: -12 (fading terms, politics-depth.json "loyalty").
// A demand is met when the player (or AI) accepts it, or when its `law` already stands at the asked
// level when the 6 months end. These are first-pass game values, not real-world facts.

import type { GroupId } from '../defs';
import type { EventEffects } from './data';
import type { GameState } from '../state';

export interface DemandDef {
  id: string;
  faction: GroupId;
  title: string;
  text: string;
  /** Button text for meeting it. */
  meetText: string;
  /** What meeting it does (event effects format). */
  meet: EventEffects;
  /** Meeting it moves this law one step toward `level` (law-based demands are met by the law, too). */
  law?: { id: string; level: number };
  /** Only demanded when true (null = always). */
  when?: (state: GameState, id: string) => boolean;
}

const lawLevel = (state: GameState, id: string, law: string) => state.countries[id]?.pol?.laws?.[law]?.level ?? -1;
const lawBelow = (law: string, level: number) => (s: GameState, id: string) => lawLevel(s, id, law) >= 0 && lawLevel(s, id, law) < level;
const lawAbove = (law: string, level: number) => (s: GameState, id: string) => lawLevel(s, id, law) > level;
const atWar = (s: GameState, id: string) => (s.countries[id]?.econ?.wars.length ?? 0) > 0;

export const DEMANDS: DemandDef[] = [
  // Workers
  { id: 'wk_min_wage', faction: 'workers', title: 'Unions want a minimum-wage rise', text: 'Workers’ unions say prices have risen faster than pay. They want a 6% minimum-wage rise.', meetText: 'Raise it 6%', meet: { mood: { business: -3 }, inflation: 0.3, unemployment: 0.1 } },
  { id: 'wk_labour_law', faction: 'workers', title: 'Unions want stronger labour rights', text: 'Unions ask for stronger protection against unfair dismissal and the right to strike.', meetText: 'Strengthen labour rights (law one step)', meet: {}, law: { id: 'labour_rights', level: 2 }, when: lawBelow('labour_rights', 2) },
  { id: 'wk_wage_law', faction: 'workers', title: 'Unions want a minimum wage law', text: 'Unions want the minimum wage written into law at a higher level.', meetText: 'Raise the minimum wage law one step', meet: {}, law: { id: 'minimum_wage', level: 2 }, when: lawBelow('minimum_wage', 2) },
  { id: 'wk_housing', faction: 'workers', title: 'Workers ask for cheap housing', text: 'Rents in the cities eat half of a factory wage. Unions ask for public housing.', meetText: 'Public housing budget +15%', meet: { lines: { hou_public: 15 } } },
  { id: 'wk_jobless', faction: 'workers', title: 'Unions want better jobless benefits', text: 'Laid-off workers say the benefit runs out too soon.', meetText: 'Unemployment benefits +10%', meet: { lines: { soc_unemployment: 10 } } },
  { id: 'wk_safety', faction: 'workers', title: 'Unions demand factory safety checks', text: 'After a deadly factory fire, unions want inspectors in every plant.', meetText: 'Pay for inspections', meet: { costPctGdp: 0.01, mood: { business: -1 } } },
  { id: 'wk_fuel', faction: 'workers', title: 'Commuters want cheaper fuel', text: 'Bus and motorbike commuters want the fuel price held down.', meetText: 'Fuel subsidy +10%', meet: { lines: { en_fuel_subsidy: 10 } } },
  { id: 'wk_hospitals', faction: 'workers', title: 'Unions want free clinic visits', text: 'Workers say a doctor visit costs a day’s pay.', meetText: 'Health insurance budget +8%', meet: { lines: { health_insurance: 8 } } },
  { id: 'wk_vat', faction: 'workers', title: 'Unions want a lower sales tax', text: 'Unions say the sales tax hits poor families hardest.', meetText: 'Cut VAT 1 point', meet: { taxes: { vat: -1 } } },
  { id: 'wk_trade', faction: 'workers', title: 'Factory workers want protection from imports', text: 'Factory towns blame cheap imports for closed plants.', meetText: 'More trade protection (law one step)', meet: {}, law: { id: 'trade_openness', level: 0 }, when: lawAbove('trade_openness', 0) },
  // Business
  { id: 'bz_corp_tax', faction: 'business', title: 'Business wants a corporate tax cut', text: 'The chamber of commerce says firms are moving to cheaper neighbours. It asks for a 2-point cut in corporate tax.', meetText: 'Cut corporate tax 2 points', meet: { taxes: { corporate: -2 }, mood: { workers: -1 } } },
  { id: 'bz_permits', faction: 'business', title: 'Business wants faster permits', text: 'Firms wait a year for a building permit. They ask for a faster civil service.', meetText: 'Civil service budget +8%', meet: { lines: { adm_civil: 8 } } },
  { id: 'bz_investment', faction: 'business', title: 'Business wants foreign investors welcome', text: 'Business leaders want fewer limits on foreign partners and capital.', meetText: 'Open foreign investment (law one step)', meet: {}, law: { id: 'foreign_investment', level: 2 }, when: lawBelow('foreign_investment', 2) },
  { id: 'bz_trade', faction: 'business', title: 'Exporters want more open trade', text: 'Exporters say tariffs make their inputs dear.', meetText: 'Open trade (law one step)', meet: {}, law: { id: 'trade_openness', level: 2 }, when: lawBelow('trade_openness', 2) },
  { id: 'bz_labour', faction: 'business', title: 'Business wants looser labour rules', text: 'Employers say they cannot hire because they cannot let anyone go.', meetText: 'Loosen labour rights (law one step)', meet: { mood: { workers: -2 } }, law: { id: 'labour_rights', level: 0 }, when: lawAbove('labour_rights', 0) },
  { id: 'bz_central_bank', faction: 'business', title: 'Investors want an independent central bank', text: 'Bond investors want interest rates set away from politics.', meetText: 'More central bank independence (law one step)', meet: {}, law: { id: 'central_bank', level: 2 }, when: lawBelow('central_bank', 2) },
  { id: 'bz_roads', faction: 'business', title: 'Business wants better roads', text: 'Trucks lose days on broken roads between factories and ports.', meetText: 'Roads budget +10%', meet: { lines: { inf_roads: 10 } } },
  { id: 'bz_digital', faction: 'business', title: 'Tech firms want faster internet', text: 'Start-ups say slow internet keeps investors away.', meetText: 'Digital budget +12%', meet: { lines: { inf_digital: 12 } } },
  { id: 'bz_red_tape', faction: 'business', title: 'Business wants less red tape on the environment', text: 'Miners and builders say green rules slow every project.', meetText: 'Ease environmental rules (law one step)', meet: { mood: { youth: -2 } }, law: { id: 'environment', level: 0 }, when: lawAbove('environment', 0) },
  { id: 'bz_courts', faction: 'business', title: 'Business wants faster courts', text: 'Contract cases take years. Firms want more judges.', meetText: 'Courts budget +10%', meet: { lines: { jus_courts: 10 } } },
  // Farmers
  { id: 'fm_fertiliser', faction: 'farmers', title: 'Farmers ask for cheaper fertiliser', text: 'Farm groups say fertiliser prices are eating their income before the planting season.', meetText: 'Raise farm support 10%', meet: { lines: { agr_farm: 10 }, indicators: { food_security: 1 } } },
  { id: 'fm_prices', faction: 'farmers', title: 'Farmers want guaranteed crop prices', text: 'Rice and maize farmers want the state to buy at a fixed price.', meetText: 'Food programme +10%', meet: { lines: { agr_food: 10 } } },
  { id: 'fm_imports', faction: 'farmers', title: 'Farmers want limits on food imports', text: 'Farmers say cheap imported food ruins local prices.', meetText: 'More trade protection (law one step)', meet: { mood: { business: -1 } }, law: { id: 'trade_openness', level: 0 }, when: lawAbove('trade_openness', 0) },
  { id: 'fm_water', faction: 'farmers', title: 'Farmers want irrigation and water', text: 'A dry season is coming; villages want canals and wells.', meetText: 'Water budget +12%', meet: { lines: { hou_water: 12 } } },
  { id: 'fm_roads', faction: 'farmers', title: 'Villages want rural roads', text: 'Harvests rot because trucks cannot reach the villages.', meetText: 'Regional budget +8%', meet: { lines: { adm_regional: 8 } } },
  { id: 'fm_loans', faction: 'farmers', title: 'Farmers want cheap loans', text: 'Farmers ask for cheap seasonal credit.', meetText: 'Cheap loans this season', meet: { costPctGdp: 0.01 } },
  { id: 'fm_fuel', faction: 'farmers', title: 'Farmers want cheaper diesel', text: 'Tractors and pumps run on diesel. Farmers want it subsidised.', meetText: 'Fuel subsidy +8%', meet: { lines: { en_fuel_subsidy: 8 } } },
  { id: 'fm_land_rules', faction: 'farmers', title: 'Farmers want lighter green rules', text: 'Farmers say new land rules stop them clearing fields.', meetText: 'Ease environmental rules (law one step)', meet: { mood: { youth: -2 } }, law: { id: 'environment', level: 0 }, when: lawAbove('environment', 0) },
  // Youth
  { id: 'yt_university', faction: 'youth', title: 'Students want more university places', text: 'Thousands of students passed the exam but found no place.', meetText: 'Universities budget +10%', meet: { lines: { edu_universities: 10 } } },
  { id: 'yt_jobs', faction: 'youth', title: 'Young people cannot find jobs', text: 'Student groups protest that graduates wait more than a year for a first job.', meetText: 'Vocational training +15%', meet: { lines: { edu_vocational: 15 }, unemployment: -0.1 } },
  { id: 'yt_internet', faction: 'youth', title: 'Students want an open internet', text: 'Young people protest against blocked websites and apps.', meetText: 'Open the internet (law one step)', meet: {}, law: { id: 'internet_control', level: 0 }, when: lawAbove('internet_control', 0) },
  { id: 'yt_press', faction: 'youth', title: 'Students march for a free press', text: 'Student unions want journalists to write freely.', meetText: 'Free the press (law one step)', meet: {}, law: { id: 'press_freedom', level: 0 }, when: lawAbove('press_freedom', 0) },
  { id: 'yt_climate', faction: 'youth', title: 'Young people strike for the climate', text: 'School strikes ask for stronger environmental rules.', meetText: 'Stronger environmental rules (law one step)', meet: { mood: { business: -1 } }, law: { id: 'environment', level: 2 }, when: lawBelow('environment', 2) },
  { id: 'yt_conscription', faction: 'youth', title: 'Young people want shorter military service', text: 'Young people say service ruins the start of their careers.', meetText: 'Lighter military service (law one step)', meet: { mood: { military: -2 } }, law: { id: 'conscription', level: 0 }, when: (s, id) => lawAbove('conscription', 0)(s, id) && !atWar(s, id) },
  { id: 'yt_housing', faction: 'youth', title: 'Young couples cannot afford a home', text: 'Young families ask for affordable first homes.', meetText: 'Public housing budget +12%', meet: { lines: { hou_public: 12 } } },
  { id: 'yt_emergency', faction: 'youth', title: 'Students want emergency powers lifted', text: 'Students say emergency rules are used against protesters.', meetText: 'Fewer emergency powers (law one step)', meet: { mood: { military: -2 } }, law: { id: 'emergency_powers', level: 0 }, when: lawAbove('emergency_powers', 0) },
  { id: 'yt_interns', faction: 'youth', title: 'Graduates want paid internships', text: 'Graduates ask the state to pay firms that take interns.', meetText: 'Pay for internships', meet: { costPctGdp: 0.015, mood: { business: 1 } } },
  { id: 'yt_schools', faction: 'youth', title: 'Students want better schools', text: 'Pupils share old books and crowded classrooms.', meetText: 'Schools budget +8%', meet: { lines: { edu_schools: 8 } } },
  // Retirees
  { id: 'rt_pension', faction: 'retirees', title: 'Pensioners want a rise', text: 'Retirees’ groups say pensions have not kept up with food prices.', meetText: 'Raise pensions 3%', meet: { lines: { soc_pensions: 3 }, mood: { youth: -1 } } },
  { id: 'rt_age', faction: 'retirees', title: 'Older workers want an earlier pension', text: 'Older workers want to retire sooner.', meetText: 'Earlier retirement (law one step)', meet: { mood: { business: -1 } }, law: { id: 'retirement_age', level: 0 }, when: lawAbove('retirement_age', 0) },
  { id: 'rt_hospitals', faction: 'retirees', title: 'Pensioners want shorter hospital queues', text: 'Older people wait months for operations.', meetText: 'Hospitals budget +8%', meet: { lines: { health_hospitals: 8 } } },
  { id: 'rt_medicine', faction: 'retirees', title: 'Pensioners want cheaper medicine', text: 'Medicine costs eat a third of a pension.', meetText: 'Public health budget +10%', meet: { lines: { health_public: 10 } } },
  { id: 'rt_bonus', faction: 'retirees', title: 'Pensioners want a holiday bonus', text: 'Retirees ask for a one-off bonus before the holidays.', meetText: 'A one-off bonus', meet: { costPctGdp: 0.01 } },
  { id: 'rt_order', faction: 'retirees', title: 'Older voters want safer streets', text: 'Older people say crime has grown in their neighbourhoods.', meetText: 'Police budget +8%', meet: { lines: { jus_police: 8 } } },
  { id: 'rt_tradition', faction: 'retirees', title: 'Older people want religion respected', text: 'Elders want the state to work more closely with religious leaders.', meetText: 'Closer religion and state (law one step)', meet: { mood: { youth: -2 } }, law: { id: 'religion_state', level: 2 }, when: lawBelow('religion_state', 2) },
  { id: 'rt_inflation', faction: 'retirees', title: 'Savers want prices kept down', text: 'Pensioners on fixed incomes want the central bank to fight inflation.', meetText: 'More central bank independence (law one step)', meet: {}, law: { id: 'central_bank', level: 2 }, when: lawBelow('central_bank', 2) },
  // Military
  { id: 'ml_pay', faction: 'military', title: 'Officers want better pay', text: 'Senior officers complain that soldiers’ pay has fallen behind prices.', meetText: 'Army budget +6%', meet: { lines: { def_army: 6 }, indicators: { military_readiness: 1 } } },
  { id: 'ml_equipment', faction: 'military', title: 'Generals want new equipment', text: 'The general staff says its weapons are decades old.', meetText: 'Procurement budget +10%', meet: { lines: { def_procurement: 10 }, indicators: { military_readiness: 1 } } },
  { id: 'ml_navy', faction: 'military', title: 'Admirals want more ships', text: 'The navy says it cannot patrol the coast with what it has.', meetText: 'Navy budget +8%', meet: { lines: { def_navy: 8 } } },
  { id: 'ml_air', faction: 'military', title: 'The air force wants new jets', text: 'Pilots fly planes older than they are.', meetText: 'Air force budget +8%', meet: { lines: { def_air: 8 } } },
  { id: 'ml_conscription', faction: 'military', title: 'Generals want more conscripts', text: 'Commanders say units are under strength.', meetText: 'Wider military service (law one step)', meet: { mood: { youth: -3 } }, law: { id: 'conscription', level: 2 }, when: lawBelow('conscription', 2) },
  { id: 'ml_emergency', faction: 'military', title: 'Security chiefs want emergency powers', text: 'Security chiefs say they need wider powers against unrest.', meetText: 'More emergency powers (law one step)', meet: { mood: { youth: -3 } }, law: { id: 'emergency_powers', level: 1 }, when: lawBelow('emergency_powers', 1) },
  { id: 'ml_intel', faction: 'military', title: 'Security chiefs want more intelligence money', text: 'The security service wants more agents and analysts.', meetText: 'Intelligence budget +10%', meet: { lines: { int_intel: 10 } } },
  { id: 'ml_veterans', faction: 'military', title: 'Veterans want better care', text: 'Veterans’ groups say the wounded are forgotten.', meetText: 'Pay for veterans’ care', meet: { costPctGdp: 0.008 } },
  { id: 'ml_cyber', faction: 'military', title: 'Officers want a cyber command', text: 'Officers warn the country is open to cyber attack.', meetText: 'Cyber budget +12%', meet: { lines: { int_cyber: 12 } } },
  { id: 'ml_war', faction: 'military', title: 'Commanders want more for the front', text: 'Commanders at the front say they lack shells and fuel.', meetText: 'Army budget +10%', meet: { lines: { def_army: 10 }, indicators: { military_readiness: 2 } }, when: atWar },
];

export const DEMAND_BY_ID: Record<string, DemandDef> = Object.fromEntries(DEMANDS.map((d) => [d.id, d]));
