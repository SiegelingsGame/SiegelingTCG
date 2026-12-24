# C's grades

Graded with C's own scripts, pictures and films on a private server (`/tmp/claude-0/s/698171045563/scratchpad/c/`), plus a real local Spring server for the shop.

## Round 1

**Total 90/100. Verdict: LOOP** (pass is above 95).

| Area | Score | Why |
|---|---|---|
| Faithful to the brief and the owner's decisions | 22/25 | All fourteen pages, five caves, the four steps, blank/walked/bought, the shops, the corner map and the dock are there and follow the later decisions. Minus 2: the Wildlands' streets leave its island (fix 1). Minus 1: names pop off the world map on the way in, against "no label popping" (fix 3) |
| Correct | 23/25 | Checks, server rules and break attempts below are clean. Minus 1: the dock and slip say Bob is in a cave he is not in (fix 2). Minus 1: names that sit on Bob, or read as another place's (fix 5) |
| Wow | 19/20 | Every realm is its own drawing, known by its coast and silhouette. The island growing out of the world, the dive into a cave and the corner map turning into the page all land. Minus 1: the flat cut edges on Tideglass's waves spoil its one big moment (fix 4) |
| Quality | 13/15 | Tidy at all four sizes, nothing drawn at rest. Minus 1: the owner's own phone size shows the worst of fix 1, and no check looks at it. Minus 1: repeat openings are slower than the build's own rule and notes say (fix 6) |
| Research | 13/15 | 19 sources, honestly marked full or part, and B's cross-check is real. Two spot-checked (NN/g timings, the Oblivion map thread) say what is claimed. Minus 2: the research covers page two of the book; the corner map, maps that fill in, and maps for sale were built with no targeted sources (fix 7) |

### What C checked

- **B's checks, run one at a time:** camera 6, corner 7, local, region and paper map all pass (79, 87, 112, 93 and 108 s). `Campaign*Test` with `GameJavaScriptRegressionTest` passes. `node --check` is clean on every campaign script. Caves, SiegelinQ, saved spots and notification routing checks pass.
- **`campaign-world-detail-check.cjs`:** 14 of 15 pass in a full run. "Wild Siegelings and people stand clear of the ground cover" failed there and passed alone, on this build and on two earlier commits (`32aca807`, `0aaac806`). C did not find out why, and took no points off. B should run the whole file once more.
- **Region pages:** fourteen at 390x844, 320x568, 844x390 and 1920x1080, all rallied. All eight outer realms at sealed, open, visited and bought, at 390.
- **Local maps:** nineteen places, blank and bought, at 390; samples at 320, 844 and 1920. Walked ink from real walks in a town, the city, the Wildlands and a cave, in 3D and flat.
- **Leaks:** DOM, attributes and canvas text read at each step. Sealed, open and visited pages never name the temple or Legendary. Blank local maps name no shop, broker, trader, house or temple. A sealed realm whose map id is forced into the run still shows a sealed page.
- **Server, real, over HTTP:** a map bought outside the shop, a sealed realm's, a nonsense one and an empty one all get the same refusal. Too little gold is refused. Eight purchases at once: one succeeds, seven are told "already", gold goes 20 to 10 once. The map is not in `items`. In the page, three clicks in one turn send one request.
- **Damaged ink:** five kinds of broken record, no error, new ink is written.
- **Rough use:** 150 random taps, dock presses, turns of the phone and pauses while moving: no error, no stuck page or leftover cutout, no page scroll. Six quick open-and-climb-out rounds from the corner map: Bob walks on every time.
- **At rest:** zero canvas calls in 2 s on the world, region and local levels.
- **Turning round in mid-opening** (film of Rootwild): smooth, the island goes back the way it came.
- **Changed tests:** the edits listed in `b-build.md` hide nothing C could find. The gap is one that was never tested: streets against the coast.

### Fix list, by worth

**Needed to pass**

1. **[B] The Wildlands' streets and wagons run over the open sea.** Region page, `streets` in `campaign-region-map-art.js` (about line 297) with the Wildlands page in `campaign-region-map-core.js`.
   - *See it:* open the Wildlands at 390x844. A road runs beside the Rootwild bridge, over the water; another ends in the sea south of the coast; a hamlet and wagons stand on the bridges. At 1920x1080 the roads to Zephyr Reach, Emberfall and Rootwild do the same, with wagons at sea.
   - *Measured, street length more than 6 px outside the coast:* 390: 493 of 1482 px. 320: 35 of 869. 844: 0. 1920: 1485 of 4489. Rootwild, Emberfall and Hollow March: 0 at every size.
   - The owner's decision says to move the streets when they and the coast disagree, and that roads leave on the world map's side.
   - *Done when:* every street stays on the island or meets its bridge, one crossing to each neighbour; no hamlet or wagon is in the water; and a check measures this at six sizes and fails on today's build.
2. **[B] A cave's map says "You're here" when Bob is not.** `flanks()` in `campaign-paper-map.js`, about line 912.
   - *See it:* stand in the Wildlands, open the Wildlands page, choose Mossroot Cavern, press Cave map. The dock reads "You're here" while the slip says Bob has not walked here. Pressing it answers "You are here. Go back to the world map to pick another place."
   - The slip shown after pressing must be right too. The existing check only tries this from Emberfall.
   - *Done when:* the words are true for all five caves with Bob outside, inside that cave, and inside another, and a check covers the three.
3. **[B] World names vanish in one frame on the way in.** `campaign-paper-map.js`, opening a page.
   - *See it:* film a tap on Emberfall. All fourteen names, the Next flag, the rally banner and Bob are there in one frame and gone in the next. On Back the names fade.
   - *Done when:* they fade on the same clock as the move, both ways and when turned round, checked by reading their opacity part-way.
4. **[B] Tideglass's waves are cut off flat as they slide.** `campaign-region-map-outer.js`, `wave0` to `wave2`, about line 107.
   - *See it:* film Tideglass opening or closing at 390. For about 100 ms a plain teal block with a square end shows, and it hangs over the book's edge.
   - *Done when:* no straight end shows and nothing passes the page edge at any point of the move. Look at the other pages' sliding parts the same way.
5. **[B] Names that land on Bob or read as another place's.** `name()` in `campaign-local-map.js`.
   - *See it:* bought Wildlands at 320x568 with Bob by Whisper Hollow: "Frostmoss Meadow" covers Bob and the cave. Bought Dawnhaven at 390x844: "Temple of the First Lantern" lies directly under the House, away from the temple.
   - *Done when:* no name covers Bob, and each name is nearer to its own drawing than to any other, or is left off (it is still spoken). Checked for all nineteen places at six sizes.

**Worth doing, small**

6. **[B] Repeat openings.** C measured 540 to 630 ms on the second and third visit and 400 ms back; first openings 740 to 800 ms. `b-research.md` says 320 and 240, and cites 500 ms as "a real drag". Shorten repeats to about 400 ms, or correct the notes and say why. The dock works from the first frame, so nobody is blocked.
7. **[A] Research for what was added mid-loop.** Four to six sources really read on: maps that fill in and how players judge them; corner maps (what to show, when they distract); sold or found maps and what they should give away; labels on dense small maps (this feeds fix 5). End in advice B can use, naming anything built that the sources argue against.

**Optional, taste**

8. [B] Town local maps have plain ground next to the rich region pages. A few scraps of the realm's scenery would keep the same artist in view.
9. [B] In the shop at 320, "Buy · 25 gold" is greyed with no word that Bob is short of gold.
10. [B] Sanctuary's gate stands on the south wall and is named "The Wildlands", while the bridge to the Wildlands leaves from the north. It is true to the game and to the world map, but puzzling. A path joining the two in plain sight would help.

### Not checked, and what that leaves unknown

- No real phone and no Safari: real frame times, heat, battery, iOS touch feel, safe areas and system fonts are unknown. This machine draws in software. With the processor slowed four times the openings had frames of 130 to 240 ms, which says little about a phone with a graphics chip, but a phone test should come before release.
- No screen reader was listened to; only names, roles and focus were read.
- The browser and the real server were tried separately, not together. The browser's API was mocked.
- `building-cutaway`, `challengers` and `notification-position` checks were not run, as known failures from before.

## Round 2

Graded on `3e3a980d` (maps round 2, `5efc161d`, plus the merge of main). Only the difference was graded, as asked: round 1's list, the owner's two new decisions and two iPhone faults, and one look over all fourteen pages and nineteen local maps at 390. All results below come from C's own scripts and pictures.

| Area | Round 1 | Round 2 | Why points are missing |
|---|---|---|---|
| Faithful | 22/25 | **24/25** | At 320x568 no cave on the Wildlands region page has a name. The owner gave the caves the room the landmarks left, "the same at every size". Fix 1 |
| Correct | 23/25 | **25/25** | No fault found in this round's checks |
| Wow | 19/20 | **19/20** | Town local maps now carry scenery, but are still plainly flatter than the region pages |
| Quality | 13/15 | **14/15** | The goal's rim disc sits on names at the window edge. Fix 2. The camera proof shots still show the old dock. Fix 3 |
| Research | 13/15 | **14/15** | Fourteen new sources, honest about part-reads. No source on corner maps on phones or on shops selling complete maps; A says so and marks that advice as inference |

**Total: 96/100. Verdict: PASS** (above 95)

### Round 1's list

| Item | Result | Evidence |
|---|---|---|
| 1 Streets off the coast | Fixed | 0 px outside at 390, 320, 844 and 1920 on the four pages sampled. It was 493 of 1482 on the Wildlands at 390 |
| 2 Cave words | Fixed | Mossroot with Bob outside, inside it, and inside Cinder Maw: "Not here", "Find Bob", "Not here". The slip agrees each time |
| 3 World names | Fixed | Real-time screen recording: names, Next flag and Bob show part-faded frames on the way in |
| 4 Tideglass waves | Fixed | No square end and nothing over the book's edge, in or back. Ironhold's cogs and Gloamwood's flats look right at rest |
| 5 Names | Fixed | None on Bob in ten spots at 390 and 320. Dawnhaven's temple name is by its temple |
| 6 Repeat time | Fixed | 392 to 442 ms on repeats, 398 to 400 back, first 742 to 799. `b-research.md` now says what is built |
| 7 Research | Done | F1 and R1 read again and they say what A reports. L4's 12.5% and 16.3% are both in the paper's text |
| 8, 9, 10 | Done | Scenery on town maps, "Need 25 gold" at 320, and a path from Sanctuary's gate to its bridge |

### The owner's new decisions

- **Signs:** at 390, 320, 844x390 and 1920 the Wildlands shows no neighbour landmark, on the region page or the local map. Five signs, all named, spoken "Road to ...", pointing along their roads; the goal's sign carries Next. Choosing one shows its road, and Local map opens there. The world map is unchanged.
- **Dock, at all four sizes:** left flank reads "Region map" on local and cave maps, "World map" on a region page, and "Menu" or "Adventure" on the world map, by how it was opened. A move reversed part-way ended with the right words. The centre shows a clear cross, spoken "Close map", and one tap reached the walk from the world, region, local and cave maps and from the middle of a move. The S comes back and opens the menu as before.
- **iPhone faults:** with a 62 px top inset the title starts at 99 px. With the goal off the window a flag on a dark disc is drawn, so the slip's words were true in every case tried.
- **Regressions:** none seen on the pages at 390.

### Tests that were loosened

None was found to hide a fault, judged from B's list and C's pictures; the test code was not read line by line. The rules that now exempt signs or allow one name to be left off match what the owner asked and what the pictures show. The five suites were not rerun; the coordinator reports all 84 checks passing. B's own note stands: pushing `SHORE` past the coast is not caught by a check.

### Fix list (none needed to pass)

1. **[B] Optional. Name the caves at 320.** Wildlands region page, 320x568: all five caves are drawn, spoken and tappable, but unnamed. Hollow Gaze and Mossroot have open ground beside them. *Done when* the caves with room are named and nothing overlaps.
2. **[B] Optional. Rim disc over names.** Bought Wildlands local map, goal Zephyr Reach. At 390 with Bob at 3900,1500 the disc hides the start of "Signpost"; at 320 with Bob at 2500,900 it covers the edge of "Frostmoss Meadow". *Done when* the disc slides along the rim, or a name under it is left off.
3. **[B] Optional. Refresh the `camera-*` and `opening-frames` shots,** which show the old dock.

### Not checked

No real phone or Safari, so the blurred status bar itself was not seen, only the title's position. Purchases on the real server were not repeated.
