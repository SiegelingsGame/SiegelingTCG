# B's build, round 1, stage 1

## What was built

Tap a place on the World Map and its own pop-up page opens in the same book. **Rootwild** and **Sanctuary City** are drawn in full, all eight sealed realms share one press-out sheet, and the other twelve open pages work with a plain shared town kit.

| File | What it holds |
|---|---|
| `static/js/campaign-region-map.js` (new) | The table of what is there, the spreading of spots, the page and its clock |
| `static/js/campaign-region-map-art.js` (new) | All the art and the hand-made compositions (`SEEDS`) |
| `static/css/campaign-region-map.css` (new) | The page and its tags |
| `static/js/campaign-paper-map.js` | Opening and folding a page, the slip for a landmark, dock, keys, travel hand-over. "Rival Arena" sentence corrected |
| `static/js/campaign-paper-map-art.js` | Pen, scenery and book frame exported as `kit`. World ground compared pixel for pixel: identical |
| `static/js/campaign-adventure-map.js` | `doorPlan` exported, so the pages use the walk's own door positions |
| `static/js/campaign.js` | `where()`: Bob's real spot |
| `campaign.html`, `campaign-area-fixture.html` | New includes and `?v=` bumps |
| `tests/campaign-region-map-check.cjs` (new) | Nine checks |

## Decisions

- A sealed page is opened with an id and a name. It is never given the run, so it cannot leak it.
- The hero of a realm page is the world landmark, standing behind the Knight's square; the temple is its own building to the north.
- The Next flag stands by a landmark only when the run says which: the temple once the realm is rallied, the Knight when his duel or Sigil is due. Otherwise none.
- In the place Bob is in, the right flank reads "You're here" and does nothing.
- Travel drops the page at once and the hop plays on the world map. A refusal leaves the player there with "Try again".
- On the smallest screens the twelve Wildlands hamlets do not all fit as 44 px targets, so there they are drawn and cannot be tapped.
- On the smallest phones the House and Scout Lodge stand in front of Sanctuary's wall, because behind it they were hidden.

## Changed on purpose in the shipped check

`tests/campaign-paper-map-check.cjs`: a tap now opens a page, so checks about the world map use `t.pick()` (tap, then Back). The canvas count went from 3 to 5. Nothing else was loosened.

## Evidence

- Region check: all nine pass, about 33 s. Shipped map check: all pass, about 80 s.
- Proven able to fail: 22 deliberate breaks. Four went unnoticed at first. Two of those were harmless, because a second guard covers a beaten rival (removing both guards is caught) and one field is not used by the table. The other two led to stronger checks, which now catch them.
- Looking at mid-opening frames found a real fault: the world stood up again under the opening page. Fixed, and now checked frame by frame.
- Sizes checked for overlap, 44 px targets, page edges, scrolling and compass order: 390x844, 375x553, 320x568, 844x390, 667x375, 1920x1080, all fourteen pages.
- Pictures are in `shots/`.

## Known gaps after stage 1 (see stage 2 below)

- Twelve open pages are placeholders: same temple, shop and houses in the realm's colours.
- The first frame of an opening takes about 170 to 230 ms on this machine, which renders in software. The clock waits for it, so nothing is skipped. Later frames are 17 to 67 ms. Not measured on a phone; the goal of no frame over 50 ms is not shown to be met.
- Small Wildlands pages drop hamlets as targets, and cave names too.
- Rootwild's pale leaf frames at the top corners read a little like agave plants.

# Stage 2: Emberfall, Frostveil, Zephyr Reach, the Wildlands, and matching coasts

## Fixes asked for

1. Rootwild's corners: small rounded ferns and moss cushions. No serrated or hand-shaped leaves on any page.
2. Ribbon gap left alone.
3. Bob: the stage 1 shot at 320 had him in the Wildlands. His marker now has a gold ring and arrow, keeps a minimum size, and is given its own room in the layout. Checked at every size.
4. Sanctuary's wall follows the coast; every building stands inside it. A new check caught the trader behind the wall late in this stage. Fixed.
5. The page is built one job to a frame.

## The coast (owner decision)

- `CampaignPaperMapArt.coasts(layout)` is now the only source of an island's outline. The world map draws from it, and `closeUp(layout, id, room)` moves the same points with one scale and one shift. No page has a coast of its own, so it cannot be stretched.
- `waysTo` gives the bridge or trail with its shore, so it lands on the same side. Neighbour islands on a page are the real neighbours, at true size and distance.
- Spots are pushed ashore, then shrunk together until nothing overlaps. Compass order counts as an overlap.
- The opening carries the island from its place and size on the world map, cut out along its coast. The sea opens last. Back runs the same path the other way.
- All fourteen side by side: `shots/world-island-beside-page.webp`.

## The pages

| Page | Mechanism | Kit |
|---|---|---|
| Emberfall | Ridge folds up; a lava strip pulls from the crater to the sea and lights when rallied | Basalt and brick, forge shop, ore cart |
| Frostveil | Clear ice sheets slide in from both sides | Snow-block dome, sled, ice-roofed house |
| Zephyr Reach | Its own island in bands; plateaus rise on stilts, rope bridges, kites | Sail stall, wind wagon, balloon broker, pagoda house |
| Wildlands | The five neighbouring islands fold out as flaps along their real roads | Caravan post, five caves with their own mouths, hamlets in their realm's colours |

Rootwild's trader is now a toadstool cart, because it looked too much like the shared wagon in outline.

## Frames (390x844 at 2x, software rendering, worst of three runs)

| | First frame before | First frame now | Worst frame now |
|---|---|---|---|
| World map itself | 409 to 428 ms | 435 to 604 ms | same |
| Rootwild | 185 to 195 | 52 to 58 | 64 |
| Sanctuary | 179 to 190 | 50 to 62 | 71 |
| Emberfall / Frostveil / Zephyr | plain kit | 44 to 63 | 67 / 65 / 83 |
| Wildlands | plain kit | 64 to 74 | 82 |
| Tideglass | plain kit | 46 to 54 | 63 |

Two to four frames in an opening are over 50 ms here, so the 50 ms goal is **not met on this machine**. The world map was itself slower in these runs than before. Not measured on a phone.

## Checks

- `tests/campaign-region-map-check.cjs`: 15 pass, about 66 s. New: coast against the world map for all fourteen at 390x844, 320x568, 844x390 and 1920x1080; the opening's path; building outlines differ per realm; ground split over frames; everything inside the wall; unprinted spots.
- `tests/campaign-paper-map-check.cjs`: all pass, about 84 s. `campaign-world-look-check.cjs`: run in three city groups, all twelve pass. It was run before the last region page edits, which it does not load.
- Broken on purpose: 14 breaks earlier and 12 this time. Swapping two islands and stretching one are both caught. One break was missed (an opening that starts too small); the check was tightened and now catches it.
- **Changed, not loosened by accident:** the sealed check used to demand the same plan for all eight. The landmark now follows each realm's own coast, so it demands the same slots and a landmark in the middle. The wall check had been passing on nothing after the wall changed shape; it now measures the real wall. In the coast check the "just inside" comparison is skipped for Sanctuary, whose pale wall runs there.
- Points table: `CampaignRegionMap.unprinted(point, n)` gives a blank, unnamed spot. Checked that no name, line or kind of the hidden spot is left. No page uses it until stage 3.

## Trade-offs to look at

- Sanctuary's island is wide and short: about 345x222 on a 390 phone, and 290 wide at 320. Buildings are small there, and at 320 most shop names are dropped; the drawing, target and spoken name stay.
- Up to 390 wide, the twelve hamlets are drawn but cannot be tapped (before, only on the smallest phones). Phone landscape and up they can.
- Wide islands leave much sea on tall phones; neighbours and boats fill it.

## Known gaps

- The eight Outer and Elder pages have the right coast but still share the plain kit. Stage 3.
- Back while a page is still opening, and a third level, belong to stage 4.

# Stage 3: the Outer and Elder realms, and pages that fill in

## Fix list

- **Neighbours on their own coasts.** `berth()` in `campaign-region-map.js` stands a neighbour's landmark on its own island when that coast is on the page. At 390: Frostveil, Sanctuary City and Rootwild (its name hangs a little to the left, because only a strip of its coast shows). At 1920: Zephyr Reach, Emberfall and Rootwild. Where a coast is only a sliver (Frostveil and Sanctuary at 1920, Zephyr Reach and Emberfall at 390) the landmark stays by its bridge.
- **Sanctuary and Frostveil** sit lower, with trees on open neighbours' coasts and boats, a whale and an islet in the sea. Sealed neighbours stay bare.
- **Sanctuary's House** has its label at 390 again. Every spot, named or not, is checked at six sizes: at least 44px, tappable at its middle, and spoken by name.
- Found on the way: treetops on the Wildlands' folding coasts were cut off flat. Fixed.

## The eight pages

`campaign-region-map-outer.js` and `campaign-region-map-elder.js`. Each has six buildings of its own, its own ground, its own scenery and one mechanism:

| Page | Ground | Buildings | Moves as it opens |
|---|---|---|---|
| Tideglass | sand, pools, boardwalks | shells, a hull, striped lights | strips of wave slide |
| Stormspire | slate steps, copper lines | copper eaves, dish, tram | clouds drop on springs, wires fan out |
| Ironhold | plates, rails, slag | blast furnace, saw-tooth shop, crane | cog wheels turn |
| Venomfen | moss, mires, boardwalk | glass bays, flask, lily, snail | a glass bell lifts off a garden |
| Dawnhaven | wheat, white ring paving | lantern tower, half-sun roofs, hive | seven rays fan out |
| Gloamwood | dark wood, moonlit stream | hooded towers, lantern shop, cloak tent | tree flats part, a moon swings |
| Dreamfold | mirrored tiles | creased dome, mirrored shop, crane cart | floating blocks unfold with reflections |
| Hollow March | hill strips, stone walls | barrow, crooked shop, gourd | a bell swings still |

## The four steps

- `stage(run, id, visited)` gives `open`, `visited` or `full`; sealed pages keep their own path, which never gets the run. Core realms, Sanctuary and the Wildlands are always `full`.
- `mapBought(run, id)` returns false. It is the one line stage 4 fills in. The check stubs it and sees the temple printed with its doors shut.
- Hidden spots are replaced before anything is drawn: same blank size, same words, no name in the DOM, aria text or canvas text. Hidden names are not even measured; the layout uses the letter count.
- Nothing printed moves between steps (compared exactly at seven sheet sizes). The Next flag needs room under its name, so it can shift a page when the goal changes.
- "Visited" is the world map's own memory, kept on the device, plus being there, the rival beaten or the realm rallied. On a new device an open realm Bob only walked through shows as never visited. **Stage 4 could keep this on the server.**

## Checks

`tests/campaign-region-map-check.cjs`: 16 checks, all pass. `tests/campaign-paper-map-check.cjs`: all pass. Eighteen faults were put in on purpose and each was caught (one needed its fault rewritten first: the first version did nothing).

Loosened, on purpose:
- Printed coast line: 0.55 of samples instead of 0.60 (grey on grey on sealed Ironhold), and 0.15 clear of the neighbouring lines instead of 0.20 (Rootwild at 320). Swapped islands are still caught by the shape comparison.
- The Wildlands at 1920 may fill 0.66 of the width instead of 0.85: it stands back so its neighbours' coasts show.
- "Every page moves its own way" now compares kind, count and direction. Kinds alone cannot tell thirteen pages apart.

Frames at 390x844, 2x, software rendering, three runs of each of the eight pages: 21 of 24 openings had no frame over 50 ms; three had one each (53, 62 and 73 ms). The world map's own first frame (about 310 to 380 ms here) is not changed by this stage.

## Known gaps

- At 320x568, 375x553, 360x640 and 667x375, some pages leave two small names off (for example House and Rival). They can still be tapped and are spoken.
- At 1920 Frostveil and Sanctuary City still stand on the Wildlands' island.

Shots: eight `*-rallied-390x844.webp` and `*-rallied-1920x1080.webp`, `venomfen-four-steps-390x844.webp`, `world-island-beside-page.webp`, `silhouettes.webp`.

# Stage 4

## Small things

- **The fan "4 px too tall":** the test measured during the fade-in. Each button rises 6 px as it appears, and that rise counts as scroll height; it settles at exactly 0. Two fixes: with reduced motion the tray and its buttons no longer animate (`campaign.css`), and the check waits for every tray animation to end instead of 500 ms. The limit is still 0. A real overflow (4 px taller buttons) is caught.
- **Sanctuary with all its rooms:** `tests/campaign-server-rooms.cjs` holds the rooms as `CampaignPlaces.roomsView` sends them. Both checks use it. With all eight places the old small layout left four names off at 320 and one at 390, so the city's `wide` seeds were searched again. Now every name shows at 390 and 375, and only the house is unnamed at 320 (still tappable and spoken).
- **Check changes:** the coast check reads the 320 page at density 2, because at 1 the cut edge is half a pixel wide. "The covers open" is asked in the same turn as the tap. No limits changed.

## Part A: maps for sale

| Where | What |
|---|---|
| `CampaignPlaces.maps(roomId)` | Sunleaf Provisions: city 10, Wildlands 25, Hollow Gaze 15. Each realm shop: its town 10, its element's cave 15 |
| `CampaignRun.maps`, `visitedAreas` | two new sets, empty on old saves |
| `CampaignService.buyMap`, `POST /api/campaign/room/buy-map` | `{areaId}`: right shop, not sealed, not owned, enough gold; then gold, journal, save |
| Run view | `maps`, `visitedAreas`, `mapStock` (this counter only: allowed ones, with `owned`), `mapChests` (bought caves only: id and opened, never the contents) |

- Two caves draw from Wind. Zephyr Reach sells Whisper Hollow; Hollow Gaze is only at Provisions.
- Corrected in Part B: maps are sold before Bob's first visit; only sealed realms are refused. A refused sealed place gets the same words as an unknown one.
- Old saves: visited comes from the area, rooms, rallied realms, sigils, temple trials, opened chests, beaten cave trainers, village rests and the gate spar. A core realm's beaten rival is not proof, because the spar at the city gate can clear one.
- The page joins the server's list with the device's own. `mapBought` reads `run.maps`.
- For a core town, a cave, the city or the Wildlands a bought map shows on its local map (Part B). For an Outer or Elder town it prints the region page now.

Tests: nine in `CampaignServiceTest`, two in `CampaignStoryTablesTest`, two in `campaign-paper-map-check.cjs`; 15 server faults and 5 client faults put in, all caught. Also bought through the real page on a locally run server. `SiegeMapNavigationTest` fails now and then, also on the starting commit (1 run in 12 there).

Shot: `map-shop-390x844.webp`; the four `sanctuary-*` shots are new.

## Part B: local maps

**How it is opened.** World map, tap a place, then the dock's right flank: choose a landmark and it reads **Local map** (**Cave map** for a cave on the Wildlands page). With nothing chosen, the page of the place Bob is in offers it too; other places still offer Travel. Back goes up one page at a time. No floating buttons. Inside a cave the map now opens, on that cave, and Travel is shut until Bob steps outside. Shops and hamlets still say "Step outside to read the map."

| File | What |
|---|---|
| `js/campaign-walked.js` | walked ground: a bit a tile, per place, under the run's token; written at most every 2 s; newest three runs kept |
| `js/campaign-local-map-art.js` | `model()` reads the place and drops what Bob does not know; `steps()` draws it (Part C can reuse both) |
| `js/campaign-local-map.js`, `css/campaign-local-map.css` | the page: scale, names, taps, keys |
| `js/campaign-world3d.js` | `groundPlan` lifted out of `loadArea`, and `planFor`, so map and walk share one plan. Scene fingerprints of four areas were the same before and after |

- Bob sees 7 tiles in the Wildlands, 5 in a town, 4.6 in a cave, where rock blocks the view.
- Streets behind a town's shut barriers are left off, bought or not: no road leads there.
- Large places scroll inside the sheet and open centred on Bob or the chosen landmark. The 390 Wildlands shows about half the width at once.
- A name with no room is left off the paper; its drawing can still be tapped and read aloud. This happens only on the bought Wildlands, at most four of them.
- Seen from elsewhere, a town's doors read "Shop" and "House", as on its region page: the server names rooms only for the place Bob is in.

Checks: `tests/campaign-local-map-check.cjs`, 13 checks, all nineteen places at six sizes; 16 deliberate faults, all caught. Longest frame opening the Wildlands 30 to 36 ms in software rendering (the check itself allows 200). `campaign-region-map-check.cjs`: two expected dock labels changed on purpose, "You're here" and a landmark's "Travel" are now "Local map". No limit loosened.

Found by the checks and fixed: Sanctuary's map failed to open from another place, and a town looked at before its first walk would have lost its ink at the next reload.

Not checked: a real phone, Safari, or a real server run of this part.

Shots: `local-*.webp`.

### After Part B's review

- **The storage check failed now and then: the test, not the code.** It read the record before Bob's first step, when nothing had yet rewritten the damaged one. Holding that step back reproduces the failure every time, and the record then holds the old damaged text, not lost ink. The check now waits for the first step: 13 passes in a row, 4 of them with four loads running on the machine. One thing hardened: a write the browser refuses is tried again with the next steps.
- **"Wren's House" came only from the sample run.** The lookup was right. The checks now use the server's own table (`tests/campaign-server-rooms.cjs`), compared with `CampaignPlaces.java` in the "a bought map" check. The town shots are retaken: Tavi's House, Coalbright Supply. A town seen from elsewhere still reads "Shop" and "House", because the server names only the rooms of the place Bob is in.

## Part C: the camera, the corner map and the bar

| File | What |
|---|---|
| `js/campaign-map-camera.js` (new) | the camera between two leaves. The picture is worked out from one number, 0 outside and 1 inside; Back runs it down |
| `js/campaign-corner-map.js` (new) | the corner map, in both views and in caves |
| `js/campaign-region-map.js` | world to region is one reversible clip; the Wildlands' layout is worked out ahead while the world map lies still |
| `js/campaign-local-map.js`, `-art.js` | two maps can lie on the table at once; `pocket()` prints a place once at corner size; the goal flag |
| `js/campaign-paper-map.js` | runs every move, `goalIn(run, id)`, opening from the corner |
| `campaign-hd-map.js`, `campaign-adventure-map.js` | both old corner maps are removed. "Discovered: ..." stays |
| `css/campaign.css` | the bar, the party cards and the corner map in cream card and ink |

**The camera.** World and region already shared one drawn coast, so that move is the opening played backwards. Region to local, and Wildlands map to cave map, carry the tapped thing's own cutout from one page to the other. When the inner map does not show that thing, the cutout folds down where it was, so its place is not told. From the corner map, that very piece of paper grows into its place on the page. The title, slip, dock and keyboard change on the first frame. Back in the middle turns the move round; choosing the same place again turns it back. A tap on the paper on the way in finishes it. A turned phone lays both ends out again and goes on from the same point; between two local maps it goes straight to the one ahead. Reduced motion: a 0.18 s fade.

**The corner map.** It asks the same model as the local map. It is a real button, 104 px, in the old corner. A gold flag marks the goal, or a gold arrow at the edge points to it. In a town or cave Bob must first leave, it marks the way out. No arrow when the choice of realm is the player's, or when the goal is only "somewhere in the Wildlands caves". The spoken name says the direction. Rooms and hamlets have none. A tap opens the local map; Back then climbs to region, world, and closes. It used to enlarge in place; that is gone.

**Also changed:** the party cards wear the same paper, since they hang under the bar. At 320 px three of them used to slide under the corner map; now they share the room. A long name keeps its line and the gold goes under it.

**Frame times** (software rendering, 4 cores; ms; from `campaign-map-camera-check.cjs`):

| Move | 390x844 at 2x: tap / longest script / typical frame / worst frame | 1920x1080 |
|---|---|---|
| world to region | 24 / 15 / 17 / 69 | 42 / 42 / 23 / 112 |
| region to local | 34 / 11 / 17 / 34 | 47 / 16 / 37 / 68 |
| local to region | 11 / 4 / 17 / 20 | 27 / 1 / 32 / 62 |
| region to world | 14 / 6 / 21 / 27 | 22 / 7 / 31 / 90 |
| world to Wildlands | 18 / 11 / 17 / 52 | 32 / 16 / 19 / 82 |
| Wildlands to its map | 25 / 16 / 17 / 34 | 41 / 26 / 32 / 111 |
| Wildlands map to a cave | 20 / 10 / 17 / 26 | 39 / 10 / 22 / 83 |
| cave to Wildlands map | 11 / 14 / 17 / 28 | 21 / 12 / 27 / 77 |

The check holds script to 50 ms a frame and the tap to 80 ms. It only reports the frame gaps, and some are over the 50 ms goal: two at 390 (69 and 52) and every one at 1920. There the script takes 1 to 42 ms; the rest is this machine painting without a graphics chip. Tapping the Wildlands used to take 147 ms before anything moved; it is now 18, once the map has been open about a second. A quicker tap still pays part of it.

**Corner map cost:** 0 redraws in 2 s at rest, in 3D and flat, in a town and a cave. 60 small steps made 35 to 37 redraws of at most 0.3 ms. Inking new ground 0.2 ms. The first print is one piece a frame, 23 ms at most.

**Checks.** `campaign-map-camera-check.cjs` (6) and `campaign-corner-map-check.cjs` (7); 22 deliberate faults, all caught. All of the region (16), paper, local (13) and world-look checks pass, and `Campaign*Test` with `GameJavaScriptRegressionTest`: 149 tests, 0 failures. No limit was loosened. Two edits to the local check: it waits for the move to end before counting what is left in memory, and it expects the shop's real name.

The other campaign checks pass too, except `building-cutaway`, `challengers` and `notification-position`, which fail the same way on the starting commit `e8a11474`.

**Not checked:** a real phone, Safari, a phone's battery, or a real server run. The API was mocked.

Shots: `camera-in-390`, `camera-back-390` (world, region, local and back), `camera-cave-844`, `camera-corner-390`, and `hud-{town,wild,cave}-{390,320,844,1920}`, all `.webp`.

## Round 2 (after C's 90/100)

| C's item | What was done | Checked by |
|---|---|---|
| 1. Wildlands roads, wagons, hamlets at sea | The coast is fixed and the ground gives way (`homeWarp`): each real point keeps its share of the way to the shore, A's rule with .93 in place of .92. The pushed-apart places still pull their surroundings, never past that line. Five real roads, five drawn (`homeRoads`): each stops at its last real bend and runs to the one bridge; the old last leg is gone. Wagons, milestones and drawn hamlets need dry ground clear of the bridges (`dry`, `huts`), and the lakes keep off hamlets. | New check at six sizes. On `b91d5fdd` it stops at 390: 648 px of road outside the coast, up to 89 px out, three wagons and Dewmoor in the water. Now 0 px at all six |
| 2. Cave map words | The slip and dock say where Bob is: "Find Bob" only when he is in this cave, else "Not here" with outside, or the cave he is in | All five caves, with Bob outside, in each cave, and in a town. Fails on `9c4d05f8` |
| 3. World names, Next flag, banner, Bob | They fade with the move itself, on its clock, both ways and when turned round. The page is inert while they are faint | New camera check, frame by frame. Old code: names never part-way |
| 4. Cut ends and page edges | Waves are longer than the page, cogs are whole, Gloamwood's flats run past the edge, and every moving part is clipped to the book | New camera check for moving parts of every page. Old code: many faults |
| 5. Names on local maps | No name on Bob or the flag. Each stands nearer its own drawing than any other, or is left off the paper and still spoken | Nineteen places, six sizes, Bob in several spots. Old code: 171 faults at 390 |
| 6. Repeat openings | Printing now counts as part of a repeat's time. 400 to 517 ms at 60 frames a second (was 567 to 667); back 400. First openings are unchanged at 750 to 800. Not 400 everywhere: the ground is printed one step to a frame, 11 to 13 steps, so no frame is long. `b-research.md` is corrected | New check on a counted clock: at most 520 ms. Old code: 567 to 667 |
| Heading and goal | At the corner map's rim the goal is the gold flag on a dark disc. The blade is only ever Bob's heading | Corner check: the disc is dark. Fails on the old code |
| Town scenery | Up to fourteen scraps of the realm's own plants and rocks on each town's local map, never on a street or door | All twelve towns. Old code: one or two kinds |
| Shop at 320 | "Need 25 gold" on the greyed button, at every size | Shop check at four sizes |
| Sanctuary gate to bridge | A visible path along the grass between wall and shore. It was there before, mostly hidden under the wall. True to the ground: the city's only gate is the south one and its bridge is north | New check at six sizes. Old code: 28% of it under the wall at 375 |

**The owner's direction signs.** The Wildlands no longer shows any neighbour's landmark, on the region page or the local map. Each road ends in a small paper sign at its bridge, pointing along the road, spoken "Road to Frostveil". Neighbour coasts are plain scenery, and their houses are gone too. The island is larger, so all five caves are named at 390 and 375, and every hamlet at 1920. At 320 the caves are drawn, spoken and tappable but not named. The Next flag sits on the goal's sign, under its name. Choosing a sign shows a slip about that road; the right flank opens the local map at that gate, and Back returns by the same camera. The new check covers both maps at six sizes, counts every landmark drawn, and fails on the old code. This replaces item 1's islands with neighbours standing on them.

**The owner's map dock.** The left flank says where it goes: "Region map", "World map", and from the world map "Menu" or "Adventure". The shield shows a close mark over the dimmed medallion, is spoken "Close map", and closes from any size in one tap (during a journey, as before, only once Bob arrives or the road is slow). It is drawn by the map's own stylesheet while a map is open, so the shared dock file is untouched. A new check covers each size, the corner map's way in, and moves turned round.
- A cave opened from the Wildlands' own map now goes up to the region page, not back to that map.
- On the world map the left flank leaves at once. It used to return to Bob's own place first.

**The two iPhone faults.** The title now starts at one and a half times the phone's top inset (99 px where the inset is 62), and nothing changes where there is no inset. When the goal's flag is off the window, the same flag shows on a dark disc at the window's edge, so the slip's words are always true. Both have a check that fails on the old code. The blur itself was judged from the screenshot, not on a phone.

**Also mended on the way:** a local map opened at a place now stays there when the slip changes height (at 320 it slid to Bob), and the Wildlands roads no longer bow over the shore just before a bridge.

**Tests loosened or changed**
- The 1920 Wildlands page width: loosened to .58 for item 1, now back at .66.
- Direction signs are left out of the compass rule, since they stand at their bridges.
- The Wildlands may have six hand-placed seeds (was seven), as neighbours no longer need any.
- A town's local map may leave one name off the paper (was none), since a name that reads as its neighbour's is not allowed: it happens once, at 320 in Stormspire. The Wildlands may leave one (was four).
- "The world lies down" allows 26 frames (was 14), but now also asks that it never comes back.
- The old checks that neighbours stand on their islands are gone, replaced by the sign checks.

**A's advice:** A asked for markers on the Wildlands side. The owner has now decided the same.

**Deliberate faults caught:** the old real last leg, and `dry` always saying yes. Pushing `SHORE` past the coast was not caught: the roads that run to the edge now stop before it.

**Shots:** region, local, corner-map and shop shots are refreshed with a real goal line. The `camera-*`, `opening-frames` and older comparison sheets still show the old dock.
