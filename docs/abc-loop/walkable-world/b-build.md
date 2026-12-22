# Agent B build log: walkable world, stage 1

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

## Known gaps
- Flat-view caves cannot be walked through; the starting commit has the same fault.
- Flat-view rooms still sit on a black surround.
- Slices 4 to 6 not started.
