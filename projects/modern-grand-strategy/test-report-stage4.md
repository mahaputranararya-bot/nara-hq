# Daulat Stage 4 (land war) playtest — game tester, 6 Dec 2026

**Result: FAIL (2 major gameplay bugs), but no crashes.** `npx vitest run`: 121/121 pass. `npm run build`: OK.
Console: **0 errors** in all runs; only warnings are 4x WebGL "GPU stall due to ReadPixels" (software
graphics, not a game bug). No NaN / undefined / Infinity on screen. Save + reload (page reload) + Continue
mid-war: divisions, battles, occupation, war score identical. Panels do not slow the clock (~128 days per 8 s
at speed 5 with or without the Military/War panel open). Panel open/close ~3 ms. Map frame ~76 ms
(software graphics machine).

Playtest script: scratchpad `pt4.cjs` (PART=U/I/S/R). Screenshot: `screenshots/24-indonesia-malaysia-war.png`.

## Major

1. **USA cannot reach Cuba at all: no sea link from Florida.** As USA, justify on Cuba, declare, run a few
   days, select 6 divisions, right-click any Cuban province -> "No route to Guantánamo". In the military
   map Florida's only neighbours are Alabama and Georgia (no sea links). The war runs 6+ months with 0
   battles and 0 losses; it can only end if the player offers peace. Expected: Florida–Havana/Matanzas sea
   link (about 150 km). Probably other close sea crossings are missing too (check Gulf/Caribbean,
   e.g. Key West, Yucatán–Cuba, Venezuela–Trinidad).
2. **A player country with a big army loses half its economy to a tiny AI army, because the player's
   divisions never defend on their own.** As Indonesia (45 divisions), declare a justified war on Malaysia
   (9–11 divisions), send 6 to Sarawak and 6 to Johor, run 1 year. Malaysia sails into Sumatra and Java and
   takes 12 provinces (all of Sumatra + Banten, West Java, Central Java), right around the 15 Indonesian
   divisions sitting idle in Jakarta. War score −36; battles won/lost only 1/0 in a year. "Take occupied
   provinces" then moves those 12 provinces to Malaysia: Indonesia GDP $1,482B -> $774B, Malaysia
   $440B -> $1,147B. No warning appeared while provinces fell. Expected: idle divisions defend/attack
   adjacent enemies, or at least a toast/alert "Malaysia occupied Riau" so the player can react; a 4x
   smaller army should not take half of Java and Sumatra.
   Same cause in Ukraine: as player, Kherson (1 Ukrainian division) falls to 6 Russian divisions by day ~22.

## Minor

3. **Military panel top cards are broken (1366x768 and 1024x640).** Press M. Labels and numbers run
   together: "Manpower237 thousandof 947 thousand", "Divisions20195 thousand soldiers", and
   "Readiness50fundin…" is cut off at the right edge. Screenshots in scratchpad `u-military-panel.png`,
   `r-1024-m.png`.
4. **Ukraine front freezes after the first month.** Ukraine 2 years at speed 5 (no peace): after Kherson
   falls (day ~22) and Zaporizhzhia (by day ~62, after I moved 2 of its divisions to Donetsk) there are no
   more battles for 2 years (battles 3/1 at day 23 and still 3/1 at day 738). The 6 Russian divisions inside
   Donetsk leave; Russia keeps ~50 divisions in Moscow. Casualties keep coming from attrition (~6k/month,
   approval mod "war_losses" −0.5 per group, so casualties do affect approval). My counter-attack in
   Donetsk had nobody to fight. Expected: an active front (Design: battles of days to weeks).
5. **A Ukrainian division starts inside Russian-held Crimea** (chip "1" next to Russia's "6" in Crimea on
   1 Jan 2025); it loses a battle there in the first days ("Battle lost at Crimea"). Probably a setup mistake.
6. **Right-click move right after declaring war says "No route"** until the game has run one day (the war
   only starts when the game runs). The toast should say "the war has not started yet" instead of
   "only through your own or allied land…".
7. **War panel "Declare war" still shows "No justification: approval −20…" for the country you are already
   at war with** (with "Already at war." under it). Confusing; hide the cost when already at war.
8. **Peace dialog wording when losing:** "Take occupied provinces — They keep the 12 provinces they hold
   (we are losing). Likely accepted" reads like a good option; it is a surrender of half the country. Make
   it clearly red/"You give up 12 provinces ($708B GDP)".
9. **Unit chips cover province names** (e.g. "Kh[1]on", "Do[6][6]", "Zap[3]zhia") and a map chip draws
   over the Military rail button. Cosmetic.

## Works as intended
- Indonesia–Malaysia: "No defence pacts will pull others in"; nobody joined (correct). Approval −5 for 12
  months on declaring, relations −30 with every country (seen in relMod), casualties lower approval.
- Borneo by land (West/East Kalimantan -> Sarawak) and Riau -> Johor by sea both route and move; battle
  won at Sarawak; 6 divisions then held it. No teleports while moving (after peace, units in Sarawak were
  sent home to Jakarta in one jump: by design, decision 13).
- USA: NATO did not join USA's offensive war (correct for defensive pacts). Declare preview for Russia lists
  CSTO + North Korea; for North Korea lists China + Russia. Moving to Moscow while not at war is refused.
- Peace answer matched the dialog prediction; war ended next day.
- 1024x640: War panel, peace dialog, Shift+drag box select (20 selected) all fit; zoom 1 and 12 fine.

## Not tested
- Nuclear capital rule in practice (USA could not reach any enemy capital; Cuba unreachable, Russia war not
  declared). Real-laptop frame rate. Luhansk counter-attack (my selection reused the Donetsk divisions).
