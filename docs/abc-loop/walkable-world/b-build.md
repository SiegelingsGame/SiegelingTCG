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
