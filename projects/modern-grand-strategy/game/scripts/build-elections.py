# Builds game/data/elections.json (Stage 3 politics): region, term length and next election per country.
# Run: python3 scripts/build-elections.py  (from game/). Real schedules are listed in KNOWN (as known on
# 1 Jan 2025, the game's start; snap elections called later are NOT included). Everything else is a
# default by government type with a spread-out first date, marked "estimated": true.
import json, zlib, os

HERE = os.path.dirname(os.path.abspath(__file__))
countries = json.load(open(os.path.join(HERE, '../public/data/countries.json')))['countries']
NON_DEMOCRACY = json.load(open(os.path.join(HERE, '../data/economy-rules.json')))['nonDemocracyGovTypes']

TERM_DEFAULT = {'presidential': 5, 'semi_presidential': 5, 'parliamentary': 4, 'constitutional_monarchy': 4, 'directorial': 4}

# id: (next election 'YYYY-MM', term years, estimated?)   estimated = the latest legal date, not a set date.
KNOWN = {
    'USA': ('2028-11', 4, False), 'DEU': ('2025-02', 4, False), 'CAN': ('2025-10', 4, False), 'AUS': ('2025-05', 3, True),
    'GBR': ('2029-07', 5, True), 'FRA': ('2027-04', 5, False), 'JPN': ('2028-10', 4, True), 'IND': ('2029-05', 5, True),
    'IDN': ('2029-02', 5, False), 'BRA': ('2026-10', 4, False), 'MEX': ('2030-06', 6, False), 'KOR': ('2027-03', 5, False),
    'PHL': ('2028-05', 6, False), 'ARG': ('2027-10', 4, False), 'CHL': ('2025-11', 4, False), 'COL': ('2026-05', 4, False),
    'PER': ('2026-04', 5, False), 'ECU': ('2025-02', 4, False), 'BOL': ('2025-08', 5, False), 'URY': ('2029-10', 5, False),
    'PRY': ('2028-04', 5, False), 'POL': ('2027-10', 4, True), 'ROU': ('2025-05', 5, True), 'PRT': ('2028-01', 4, True),
    'ESP': ('2027-07', 4, True), 'ITA': ('2027-09', 5, True), 'NLD': ('2028-03', 4, True), 'BEL': ('2029-06', 5, False),
    'AUT': ('2029-09', 5, True), 'CZE': ('2025-10', 4, False), 'HUN': ('2026-04', 4, False), 'SVK': ('2027-09', 4, True),
    'SWE': ('2026-09', 4, False), 'NOR': ('2025-09', 4, False), 'DNK': ('2026-10', 4, True), 'FIN': ('2027-04', 4, False),
    'IRL': ('2029-11', 5, True), 'GRC': ('2027-06', 4, True), 'TUR': ('2028-05', 5, False), 'ISR': ('2026-10', 4, False),
    'NZL': ('2026-11', 3, True), 'ZAF': ('2029-05', 5, True), 'NGA': ('2027-02', 4, False), 'KEN': ('2027-08', 5, False),
    'GHA': ('2028-12', 4, False), 'TWN': ('2028-01', 4, False), 'LKA': ('2029-09', 5, True), 'PAK': ('2029-02', 5, True),
    'MYS': ('2027-12', 5, True), 'THA': ('2027-05', 4, True), 'SGP': ('2025-11', 5, True), 'RUS': ('2030-03', 6, False),
    'EGY': ('2029-12', 6, True), 'ISL': ('2028-11', 4, True), 'LTU': ('2028-10', 4, False), 'LVA': ('2026-10', 4, False),
    'EST': ('2027-03', 4, False), 'HRV': ('2028-04', 4, True), 'SVN': ('2026-04', 4, True), 'CHE': ('2027-10', 4, False),
    'LUX': ('2028-10', 5, False), 'MNG': ('2028-06', 4, False), 'GEO': ('2028-10', 4, False), 'ARM': ('2026-06', 5, False),
    'CYP': ('2028-02', 5, False), 'MLT': ('2027-06', 5, True), 'JAM': ('2025-09', 5, True),
}
# Two main parties where we are confident; the spelling matches leaders.json. A losing incumbent
# hands over to the other one; otherwise the winner is a generic "opposition".
PARTIES = {
    'USA': ['Democratic Party', 'Republican Party'], 'GBR': ['Labour Party', 'Conservative Party'],
    'AUS': ['Australian Labor Party', 'Liberal–National Coalition'], 'CAN': ['Liberal Party of Canada', 'Conservative Party of Canada'],
    'DEU': ['Social Democratic Party (SPD)', 'Christian Democratic Union (CDU)'], 'NZL': ['National Party', 'Labour Party'],
    'TWN': ['Democratic Progressive Party', 'Kuomintang (KMT)'], 'JPN': ['Liberal Democratic Party', 'Constitutional Democratic Party'],
    'ESP': ["Spanish Socialist Workers' Party (PSOE)", "People's Party (PP)"], 'IND': ['Bharatiya Janata Party', 'Indian National Congress'],
    'ZAF': ['African National Congress', 'Democratic Alliance'],
}

# Main opposition party as of 1 Jan 2025 (our estimate): it takes over when the government loses.
OPPOSITION = {
    'IDN': 'PDI-P', 'BRA': 'Liberal Party (PL)', 'MEX': 'National Action Party (PAN)', 'KOR': 'Democratic Party of Korea',
    'TUR': "Republican People's Party (CHP)", 'POL': 'Law and Justice (PiS)', 'ITA': 'Democratic Party (PD)',
}
# Electoral autocracies (estimate, from Freedom House 'Not Free' ratings): they hold elections, but the
# ruling side always wins, so the vote is not competitive (no leader change from an election).
NON_COMPETITIVE = {
    'AZE', 'BLR', 'BDI', 'CAF', 'CMR', 'COG', 'DJI', 'DZA', 'EGY', 'GNQ', 'KAZ', 'KHM', 'NIC', 'RUS', 'RWA',
    'SSD', 'TCD', 'TGO', 'TJK', 'TKM', 'UGA', 'UZB', 'VEN', 'ZWE',
}

SOUTH_AMERICA = {'ARG', 'BOL', 'BRA', 'CHL', 'COL', 'ECU', 'GUY', 'PRY', 'PER', 'SUR', 'URY', 'VEN'}
ASIA_OVERRIDE = {'TUR', 'GEO', 'ARM', 'AZE', 'CYP', 'CYN', 'KAZ', 'ISR', 'PSE', 'JOR', 'LBN', 'SYR', 'SAU', 'YEM', 'OMN', 'ARE', 'QAT', 'BHR', 'KWT', 'IRQ', 'IRN'}

def region(c):
    cap = c.get('capital')
    lon, lat = (cap['lon'], cap['lat']) if cap else (c['label']['x'], -c['label']['y'])
    i = c['id']
    if i in SOUTH_AMERICA: return 'South America'
    if lon < -25 and lon > -140: return 'North America'
    if lon >= 140 or lon <= -140 or (lon > 110 and lat < -10) or (lon >= 130 and lat < 20): return 'Oceania'
    if i in ASIA_OVERRIDE: return 'Asia'
    if i == 'MLT' or (-25 <= lon <= 50 and lat >= 37.5): return 'Europe'
    if i in ('MUS', 'SYC') or (-25 <= lon <= 52 and lat < 37.5): return 'Africa'
    return 'Asia'

out = {}
for c in sorted(countries, key=lambda x: x['id']):
    gt = (c.get('leader') or {}).get('govType')
    e = {'region': region(c)}
    if gt and gt not in NON_DEMOCRACY:
        if c['id'] in KNOWN:
            nxt, term, est = KNOWN[c['id']]
        else:
            term = TERM_DEFAULT.get(gt, 4)
            m = 1 + zlib.crc32(c['id'].encode()) % (term * 12)  # 1 .. term*12 months after Jan 2025
            nxt = f'{2025 + m // 12}-{m % 12 + 1:02d}'
            est = True
        e.update({'termYears': term, 'next': nxt, 'estimated': est})
        if c['id'] in PARTIES: e['parties'] = PARTIES[c['id']]
        if c['id'] in OPPOSITION: e['opposition'] = OPPOSITION[c['id']]
        if c['id'] in NON_COMPETITIVE: e['competitive'] = False
    out[c['id']] = e

doc = {
    'about': 'Daulat Stage 3 elections (design §3.16). next = month of the next national election that decides the head of government, as known on 1 Jan 2025 (snap elections called later are not included). estimated = default by government type (presidential/semi-presidential 5 years, parliamentary/monarchy/directorial 4) with a spread-out first date, or the latest legal date. Non-democracies (economy-rules nonDemocracyGovTypes) have no entry fields beyond region. opposition = main opposition party as of 1 Jan 2025 (estimate). competitive = false: electoral autocracy (estimate from Freedom House Not Free ratings), the ruling side always wins. region = Natural Earth-style continent worked out from the capital (scripts/build-elections.py).',
    'rules': {'incumbentMid': 48, 'incumbentScale': 6, 'honeymoonTarget': 55, 'honeymoonShare': 0.7, 'honeymoonFadeMonths': 12, 'postponeWhenWarKinds': ['own_soil', 'civil'], 'postponeMonths': 12},
    'countries': out,
}
json.dump(doc, open(os.path.join(HERE, '../data/elections.json'), 'w'), indent=1, ensure_ascii=False)
from collections import Counter
print(Counter(v['region'] for v in out.values()), sum('next' in v for v in out.values()), sum(v.get('estimated') is False for v in out.values()))
