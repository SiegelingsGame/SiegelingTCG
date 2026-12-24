# Regional pages: ideas, pick, and all fourteen places

## Ideas, ranked

1. **One leaf deeper in the same atlas (picked).** The tapped landmark grows into its own spread; the town unfolds round it. Same book, sea, slip and dock, so nothing new to learn.
2. **Each landmark opens like a doll's house.** Charming, but shows inside a building, not where things are.
3. **A card slides up with a small town plan.** Quick, but a second panel over a map, and too small at 320 px.
4. **Continuous zoom from world to town.** Players miss it (see b-research.md), heavy to draw.
5. **A flat plan with icons.** Clear, and exactly what the owner did not ask for.

## The rules every page keeps

Torn sea page and cover, cream cut edge and ink line, light from the upper left, labels as paper tags, one hero, real streets. Bob's usable places are named; everything else is unnamed scenery. North and west stay north and west.

## The fourteen

| Place | Silhouette | Paper mechanism | Ground |
|---|---|---|---|
| **Rootwild** (done) | Great tree over the square, temple gripped by roots, burrow, leaf-roofed shop, stump with a nest | Tunnel book: leaf frames slide in from the edges, near ones dark and big | Moss terraces, dirt lanes, roots hanging from the bank |
| **Sanctuary City** (done) | Drum Arena with keep and towers behind, inside one ring wall | The wall rises first, then the castle folds flat and the Arena stands up in its place | Honey cobbles in rings, fountain square |
| **Emberfall** (done) | Volcano with a stair, ridge of teeth behind the temple | Ridge V-fold; one lava strip pulls through to the sea | Its own coast, rust and black shelves |
| **Frostveil** (done) | Spire palace, crown of crystals | Clear ice sheets from both sides | Its own coast, frozen lake and stream, floes |
| **Zephyr Reach** (done) | Wind tower, winged temple, kites | Plateaus rise on stilts with rope bridges | Its own coast in stepped bands |
| **Wildlands** (done) | Signpost at a crossroads, five towns at the shores | Neighbour islands fold out as flaps, one per road | Its own coast: meadow, ponds, caves, hamlets |
| Tideglass | Spiral shell hall | Sliding wave strips at the front | Tide pools, piers, sandbars |
| Stormspire | Coil tower | Zigzag spring that shoots up | Slate terraces, cable lines |
| Ironhold | Foundry with two chimneys | Turning wheel (volvelle) that drives gears | Plate metal, rails, slag heaps |
| Venomfen | Glasshouse dome | Bell-glass that lifts off | Bog islands, duckboards |
| Dawnhaven | Sunburst gate | Fan that opens like rays | Wheat steps, white paving |
| Gloamwood | Crescent and thorn trees | Shadow theatre: black cutouts in front of a lit sheet | Dusk moss, lantern paths |
| Dreamfold | Observatory dome, floating blocks | Vertical slats that change the picture | Impossible steps, mirrored tiles |
| Hollow March | Bell tower on a hill | Coffin-lid flaps that lift | Grave terraces, dead trees |

Sealed, all eight alike: an unpunched press-out sheet. Scored houses and trees, dashed folds, blank landmark, wax seal. It must not hint at the real plan.

## Asset list

All in code: shared town kit (shop, tent, wagon, house, gate, temple, flags), Rootwild set (temple, leaf shop, stump, burrow, trunk gate, leaf frames, boughs, patches), Sanctuary set (Arena, gate, wall, towers, provisions, forge, lodge, fountain, small town houses), press-out sheet. Reused: world landmarks, emblems, seals, banners, the four core Knights' paper cutouts.

## Art prompts, if painted art is ever wanted

- "Cut-paper pop-up book spread, cream cut edges, dark plum ink outline, soft light from the upper left: a woodland town seen through layers of leaf frames, a tree-house hall in the middle, a small stone temple held by roots behind it. No text."
- "Same style: a round walled honey-stone city with red and blue cone roofs, a drum-shaped arena with a blue-roofed keep behind it, a fountain square and small houses. No text."

Every page uses its island's own coast from the world map (owner decision); the ideas above rise from that land.

## Plan for stage 4: smooth transition, local maps, corner map

### What the local level shows

| Place | Always printed | Fills in |
|---|---|---|
| Realm town | The town's landmark | Streets, doors, square, gate, chests seen |
| Sanctuary City | The Arena | Rings of streets, four shops, House, wall, gate |
| Wildlands | The signpost | Roads, hamlets, cave mouths, caravan post, ponds |
| Cave | Its mouth | Chambers, passages, chest spots; dark paper with a pale cut edge |

People are drawn only while they are near Bob, on every map, bought or not.

### One drawing source

`CampaignLocalMap.draw(ctx, area, knowledge, box, detail)` is the only painter. It reads the walk's own tile grid (`world3d.kinds`, `solid`, `buildings`, `pois`, the padding), never a second copy. The corner map calls it with little detail, once per area, into an off-screen sheet, and shows a window of that sheet. The local map calls it with full detail. Both use the same `knowledge`, so they cannot disagree. An area Bob is not in has no grid on the device; its page needs the grid builder to run without the 3D scene. That must be proved first, for the caves as well.

### Knowledge: how walked ground is kept

- One bit per tile, one record per area: `{w, h, v, bits}` in base64, under `sieglingsCampaignWalked:<run token>`. A 60x60 area is 450 bytes, about 600 characters.
- `w`, `h` and `v` (a hash of the solid tiles) guard against a changed layout: a mismatch drops that area's record.
- Written at most every two seconds, on leaving an area and on `pagehide`. Records of other run tokens are removed when a new run starts. With storage blocked it lasts for the visit.
- Reveal radius stays 7 tiles. In caves it stops at walls, or a passage would show the next chamber.
- `found` landmarks follow from the bits: a landmark is known when its tile is.

| State | Drawn |
|---|---|
| Unwalked | Blank paper with faint fold lines and the main landmark. Nothing else is in the canvas, DOM or spoken text |
| Walked | Full ink; the border is a soft torn edge made from the tile bits |
| Bought | All ground, doors, hamlets, meadows and chest spots, an opened chest open. Ground Bob has not walked is a shade paler |

### Cost while walking

- Standing still: nothing. The key is the tile, as today.
- New tile: set up to about 150 bits, repaint only that 15x15 tile patch of the off-screen sheet, then copy one window to the 104 px corner canvas. Today the whole map is masked again on every tile. Target under 2 ms, measured on the Wildlands with the phone profile.
- Entering an area: one full low-detail sheet, built in the loading fade.
- The big local map paints on opening, one job to a frame, and is freed on closing.

### One transition between any two levels

Stage 2 already moves a page by a single value `t` from 0 (on the parent) to 1 (open), with one camera: the child's place and size on the parent. Stage 4 turns that into `move(from, to, rect)`:

- World to region uses the island's coast; region to local uses the landmark's outline; the corner map uses its own box, so tapping it opens the local map from the corner.
- A direction change reverses from the present `t` with its present speed. The build queue keeps its finished jobs, so turning back never redraws.
- One page builds at a time; the parent's canvas stays until the child is fully open. At most two levels hold a canvas.
- With reduced motion: a short cross-fade.

### Server change for maps

- `CampaignPlaces`: a `MapStock(areaId, price)` list per shop beside `Stock`. Sunleaf Provisions: Sanctuary 10, Wildlands 25, Hollow Gaze Cave 15. Each realm's shop: its town 10 and the cave of its element 15.
- `CampaignRun.maps`: a set of area ids; old saves load it empty. `buyMap(token, areaId)` follows `buyRoomItem`: in that shop, visited, not owned, gold, journal line, `persist`. It never touches `run.items`.
- The run view sends `maps` and, inside a shop, only the maps that may be offered.
- What a bought map adds beyond the walk grid (chest spots) is sent only for owned areas. The town grids themselves are already in the page's scripts, so "sealed maps are never sent" can hold for server data, not for those layouts. **Tell the owner before building.**

Java tests to add in `CampaignServiceTest`:
`buyingAMapTakesGoldAndIsJournaled`, `aMapIsNeverBoughtTwice`, `aMapNeedsEnoughGold`, `aMapIsSoldOnlyInItsOwnShop`, `sealedOrUnvisitedMapsAreNeverOffered`, `aMapIsNotAnItem` (bag, barter, Arena), `mapsSurviveSaveAndLoad`, `oldSavesLoadWithNoMaps`, `chestSpotsAreSentOnlyForOwnedMaps`; in `CampaignStoryTablesTest`: `everyRealmShopSellsItsTownAndItsElementsCave`, `hamletsBrokersAndTradersSellNoMaps`.

### Stage 3 first (built; see b-build.md)

The points table can already list a spot as not printed (`unprinted`). The eight pages then need one function from the run to a step (sealed, open, visited, rallied or bought), and the step decides which points are replaced before anything is laid out.

## Part C as built

- Region to local carries the tapped thing's cutout, not its outline as planned: the same drawing on both pages needs no second shape, and folds flat when the inner map does not show it.
- The corner map becomes the page: the same piece of paper, at the same place on it, grows until the page is round it.
- The corner map is printed by its own small painter from the local map's model, ground and cutouts, because the page's drawing list is made for one full sheet.
