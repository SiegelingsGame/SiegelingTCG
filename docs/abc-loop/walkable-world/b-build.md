# Agent B build log: walkable world

Stage 1 (slices 0 to 3b) comes first; stage 2 (slices 4 to 6, the owner's names and the caves) starts at "Stage 2".

Numbers are phone (390x844), software rendering, from `capture.cjs`. "Main" is the camera pass, "all" adds shadow and ink passes.

## Slice 0: honest baseline
- `capture.cjs` now draws the fold lines players see, stands in the real Elder square, can shoot every room (`room-`), and reports load, main/all draws, triangles, texture memory and point lights.
- Baseline of the starting commit: Wildlands 57-74 main draws, 54-74k triangles, 30.4 MB; cities 105-180 main, up to 150k all-pass triangles, 67-71 MB; Elder squares 246-251 main, 21 MB; rooms 125-192 main, 8.3 MB.

## Slice 1: the land
- New `js/campaign-world-ground.js`. Road, sand and grass are one sheet per 12x12 cell. The shader reads the old tile grid as a mask, bends it, and gives each layer a cream cut edge and a soft shadow. `kinds`, `solid`, tree circles, doors and spawn are byte-identical to before in all 18 areas.
- Five regions tint the Wildlands ground, trees, bushes, sun, sky and fog. Firs replace leaf trees near Frostveil. Printed tufts keep open meadow from being blank.
- A realm city's painted sheet is now read by the same shader (1024 px, was 1920), so its ruled edge is gone. Frostveil's own snow was grey against the bright snow outside; it is brighter.
- If the shader will not compile, the old tiles are laid. Tested by feeding it a broken shader.
- `js/campaign-emblems.js` is the one source for the 12 notch emblems, used by the flat seal, the 3D seal and the rugs.

| View | Main draws | Main triangles | Texture MB |
|---|---|---|---|
| Wildlands cross | 63 to 65 | 54.6k to 25.4k | 30.4 to 29.4 |
| Wildlands Frostveil road | 67 to 62 | 74.4k to 41.4k | same |
| Emberfall gate | 133 to 136 | 39.2k to 34.6k | 69.4 to 55.6 |
| Rootwild centre | 148 to 150 | 36.7k to 32.0k | 71.3 to 57.5 |

## Slice 2: rooms
- New `js/campaign-rooms-kit.js`: 13 realm kits (floor card, wall, window silhouette, yard, trees, goods, one signature object) and the furniture. The room is an opened box in the realm's own yard, so there is no black third. Everything still is one mesh plus one line mesh.
- `js/campaign-rooms.js` holds the furniture plans: shop (awning, two shelves, bins), trader (long counter, scales, crate stacks, cart), broker (L desk, pigeonholes, map, globe), home (table, bed, hearth, dresser), and the Sanctuary's three. The flat view draws the same pieces in the same realm colours.
- One rule, `CampaignRooms.blocked`, now serves both views; before, the 3D room had barrels, plants and tables the flat one did not. Keeper, talking spot, Knight spot and exit have not moved. Someone saved where furniture now stands is put back at the door.
- On a phone the camera stops before a side wall or the yard fills the screen.

| Room (phone) | Before | After |
|---|---|---|
| Main draws | 125-192 | 34-35 |
| All draws | 194-294 | 46-47 |
| Main triangles | 0.8-1.2k | 3.9-6.9k (ceiling 6k in A's notes; the fullest shop is over by under 1k) |
| Texture MB | 8.3 | 11.3-11.6 |
| Point lights | 2-3 | 2 |

## Slices 3 and 3b: Elder cities, with streets
- The four Elder cities had one square and no look of their own. Each now has its own palette, leaf colours, light, wall paper, house rows, trees, temple trim and centrepiece (Dawnhaven sunrise, Gloamwood lantern, Dreamfold folded crystal, Hollow March bell).
- Their streets come from draft PR 1412's Elder grids, added as `ELDER_ATLAS` beside `OUTER_ATLAS`, so walls, doors, temple, rival, Knight, woods, gates and cache follow the same code as the other cities. The draft's place names are not printed: pins say plain things such as "Lower houses" and "Practice ground".
- A save made on the old square is moved to the new gate. In these four towns no tree stands between the camera and the temple door.
- `tests/campaign-outer-cities-check.cjs elder` walks all four (phone, flat, desktop).

## Emblems
- `campaign-emblems.js` draws all twelve from the notch art. Used by the floor seal (3D and flat), wall gate crest, arena gate, temple door, room rug and the realm gates in the Wildlands. Sanctuary keeps its own crest. The paper map's Sigil stamps are for stage 2.

## Final numbers (phone, whole capture set, lowest to highest)

| Place | Main draws | All draws | Main triangles | Texture MB | Ceiling |
|---|---|---|---|---|---|
| Wildlands | 57-74 to 57-80 | 110-168 to 108-169 | 54-74k to 21-41k | 30.4 to 32.4 | 80 / 170 / 32 MB: textures 0.4 over |
| Sanctuary | 152-175 to 152-178 | 425-430 to 425-433 | 38-47k to 34-43k | 50.2 to 40.1 | 430 all: 3 over |
| Core and Outer cities | 105-180 to 108-180 | 208-331 to 211-334 | 22-53k to 17-48k | 67-71 to 37-42 | 170 main: over in the busiest view, unchanged |
| Elder cities | 246-251 to 110-174 | 433-439 to 239-328 | 27-45k to 20-38k | 21 to 37-40 | 260 / 45 MB: met |
| Hamlets | 79-83 to 75-81 | 145-149 to 141-147 | 16-39k to 16-39k | 15 to 14 | met |
| Rooms | 125-192 to 34-35 | 194-294 to 46-47 | 0.8-1.2k to 3.8-6.9k | 8.3 to 11.6 | fullest shops over 6k |

Load, same machine, alternating runs: Sanctuary 2.65 and 2.62 s before, 2.42 and 2.67 s after; Wildlands 1.08 and 1.18 s before, 0.94 and 1.21 s after.

## Checks
- `campaign-world-look-check.cjs` (new, 6 cases, about 90 s in all; each case under 30 s). Eight deliberate breaks each made it fail.
- Core cities, outer cities, Elder walk (12 of 12), paper map (28) and Legendary pages pass.
- `campaign-core-cities-check` and `campaign-outer-cities-check`: the "ground is flush" assertion was moved to the new ground meshes, because the painted sheet is no longer a separate plane.
- Building cutaway and challengers fail the same way on the starting commit (23 instead of 0; 8 instead of 20). Not touched.
- Java: `GameJavaScriptRegressionTest` has the same 3 failures as before; the Campaign tests pass.

## Known gaps at the end of stage 1 (see Stage 2)
- Flat-view caves cannot be walked through; the starting commit has the same fault.
- Flat-view rooms still sit on a black surround.
- Slices 4 to 6 not started.

# Stage 2

## Slice 4: cities
- `campaign-world-city.js` (new) builds all twelve town centres from cut-card pieces: realm paving with its own outline round the seal, a centrepiece, stalls, planting, lamps, bunting, shopfronts and people-scale things, each town composed differently. Every palette gained one contrasting accent, and the ground, walls and roofs no longer share one hue.
- The arena is now the realm's landmark (forge, great tree, ice palace, windmill, shell hall, gear foundry, storm tower, glasshouse, sunrise gate, moon-topped wood, folded dome, bell tower). Name, door, pin and interaction are the same.
- Seals are painted last and kept clear of planting, gates and roofs. On a phone the camera eases sideways and back (17%) near the seal, so seal and landmark fit together; elsewhere it is as before.
- One small sign goes up beside the seal when the run says the realm is rallied. It uses `ralliedLandIds`, which the run view already sends.
- Elder districts print the names from draft PR 1412. None clashes with a name the game or story already uses. No draft puzzle, skill or reward was taken.
- The button that enters a temple or cave now says "Enter temple" or "Enter cave"; the full name stands over the door. The button has two short lines, and "Enter Temple of the First Lantern · Trial 1/4 · Siege" was cut to half.

## Slice 5: Wildlands, hamlets and caves
- `campaign-wayside.js` (new): about 35 small things to walk to, a gate per realm with its landmark behind it, five cave mouths, the Caravan's camp and twelve hamlets, each with its own trade and roofs, outside and in. One drawing description feeds both views, and both ask the same function what is solid.
- `campaign-caves.js` (new): one measure of how deep a point is in the rock paints the floor and stops Bob, in 3D and in the flat view. The flat view had no way through a cave before; all five can now be entered, walked, looted, fought in and left.
- Fault found on the way: on the starting commit one chest in Hollow Gaze and one in Frozen Gullet could not be reached even in 3D. Both now have a side passage.
- Flat rooms and caves stand on a dark realm tone, not black.

## Slice 6: paper map
- "Next" now loses points for hanging nearer a neighbour's name than its own, so at 320x568 Sanctuary's tag stays by Sanctuary.
- The World Map button shows a folded map. "Pick a place" lost the gold ring as well.
- Short landscape: landmarks give up the room a name needs, and Stormspire moved slightly. Share of a landmark under a neighbour's name, worst case: 16% to 3%.
- Places with nothing to win centre their words in the slip.
- Sigil stamps are the notch emblems, from the same source as seals and gates, in a gold rim.

## Late fixes
- Names at the screen edge slide in and are read whole ("Realm SiegeKnight" used to be cut in Gloamwood and Dreamfold).
- Profiling a load (scratch scripts `prof.cjs`, `prof2.cjs`) showed the Wildlands building 1.6 times slower than the starting commit. A quarter of a second went on painting paving textures that the Wildlands and unpaved hamlets never use. They are now painted only where there is paving, and load is level with the starting commit.

## Stage 2 numbers (phone, starting commit to now, same cameras, `capture.cjs`)

| Place | Main draws | All draws | Main triangles | Texture MB | Against the ceiling |
|---|---|---|---|---|---|
| Wildlands | 57-74 to 33-77 | 110-168 to 78-148 | 54-74k to 22-47k | 30.4 to 32.3 | 80 / 170 / 32 MB: textures 0.3 over |
| Sanctuary | 188-189 to 188-192 | 467-470 to 467-473 | 39-48k to 35-44k | 50.2 to 40.1 | 430 all: over, as before |
| Core and Outer cities | 105-171 to 60-122 | 208-335 to 132-210 | 22-53k to 19-49k | 67-71 to 22-24 | met, but Tideglass's arrival is 145k all-pass triangles (140k; was up to 150k) |
| Elder cities | 265-271 to 75-113 | 455-460 to 145-200 | 27-46k to 29-41k | 21 to 22 | met |
| Hamlets | 79-83 to 54-60 | 145-149 to 101-107 | 16-39k to 21-43k | 15 to 7 | met on draws and textures; 115k all-pass triangles in the fullest (110k) |
| Cave (Hollow Gaze) | 55 to 14 | 80 to 21 | 6k to 11k | 5 to 8 | met |
| Rooms | 125-192 to 34-35 | 194-294 to 46-47 | 1k to 4-6.1k | 8.3 to 11.6 | Emberfall's shop is 66 triangles over 6k; others in stage 1 reached 6.9k |

Sanctuary's draws read higher than in the stage 1 table because captures no longer catch buildings half folded. Its plaza was not in scope and was not changed; six more all-pass draws are the only difference.

Load (median of 4, alternating, build then first frame): Wildlands 1.11 to 1.07 s, Tideglass 2.07 to 2.04 s, Dawnhaven 1.69 to 1.82 s, Dewmoor 1.13 to 1.05 s, Hollow Gaze 0.49 to 0.50 s. Ceiling 1.25 times: met.

Before and after sheets: `shots/stage2-cities.webp`, `stage2-wildlands.webp`, `stage2-hamlets-caves.webp`, `stage2-rooms.webp`.

## Stage 2 checks (final code)
- World look, 9 cases, pass. New: landmark at least 60% uncovered with its top on screen from every seal at 390x844 (worst 74%), emblem at least 90% uncovered (worst 92%, Frostveil, where Glacia's feet stand on the rim; scenery covers none), won sign only when won in both views, exact Elder names, longest empty stretch per road (0 to 7.5 tiles; Sanctuary to the crossroads has none), twelve different hamlets, long names at 320 and 390 wide.
- Caves pass: collision the same in both views for all five; all five played through flat and two in 3D (enter, walk, loot, battle, return, leave).
- Core walk 12 of 12, Outer 12 of 12, Elder 12 of 12, paper map 29 of 29, Legendary pages: pass.
- Building cutaway (23, wants 0) and challengers (8, wants 20) fail the same way on the starting commit.
- Java: Campaign tests pass; `GameJavaScriptRegressionTest` has the same 3 failures as the starting commit.
- Deliberate breaks, each now stopped by an assertion: an Elder city without its palette, without its style, with a misspelt name; no won sign; camera too near; bare roads; cave rock that stops nobody. The last two got through at first, so the checks were tightened.
- One paper map case (the fan at 844x390) failed once on a busy machine while buttons were still popping in; the check now finishes those animations first.

## Known gaps
- Ruins, standing stones and the Drifters' camp keep the older plain look, and ponds in the Wildlands still have stepped edges.
- Rootwild, Zephyr Reach, Tideglass, Gloamwood and Dreamfold show about three quarters of their landmark from the seal; the rest is past the screen edge, because those arenas stand to one side and the arena pins were not moved.
- Tideglass's landmark is 3.0k triangles (A's guide is 2.5k).
- Not tested on a real phone or a live server.

# Round 2 (answering C's round 1 grade of 91.5)

## Item 1: trapped saves and paving seams (landed)
- `CampaignAdventureMap.freeBob`, shared by both views. On arriving at a saved spot that is blocked, or in a pocket under 60 steps, it walks outward from the area's own entrance and takes the nearest spot reached. So he cannot land past a closed gate or over water. The 3D view asks after its scene is built, because its collision comes from the scene. Rooms still use the entrance.
- `tests/campaign-saved-spots-check.cjs`: 88 spots flat, 114 in 3D, the first through the real page as a battle return. On round 1's build it fails (69 of 70 flat, 126 of 127 in 3D "still inside something").
- Paving is one sheet per kind, 4x4 tiles, wrapped, placed by world position (`pavingTex`, `pave`). The untrue line in `progress.md` is corrected.

## Item 2: Gloamwood's layers, and paving cut per realm (landed)
- Ground is dusk green-grey (flat and 3D share it), paving is pale lilac, crowns are lit cards with a lamp-coloured fold strip, the moon glows, and one tree in six is violet. Lab distance to the ground at the seal: landmark 64, trees 40, paving about 30 and 17 L lighter.
- Every realm now cuts its paving its own way (`PAVING`): hexes in Frostveil, long plates in Ironhold, square tiles in Stormspire, boards in Mirefen's city, bricks in Dawnhaven, kites in Dreamfold, broken slabs in Hollow March and so on. This answers "cities look alike away from the seal".
- Ironhold's house roofs are slate teal, off the olive ground.

## Item 3: outside the gate (landed)
- `CampaignGroundCover.apron`, one function for 12 cities and 12 hamlets: torn town ground, bending road with wheel marks, paving breaking up into it, sill and two fences, groups left and right. Lower third at 390x844: cities calm 14-23%, biggest rectangle 1.1-4.0%; hamlets 4-22% and 0.6-4.7%.
- Hamlets with a dirt road inside carry the same road on; paved ones end at a plank with stones.

## Item 4: open country and city lawns (landed)
- `CampaignGroundCover.openLand`: about 800 groups, 11 shapes built once and copied, 134 triangles a group, about 50 ms. Seven regional sets. Loose beads are gone. Groups on a phone screen 5 / 8 / 11 (poorest, middle, richest), kinds 2 / 4.
- C's five spots by `calm.py`: 37, 37, 29, 30, 21% (round 1: 54, 57, 44, 49, 37), biggest calm rectangle 1.9%. Two sit one point over A's 36%.
- `kinds`, `solid` and `circles` are the same with and without it. With six wild Siegelings and twelve people present, the most hidden is 3%.
- City and Gloamwood lawns get the same groups in the town's own set.

## Optional items 6, 7, 8, 10, 12 and the triangle half of 13 (landed)
- 6: loose flowers are five-petalled blooms everywhere; in the Wildlands only the meadows keep loose ones, in patches of one colour.
- 7: every loose stone has a dark foot and sits lower; ponds have a bent sand shore, a shallow ring and reeds over the stepped tiles (tiles and collision unchanged).
- 8: `OVER_DOOR` puts one thing of the realm's own over each temple door; the yellow-lidded boxes are now roofed note stands and the black doorways small timbered burrows.
- 10: a tree fades as soon as any of its crown can stand over Bob (it used to start half a tile too late).
- 12: at 350 px and under, the gold chip goes under the place name.
- 13: palms, trunks and the wood past the map's edge use fewer triangles: Hollow March temple 57.7k to 42k, Tideglass approach 57k to 45k.

## Items 9, 11, the leak half of 13, and two things found on the way (landed)
- 9: the bell nods twice (1.6 s), the hearth puffs one ring (1.2 s), the lanterns swell in turn and stay lit while he is near. Eight seconds' rest. Under reduced motion only the lanterns change, at once.
- 11: `campaign-world-detail-check.cjs` compares each emblem's three main inks with the pixels of its notch file. Water and ice share blues, so 1.5 Lab units of slack are allowed. Swapping fire's and ice's inks fails it.
- 13, is the growth a leak: **corrected in round 3: this answer covered only what the graphics card holds. The page itself kept every place with trees, about 6 MB each, and that was not small (see Round 3, item 1).** On the card: a small one, in two parts. Every person or Bob got a fresh clone of his sprite sheet per place and none was let go: the picture on the card was shared, so memory barely moved, but the objects piled up. And three's shadow pass re-uploaded the last place's leaf texture (48x48) once after it had been disposed. Clones are now lent from scene to scene and the leaf texture is kept. Five rounds of four places: 17 textures held after every round; with the old clone line 20, 25, 30, 35, 40.
- A way out's name covered Bob's face where he arrives in a city (all sizes). It now sits over his head.
- On a 320 px phone the action button lost the end of "The Wildlands". It drops its arrow icon there.

## Tests this round
- New: `tests/campaign-world-detail-check.cjs` (9 cases), `tests/campaign-saved-spots-check.cjs`. The name check in `campaign-world-look-check.cjs` now also reads the place name at 320 px with the minimap open.
- Deliberate breaks, each failed its case: paving not wrapped, tree fade starting late, ground cover not drawn, `keep` circles ignored, no land outside gates, clones not reused, noticing under reduced motion, fire and ice inks swapped, the small-phone rule off. Round 1's build fails the Gloamwood and saved-spot cases.
- Limits set by measurement, not by A: the calm limits in the open-country case are 42% and 4%, because the in-page measure reads three to five points above `calm.py`; without the cover it reads 40 to 65%. Gloamwood's limits use mean colours of whole surfaces (landmark 35, trees 20, paving 28), lower than A's hand-picked patches (50, 40, 30). By that mean the trees did not change from round 1; the landmark went from 24 to 42.
- `capture.cjs` takes a pin's letter in `EXTRA`, for example `fire:D` for the temple.

## Final measurements (390x844, worst place; round 1 / now)
| | Main draws | All draws | Main triangles | Texture MB | Load, middle value |
|---|---|---|---|---|---|
| Cities (gate and seal) | 122 / 129 | 210 / 217 | 49.0k / 46.0k | 23.7 / 24.0 | 516 / 209 ms |
| Sanctuary | 192 / 192 | 473 / 473 | 34.6k / 28.6k | 40.1 / 40.5 | 667 / 278 ms |
| Wildlands | 77 / 78 | 148 / 149 | 46.9k / 41.0k | 32.3 / 32.3 | 413 / 435 ms (seven alternating loads each) |
| Hamlets | 61 / 60 | 109 / 100 | 46.2k / 31.0k | 7.4 / 7.4 | 138 / 84 ms |

The first Wildlands load looked slow (1.4 s) only when it ran second, while the machine was still drawing the other page. Run first, it takes 494 and 574 ms against 434 to 553.

Sheets: `shots/round2-gates.webp`, `round2-open-land.webp`, `round2-temples-gloamwood.webp`. The gates were also looked at in grey.

# Round 3 (answering C's round 2 grade of 95.0)

## Item 1: old places let go (landed)
- All five of A's faults were checked in the code before acting and are fixed in `campaign-world3d.js`: `_treeMeshes` deleted (nothing read it), `_emblems` cleared per place, a failed picture drops its waiters and is asked for again in the next place, a swapped follower disposes its shape, materials and own strips, instanced meshes are disposed (also the big batch that is split into cells).
- Two new cases in `campaign-world-detail-check.cjs`. "An old place can be forgotten": three laps of seven places, one with a picture that never comes. Old places alive 6, 11, 16 before, 0, 0, 0 now; page memory 58, 101, 144 MB before, 9.5, 9.9, 10.2 now. "The real page forgets places too, and after a battle": `campaign.html` itself, 12 places, a real wild battle and return, 12 more. Before 3, 7, 11 places and 53, 89, 125 MB, the same again after the battle; now 0 and 40 MB throughout.
- `_treeMeshes`, `_emblems` and the failed-picture callback, put back one at a time, each fail it.
- `performance.memory` was rounded in this browser, so the test asks the debugger for script heap plus shape data.

## Item 2: one flat sheet per town (landed)
- `campaign-adventure-map.js`: a town's page colours come from `ATLAS_GROUND`; the pattern sheet is printed whole, before the roads; `paintAtlasFloor` lays one paler sheet with round corners where Bob can walk, its edge on the collision squares' edge, running off the page below the gate. The 3D view still asks `paintAtlasGround` for closed squares only. No collision code was touched.
- Beyond A's list, seen while looking: the road also runs off the page below the gate (drawing only), bridges are drawn over the paving instead of under it, and no grass grows on the two rivers.
- Looked at all twelve at three spots each, in colour and grey, and samples at 320x568, 844x390 and 1920x1080.
- New case "a flat town is one sheet": page, building lots, page rim, floor and both sides of the gate line, in Lab distance. Before: rim 56, line under the gate 60 (Gloamwood), fails. Now at most 15 and 3. Fails when the floor stops at the gate.

## Item 3: hamlet gates (landed)
- `campaign-world3d.js`: the last two rows of a hamlet are lawn, never sand. `campaign-world-ground.js`: `roadAt` repeats the shader's bend and blur; `campaign-ground-cover.js` lays a paving chip or wheel mark only if every corner reads as road.
- **Dewmoor's upright step** was a wheel mark lying over the road's cream edge, where the bent road is narrower than its tiles. The same rule removes it.
- New case "a hamlet ends in no ruled line": no sand at the sill, nothing over the edge, and `roadAt` agrees with the drawn road (read from the picture near its edge) at 100% of 127 points or more. Fails with the lawn rule, the road rule or the bend changed.

## Item 4: the quest crate (landed)
- One `parcel` in `campaign-wayside.js` `DRAW`, 132 triangles, used by both views: crate, red ribbon, torn cream scrap, gold pennant used nowhere else. Position, circle (.36 tile) and the place Bob picks it up from are unchanged, and the same check reads them on the old code.
- Seen in both views at the three crate spots and at a Dewmoor errand. New case "the quest crate is one drawing"; fails on the old code and when the circle grows.

## Item 5: line lengths (landed)
- `campaign-ground-cover.js` holds no line over 120 characters. The code before and after parses to the same syntax tree, so nothing it does has changed.

## Round 3: checks on the final code
- Before/after: `shots/round3-flat-gates-crate.webp`.
- Cost, worst found by the checks (main / all draws, triangles, MB): cities 131 / 218, 46.6k, 24 (budget 170 / 340 / 50k / 50); Wildlands roads 72 / 131, 37.0k, 16.3 (80 / 170 / 50k / 33); hamlets 58 / 98, 31.0k, 7.4 (90 / 160 / 60k / 16). A Wildlands screen with the crate: 44 / 92 draws before, 42 / 89 now, 108 more triangles.
- Painting a flat town, median of five in this machine's software browser: 613 to 953 ms before, 597 to 716 ms now.
- Collision in all twelve flat towns, read every 10 map px: identical to the starting code.
- Passed: world look (9 cases), world detail (14), saved spots (88 flat, 114 in 3D), caves, core, Outer and Elder walks (36 of 36), legendary pages, `Campaign*Test` and `GameJavaScriptRegressionTest` (137).
- Paper map: 28 of 29 in the full run ("the shield dock drives the map" read the dock while Bob was still settling), then 29 of 29 three times running and that case alone twice. The dock code was not touched this round.
- Failing the same way on the starting code: building cutaway (25 against 0) and challengers (8 against 20).
