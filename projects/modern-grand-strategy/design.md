# Daulat — Design Document

> **Rework (9 Dec 2026):** the depth and realism redesign is in [`design-v0.3.md`](design-v0.3.md); where it differs, v0.3 wins once Nara agrees.

Version 0.2 · 3 Dec 2026 · Owner: Games CEO (design: `game-designer`) · Formerly "Project Sovereign".
**Daulat** (Malay/Indonesian: "sovereignty, power") was chosen by Nara on 3 Dec 2026.

**One line:** lead any real country from **1 January 2025** in a real-time-with-pause grand strategy game
where running the country (economy, budget, politics, diplomacy) matters as much as war.

**Originality rule:** same genre and mechanics as other grand strategy games are fine. We never copy
another game's name, art, UI look, music, text or content (e.g. Hearts of Iron IV). Our look: deep navy
map, muted atlas colours, gold accent, clean modern panels.

**Number rules for this document**
- All numbers are **first-pass game values** to be balanced with play-testing, not real-world facts.
  Anything that *is* a real-world fact and is not yet checked is marked **(to verify)** and belongs to
  the `data-researcher`.
- "pts" = percentage points. "% GDP" = per cent of the country's yearly GDP.
- **All money is in 2024 US dollars** (prices fixed at 2024). So GDP growth in the game is real growth,
  and inflation shows up as prices rising and old debt shrinking (see §3.3.6).
- Annual rates are applied monthly: an amount per year is divided by 12; a growth rate `g` per year
  becomes the factor `(1 + g)^(1/12)` per month.
- "Moves 1/N of the way each month" means `x ← x + (target − x) / N`. After N months about 63% of a
  change has happened, after 2N months about 86%. This is how every delay in the game works.

---

## 1. Pillars

1. **Run the country.** Budget, taxes, growth, approval and elections are a full game on their own.
   A player who never fights a war should still have a good game.
2. **War is real, never free.** War is a core pillar, but declaring it costs approval, money,
   relations and stability, and losing has consequences at home.
3. **The real world on 1 January 2025.** Real borders, real figures, real leaders, neutral tone.
   Anything uncertain is marked as such (e.g. leaders are "unverified" until checked).
4. **Easy to read, fast on a school laptop.** Every number can be explained in one tooltip. The map
   stays smooth on integrated graphics.
5. **Built in playable stages.** Each stage ends with something Nara can play and show.

**Neutral start rule (new in 0.2):** every country starts in balance with itself. Its starting growth,
inflation, unemployment and approval are its "normal". The game then judges **your changes**, not the
real government. This keeps the tone neutral and makes every country playable.

## 2. Core loop

Pause → look at the map and the monthly report → change budget, taxes, projects (later: laws,
diplomacy, armies) → unpause → watch the month unfold (events pop up and pause the game) → react.

---

## 3. Systems

### 3.1 Map & provinces (Stage 1: done)

- **2,476 provinces** in **200 countries**, made from 4,593 Natural Earth admin-1 units.
- Countries with many tiny units are merged into bigger provinces. Target per country:
  `target = round(0.8 × (√(area km² / 1000) + 2 × √(population in millions)))`.
  Example: Indonesia (1.9M km², 283M people) → 0.8 × (43.6 + 33.7) = 62 → keeps all 33 provinces.
  UK (243k km², 70M) → 0.8 × (15.6 + 16.7) = 26 → its 232 councils become 16 regions.
- Territories under 50,000 km² (e.g. Bermuda, Hong Kong) and countries under 2,000 km² (e.g. Singapore,
  Malta) are one province each.
- Each province has an **owner** and a **controller** (occupied provinces are drawn with stripes in the
  controller's colour). At start only Crimea and Sevastopol differ (owner Ukraine, controller Russia).
- Stage 2 province attributes: population and GDP (real data, §3.10), urban share, infrastructure 1–10
  (estimated), coastal yes/no (computed from the map: a province is coastal if part of its border is
  not shared with any other province), projects. Later: terrain (Stage 4), resources (Stage 6).

### 3.2 Time (Stage 1: done)

- One tick = one day. Day 0 = 1 January 2025. Pure integer calendar (leap years correct).
- Speeds: **1, 2, 4, 8, 16 days per real second** for speeds 1–5. At most 4 days are simulated per
  frame, so slow laptops slow down instead of freezing.
- Monthly systems run on the 1st of each month; yearly systems on 1 January. Daily: only project
  build progress (and later, armies).
- The game starts paused. Space = pause, keys 1–5 = speed.

**Monthly run order (Stage 2).** On the 1st of each month the game settles the month that just ended:

1. Apply queued player orders (taxes, budget lines, projects) — orders are applied inside `tick()`,
   so the same seed plus the same orders always gives the same game.
2. World: new oil price (§3.3.8).
3. For each country, in id order: revenue → spending (incl. projects) → deficit and debt → indicators
   (§3.9) → growth and provinces (§3.3.4, §3.10) → inflation → unemployment.
4. Politics: group approval → national approval → stability (§3.4).
5. Autopilot for computer-run countries, every 3 months (§3.12).
6. Monthly report for the player (§3.13).

Revenue and spending for a month use the GDP at the **start** of that month; growth is applied after.

### 3.3 Economy (Stage 2)

**State per country:** GDP `Y` (US$ per year, the sum of its provinces), population `P` (sum of
provinces), the three tax rates, the budget lines (§3.9), debt `D` (US$) and debt ratio
`B = D / Y × 100` (% GDP), inflation `π`, unemployment `u`, average interest rate on debt `i`.

Starting values come from the data files: GDP, population, growth, inflation, unemployment, IMF
government revenue `R₀` (% GDP), spending `S₀` (% GDP), debt `B₀`, plus the new Stage 2 data
(tax structure, tax rates, resource rents, interest, governance scores; see the data list in §3.14).

**Income groups** (game thresholds, close to the World Bank's groups) by GDP per person:
**low** under $1,150 · **lower-middle** $1,150–4,499 · **upper-middle** $4,500–13,999 · **high** $14,000+.
Many defaults below depend on the income group. Indonesia ($4,925 per person) is upper-middle.

**Missing data rules.** Revenue missing → tax revenue (World Bank) × 1.3, else the income-group default
(high 38%, upper-middle 27%, lower-middle 19%, low 15% of GDP). Spending missing →
`S₀ = R₀ − balance` with the deficit limited to 0…10% GDP (if the balance is also missing, deficit 3%).
GDP missing (e.g. North Korea): placeholder `GDP = population × $1,500`, labelled **"estimated – no
official data"** in game (not a real figure; the data-researcher may find a sourced estimate). If the
population is also missing (Vatican City), the economy is not simulated and the country is not
playable in Stage 2.

#### 3.3.1 Revenue: the three taxes

The player sets three **real headline rates**, shown exactly like real life (e.g. Indonesia VAT 11%):

| Tax | Slider range | "Avoidance limit" `T_max` | Revenue peaks at | Default start (if no data) H / UM / LM / L |
|---|---|---|---|---|
| Income tax (top rate) | 0–70% | 130 | 65% | 45 / 35 / 30 / 30 |
| Corporate tax | 0–50% | 70 | 35% | 24 / 25 / 27 / 30 |
| VAT / sales tax (standard rate) | 0–30% | 60 | 30% | 20 / 15 / 14 / 16 |

(H = high, UM = upper-middle, LM = lower-middle, L = low income. Real starting rates come from the
data-researcher; defaults are game estimates and are labelled "estimated".)

**Formula (Laffer-style curve).** For each tax:

`revenue per year = k × Y × (t / 100) × (1 − t / T_max) × base change × collection`

- `t` = the rate in % (e.g. 11), `T_max` also in % (e.g. 60). The bracket `(1 − t / T_max)` is the
  **avoidance factor**: the higher the rate, the more income is hidden, moved abroad or never earned.
  Revenue therefore rises with the rate, but more and more slowly, and falls after the peak (`T_max / 2`).
- `k` = the country's **tax base** (a share of GDP), calibrated once at the start so the formula gives
  exactly the real starting revenue: `k = starting revenue from this tax / (Y₀ × (t₀ / 100) × (1 − t₀ / T_max))`.
  If the starting rate is 0 (e.g. no income tax), default `k`: income 0.25, corporate 0.10, VAT 0.40
  (so a new 10% VAT would raise `0.40 × 0.10 × (1 − 10/60)` = 3.3% of GDP).
  Indonesia's VAT: `k = 4.6% ÷ (0.11 × 0.817)` = 0.51.
- `base change`: income tax × `(100 − u) / (100 − u₀)` (fewer jobs = fewer taxpayers); the others × 1.
- `collection = 1 + 0.5 × (efficiency − efficiency₀) + 0.002 × (stability − stability₀)`.
  Cleaner, more effective government collects more (efficiency §3.9.3, stability §3.4.4).

*Tooltip:* "VAT 12%: brings $5.72 bn a month. Each extra point brings less than the last; above 30%
revenue falls because people avoid the tax."

**What each tax does besides raising money** (one tooltip line each):

| Tax | Side effects |
|---|---|
| **Income tax** | Approval: workers −0.8, youth −0.5, business −0.4 per point raised (§3.4). |
| **Corporate tax** | Growth: `−0.05 pts × (t − t₀)`, arriving over 12 months (moves 1/12 of the way each month). Cutting 22% → 17% gives +0.25 pts growth a year later. Business approval −1.2 per point. |
| **VAT / sales** | Prices: each point raised adds a one-off **+0.6 pts to inflation** (as a price shock, §3.3.5). Hits poorer groups: workers, farmers and retirees −1.0 per point, youth −0.8. Includes excise duties (tobacco, fuel tax), which move with the VAT rate in this game. |

#### 3.3.2 Revenue: automatic income (read-only in the Taxes panel)

| Source | Monthly amount | Moves with |
|---|---|---|
| **Tariffs** (trade taxes) | `R_tar₀ × Y / Y₀` | GDP (trade policy comes in Stage 5–6) |
| **Social contributions** | `R_soc₀ × Y / Y₀ × (100 − u) / (100 − u₀)` | GDP and jobs |
| **Resource revenue** (oil, gas, minerals) | `R_res₀ × (0.4 + 0.6 × oil / oil₀)`; with resources on (Stage 6 step 3): `R_res₀ × Σ w_r × (sold_r / sold_r0) × (0.4 + 0.6 × p_r / p_r0)` over oil, gas, coal, iron ore and minerals (`w_r` = start value share) | real volumes sold and each resource's world price (§3.17) |
| **State companies and other** (dividends, fees) | `R_soe₀ × Y / Y₀` | GDP |

**Starting split of revenue** (`R₀` = total starting revenue from the data):
1. Income taxes (personal + corporate) = data share × `R₀` (World Bank "taxes on income, profits and
   capital gains, % of revenue"). Personal part: high 70%, upper-middle 40%, lower-middle 35%, low 35%
   (game estimate); the rest is corporate.
2. VAT/sales = data share "taxes on goods and services" × `R₀`.
3. Tariffs = data share "taxes on international trade" × `R₀`.
4. Social contributions = data share "social contributions" × `R₀`.
5. Resource revenue = `0.35 × natural-resource rents (% GDP) × Y₀` (game rule: the state keeps about a
   third of resource rents).
6. If 1–5 add up to more than 95% of `R₀`, scale them all down to 95%.
7. **State companies and other = whatever is left**, so the total always equals the real `R₀`.

Default shares when a figure is missing (% of revenue): income taxes H 36 / UM 25 / LM 22 / L 18;
goods and services 28 / 35 / 38 / 38; trade 1 / 3 / 8 / 15; social contributions 25 / 12 / 5 / 2.

#### 3.3.3 Spending, deficit and debt

- **Spending** = all budget lines (§3.9) + project costs not covered by their line (§3.10.4) + debt interest.
  Each discretionary line is a share of GDP: `money per month = share / 100 × Y / 12`.
- **Deficit** this month = spending − revenue (negative = surplus). Shown as $ and as % GDP
  (`deficit × 12 / Y × 100`).
- **Starting budget:** total spending = the real `S₀`. Interest = `D₀ × i₀`. Everything else
  (`S₀ − interest`) is split over the ministries by the rules in §3.9.2. So the starting deficit always
  equals the real one.

**Interest rate.**
- Starting average rate `i₀` = real interest payments / debt, from the data (World Bank "interest payments,
  % of revenue"). Default if missing: high 2.5%, upper-middle 5.0%, lower-middle 6.0%, low 3.0% (cheap
  aid loans), limited so interest is at most 30% of revenue.
- Rate on **new** borrowing:
  `i_new = i₀ + 0.04 × max(0, B − B₀ − 10) + 0.4 × (π_c − π_c₀)`, at least 0.5%,
  where `π_c = min(π, 20)`.
  In words: lenders are used to your starting debt. Debt more than 10 pts above it costs +0.04 pts per
  point; inflation above its start costs +0.4 pts per point (and falling inflation lowers rates).
- Only part of the debt is re-borrowed each month, so the average rate moves slowly:
  `i ← i + (i_new − i) / 36` (most of a change shows within 3 years).
- Interest this month = `D × i / 100 / 12`.

**Debt.** `D ← D / (1 + π_c / 100)^(1/12) + deficit`.
Because money is in 2024 dollars, inflation makes old debt worth less ("inflation shrinks debt").
Above 20% inflation this stops growing, because lenders protect themselves with dollar or indexed loans.

*Rule of thumb for the tooltip:* the debt ratio stays flat when `deficit ≈ debt ratio × (growth + inflation)`.
Example: 40% debt and 5% growth + 3% inflation → a 3.2% deficit keeps the ratio flat.

#### 3.3.4 GDP growth

National growth this month (annual %, before province effects):

`g = g_trend + g_cycle + g_demand + g_corp + g_services + g_stability + g_war`, limited to −15…+12.

| Term | Rule | Normal size |
|---|---|---|
| `g_trend` | Starts at the real 2024 growth **limited to −2.5…+7** (one-off booms and busts don't repeat), minus `g_war` (so the total starts at the real figure). Moves 10% a year towards potential: `g_trend ← g_trend + (g_pot − g_trend) × 0.1 / 12`, with `g_pot = 1.5 + 4 × (1 − min(1, GDP per person / 50,000))`. | 1–7 |
| `g_cycle` | Business cycle: `g_cycle ← 0.9 × g_cycle + random(−0.3, +0.3)` (seeded). | usually within ±1 |
| `g_demand` | Spending boost or squeeze: `0.3 × (d − d̄₁₂)`, where `d` = this month's deficit (% GDP) and `d̄₁₂` = average of the previous 12 months. Limited to ±1.5. Fades within a year. | ±0.5 |
| `g_corp` | Corporate tax effect (§3.3.1). | ±0.3 |
| `g_services` | Better public services, vs their start (§3.9): `0.02 × Δeducation + 0.02 × Δinfrastructure + 0.02 × Δenergy security + 0.01 × Δhealth + 0.01 × Δclean government + 0.01 × Δpublic order`, limited to ±1.5. | ±0.5 |
| `g_stability` | `0.04 × (stability − stability₀)`, limited to −2.0…+0.5. | ±0.5 |
| `g_war` | Per active war (§3.11): own soil −2.0, civil war −3.0, abroad −0.5; total at most −4. | 0 |

**Provinces add up to the nation.** Each province grows at `g + m_p` (its local modifier, §3.10.1)
and gets any project gains. **National GDP is always the sum of province GDPs.** The growth shown in
the game is the real result: `g_actual = ((Y_new / Y_old)^12 − 1) × 100`; its tooltip lists the terms
above plus "Provinces and projects".

#### 3.3.5 Inflation

Inflation has a slow part (**core**) and a fast part (**price shocks**): `π = π_core + π_shock`,
limited to −5…+300.

- **Central bank goal** `π_goal_cb`: high income 2%, upper-middle 3%, lower-middle 4%, low 5%;
  +3 pts for a country with a war on its own soil.
- **Anchor** (what people expect): starts at the real inflation; `π_anchor ← π_anchor + 0.02 ×
  (π_goal_cb − π_anchor)` (about a fifth of the gap closes each year).
- **Core:** `π_core ← π_core + (π_target − π_core) / 6`, where
  `π_target = π_anchor + 0.3 × gap + 0.25 × (d − d₀)`.
  `gap = g − g_trend − g_war` (how much faster than normal the economy is running);
  `d − d₀` = deficit now vs at the start (lasting extra borrowing pushes prices up).
- **Price shocks:** `π_shock ← 0.85 × π_shock + new shocks`. New shocks this month:
  - VAT: `+0.6 × (change in VAT rate)`.
  - Fuel: `+8 × (q_new / q_old − 1)`, where `q = (1 − s) × oil / oil₀` is the pump price index and `s`
    the fuel subsidy share (§3.9.5). Oil up 10% with no subsidy → +0.8 pts.
  Shocks fade by 15% a month (mostly gone within a year).

*Tooltip:* "Inflation 3.9% = core 2.2% + price shocks 1.7% (VAT rise +0.6, fuel price rise +1.1)."

#### 3.3.6 Unemployment

- **Natural rate** `u*`: starts at the real unemployment rate. Vocational training lowers it:
  `u*_target = u₀ − 1.0 × ln(X_voc / X_voc₀)` (doubling vocational training cuts it by ~0.7 pts), moving
  1/18 of the way each month. (`X` = effective spending, §3.9.3.)
- `u_target = u* − 0.4 × gap` (economy running hot → fewer jobless).
- `u ← u + (u_target − u) / 6`, limited to 1…40%.

#### 3.3.7 Population and ageing

- Population grows at the country's real population growth rate (data), kept constant in Stage 2.
  Provinces: national rate + `0.5 × (urban share − national urban share)` pts (people move to cities),
  balanced so provinces always add up to the national total.
- **Share of people aged 65+** (`old`): starts from data (default H 18%, UM 10%, LM 6%, L 3% of the
  population) and rises each year by H 0.30, UM 0.35, LM 0.15, L 0.05 pts (game estimates; replace
  with UN projections if the data-researcher finds a usable source). This drives pension costs (§3.9.5).

#### 3.3.8 Oil price (one world price)

- Starts at **$75 per barrel** (Brent around 1 Jan 2025, **to verify**).
- Each month: `ln(oil) ← ln(oil) + 0.05 × (ln 75 − ln(oil)) + random(−0.08, +0.08)`, limited to $30–160.
  It wanders randomly but is pulled back towards $75. Uses the seeded RNG at a fixed step of the
  month (step 2), so games stay repeatable.
- Oil moves: resource revenue (§3.3.2), fuel subsidy cost (§3.9.5) and inflation (§3.3.5).
- Stage 3 events can add oil shocks (e.g. a supply crisis).
- **Stage 6 step 3:** with resources on, the walk above is kept as the oil price's own random part and the oil
  price = walk × the oil index from world supply and demand (§3.17), so wars, sanctions, blockades and export bans
  that remove oil from the market raise it for everyone.

### 3.4 Domestic politics: approval by groups and stability (Stage 2; elections etc. Stage 3)

#### 3.4.1 The six groups

Every adult belongs to **one** group: the one they mostly identify with. Sizes are shares of adults
(people aged 15+), worked out at the start and once a year:

| Group | Size rule | Default when data is missing |
|---|---|---|
| **Retirees** | people 65+ ÷ adults | from `old` (§3.3.7) ÷ adult share (H 84%, UM 77%, LM 68%, L 58%) |
| **Youth** (15–29) | game default | H 20%, UM 25%, LM 32%, L 38% of adults |
| **Farmers** | `W × farm jobs share` (World Bank "employment in agriculture") | H 3%, UM 15%, LM 35%, L 55% |
| **Business** | `W × 8%` (owners, managers, self-employed professionals) | — |
| **Military & security** | `min(5%, 3 × armed forces ÷ adults)` (soldiers, police, their families) | — |
| **Workers** | everyone left: `W − farmers − business − military` | — |

`W = 1 − retirees − youth` (adults aged 30–64).

**Voice** (how much each group's mood counts in the national score):

| | Workers | Business | Farmers | Youth | Retirees | Military |
|---|---|---|---|---|---|---|
| Democracies (approval) | 1.0 | 2.0 | 1.0 | 0.8 | 1.3 | 1.0 |
| Non-democracies (support → stability) | 0.5 | 3.0 | 0.4 | 0.8 | 0.3 | 15.0 |

Group weight = size × voice, then scaled so all weights add up to 100%.

#### 3.4.2 Group approval

Each group has an approval 0–100 that **starts at 50** (neutral start rule) and moves a quarter of the way
to its target each month: `A_g ← A_g + (T_g − A_g) / 4`.

`T_g = 50 + Σ (weight × factor)`, limited to 5…95.

**"Good news counts half."** For taxes, budget lines, inflation and unemployment, any *positive*
contribution is halved. People feel a loss about twice as strongly as an equal gain. Growth and
indicators count the same both ways.

**Factors and weights** (approval points per unit; all factors are changes **since the start**):

| Factor (unit) | Workers | Business | Farmers | Youth | Retirees | Military |
|---|---|---|---|---|---|---|
| Growth (per pt vs start) | +2.0 | +3.0 | +1.0 | +2.0 | +0.5 | +1.0 |
| Inflation (per pt above start) | −1.5 | −0.7 | −1.0 | −1.0 | −2.0 | −1.0 |
| Unemployment (per pt above start) | −2.0 | −0.3 | −0.5 | −3.0 | −0.3 | −0.5 |
| Income tax (per pt) | −0.8 | −0.4 | −0.2 | −0.5 | −0.2 | −0.3 |
| Corporate tax (per pt) | +0.1 | −1.2 | 0 | +0.1 | 0 | 0 |
| VAT / sales (per pt) | −1.0 | −0.4 | −1.0 | −0.8 | −1.0 | −0.3 |
| Health (per 10 indicator pts) | +1.5 | +0.5 | +1.0 | +0.5 | +3.0 | +0.5 |
| Education (per 10) | +1.0 | +1.0 | +0.5 | +3.0 | +0.3 | +0.3 |
| Infrastructure (per 10) | +1.0 | +2.0 | +1.5 | +1.0 | +0.5 | +0.5 |
| Energy security (per 10) | +1.0 | +2.0 | +0.5 | +0.5 | +0.5 | +0.5 |
| Food security (per 10) | +1.5 | +0.2 | +2.0 | +0.5 | +1.0 | +0.5 |
| Public order (per 10) | +1.0 | +1.5 | +0.5 | +0.3 | +1.5 | +2.0 |
| Clean government (per 10) | +1.0 | +1.0 | +0.5 | +2.0 | +0.5 | +0.5 |
| Military readiness (per 10) | +0.2 | +0.2 | +0.2 | +0.1 | +0.3 | +3.0 |
| Budget lines they like | see below | | | | | |
| Projects opened (24 months) | see §3.10 catalogue | | | | | |

Inflation and unemployment improvements are capped: at most 10 pts below the start count.

**Budget lines (cuts hurt more than increases help).** Each budget line lists who likes it
(`likes`, in Appendix A). For each line:

`c = ln((x + 0.05 × x₀) / (ref + 0.05 × x₀))`, limited to −1.5…+1.0

- `x` = the line now (share of GDP; for entitlement lines the **setting**: pension level, fuel subsidy
  share, unemployment support level — so oil price swings don't count as "cuts").
- `ref` = what people are used to. It starts at `x₀` and follows `x` slowly: `ref ← ref + (x − ref) / 12`.
  So the anger about a cut (or joy about a raise) fades over about a year (was 18 months; see §3.4.7).
- Contribution to a group = `20 × like × c`; positive contributions are halved (good news counts half).
  A 10% cut to a line a group likes at 1.0 → `20 × ln(0.9)` = **−2.1**; a 10% raise → **+0.95**.
- Each group's total from budget lines is limited to ±12 (was ±20; see §3.4.7).

Approval effects of starting wars: none in Stage 2 (wars only affect the economy until Stage 4).

#### 3.4.3 National approval (democracies)

`Approval = Σ (group weight × group approval)`.

Normal play: approval moves 1–3 points a month and stays within about 35–65. A big unpopular
reform (e.g. cutting a much-liked subsidy by a third) costs 4–7 points over a few months, then
partly recovers as people get used to it.

#### 3.4.4 Stability

Stability 0–100 = how calm and secure the government's hold on the country is.

- **Start:** `stability₀ = 55 + 20 × PS`, limited to 10…95, where `PS` = the World Bank Worldwide
  Governance Indicators "political stability" score (−2.5…+2.5) from the data.
- **Democracies** (secondary score): `target = stability₀ + 0.5 × (approval − 50) + 0.3 × (public order − its start)`.
- **Non-democracies** (main score): first **support** = Σ (power weight × group approval), using the
  non-democracy voice row. Then
  `target = stability₀ + 0.6 × (support − 50) + 0.4 × (public order − start) + 0.2 × (military readiness − start) + 5 × ln(X_intel / X_intel₀)`
  (doubling intelligence spending adds ~3.5).
- Both move 1/6 of the way to the target each month.
- **Effects:** growth (`g_stability`, §3.3.4) and tax collection (§3.3.1). Warnings: below 30 "Unrest"
  (Stage 3 adds protest events), below 15 "Crisis" (Stage 3 adds government collapse/coups).

**Which countries are non-democracies?** A neutral rule based on the government type already in our
data: `absolute_monarchy`, `one_party`, `military`, `theocracy` and `transitional` use **stability** as
their main score (28 countries in the current data); all other types use **approval**. The game says
"Main score: stability (no national elections in this game's model)" — no other judgement.

#### 3.4.5 The "why" breakdown (every tooltip)

Every computed number is stored as a list of labelled terms that add up to it, e.g.
`[{label: "Start", value: 50}, {label: "Fuel subsidy cut", value: −6.6}, …]`. Tooltips show the terms,
biggest first, plus how fast the number moves. Example for workers' approval in the worked example (§3.15):

> **Workers: 47.5** (moving towards 40.2, a quarter of the way each month)
> Fuel subsidy cut −6.2 · Prices up 1.7 pts −2.5 · VAT +1 pt −1.0 · Growth slightly lower −0.1
> *Bad news counts double compared with good news. People get used to cuts within about a year.*

The monthly report (§3.13) uses the same terms to say **why** something changed.

#### 3.4.6 Later in Stage 3

- **Elections** (democracies): on a term schedule from data. Incumbent wins with chance
  `1 / (1 + e^(−(A − 48)/6))`. Losing changes the leader and party (new policy priorities).
- **Laws/policies**, each with a trade-off, e.g. conscription (manpower vs approval), trade openness
  (growth vs vulnerability), emergency powers (stability vs approval and relations).
- **Events**: JSON files with trigger, mean time to happen, text and 2–3 options with effects.
  Disasters, scandals, protests, crises. Real-world events after 1 Jan 2025 can be optional
  "historical" events (e.g. scheduled leader changes), off by default. Full rules: **`events.md`**;
  data: `game/data/events/*.json` (58 events). **Built: see §3.16.**

#### 3.4.7 Balance fix: autopilot approval (Dec 2026)

**Problem.** After 10 years with every country on autopilot, national approval ended between **21 and
66**. Oil exporters and countries closing big deficits fell below 35, which breaks target §3.14 #6.

**Why it happens (the maths).** The autopilot cuts a little every quarter, for years. Anger about a cut
is `20 × like × ln(x / ref)`, and `ref` lags behind `x`. If spending falls about 9% a year and `ref`
lags 18 months behind, then `x / ref ≈ 1 − 0.09 × 1.5 = 0.87`, so `c = ln(0.87) = −0.14` on every line.
A group that likes 6 "like-points" of lines gets `20 × 6 × (−0.14)` = **−17**, month after month,
because the cutting never stops long enough for people to get used to it. Oil exporters are hit
twice: they cut when oil is cheap, and raises in good years only count half (good news counts half).

**Fix, step 1 (numbers only, applied in `economy-rules.json`):**

| Setting | Was | Now | Effect |
|---|---|---|---|
| `refFollowMonths` | 18 | **12** | people get used to a cut in about a year |
| `budgetTotalCapPerGroup` | ±20 | **±12** | budget-line anger for one group can never pass −12 |

Worked example (same autopilot country as above): lag is now 12 months, so `x / ref ≈ 0.91`,
`c = ln(0.91) = −0.094`, and `20 × 6 × (−0.094)` = **−11.3** (below the new cap of 12). The group's
target rises by about 6 points; national approval rises by about the same, because most groups are
affected alike. A player who makes **one** big cut still feels the full hit at first (the first month is
unchanged; the Indonesia example in §3.15 gives exactly the same numbers), it just fades faster.

These two numbers do not touch the economy (growth, debt, revenue), so the growth and debt tests
cannot be affected; only approval and stability move.

**Fix, step 2 (needs a small code change; only if step 1 is not enough).** "People compare with what
they are used to" for *every* factor, not just budget lines: taxes, inflation, unemployment and growth
are measured against a `ref` that follows the current value over **36 months** (same rule as budget
lines). Tooltip: *"People compare with what they are used to. That slowly catches up (about 3 years)."*
Result: after a long calm stretch every group drifts back towards 50, while a sudden change still hits
fully. The first month is unchanged, so the §3.15 example still holds. Owner: Games CEO (TS code).

**Test wording.** Target §3.14 #6 should check each country's **main score**: approval for
democracies, stability for non-democracies (several oil exporters are non-democracies, whose approval
is shown but does not count). Countries that start with stability outside 35–65 (e.g. very stable or very
unstable places) are checked as "stays within 15 points of its start" instead.


### 3.5 Diplomacy (Stage 5)

- **Relations** −100…+100 between every pair. Start: shared military alliance +50, shared bloc +25,
  defence pact +60, otherwise 0 (rivalries added as data, sourced). Drift 1 pt/month to the base.
- **Alliances/blocs** from `game/data/blocs.json` (NATO, EU, CSTO, ASEAN, SCO, BRICS, GCC, AU, …).
  Military alliances and defence pacts can call members into wars.
- **Trade deals:** +0.2 pts growth each for both sides, max +1 pt.
- **Sanctions:** target loses `4 pts × (GDP of sanctioning countries / world GDP)` of growth;
  each sanctioner loses 0.1 pts.
- **War justification:** building a justification takes 90 days and needs a reason (claim, threat,
  ally request). Declaring war: −5 approval with justification, −20 without; −10 stability without;
  relations −30 with everyone and −40 with the target's allies. World tension rises.
- **UN-style votes** (Stage 6): yearly resolutions; voting against your friends costs relations.
- The **diplomacy** indicator (§3.9) built up in Stage 2 will speed up relation gains here.
- **Engine done (Stage 5 step 1, Dec 2026)** in `game/src/sim/diplomacy/`, start data `game/data/diplomacy.json`
  (rivalries, informal partners, sanctions in force on 1 Jan 2025). Added: relation "why" parts, rival border
  incidents, game-made defence pacts, trade deals/sanctions in growth and tariffs (vs the start), relation
  efforts, proposals answered with terms, and a **ceasefire** peace deal (lines frozen). Numbers and
  choices: status.md "Decisions to review" 28–44.
- **Screens done (Stage 5 step 2):** Diplomacy panel (R), country card with actions and "why" tooltips,
  Diplomacy map mode, warning before a war without justification, ceasefire in the peace dialog
  (`game/src/ui/diplomacy.ts`; decisions 45–51).

### 3.6 Military (Stage 4; navy and air Stage 6 step 2)

**Engine done (Stage 4 step 1, Dec 2026)** in `game/src/sim/military/`; numbers in `military/rules.ts`.
"(est.)" = Games CEO estimate, to be reviewed by game-designer.

- **Map:** `public/data/military-map.json` (built by `scripts/build-military-map.ts`, no internet):
  land neighbours from shared borders (5,810 links), **186 sea links** (coasts ≤ 60 km apart, e.g.
  Java–Sumatra 26 km, Java–Bali 6 km; plus the shortest crossings ≤ 350 km that join a country's own
  islands, e.g. Java–Kalimantan), the Kerch bridge as a land link, capital provinces. Terrain per
  province is **estimated** (no elevation data): urban (≥ 1,000 people/km²), marsh/mountain name lists,
  mountain countries, desert (15–35° latitude and < 15/km²), jungle (< 12°, < 120/km²), forest (≥ 50°,
  < 15/km²), hilly countries, else plains.
- **Manpower:** cap = population × share by the conscription law (Stage 3): volunteers 0.25%, selective
  1%, universal 2.5%. 25% of the cap is ready at the start; refills cap/60 a month. Reinforcing
  divisions and recruiting use it. (Total mobilisation 5% is not a law level yet.)
- **Divisions:** start = armed forces / 15,000 (≥ 5,000 soldiers → at least 1). Mix by income group
  (est.): high 50/20/15/15 % infantry/mechanised/armour/artillery, upper-middle 60/15/10/15,
  lower-middle 70/10/5/15, low 85/0/0/15; plus 1 special-forces division from 10 divisions. Placed:
  a third in the capital, the rest round-robin in border provinces (largest GDP first).

| Unit | Attack | Defence | Org | Equipment need | Cost units/month | km/day | Soldiers | Recruit months |
|---|---|---|---|---|---|---|---|---|
| Infantry | 10 | 14 | 60 | 1.0 | 1.0 | 15 | 10,000 | 3 |
| Mechanised | 14 | 16 | 60 | 1.6 | 1.8 | 25 | 10,000 | 5 |
| Armour | 22 | 12 | 50 | 2.5 | 3.0 | 22 | 10,000 | 6 |
| Artillery | 18 | 8 | 40 | 1.8 | 1.5 | 12 | 10,000 | 4 |
| Special forces | 14 | 12 | 80 | 1.4 | 2.5 | 18 | 5,000 | 6 |

- **Money:** one cost unit's price is set so the starting army costs exactly the starting Army +
  Procurement lines (no defence data: 0.5% GDP). Funding = (Army + Procurement money) / upkeep.
  Equipment moves 1/3 a month towards `readiness/100 × min(1.2, funding)`. Recruiting costs 6 months
  of upkeep, paid in instalments from the Procurement line (like project payments), plus manpower.
- **Quality (est.):** `1 + 0.25 × log10(defence spending per soldier / $50,000)`, 0.6–1.5
  (Ukraine 1.16, Russia 1.08, USA 1.29, Indonesia 0.89).
- **Organisation:** max = unit org × (0.5 + readiness/200); +3/day × supply out of battle.
- **Movement:** along the graph; days = distance between province centres / (speed × terrain speed);
  sea links at half speed. Only through own/allied-held land; entering an enemy province = attack.
- **Daily combat:** attack power = attack × strength × equipment × supply × org/max org × quality ×
  (1 + terrain) × (sea crossing 0.5); defence power = defence × … × dig-in (+25% after 5 days) ×
  (1 + 0.15 × fort level). Random 0.9–1.1 per side per day. Each enemy unit loses 0.5 org and 0.15%
  strength per point of damage per unit of strength it faces. Org 0 → retreat to a safe neighbour
  (none → destroyed). Terrain (attacker): plains 0, desert −10%, hills −25%, forest/jungle −30%,
  marsh −40%, urban −40%, mountains −50%; naval crossing −50% (river crossings: no river data yet).
  Front attrition (est.): units facing enemies next door lose 0.1% strength a day.
- **Supply:** from the capital through own/allied land; each step × `1 − 0.02 × km/100 × (11 − infra)/10`
  (sea × 0.8), enemy provinces next to it 70%, floor 20%. Stacking: a province feeds `2 + infra`
  divisions. Refreshed weekly for countries at war.
- **Casualties:** soldiers lost; approval of every group −`4,000 × losses/population` a month (max 3,
  fades over 6 months).
- **Occupation:** controller changes; the owner loses that province's tax (income, corporate, VAT,
  social) and the occupier gets 10% × 15% of its GDP × (1 − resistance). Measured against the start,
  so 1 Jan 2025 stays neutral. Resistance starts at 20, +3/month, −2 per garrison division; at 90 with
  no garrison the province goes back to its owner.
- **War declaration (§3.5):** justification takes 90 days and needs a reason (claim, threat, ally
  request). Declaring: approval −5 justified / −20 not; stability −10 not; relations −30 with everyone,
  −40 with the target's allies. Relations matrix: base (defence pact 60, military alliance 50, other
  bloc 25, else 0) + stored changes drifting 1 pt/month back. Military alliances and defence pacts of
  the target (NATO, CSTO, AUKUS, AES, US_JPN …) join a defensive war (the player gets a call to arms).
- **Nuclear deterrence:** USA, Russia, China, UK, France, India, Pakistan, North Korea, Israel (Israel
  undeclared, widely reported; SIPRI/FAS lists): their capital province cannot be taken; world tension
  +10/month while one has > 30% of its GDP occupied.
- **War score:** `100 × (enemy GDP share I hold − my GDP share they hold) + 20 × (battles won − lost) /
  (battles + 5)`, −100…100. Starting wars count only changes since the start.
- **Peace:** white peace, take occupied provinces, reparations (2% of GDP a year for 5 years). An AI
  accepts a white peace if its score ≤ 25, a deal that costs it if −score ≥ 0.8 × value (provinces:
  their GDP share × 100; reparations 20), a deal it gains from always. An AI side leader below −40
  offers its occupied provinces (or reparations).
- **AI at war:** defend first (sends 50% of divisions to an abroad war, 90% when defending, 25% for
  allies; fronts weighted by enemy strength nearby), then attacks a neighbouring goal province when its
  power ≥ 1.5 × the dug-in defence; recruits infantry while funding stays ≥ 0.8 (war leaders and
  invaded countries only). AI countries **never declare** new wars in Stage 4.
- **Starting fronts (§3.11):** Russia–Ukraine: Russia holds Crimea, Sevastopol, Luhansk; Donetsk is
  contested (6 Russian divisions inside); forts level 3 on the front oblasts; Russia may attack only
  Luhansk, Donetsk, Zaporizhzhia, Kherson, Kharkiv (+ Crimea, Sevastopol); Ukraine only its own land;
  North Korea commits 2%. Israel–Hamas: Israel holds Gaza (resistance 60); Hamas is modelled as
  resistance, not divisions. Sudan and Myanmar stay economic only. Over 10 years (seeds 1–3) the
  Russia–Ukraine front moves inside the eastern and southern oblasts, about 15–25k casualties a month
  for Russia and 10–17k for Ukraine, and no war ends.

- **Navy and air (built in Stage 6 step 2, `game/src/sim/navair/`, numbers in `navair/rules.ts`, all est.):** 51 sea zones from the sea
  links and coasts; fleets (ship points from the Navy line) and air wings (aircraft points from the Air force line). Naval supremacy per zone
  (our side >= 60%); sea crossings, landings and sea supply are closed where the enemy has supremacy; blockades slow growth and tariffs;
  air share over a country gives land combat +/-15%; strikes cost enemy organisation; ground air defence and techs counter. See status.md
  decisions 66–73.

### 3.7 Research (Stage 6)

- Research points per month `RP = 30 × (effective research spending, $ billions per month)^0.4`
  (effective = after efficiency, §3.9.3). Stage 2 already calculates and **stores** RP each month.
  Example: USA ≈ 177 RP, Indonesia ≈ 20 RP (rough).
- Tech costs: tier 1 600 RP, tier 2 1,500, tier 3 3,000. Catch-up: −50% if countries with half of
  world GDP already have the tech.
- Branches: economy (automation, AI, renewables, biotech), military (drones, cyber, missile defence,
  hypersonics, electronic warfare), society (healthcare, education tech, e-government).
- **Built (Stage 6 step 1):** 62 techs in 6 branches in `game/data/research.json`; costs lowered to 120 / 300 / 650 /
  1,300 RP to fit the real RP numbers, smooth catch-up discount, one slot + queue, effects only for techs gained in the
  game (see status.md decisions 59–65).

### 3.8 AI nations (Stage 5)

- Stage 2 uses the simple **autopilot** in §3.12. The full AI replaces it in Stage 5.
- Each country has an `aiSeed` (already in the game state) → personality: aggression, caution,
  ideology weights.
- Threat score for each neighbour = their military power / ours × (1.5 if relations < 0, else 0.5).
- War only when: a justification exists, power ratio > 1.8, aggression check passes, and the target is
  not protected by a stronger alliance or nuclear deterrence.
- At war: assign divisions to fronts by threat; ask for peace when war score < −40.
- **Engine done (Stage 5 step 1):** personality (aggression from `aiSeed`), threat, quarterly defence/tax
  steering, alliance seeking, sanctions, trade deals, rare justified wars (plus: no nuclear-armed ally or
  protector partner, one AI war a year worldwide, truces), peace by war weariness (ceasefire) or a clear win.
  Dev report: `npx tsx scripts/diplo-report.ts <seed> <years>`.

### 3.9 Ministries and sub-budgets (Stage 2)

The budget has **13 ministries with 38 sub-lines**, plus **debt interest**, which is paid automatically.
The machine-readable version (with every weight) is Appendix A (`game/data/ministries.json`).

**Two kinds of line:**
- **Discretionary** (most lines): the slider is the line's share of GDP. Range 0 … `max(3 × start, start + 1)` % GDP.
- **Entitlement** (pensions, unemployment support, fuel subsidies): the slider is a **policy setting**;
  the cost follows the world (ageing, jobless numbers, oil price). See §3.9.5.

Lines marked **capital** pay for regional projects (§3.10.4).

#### 3.9.1 The list

| Ministry (`id`) | Sub-line `id` | Name | Type | What it pays for | Feeds (§3.9.3) |
|---|---|---|---|---|---|
| **Defence** (`defence`) | `def_army` | Army | disc. | soldiers, training, bases | military readiness |
| | `def_navy` | Navy | disc. | ships, sailors, naval bases (0 for landlocked countries) | military readiness |
| | `def_air` | Air force | disc. | aircraft, pilots, air defence | military readiness |
| | `def_procurement` | Equipment and procurement | disc., capital | buying weapons and vehicles | military readiness |
| **Health** (`health`) | `health_hospitals` | Hospitals | disc., capital | running and building hospitals | health |
| | `health_public` | Public health | disc. | vaccines, clinics, disease prevention | health (strong) |
| | `health_insurance` | Health insurance | disc. | state health insurance and fee support | health |
| **Education** (`education`) | `edu_schools` | Schools | disc. | primary and secondary schools, teachers | education |
| | `edu_universities` | Universities | disc., capital | public universities | education, research |
| | `edu_vocational` | Vocational training | disc. | job skills, apprenticeships | education, lower natural unemployment |
| **Social protection** (`social`) | `soc_pensions` | Pensions | **entitlement** | state pensions | (direct approval) |
| | `soc_cash` | Cash transfers | disc. | payments to poor households | food security |
| | `soc_unemployment` | Unemployment support | **entitlement** | benefits for jobless people | (direct approval) |
| | `soc_family` | Family and child support | disc. | child benefits, parental support | health (small) |
| **Infrastructure and transport** (`infrastructure`) | `inf_roads` | Roads | disc., capital | roads, bridges, toll roads | infrastructure |
| | `inf_rail` | Rail | disc., capital | railways, urban transit | infrastructure |
| | `inf_ports` | Ports and airports | disc., capital | seaports, airports | infrastructure |
| | `inf_digital` | Digital | disc., capital | internet backbone, e-government | infrastructure, education (small) |
| **Energy and environment** (`energy`) | `en_grid` | Power grid | disc., capital | power lines, conventional power plants | energy security |
| | `en_renewables` | Renewables | disc., capital | solar, wind, hydro | energy security |
| | `en_fuel_subsidy` | Fuel subsidies | **entitlement** | keeping fuel prices below market | (prices + direct approval) |
| | `en_environment` | Environmental protection | disc. | clean air and water, forests | health (small) |
| **Science and technology** (`science`) | `sci_research` | Research grants | disc. | university and lab research | research points |
| | `sci_tech` | Technology and industry programmes | disc., capital | industrial policy, tech parks | research points |
| | `sci_space` | Space | disc. | space agency, satellites | research points, diplomacy (small) |
| **Police and justice** (`justice`) | `jus_police` | Police | disc. | police forces | public order |
| | `jus_courts` | Courts and prisons | disc. | judges, prosecutors, prisons | public order, clean government |
| | `jus_anticorruption` | Anti-corruption | disc. | anti-corruption agency, audits | clean government (strong) |
| **Agriculture and food** (`agriculture`) | `agr_farm` | Farm support | disc., capital | seeds, fertiliser, irrigation, farm credit | food security |
| | `agr_food` | Food subsidies | disc. | cheaper staple foods | food security |
| **Housing** (`housing`) | `hou_public` | Public housing | disc., capital | affordable homes | (direct approval) |
| | `hou_water` | Water and sanitation | disc. | clean water, sewers | health |
| **Foreign affairs and aid** (`foreign`) | `for_diplomacy` | Diplomatic service | disc. | embassies, diplomats | diplomacy |
| | `for_aid` | Foreign aid | disc. | aid to other countries | diplomacy |
| **Intelligence and cyber** (`intelligence`) | `int_intel` | Intelligence | disc. | intelligence services | public order, stability (non-democracies) |
| | `int_cyber` | Cyber defence | disc. | protecting networks | military readiness |
| **Administration and regions** (`administration`) | `adm_civil` | Civil service | disc., capital | ministries, tax office, culture, everything else | clean government |
| | `adm_regional` | Regional transfers | disc. | money for provincial and local governments | infrastructure, education, health; catch-up growth of poorer provinces (§3.10.1) |
| **Debt interest** (`debt_interest`) | — | Debt interest | automatic | interest on government debt (§3.3.3) | — |

#### 3.9.2 Starting split

Total for ministries = `S₀ − interest` (§3.3.3). It is split in this order:

1. **Real figures first** (from the data files, each labelled with year and source):
   - Defence = military spending % GDP (SIPRI via World Bank); split army / navy / air / procurement by
     the income-group proportions below (landlocked: navy → army).
   - Health = government health spending % GDP (World Bank); split by the proportions below.
   - Education = government education spending % GDP (World Bank).
   - Science = **30%** of total R&D spending % GDP (World Bank figure includes business R&D; the 30% public
     share is a game estimate).
   - Fuel subsidies = explicit fuel/energy subsidies (IMF, if the licence allows; otherwise an estimate
     labelled "estimated").
   - Any other line where the data-researcher finds a sourced country figure.
2. **Everything else** = what is left, split between the unknown lines in proportion to the
   income-group defaults (table below), labelled **"estimated"** in the budget panel.
3. **Safety rule:** if the real figures add up to more than 80% of the total (data from different years
   can clash), scale them down so at least 20% is left for the other lines.

**Income-group defaults** (% of ministry spending; each column adds up to 100):

| Line | High | Upper-mid | Lower-mid | Low |
|---|---|---|---|---|
| def_army / navy / air / procurement | 2.0 / 0.8 / 1.0 / 1.2 | 2.5 / 1.0 / 1.2 / 1.3 | 3.5 / 1.0 / 1.5 / 2.0 | 5.0 / 0.5 / 1.0 / 1.5 |
| health_hospitals / public / insurance | 7.0 / 2.0 / 8.0 | 5.0 / 2.0 / 4.0 | 4.0 / 2.5 / 1.5 | 4.0 / 3.5 / 0.5 |
| edu_schools / universities / vocational | 7.5 / 2.5 / 1.0 | 10.0 / 3.0 / 1.5 | 11.0 / 2.5 / 1.5 | 12.5 / 2.0 / 1.0 |
| soc_pensions / cash / unemployment / family | 20.0 / 3.0 / 2.0 / 4.0 | 14.0 / 3.5 / 1.0 / 2.5 | 7.0 / 4.0 / 0.3 / 1.7 | 4.0 / 3.5 / 0.1 / 1.4 |
| inf_roads / rail / ports / digital | 2.5 / 1.5 / 0.6 / 0.6 | 5.0 / 2.0 / 1.2 / 0.8 | 6.5 / 2.0 / 1.5 / 0.8 | 8.0 / 1.0 / 1.2 / 0.5 |
| en_grid / renewables / fuel_subsidy / environment | 0.6 / 0.8 / 0.3 / 1.5 | 1.2 / 0.8 / 2.5 / 1.0 | 2.0 / 0.7 / 3.5 / 0.6 | 2.5 / 0.8 / 2.0 / 0.4 |
| sci_research / tech / space | 1.2 / 0.6 / 0.2 | 0.8 / 0.6 / 0.1 | 0.5 / 0.4 / 0.1 | 0.3 / 0.2 / 0.0 |
| jus_police / courts / anticorruption | 2.6 / 1.4 / 0.2 | 3.5 / 1.5 / 0.3 | 4.0 / 1.5 / 0.3 | 4.5 / 1.5 / 0.3 |
| agr_farm / food | 1.0 / 0.3 | 2.0 / 1.0 | 3.5 / 2.5 | 5.0 / 3.0 |
| hou_public / water | 1.2 / 0.6 | 1.5 / 1.0 | 1.2 / 1.4 | 0.8 / 2.0 |
| for_diplomacy / aid | 0.6 / 0.7 | 0.5 / 0.2 | 0.6 / 0.1 | 0.8 / 0.0 |
| int_intel / cyber | 0.5 / 0.3 | 0.6 / 0.3 | 0.7 / 0.2 | 0.8 / 0.1 |
| adm_civil / regional | 11.0 / 7.2 | 11.0 / 8.1 | 12.4 / 9.0 | 14.0 / 9.8 |

These are **game estimates** of typical budgets, not real figures.

#### 3.9.3 Indicators: what the money buys

Ten things the budget improves. Each is 0–100 (except research points).

| Indicator (`id`) | Start value | Points per doubling* | Delay (moves 1/N per month) | Used in Stage 2 for |
|---|---|---|---|---|
| Health (`health`) | `(life expectancy − 45) × 2.5`, limited 5…95 (default 50) | 10 (c = 15) | N = 12 | approval, growth |
| Education (`education`) | `20 + 15 × ln(GDP per person / 1000)`, limited 10…90 (estimated) | 10 (c = 15) | 18 | approval, growth |
| Infrastructure (`infrastructure`) | 10 × GDP-weighted average of province infrastructure (1–10) | 8 (c = 12) | 12 (via provinces, §3.10.1) | approval, growth, provinces |
| Energy security (`energy_security`) | `35 + 35 × min(1, GDP per person / 30,000)` + 10 if resource rents ≥ 5% GDP (estimated) | 10 (c = 15) | 9 | approval, growth |
| Food security (`food_security`) | `90 − poverty rate` (% at the World Bank extreme-poverty line), limited 20…95; default H 90, UM 80, LM 65, L 50 | 10 (c = 15) | 6 | approval |
| Public order (`public_order`) | `50 + 20 × PS` (WGI political stability), limited 5…95 | 10 (c = 15) | 6 | approval, stability, growth |
| Clean government (`clean_government`) | `50 + 20 × CC` (WGI control of corruption), limited 5…95 | 8 (c = 12) | 12 | approval, **efficiency**, growth |
| Military readiness (`military_readiness`) | 50 | 14 (c = 20) | 9 | military group, stability; Stage 4 armies |
| Diplomacy (`diplomacy`) | 50 | 14 (c = 20) | 6 | stored for Stage 5 |
| Research points (`research`) | — | RP per month (§3.7) | none | stored for Stage 6 |

\*Points gained by **doubling** effective spending (`c × ln 2`); halving it loses about the same.

**Effective spending** for indicator `k`:
`X_k = efficiency × Σ (line weight × line money left for general use) / population` (US$ per person per
year). The weights are in Appendix A (`feeds`). "Left for general use" = the line's money minus what it
pays this month for projects (§3.10.4). If `X_k₀` is tiny, it is raised to `0.001 × GDP per person × efficiency₀`.

**Target (diminishing returns):**
`T_k = I_k₀ + c_k × ln((X_k + 0.05 × X_k₀) / (1.05 × X_k₀)) + project bonuses`, limited to 0…100.
The logarithm means each extra dollar helps a little less than the last: doubling adds ~0.69 × c,
doubling again adds the same again, but costs twice as much. The small `0.05` stops it going to
minus infinity if a line is cut to zero (cutting everything costs about 2.4 × c points).

**Delay:** `I_k ← I_k + (T_k − I_k) / N_k`. Effects show within months and are mostly there in 6–18
months — "a bit faster than reality".

Because `X` is per person in fixed dollars, a country whose GDP per person grows slowly improves its
services even with the same budget shares (10 years at +4% a year ≈ +6 points).

**Efficiency** (how much of each dollar really arrives):
`efficiency = 0.5 + 0.25 × (clean government + government effectiveness) / 100`, range 0.5…1.0.
Government effectiveness = `50 + 20 × GE` (WGI, fixed in Stage 2); clean government moves (above).
*Tooltip:* "Efficiency 0.76: about a quarter of new money is lost to waste and corruption. Fight
corruption to make every ministry work better."

#### 3.9.4 Changing a line

- Changes take effect from the next monthly update. The budget panel shows, next to each slider, the
  **projected effect**: "Health target +2.1 (most of it within ~12 months) · Retirees +1.2 now".
- **Cuts hurt approval more than increases help** (§3.4.2: good news counts half; anger fades over ~2 years).
- **Live totals** at the top: revenue, spending, deficit ($ per month and % GDP), and the debt ratio
  forecast for 12 months ahead if nothing changes.

#### 3.9.5 Entitlement lines

| Line | Player sets | Cost (% GDP) | Tooltip |
|---|---|---|---|
| **Pensions** `soc_pensions` | Pension level 50–150% of the start | `share₀ × level × old / old₀` | "Pensions grow as the population ages: the 65+ share rises from 10.0% to 10.35% this year, so pensions cost 3.5% more." |
| **Unemployment support** `soc_unemployment` | Benefit level 50–150% of the start | `share₀ × level × u / u₀` | "More jobless people → more cost, automatically." |
| **Fuel subsidies** `en_fuel_subsidy` | Subsidy share `s` = part of the fuel price the government pays, 0–60% | `F × s × oil / oil₀` | "You pay 25% of the fuel price. Oil is $78 (start $75), so this costs 0.83% of GDP." |

- **Fuel bill** `F` (what all fuel would cost at market price, % GDP) = `max(3.2, 2 × share₀)`;
  starting share `s₀ = share₀ / F`. Example: Indonesia-like fuel subsidies of 0.8% GDP → `F = 3.2`, `s₀ = 25%`.
  A country with no fuel subsidy starts at `s₀ = 0`.
- Changing `s` changes the pump price index `q = (1 − s) × oil / oil₀`, which creates a price shock
  (§3.3.5): cutting the subsidy from 25% to 18% raises pump prices ~9% and inflation by ~0.75 pts.
- The approval effect of entitlement lines uses the **setting** (level or `s`), not the cost.

#### 3.9.6 Debt interest

Automatic, cannot be cut, shown as the last line of the budget (§3.3.3). If interest goes above 25% of
revenue, the budget panel shows a red warning: "Interest is eating your budget."

### 3.10 Provinces and regional projects (Stage 2)

#### 3.10.1 Province economy

**Starting data** (data-researcher, real figures): population 2025 (GHSL, scaled to the World Bank
national total), GDP (province share from Kummu et al., applied to World Bank 2024 GDP; population
share where no match), urban share. **Infrastructure 1–10** is estimated; suggested rule if the
data-researcher has none: `infra = 1.2 × ln(GDP per person / 300) + 2 × urban share`, limited 1…10,
labelled "estimated".

**Province growth** each month = national growth `g` (§3.3.4) + local modifier `m_p` + project gains.

`m_raw = 0.15 × infra_p + 0.01 × urban %_p + catch-up_p`

- **Infrastructure:** +0.15 pts per level.
- **Cities:** +0.01 pts per point of urban share (cities attract business).
- **Catch-up:** `0.5 × max(0, 1 − GDP per person_p / national GDP per person) × transfer ratio`, at most +1.0,
  where transfer ratio = regional transfers now ÷ at start (limited 0…2). Poorer provinces catch up
  faster when you fund regional transfers.
- **Balance:** `m_p = m_raw − (GDP-weighted average of m_raw)`. These three only **move** growth between
  provinces; the national total stays the same. Only **projects** add new national growth.

*Province tooltip:* "Growth 5.6% = national 5.0 · infrastructure +0.3 · cities +0.1 · catch-up +0.2 ·
balance −0.3 · toll road +0.3 (opening, 14 months left)".

**Province infrastructure** (1–10) moves 1/12 of the way each month to:
`target_p = infra_p₀ + (T_infra − infrastructure₀) / 10 + project points − war damage`.
So the national infrastructure budget lifts every province evenly, and projects lift one province.
The national infrastructure indicator = 10 × GDP-weighted average of the provinces.

**Province population:** §3.3.7. Province and national totals always match (the coder rebalances
rounding each month).

#### 3.10.2 Project cost

`cost = base cost × price level × size factor × (1 + overrun)`

- **Price level** `PL = 0.3 + 0.7 × min(1, GDP per person / 40,000)`. Building is cheaper in poorer
  countries (labour, land). Indonesia: 0.3 + 0.7 × 0.123 = **0.386**. Rich countries: 1.0.
- **Size factor** `SF = √(province GDP / $50 bn)`, limited 0.3…3.0. A project fits the size of the province:
  bigger economies need bigger roads and plants.
- **Overrun:** drawn once when the project starts, `random(0, 0.4 × (1 − efficiency))` (seeded). Shown
  immediately: "Expected overrun +6% (efficiency 0.76)". Cleaner government → smaller overruns.
- Paid in equal monthly parts over the build time. Build progress moves daily (progress bar).

#### 3.10.3 Effects when a project opens

1. **GDP gain** (province): `gain ($ per year) = cost × yield × gap × repeat` (cost without the
   overrun — overruns are waste)
   - `gap = 1.3 − infra_p / 10`, limited 0.4…1.2 (projects help most where infrastructure is poor).
   - `repeat = 0.5 ^ (number of finished projects of the same type in this province)`.
   - The gain arrives over **24 months**: each month the province GDP is multiplied by
     `1 + (gain ÷ province GDP at opening) / 24`. After that it is part of the province's normal GDP.
   - Yields are **more generous than real life** so effects are visible within a few years
     (a toll road "earns back" its cost in GDP terms in ~2–3 years, but in tax revenue only in ~15).
2. **Infrastructure points** for the province (instant, × repeat, max 10).
3. **National indicator bonus:** `points × cost / (0.1% of national GDP)`, × repeat, at most +4 per project.
   "+1 health for every 0.1% of GDP the hospital cost." Permanent while the project exists.
4. **Approval** for the listed groups, fading evenly to zero over 24 months (each group's total from
   projects is limited to +5).
5. **Upkeep** every year (% of the cost), paid monthly from the same budget line.

#### 3.10.4 Who pays (budget link)

Each project type is paid from one **capital** line of its ministry (Appendix B, `paidFrom`). Every month:
- Project payments (build instalments + upkeep) are taken from that line first.
- If they are bigger than the line's money, the extra is **borrowed**: it is added to spending as
  "Projects beyond budget" under that ministry (it raises the deficit).
- What is left (`max(0, line money − project payments)`) is "left for general use" and feeds the
  indicators (§3.9.3).

*Tooltip on the Roads line:* "Roads: $524 M a month. Toll road (West Java) takes $42 M; $482 M left for
general roads. Raise Roads if you want both."

#### 3.10.5 Rules and limits

- You can build only in provinces you **own and control** and that are not listed as war zones (§3.11).
- At most **3 projects under construction per province**, and nationally
  `capacity = 3 + 1 per $250 bn of GDP` (max 15). Indonesia: 3 + 5 = 8.
- **Cancel** at any time: money already spent is lost, no effects, no upkeep.
- The "Start project" picker lists every type; types that are not allowed are greyed out with the reason
  ("Needs a coastal province").

#### 3.10.6 Catalogue (16 projects)

Base cost in US$ bn at price level 1 and a $50 bn province. Upkeep in % of cost per year.

| `id` | Project | Paid from | Base cost | Months | Upkeep | Yield | Infra pts | Indicator bonus (per 0.1% GDP) | Approval on opening | Requirements |
|---|---|---|---|---|---|---|---|---|---|---|
| `toll_road` | Toll road | `inf_roads` | 2.0 | 36 | 2% | 0.60 | +1.0 | — | business +1, farmers +0.5 | — |
| `railway` | Railway | `inf_rail` | 3.0 | 48 | 3% | 0.50 | +1.0 | — | workers +1, business +0.5 | — |
| `port` | Seaport | `inf_ports` | 1.5 | 30 | 2% | 0.70 | +0.8 | — | business +1 | coastal province |
| `airport` | Airport | `inf_ports` | 1.2 | 30 | 3% | 0.45 | +0.5 | diplomacy +0.5 | business +0.5, youth +0.5 | one per province |
| `coal_plant` | Coal power plant | `en_grid` | 1.5 | 36 | 1% | 0.40 | +0.2 | energy security +1 | workers +0.5, youth −1 | — |
| `gas_plant` | Gas power plant | `en_grid` | 1.2 | 24 | 1% | 0.40 | +0.2 | energy security +1 | business +0.5 | — |
| `solar_farm` | Solar farm | `en_renewables` | 0.8 | 12 | 1% | 0.35 | — | energy security +1 | youth +1 | — |
| `hydro_plant` | Hydropower dam | `en_renewables` | 2.5 | 54 | 1% | 0.40 | +0.2 | energy security +1, food security +0.3 | farmers +0.5 | province area ≥ 10,000 km² (stand-in until terrain in Stage 4) |
| `nuclear_plant` | Nuclear power plant | `en_grid` | 8.0 | 72 | 2% | 0.35 | +0.2 | energy security +1 | business +1, youth −0.5 | national GDP ≥ $200 bn; stability ≥ 40; one under construction per country |
| `hospital` | Hospital | `health_hospitals` | 0.4 | 24 | 8% | 0.20 | — | health +1 | retirees +1.5, workers +0.5 | — |
| `university` | University | `edu_universities` | 0.6 | 36 | 8% | 0.30 | — | education +1; 30% of its upkeep counts as research spending | youth +1.5 | province population ≥ 200,000 |
| `fibre_internet` | Fibre internet network | `inf_digital` | 0.5 | 18 | 3% | 0.70 | +0.5 | education +0.5 | youth +1, business +0.5 | — |
| `housing_estate` | Public housing estate | `hou_public` | 0.8 | 24 | 2% | 0.20 | — | health +0.5 | youth +1.5, workers +1 | urban share ≥ 20% |
| `industrial_zone` | Industrial zone | `sci_tech` | 1.0 | 24 | 1% | 0.90 | +0.3 | natural unemployment −0.1 pts (all zones together max −0.5) | business +1, workers +0.5 | province infrastructure ≥ 3 |
| `irrigation_dam` | Dam and irrigation | `agr_farm` | 1.0 | 36 | 2% | 0.50 | +0.2 | food security +1 | farmers +2 | urban share < 80% |
| `new_capital` | New capital city | `adm_civil` | special | 96 | 1% | 0.40 | +2.0 | public order +0.3 | business +1, workers +0.5 | Indonesia only, East Kalimantan only, once |

**New capital city (Nusantara), Indonesia only.**
- Cost = **2.0% of Indonesia's GDP at the start** (game value; the real budget is **to verify**), no size
  factor, overrun rule as normal.
- **Starts already under construction** on 1 Jan 2025, because building began before the game starts.
  Starting progress: **to verify** by the data-researcher (placeholder 25%). The remaining cost is paid
  over the remaining months.
- On completion: the capital marker moves to Nusantara and the project's effects apply. (Stage 4: the
  capital matters for supply and war.)
- The player may slow it (Stage 3 law) or cancel it like any project.

### 3.11 Active wars at the start (Stage 2: economy only)

The four wars going on at the start (Russia–Ukraine, Israel–Hamas, Sudan, Myanmar) come from
`game/data/wars.json` (data-researcher: sides, start date, source). The simulation needs, for each
participant, its **kind**: `own_soil` (fighting on its territory), `civil` (civil war) or `abroad`.
Optional: a list of **war-zone provinces**. The same rules apply to every side; the game shows only
facts from the data file (name, sides, start date) and never judges a side.

| Effect (Stage 2) | Rule |
|---|---|
| Growth | `g_war`: own soil −2.0, civil −3.0, abroad −0.5 pts (max −4 in total). Already inside the starting growth (§3.3.4), so it does not cause a jump; it keeps war countries below their peacetime potential for as long as the war lasts. |
| Inflation | Central bank goal +3 pts for `own_soil` and `civil` (§3.3.5). |
| Budget | Autopilot never cuts defence lines of a country at war. If the player cuts a defence line during a war, the military group's reaction to that cut is doubled. |
| War zones | Province infrastructure −0.05 a month (down to at most 2 below its start); no projects can be built there. |
| Approval / stability | No direct effect in Stage 2 (wars only affect the economy until Stage 4). |
| Ending | Wars do not end in Stage 2. Peace talks arrive with Stage 4; optional historical events in Stage 3. |

Tooltip: "Active war (own soil): −2.0 pts growth, +3 pts inflation goal. Fighting comes in a later update."

### 3.12 Autopilot for computer-run countries (Stage 2)

Simple rules until the full AI arrives (Stage 5). Runs on 1 Jan, 1 Apr, 1 Jul and 1 Oct for every
country the player does not control.

1. `d3` = average deficit (% GDP) over the last 3 months.
2. **Deficit target:** if the starting deficit `d₀` is 3% or less, target = **3%**. If `d₀` is above 3%,
   the target glides down **1 pt a year**: `target = max(3, d₀ − years since start)` (no sudden austerity).
3. **Too high** (`d3 > target + 0.25`): close `G = min(d3 − target, 0.5)` pts of GDP this quarter:
   - two thirds by cutting all discretionary lines by the same percentage (never defence during a war;
     no line below 50% of its starting share);
   - one third by raising VAT (by at most 1 pt a quarter, up to 25%); if VAT is already 25%, income tax
     (up to 50%); otherwise everything comes from cuts.
4. **Comfortable** (`d3 < target − 1`): give back, at most 0.25 pts of GDP a quarter: first raise lines
   that are below their starting share back towards it, then lower VAT back towards its starting rate.
   Never above the starting budget. (Countries in surplus simply keep their starting budget.)
5. Never changes entitlement settings, corporate tax or starts projects. Indonesia's Nusantara project
   continues if Indonesia is computer-run.

The player can also switch **Autopilot** on for their own country (handy for "just watch" mode).

### 3.13 Monthly report

A popup on the 1st of each month (setting: "pause when the report opens", on by default). Contents:

1. **Header:** month, country, main score (approval or stability) with its change, plus six small bars
   for the groups.
2. **Key numbers** (value · change since last month · change over 12 months):
   GDP (US$) and growth (last 12 months), inflation, unemployment, deficit (% GDP), debt (% GDP),
   revenue and spending this month (US$), oil price.
3. **Top changes and why** (3–5 lines). Every number that changed is scored by
   `|change this month| ÷ its normal monthly change` (approval 1 pt, a group 2 pts, growth 0.3 pts,
   inflation 0.3 pts, unemployment 0.1 pts, deficit 0.5 pts, debt 0.5 pts, an indicator 1 pt).
   The 5 highest with score ≥ 1 are shown, each with the 2 breakdown terms (§3.4.5) that changed most:
   > **Workers' approval −2.5** — fuel subsidy cut (−6.2), prices rising (−2.5)
   > **Inflation +1.7 pts** — fuel price rise (+1.1), VAT rise (+0.6)
4. **Projects:** started, finished (with their effects), progress; any "projects beyond budget".
5. **Warnings** (red): deficit above 6% GDP · debt up more than 5 pts in 12 months · inflation above 10%
   (or 5 pts above its start) · main score below 35 · any group below 30 · interest above 25% of
   revenue · stability below 30.

### 3.14 Balance, sanity targets and data needed

**What a normal year looks like** (no big player changes):

| Number | Normal year | Extreme case (and what causes it) |
|---|---|---|
| Growth | rich 0.5–3%, emerging 3–7% | −4…+9% (deep austerity, war, big projects) |
| Inflation | 1–6%, moves < 0.5 pts a month | +3–5 pts within months (VAT +5 pts, subsidy removal, oil at $140) |
| Unemployment | ±0.5 pts a year | ±2 pts a year (sharp boom or bust) |
| Debt ratio | ±1–4 pts a year | +10 pts a year (deficit 12%+); −5 a year (surplus + inflation) |
| Approval | moves 1–3 pts a month, stays 35–65 | −10…−15 over a few months (big cuts + tax rises together) |
| Oil price | $60–95 | $30 or $160 (limits) |

Examples of big moves: cutting all spending by 5% GDP → growth −1.5 pts for about a year (demand effect),
approval −10 to −15; doubling every line on borrowed money → debt +10 pts a year, interest premium rising,
inflation +2–3 pts.

**Sanity targets — these become Vitest tests** (10 simulated years, every country on autopilot,
seeds 1, 2 and 3):

1. **Growth:** every country's calendar-year GDP growth stays within **−5% … +9%**.
2. **Debt:** every country that starts **below 90%** debt stays below **150%**, and its debt never rises
   more than **20 pts in one year**. (Ukraine starts just under 90% with a deficit near 17% — the autopilot
   glide of §3.12 must keep it inside these limits.)
3. **Sums add up** every month (to $1 or 1e-9 relative):
   revenue = the 7 sources; spending = all lines + projects beyond budget + interest;
   deficit = spending − revenue; new debt = old debt after inflation + deficit;
   national GDP = Σ province GDP; national population = Σ province population (±0.5%).
4. **No NaN or Infinity** anywhere in the game state (walk every number).
5. **Ranges:** inflation −5…300 (and below 25% for countries starting below 20%); unemployment 1…40;
   approval, stability, indicators 0…100; province infrastructure 1…10; oil $30…160.
6. **Neutral start:** each country's **main score** (approval for democracies, stability for non-democracies) stays within 35…65 after 10 years on autopilot; countries at war are skipped and countries starting outside 35…65 stay within 15 points of the start (see §3.4.7). Done in code Dec 2026 (step 2 applied; test allows ≤ 70 for now).
7. **Cause and effect:** Indonesia VAT 11 → 12% raises next month's VAT revenue by +3…+10%; income tax
   60 → 70% raises income-tax revenue by less than 2% (past the peak); a fuel subsidy cut lowers
   spending, raises inflation and lowers workers' approval; +50% health spending raises health within
   12 months; a finished toll road raises its province's infrastructure by 1.0 and its GDP above a
   no-project run within 24 months.
8. **Determinism:** same seed + same orders → identical state after 10 years.

**New data the formulas use** (data-researcher; each with year, source, licence; fallbacks listed in
the sections above): statutory tax rates (top income, corporate, standard VAT/sales); tax structure
(income/profits, goods and services, trade, social contributions as % of revenue); natural-resource
rents; interest payments (% of revenue); government health, education and R&D spending; life
expectancy; poverty rate; employment in agriculture; population 65+ and under 15; population growth;
WGI political stability, government effectiveness and control of corruption; fuel subsidies; oil price
on 1 Jan 2025; Nusantara construction progress; `wars.json` with each participant's kind and optional
war-zone provinces.

### 3.15 Worked example: Indonesia, January 2025

**Rough figures, for following the maths only.** GDP, revenue, spending, debt, growth, inflation and
unemployment are from our current data file; the tax rates, the revenue split, the ministry split,
interest and fuel subsidies are rough illustrative values — the real ones come from the data files.

**Start (1 Jan 2025):** GDP `Y` = $1,396 bn a year → **$116.4 bn a month**, so 1% of GDP = $1.164 bn a
month. Revenue 14.55% GDP, spending 16.84% GDP, debt 40.2% ($561.3 bn), growth 5.03%, inflation 2.18%,
unemployment 3.3%. Taxes: income 35%, corporate 22%, VAT 11%. Income group: upper-middle.
Fuel subsidies 0.8% GDP → fuel bill `F` = 3.2% GDP, subsidy share `s₀` = 25%.

**In January the player:** raises VAT 11% → 12%, cuts the fuel subsidy share 25% → 18%, and starts a toll
road in West Java. The month's oil price comes out at $78 (start $75), and the business cycle at +0.10.

#### Step 1 — Revenue for January ($ bn)

| Source | Start (% GDP) | Rule | January |
|---|---|---|---|
| Income tax | 1.30 | unchanged | 1.513 |
| Corporate tax | 2.60 | unchanged | 3.025 |
| VAT / sales | 4.60 | × `12 × (1 − 12/60)` ÷ `11 × (1 − 11/60)` = 9.600 ÷ 8.983 = **1.0687** | **5.721** (+0.368) |
| Tariffs | 0.30 | unchanged | 0.349 |
| Social contributions | 1.30 | unchanged | 1.513 |
| Resource revenue | 1.50 | × `(0.4 + 0.6 × 78/75)` = 1.024 | 1.787 (+0.042) |
| State companies and other | 2.95 | unchanged (the leftover of 14.55%) | 3.433 |
| **Total** | **14.55** | | **17.341** |

Raising VAT by 1 pt (9% more rate) brings 6.9% more VAT — less than 9%, because of the avoidance factor.

#### Step 2 — Spending for January ($ bn)

| Ministry | % GDP | January |
|---|---|---|
| Defence | 0.86 | 1.001 |
| Health | 1.40 | 1.629 |
| Education | 3.00 | 3.491 |
| Social protection | 1.60 | 1.862 |
| Infrastructure and transport (Roads 0.45) | 1.60 | 1.862 |
| Energy and environment: fuel subsidy `3.2 × 0.18 × 1.04` = 0.599 (was 0.80) + other lines 0.50 | 1.099 | **1.279** (−0.234) |
| Science and technology | 0.10 | 0.116 |
| Police and justice | 0.75 | 0.873 |
| Agriculture and food | 0.55 | 0.640 |
| Housing | 0.25 | 0.291 |
| Foreign affairs and aid | 0.08 | 0.093 |
| Intelligence and cyber | 0.06 | 0.070 |
| Administration and regions | 3.09 | 3.596 |
| **Ministries** | **14.44** | **16.801** |
| Debt interest: $561.3 bn × 5.47% ÷ 12 (5.47% = 2.2% GDP interest ÷ 40.2% debt) | 2.20 | 2.559 |
| **Total** | | **19.360** |

**Projects:** the toll road costs `2.0 × 0.386 × √(180 ÷ 50)` = 2.0 × 0.386 × 1.897 = **$1.465 bn** (West
Java GDP taken as ~$180 bn, to be replaced by the data), plus a +4% overrun drawn by the game = $1.524 bn,
paid as **$42.3 M a month for 36 months** from Roads ($524 M a month). That fits, so nothing is borrowed;
Roads has $482 M left for general use. The Nusantara instalments are paid from the civil service line the
same way (already included in its starting "left for general use"). Projects therefore do not change total
spending this month.

#### Step 3 — Deficit and debt

- Deficit = 19.360 − 17.341 = **$2.019 bn** → × 12 ÷ 1,396 = **1.74% GDP** (start 2.29%).
- Debt = 561.3 ÷ 1.0218^(1/12) + 2.019 = 560.29 + 2.02 = **$562.3 bn** (last month's inflation of 2.18% shrank
  the old debt by $1.0 bn).

#### Step 4 — Growth, provinces, inflation, unemployment

- Growth: trend 5.031 + cycle 0.10 + demand `0.3 × (1.74 − 2.29)` = −0.17 → **g = 4.97%**.
  GDP becomes 1,396.3 × 1.0497^(1/12) = **$1,402.0 bn** (sum of the 33 provinces). Debt ratio = 562.3 ÷ 1,402.0 = **40.1%**.
- Indicators hardly move yet: the infrastructure target dips −0.3 because Roads has 8% less for general
  use; provinces move 1/12 of that this month.
- Inflation: anchor 2.18 → 2.196; target `2.196 + 0.3 × (−0.07) + 0.25 × (1.74 − 2.29)` = 2.04;
  core 2.18 → **2.16**. Price shocks: VAT `0.6 × 1` = 0.60, fuel `8 × (0.82 × 1.04 ÷ 0.75 − 1)` = 8 × 0.137 = 1.10
  → shock **1.70**. **Inflation = 3.85%.**
- Unemployment: target `3.3 − 0.4 × (−0.07)` = 3.33 → u = **3.30%** (no visible change).

#### Step 5 — Approval by group

Factors since the start: growth −0.07 pts, inflation +1.67 pts, VAT +1 pt, fuel subsidy
`c = ln((0.18 + 0.0125) ÷ (0.25 + 0.0125))` = ln(0.733) = −0.31 → contribution `20 × like × (−0.31)` = −6.2 × like.

| Group | Size (of adults) | Weight | Growth | Inflation | VAT | Fuel cut | Target | Approval now |
|---|---|---|---|---|---|---|---|---|
| Workers | 41.1% | 39.9% | −0.1 | −2.5 | −1.0 | −6.2 | 40.2 | **47.5** |
| Business | 5.3% | 10.3% | −0.2 | −1.2 | −0.4 | 0 | 48.2 | **49.6** |
| Farmers | 18.4% | 17.8% | −0.1 | −1.7 | −1.0 | −5.0 | 42.3 | **48.1** |
| Youth | 25.0% | 19.4% | −0.1 | −1.7 | −0.8 | −1.9 | 45.5 | **48.9** |
| Retirees | 9.3% | 11.7% | 0.0 | −3.3 | −1.0 | −1.9 | 43.8 | **48.4** |
| Military & security | 0.9% | 0.9% | −0.1 | −1.7 | −0.3 | −1.2 | 46.7 | **49.2** |

Sizes: retirees = 65+ share ~7% (to verify) ÷ adults ~75% = 9.3%; youth = 25% (upper-middle default);
`W` = 65.7%; farmers = 65.7% × 28% farm jobs (to verify) = 18.4%; business = 65.7% × 8% = 5.3%;
military = 3 × 676,000 soldiers ÷ 212.6 M adults = 0.95%; workers = the rest.
Weights = size × voice (1.0, 2.0, 1.0, 0.8, 1.3, 1.0), scaled to 100%.
Each group moves a quarter of the way: workers 50 + (40.2 − 50) ÷ 4 = 47.5.

**National approval = 48.2** (−1.8 this month), heading towards a target of **42.9**.
Stability (democracy): start `55 + 20 × PS` (PS ≈ −0.4, to verify) = 47 → target 47 + 0.5 × (48.2 − 50) = 46.1 → **46.9**.

**What happens next:** approval keeps sliding for about 5 months (national to ~45.5, workers to ~43.5),
then slowly recovers: the price shock fades 15% a month and people get used to the subsidy cut (`ref`
follows within ~2 years). After 12 months workers are around 45 and national approval around 46.5. In exchange the government has **~$7.7 bn a
year** extra (VAT +$4.4 bn, fuel +$3.3 bn at $78 oil) to spend on things people value later, like health
or schools. When the toll road opens (Feb 2028) West Java (infrastructure ~4.4, estimated with the §3.10.1 rule)
gains `1.465 × 0.60 × (1.3 − 0.44)` =
**$0.76 bn a year** of GDP (+0.42%), arriving over 24 months, and +1 infrastructure level.

### 3.16 Politics engine (Stage 3, step 1: engine only, Dec 2026)

Code: `game/src/sim/politics/` (stage3.ts runs it; elections.ts, laws.ts, events.ts, conditions.ts, mods.ts).
Data: `game/data/elections.json`, `laws.json`, `events/*.json` (60 events: the 58 of events.md + 2 in
`events/politics.json`). Game setting `options.politics` (on by default; the economy baseline test turns
it off) and `options.historicalEvents` (off by default). Order each month: economy and approval (§3.3–3.4),
then per country: fading terms age, laws phase in, election if due, events.

- **Fading terms.** Events, law changes and the election honeymoon add a labelled term to a group's
  approval target (or the stability target) that fades in a straight line to 0. They show in the "why" lists.
- **Elections** (democracies only). Date and term from `elections.json`: real schedules as known on
  1 Jan 2025 (snap elections called later are not included); otherwise 5 years (presidential,
  semi-presidential) or 4 (parliamentary, monarchy, directorial) with a spread-out first date, marked
  `estimated`. Incumbent wins with `1 / (1 + e^(−(A − 48)/6))` (seeded random). A war on the country's own
  soil or a civil war postpones the vote by 12 months. A loss: new leader "New <title> of <country>"
  (monarch titles become Prime Minister), party = the other main party where `parties` is known, else
  "Opposition"; a stated policy shift (one law one level, chosen among the 3 most popular moves; applied
  for computer-run countries, only promised to the player); honeymoon: group approvals move 70% of the
  way to 55 and a fading lift (≤ 10, 12 months) holds the target there. AI countries vote too.
- **Non-democracies:** no elections. Stability below 30 can fire "Unrest spreads"; below 15 "Government
  in crisis" (one option is a new leader).
- **Laws** (12, 3–4 levels each, `laws.json`). Each level has effects (group mood, stability, growth,
  indicator targets, natural unemployment, inflation target, pension cost) measured against the
  country's **start level**, so every country starts neutral. Start levels are estimates: a short
  country list, then rules by government type / income group, then a default. Changing a law is the
  order `set_law`: a one-off stability cost, groups that lose feel the loss twice at first (fading over
  12 months), the effects phase in over 3–36 months, then the law is locked for 12–60 months.
  Religion and state has no level effects at all: changing it only unsettles society (neutral).
- **Events** (events.md): monthly trigger check, `p = 1 − 0.5^(1/MTTH)`, shortest MTTH first, one per
  country per month, cooldowns, no repeat of a category within 3 months, at most 4 a year for the player
  and 2 for AI countries. The player gets a pending event (answer = order `choose_event_option`; after
  30 days the highest AI weight is taken); AI countries pick by AI weight. A province hit or boom is
  capped at 1% of national GDP. Historical events fire on their date when the setting is on.
- **Oil-state cushion** (`economy-rules.json` `stability.rentierCushion`): countries with resource rents
  above 5% of GDP offset part of their stability loss (linear up to half at 25%). Qatar after 10
  autopilot years: 74 → ~64 (was 57).
- **Tests** (`tests/politics.test.ts`): schedule, low approval loses more, determinism, law effects and
  cooldown, event limits/effects/pending choice, historical on/off, schema of every data file, and a
  10-year all-country run (seed 1: ~380 elections, ~165 leader changes, ~220 events a year in total).

---

## 4. Build stages

| Stage | What becomes playable | Done when |
|---|---|---|
| **1. World map** ✅ | Real borders, 2,476 provinces, pan/zoom, hover/click info, menu → choose nation → game view, date ticks | Tests + build pass; screenshots at 1366×768 with no console errors |
| **2. Run a country** | 13 ministries / 38 budget lines, 3 tax sliders, automatic income, GDP growth by province, debt, inflation, unemployment, oil price, indicators, approval by 6 groups (stability for non-democracies), regional projects, wars' economic effects, autopilot, monthly report, charts, map modes, basic save/load | Sanity tests of §3.14 pass; Nara can play 5 years without anything breaking |
| **3. Politics** | Laws/policies, elections, data-driven events, optional historical events | Elections can change the leader; at least 30 events |
| **4. Land war** | Divisions, recruitment, movement, combat, occupation, war declaration, peace conference | Combat test: stronger/dug-in side wins; a war can be started and ended |
| **5. Diplomacy + AI** | Relations, alliances, sanctions, trade; AI runs economy, diplomacy and armies | AI-only world runs 10 years without crashing; AI declares wars rarely and sensibly |
| **6. Depth** | Research, navy and air, resources and trade routes, tutorial, balance, hosting (e.g. GitHub Pages) | Full game playable from the web on a school laptop |

## 5. Technology

- Browser game: TypeScript + Vite, PixiJS (WebGL 2) for the map, plain HTML/CSS for panels, Vitest.
- `game/src/sim/` is pure TypeScript (seeded random, `tick()` per day, no DOM) so it can be tested and
  later run in a Web Worker. `game/src/map/` and `game/src/ui/` only read state; player actions become
  **orders** applied inside `tick()`.
- Stage 2 modules: `sim/economy/` (revenue, budget, growth, provinces, projects, autopilot) and
  `sim/politics/approval.ts`. Definitions are data: `game/data/ministries.json` (Appendix A),
  `projects.json` (Appendix B), `wars.json` (data-researcher). Group and indicator constants: Appendix C.
- Every computed number keeps its breakdown terms (`{label, value}[]`) for tooltips and the report.
- Map drawing: one triangle mesh for all province fills, colours looked up from small data textures
  (so recolouring a province costs bytes, not a rebuild); borders are thick-line meshes with a
  constant on-screen width; picking uses a grid + point-in-polygon. Renders only when something
  changes (saves laptop battery).
- Save/load (moved to Stage 2): JSON in IndexedDB, with try/catch so the game still works without it.

## 6. Data sources and licences

| Data | Source | Licence | Used for | Credit in game |
|---|---|---|---|---|
| Province and country borders | Natural Earth 1:10m admin-1 and admin-0 (v5.x, via GitHub `nvkelso/natural-earth-vector`) | Public domain | provinces, countries, names | "Map: Natural Earth" (optional, shown) |
| Cut lines inside split provinces (rework 4c) | geoBoundaries gbOpen ADM2, simplified (Runfola et al. 2020); per-country sources in `game/data/fair/cut-sources.json` | CC BY 4.0 / CC BY 3.0 IGO / public domain / ODC PDDL / OGL Canada 2.0 / DL-DE-BY 2.0 (share-alike sources not used) | borders between parts of split provinces in 20 countries | geoBoundaries in Data & credits |
| Sea areas (rework 7a) | Natural Earth 1:10m `geography_marine_polys` (via GitHub `nvkelso/natural-earth-vector`); grid method, ocean parts and strait discs in `data-notes.md` §12 | Public domain | `public/data/sea-areas.json` (211 sea areas, straits, links, coasts, outlines) | "Map: Natural Earth" (shown) |
| Resource sites (rework 5a) | Wikidata (oil/gas fields, coal, iron, nickel, lithium, cobalt, rare-earth, graphite mines: names and coordinates; snapshot in `game/data/site-sources/`); output split from `game/data/resources.json`; method in `data-notes.md` §11 | CC0 1.0 (public domain) | `game/data/sites.json` (site names and places; reserves, quality and levels are game estimates) | Optional (credited: "Wikidata (CC0)" in Data & credits) |
| Cities | Natural Earth populated places | Public domain | capitals, largest city per province | — |
| Population, GDP, growth, inflation, unemployment, tax revenue, debt, military % of GDP, armed forces | World Bank Open Data (World Development Indicators API) | CC BY 4.0 | country starting values | **Required**: "Data: World Bank (CC BY 4.0)" (shown) |
| Military spending (original source) | SIPRI Military Expenditure Database, via World Bank | SIPRI terms (free use with attribution); **check before any commercial release** | military % of GDP | credited in Data & credits |
| Armed forces personnel (original source) | IISS Military Balance, via World Bank | via World Bank CC BY 4.0; IISS copyright on the original | starting army size | credited in Data & credits |
| Government revenue, spending, balance, debt; GDP/population for Taiwan and Eritrea | IMF World Economic Outlook and Public Finances in Modern History (DataMapper API) | IMF copyright and usage terms: free use with attribution; **check before any commercial release** | budget starting values, gaps | "IMF" (shown) |
| Leaders, alliances, disputed-territory rules | Compiled by the team (no Wikidata access); every leader `verified: false` | Our own work | leaders, blocs, owner/controller | marked "unverified" in game |
| Stage 2 data (province population and GDP, tax structure, governance scores, wars, etc.) | **To be added by the data-researcher** (sources and licences reported separately this round) | — | §3.3, §3.4, §3.9, §3.10, §3.11 | — |
| Libraries/tools | PixiJS (MIT), topojson-client (ISC), earcut (ISC), polylabel (ISC, build only), mapshaper (MPL-2.0, build only), Vite (MIT), Vitest (MIT) | as listed | code | — |

Data rules: economy figures are the latest year from 2015–2024 (what was known on 1 Jan 2025), with the
year and source shown next to every number. Missing figures are `null` with a written reason; the game
then uses the labelled defaults of §3.3–§3.10.
Borders follow Natural Earth's default ("de facto") view, except Crimea (see status.md decisions).

## 7. Open questions for Nara (design 0.2)

1. **Non-democracies:** the game uses the government type in our data (absolute monarchy, one-party,
   military, theocracy, transitional → stability; 28 countries). Keep this neutral rule?
2. **Everyone starts at 50 approval** (the game judges your changes, not the real government). OK, or
   should some countries start higher or lower (would need sourced polls)?
3. **Nusantara** starts already under construction (progress to be checked). OK?
4. **Projects are more generous than real life** so their effects show within a few years. OK?
5. **Autopilot** brings big deficits (e.g. USA ~7.8%, Ukraine ~17%) down by 1 pt a year, even during a
   war. OK, or leave countries at war alone (their debt would then grow fast)?
6. **"Bad news counts double"** (cuts and tax rises hurt twice as much as the same good news helps). OK?

---

## Appendix A — `game/data/ministries.json`

Copy as is. `defaults` = % of ministry spending by income group (§3.9.2; each income group adds up to 100
over all lines). `feeds` = weights into indicators (§3.9.3). `likes` = approval weights for budget
changes (§3.4.2). `capital: true` = can pay for projects. Entitlement lines have a `setting` and a `cost` rule (§3.9.5).

```json
{
  "version": 1,
  "about": "Daulat ministries and budget lines. Game values from design.md v0.2 (not real-world figures).",
  "incomeGroups": ["high", "upper_middle", "lower_middle", "low"],
  "ministries": [
    { "id": "defence", "name": "Defence", "description": "Armed forces: people, bases and equipment.", "lines": [
      { "id": "def_army", "name": "Army", "description": "Soldiers, training and bases.", "kind": "discretionary", "capital": false, "feeds": { "military_readiness": 1.0 }, "likes": { "military": 1.0 }, "defaults": { "high": 2.0, "upper_middle": 2.5, "lower_middle": 3.5, "low": 5.0 } },
      { "id": "def_navy", "name": "Navy", "description": "Ships, sailors and naval bases. Zero for landlocked countries (moved to the army).", "kind": "discretionary", "capital": false, "feeds": { "military_readiness": 1.0 }, "likes": { "military": 0.6 }, "defaults": { "high": 0.8, "upper_middle": 1.0, "lower_middle": 1.0, "low": 0.5 } },
      { "id": "def_air", "name": "Air force", "description": "Aircraft, pilots and air defence.", "kind": "discretionary", "capital": false, "feeds": { "military_readiness": 1.0 }, "likes": { "military": 0.6 }, "defaults": { "high": 1.0, "upper_middle": 1.2, "lower_middle": 1.5, "low": 1.0 } },
      { "id": "def_procurement", "name": "Equipment and procurement", "description": "Buying weapons, vehicles and supplies.", "kind": "discretionary", "capital": true, "feeds": { "military_readiness": 0.8 }, "likes": { "military": 0.8, "business": 0.2 }, "defaults": { "high": 1.2, "upper_middle": 1.3, "lower_middle": 2.0, "low": 1.5 } }
    ]},
    { "id": "health", "name": "Health", "description": "Hospitals, prevention and health insurance.", "lines": [
      { "id": "health_hospitals", "name": "Hospitals", "description": "Running and building public hospitals.", "kind": "discretionary", "capital": true, "feeds": { "health": 1.0 }, "likes": { "retirees": 0.6, "workers": 0.3 }, "defaults": { "high": 7.0, "upper_middle": 5.0, "lower_middle": 4.0, "low": 4.0 } },
      { "id": "health_public", "name": "Public health", "description": "Vaccines, clinics and disease prevention.", "kind": "discretionary", "capital": false, "feeds": { "health": 1.2 }, "likes": { "workers": 0.2 }, "defaults": { "high": 2.0, "upper_middle": 2.0, "lower_middle": 2.5, "low": 3.5 } },
      { "id": "health_insurance", "name": "Health insurance", "description": "State health insurance and help with medical fees.", "kind": "discretionary", "capital": false, "feeds": { "health": 0.8 }, "likes": { "workers": 0.6, "retirees": 0.8, "farmers": 0.3 }, "defaults": { "high": 8.0, "upper_middle": 4.0, "lower_middle": 1.5, "low": 0.5 } }
    ]},
    { "id": "education", "name": "Education", "description": "Schools, universities and job training.", "lines": [
      { "id": "edu_schools", "name": "Schools", "description": "Primary and secondary schools and teachers.", "kind": "discretionary", "capital": false, "feeds": { "education": 1.0 }, "likes": { "workers": 0.4, "youth": 0.4, "farmers": 0.3 }, "defaults": { "high": 7.5, "upper_middle": 10.0, "lower_middle": 11.0, "low": 12.5 } },
      { "id": "edu_universities", "name": "Universities", "description": "Public universities and student support.", "kind": "discretionary", "capital": true, "feeds": { "education": 0.6, "research": 0.3 }, "likes": { "youth": 0.8 }, "defaults": { "high": 2.5, "upper_middle": 3.0, "lower_middle": 2.5, "low": 2.0 } },
      { "id": "edu_vocational", "name": "Vocational training", "description": "Job skills and apprenticeships. Also lowers natural unemployment.", "kind": "discretionary", "capital": false, "feeds": { "education": 0.5 }, "special": "lowers_natural_unemployment", "likes": { "youth": 0.6, "workers": 0.3 }, "defaults": { "high": 1.0, "upper_middle": 1.5, "lower_middle": 1.5, "low": 1.0 } }
    ]},
    { "id": "social", "name": "Social protection", "description": "Pensions, benefits and support for families.", "lines": [
      { "id": "soc_pensions", "name": "Pensions", "description": "State pensions. Cost grows as the population ages.", "kind": "entitlement", "capital": false, "setting": { "id": "level", "name": "Pension level", "min": 0.5, "max": 1.5, "start": 1.0 }, "cost": "share0 * level * old / old0", "feeds": {}, "likes": { "retirees": 2.0 }, "defaults": { "high": 20.0, "upper_middle": 14.0, "lower_middle": 7.0, "low": 4.0 } },
      { "id": "soc_cash", "name": "Cash transfers", "description": "Regular payments to poor households.", "kind": "discretionary", "capital": false, "feeds": { "food_security": 0.5 }, "likes": { "workers": 0.6, "farmers": 0.5 }, "defaults": { "high": 3.0, "upper_middle": 3.5, "lower_middle": 4.0, "low": 3.5 } },
      { "id": "soc_unemployment", "name": "Unemployment support", "description": "Benefits for people without a job. Cost follows unemployment.", "kind": "entitlement", "capital": false, "setting": { "id": "level", "name": "Benefit level", "min": 0.5, "max": 1.5, "start": 1.0 }, "cost": "share0 * level * u / u0", "feeds": {}, "likes": { "workers": 0.8, "youth": 0.5 }, "defaults": { "high": 2.0, "upper_middle": 1.0, "lower_middle": 0.3, "low": 0.1 } },
      { "id": "soc_family", "name": "Family and child support", "description": "Child benefits and help for parents.", "kind": "discretionary", "capital": false, "feeds": { "health": 0.2 }, "likes": { "workers": 0.4, "youth": 0.4 }, "defaults": { "high": 4.0, "upper_middle": 2.5, "lower_middle": 1.7, "low": 1.4 } }
    ]},
    { "id": "infrastructure", "name": "Infrastructure and transport", "description": "Roads, railways, ports, airports and internet.", "lines": [
      { "id": "inf_roads", "name": "Roads", "description": "Roads, bridges and toll roads.", "kind": "discretionary", "capital": true, "feeds": { "infrastructure": 1.0 }, "likes": { "farmers": 0.4, "business": 0.3 }, "defaults": { "high": 2.5, "upper_middle": 5.0, "lower_middle": 6.5, "low": 8.0 } },
      { "id": "inf_rail", "name": "Rail", "description": "Railways and city transit.", "kind": "discretionary", "capital": true, "feeds": { "infrastructure": 0.8 }, "likes": { "workers": 0.2, "business": 0.2 }, "defaults": { "high": 1.5, "upper_middle": 2.0, "lower_middle": 2.0, "low": 1.0 } },
      { "id": "inf_ports", "name": "Ports and airports", "description": "Seaports and airports.", "kind": "discretionary", "capital": true, "feeds": { "infrastructure": 0.6 }, "likes": { "business": 0.4 }, "defaults": { "high": 0.6, "upper_middle": 1.2, "lower_middle": 1.5, "low": 1.2 } },
      { "id": "inf_digital", "name": "Digital", "description": "Internet backbone and online government services.", "kind": "discretionary", "capital": true, "feeds": { "infrastructure": 0.4, "education": 0.1 }, "likes": { "youth": 0.6, "business": 0.3 }, "defaults": { "high": 0.6, "upper_middle": 0.8, "lower_middle": 0.8, "low": 0.5 } }
    ]},
    { "id": "energy", "name": "Energy and environment", "description": "Electricity, fuel prices and the environment.", "lines": [
      { "id": "en_grid", "name": "Power grid", "description": "Power lines and conventional power plants.", "kind": "discretionary", "capital": true, "feeds": { "energy_security": 1.0 }, "likes": { "business": 0.4 }, "defaults": { "high": 0.6, "upper_middle": 1.2, "lower_middle": 2.0, "low": 2.5 } },
      { "id": "en_renewables", "name": "Renewables", "description": "Solar, wind and hydro power.", "kind": "discretionary", "capital": true, "feeds": { "energy_security": 0.7 }, "likes": { "youth": 0.5 }, "defaults": { "high": 0.8, "upper_middle": 0.8, "lower_middle": 0.7, "low": 0.8 } },
      { "id": "en_fuel_subsidy", "name": "Fuel subsidies", "description": "Keeps fuel prices below the market price. Cost follows the oil price.", "kind": "entitlement", "capital": false, "setting": { "id": "share", "name": "Share of the fuel price paid by the government", "min": 0.0, "max": 0.6, "start": "share0 / F" }, "cost": "F * share * oil / oil0", "fuelBill": "F = max(3.2, 2 * share0)", "feeds": {}, "likes": { "workers": 1.0, "farmers": 0.8, "youth": 0.3, "retirees": 0.3, "military": 0.2 }, "defaults": { "high": 0.3, "upper_middle": 2.5, "lower_middle": 3.5, "low": 2.0 } },
      { "id": "en_environment", "name": "Environmental protection", "description": "Clean air and water, forests and parks.", "kind": "discretionary", "capital": false, "feeds": { "health": 0.3 }, "likes": { "youth": 0.6, "farmers": 0.2 }, "defaults": { "high": 1.5, "upper_middle": 1.0, "lower_middle": 0.6, "low": 0.4 } }
    ]},
    { "id": "science", "name": "Science and technology", "description": "Research, technology and industry programmes, space.", "lines": [
      { "id": "sci_research", "name": "Research grants", "description": "Funding for university and lab research.", "kind": "discretionary", "capital": false, "feeds": { "research": 1.0 }, "likes": { "youth": 0.2 }, "defaults": { "high": 1.2, "upper_middle": 0.8, "lower_middle": 0.5, "low": 0.3 } },
      { "id": "sci_tech", "name": "Technology and industry programmes", "description": "Industrial policy, tech parks and industrial zones.", "kind": "discretionary", "capital": true, "feeds": { "research": 0.7 }, "likes": { "business": 0.6 }, "defaults": { "high": 0.6, "upper_middle": 0.6, "lower_middle": 0.4, "low": 0.2 } },
      { "id": "sci_space", "name": "Space", "description": "Space agency and satellites.", "kind": "discretionary", "capital": false, "feeds": { "research": 0.5, "diplomacy": 0.2 }, "likes": { "youth": 0.2 }, "defaults": { "high": 0.2, "upper_middle": 0.1, "lower_middle": 0.1, "low": 0.0 } }
    ]},
    { "id": "justice", "name": "Police and justice", "description": "Police, courts, prisons and anti-corruption.", "lines": [
      { "id": "jus_police", "name": "Police", "description": "Police forces.", "kind": "discretionary", "capital": false, "feeds": { "public_order": 1.0 }, "likes": { "retirees": 0.4, "business": 0.3, "military": 0.3 }, "defaults": { "high": 2.6, "upper_middle": 3.5, "lower_middle": 4.0, "low": 4.5 } },
      { "id": "jus_courts", "name": "Courts and prisons", "description": "Judges, prosecutors and prisons.", "kind": "discretionary", "capital": false, "feeds": { "public_order": 0.4, "clean_government": 0.5 }, "likes": { "business": 0.3 }, "defaults": { "high": 1.4, "upper_middle": 1.5, "lower_middle": 1.5, "low": 1.5 } },
      { "id": "jus_anticorruption", "name": "Anti-corruption", "description": "Anti-corruption agency and audits.", "kind": "discretionary", "capital": false, "feeds": { "clean_government": 1.0 }, "likes": { "youth": 0.4 }, "defaults": { "high": 0.2, "upper_middle": 0.3, "lower_middle": 0.3, "low": 0.3 } }
    ]},
    { "id": "agriculture", "name": "Agriculture and food", "description": "Support for farmers and cheaper food.", "lines": [
      { "id": "agr_farm", "name": "Farm support", "description": "Seeds, fertiliser, irrigation and farm credit.", "kind": "discretionary", "capital": true, "feeds": { "food_security": 1.0 }, "likes": { "farmers": 1.5 }, "defaults": { "high": 1.0, "upper_middle": 2.0, "lower_middle": 3.5, "low": 5.0 } },
      { "id": "agr_food", "name": "Food subsidies", "description": "Cheaper staple foods such as rice and flour.", "kind": "discretionary", "capital": false, "feeds": { "food_security": 0.8 }, "likes": { "workers": 0.6, "farmers": 0.3, "retirees": 0.3 }, "defaults": { "high": 0.3, "upper_middle": 1.0, "lower_middle": 2.5, "low": 3.0 } }
    ]},
    { "id": "housing", "name": "Housing", "description": "Affordable homes, clean water and sanitation.", "lines": [
      { "id": "hou_public", "name": "Public housing", "description": "Building and running affordable homes.", "kind": "discretionary", "capital": true, "feeds": {}, "likes": { "youth": 0.6, "workers": 0.6 }, "defaults": { "high": 1.2, "upper_middle": 1.5, "lower_middle": 1.2, "low": 0.8 } },
      { "id": "hou_water", "name": "Water and sanitation", "description": "Clean drinking water and sewers.", "kind": "discretionary", "capital": false, "feeds": { "health": 0.5 }, "likes": { "farmers": 0.3, "workers": 0.2 }, "defaults": { "high": 0.6, "upper_middle": 1.0, "lower_middle": 1.4, "low": 2.0 } }
    ]},
    { "id": "foreign", "name": "Foreign affairs and aid", "description": "Embassies, diplomats and aid to other countries.", "lines": [
      { "id": "for_diplomacy", "name": "Diplomatic service", "description": "Embassies and diplomats.", "kind": "discretionary", "capital": false, "feeds": { "diplomacy": 1.0 }, "likes": { "business": 0.2 }, "defaults": { "high": 0.6, "upper_middle": 0.5, "lower_middle": 0.6, "low": 0.8 } },
      { "id": "for_aid", "name": "Foreign aid", "description": "Development and emergency aid to other countries.", "kind": "discretionary", "capital": false, "feeds": { "diplomacy": 0.7 }, "likes": {}, "defaults": { "high": 0.7, "upper_middle": 0.2, "lower_middle": 0.1, "low": 0.0 } }
    ]},
    { "id": "intelligence", "name": "Intelligence and cyber", "description": "Intelligence services and network protection.", "lines": [
      { "id": "int_intel", "name": "Intelligence", "description": "Intelligence services. In non-democracies it also supports stability.", "kind": "discretionary", "capital": false, "feeds": { "public_order": 0.4 }, "special": "stability_non_democracy", "likes": { "military": 0.5 }, "defaults": { "high": 0.5, "upper_middle": 0.6, "lower_middle": 0.7, "low": 0.8 } },
      { "id": "int_cyber", "name": "Cyber defence", "description": "Protecting government and national networks.", "kind": "discretionary", "capital": false, "feeds": { "military_readiness": 0.4 }, "likes": { "military": 0.2 }, "defaults": { "high": 0.3, "upper_middle": 0.3, "lower_middle": 0.2, "low": 0.1 } }
    ]},
    { "id": "administration", "name": "Administration and regions", "description": "The civil service and money for provincial governments.", "lines": [
      { "id": "adm_civil", "name": "Civil service", "description": "Ministries, the tax office, culture and everything not listed elsewhere.", "kind": "discretionary", "capital": true, "feeds": { "clean_government": 0.5 }, "likes": { "workers": 0.2 }, "defaults": { "high": 11.0, "upper_middle": 11.0, "lower_middle": 12.4, "low": 14.0 } },
      { "id": "adm_regional", "name": "Regional transfers", "description": "Money for provincial and local governments. Helps poorer provinces catch up.", "kind": "discretionary", "capital": false, "feeds": { "infrastructure": 0.4, "education": 0.3, "health": 0.3 }, "special": "province_catch_up", "likes": { "farmers": 0.6, "workers": 0.2 }, "defaults": { "high": 7.2, "upper_middle": 8.1, "lower_middle": 9.0, "low": 9.8 } }
    ]}
  ],
  "automatic": [
    { "id": "debt_interest", "name": "Debt interest", "description": "Interest on government debt. Paid automatically; cannot be cut." }
  ],
  "lineRules": {
    "discretionaryMaxShare": "max(3 * share0, share0 + 1)",
    "realDataFirst": { "defence": "military % GDP (SIPRI via World Bank)", "health": "government health spending % GDP", "education": "government education spending % GDP", "science": "0.30 * total R&D % GDP", "en_fuel_subsidy": "explicit fuel subsidies % GDP (IMF) or estimate" },
    "minLeftForOtherLines": 0.20,
    "autopilotMinShareOfStart": 0.50
  }
}
```

## Appendix B — `game/data/projects.json`

Copy as is. Formulas are in §3.10. `indicatorBonus` = points per 0.1% of national GDP spent (max +4 per
project). `approval` = points on opening, fading over 24 months. Unknown requirement keys = no requirement.

```json
{
  "version": 1,
  "about": "Daulat regional projects. Game values from design.md v0.2 (not real-world figures).",
  "formulas": {
    "priceLevel": "0.3 + 0.7 * min(1, gdpPerPerson / 40000)",
    "sizeFactor": "clamp(sqrt(provinceGdpUsd / 50e9), 0.3, 3.0)",
    "cost": "baseCostBn * 1e9 * priceLevel * sizeFactor",
    "overrun": "random(0, 0.4 * (1 - efficiency))",
    "gap": "clamp(1.3 - provinceInfra / 10, 0.4, 1.2)",
    "repeat": "0.5 ^ finishedSameTypeInProvince",
    "gdpGainPerYear": "cost * yield * gap * repeat",
    "gainRampMonths": 24,
    "indicatorBonus": "points * cost / (0.001 * nationalGdp) * repeat, max 4",
    "approvalFadeMonths": 24,
    "approvalCapPerGroup": 5,
    "maxUnderConstructionPerProvince": 3,
    "nationalCapacity": "min(15, 3 + floor(nationalGdpUsd / 250e9))"
  },
  "projects": [
    { "id": "toll_road", "name": "Toll road", "category": "transport", "paidFrom": "inf_roads", "baseCostBn": 2.0, "buildMonths": 36, "upkeepPctPerYear": 2, "yield": 0.60, "infraPoints": 1.0, "indicatorBonus": {}, "approval": { "business": 1.0, "farmers": 0.5 }, "requirements": {} },
    { "id": "railway", "name": "Railway", "category": "transport", "paidFrom": "inf_rail", "baseCostBn": 3.0, "buildMonths": 48, "upkeepPctPerYear": 3, "yield": 0.50, "infraPoints": 1.0, "indicatorBonus": {}, "approval": { "workers": 1.0, "business": 0.5 }, "requirements": {} },
    { "id": "port", "name": "Seaport", "category": "transport", "paidFrom": "inf_ports", "baseCostBn": 1.5, "buildMonths": 30, "upkeepPctPerYear": 2, "yield": 0.70, "infraPoints": 0.8, "indicatorBonus": {}, "approval": { "business": 1.0 }, "requirements": { "coastal": true } },
    { "id": "airport", "name": "Airport", "category": "transport", "paidFrom": "inf_ports", "baseCostBn": 1.2, "buildMonths": 30, "upkeepPctPerYear": 3, "yield": 0.45, "infraPoints": 0.5, "indicatorBonus": { "diplomacy": 0.5 }, "approval": { "business": 0.5, "youth": 0.5 }, "requirements": { "onePerProvince": true } },
    { "id": "coal_plant", "name": "Coal power plant", "category": "power", "paidFrom": "en_grid", "baseCostBn": 1.5, "buildMonths": 36, "upkeepPctPerYear": 1, "yield": 0.40, "infraPoints": 0.2, "indicatorBonus": { "energy_security": 1.0 }, "approval": { "workers": 0.5, "youth": -1.0 }, "requirements": {} },
    { "id": "gas_plant", "name": "Gas power plant", "category": "power", "paidFrom": "en_grid", "baseCostBn": 1.2, "buildMonths": 24, "upkeepPctPerYear": 1, "yield": 0.40, "infraPoints": 0.2, "indicatorBonus": { "energy_security": 1.0 }, "approval": { "business": 0.5 }, "requirements": {} },
    { "id": "solar_farm", "name": "Solar farm", "category": "power", "paidFrom": "en_renewables", "baseCostBn": 0.8, "buildMonths": 12, "upkeepPctPerYear": 1, "yield": 0.35, "infraPoints": 0.0, "indicatorBonus": { "energy_security": 1.0 }, "approval": { "youth": 1.0 }, "requirements": {} },
    { "id": "hydro_plant", "name": "Hydropower dam", "category": "power", "paidFrom": "en_renewables", "baseCostBn": 2.5, "buildMonths": 54, "upkeepPctPerYear": 1, "yield": 0.40, "infraPoints": 0.2, "indicatorBonus": { "energy_security": 1.0, "food_security": 0.3 }, "approval": { "farmers": 0.5 }, "requirements": { "minAreaKm2": 10000 } },
    { "id": "nuclear_plant", "name": "Nuclear power plant", "category": "power", "paidFrom": "en_grid", "baseCostBn": 8.0, "buildMonths": 72, "upkeepPctPerYear": 2, "yield": 0.35, "infraPoints": 0.2, "indicatorBonus": { "energy_security": 1.0 }, "approval": { "business": 1.0, "youth": -0.5 }, "requirements": { "minNationalGdpBn": 200, "minStability": 40, "onePerCountryUnderConstruction": true } },
    { "id": "hospital", "name": "Hospital", "category": "services", "paidFrom": "health_hospitals", "baseCostBn": 0.4, "buildMonths": 24, "upkeepPctPerYear": 8, "yield": 0.20, "infraPoints": 0.0, "indicatorBonus": { "health": 1.0 }, "approval": { "retirees": 1.5, "workers": 0.5 }, "requirements": {} },
    { "id": "university", "name": "University", "category": "services", "paidFrom": "edu_universities", "baseCostBn": 0.6, "buildMonths": 36, "upkeepPctPerYear": 8, "yield": 0.30, "infraPoints": 0.0, "indicatorBonus": { "education": 1.0 }, "special": { "researchShareOfUpkeep": 0.3 }, "approval": { "youth": 1.5 }, "requirements": { "minPopulation": 200000 } },
    { "id": "fibre_internet", "name": "Fibre internet network", "category": "services", "paidFrom": "inf_digital", "baseCostBn": 0.5, "buildMonths": 18, "upkeepPctPerYear": 3, "yield": 0.70, "infraPoints": 0.5, "indicatorBonus": { "education": 0.5 }, "approval": { "youth": 1.0, "business": 0.5 }, "requirements": {} },
    { "id": "housing_estate", "name": "Public housing estate", "category": "services", "paidFrom": "hou_public", "baseCostBn": 0.8, "buildMonths": 24, "upkeepPctPerYear": 2, "yield": 0.20, "infraPoints": 0.0, "indicatorBonus": { "health": 0.5 }, "approval": { "youth": 1.5, "workers": 1.0 }, "requirements": { "minUrbanShare": 0.20 } },
    { "id": "industrial_zone", "name": "Industrial zone", "category": "economy", "paidFrom": "sci_tech", "baseCostBn": 1.0, "buildMonths": 24, "upkeepPctPerYear": 1, "yield": 0.90, "infraPoints": 0.3, "indicatorBonus": {}, "special": { "naturalUnemploymentPts": -0.1, "naturalUnemploymentCapAllZones": -0.5 }, "approval": { "business": 1.0, "workers": 0.5 }, "requirements": { "minProvinceInfra": 3 } },
    { "id": "irrigation_dam", "name": "Dam and irrigation", "category": "economy", "paidFrom": "agr_farm", "baseCostBn": 1.0, "buildMonths": 36, "upkeepPctPerYear": 2, "yield": 0.50, "infraPoints": 0.2, "indicatorBonus": { "food_security": 1.0 }, "approval": { "farmers": 2.0 }, "requirements": { "maxUrbanShare": 0.80 } },
    { "id": "new_capital", "name": "New capital city (Nusantara)", "category": "special", "paidFrom": "adm_civil", "baseCostBn": null, "costRule": "0.02 * nationalGdpAtGameStart (no price level or size factor)", "buildMonths": 96, "upkeepPctPerYear": 1, "yield": 0.40, "infraPoints": 2.0, "indicatorBonus": { "public_order": 0.3 }, "special": { "movesCapital": true, "startsInProgress": { "country": "IDN", "progress": 0.25, "progressNote": "placeholder, to verify by data-researcher" } }, "approval": { "business": 1.0, "workers": 0.5 }, "requirements": { "countries": ["IDN"], "provinceNames": ["East Kalimantan", "Kalimantan Timur"], "oncePerGame": true } }
  ],
  "globalRequirements": { "ownedAndControlled": true, "notWarZone": true }
}
```

## Appendix C — group, indicator and economy constants

For code constants (or a `game/data/rules.json` if the coder prefers data). Values from §3.3, §3.4 and §3.9.

```json
{
  "groups": [
    { "id": "workers",  "name": "Workers",             "voice": { "democracy": 1.0, "nonDemocracy": 0.5 },  "w": { "growth": 2.0, "inflation": -1.5, "unemployment": -2.0, "incomeTax": -0.8, "corporateTax": 0.1,  "vat": -1.0, "health": 1.5, "education": 1.0, "infrastructure": 1.0, "energy_security": 1.0, "food_security": 1.5, "public_order": 1.0, "clean_government": 1.0, "military_readiness": 0.2 } },
    { "id": "business", "name": "Business",            "voice": { "democracy": 2.0, "nonDemocracy": 3.0 },  "w": { "growth": 3.0, "inflation": -0.7, "unemployment": -0.3, "incomeTax": -0.4, "corporateTax": -1.2, "vat": -0.4, "health": 0.5, "education": 1.0, "infrastructure": 2.0, "energy_security": 2.0, "food_security": 0.2, "public_order": 1.5, "clean_government": 1.0, "military_readiness": 0.2 } },
    { "id": "farmers",  "name": "Farmers",             "voice": { "democracy": 1.0, "nonDemocracy": 0.4 },  "w": { "growth": 1.0, "inflation": -1.0, "unemployment": -0.5, "incomeTax": -0.2, "corporateTax": 0.0,  "vat": -1.0, "health": 1.0, "education": 0.5, "infrastructure": 1.5, "energy_security": 0.5, "food_security": 2.0, "public_order": 0.5, "clean_government": 0.5, "military_readiness": 0.2 } },
    { "id": "youth",    "name": "Youth",               "voice": { "democracy": 0.8, "nonDemocracy": 0.8 },  "w": { "growth": 2.0, "inflation": -1.0, "unemployment": -3.0, "incomeTax": -0.5, "corporateTax": 0.1,  "vat": -0.8, "health": 0.5, "education": 3.0, "infrastructure": 1.0, "energy_security": 0.5, "food_security": 0.5, "public_order": 0.3, "clean_government": 2.0, "military_readiness": 0.1 } },
    { "id": "retirees", "name": "Retirees",            "voice": { "democracy": 1.3, "nonDemocracy": 0.3 },  "w": { "growth": 0.5, "inflation": -2.0, "unemployment": -0.3, "incomeTax": -0.2, "corporateTax": 0.0,  "vat": -1.0, "health": 3.0, "education": 0.3, "infrastructure": 0.5, "energy_security": 0.5, "food_security": 1.0, "public_order": 1.5, "clean_government": 0.5, "military_readiness": 0.3 } },
    { "id": "military", "name": "Military & security", "voice": { "democracy": 1.0, "nonDemocracy": 15.0 }, "w": { "growth": 1.0, "inflation": -1.0, "unemployment": -0.5, "incomeTax": -0.3, "corporateTax": 0.0,  "vat": -0.3, "health": 0.5, "education": 0.3, "infrastructure": 0.5, "energy_security": 0.5, "food_security": 0.5, "public_order": 2.0, "clean_government": 0.5, "military_readiness": 3.0 } }
  ],
  "groupUnits": "growth/inflation/unemployment/taxes: per pt vs start; indicators: per 10 pts vs start",
  "groupSizes": {
    "adultShareDefault": { "high": 0.84, "upper_middle": 0.77, "lower_middle": 0.68, "low": 0.58 },
    "youthShareOfAdults": { "high": 0.20, "upper_middle": 0.25, "lower_middle": 0.32, "low": 0.38 },
    "farmJobsShareDefault": { "high": 0.03, "upper_middle": 0.15, "lower_middle": 0.35, "low": 0.55 },
    "businessShareOfW": 0.08,
    "militaryRule": "min(0.05, 3 * armedForces / adults)"
  },
  "approvalRules": {
    "start": 50, "monthlyMove": 0.25, "targetMin": 5, "targetMax": 95,
    "goodNewsFactor": 0.5, "goodNewsAppliesTo": ["inflation", "unemployment", "incomeTax", "corporateTax", "vat", "budgetLines"],
    "improvementCapPts": 10,
    "budgetLineUnit": 20, "budgetLineSmoothing": 0.05, "budgetLineChangeMin": -1.5, "budgetLineChangeMax": 1.0,
    "refFollowMonths": 12, "budgetTotalCapPerGroup": 12,
    "warDefenceCutMultiplierForMilitary": 2.0
  },
  "nonDemocracyGovTypes": ["absolute_monarchy", "one_party", "military", "theocracy", "transitional"],
  "stability": {
    "start": "clamp(55 + 20 * wgiPoliticalStability, 10, 95)", "monthlyMove": 0.1667,
    "democracy": { "approval": 0.5, "publicOrder": 0.3 },
    "nonDemocracy": { "support": 0.6, "publicOrder": 0.4, "militaryReadiness": 0.2, "intelLog": 5.0 },
    "warnUnrest": 30, "warnCrisis": 15
  },
  "indicators": [
    { "id": "health",             "c": 15, "delayMonths": 12, "growthWeight": 0.01, "start": "clamp((lifeExpectancy - 45) * 2.5, 5, 95) else 50" },
    { "id": "education",          "c": 15, "delayMonths": 18, "growthWeight": 0.02, "start": "clamp(20 + 15 * ln(gdpPerPerson / 1000), 10, 90)" },
    { "id": "infrastructure",     "c": 12, "delayMonths": 12, "growthWeight": 0.02, "start": "10 * gdpWeightedAvg(provinceInfra)", "note": "computed from provinces; provinces move 1/12 per month" },
    { "id": "energy_security",    "c": 15, "delayMonths": 9,  "growthWeight": 0.02, "start": "clamp(35 + 35 * min(1, gdpPerPerson / 30000) + (resourceRentsPct >= 5 ? 10 : 0), 10, 90)" },
    { "id": "food_security",      "c": 15, "delayMonths": 6,  "growthWeight": 0.0,  "start": "clamp(90 - povertyPct, 20, 95) else {high: 90, upper_middle: 80, lower_middle: 65, low: 50}" },
    { "id": "public_order",       "c": 15, "delayMonths": 6,  "growthWeight": 0.01, "start": "clamp(50 + 20 * wgiPoliticalStability, 5, 95)" },
    { "id": "clean_government",   "c": 12, "delayMonths": 12, "growthWeight": 0.01, "start": "clamp(50 + 20 * wgiControlOfCorruption, 5, 95)" },
    { "id": "military_readiness", "c": 20, "delayMonths": 9,  "growthWeight": 0.0,  "start": "50" },
    { "id": "diplomacy",          "c": 20, "delayMonths": 6,  "growthWeight": 0.0,  "start": "50" }
  ],
  "indicatorRules": {
    "target": "I0 + c * ln((X + 0.05 * X0) / (1.05 * X0)) + projectBonus, clamp 0..100",
    "effectiveSpending": "efficiency * sum(feedWeight * lineMoneyForGeneralUse) / population",
    "x0Floor": "0.001 * gdpPerPerson * efficiency0",
    "efficiency": "0.5 + 0.25 * (cleanGovernment + (50 + 20 * wgiGovernmentEffectiveness)) / 100",
    "servicesGrowthCap": 1.5,
    "researchPointsPerMonth": "30 * (effectiveResearchUsdBnPerMonth) ^ 0.4"
  },
  "economy": {
    "incomeGroupThresholdsUsd": { "lower_middle": 1150, "upper_middle": 4500, "high": 14000 },
    "taxes": {
      "formula": "k * Y * (t / 100) * (1 - t / tMax) * baseChange * collection   (t and tMax in %)",
      "income":    { "min": 0, "max": 70, "tMax": 130, "defaultRate": { "high": 45, "upper_middle": 35, "lower_middle": 30, "low": 30 }, "defaultK": 0.25 },
      "corporate": { "min": 0, "max": 50, "tMax": 70,  "defaultRate": { "high": 24, "upper_middle": 25, "lower_middle": 27, "low": 30 }, "defaultK": 0.10, "growthPerPt": -0.05, "growthDelayMonths": 12 },
      "vat":       { "min": 0, "max": 30, "tMax": 60,  "defaultRate": { "high": 20, "upper_middle": 15, "lower_middle": 14, "low": 16 }, "defaultK": 0.40, "inflationShockPerPt": 0.6 }
    },
    "personalShareOfIncomeTaxes": { "high": 0.70, "upper_middle": 0.40, "lower_middle": 0.35, "low": 0.35 },
    "revenueShareDefaults": {
      "incomeTaxes": { "high": 36, "upper_middle": 25, "lower_middle": 22, "low": 18 },
      "goodsServices": { "high": 28, "upper_middle": 35, "lower_middle": 38, "low": 38 },
      "trade": { "high": 1, "upper_middle": 3, "lower_middle": 8, "low": 15 },
      "social": { "high": 25, "upper_middle": 12, "lower_middle": 5, "low": 2 }
    },
    "resourceRentStateShare": 0.35, "maxKnownRevenueShare": 0.95,
    "collection": "1 + 0.5 * (efficiency - efficiency0) + 0.002 * (stability - stability0)",
    "revenueDefaultsPctGdp": { "high": 38, "upper_middle": 27, "lower_middle": 19, "low": 15 },
    "interestDefaultPct": { "high": 2.5, "upper_middle": 5.0, "lower_middle": 6.0, "low": 3.0 },
    "interestMaxShareOfRevenue": 0.30,
    "interestNew": "i0 + 0.04 * max(0, B - B0 - 10) + 0.4 * (min(pi, 20) - min(pi0, 20)), min 0.5",
    "interestAvgMoveMonths": 36,
    "debtErosionInflationCap": 20,
    "growth": { "trendStartMin": -2.5, "trendStartMax": 7.0, "trendToPotentialPerYear": 0.10, "potential": "1.5 + 4 * (1 - min(1, gdpPerPerson / 50000))", "cycleDecay": 0.9, "cycleShock": 0.3, "demandCoef": 0.3, "demandCap": 1.5, "stabilityCoef": 0.04, "stabilityMin": -2.0, "stabilityMax": 0.5, "clampMin": -15, "clampMax": 12 },
    "war": { "own_soil": -2.0, "civil": -3.0, "abroad": -0.5, "maxTotal": -4.0, "inflationGoalExtra": 3.0, "zoneInfraLossPerMonth": 0.05, "zoneInfraMaxLoss": 2.0 },
    "inflation": { "cbGoal": { "high": 2.0, "upper_middle": 3.0, "lower_middle": 4.0, "low": 5.0 }, "anchorMove": 0.02, "gapCoef": 0.3, "deficitCoef": 0.25, "coreMoveMonths": 6, "shockDecay": 0.85, "fuelPassThrough": 8, "min": -5, "max": 300 },
    "unemployment": { "gapCoef": 0.4, "moveMonths": 6, "naturalMoveMonths": 18, "vocationalLogCoef": 1.0, "min": 1, "max": 40 },
    "ageing": { "oldShareDefault": { "high": 0.18, "upper_middle": 0.10, "lower_middle": 0.06, "low": 0.03 }, "oldShareRisePtsPerYear": { "high": 0.30, "upper_middle": 0.35, "lower_middle": 0.15, "low": 0.05 } },
    "oil": { "start": 75, "startNote": "to verify", "longRun": 75, "pull": 0.05, "shock": 0.08, "min": 30, "max": 160 },
    "province": { "infraCoef": 0.15, "urbanCoefPerPct": 0.01, "catchUpCoef": 0.5, "catchUpMax": 1.0, "transferRatioMax": 2.0, "migrationCoef": 0.5, "infraMoveMonths": 12 },
    "autopilot": { "everyMonths": 3, "deficitTarget": 3.0, "glidePtsPerYear": 1.0, "deadband": 0.25, "maxFixPerQuarter": 0.5, "cutShare": 0.667, "vatStepMax": 1.0, "vatMax": 25, "incomeTaxMax": 50, "giveBackBelow": 1.0, "giveBackPerQuarter": 0.25 },
    "missingGdpPlaceholderPerPerson": 1500
  }
}
```

### 3.17 Resources and trade routes (built in Stage 6 step 3)

Code `game/src/sim/resources/`, data `game/data/resources.json` (sources: data-notes.md §9), screens `game/src/ui/trade.ts`.
Seven resources: oil, natural gas, coal, iron ore, nickel & critical minerals, grain, chips.

- **Production** comes from provinces: named deposits (share of national output) and the rest spread by rural
  population (chips by GDP). Occupied provinces give 60% to the occupier, war zones 50%; mines add 20% each. A
  constant per country makes 1 January 2025 equal the data. Capacity grows by a trend plus investment when prices
  are high (+12% a year per +100% price). **Use** = start use × (GDP / GDP₀)^income elasticity (grain: people ×
  income per person^0.15), × price^−demand elasticity.
- **World price index** per resource (1 = start): target = (world demand ÷ supply that can reach a buyer ÷ the start
  ratio)^(1 / (supply + demand elasticity)), moving 35% of the way each month, limited to 0.4–4. Supply that cannot
  reach anyone (banned, stranded by sanctions or blockades) does not count.
- **Trade:** surplus countries export to deficit ones. Preference weight = 1 + 1.0 trade deal + 0.6 land neighbour +
  0.5 EU + 0.5 × relations/100 (min 0.15) × (1 − export tax)². Sanctions (either way) and war block a pair; a naval
  blockade (extra since the start) cuts sea trade of either side; land neighbours still trade. First 10 rounds of
  "market pressure" (sellers wanted by many look dearer, so buyers with choices go elsewhere), then 6 rounds of
  proportional fitting. Shortage = unmet share of use.
- **Effects (all vs the start):** growth term "Resources and trade" = the change of a smoothed GDP level
  (0.35 × change in (sold − use) × price ÷ GDP, over 4 months) + processing at home (45% of the banned ore and iron
  surplus value, over 36 months) − shortages (points per 100% shortage × dependence: oil 6, chips 4, gas 3, grain 3,
  coal 2, iron 1.5, minerals 1; total max −5); approval −30 × extra grain shortage −15 × extra energy shortage,
  stability −15 / −8; land attack × (1 − 0.5 × extra oil shortage) (defence half of that); grain price changes feed
  inflation (share of the basket H 12%, UM 20%, LM 30%, L 35%, half passed on); export taxes add to tariff revenue.
- **Player levers:** per resource: open, export tax 10 / 25 / 50%, or ban. A new ban costs relations with the buyers
  (2 + 20 × their lost share, max 10, fading). **AI:** poorer grain exporters may ban grain exports when grain is 40%
  above the start price (lifted below +15% after 6 months); a country with a new vital shortage looks for a trade deal
  with a seller and may lift its own sanctions on a seller of oil, gas or grain (not on a war enemy).
- **Mines or oil/gas wells** (regional project, Energy grid line, US$1.5 bn base, 30 months): only on a named deposit,
  +20% output there (halved for each repeat).

