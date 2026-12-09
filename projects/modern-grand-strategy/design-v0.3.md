# Daulat: Design v0.3 (depth and realism rework)

Version 0.3 · 9 Dec 2026 · Author: game-designer · Status: **draft for Nara to agree**
Based on: `feedback-nara-2026-12-09.md` (Nara's play-test of v7) and `rework-plan.md` (items 2–11).
`design.md` (v0.2) stays the reference for everything this file does not change.

**Why this rework.** Nara's verdict: the game is too fast, too shallow and not realistic enough. He is happy
with a slow game *if there is always something meaningful to do*. So v0.3 has one goal:

> **Every month, the player makes 2–4 real choices whose results they can see coming (preview) and see
> happening (reports, map).**

**Same number rules as design.md:** all numbers are first-pass game values to balance in play-testing,
not real-world facts. Real-world facts that are not checked are marked **(to verify)** and go to the
data-researcher. Never copy another game's names, text or look; all system names here are our own.

---

## 0. How the ten areas fit together (one picture)

```
            Research (techs, doctrines) ──unlocks──> Buildings, missiles, laws
                    ^                                     |
     universities, companies (buildings)                  v
Politics (factions, laws, gov type) <──approval── Economy & budget ──pays upkeep──> Infrastructure (5 kinds)
        |   ^                                             ^   |                        |
   coups, reforms                               resource income  |                  output factor
        v   |                                             |   v                        v
     War (fronts, war score) <──missiles/air/navy── Resources (deposits, mines, chains) ──> trade over SEA AREAS
                                                                            (straits can be blockaded)
```

Monthly flow for the player: **Desk (decisions) → Build → Budget/laws → watch the month → monthly report.**

---

## 1. Pace and the monthly loop (rework item 2)

### 1.1 Player experience
At normal speed a month takes about **2 real minutes**, a year about **24 minutes**. During a month the
player sees construction bars move, units march, news lines and small alerts. Around **every 30–60 seconds**
something asks for attention: a Desk item, an event, a building finishing, a battle report. The 1st of the
month brings the report, then the player sets up next month. Nothing important happens "off screen".

### 1.2 Speeds (replace design.md §3.2 speeds)

| Speed | Real time per game day | One game year | Use |
|---|---|---|---|
| 1 (slow) | 6 s | ~37 min | wars, crises |
| **2 (normal, default)** | **4 s** | **~24 min** | normal play |
| 3 (fast) | 1 s | ~6 min | quiet years |
| 4 | 1/4 s (4 days/s) | ~90 s | waiting for a building |
| 5 (skip) | 1/12 s (12 days/s) | ~30 s | watching only |

- **Auto-slow:** at speed 3–5 the game drops to speed 2 when a war starts, a battle near your capital starts,
  an event or Desk item is "urgent", or an election is 30 days away. (Setting: on by default.)
- Pause rules as now (events and monthly report pause; settings to turn off).

### 1.3 The Desk (new): what keeps the player busy
A tray of **decision cards** (the "Desk", rail button, key **J**). Each month **2–4 cards** arrive, drawn
from the systems below. Each card has 2–3 options, each with its effects shown in numbers before choosing.
A card waits up to its deadline (15–60 days); if ignored the default option happens (usually the worst one).

| Source | Example card | How often (per month) |
|---|---|---|
| Faction demand (§4) | "Workers' unions want a 6% minimum-wage rise" | 0.5 |
| Ministry request | "Health ministry: hospitals at 112% capacity in West Java. Fund 2 more wards?" | 0.7 |
| Building milestone (§2) | "Smelter ready. Choose: export matte, or feed the new steel plant" | 0.3 |
| Resource (§3) | "Survey found copper in Papua (probable 2.1 Mt). Open bidding?" | 0.2 |
| Diplomacy | "Country X offers a port investment for a 25-year lease" | 0.3 |
| Intelligence / war (§5–6) | "Enemy missile build-up seen. Move air defence to the capital?" | at war: 1 |
| Parliament (§4) | "Your budget bill is 12 seats short. Deal with Party B or cut the plan?" | 0.2 (more in budget month) |

Card rule: a card is created only if its trigger holds (data-driven, like events). Total cards are
capped at **4 a month** and **6 waiting**. Most cards are small; **random events** (events.md) stay the
"big story" moments, now **up to 8 a year** (was 4) because the year is longer.

Card data (JSON-ready, same style as events):
```json
{
  "id": "desk_union_min_wage",
  "source": "faction",
  "trigger": { "group": "workers", "approvalBelow": 50, "inflationAbove": 4 },
  "deadlineDays": 45,
  "title": "Unions want a minimum-wage rise",
  "options": [
    { "id": "full",  "text": "Raise it 6%",   "effects": { "approval.workers": 6, "approval.business": -4, "inflation": 0.3, "unemployment": 0.1 } },
    { "id": "half",  "text": "Raise it 3%",   "effects": { "approval.workers": 2, "approval.business": -1, "inflation": 0.1 } },
    { "id": "no",    "text": "Not this year", "effects": { "approval.workers": -5, "factionLoyalty.workers": -8 }, "default": true }
  ]
}
```

### 1.4 Monthly report (extend design.md §3.13)
Add three short sections: **Buildings** (finished / delayed / under-maintained), **Resources** (output,
reserves warning, prices), **Factions** (loyalty changes, active demands). At war a **War bulletin** heads the
report (§5). The report links every line to the panel that fixes it.

### 1.5 Balance targets for pace
- A "normal" peaceful year: 25–40 Desk cards, 3–8 events, 3–10 buildings finished, 1 law change, 0–1 election.
- Busy year (war or crisis): up to 50 cards, plus daily battle news.
- If a player skips (speed 5), defaults apply; a skipped year should be **slightly worse** than a played one
  (about −0.3 growth points, −3 approval) but not a disaster.

### 1.6 Remove / replace
- Speeds 1/2/4/8/16 days a second → table above. Default speed 2.
- Event cap 4 a year → 8 a year (AI countries stay at 2).

---

## 2. One building system (rework item 3)

### 2.1 Player experience
Projects and infrastructure become **one thing: Buildings**. The player opens a province, sees its
five infrastructure bars and its free building slots, picks a building and gets a **full preview card**
before paying. Infrastructure only grows when something is built; the budget pays to **maintain** it.
Underfunded maintenance makes buildings decay, which is visible (bars turn orange, output drops).

### 2.2 Five infrastructure kinds
Every province has a level **0–10** in each kind (from data at the start, estimated where missing):

| Kind | Built by (examples) | What it does |
|---|---|---|
| **Transport** | roads, rail, ports, airports | province growth, army supply, resource transport factor |
| **Power** | coal/gas/solar/wind/hydro/nuclear plants, grid lines | industry output, energy security |
| **Water** | dams, irrigation, water treatment | farm output, health, drought events |
| **Digital** | fibre, mobile towers, data centres | services growth, research bonus |
| **Social** | hospitals, schools, universities, housing | health/education indicators, approval |

**Province infrastructure (old single 1–10 number)** = average of the five, so old formulas keep working.

### 2.3 Building rules
Each building type has **levels 1–5** in a province (e.g. "Rail network level 2"). Building the next level:

`cost = base cost × price level × size factor × level step × (1 + overrun)`

- price level, size factor and overrun: **unchanged** from design.md §3.10.2.
- **level step** = 1.0, 1.2, 1.5, 1.9, 2.4 for levels 1–5 (each level costs more).
- Each level adds its **infra points** to its kind (e.g. rail +1.0 transport), max 10 per kind.
- **Slots:** a province has `slots = 3 + floor(population in millions) + floor(area / 50,000 km²)`, max 12.
  Each building type uses one slot whatever its level. Shown as "Slots 5 / 7".
- Building limits per country stay (design.md §3.10.5).

### 2.4 Maintenance (budget link)
Each finished level has **upkeep** (% of its cost a year, from the catalogue). The ministry line it is paid from
(e.g. Roads) now pays **maintenance first**, then **new construction**, then whatever is left goes to general
services. Every month, per kind:

`funding ratio f = money for maintenance ÷ upkeep needed` (max 1)

- `f = 1`: condition stays at 100%.
- `f < 1`: **condition** falls by `3% × (1 − f)` a month (half-funded = −1.5% a month).
- Condition recovers +2% a month when `f = 1` again.
- **Effective level** = built level × condition. Below 60% condition the province shows an orange bar and a
  Desk card from the ministry ("Rail condition 58%: fund repairs?").

This replaces "the infrastructure budget lifts every province evenly" (design.md §3.10.1 target formula).
Raising a budget line now does **not** grow infrastructure by itself; it keeps what you built in shape and
lets you build faster.

### 2.5 Full preview card (before building)
Shown for every building, every number computed with the real game formulas:

```
RAIL NETWORK, level 2 → West Java (example numbers)
Cost         $3.11 bn  (paid $65 M a month for 48 months; expected overrun 0–9%)
Paid from    Rail line (has $310 M/month; $120 M free) → +$0 extra borrowing
Upkeep       $93 M a year (3%) after opening
Effects on opening (arrive over 24 months):
  Province GDP    +$1.24 bn a year  (+0.50% of West Java)
  Transport       4.0 → 5.0 (+1.0)
  Army supply     +8% in West Java and neighbours
  Coal mine Cirebon output +4% (transport factor)
  Approval        workers +1, business +0.5 (fading over 24 months)
Payback        GDP: ~2.5 years · tax revenue: ~14 years
Uses           1 slot (5 / 7 used)
Needs          transport ≥ 2 ✓, tech "Modern rail" ✓
```

### 2.6 Worked example (cost, so Nara can follow)
West Java (game example: province GDP $250 bn; check the real figure with the data file), Indonesia price
level 0.386, rail base cost $3.0 bn, building level 2:
- size factor = √(250 / 50) = √5 = 2.236
- cost = 3.0 × 0.386 × 2.236 × 1.2 (level 2 step) = **$3.11 bn**
- monthly payment over 48 months = 3.11 / 48 = **$65 M**
- upkeep = 3% × 3.11 = **$93 M a year**
- GDP gain (design.md §3.10.3) with yield 0.50, gap 0.8 (transport 5), repeat 1: 3.11 × 0.5 × 0.8 = **+$1.24 bn a year**.
- These are exactly the numbers in the preview card above.

### 2.7 Catalogue: from 16 projects to ~35 building types
Keep the 16 types (with their numbers) and add, at least: wind farm, grid line, water treatment, school,
mobile towers, data centre, logistics hub, airbase, naval base, army base, air-defence site, missile plant,
arms factory, shipyard, mine, oil/gas well, refinery, smelter, steel mill, chip fab, survey office,
research institute. Military and resource buildings are described in §3, §6, §9.

### 2.8 Remove / replace
- "Projects" panel → **Build** panel (same key **P**); projects.json → buildings.json with levels and `kind`.
- Province infra target formula (budget lifts infra) → maintenance and condition (§2.4).
- Old saves: existing finished projects become level-1 buildings; starting infra levels split into the
  five kinds by a simple rule (transport = power = old infra; water, digital, social from indicators).

### 2.9 Data
Per province five starting levels. Real data partly exists (road/rail length, electricity access, water
access, internet use are national World Bank indicators); province-level data is rare, so province levels are
**estimated** from the national value plus urban share. Label "estimated".

---

## 3. Resources as real sites (rework item 4)

### 3.1 Player experience
In the **Resources** map mode the player sees **small icons on the map** (a pick for a mine, a drop for oil, a
flame for gas, a wheat sheaf for farm belts) at real places, not whole provinces coloured. Clicking a site
shows: reserve left, years left at this rate, current output, the building on it and what upgrading does.
The player builds a mine on it, then a smelter or refinery in a nearby province, and sees the value rise at
each step. Surveys can find new sites. Old fields slowly run dry, so the player must plan ahead.

### 3.2 Sites
A **site** = one map point with: resource, province, `reserve` (in the resource's unit), `quality`
(0.6–1.4, how cheap to extract), `discovered` (yes/no), building level (0–5).
- **Start:** real producing areas become sites (e.g. a nickel district in Central Sulawesi). Each country's
  real 2024 output (existing resources.json) is split across its sites, so the start stays neutral.
- Target: ~600–1,000 discovered sites worldwide, plus ~300 hidden ones.

### 3.3 Extraction
`output per month = level × base rate × quality × transport factor × power factor × condition`

- **base rate** per level: chosen so the start matches real output (calibrated, not invented).
- **transport factor** = 0.6 + 0.04 × province transport level (transport 10 → 1.0; 0 → 0.6).
- **power factor** = 0.7 + 0.03 × power level (mines and refineries need power).
- Oil and gas sites have no power factor (they run their own).

### 3.4 Depletion
Each month `reserve ← reserve − output`. When `reserve < 20%` of its starting reserve, output is multiplied by
`reserve ÷ (0.2 × starting reserve)` (old fields slow down). Warning card at **10 years left**.
Balance target: most big sites last **30–80 game years**; a few small ones run out within the 10–20 years a
player normally plays, so depletion is felt.

### 3.5 Surveys and discovery
Build a **Survey office** in a province (cost about 0.05% of national GDP, 12 months). When done, each
hidden site in that province and its neighbours is found with chance `40% + 5% × digital level`. Each
survey can run again (chance halves each time). Hidden sites are placed in provinces with the right
geology tag (to verify per region; until then: provinces that already have the same resource, or a
country-level "undiscovered potential" number).

### 3.6 Simple production chains (three steps)

| Raw (site) | Processing building | Processed good | Value vs raw | Uses |
|---|---|---|---|---|
| Crude oil | Refinery | Fuel | ×1.6 | army fuel, transport, export |
| Natural gas | Gas plant / LNG terminal | Power / LNG | ×1.4 | power, export |
| Coal | (none) / steel mill input | Power, coke | ×1.0 | power plants, steel |
| Iron ore (+coal) | Steel mill | Steel | ×2.5 | building costs −, arms factories, ships |
| Nickel ore | Smelter | Nickel matte / battery metal | ×3.0 | batteries, export |
| Bauxite | Smelter | Aluminium | ×3.0 | aircraft, export |
| Copper ore | Smelter | Copper | ×2.5 | grid lines, electronics |
| Grain | (none) | Food | ×1.0 | food security, export |
| Steel + copper + power | Chip fab (tech-gated) | Chips | high | research, missiles, export |

- **Input rule:** a processing building of level L needs `L × input amount` a month. It takes it from home
  output first, then imports at world price. No input → it idles (shown in red).
- **Industry use:** home-made steel lowers building costs by up to 10%; home fuel ends fuel shortages; home
  chips are needed for missile plants and tier-4 techs (§6, §9).
- **Value:** export earnings = processed volume × processed price; the state takes its royalty/tax share
  (existing rule). Processing adds jobs: −0.05 unemployment points per level (national cap −0.5).

### 3.7 Worked example (Nara can follow)
A nickel site, level 2, base rate 10 kt a month, quality 1.1, province transport 5, power 6:
- transport factor = 0.6 + 0.04 × 5 = 0.80; power factor = 0.7 + 0.03 × 6 = 0.88
- output = 2 × 10 × 1.1 × 0.80 × 0.88 = **15.5 kt of ore a month**
- sold raw at a game price of $50 per t: 15,500 × 50 = **$0.78 M a month**
- through a smelter (×3.0): **$2.3 M a month**, so processing at home triples the export value but costs a
  smelter and its power. (All prices here are game examples.)

### 3.8 Connections
Trade (existing world prices, bans, blockades) now carries both raw and processed goods; trade routes run
through **sea areas** (§7), so closing a strait raises prices. Mines are **strike targets** (§6). War zones
lower output (existing). Factions: business likes new mines, farmers/youth may dislike them (Desk cards
about land and pollution).

### 3.9 Data
- National output: existing resources.json (estimates; data-researcher check still open, decision 75).
- Site locations: candidate open sources: USGS Mineral Resources data (public domain), Global Energy Monitor
  trackers for coal mines, oil/gas fields, steel plants (licence **to verify**). Reserve sizes are often
  not public: use **estimated** reserves = years of output × a typical reserve life, labelled "estimated".

### 3.10 Remove / replace
- Province colouring by deposit share → site icons. Province panel "Deposits" line → list of sites.
- Project "Mine or oil/gas wells (+20%)" → extraction buildings with levels.

---

## 4. Politics with real change (rework item 5)

### 4.1 Player experience
The Politics panel shows a **compass** with two axes and the dots for the government, each party and each
faction. The player sees where society is drifting, which factions are loyal, what they demand, and which
path is open to change the system: reform, election, or (if things go badly) revolution or coup. Changing the
government type is a long, risky project, not a button.

### 4.2 Two ideology axes (−100 to +100)
- **Economy:** state-led (−100) … market-led (+100).
- **Authority:** open / individual freedom (−100) … order / central authority (+100).

Every law level has a position on both axes (data). The **government's position** = average position of
its current laws. **Society's position** = weighted average of the factions' positions. The gap matters:

`ideology strain = distance(government, society) ÷ 10` → stability target −strain (max −8).

### 4.3 Government types (neutral, our own names)

| Type | Elections | Main score | Reform speed | Coup risk factor | Notes |
|---|---|---|---|---|---|
| Parliamentary democracy | yes, parliament | approval | slow (needs majority) | 0.2 | coalitions |
| Presidential democracy | yes, president + parliament | approval | medium | 0.4 | president can veto |
| Dominant-party system | yes, limited | stability | medium | 0.6 | opposition small |
| Single-party state | no | stability | fast | 0.6 | party congress every 5 years |
| Military government | no | stability | fast | 1.5 | promises a return to elections |
| Monarchy (ruling) | no / advisory | stability | fast | 0.5 | succession events |
| Constitutional monarchy | yes | approval | slow | 0.2 | as parliamentary |
| Religious-led republic | limited | stability | slow | 0.6 | council approves candidates |

Each country's start type comes from existing data (governance/regime type); the mapping is a data task
(**to verify**). Labels are descriptive, never judging.

### 4.4 How the type changes (four roads)

1. **Reform (player-led).** Order "Constitutional reform → target type", only to a **neighbouring** type on
   the ladder (e.g. military → dominant-party → presidential democracy). Needs: stability ≥ 40, the support of
   factions with ≥ 50% of power, (democracies) 2/3 of parliament. Takes 12–24 months, costs −10 stability
   spread over the time; factions that lose power get −15 loyalty. A failed check halfway (support drops
   under 40%) cancels it.
2. **Election.** Changes the **ruling party** (and its ideology), not the type. A party in power for 2 terms
   with a big majority may offer a reform card.
3. **Revolution.** If stability < 20 for 3 months and a faction (or the opposition) with ≥ 35% power is
   below 25 loyalty: event "Mass protests" → options: concede (reform toward its type, −leader approval),
   negotiate (Desk deal), crack down (needs military loyalty ≥ 50; −relations with democracies, −youth
   loyalty 20). Failing a crackdown → new government type of the winning faction, new leader.
4. **Coup.** Monthly chance:
   `p = 4% × coup risk factor × military power share × max(0, (40 − military loyalty) ÷ 40)`
   Example: military government (1.5), military power 50%, loyalty 20 → 4% × 1.5 × 0.5 × 0.5 = **1.5% a month**
   (about 1 in 5 per year). A parliamentary democracy with military loyalty 60 → 0%.
   A coup fires an event (support / resist / flee). A successful coup → military government, the player keeps
   playing the country as the new leadership (game over only if the player chooses "flee").

### 4.5 Factions (the six groups get power and demands)
The six groups (design.md §3.4.1) become **factions** with:
- **Power share** = their weight (existing size × voice). Government type changes the voice table.
- **Position** on the two axes (data per group, small country adjustments).
- **Loyalty** 0–100 = their approval, plus fading terms from demands met or ignored.
- **One demand** at a time (from a list per faction, ~10 each), lasting 6 months: e.g. Business "cut
  corporate tax 2 points", Military "defence ≥ 2% GDP", Farmers "fertiliser subsidy", Youth "more university
  places", Workers "minimum wage", Retirees "pension rise". Met: +10 loyalty; ignored: −8; actively refused:
  −12. Demands arrive as Desk cards (§1.3).

### 4.6 Parties (democracies)
- Each democracy has **2–6 parties** with a name, colour and position. Real party names only where the
  data-researcher has verified them; otherwise neutral names ("Party A (centre-left)"). No party is judged.
- **Vote share** each month: base share, moved by group approval of the government, and by how close each
  party is to each faction's position (closer = more of that faction's votes).
- **Seats** = vote share (simple proportional rule; real systems later).
- **Parliament support** = seats of the ruling party/coalition. A law or a budget with big changes needs
  > 50% (constitution changes 2/3). Short of a majority → Desk card "make a deal" (a demand from another party).

### 4.7 Constitution and laws gated by type
Add 5 "constitution" laws: Elections (free / restricted / none), Press (free / regulated / state-run),
Term limits (yes / no), Courts (independent / appointed), Regions (federal / devolved / central).
Each government type **allows** certain levels (data table). Changing type forces laws outside the allowed
set to the nearest allowed level (shown in the reform preview). Example: a single-party state cannot have
"Elections: free"; a parliamentary democracy cannot have "Press: state-run".

### 4.8 Connections
Approval/stability (existing) feed loyalty; laws feed the axes; war losses lower military loyalty; resource
income lets non-democracies buy loyalty (existing oil-state cushion); diplomacy: shared government type
already gives ±relations (existing), so a type change shifts relations.

### 4.9 Data
Parties and their positions per country: data-researcher (only verified names). Government type mapping:
from existing regime data (**to verify**). Everything else is game data.

### 4.10 Remove / replace
- "Government type cannot change" → four roads above.
- Elections that swap to "New <title>" + "Opposition": keep as fallback where no party data exists.

---

## 5. War you can see (rework item 6)

### 5.1 Player experience
At war the map draws a **front line** (a thick line where the two sides' controlled land meets, in both
colours), **arrows** for attacks in progress (with a % bar), and stripes on occupied land with the number of
days held. A **war-score bar** sits in the top bar. Every battle that ends gives a short **battle report**.
The War panel lists the **war goals** with their state and a chart of war score over time.

### 5.2 War score (−100 … +100, your side positive)

`war score = 50 × (goal value held by us − goal value held by them) ÷ total goal value`
`          + 20 × (battle balance) + 15 × (casualty balance) + 15 × (blockade/air balance)`

- battle balance = (battles won − lost) ÷ max(5, battles fought), between −1 and 1.
- casualty balance = (their losses − ours) ÷ (their losses + ours).
- blockade/air balance = average of (sea supremacy share − 0.5) × 2 near both coasts and air share.
- Shown as a stacked bar with the four parts in the tooltip.

Worked example: we hold 3 of the 4 goal provinces (value 40 of 60 total), they hold none of ours → 50 × 40/60
= 33; we won 7 of 10 battles → 20 × 0.4 = 8; casualties 12k vs 8k ours → 15 × 0.2 = 3; air/sea even → 0.
**War score = +44.**

### 5.3 War goals panel
Each war goal: target (province, strait, regime change if justified), value, state (**held / contested /
not held**), and the peace cost (war score needed to demand it). Peace options list what can be demanded
now in green and what needs more score in grey.

### 5.4 Battle report (data shape)
`{ place, date, attacker, defender, divisions: [6, 4], losses: [2100, 900], result, why: ["hills +20% defence",
"their supply 45%", "our air share 70% (+10%)"] }`
Shown as a toast; the last 50 are in the War panel; big battles (≥ 5 divisions a side) also in the report.

### 5.5 Occupation
Stripes in the controller's colour; tooltip "Occupied 84 days · resistance 35% · output 40%". Occupied
sites (§3) produce for the occupier at 30% of normal.

### 5.6 Monthly War bulletin (head of the report)
Score change, land gained/lost, top 3 battles, casualties, enemy missile strikes, weariness on both sides
(estimated for the enemy: "about tired / not tired").

### 5.7 Remove / replace
Single war-score number → bar with parts; "battles won" counters → battle reports; front shown only as red
provinces → a drawn line + arrows.

---

## 6. Missiles and strikes (rework item 7)

### 6.1 Player experience
The Military panel gets a **Strike** tab: missile stocks by type, factories, defence coverage map. The
player picks a target (province, building, site, base, fleet in a sea area), picks a salvo size, sees the
**expected result** (how many get through, expected damage, diplomatic cost) and launches. Results come back
as a strike report. The enemy does the same, so the player must place air defence.

### 6.2 Missile types (generic, our own names)

| Type | Range | Cost each (price level 1) | Damage | Notes |
|---|---|---|---|---|
| Strike drone | 1,500 km | $0.05 M | 1 | cheap, slow, easy to stop |
| Cruise missile | 1,500 km | $1.5 M | 4 | flies low, harder to see |
| Short-range ballistic | 500 km | $1.0 M | 4 | fast |
| Medium/long-range ballistic | 3,000+ km | $5 M | 6 | tech-gated, very hard to stop |

Costs are game values. **Starting stocks are estimated** from procurement budget and tech (no real stock
numbers are used; real figures are mostly secret). Label "estimated".

### 6.3 Production
**Missile plant** building (needs a tech and, for ballistic, chips or imports): `per month = level × 20 drones`
or `level × 4 cruise` or `level × 2 ballistic` (the player picks the mix). Paid from Procurement.

### 6.4 Defence and interception
Each province has **air-defence coverage** 0–100% from air-defence sites (each site covers its province 60%
and neighbours 30%, stacking with diminishing returns: `cover = 1 − Π(1 − c_i)`) and a **daily capacity**
(how many incoming it can engage: 10 per site level).

For a salvo of `n` missiles on a province:
`stopped = min(n, capacity) × cover × type factor` (drone 0.9, cruise 0.6, short ballistic 0.5, long ballistic 0.3)
`hits = n − stopped`

Worked example: 40 cruise missiles at a province with 2 sites level 1 (cover 1 − 0.4 × 0.4 = 0.84,
capacity 20): stopped = 20 × 0.84 × 0.6 = 10; **hits = 30**. Doubling the defence (4 sites) stops ~19.
So saturation (big salvos) beats thin defence, as intended.

### 6.5 Damage
Each damage point: building condition −2% (§2.4) or site output −2% for 3 months, or a division −3%
organisation and −0.5% strength, or a fleet −1% strength. Hits on cities also add **civilian harm**:
own approval +rally (target country +5 stability for 6 months, "rally"), attacker relations −2 per hit
with everyone (×2 for hits on cities). This makes strikes useful against military targets and costly
against cities.

### 6.6 Nuclear deterrence (a rule, not a weapon)
- Countries with nuclear weapons: existing flag in data (**to verify** list).
- **No conquest of a nuclear core:** an attacker can never occupy a nuclear power's capital, and the AI
  stops its advance when it holds more than 20% of a nuclear power's core provinces ("deterrence line").
- **Strike limit:** missile strikes on a nuclear power's capital raise world tension +20 and give all
  other countries −15 relations with the attacker.
- **Nuclear alert (diplomatic lever):** a nuclear power may declare an alert once per war: enemy war
  weariness +15, world tension +25, −20 relations with everyone. No nuclear use is modelled; the game
  never shows nuclear war.

### 6.7 Connections
Strikes use sea areas (missile ships) and air regions (§7); targets are buildings and sites (§2, §3);
techs unlock types and defence (§9); war score counts air/strike balance (§5).

### 6.8 Remove / replace
Air "strike" mission as an abstract growth hit → kept for air wings but now hits a chosen target the same way.

---

## 7. Real sea areas and air regions (rework item 8)

### 7.1 Player experience
The sea is divided into **real named areas with real shapes** (seas, gulfs, straits, ocean parts), drawn
as soft-coloured polygons in the Sea & air map mode, with labels. Fleets sit inside an area and move along
the area graph. **Straits** are small special areas: whoever controls them can close trade through them.
The sky is split into **air regions** (groups of provinces); air superiority is won region by region.

### 7.2 Sea areas
- **Shapes:** from an open marine-areas dataset (candidates: Natural Earth marine polygons, public domain;
  Marine Regions IHO sea areas, licence **to verify**). Large oceans split into parts with plain names
  ("North Atlantic, west") so areas are similar in size: target 150–250 areas.
- **Straits/chokepoints** (special, small): e.g. Malacca, Sunda, Lombok, Hormuz, Bab-el-Mandeb, Suez Canal,
  Bosporus, Gibraltar, Dover, Panama Canal, Taiwan Strait (list to verify with data-researcher).
- **Links:** two areas are linked if their polygons touch. A coastal province joins every area its coast
  touches (geometry, not nearest centre).
- **Movement:** fleets move along links; time = distance between area centres ÷ speed.
- **Control:** naval supremacy per area (existing rule ≥ 60%). In a strait, supremacy lets you **close** it:
  trade routes through it take the long way (+cost, price rise) or stop.
- **Trade routes:** each trade flow follows the shortest sea-area path; its route is shown on the map.

### 7.3 Air regions
- **Rule:** group a country's provinces into regions of about 150,000–600,000 km², each touching, max 8
  provinces; small countries = 1 region. Big empty areas may be larger. Target ~600 regions worldwide.
  Names: the main province or a real geographic name (kept neutral).
- **Air share per region** (not per country): wings fight over one region at a time; land battles there get
  the ±25% air bonus.
- **Range:** wings fly from **airbases** (buildings, §2) up to their range; carriers act as moving bases.
- Air defence coverage (§6.4) applies per province inside the region.

### 7.4 Remove / replace
51 circle zones (nearest centre) → polygons and a graph. Per-country air share → per-region.

---

## 8. Fairer provinces (rework item 9)

### 8.1 Goal
Provinces of similar "weight" so a war in one country feels like a war in another. Keep real names.

### 8.2 Rules
Measure each admin-1 unit with `weight = √(area / 10,000 km²) + 2 × √(population in millions)`.

1. **Split** if weight > 9 (about: very large area or very large population). Split into
   `n = ceil(weight ÷ 6)` parts (max 6), using admin-2 units (candidate source: geoBoundaries, licence
   **to verify**), grouped so parts have similar weight and stay connected. Each part's name = the
   province name + its main city or a real sub-region name, e.g. "Province X (Region Y)".
2. **Merge** if weight < 1.2 and it is not a capital, a disputed or a war-front province: join with its
   smallest-weight neighbour in the same country (and same admin-1 parent group where it exists). Name:
   a real regional name if one exists, else "A–B".
3. **Never change** provinces with special roles (front lines in the starting wars, Crimea and similar,
   new-capital site, exclaves) without a check by the Games CEO.
4. **Total budget:** aim for 3,000–3,500 provinces (now 2,476), so the school laptop stays smooth.

Worked example (game example numbers): a unit of 1,000,000 km² with 3 million people → weight =
√100 + 2 × √3 = 10 + 3.5 = 13.5 → split into ceil(13.5/6) = **3 parts**. A unit of 2,000 km² with 0.1
million → √0.2 + 2 × √0.1 = 0.45 + 0.63 = 1.08 → **merge**.

### 8.3 Connections and work
Every province-level dataset (population, GDP, sites, terrain, military map, infra levels) must be
rebuilt for split/merged provinces: split by area/population share, merge by sum. Saves from v7 cannot
load after this change (new game needed); warn in the menu.

---

## 9. Research depth (rework item 10)

### 9.1 Player experience
A **bigger tree (about 160 techs)** in 8 branches and 5 tiers. Some choices **close other paths**
(doctrines and focus paths), so two players with the same country end up different. Research grows from
the budget **and** from universities, research institutes and tech companies the player builds or supports.

### 9.2 Branches (about 20 techs each)
Economy & finance · Industry & resources · Energy · Digital & AI · Health & society · Land forces ·
Sea & air · Missiles & defence. Tier costs: **150 / 350 / 700 / 1,300 / 2,200 RP**.

### 9.3 Exclusive paths (pick one; switching later costs 50% of the path's RP and 12 months)

| Area | Options (our names) | Example effect |
|---|---|---|
| Land doctrine | Mass mobilisation · Mobile strike groups · Deep defence | +30% manpower · +15% attack, faster · +20% defence, cheaper forts |
| Sea doctrine | Blue-water fleet · Coastal denial | fleets +15% · coastal missiles +30%, subs |
| Air doctrine | Air dominance · Precision strike | +20% air superiority · +25% strike damage |
| Energy focus | Fossil bridge · Nuclear-first · Renewables-first | −20% build cost in its plants, −20% research in its branch |
| Industry focus | Resource processing · High-tech manufacturing | smelters/refineries +15% · chips/electronics +20% |
| Economy model | State-led development · Open-market growth | ties to the Economy axis (§4.2): ±strain |

Doctrines must fit the government type and ideology a little: a mismatch adds +2 ideology strain.

### 9.4 Where RP comes from
`RP a month = budget RP (existing formula) + universities + institutes + companies`
- **University** (building, §2): `5 × level × (education indicator ÷ 50)` RP.
- **Research institute** (building, needs digital ≥ 4): `8 × level`, can be tied to one branch (+25% there).
- **Tech companies:** `0.5 RP per $1 bn of high-tech output` (chips, electronics, from §3.6 chains) × an
  R&D tax-credit law level (new law: none / normal / generous: ×0.5 / ×1 / ×1.5, generous costs 0.1% GDP).
  Companies stay generic ("national tech firms"); no real company names.

Worked example: Indonesia with budget RP 40, two universities level 2 (education 50 → 5 × 2 × 1 = 10 each), one
institute level 1 (8), $20 bn high-tech output (10 RP at normal credit) → **40 + 20 + 8 + 10 = 78 RP a
month**. A tier-2 tech (350 RP) takes ~4.5 months.

### 9.5 Ties to other systems
Techs unlock buildings and levels (chip fab, missile plant, level 4–5 buildings), missile types, laws
(R&D credit), and doctrines. Some techs need a building (e.g. "Advanced chips" needs a chip fab). Catch-up
discount stays (existing). Balance target: a mid-size country finishes ~4–8 techs a year; a superpower ~15–20.

### 9.6 Remove / replace
62 techs / 6 branches → ~160 / 8 branches, data in research.json v2 (old ids mapped so saves keep progress).

---

## 10. Sound (rework item 11)

### 10.1 Player experience
Quiet background music that follows the mood, plus short sounds that confirm actions and flag news,
so the player can hear that something happened even when looking elsewhere.

### 10.2 Music
6–8 ambient tracks, 2–4 minutes each, looping with crossfades (4 s):
**Peace** (2–3 tracks), **Tension** (world tension > 40 or justification against you), **War**, **Crisis**
(stability < 25), **Main menu**. Music changes only at track end unless the mood changes to War.

### 10.3 Effects

| When | Sound |
|---|---|
| Click / panel open / close | soft click |
| Order confirmed (build, law, budget) | short confirm chime |
| New Desk card / event | paper/bell sound; urgent cards a stronger tone |
| Monthly report | page turn |
| Building finished | short positive chord |
| Battle won / lost (yours) | low drum / low tone |
| Missile strike on you | distant boom (soft) |
| Election result, coup, revolution | distinct sting |

### 10.4 Rules
- Volume sliders: master, music, effects (saved in localStorage); mute key **Shift+M**.
- Sources: **original** or **CC0 / CC BY** only, each file listed with author, source and licence in a
  Credits screen and `game/public/audio/CREDITS.md`. Licences to be checked per file before use.
- Small: OGG/MP3, total under 15 MB, loaded after the map so start-up stays fast; no sound until the
  first click (browser rule).

---

## 11. Build order (what depends on what)

| Order | Rework item | Needs first | Why this order |
|---|---|---|---|
| 1 | Pace + Desk (item 2) | — | Sets the rhythm every later system feeds cards into |
| 2 | Buildings (item 3) | 1 | Resources, missiles and research all use buildings |
| 3 | Fairer provinces (item 9) | — (best before 4 and 8) | Changes every province dataset; do it before placing sites and air regions |
| 4 | Resources as sites (item 4) | 2, 3 | Sites sit in provinces; mines are buildings |
| 5 | Politics (item 5) | 1 | Faction demands are Desk cards |
| 6 | Sea areas + air regions (item 8) | 3 | Air regions group final provinces; trade routes need sea areas |
| 7 | War visibility (item 6) | 6 (for air/sea parts of the score) | Can start earlier without the blockade/air part |
| 8 | Missiles and strikes (item 7) | 2, 6, 7 | Targets are buildings/sites; defence per region |
| 9 | Research depth (item 10) | 2, 4, 5, 8 | Techs unlock everything above |
| 10 | Sound (item 11) | — | Independent; can slot in any time a run is short |

Note: this order differs from rework-plan.md in one place: **fairer provinces moves before resources and
sea/air**, because redoing provinces later would mean placing sites and regions twice.

---

## 12. Open questions for Nara (simple words)

1. **Speed:** is ~24 minutes for one game year at normal speed right, or do you want it slower/faster?
2. **Desk cards:** 2–4 decision cards a month: too many, or good?
3. **Provinces:** OK to split big provinces and merge tiny ones (about 3,000–3,500 in total), even though
   old saves will not load?
4. **Coups and revolutions:** can they happen to *your* country (you keep playing as the new government)?
5. **Party names:** use real party names (only after checking), or neutral names like "Party A (centre-left)"?
6. **Missiles on cities:** allowed (with big diplomatic costs, as designed) or only military and economic targets?
7. **Doctrines:** OK that some choices lock others (you can switch, but it costs time and research)?
8. **Order:** OK to do fairer provinces *before* resources and sea areas (see §11)?
