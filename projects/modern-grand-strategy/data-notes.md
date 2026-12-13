# Daulat: data notes (Stage 2)

Written by the data researcher on 3 December 2026. Game start: **1 January 2025**.
Rule used everywhere: the latest figure for the period before the start date (economy years 2015–2024),
with its year and source stored next to it. Missing figures are `null` with a written reason.
Estimates are marked `estimated` and counted below.

Rebuild everything with `npm run data` in `game/` (needs curl and unzip; first run downloads about
0.7 GB into the git-ignored `game/scripts/.cache/`). Processed output: `game/public/data/`
(provinces.topo.json 2.03 MB, countries.json 0.90 MB, meta.json 0.01 MB; total 2.94 MB, limit 10 MB).

## 1. Real vs estimated at a glance

| Data | Real (sourced) | Estimated | Missing (null + reason) |
|---|---|---|---|
| Province population (2,476) | 2,413 GHSL grid shares + 33 official (Indonesia, BPS) + 30 one-province countries | 0 | 0 (16 provinces have 0 people, with a reason) |
| Province GDP (2,476) | 1,551 regional GDP data + 858 modelled by Kummu et al. + 26 one-province countries | 26 (population share) | 15 (country has no GDP figure) |
| Province urban share, coast | all 2,476 (computed from GHSL and Natural Earth) | 0 | 0 |
| Province infrastructure 1–10 | 0 | all 2,476 (formula, see §3) | 0 |
| VAT / sales tax (200) | 187 (Wikipedia + hand checks) | 13 | 0 |
| Top income tax (200) | 38 OECD + 115 secondary | 47 | 0 |
| Corporate tax (200) | 129 OECD + 66 secondary | 5 | 0 |
| Fuel subsidies (200) | 168 (IMF) | 0 | 32 |
| Leaders (200) | 199 named, all checked | 0 | 1 (Western Sahara, disputed) |
| Wars (4) | 4, all checked | — | — |

Country indicators (World Bank unless noted; number of countries with a value out of 200):

| Field | WB code | Countries | Years |
|---|---|---|---|
| healthSpendPctGdp (government health spending) | SH.XPD.GHED.GD.ZS | 193 | 2021–2024 |
| educationSpendPctGdp | SE.XPD.TOTL.GD.ZS | 180 | 2016–2024 |
| rndSpendPctGdp | GB.XPD.RSDV.GD.ZS | 130 | 2015–2024 |
| taxIncomePctRevenue (income, profits, capital gains) | GC.TAX.YPKG.RV.ZS | 147 | 2015–2024 |
| taxGoodsPctRevenue (goods and services) | GC.TAX.GSRV.RV.ZS | 149 | 2015–2024 |
| taxTradePctRevenue | GC.TAX.INTT.RV.ZS | 128 | 2015–2024 |
| socialContribPctRevenue | GC.REV.SOCL.ZS | 97 | 2015–2024 |
| otherTaxPctRevenue | GC.TAX.OTHR.RV.ZS | 139 | 2015–2024 |
| interestPctRevenue | GC.XPN.INTP.RV.ZS | 149 | 2015–2024 |
| resourceRentsPctGdp / oilRentsPctGdp / gasRentsPctGdp | NY.GDP.TOTL.RT.ZS / NY.GDP.PETR.RT.ZS / NY.GDP.NGAS.RT.ZS | 192 / 184 / 184 | 2015–**2021** (series ends in 2021) |
| gini | SI.POV.GINI | 151 | 2015–2024 |
| povertyPct (below $3.00 a day, 2021 PPP) | SI.POV.DDAY | 151 | 2015–2024 |
| lifeExpectancy | SP.DYN.LE00.IN | 195 | 2024 |
| urbanPct | SP.URB.TOTL.IN.ZS | 195 | 2024 |
| exportsPctGdp / importsPctGdp | NE.EXP.GNFS.ZS / NE.IMP.GNFS.ZS | 173 | 2015–2024 |
| popGrowthPct | SP.POP.GROW (+ IMF for Taiwan) | 196 | 2024 |
| age65PlusPct / age0to14Pct | SP.POP.65UP.TO.ZS / SP.POP.0014.TO.ZS | 195 | 2024 |
| agricultureEmploymentPct (ILO modelled) | SL.AGR.EMPL.ZS | 179 | 2021–2024 |
| govEffectiveness / controlOfCorruption / politicalStability (WGI, −2.5…+2.5) | GOV_WGI_GE.EST / GOV_WGI_CC.EST / GOV_WGI_PV.EST | 196 | 2024 |
| incomeGroup (World Bank classification) | country API | 195 | current classification |

World figure: Brent oil **$74.58** a barrel on 31 December 2024 (last trading day before the start;
December 2024 average $73.86; 2024 average $80.52), in `countries.json` → `world.oilPrice`.

## 2. Sources and licences

"Credit required" means the licence requires attribution in the game's Data & credits screen.

| # | Source | URL | Licence | Year / version | Used for | Credit required? |
|---|---|---|---|---|---|---|
| 1 | Natural Earth 1:10m: admin-1, admin-0, populated places, **coastline** | https://www.naturalearthdata.com/ (files from github.com/nvkelso/natural-earth-vector) | Public domain | v5.x | provinces, countries, cities, coasts | No (optional "Map: Natural Earth") |
| 2 | World Bank, World Development Indicators (bulk file WDI_CSV.zip) | https://databank.worldbank.org/data/download/WDI_CSV.zip | CC BY 4.0 | file of 16 Nov 2026; values 2015–2024 | country indicators above | **Yes**: "World Bank (CC BY 4.0)". Original sources inside WDI: WHO GHED (health), UNESCO UIS (education, R&D), IMF GFS (tax structure, interest), ILO (agriculture jobs), UN WPP (population, ages, life expectancy, urban), SIPRI (military) |
| 3 | Worldwide Governance Indicators (bulk file WGI_CSV.zip) | https://www.worldbank.org/en/publication/worldwide-governance-indicators | CC BY 4.0 | 2024 values | efficiency and stability | **Yes**: "Worldwide Governance Indicators, World Bank (CC BY 4.0)" |
| 4 | World Bank country API (income groups) | https://api.worldbank.org/v2/country | CC BY 4.0 | current | income-group defaults | covered by #2 |
| 5 | IMF World Economic Outlook (DataMapper API) | https://www.imf.org/external/datamapper | IMF copyright and usage terms: free use with attribution; **commercial reuse needs IMF permission** | latest WEO at download time | Taiwan population growth (and Stage 1 budget data) | **Yes**: "IMF" |
| 6 | IMF Fossil Fuel Subsidies Data: 2023 Update (Black, Liu, Parry, Vernon), via the IMF Climate Change Indicators Dashboard | https://climatedata.imf.org/datasets/d48cfd2124954fb0900cef95f2db2724 | IMF terms (as #5) | 2021–2024 (2024 is an IMF projection) | fuel subsidies (explicit, % of GDP) | **Yes**: "IMF Fossil Fuel Subsidies Data (2023 update)". Check with the IMF before any commercial release |
| 7 | GHSL GHS-POP R2023A, epoch 2025, 30 arc-seconds, WGS84 (European Commission, Joint Research Centre) | https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_POP_GLOBE_R2023A/ | CC BY 4.0 ("(c) European Union, 1995-2026"; reuse allowed with credit, changes indicated) | 2025 epoch (a projection, published 2023) | province population shares, urban share | **Yes**: "Population grid: GHSL, European Commission JRC (CC BY 4.0), aggregated to provinces" |
| 8 | Kummu, Kosonen & Masoumzadeh Sayyar: gridded GDP per capita (PPP), Zenodo record 18429133 (newest version; paper in Scientific Data 12:178, 2025) | https://zenodo.org/records/18429133 | CC BY 4.0 | band for 2024 | province GDP shares | **Yes**: "GDP grid: Kummu et al. (CC BY 4.0)" |
| 9 | OECD Corporate Tax Statistics (combined statutory CIT) and OECD Tax Database (top statutory PIT), SDMX API | https://www.oecd.org/en/data/datasets/corporate-tax-statistics-database.html | CC BY 4.0 | latest up to 2025 | corporate and top income tax | **Yes**: "OECD (CC BY 4.0)" |
| 10 | Wikipedia, "List of countries by tax rates" (revision 1266266527, 30 Dec 2024) and "Value-added tax" (revision 1270402529, 19 Jan 2025) | https://en.wikipedia.org/w/index.php?title=List_of_countries_by_tax_rates&oldid=1266266527 | CC BY-SA 4.0 | as listed | VAT everywhere; income and corporate tax where OECD has none | **Yes**: "Wikipedia contributors (CC BY-SA 4.0)". We use single numbers (facts), not text |
| 11 | Hand checks in `game/data/tax-overrides.json` (14 countries): Wikipedia (current revisions, "Taxation in Russia"), PwC Worldwide Tax Summaries (facts only), Kiribati VAT Act 2013 (PacLII), OECD Consumption Tax Trends 2024 | per entry | per entry; PwC text is not openly licensed, so values that rest **only** on PwC are marked `estimated` | checked 3 Dec 2026 | corrected tax rates | Credit the sources named in each entry |
| 12 | BPS (Statistics Indonesia), mid-2024 province populations, as listed on Wikipedia "Provinces of Indonesia" (revision 1305628751). bps.go.id is blocked from the build environment | https://en.wikipedia.org/w/index.php?title=Provinces_of_Indonesia&oldid=1305628751 | Figures from BPS; Wikipedia table CC BY-SA 4.0 | mid-2024 | Indonesian province populations | **Yes**: "BPS-Statistics Indonesia, via Wikipedia" |
| 13 | Vatican City State, population page (764 residents, 2023) | https://www.vaticanstate.va/it/stato-governo/note-generali/popolazione.html | Fact from an official site | 2023 | Vatican population (too small for the grid) | Mention the source |
| 14 | U.S. Energy Information Administration, Europe Brent spot price FOB (daily), via FRED series DCOILBRENTEU | https://fred.stlouisfed.org/series/DCOILBRENTEU | Public domain (U.S. government data) | 31 Dec 2024 | starting oil price | No (good practice: "EIA") |
| 15 | Leaders: English Wikipedia, "List of state leaders in the 2020s" plus each leader's article | https://en.wikipedia.org/wiki/List_of_state_leaders_in_the_2020s | CC BY-SA 4.0 (facts: names and titles only, no photos) | holders on 1 Jan 2025 | `data/leaders.json` | Wikipedia credit (#10) |
| 16 | Wars: English Wikipedia article for each war (infobox date and combatants) | per entry in `data/wars.json` | CC BY-SA 4.0 (facts only) | checked 3 Dec 2026 | `data/wars.json` | Wikipedia credit (#10) |

Tools added to the build only (not shipped): geotiff 3.0.5 (MIT) to read the GHSL and Kummu grids.

## 3. Methods

**Province population (2025).** The GHSL grid (43,202 × 21,384 cells, about 1 km) is summed inside each
admin-1 shape with a scanline fill. Populated cells that fall just outside every shape (coasts, slivers)
go to the nearest shape within 12 cells. Grid total 8.192 billion: 98.71% inside shapes, 1.24% nearest
shape, 0.056% unassigned (open sea). Each country's provinces are then scaled to its national figure
(World Bank 2024 for most), so they add up exactly.
- Indonesia uses official BPS figures instead (see §4), scaled the same way (×1.0067 to the World Bank total).
- Shared World Bank figures are split by grid share: Somaliland from Somalia (SOL 4,324,744 / SOM
  14,684,407) and Northern Cyprus from Cyprus (CYN 358,892 / CYP 999,390).
- Western Sahara has no World Bank or IMF figure, so it uses the grid sum: 2,856. On this map (Natural
  Earth admin-1 shapes) Western Sahara is the area east of the berm (about 90,700 km²); the areas
  administered by Morocco are drawn as part of Morocco's provinces, so their people are counted there.
  This describes the map's shapes only; the territory's status is disputed.
- 16 provinces get 0 people, reason stored ("uninhabited, or only a few residents, staff or troops"):
  Ashmore and Cartier, Macquarie Island, Coral Sea Islands, Heard and McDonald (AUS); Paracel Islands
  (CHN); Northeast Greenland National Park (DNK); French Southern and Antarctic Lands, Clipperton (FRA);
  British Indian Ocean Territory, Pitcairn Islands, South Georgia (GBR); Auckland Islands (NZL); US Minor
  Outlying Islands (USA); three small "Unnamed" island units (MEX, RUS, VEN). Pitcairn really has a few
  dozen people; the 1 km grid does not record them.

**Province GDP.** Kummu et al. GDP per person (PPP, 2024, 5 arc-minutes) × population gives each
province's share of national GDP, applied to the World Bank 2024 nominal GDP (so provinces add up
exactly). `gdpBasis`: `subnational` (the country reports regional GDP; 89 countries in Kummu's metadata),
`modelled` (Kummu spread national data), `national` (one-province countries), `population` (fewer than
half the people are covered by the GDP grid; population share used, marked estimated; 26 small islands
and territories). 15 provinces have `null` GDP because their country has none: Northern Cyprus, Western
Sahara, North Korea, Somaliland, Vatican City.

**Urban share.** Share of the province's people living in urban clusters on the GHSL grid: cells with at
least 300 people per km² that together hold at least 5,000 people (similar to the EU/UN "degree of
urbanisation" urban-cluster rule). 84,410 clusters worldwide.

**Coast.** A province is coastal if its outer border (an edge not shared with another unit) runs along
the Natural Earth 1:10m coastline for at least 1 km (within 4 km of a coastline point). The Caspian Sea
counts as coast (it is in that coastline file); other lakes do not. 1,065 coastal provinces.

**Infrastructure (estimated, 1–10).** `1 + 9 × (0.65 × GDP score + 0.35 × urban share)`, rounded, where
GDP score = (log10(PPP GDP per person) − 3) / 2 clamped to 0–1 (falls back to nominal GDP per person
when the grid has no value). Every province lists `infrastructure` in `estimated`. Spread:
1:19, 2:39, 3:145, 4:248, 5:297, 6:394, 7:602, 8:441, 9:252, 10:39.

**Tax rates.** Corporate: OECD combined statutory rate first (129 countries), else the Wikipedia list.
Top income tax: OECD top statutory rate first (38; a 0% placeholder for Latvia 2025 is skipped, 2024 used),
else the Wikipedia list. VAT: the "Value-added tax" article's standard rate (revision of 19 January 2025,
because edits on 8 January 2025 corrected a dozen out-of-date rates that were already in force, e.g.
India 18%, Angola 14%, Sri Lanka 18%), else the list. Gaps: median of sourced rates in the same World
Bank income group (marked `estimated`, quality "estimated"). Hand checks (`data/tax-overrides.json`):

| Country | Field | Value | Why |
|---|---|---|---|
| Indonesia | VAT | 11 | Effective rate: 12% statutory from 1 Jan 2025 but charged on 11/12 of the price except for luxury goods |
| Slovakia | VAT | 23 | Raised from 20% on 1 Jan 2025 |
| Israel | VAT | 18 | Raised from 17% on 1 Jan 2025 |
| United States | VAT | 0 | No national VAT or sales tax (state/local sales taxes are not national revenue) |
| Thailand | VAT | 7 | Rate actually charged (law says 10%, cut to 7% by decree) |
| Guyana | VAT | 14 | VAT article out of date (16%) |
| Malaysia | VAT | 10 | Sales tax on goods 10% (service tax 8%) |
| Kyrgyzstan | VAT | 12 | VAT article's 20% has no citation; list gives 12% standard |
| Kiribati | VAT | 12.5 | Has VAT since 2014; Wikipedia's VAT-free table is wrong |
| Tajikistan | VAT | 14 (estimated) | Both Wikipedia tables out of date; OECD reports 14% from 2024 |
| Myanmar | VAT | 5 (estimated) | No VAT; general commercial tax 5% (PwC only) |
| Russia | top income / corporate | 22 / 25 | 2024 law in force from 1 Jan 2025 |
| Sudan | corporate | 15 | Rate for most companies (parser had taken the 5% special rate) |
| Belarus | top income | estimated | Wikipedia's 43.37% included social security, so dropped |

Countries with VAT 0 in the data: Afghanistan, Brunei, Micronesia, Iraq, Kuwait, Libya, Nauru, Qatar,
Solomon Islands, San Marino, Somalia, São Tomé and Príncipe, Syria, Timor-Leste, Tuvalu, United States,
Vatican City. Most come from Wikipedia's "VAT-free" table, which says "as of January 2022" and is marked
"citation needed"; apart from Brunei, Libya and the US (also shown without VAT in PwC's chart) they
were **not** independently checked. Some of these have other sales taxes (e.g. Iraq on some goods).

**Fuel subsidies.** IMF explicit fossil-fuel subsidies, % of GDP: 2024 value (an IMF projection) plus
the petroleum part and the 2022 value. Indonesia: 3.41% of GDP in 2024 (petroleum 1.10%; 6.22% in 2022).
32 countries have none in the IMF file: null with a reason.

## 4. Indonesia check (province population)

Reference: BPS mid-2024, from Wikipedia "Provinces of Indonesia" (revision 1305628751). The game map uses
the older province borders, so newer provinces are added together: East Kalimantan = East + North
Kalimantan; Papua = Papua + Central + Highland + South Papua; West Papua = West Papua + Southwest Papua.

**Result: the GHSL method failed the 10% check for 15 of 33 provinces**, so Indonesia now uses the BPS
figures (`data/province-population.json`), scaled to the World Bank 2024 total (283,487,931; BPS sum
281,603,900). Likely reasons for the gap: GHSL's 2025 layer is a projection from older census inputs
(Papua's raw grid sum is 7.26 million against 4.54 million in BPS), and the simplified Natural Earth
shapes move people across borders in dense areas (the game's Jakarta shape is about 819 km², against
about 661 km² official). The test in `game/tests/data.test.ts` now guards the BPS table (typos, names);
it no longer tests the grid method for Indonesia.

| Province | BPS mid-2024 | GHSL method (scaled) | GHSL vs BPS | >10%? | Game now | Game vs BPS | GDP (US$ bn) | GDP per person (US$) |
|---|---|---|---|---|---|---|---|---|
| West Java | 50,345,200 | 52,855,888 | +5.0% | no | 50,682,027 | +0.7% | 181.7 | 3,586 |
| East Java | 41,814,500 | 38,788,167 | -7.2% | no | 42,094,254 | +0.7% | 202.9 | 4,819 |
| Central Java | 37,892,300 | 32,409,247 | -14.5% | yes | 38,145,813 | +0.7% | 120.6 | 3,161 |
| North Sumatra | 15,588,500 | 14,606,280 | -6.3% | no | 15,692,793 | +0.7% | 67.2 | 4,283 |
| Banten | 12,431,400 | 14,253,493 | +14.7% | yes | 12,514,571 | +0.7% | 55.0 | 4,395 |
| Jakarta | 10,684,900 | 13,106,588 | +22.7% | yes | 10,756,386 | +0.7% | 207.5 | 19,290 |
| South Sulawesi | 9,463,400 | 9,219,001 | -2.6% | no | 9,526,714 | +0.7% | 46.3 | 4,860 |
| Lampung | 9,419,600 | 8,622,537 | -8.5% | no | 9,482,620 | +0.7% | 33.9 | 3,574 |
| South Sumatra | 8,837,300 | 8,126,698 | -8.0% | no | 8,896,425 | +0.7% | 43.1 | 4,841 |
| Riau | 6,728,100 | 8,647,961 | +28.5% | yes | 6,773,113 | +0.7% | 75.2 | 11,096 |
| West Sumatra | 5,836,200 | 5,505,411 | -5.7% | no | 5,875,246 | +0.7% | 22.1 | 3,761 |
| West Kalimantan | 5,695,500 | 5,174,503 | -9.1% | no | 5,733,605 | +0.7% | 15.5 | 2,708 |
| East Nusa Tenggara | 5,656,000 | 5,738,891 | +1.5% | no | 5,693,841 | +0.7% | 9.6 | 1,681 |
| West Nusa Tenggara | 5,646,000 | 5,260,902 | -6.8% | no | 5,683,774 | +0.7% | 11.8 | 2,081 |
| Aceh | 5,554,800 | 4,617,026 | -16.9% | yes | 5,591,964 | +0.7% | 16.3 | 2,914 |
| East Kalimantan (+ North) | 4,785,700 | 5,411,070 | +13.1% | yes | 4,817,718 | +0.7% | 74.4 | 15,450 |
| Papua (4 provinces) | 4,542,600 | 7,314,693 | +61.0% | yes | 4,572,992 | +0.7% | 20.9 | 4,561 |
| Bali | 4,433,300 | 4,888,054 | +10.3% | yes | 4,462,960 | +0.7% | 19.0 | 4,254 |
| South Kalimantan | 4,273,400 | 4,476,482 | +4.8% | no | 4,301,991 | +0.7% | 16.7 | 3,893 |
| Yogyakarta | 3,759,500 | 3,725,690 | -0.9% | no | 3,784,652 | +0.7% | 14.7 | 3,885 |
| Jambi | 3,724,300 | 4,109,900 | +10.4% | yes | 3,749,217 | +0.7% | 20.6 | 5,507 |
| Central Sulawesi | 3,121,800 | 3,339,223 | +7.0% | no | 3,142,686 | +0.7% | 21.5 | 6,840 |
| Central Kalimantan | 2,809,700 | 2,686,680 | -4.4% | no | 2,828,498 | +0.7% | 14.2 | 5,031 |
| Southeast Sulawesi | 2,793,100 | 3,036,455 | +8.7% | no | 2,811,787 | +0.7% | 11.9 | 4,228 |
| North Sulawesi | 2,701,800 | 2,720,772 | +0.7% | no | 2,719,876 | +0.7% | 12.3 | 4,519 |
| Riau Islands | 2,183,300 | 2,741,931 | +25.6% | yes | 2,197,907 | +0.7% | 22.7 | 10,331 |
| Bengkulu | 2,112,200 | 1,965,016 | -7.0% | no | 2,126,331 | +0.7% | 7.3 | 3,422 |
| Maluku | 1,945,600 | 2,170,758 | +11.6% | yes | 1,958,617 | +0.7% | 3.7 | 1,877 |
| Bangka Belitung Islands | 1,531,500 | 1,719,101 | +12.2% | yes | 1,541,746 | +0.7% | 7.5 | 4,883 |
| West Sulawesi | 1,503,200 | 1,767,610 | +17.6% | yes | 1,513,257 | +0.7% | 4.4 | 2,935 |
| North Maluku | 1,355,600 | 1,708,630 | +26.0% | yes | 1,364,669 | +0.7% | 4.9 | 3,595 |
| Gorontalo | 1,227,800 | 1,302,600 | +6.1% | no | 1,236,014 | +0.7% | 3.9 | 3,173 |
| West Papua (+ Southwest) | 1,205,800 | 1,470,673 | +22.0% | yes | 1,213,867 | +0.7% | 6.9 | 5,717 |
| **Total** | **281,603,900** | **283,487,931** | | **15 of 33** | **283,487,931** | | | |

Indonesia's province GDP is Kummu GDP per person × the BPS population ("subnational" basis). Province GDP
was **not** checked against BPS regional GDP (GRDP); that would be a good next check.

GHSL was not checked against official figures for any other country, so similar errors (10–60% in
fast-growing or remote regions) may exist elsewhere. If another country matters, add its official
table to `data/province-population.json`.

## 5. Leaders (`game/data/leaders.json`)

All 200 entries were checked against "List of state leaders in the 2020s" and each leader's article
for the office holder on 1 January 2025. Every entry now has `verified: true`, a `source` URL and
`checked: "2026-12-03"`. All 197 people already in the file were the right office holders (two names were respelled). 32 entries changed:
- Filled: Tonga (Samiu Vaipulu, Acting Prime Minister on 1 Jan 2025; Aisake Eke from 22 Jan 2025) and
  San Marino (Captains Regent Francesca Civerchia and Dalibor Riccardi).
- Names: Libya "Abdul Hamid Dbeibeh"; Niger "Abdourahamane Tiani".
- Title: Syria "De facto leader (transitional authorities)".
- Parties corrected: Benin, Bulgaria, Northern Cyprus, Haiti, Iran, Marshall Islands, Nauru, Palau,
  Tuvalu, Moldova (all "Independent"); Iraq (Furatayn Movement); Kyrgyzstan (Mekenchil); Uzbekistan
  (UzLiDeP); Yemen (General People's Congress); Botswana (Botswana National Front, in the Umbrella for
  Democratic Change); Latvia (Unity, New Unity alliance); Costa Rica (Independent, elected for the Social
  Democratic Progress Party); Colombia (Humane Colombia, Historic Pact); Mauritania (El Insaf); Libya
  (Libya Future); Mali, Sudan, Guinea ("Independent" instead of "Military"); Gabon, Burkina Faso,
  Myanmar, Niger (party null instead of "Military").
- Western Sahara stays unnamed, with a neutral note: Morocco administers most of the territory; the
  Sahrawi Arab Democratic Republic (Polisario Front, led by Brahim Ghali) claims it and controls the area
  east of the berm.

## 6. Wars (`game/data/wars.json`)

| War | Sides | Start | Kind per country (game classification) | War-zone provinces |
|---|---|---|---|---|
| Russia–Ukraine war | RUS vs UKR (also listed: BLR, PRK) | 2022-02-24 | UKR own_soil; RUS abroad; PRK abroad | UKR: Kharkiv, Luhansk, Donetsk, Zaporizhzhia, Kherson; RUS: Kursk |
| Israel–Hamas war (Gaza war) | ISR vs PSE (fighting side: Hamas, not the Palestinian Authority) | 2023-10-07 | ISR abroad; PSE own_soil | PSE: Gaza |
| Sudanese civil war | SDN (internal: SAF vs RSF) | 2023-04-15 | SDN civil | not listed (many states, moving fronts) |
| Myanmar civil war | MMR (internal: military government vs NUG/PDF and ethnic armed organisations) | 2021-03-25 | MMR civil | not listed (most states and regions) |

Start dates and belligerents come from each article's infobox. The `kind` and war-zone lists are game
classifications for design §3.11 made from the same sources, not judgements; the Games CEO may change
them (for example, Israel could be argued as `own_soil` because of rocket and missile fire on its
territory).

## 7. Gaps and caveats

- **GDP missing** for Northern Cyprus, Western Sahara, North Korea, Somaliland, Vatican City (no World
  Bank or IMF figure).
- **Resource rents** end in 2021 in the World Bank series (newest available).
- **Social contributions** are reported for only 97 countries; R&D spending for 130; tax structure for
  128–149. The rest are null with reasons; design uses income-group defaults.
- **Tax rates from Wikipedia** may miss changes that took effect on 1 January 2025 other than the ones
  fixed above (Wikipedia often lags). 47 top income-tax rates are estimates.
- **IMF data** (WEO, fuel subsidies) may need IMF permission for a commercial release.
- **Georgia and Moldova**: World Bank figures exclude the breakaway regions; the game's provinces are
  scaled to those figures (unchanged from Stage 1).
- **GHSL** was checked only for Indonesia (see §4).
- **Ministry starting split**: real shares are provided for health, education, R&D, interest and (from
  Stage 1) military; other ministries need the designer's income-group defaults.
- **Nusantara progress** (design placeholder 0.25): not set. Facts found (news reports, not checked
  against an official page): the 40 phase-1 packages were 74.87% done on 15 Feb 2024 and 91.4% on
  20 Aug 2024, when all 108 packages were 50.4% done (Public Works Minister Basuki Hadimuljono, reported
  by Antara and VOI); about 92–93% for phase 1 in late 2024 (undated reports). These are phase-1
  figures, not progress on the whole city, so turning them into the game's single number is a design call.
- Licences that need care: Wikipedia is CC BY-SA 4.0 (we take single facts, credit it); IMF terms for
  commercial use; SIPRI (Stage 1) likewise.

## 8. Estimated values (count)

| What | Estimated |
|---|---|
| Province infrastructure | 2,476 (all) |
| Province GDP (population share) | 26 |
| Province population | 0 |
| VAT | 13 (11 income-group medians + Tajikistan + Myanmar) |
| Top income tax | 47 (income-group medians; Belarus after dropping a wrong value) |
| Corporate tax | 5 (income-group medians) |
| Fuel subsidies | 0 (32 null) |
| Country indicators | 0 (all real or null with a reason) |

## 9. Resources and trade (`game/data/resources.json`, Stage 6 step 3, 7 Dec 2026)

**Everything in this file is marked estimated.** No data could be downloaded in this session, so the
production and use tables are rounded figures written from the team's knowledge of the sources below
(latest years before the start: 2023, or 2024 where noted). They should be checked by data-researcher
before anything is published. Seven resources:

| Resource | Unit | Start price | Production / use source (rounded) |
|---|---|---|---|
| Oil | million barrels a day | $75 / barrel (the game's Brent start, $74.58) | Energy Institute Statistical Review of World Energy 2024 (2023, incl. NGLs) |
| Natural gas | bcm a year | $11 / MMBtu (est. LNG / Europe–Asia average) | Energy Institute Statistical Review 2024 (2023) |
| Coal | Mt a year | $110 / t (thermal, est.) | Energy Institute Statistical Review 2024 (2023); IEA Coal 2024 for trade |
| Iron ore | Mt a year | $103 / t (62% Fe fines) | USGS Mineral Commodity Summaries 2025 (2024 usable ore); worldsteel 2024 steel output as a guide to use; China imports ~1.2 bn t |
| Nickel & critical minerals | US$ bn a year at 2024 prices (nickel, lithium, cobalt, rare earths, graphite; copper not included) | index 100 (nickel ~$15,500 / t) | USGS MCS 2025 mine output valued at rough 2024 prices; use by refining, battery and steel industries (IEA Global Critical Minerals Outlook 2024) |
| Grain (food) | Mt of cereals a year (incl. rice paddy) | $220 / t (est.) | FAOSTAT 2023 crop production; USDA PSD 2023/24 for use and trade |
| Semiconductors (chips) | US$ bn a year | index 100 | WSTS / SIA 2024 world sales (~US$630 bn), split by where chips are made and packaged (SIA/BCG 2024, company reports) |

- **Countries in the tables:** 25–70 per resource (all big producers and users). **Countries not in the tables:**
  oil and gas output = 2 × World Bank oil / gas rents (% GDP) × GDP ÷ value of a unit (rents are about half of the
  value of the output, game estimate); grain output = their grain use × (0.3 + farm job share ÷ 0.6), limited to
  0.2–1.05; other output 0. Use = GDP^0.85 × the listed users' average ratio × a factor (oil 1, gas 0.4, coal,
  iron and minerals 0.05, chips 0.3); grain use = people × (0.2 + 0.35 × min(1, GDP per person ÷ 40,000)) tonnes.
  Then all use is scaled so world use = world production on 1 January 2025.
- **Provinces:** shares of national output for the main producers (e.g. Indonesia nickel: Central Sulawesi 45%,
  North Maluku 35%, Southeast Sulawesi 17%; coal: East Kalimantan 50%, South Kalimantan 30%; Saudi oil: Eastern
  95%; Australia iron: Western Australia 97%; Taiwan chips: Tainan, Taichung, Miaoli, Taoyuan, Kaohsiung). Province
  names follow the game map (Natural Earth), so some shares are attached to the nearest map province (e.g. Taiwan's
  Hsinchu fabs, offshore fields to the coastal province). The rest of a country's output is spread over its
  provinces by rural population (chips: by GDP). All shares are game estimates.
- **Known simplifications:** one world price per resource (no regional gas or coal prices); New Caledonia's nickel
  counts for France (dependencies belong to their country); the World Bank rents series ends in 2021.

## 10. Fairer provinces (rework item 4a, 10 Dec 2026; live in `game/public/data/` since item 4b, 11 Dec)

How: `npx tsx scripts/build-fair-split.ts` then `npm run data` (since 4b the fair set is the default and goes to
`public/data/`; `--legacy` builds the old set into `data/legacy/`; needs the caches of `npm run data`; the split pass reads the GHSL grid, ~4 minutes, the first `--fair` build ~6 minutes).
Weight of a province = √(area ÷ 10,000 km²) + 2 × √(people in millions) (design v0.3 §8.2).

- **Split:** 149 Natural Earth admin-1 units with weight > 9 → 430 parts (ceil(weight ÷ 6), max 6). Cut
  lines are straight (k-d split on GHSL 2025 population + area in 0.1° bins), cut from the full-detail
  Natural Earth shapes with mapshaper, then cleaned (slivers) before simplification. List with every
  part's area, people and weight: `game/data/fair/split-plan.json`.
- **Merge:** 46 provinces with weight < 1.2 joined to their lightest land neighbour in the same country
  (`game/data/fair/merge-log.json`). Protected: capitals, Crimea/Sevastopol, Ukraine, Palestine, Israel,
  Russia's front regions, East Kalimantan.
- **Figures:** population = GHSL grid shares scaled to the national figure, as before; GDP = Kummu GDP per
  person shares, as before; Indonesia's official BPS province figures are shared out inside a cut
  province by grid population. Country totals are unchanged (checked in `tests/fair-provinces.test.ts`).
- Output size: provinces.topo.json 2.19 MB (live set 2.03 MB), 115,771 points.

Before (live set) → after (fair set), from `npx tsx scripts/province-stats.ts`:

| | Live (2,476 provinces) | Fair (2,711 provinces) |
|---|---|---|
| Weight p5 / p50 / p95 / p99 / max | 1.02 / 3.47 / 9.83 / 19.19 / 35.99 | 1.33 / 3.83 / 9.49 / 11.67 / 16.37 |
| Provinces with weight > 15 | 56 | 4 (Uttar Pradesh parts) |
| Provinces with weight < 1.2 | 156 | 103 (44 overseas territories; the rest island nations, city-states, small islands) |
| Area p50 / p95 / max (km²) | 14,122 / 198,474 / 3,053,814 | 16,665 / 200,683 / 959,253 |
| Provinces over 500,000 km² | 39 | 29 |
| People p50 / p99 / max | 1.0 M / 50.1 M / 241.6 M | 1.16 M / 24.5 M / 50.3 M |
| Provinces over 30 million people | 51 | 13 |

Worst cases:

| Case | Before | After |
|---|---|---|
| Sakha (Russia) | 1 province, 3.05 M km², weight 19.4 | 4 parts (Yakutsk, Neryungri, Tiksi, Udachny), 0.69–0.85 M km², weight ~9.6 |
| Western Australia | 1 province, 2.53 M km², weight 19.3 | 4 parts (Perth 0.31 M km² / 2.5 M people; Kalgoorlie, Roebourne, Kununurra 0.68–0.80 M km²), weight 8.7–9.3 |
| Australia overall | 16 provinces, max weight 19.3 | 28, max 10.4 |
| Greenland (Denmark) | National Park 0.87 M km² | 2 parts of ~0.43 M km²; Qaasuitsup and Sermersooq (0.58 / 0.54 M km², weight 7.6 / 7.4) stay whole |
| Uttar Pradesh (India) | 241.6 M people, weight 36 | 6 parts of 24–50 M people (weight 11.4–16.4; the 6-part cap) |
| India / China | 37 / 34 provinces, max weight 36.0 / 26.3 | 92 / 108, max 16.4 / 13.6 |
| Russia / Canada / USA / Indonesia | 84 / 13 / 57 / 33 | 94 / 28 / 82 / 41 (all max weight under 11) |
| Tiny pieces | e.g. Fujairah 14 km², Mount Athos, Sejong, Pointe-Noire as provinces | joined: Emirate of Fujairah, Centre Macedonia–Mount Athos, Daejeon–Sejong, Kouilou–Pointe-Noire |
| City-states | Singapore 461 km² (weight 5.1), Monaco, Vatican | unchanged (one-province countries are never merged) |

**Natural cut lines (item 4c, live since run 10, 11 Dec):** `npx tsx scripts/build-fair-split.ts --organic` cuts along
admin-2 borders from geoBoundaries gbOpen (simplified, API `https://www.geoboundaries.org/api/current/gbOpen/<ISO>/ADM2/`,
reachable from cloud sessions; cached in `scripts/.cache/gb/`). Used only where the licence is attribution-only:
AUS, MLI, MMR, NGA, MEX (CC BY 4.0, sources ABS, DNCT, MAP/USAID, GRID3, World Bank), KEN, COD, BRA, BGD, ZAF, IDN, SDN, ARG
(CC BY 3.0 IGO; OCHA/IEBC, RGC, IBGE, BBS, BPS, IGN), NER (CC BY 3.0), USA, BOL, PAK (public domain: Census TIGER,
GeoBolivia, Wikipedia), CHN (ODC PDDL), CAN (Open Government Canada 2.0, StatCan), DEU (DL-DE-BY 2.0, BKG). Not used:
IND, RUS, IRN, ETH (ODbL 1.0, share-alike database licence), SAU (CC BY-SA 2.0), GRL (no ADM2) - these get a seeded
Voronoi mosaic (~320 cells, grouped with a smooth wobble, then rebalanced to within 8% of the mean part weight), which looks organic but is **not** a real border. Result: 106 units cut along admin-2, 43 along the mosaic (the 6 extra: Alberta, Amazonas, Sindh, Nunavut, Northwest Territories, Minas Gerais, where districts left a part without land). Weight max 15.6 (was 16.4), 5 provinces over 15 (Uttar Pradesh / Maharashtra / Punjab parts), biggest area 984,869 km² (Queensland (Mount Isa)). The fair set is simplified at a fixed 3,279 m interval (what 12% gave in 4b). Per-country
record: `game/data/fair/cut-sources.json`. Credited in design.md §6 and the in-game data credits (geoBoundaries, Runfola et al. 2020, PLoS ONE 15(4): e0231866).

Known limits: mosaic cut lines in IND/RUS/IRN/ETH/SAU/GRL are not real borders; big empty areas stay large because weight uses
√area; most of Europe was already even and is unchanged (France 26, UK 33, Netherlands 15 provinces).

## 11. Resource sites (rework item 5a, 11 Dec 2026; data only, the engine reads it from item 5b)

*Since item 5b (run 12) the engine reads this file (`src/sim/resources/sites.ts`): each site's base rate is calibrated so
its start output = `output`; `reserve`, `quality`, `discovered` and `startLevel` become the site's starting state.*

How: `npx tsx scripts/build-sites.ts` (from `game/`) builds `game/data/sites.json` from the committed Wikidata snapshot in
`game/data/site-sources/` in a few seconds; `--fetch` first refreshes the snapshot (two SPARQL queries, ~20 s). Check:
`tests/sites-data.test.ts`.

**What is in it:** 879 discovered sites (592 named real fields/mines, 287 "area" sites) and 300 hidden prospects, for oil,
gas, coal, iron, minerals (nickel, lithium, cobalt, rare earths, graphite) and food (farmland). Chips have no sites (made in
fabs, a processing step, design §3.6). Fields per site: `id`, `resource`, `mineral` (minerals only, when the source names
it), `name`, `named`, `wikidata` (item id), `lon`/`lat`, `province` (id in the 2,711 set), `provinceName`, `country`,
`offshore`, `reserve` + `reserveEstimated`, `lifeYears`, `quality` + `qualityEstimated`, `discovered`, `startLevel`, `share`,
`output` (= share × national output, in the resource's unit), `locationEstimated`. Units per resource are in `units`.

**Reachable / blocked from the cloud build session (checked 11 Dec 2026):**

| Source | Result |
|---|---|
| Wikidata Query Service (query.wikidata.org) | reachable, used |
| USGS MRDS bulk file (mrdata.usgs.gov/mrds/mrds-csv.zip, public domain) | reachable (25.8 MB) but not used: a 1990s–2011 compilation, mostly U.S., many closed or historic mines and no current production status |
| ScienceBase catalogue (sciencebase.gov), USGS pubs (pubs.usgs.gov) | reachable; the USGS "mineral facilities" open-file maps were not used this run (time) - a good later check for mines outside Wikidata |
| Global Energy Monitor (globalenergymonitor.org, api.globalenergymonitor.org) | **blocked** (HTTP 403). GEM's own pages say tracker data is CC BY 4.0 unless noted (some trackers have CC BY-SA / NC parts), and the download needs a form with name and e-mail (reCAPTCHA): not used (blocked, and the office does not send personal details to outside services) |
| NETL EDX (edx.netl.doe.gov), WRI datasets | reachable, not used this run |

**Sources and licences:** Wikidata (CC0 1.0, public domain; credit optional, given in Data & credits as "Wikidata (CC0)");
national output and named province shares from `game/data/resources.json` (§9, estimated); provinces from the live 2,711 set.
No share-alike source used.

**Method:**
1. *Candidates.* Wikidata items that are an oil field, natural gas field or oil-and-gas field (instance of), or a mine
   (instance of mine or a subclass) whose product is coal / lignite / bituminous / metallurgical coal / anthracite, iron ore,
   nickel (ore), lithium (ore), cobalt (ore), rare earth elements or graphite, plus items typed coal mine / iron mine / nickel mine,
   all with coordinates. Dropped (524): an end, dissolution or closure date, a "state of use" other than in use, or an English
   description with words such as former, abandoned, museum, historic, closed, town, lake, island, proposed; plus five checked
   by hand (list `EXCLUDE_NAMES` in the script, with reasons: Zollern II/IV Colliery museum, Prosperity Well No. 7, "Indonesia DSO
   Export", Spindletop, Gongo Soco). Dropped: 171 without a name, 35 not on land and more than 400 km from their country.
2. *Province.* Point-in-polygon against the live provinces; the site's country is the owner of that province (so disputed
   areas follow the game's owner rule, no side taken). Offshore fields (105) keep their real coordinates and are attached
   to the nearest province (≤ 400 km) of the country Wikidata gives (`offshore: true`).
3. *How many sites.* For each country with output in resources.json: n = round(34 × √(world share)), 1–24 (food: 22 ×, 1–12).
   One named site per named province group of resources.json first, then the most-documented items (Wikidata sitelinks).
4. *Area sites (estimated location).* A named province group with ≥ 2% of the country's output but no named site gets one
   "<province> oil area" (etc.) site; a producing country with no named site at all gets 1–3 area sites in its most rural
   provinces (the game's old spreading rule); food sites are the most rural provinces ("<province> farmland"). These sit at a
   seeded point inside the province and are never given a mine or field name.
5. *Shares (neutral start).* Named province groups keep their resources.json share, split over the sites inside (weight
   1 + 0.2 × ln(1 + sitelinks), a mild "better-known = bigger" guess); the rest goes to sites elsewhere; sites outside the
   groups get at least 2% each (max 20% together). Shares are rounded and add to exactly 1 per country and resource, so
   Σ site output = the country's output in resources.json.
6. *Estimates.* `reserve` = output a year (oil × 365 days) × `lifeYears`; life = typical reserve life (oil 45, gas 50, coal 70,
   iron 55, minerals 35 years: game values in the range of published reserves-to-production ratios, not per-site data)
   × 0.6–1.6 (smallest third of a country's sites × 0.3–0.9). Result: lives 11–111 years, median 44; 43 sites under 20 years,
   565 of 742 between 30 and 80 (design §3.4). Food has no reserve. `quality` = 0.75 + 0.35 × seeded hash + 0.3 × size
   (0.6–1.4). `startLevel` = 1 + round(4 × √(site output ÷ biggest site of that resource)) (levels 1: 159, 2: 524, 3: 137,
   4: 36, 5: 23). All three are game estimates; item 5b calibrates the base rate so each site's start output = `output`.
7. *Hidden sites (300).* Split over oil 87, gas 73, coal 50, iron 41, minerals 49 by discovered counts. A country is picked
   with weight √(world share), then evenly one of its provinces that has a discovered site of that resource or lies in a
   named province group; a seeded point inside it. Reserve 0.2–1.0 × that country's median discovered reserve, quality
   0.6–1.2, level 0, share 0. Named "<province> oil area prospect" (not a real place name). Geology tags are still to do (§3.5).

**Counts by resource (discovered / named / hidden, countries) and top 10 countries (discovered sites):**

| Resource | Disc. | Named | Hidden | Countries | Top 10 |
|---|---|---|---|---|---|
| Oil | 215 | 177 | 87 | 58 | USA 15, RUS 14, SAU 12, CHN 11, CAN 10, IRN 8, ARE 7, BRA 7, IRQ 7, ARG 6 |
| Gas | 181 | 124 | 73 | 57 | USA 19, RUS 14, CHN 9, AUS 8, IDN 7, IRN 7, DZA 6, EGY 6, NOR 6, ARG 5 |
| Coal | 123 | 103 | 50 | 36 | CHN 24, IND 12, RUS 12, AUS 8, USA 8, KAZ 5, ZAF 5, DEU 4, IDN 4, POL 4 |
| Iron | 102 | 84 | 41 | 23 | AUS 21, CHN 11, RUS 11, BRA 6, CAN 5, UKR 5, USA 5, ZAF 5, IND 4, SWE 4 |
| Minerals | 121 | 104 | 49 | 26 | CHN 15, AUS 10, COD 9, CAN 8, PHL 8, RUS 8, FRA 7, IDN 7, ZWE 6, BRA 5 |
| Food | 137 | 0 | 0 | 68 | CHN 10, USA 9, IND 8, BRA 5, RUS 5, IDN 4, ARG 3, AUS 3, BGD 3, CAN 3 |

All sites, top 10 countries: CHN 111, RUS 79, USA 79, AUS 71, CAN 44, IND 44, IDN 40, BRA 39, IRN 31, KAZ 23.

**Real vs estimated:** real = names and coordinates of the 592 named sites (Wikidata, as edited by its contributors; not
checked one by one) and the country totals' sources (§9, themselves still estimated). Estimated = every share inside a
country, every reserve, life, quality and level, the location of the 287 area sites and of all 300 prospects.

**Known limits:** Wikidata has no production figures or "producing now" flag for most fields, so a named site may be small
or past its peak (e.g. some U.S. fields famous from history); shares are not real per-field output. Coverage is uneven
(4,900 U.S. oil fields in Wikidata, few in Africa; many Chinese coal mines carry Chinese-script or pinyin names). Copper and
bauxite are not separate resources in resources.json yet, so they have no sites. Better per-site output (USGS mineral
facilities, national statistics, company reports) is a later data job.

## 12. Sea areas (rework item 7a, 13 Dec 2026)

**File:** `game/public/data/sea-areas.json` (388 KB), built by `game/scripts/build-sea-areas.ts` (about 10 s, no
internet once `scripts/.cache/ne_10m_geography_marine_polys.geojson` is there; otherwise it fetches it from
raw.githubusercontent.com/nvkelso/natural-earth-vector).

**Source:** Natural Earth 1:10m physical vectors, *geography_marine_polys* (306 named seas, gulfs, bays, straits,
channels, sounds and oceans). Licence: public domain (naturalearthdata.com terms). Marine Regions (IHO sea areas)
was not used. No share-alike source.

**Method (all deterministic):**
1. A 0.2° grid from 60°S to 84°N. A cell is land when its centre is inside a game province (the 2,711 shapes); sea
   pieces with no named sea in them (lakes) are dropped.
2. Each sea cell takes the smallest Natural Earth polygon it lies in. Pieces under 40,000 km² are dissolved (except
   Sea of Azov, Sea of Marmara, Gulf of Finland, Gulf of Riga); cells with no name grow from the nearest named cell.
3. 15 straits/canals (list in `status.md`, run 19) are discs of 25-70 km around the narrows (positions from standard
   atlases), plus the Natural Earth strait polygon of the same name where there is one (Malacca, Singapore Strait,
   Bab el Mandeb, Bosporus, Dardanelles, Gibraltar, Øresund, Taiwan Strait). Each is linked to the seas at its two
   ends (points in the script), and those two seas are not linked directly.
4. Areas over 4 M km² are split by k-means on the sphere (seeded by farthest points) into parts of about 3 M km².
5. Links: areas whose cells touch; distance = area centre → mean meeting point → other centre (km).
6. Coasts: every point of a coastal province's outline looks at its grid cell and 4 neighbours; the province joins
   every area found (tiny far hits under 2% dropped); main area = most hits. Great Lakes ports (Toronto) join the
   Gulf of Saint Lawrence. War-map sea crossings take the area nearest their midpoint that both coasts touch.
7. Outlines: cell boundaries, Douglas-Peucker 0.12° (0.04° for straits), outer rings only, map units.

**Result:** 211 areas (196 seas/ocean parts, 15 straits/canals), 24,216 outline points; every coastal province has an
area; the graph is connected except the Caspian (closed sea). Sizes: straits 1,000-250,000 km², named seas 36,000 km²
(Azov) to 3.2 M km² (South China Sea), ocean parts 2-4 M km².

**Estimated / our choices:** strait disc positions and radii, the 40,000 km² and 4 M km² thresholds, ocean part
names ("off <country>" = the country with the most coast cells next to the part), link distances.

