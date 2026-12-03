# Daulat — Events (Stage 3)

Version 0.1 · 3 Dec 2026 · Owner: Games CEO (design: `game-designer`). Data: `game/data/events/*.json`.
All numbers are first-pass game values (see the number rules at the top of `design.md`). Ids below are
the economy engine's real ids (`game/src/sim/defs.ts`, `game/data/ministries.json`, `economy-rules.json`).

## 1. What an event is

A popup with a title, 2–4 sentences of text and 2–3 choices. Each choice has effects on the numbers
the player already knows (group approval, stability, growth, inflation, the budget, indicators,
provinces). Computer-run countries also get events; they choose by **AI weight** and the player sees
them only as one-line world news.

Files: `disasters.json`, `economy.json`, `society.json`, `indonesia.json`, `historical.json`
(58 events: 32 generic, 8 Indonesia, 18 historical).

## 2. Event format

```json
{
  "id": "gen_river_floods",            // unique, snake_case; prefix gen_ / idn_ / hist_
  "title": "Rivers burst their banks",
  "text": "Two to four plain sentences. Neutral tone.",
  "category": "disaster",              // disaster | economy | society | politics | country | historical
  "trigger": { ... },                  // section 3; every condition must be true
  "mtthMonths": 96,                    // mean time to happen (section 4)
  "mtthModifiers": [ { "if": { ... }, "factor": 0.5 } ],
  "cooldownMonths": 24,                // section 5
  "oncePerGame": false,
  "province": "random_coastal",        // optional: which province the event is about (section 6)
  "options": [
    { "id": "a", "text": "Button text", "aiWeight": 60,
      "aiModifiers": [ { "if": { ... }, "factor": 2 } ],
      "fadeMonths": 12,
      "effects": { ... } }             // section 7
  ]
}
```

## 3. Trigger conditions

All optional; all listed conditions must hold on the 1st of the month.

| Key | Example | Meaning |
|---|---|---|
| `countries` / `notCountries` | `["IDN"]` | ISO3 country ids |
| `regions` | `["Asia", "Africa"]` | Natural Earth continent of the country (Stage 3 loader adds it from the map data) |
| `democracy` | `true` | approval countries (`true`) or stability countries (`false`), §3.4.4 |
| `govTypes` | `["one_party"]` | `govType` from `leaders.json` |
| `incomeGroups` | `["low", "lower_middle"]` | `high`, `upper_middle`, `lower_middle`, `low` |
| `coastal` | `true` | at least one coastal province |
| `atWar` | `false` | country is in one of the active wars |
| `minYear` / `maxYear` | `2026` | game year |
| `date` | `"2025-01-20"` | historical events only (section 9) |
| `approval`, `stability`, `support` | `{ "below": 40 }` | national scores, 0–100 |
| `growth`, `inflation`, `unemployment`, `deficitPct`, `debtPct` | `{ "above": 8 }` | % or % GDP |
| `oil` | `{ "above": 100 }` | world oil price, $ |
| `resourceRentsPct` | `{ "above": 5 }` | natural-resource rents, % GDP (oil exporters) |
| `indicators` | `{ "public_order": { "below": 40 } }` | any indicator id |
| `groups` | `{ "youth": { "below": 40 } }` | any group's approval |
| `lineCut` | `{ "line": "en_fuel_subsidy", "belowRefPct": 90 }` | the line's setting is below 90% of what people are used to (`ref`), i.e. a recent cut |
| `taxAboveStart` | `{ "vat": 2 }` | tax rate at least 2 pts above its start |
| `flags` / `notFlags` | `["idn_nickel_ban_eased"]` | flags set by earlier event choices |
| `minPopulation` | `5000000` | people |
| `projectUnderConstruction` | `"new_capital"` | the country has a project of this type being built |

Indicator ids: `health`, `education`, `infrastructure`, `energy_security`, `food_security`,
`public_order`, `clean_government`, `military_readiness`, `diplomacy`.
Group ids: `workers`, `business`, `farmers`, `youth`, `retirees`, `military`.

## 4. Mean time to happen (MTTH)

If the trigger is true, the chance each month is `p = 1 − 0.5^(1 / MTTH)` (about `0.69 ÷ MTTH`).
`mtthModifiers` multiply MTTH: factor 0.5 = twice as likely, 2 = half as likely.

Worked example: river floods, MTTH 96 months, country is low income (factor 0.75 → MTTH 72).
`p = 1 − 0.5^(1/72)` = 0.96% a month → `1 − (1 − 0.0096)^12` = **11% a year** (once every ~9 years).

Normal pace: a country sees **2–4 events a year** in total (all events added together).

## 5. Limits

- **One event per country per month**; at most **4 a year** for the player, **2 a year** for
  computer-run countries (they are cheaper to simulate and quieter in the news).
- **Cooldown:** after an event fires, the same event cannot fire again in that country for
  `cooldownMonths` (default 24; disasters 12–36). `oncePerGame: true` = never again.
- **Same category:** no two events of the same category in one country within 3 months.
- If two events could fire in the same month, the one with the shorter MTTH goes first; the other waits.
- Historical events (section 9) do not count towards these limits.
- Pause: the game pauses when an event opens for the player (setting, on by default). If ignored for
  30 days, the option with the highest AI weight is taken.

## 6. Province target

`"province"` picks the province the event happens in (named in the text, highlighted on the map):
`random` (weighted by population), `random_coastal`, `random_rural` (urban share below 50%),
`capital`, `largest_city`, or `{ "names": ["Jakarta"] }` (one picked at random). The effect key
`province` applies to it, and `{province}` in the text is replaced by its name.

## 7. Effects

| Key | Example | What it does |
|---|---|---|
| `mood` | `{ "workers": -3, "farmers": 4 }` | adds a term "Event: <title>" to each group's **target**; it fades in a straight line to 0 over `fadeMonths` (default 12). Used as written: "good news counts half" is already built into the numbers. |
| `stability` | `-3` | the same kind of fading term on the stability target |
| `growth` | `-0.8` | added once to the growth **cycle** (pts of yearly growth), which fades 10% a month by itself. Total cost ≈ `0.8 × value` % of one year's GDP. |
| `inflation` | `+1.0` | added once to the inflation **shock** (pts), fades 15% a month (like a fuel or VAT shock) |
| `unemployment` | `+0.3` | pts, once; then moves back by the normal unemployment rule |
| `costPctGdp` | `0.3` | one-off spending this month, % of yearly GDP (negative = one-off income). Shown in the budget as "Event costs". |
| `lines` | `{ "health_public": 10 }` | changes a budget line's setting by that % (like a player order; budget-line approval rules apply on top) |
| `taxes` | `{ "vat": -1 }` | changes a tax rate by pts (limits from `economy-rules.json`) |
| `indicators` | `{ "public_order": -5 }` | changes the value at once; it then returns towards its spending target at its normal speed |
| `province` | `{ "infra": -0.3, "gdpPct": -4 }` | the target province: infrastructure points (1–10) and a one-off cut to its GDP level in % (it catches up by the normal province rule) |
| `projectProgress` | `{ "new_capital": -0.02 }` | changes progress of that project type in this country (0–1) |
| `relations` | `[{ "with": "neighbours", "change": 5 }]` | **Stage 5 placeholder**: stored, ignored until diplomacy exists. `with`: `neighbours`, `region`, `world`, an ISO3 id |
| `setFlag` / `clearFlag` | `"idn_nickel_ban_eased"` | flags for follow-up events |
| `leader` | `{ "name": "...", "title": "...", "party": null }` | historical events only |

**Size guide** (so events stay inside the "normal year" of design §3.14):

| | Small | Medium | Large |
|---|---|---|---|
| Group mood | ±2 | ±4 | ±6–8 |
| Stability | ±1–2 | ±3 | ±5 |
| Growth | −0.3 | −0.8 | −1.5 |
| Inflation | +0.3 | +0.8 | +1.5–2 |
| Cost | 0.05% GDP | 0.2% GDP | 0.5–1% GDP |

National approval from one large event moves at most ~3 points over the following months, because
groups only move a quarter of the way to their target each month and mood fades.

**Worked example (Indonesia, river floods, option "Full relief and rebuilding").**
Effects: `costPctGdp 0.25`, `mood {farmers +3, workers +2}`, `province {infra −0.2, gdpPct −3}`, fade 12.
- Cost: Indonesia's GDP ≈ $1,400 bn (data file) → 0.25% = **$3.5 bn**, paid this month. The
  year's deficit rises by 0.25 pts of GDP.
- Farmers' target +3 → farmers' approval moves a quarter of the way: **+0.75** in month 1, about
  +1.7 by month 3, then the +3 fades to 0 by month 12.
- National approval: farmers' weight ~17% × 0.75 + workers' ~40% × 0.5 ≈ **+0.3** in month 1.
- Province: infrastructure −0.2, GDP −3% in one month, recovering over about a year.

## 8. AI choice

Each option has `aiWeight` (0–100). `aiModifiers` multiply it when their condition holds (same keys as
triggers), e.g. "if the deficit is above 6%, the cheap option ×2". The AI picks at random in proportion
to the weights (seeded random, so the same seed gives the same choices).

## 9. Historical events (`historical.json`)

- **Off by default** (new-game setting "Historical events"). The game starts on 1 Jan 2025; these are the
  2025 leader changes noted in `leaders.json`.
- `trigger.date` fires the event on that day. If only the month is known (`"datePrecision": "month"`),
  it fires on the **last day of that month** until the data-researcher adds the day.
- Computer-run country: the change simply happens (news line). Player's country: a popup with
  "Follow history" (leader changes) or "Alternate history: no change" (nothing happens).
- Every historical change has the **same** small effect: all groups +2 mood, fading over 6 months
  ("new government"). No event judges any leader, party or country. In the file this is one shared
  `templates.leader_change` (options + effects); each event gives `"template": "leader_change"` and
  its own `leader` object, which replaces `"$leader"` in the template.
- Names, titles and dates come only from the notes in `leaders.json`. Where the note does not name a
  successor or party, the field is `null` with `"toVerify": true` for the data-researcher.

## 10. Writing rules

- Simple English, 2–4 sentences, neutral about real countries, people, parties and faiths. No gore.
- Every option is a real trade-off: no option is best in every way.
- Real-world facts in Indonesia events are general (no invented dates or numbers). Effect sizes are
  game values, not real figures.

## 11. Event list

| File | Events |
|---|---|
| `disasters.json` (8) | river floods, earthquake, drought, wildfires, heatwave, tropical storm, pandemic scare, bridge collapse |
| `economy.json` (10) | stock market crash, currency crisis, tech investment boom, oil windfall, oil price shock (importers), bank failure, tourism boom, food price spike, big factory closes, credit downgrade |
| `society.json` (14) | fuel-price protests, corruption scandal, general strike, student protests, minister resigns, cyber attack, refugees arrive, sports event bid, brain drain, doctors' strike, teachers' pay, crime wave, security forces' pay, tax leak |
| `indonesia.json` (8) | Jakarta floods and sinking land, volcano, palm-oil exports, Nusantara debate, nickel export ban, forest-fire haze, mudik, free school meals |
| `historical.json` (18) | 2025 leader changes: AUT, BEL, BGR, CAN, DEU, GHA, IRL, JPN, LBN, MOZ, NAM, SMR, STP, KOR, TON, USA, URY, VAT |
