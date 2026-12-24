# Agent A notes, round 1: the walkable world (cities, rooms, Wildlands)

Labels used throughout. **[Read]** = a page I fetched and read this loop, link given. **[Code]** = read in the game's
files (line numbers at commit 93a5f21b). **[Measured]** = run by me in headless Chromium. **[Inference]** = my reading.
The five paper games were researched in `../paper-world-map/a-notes.md`; that work is reused by reference.

Code paths are under `src/main/resources/static/js/`. "W3D" = `campaign-world3d.js`, "MAP" = `campaign-adventure-map.js`.

## 0. The short version

1. The square ground is a drawing choice, not a rule. Each 1-tile cell is its own card. One soft ground material fixes
   every outdoor place at once, **without touching collision**, and halves the Wildlands' triangles. Prototyped.
2. The rooms are the cheapest big win. They are dark because sky and fog are near black; they look empty because the
   goods are **inside** solid shelf boxes; they cost up to 193 draws because every box is its own mesh. Prototyped:
   52-53 draws, full shelves, no black, a colour per realm.
3. The four Elder cities look the same because three tables have no row for them. Rows alone turn them gold, violet,
   pink-lilac and grey-sage. Prototyped. It costs texture memory and does not give them their own streets.
4. **The arena is the landmark slot.** Every city already has one identical striped arena standing just north of its
   seal, with a door and collision. Make that building the realm's map landmark and twelve cities become twelve places
   with no new collision. Not prototyped; this is my top design suggestion.
5. The Wildlands' problem is empty *screens*, not long walks: 45 of 48 tiles from Sanctuary to the crossroads pass no
   named place, though the walk takes only about 13 seconds.

Pictures: `shots/a-prototype-ground-elder.webp` (soft ground, Elder colours) and `shots/a-prototype-interiors.webp`
(rooms, then fire and ice roads with zone light). The scratch code file has been removed; B's shipped code replaces it.

## 1. Sources

### Places players love, and why

1. [TechRadar, The Thousand-Year Door](https://www.techradar.com/gaming/paper-mario-the-thousand-year-door-review) [Read].
   Rogueport is "one of the most unique and memorable locations in the entire Mario franchise thanks to its shadier
   elements"; locales are "all brilliantly varied". Takeaway: a town is remembered for one attitude and one odd object
   (the gallows in the square).
2. [Nintendo World Report, The Thousand-Year Door](https://nintendoworldreport.com/review/4281) [Read]. The harbour town
   and its pipe-filled sewer are the hub; towns hold friendly residents, shops and inns.
3. [Game Informer, same game](https://www.gameinformer.com/review/paper-mario-the-thousand-year-door/back-and-forward)
   [Read], the critic's no: "too much backtracking"; "With limited options for fast travel, the process was often tedious."
4. [Nintendo Life, same game on Switch](https://www.nintendolife.com/reviews/nintendo-switch/paper-mario-the-thousand-year-door)
   [Read]. A new pipe between two places cuts the retreads in chapter 4 "in half". Takeaway: shorten repeat walks.
5. [Eurogamer, Lumino City](https://www.eurogamer.net/lumino-city-review) [Read]. "every finial and fusebox speaks of a
   deep sense of craft"; the city "has real variety". Takeaway: buildings made *out of* a recognisable thing.
6. [Paper Cut Mansion, Steam reviews](https://steamcommunity.com/app/1004370/reviews/?browsefilter=toprated&p=1) [Read].
   Complaints: "every play feels almost exactly the same", "i just felt so lost", and a camera called "somewhat
   nauseating" because it keeps pulling to a centre. Takeaway: rooms need different *layouts*, and a steady camera.
7. [Smogon thread, favourite Pokemon places](https://www.smogon.com/forums/threads/your-favourite-place-route-city-etc-in-pokemon.3601564/page-3)
   [Read]. Players name towns by **one physical idea**: houses where you "see through the floor" to the sea; a snow town
   that "totally lives up to its name! The falling snow..."; a gear lift; a glowing mushroom forest. One complaint is
   that only the front of a big city can be entered. Fan posts, not a survey.
8. [Shacknews, Octopath Traveler II](https://www.shacknews.com/article/134209/octopath-traveler-2-review-score) [Read].
   **The warning for us**, from the closest visual relative: "The towns all look mostly the same and the connecting roads
   don't add too much, so expect to use the fast travel feature often."

### Craft: towns, rooms, wayfinding

9. [Director of Link's Awakening](https://zelda.nintendo.com/links-awakening/blog/director-yoshiki-haruhana) [Read].
   The aim was "peeking into a little diorama", while "being careful to avoid adding in too much detail beyond that";
   and "little details everywhere, even in those parts of the game that aren't part of the main story".
10. [80.lv, a detective game's rooms](https://80.lv/articles/how-an-art-team-created-lived-in-scenes-for-a-detective-game)
    [Read]. "We approached each room as a cinematic shot"; one benchmark room first; reused meshes with new materials;
    faked window light; light and colour "reflecting the personality of the person inhabiting each space".
11. [80.lv, Animal Village kitchen](https://80.lv/articles/recreating-animal-village-kitchen-from-the-legend-of-zelda)
    [Read]. Evenly lit, it "became very uniform and boring. It lacked focus"; two windows as main lights fixed it.
12. [80.lv, Cat Cafe diorama](https://80.lv/articles/cat-cafe-diorama-setting-up-lights-and-fog) [Read]. Glowing bulbs
    are mostly emissive material, helped by a few matching lights.
13. [GMTK, How Nintendo solved Zelda's open world](https://gmtk.substack.com/p/how-nintendo-solved-zeldas-open-world)
    [Read]. Many varied landmarks, lit or smoking, make "a breadcrumb trail of landmarks".
14. [Game Developer, realism and legibility](https://www.gamedeveloper.com/design/realism-and-legibility-in-open-world-level-design)
    [Read]. Paths, edges, districts, nodes, landmarks; "Flora and fauna can help define a district".
15. [Game Developer, videogame cities](https://www.gamedeveloper.com/design/urban-design-and-the-creation-of-videogame-cities)
    [Read]. "a city is its functions"; a central landmark sets tone and keeps people oriented.
16. [Game Developer, Sixth Street postmortem](https://www.gamedeveloper.com/design/level-design-postmortem-sixth-street-zenless-zone-zero-)
    [Read]. Spaces measured for combat made a corner store "appear as large as a stadium": size rooms for the camera.
17. [Nintendo Life, Octopath II developers](https://www.nintendolife.com/news/2022/10/octopath-traveler-ii-devs-aimed-to-make-its-hd-2d-visuals-picture-perfect)
    [Read]. "If we only increased the resolution of the background, the characters would look strange". Dress the world in
    big shapes, not fine noise, around our pixel-art people.
18. [Game Developer, gravity](https://www.gamedeveloper.com/design/breath-of-the-wild-open-world-analysis-gravity-to-go-forward)
    and [Nintendo Life, triangles](https://www.nintendolife.com/news/2017/10/zelda_breath_of_the_wilds_ingenious_design_is_all_about_triangles_apparently)
    [Read]. Terrain can guide without a heavy HUD; shapes that hide then reveal things create curiosity.

### Technique

19. [Boris the Brave, quarter tiles](https://www.boristhebrave.com/2023/05/31/quarter-tile-autotiling/) and
    [Excalibur, dual tilemaps](https://excaliburjs.com/blog/Dual%20Tilemap%20Autotiling%20Technique) [Read]. Half-cell
    offset grids give rounded edges from few tiles, but cannot make big swooping curves. This is my reason for a mask.
20. [three.js forum, splatting](https://discourse.threejs.org/t/basic-texture-splatting-need-help/2631) [Read]. Blend
    layers in one shader; "Using a mesh per layer isn't a good solution, you also will experience z-fighting."
21. [three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) and
    [MDN WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) [Read].
    Batch draws, use atlases, give yourself a texture-memory budget. The three.js page describes a version newer than our
    r149; do not assume every method on it exists here.
22. [Android, mobile lighting](https://developer.android.com/games/optimize/lighting-for-mobile-games-with-unity) [Read].
    With forward rendering real-time lights are "very expensive". Written for Unity; the cost model is ours too [Inference].
23. [NotBlox performance notes](https://raw.githubusercontent.com/iErcann/NotBlox/main/PERFORMANCE.md) [Read]. One
    shadow light, shadowless points for accents. A small community project.
24. [WebKit bug 195325](https://bugs.webkit.org/show_bug.cgi?id=195325) [Read]. Reports the warning "Total canvas memory
    use exceeds the maximum limit (384 MB)" and that setting a canvas to 0 size before dropping it helps. An old bug
    report, so the exact limit on today's phones is unknown.
25. [Simon Schreibt, Wind Waker](https://simonschreibt.de/gat/zelda-wind-waker-hyrule-travel-guide/) [Read]. Stepped,
    cheap circles of light on the floor stand in for real lights.

Tried, refused, and **not** used: thegamer.com, neogaf.com, unrealengine.com, rpgfan.com and medium.com pages.

## 2. What players love, turned into rules

| Finding | Evidence | Rule for us |
|---|---|---|
| A town is remembered for one physical idea | 1, 5, 7 | One sentence per realm; one big object that proves it |
| "Same town, other colours" is noticed and punished | 6, 8 | Colour is step one only. Shape must change too |
| Little things off the main path feel like love | 5, 9 | At least one prop per place that does something when touched or passed |
| Rooms fail when evenly lit | 10, 11 | One warm focus (the keeper's counter), light shaped by a window |
| Diorama means restraint | 9, 17 | Few, big, clear pieces; keep the ground quiet around people |
| Walking back is the most repeated complaint | 3, 4, 8 | Do not make roads longer. Make them denser. Leave fast travel alone |
| Landmarks lead people on | 13, 14, 15 | From any road point, something interesting is on screen or just appearing |
| A restless camera makes people ill | 6 | Clamp or ease; never re-centre on its own |

## 3. The brief, checked

**Confirmed:** square ground steps; flat, empty Wildlands stretches; dark, sparse, alike rooms; four alike Elder cities;
Emberfall and Sanctuary are the best places today.

**Corrected or added:**

- **How a look is chosen** [Code, W3D 3744-3760]: a city uses `CITY_PALETTES[palette] + 'City'` (W3D 233); everything else
  uses `AREA_LOOK` (W3D 3640), falling back to `verdant`. Light, shadow, psychic and undead are in neither.
- **Elder cities are generic for three separate reasons**: (a) no row in `CITY_PALETTES`, `AREA_LOOK` or `WALL_PAPER`
  (W3D 1919); (b) no street grid in MAP's `ATLAS`, so `describeArea` returns the old shared square; (c) without the paper
  flag they lose paper houses, wall dress, round plaza and crest too. Their rooms have no crest rug because MAP 496 asks
  for `ATLAS[run.area]` and `CREST_COLORS` (MAP 67) has no Elder rows.
- `ELEMENT_LOOK` (W3D 214) does hold Elder-like looks, but only old `loadRealm` uses them. The live game never calls it.
  Adding colours there would change nothing.
- **There is a minimap.** A corner tile map with fog, tap to enlarge, painted from the same `kinds` array as the ground.
  So: leave `kinds` alone and collision, prop placement and minimap all stay right.
- **Rooms do have windows.** The back one is hidden by the hanging sign; the side ones are off a phone's screen.
- **Bug: shelves are full, but you cannot see it.** The shelf is a solid 2.1-high box and the goods sit inside it
  (`loadInterior`, W3D 4423).
- **The arena is identical everywhere** (`_arena`, W3D 1739): one striped drum, only banner colours change.
- **The best identity objects are small.** Each core and outer city has its own square centrepiece (`_cityFountain`, W3D
  2795: hearth, crystals, sapling, conch, gear...), 1.35 tiles in radius. Right ideas, wrong size.
- **`capture.cjs` pictures lack the ink fold lines.** The game calls `inkScene()` after each load; the script does not.
  Draw counts taken with it are low. Please add the call so before and after match what players see.
- Its Elder "city" picture is the gate, not the centre, because Elder areas have no centre pin. Use map point (560, 520).

## 4. Baseline and budget

[Measured] 390x844, ink lines on, software rendering. Load times vary between runs. "All" includes the shadow pass.

| Place | Load ms | Main draws | Main tris | All draws | All tris | Canvas textures | Point lights |
|---|---|---|---|---|---|---|---|
| Emberfall | 620 | 150 | 34.8k | 309 | 111k | 69 MB | 8 |
| Frostveil | 776 | 165 | 23.3k | 311 | 60k | 69 MB | 8-11 |
| Rootwild | 730 | 149 | 36.7k | 331 | 114k | 71 MB | 8 |
| Zephyr Reach | 745 | 126 | 39.5k | 271 | 119k | 69 MB | 8-11 |
| Tideglass | 677 | 112 | 45.5k | 294 | 136k | 69 MB | 8-11 |
| Ironhold / Stormspire / Venomfen | 498-744 | 119-130 | 22-37k | 267-300 | 55-118k | 67-69 MB | 8-11 |
| Sanctuary plaza | 730 | 153 | 47.2k | 425 | 129k | 50 MB | 11 |
| Four Elder cities | 386-487 | 247-249 | 27-30k | 433-435 | 110-118k | 21 MB | 9 |
| Wildlands, 8 places | 395-598 | 37-75 | 53-74k | 107-168 | 81-128k | 30 MB | 4 |
| Hamlet | 376 | 80 | 39.1k | 145 | 106k | 15 MB | - |
| Rooms | 7-27 | 126-193 | 0.8-1.2k | 194-294 | - | 8 MB | 2-3 |
| Cave | 364 | 56 | 6.5k | 80 | 11.8k | 5 MB | 4 |

[Measured] Emberfall's two biggest textures are the round plaza (2048 x 2048, 21 MB with mips) and the painted flat
ground (1920 x 1920, 19 MB): 40 of 69 MB. The canvases they are drawn from hold more on top [Inference].

**Proposed ceilings for B**

| | Main draws | All draws | All tris | Canvas textures |
|---|---|---|---|---|
| City | 170 (Elder 260 until merged) | 340 (Sanctuary 430) | 140k | 72 MB, target 50 |
| Wildlands | 80 | 170 | 130k | 32 MB |
| Room | 70 | 100 | 6k | 12 MB |
| Hamlet, cave | 90 | 160 | 110k | 16 MB |

No new shadow-casting lights; no more point lights per place than today. Load no worse than 1.25x today's, measured three
times each and compared by the middle value.

### What a tall phone sees [Measured in Emberfall at 390x844]

| Distance north of Bob | Tallest thing that fits | Half width |
|---|---|---|
| 4 tiles | 6.1 high | 4.2 tiles |
| 6 | 5.1 | 4.4 |
| 8 | 4.1 | 4.7 |
| 10 | 3.1 | 4.9 |
| 12 | 2.1 | 5.2 |
| 16 | 0.2 | 5.7 |

Bob stands at the exact middle, with 3.7 tiles either side. South of him the screen shows 7 tiles. The HUD covers part of
the top, so treat these as upper limits. **Consequence:** a landmark must stand 4-8 tiles north of where people stop, be
3.5-5 tall and at most 6 wide. A spire far away cannot be seen by this camera.

## 5. Diagnosis by place

### Cities
- **Ground.** `_ground` (W3D 1158) lays one card per tile and per kind. In atlas cities the blocked cells are painted on a
  canvas (`_atlasTerrain`, W3D 2265), so painted land meets tiled street at a straight line.
- **No landmark.** `_atlasSetpiece` (W3D 2300) turns most pins into tiny houses or a waypoint box.
- **Same houses.** `_house` / `_paperHouseKit` (W3D 1309, 1385) recolour one shape; flower boxes and shutters appear even
  in the forge city.
- **Clutter on the crest.** Trees and lamps are placed by step along roads and may stand on the seal.
- **Gate roofs** fill the bottom of the arrival picture because Bob spawns just inside the wall.
- **The arena sits right behind the seal** [Measured from `describeArea`; cell = 5 tiles; column, row]:

| City | Seal | Arena | |
|---|---|---|---|
| Emberfall | 7,6 | 7,5.3 | straight north |
| Frostveil | 3,6 | 3,5.3 | straight north |
| Ironhold | 3,6 | 3,5.3 | straight north |
| Stormspire | 7,6 | 7,5.3 | straight north |
| Rootwild | 5,8 | 4,7.3 | north-west |
| Zephyr Reach | 5,9 | 6,8.3 | north-east |
| Tideglass, Venomfen | 5,8 | 6,7.3 | north-east |

  In four cities it is dead centre above the seal, about 3-4 tiles away; in the others half a screen to one side.
  A building up to 5 high there fits the measured view.
  The four Elder cities use the old shared square, so I did not measure a seal-to-arena line there; check it before Slice 4.

### Rooms
- [Measured] About **45%** of a phone picture is near black (four rooms sampled, 43-46%; near black = grey value under 40 of 255). In my prototype, 0-6%.
- Every room is 12 x 12 tiles; a phone shows about 7 across. So side walls, windows and half the props are never seen.
- Provisions, trader and broker share floor and wall colours; only rug and trim change. All homes share one layout.
- `_box` (W3D 4410) makes a mesh plus an ink line per plank.

### Wildlands
- One `verdant` look for the whole land (W3D 3640). Frostveil's road is as green as Rootwild's.
- `patchNoise > 0.64` turns tiles to sand: the scattered square patches.
- [Measured] Share of each road with **no named place on a phone screen** (gate, cave, hamlet, stones; meadows not counted):

| Road | Length | Empty | Longest empty run |
|---|---|---|---|
| Sanctuary to crossroads | 48 tiles, 13 s | 94% | 45 tiles, 12 s |
| Crossroads to Frostveil | 45, 12 s | 70% | 31, 8 s |
| Crossroads to Emberfall | 54, 14 s | 63% | 24, 6 s |
| Ice road to Caravan | 30, 8 s | 51% | 12, 3 s |
| Fork to Rootwild | 43, 11 s | 49% | 12, 3 s |
| Crossroads to Zephyr Reach | 54, 14 s | 36% | 12, 3 s |

  This is a calculation from positions and the view above at the game's 3.75 tiles a second, not a player test. The first
  road anyone walks is the emptiest one.
- All 12 hamlets are one drawing: three houses, a campfire, a stone.
- Eight realms are reached through the Caravan, not by road, so only four realms can tint the land by nearness.

### Caves
The best indoor places now: five themes with their own floor, rock and glow. They need only the ink-safe merge and a clear
way-out light. Lowest priority.

## 6. Prototypes: what was tried and what happened

| Test | Before | After |
|---|---|---|
| Soft ground, crossroads, main tris | 54.6k | 25.4k |
| Soft ground, fire road, main tris | 53.6k | 24.2k |
| Soft ground, Wildlands textures | 30 MB | 29 MB |
| Rooms, main draws | 126-193 | 52-53 |
| Rooms, all draws | 194-294 | 77-79 |
| Rooms, near-black part of the picture | 43-46% | 0-6% |
| Rooms, load | 7-27 ms | 17-67 ms |
| Elder colours, main draws | 248 | about 280 |
| Elder colours, textures | 21 MB | 40 MB |
| Elder colours, load | about 440 ms | about 400 ms more |

**What still looked wrong** (please do not copy these):
- Soft ground still shows some long straight seams where roads and patches follow whole tiles (see the fire road). The
  noise only moves the edge a little. Vary the *mask*: blur it or draw roads into it as curves.
- The land near Frostveil is slightly mint. Snow should win outright by the gate.
- Rooms are too saturated and too bright; the yard and the band above the wall are plain; shelves are cropped at the
  sides; the window light lies across the rug crest; layouts are still identical.
- Elder seals show the compass, lamps burn out to white, gate roofs still fill the bottom.
- The round 1 scratch code (since removed) left old code behind `if (0)`; B rewrote it cleanly in the new modules.

Not tested: a real iPhone, a real GPU, desktop, 320x568, landscape, long play, memory over many area changes.

## 7. What will wow you (ranked)

1. **The city's own landmark, standing where the arena is.** The tree house, conch, relay mast or bell frame from the map,
   built big behind the seal, with the arena door in its base. *Why:* the map picture becomes a real building you walk up
   to. Inspired by Lumino City's buildings made of things and players' one-idea towns. Risk medium: one new model each.
2. **Rooms as lit paper boxes.** The front wall is cut away like an opened gift box; light falls through a window shaped
   for the realm; the shelves are full. *Why:* biggest before/after for the least work. Inspired by Link's Awakening's
   dioramas and Papetura's glowing lamps (paper-map notes). Risk low.
3. **The land changes colour under your feet.** Green turns to orange card near Emberfall and to white near Frostveil,
   light and fog included. *Why:* the paper map's colours, walked. Phonopolis's beige-to-vivid idea (paper-map notes)
   used for geography. Risk low.
4. **Places that notice you.** Each city has one paper thing that moves as Bob comes near: the hearth puffs, the bell
   nods, the kite tugs. *Why:* the little details reviewers praise. Risk low if one per city, still under reduced motion.
5. **A trail of small wonders on the first road.** A paper windmill, a giant pinwheel, a fallen signpost, a bridge over a
   blue ribbon: something new at least every 12 tiles. *Why:* fixes the emptiest road, which everyone walks. Risk low.
6. **Folded realm gates in the Wildlands.** The gate you see from the road is cut in the shape of the realm's landmark,
   with its crest. *Why:* "that is the same place as on the map" before you enter. Risk low to medium.
7. **Repairs that show.** Once a realm is won, lanterns light, bunting goes up, and the landmark's flag flies. *Why:*
   progress in the world, not a menu. Use only state the page already has. Risk medium.
8. **Hamlets with a trade.** Not three houses again but a honey hamlet, a ferry hamlet, a stargazer hamlet. Risk low.

## 8. Identity sheets

Landmark, colours and crest follow the finished paper map. Ground / light / shade are the map's own `STOCK` colours.
"Never" is what would make it look like its neighbour. Everything here is my suggestion [Inference].

| Realm | One idea | City landmark (arena slot) | Ground, light, shade | Houses | Light | Moves | Room | Road and gate | Never |
|---|---|---|---|---|---|---|---|---|---|
| Sanctuary | Home, a honey castle | Existing castle, blue-roofed keep; leave the arena | `#ecd29a #f8e9c0 #b08350` | Cream, red and blue cones | Warm late morning | Flags | Cream walls, blue rug, pennant | Honey road, blue flags | More towers |
| Emberfall | The town in the oven | Stepped temple under a smoking volcano | `#d2703a #eda354 #5b3230` | Flat roofs, chimneys, no flower boxes | Low orange, dark edges | Smoke cards, lava strip | Brick, hearth as focus | Cinder road, torch pair | Green bushes |
| Rootwild | A town inside a tree | Tree-house root, arched door, round windows | `#74a055 #a0c46d #6a4a31` | Rounded, root-footed, mossy | Dappled green-gold | A leaf falls | Round window, stump table | Root arch, mushrooms | Square towers |
| Frostveil | Lanterns in the snow | Seven ice spires, gold windows | `#d3e7f4 #f6fcff #6f86bb` | Steep, white-capped | Pale blue, gold panes | Slow snow | Blue walls, quilts, stove | Packed snow, ice posts | Yellow grass |
| Zephyr Reach | The town that might fly off | Slim cream tower, blue cap, red kite | `#b3cd90 #dcebb6 #c0985a` | Thin, sail awnings | High, clear | Kite, pinwheels | Hanging charts, open shutters | Pale road, ribbon poles | Heavy stone |
| Tideglass | Living in a shell | Coral-pink spiral hall | `#efdcae #fbf0cf #b3986a` | Teal roofs, shell doors | Bright, rippling | Waves slide | Glass floor strip over water | Sand road, net posts | Brown timber |
| Ironhold | One great machine | Forge hall, green sawtooth roof, half gear | `#94a49a #bcc8b8 #4b5557` | Riveted card, sawtooth | Cool grey, copper glow | Gear turns | Workbench, hanging tools | Plate road, bolt posts | Flower boxes |
| Stormspire | Always one second before thunder | Relay mast, gold rings, violet cloud | `#7384c0 #a6b3e2 #2f3a72` | Tall, wired together | Dusk blue, yellow points | Rings lift; soft glow, no flashing | Coils, switchboard | Cable poles | Snow, pale ground |
| Venomfen | A greenhouse in a swamp | Green glass bell-house | `#94a552 #bcc777 #4d4a35` | On stilts, leaning | Hazy green, purple caps | Bubbles | Jars, drying herbs | Boardwalk, bulrushes | Clean paving |
| Dawnhaven | Always sunrise | Sunburst arch on cream steps | `#f2d27c #fdeebb #c08e45` | Low ivory, half-round gables | Long low gold | Sun fan opens | Fan window, white and honey | Cream steps, sun discs | Sanctuary's towers |
| Gloamwood | A town under the leaves | Five hooded violet crowns, crescent moon | `#66508f #8b74b8 #30244d` | Dark raised gables | Violet dusk, amber lanterns | A lantern sways | Low, amber lamp, deep rug | Plum road, lantern pairs | Black ground |
| Dreamfold | Rooms that fold wrong | Faceted pink-lilac dome, gold crescent | `#dda5d2 #f5d0ea #8d5f9f` | Nested arches, mirrored pairs | Soft, two-tone | Diamonds float | Stairs on a wall, odd door | Stepping cards | Amber lamps |
| Hollow March | A quiet, kind village | Timber bell frame, dull gold bell, bare tree | `#a096ae #c9c0d2 #584d6a` | Slate, patched, crooked | Misty silver | Bell nods | Candle shelf, mended quilts | Slate path, ringed stones | Gore, skulls |
| Wildlands | The page between the stories | Signpost between oak and fir | `#a5bd62 #c6d684 #6b7f41` | - | Fair day | Grass, birds | - | - | Whole screens of one tile |

The Elder names are the map's working names and are unapproved; do not add them to new printed text.

**Room kit.** Four *layouts*, so shops are not all one room: shop (counter centre), trader (counter left, crates right),
broker (corner desk, maps), home (table, bed, hearth). On top, per realm: wall card, floor card, window shape, rug crest,
one signature object. That is 4 layouts + 13 kits, not 52 rooms. Sanctuary's forge, provisions and lodge keep their props.

**Hamlets.** Three arrangements (ring, street, waterside) times a trade prop: hives, ferry, kiln, telescope, looms,
mushroom beds. Keep the waystone and quest crate where they are.

**Wildlands by nearness.** Emberfall side: orange card, stumps, warm rocks. Frostveil: white, firs, ice posts. Zephyr
Reach: pale grass, ribbon poles, leaning trees. Rootwild: deep green, big roots, mushrooms. Sanctuary: orchards, fences.
Caravan: striped cloth and wheel marks, with small flags for the eight realms reached from there.

## 9. Teach B, in build order

*Round 2 update: slices 0 to 6 are built. The current list is "R2.8 Teach B, round 2" near the end; the rules below still apply.*

Put new work in new ES5 modules (for example `campaign-world-ground.js`, `-rooms-kit.js`, `-landmarks.js`), called from
one-line hooks. PR 1419 adds 148 lines to `campaign-world3d.js` and PR 1432 bumps the same `?v=` numbers.

### Slice 0. Fix the ruler
Add `inkScene()` and the Elder centre point to `capture.cjs`; re-take the baseline.
**Done when** the pictures show fold lines, and draw counts are within 10% of section 4.

### Slice 1. Soft ground and zone light (every outdoor place; most effect per line)
1. Keep `_ground`'s `kinds` exactly as built. Replace only the road, sand and grass *drawing*.
2. Make one quad mesh per 12 x 12 cell with one Lambert material. Give it a mask with one texel per tile (R road, G sand),
   `LinearFilter`, and noise in the shader to bend the edge. Add a cream cut edge and a soft dark line under it.
3. Feed grass and earth colours from a second small texture, mixed from the four road realms and Sanctuary by distance.
4. Mix sun, sky, fog and background by the same weights, a little each frame.
5. Tint trees and bushes the same way. Drop the square sand patches or draw them as round scraps.
6. Exclude ground from `inkScene`. Set `customProgramCacheKey`. Colours can be raw bytes: this r149 setup works directly
   in screen colours.

**Done when**
- `kinds`, `free()` results and the minimap are byte-identical before and after for all areas (dump and compare).
- No straight ground edge longer than 3 tiles in any Wildlands capture, except bridges and paving.
- Wildlands main triangles are at least 35% lower; draws no higher.
- Sampled ground by each of the four gates is nearer to its own realm's `STOCK` colour than to any other's.
- Bob and all people still stand out: check a grey copy of each capture.
- If the shader fails to compile, the old tiles are drawn.

### Slice 2. Rooms
1. Collect all `_box` calls into one `KitMesh` (W3D 675) and one ink-line mesh. Keep clickable things and moving things apart.
2. Open the shelves: back, sides, boards, then goods **in front**. Lay out the four plans.
3. Replace the void with a realm-coloured yard, a cut card base and a step. Give it a hedge, crates or a lamp.
4. Move windows to where a phone can see them. One warm focus at the counter; darker corners.
5. Lay window light beside the rug, not over the crest. Make it still.
6. Add Elder rows to `CREST_COLORS` and `paintCityEmblem`, and drop the `ATLAS` condition for rugs.
7. Limit camera travel, but let the player see both ends of the room. If shelves are cropped, bring them in rather than
   zooming out.

**Done when**
- At 390x844, near-black is under 8% of the picture (Gloamwood under 15%).
- Main draws at most 70, all draws at most 100.
- Goods visible on every shelf; exit, keeper and every blocked box are where they were, or the flat fallback was changed
  to match.
- Shown four rooms of one realm without labels, C can name which is shop, trader, broker and home.
- Shown one shop from 13 realms, C can name at least 11 against the map.

### Slice 3. Elder cities, colours first
1. Add four rows each to `CITY_PALETTES`, `AREA_LOOK` and `WALL_PAPER`; add four crests and four centrepieces.
2. Turn lamps down in the light and pink cities. Keep Gloamwood readable: ground no darker than the map's `#66508f` where
   people stand.
3. Halve the plaza texture (2048 to 1024) in **every** city. That should save about 16 MB each [Inference: a quarter of 21 MB].

**Done when** the four cities are told apart in one-second glances, textures are at most 45 MB, and doors, temples, the
return point and collision are unchanged. **Do not** add street grids in this slice (owner question 1).

### Slice 4. A landmark in every city
1. Build **one** benchmark first: Emberfall or Frostveil, where the arena is dead centre. Have C grade it. Then the rest.
2. Same footprint, same door point, same id as the current arena, and still named as the arena. At most 5 high, 6 wide,
   2.5k triangles and 6 draws after merging. Register it so it fades when Bob walks behind.
3. Keep trees and lamps at least 3 tiles from the seal and off the line between seal and landmark.
4. Change house shape by realm: roof type and two add-ons (chimney, snow cap, stilts, sail). Remove flower boxes where the
   sheet says so.
5. One moving thing per city, a transform only. Still under reduced motion.
6. Lower or fade the gate roofs while Bob is on the arrival tile.

**Done when**
- Standing on the seal at 390x844, the landmark's top is on screen and at least 60% of it is uncovered, in all 12 realms.
- Shown grey silhouettes only, C matches at least 10 of 12 to the paper map.
- Arena entry works in every city; `solid` is identical.

### Slice 5. The Wildlands' roads
1. Work out points every 12 tiles on each road and place a small wonder near each, beside the road, never on it.
2. Start with Sanctuary to the crossroads.
3. Cut gate shapes by realm. Give hamlets their arrangements and trades.
4. Instance grass tufts, flowers and pebbles by region, in 12-tile groups so off-screen ones are skipped.

**Done when** no road has an empty run over 14 tiles by the section 5 calculation; budgets hold; every quest, cave,
hamlet and patrol can still be reached (walk the grid from Sanctuary in a script).

### Slice 6. The four small map items
"Next" tag beside its own place at 320x568; a folded map or compass on the World Map button; landmarks smaller on short
landscape screens; slip centred when it has no marks. Small, separate, and safe to ship any time.

### Checks for every slice
`node --check`; the existing campaign checks (two known failures: building-cutaway and challengers; do not add more);
captures at 390x844, 320x568, 844x390 and 1920x1080; reduced motion; ten area changes in a row with
`renderer.info.memory` back near its start; flat 2D fallback; `?v=` bumps on every page; `progress.md`. The dock stays the
navigation and must not be covered.

**If only three slices fit: 1, 2, then 3.** They cover every place, change no layout, and all three were tried. Slice 4 is
the biggest wow but the most new art.

### What not to do
- Do not edit `kinds`, `solid`, pins or doors to make a picture work.
- Do not add real lights for glow. Use bright card and painted pools of light.
- Do not ship big detailed textures. They fight the pixel-art people and phone memory.
- Do not copy names, characters, layouts or signature looks from the five games.
- Do not lengthen roads, rotate the camera, or re-centre it by itself.
- Do not make Dawnhaven a second Sanctuary, or Gloamwood a black screen.
- Do not answer open story questions through scenery (scars, the wall, the Lords).

## 10. Risks

1. **iPhone.** Nothing here has run on one. Canvas memory is the main worry; the old report cites a 384 MB limit. Free
   canvases by setting their size to 0 after upload, but only where nothing redraws them later.
2. **Shader patch.** `onBeforeCompile` depends on three.js r149's own shader text. Keep the tile fallback.
3. **Open pull requests** 1412, 1419 and 1432 were all open when checked. New modules reduce, not remove, conflicts.
4. **Merging breaks per-object features.** Fading, clicking and ink lines each expect separate meshes.
5. **Moving a room's furniture** changes collision in two renderers. Change both or neither.

## 11. Questions for the owner

1. Should the four Elder cities get their own streets? Draft PR 1412 has grids for them. My default: colours, houses and
   landmark now, streets later.
2. May the arena *become* the landmark building in each realm? My default: yes, keeping its name and door.
3. Are Dawnhaven, Gloamwood, Dreamfold and Hollow March approved names? Default: not printed in new text.
4. How dark may Gloamwood be? Default: dusk, never night.
5. Should winning a realm change its city (lights, bunting)? Default: a small sign only.
6. Can someone try each slice on a real iPhone? Default: ship slice 1 by itself and ask for that check.

---

# Round 2 additions

Written after C's round 1 grade (91.5). Labels as before: **[Read]**, **[Code]**, **[Measured]**, **[Inference]**.
Measured on a private copy of commit 53cac5a4 at 390x844, software rendering.

Pictures (before on top, prototype below): `shots/a-r2-gates.webp`, `shots/a-r2-open-land.webp`, `shots/a-r2-gloamwood.webp`.
The scratch code file has been removed; B's shipped round 2 code replaces it. Picture ruler: `calm.py`.

## R2.0 The short version

| Gap | Cause found | Tried | Result |
|---|---|---|---|
| Gate edge | The map simply stops. Beyond it lies one plain plane, 0.6 lower | A second sheet of the *same* soft ground outside the gate, with road and dressing | Biggest blank patch in the lower third: 15-26% down to 2-6% in all 12 cities |
| Open country | Nothing is grouped; loose beads and single tufts | 669 groups in five regional sets, plus the open country's own | Blank share 37-57% down to 23-35% |
| Gloamwood | Ground, trees, landmark and paving are all violet | Dusk sage ground, paler paving, lighter crowns | Landmark against ground: colour difference 35 to 56 |
| Paving seams | Every tile shows the *same quarter* of a texture, so neighbours never match | One 4x4-tile sheet, laid by world position | Step across a tile edge: 50 down to 10 (inside a stone sheet: 7-8). Loads faster too |

## R2.1 New sources, all fetched and read

29. [80.lv, vegetation tips for shooters](https://80.lv/articles/level-design-tips-for-placing-vegetation-in-fast-paced-multiplayer-shooters)
    [Read]. "Small objects should be grouped with larger ones to create clear, larger shapes"; many bushes and grass planted
    apart make "visual noise"; keep a zone clear where players must be seen; use no more than three size groups.
    **This names our problem exactly:** beads, tufts and rocks, each on its own.
30. [Game Developer, building forests](https://www.gamedeveloper.com/art/art-tips-for-building-forests) [Read]. "Resist the
    urge to scatter foliage and trees evenly"; cluster boldly and leave other parts "practically barren". Small plants at
    the foot of big ones also hide ugly joins with the ground.
31. [Foundry dev blog 46](https://www.paradoxinteractive.com/games/foundry/news/dev-blog-46-force-of-nature) [Read]. Layered
    noise: one mask for clearings, one for grass clumps, a third inside it for flower clumps. A very broad light/dark noise
    helps "break up the underlying tiling terrain textures".
32. [80.lv, Simon Barle on vegetation](https://80.lv/articles/tips-on-utilizing-vegetation-in-game-scenes) [Read]. A few large
    "anchor" plants with small ones around them; real triangles are usually cheaper than stacked see-through cards.
33. [80.lv, Dorfromantik](https://80.lv/articles/how-dorfromantik-expands-its-cozy-world-through-minimalist-design) [Read].
    "we regularly check everything in grayscale to validate the value structure"; "Readability through value and then add
    atmosphere and emotion through hue and saturation". They also watch for "too much visual noise".
34. [Game Developer, Bloodless](https://www.gamedeveloper.com/art/deep-dive-behind-the-starkly-stylish-art-direction-of-bloodless)
    [Read]. Seven shades for scenery plus five accent colours "that were not affected by lighting".
35. [Wayline, limited palettes](https://www.wayline.io/blog/limited-color-palettes-game-art) [Read]. If all colours are close
    in brightness, "the image will appear flat and lack depth". A general guide, not a game team's account.
36. [Game Developer, composition in level design](https://www.gamedeveloper.com/design/composition-in-level-design) [Read].
    Foreground is "commonly overlooked in games" and should frame the main subject and relate to it. Plan the picture for a
    known standing point, the "observation spot". Our arrival tile is one.
37. [Unity, level design basics](https://unity.com/blog/level-design-basics) and
    [Game Developer, Ethan Carter](https://www.gamedeveloper.com/design/guiding-the-player-leading-lines-in-quot-the-vanishing-of-ethan-carter-quot-)
    [Read]. Hedge rows, a change of floor and road markings lead the eye. Unity adds that a line only guides when there is a
    choice, so outside our gate the road is for *finishing the picture*, not guidance.
38. [Model Rail, planning a model scene](https://pocketmags.com/model-rail-magazine/nov-24/articles/how-to-plan-set-up-a-model-scene)
    [Read, free part only]. Plan the backdrop early, with the scenery; hide what the viewer does not need to see.
39. [GamesRadar, A Short Hike's developer](https://www.gamesradar.com/games/open-world/a-short-hike-dev-says-wheres-waldo-moments-like-zelda-breath-of-the-wilds-korok-seeds-help-to-stop-you-getting-too-bored-when-traveling-around-in-open-world-games)
    [Read]. Small finds "stop you getting too bored" or "post a question: what's around that corner?"
40. [Eurogamer, Tearaway](https://www.eurogamer.net/tearaway-review) [Read]. The rustle of paper sells the world; objects
    that respond to touch are praised, but piling on inputs "becomes a frustrating fumble". So: small and automatic.
41. [Godot Shaders, texture without repeats](https://godotshaders.com/shader/seamless-texture-sampler-without-repeating-patterns-tiling/)
    and [Wikipedia, Wang tiles](https://en.wikipedia.org/wiki/Wang_tile) [Read]. Two known cures for repeats: two reads of the
    texture chosen by noise, or tiles with matching edges. I tried neither; world-position mapping was enough.

**Not read, so not cited:** trains.com scenery articles (refused), Inigo Quilez's texture-repetition page (not found) and Tuts+
on vistas (refused). I found no source about pop-up book base edges, and no A Short Hike or Animal Crossing talk on ground
cover. The edge composition below is therefore my design, built on 36-38.

## R2.2 The ruler: `calm.py`

"Calm" means a small neighbourhood (about 5% of the picture's width) where neither light nor colour changes noticeably.
The script gives the calm share and the biggest calm rectangle, for the whole picture and the lower third.
Sanctuary's plaza, the best place in the game, is 7% calm.

It measures emptiness, not beauty: noise would pass. Always look at the pictures too. Small tufts break a rectangle, so in
open country use the calm *share* and the group count.

## R2.3 Outside the gate (fix 2)

**Before** [Measured]. Bob arrives in the middle of the screen, about 2.5 tiles inside the map's end. The screen shows some
7 tiles south of him, so everything below the gate is the plain plane from `_ground` ("Outer ground beyond the map edge").

**Composition** (bottom of the screen upward)
1. **Torn edge.** The town's own ground runs 1-3 tiles past the gate and ends in an uneven cut with a shadow.
2. **Outside land** in a neighbouring tone: the town's ground mixed about 28% toward the Wildlands' `#a5bd62`.
3. **Road**, 3 tiles wide, starting under the gate and bending gently one way until it leaves the bottom of the picture. Add
   broken wheel marks and about 25 pebbles, or the road itself becomes the next blank patch.
4. **Two low fences** on the first 3-7 tiles; one side stops early, so it does not look like a corridor.
5. **Staggered groups**, left and right in turn, every 1-1.5 tiles: flowers, stones, stump, grass. Use the realm's cloth
   colour for flowers. Keep them under 0.7 high.
6. **Existing big trees** stay as the dark frame at the sides (source 36).

**How** [Code + prototype]. Call `CampaignWorldGround.build` a second time with a small grid (map width x 14 tiles), a group
moved to `z = mapH` as its scene, the town's ground as "sand" and the outside tone as "grass". No shader change is needed.
Bob cannot walk there, so collision, `kinds` and the minimap stay the same.

**Cost** [Measured]: about 2,400 triangles, 2-10 ms, and, together with the new paving, 0-1 *fewer* main draws in all 12
cities (hamlets 0-3 more). Texture memory with the new paving:
0.3 MB more.

**Target, at 390x844 on the arrival tile**

| Lower third | Before | Prototype | Target |
|---|---|---|---|
| Cities: biggest calm rectangle | 15-26% of it | 2.2-5.9% | **at most 6%** |
| Cities: calm share | 48-57% | 19-26% | **at most 30%** |
| Hamlets: biggest calm rectangle | 7-24% | 2.0-6.8% | **at most 7%** |
| Hamlets: calm share | 40-53% | 9-34% | **at most 35%** |

Also: road reaches the bottom edge of the picture; at least 3 groups visible; Bob, the exit button and gate fully clear. I
photographed all 12 cities but only 4 of 12 hamlets. Sanctuary was already good (3% and 28%).

**Still wrong in my version:** at hamlets the new road meets the old one in a straight line with a colour change. Start the
new road in the *last kind and colour* used inside, and hide the join under a plank step or gate stones. The fence is
partly lost behind trees. I did not check 320x568, landscape or desktop; at 1920x1080 more than 14 tiles may be needed.

## R2.4 Open country (fix 3)

**Rule: a group, then a rest.** Never one bead, one tuft, one rock.
- **Group:** one patch of tinted ground (4-5 flat discs), a main thing, and a fringe. About 1.1-2 tiles in radius.
- **Four kinds:** flower *drift* (12-18 blooms of **one** colour, 4 tufts), *clover* mat, *tall grass* (8-10 tufts), and an
  *anchor* (stump, rock pair, mushrooms, ice shards) with grass and a few flowers at its foot.
- **Choose by broad noise**, so drifts sit near drifts and clover near clover (source 31). A third are anchors.
- **Leave about one spot in seven empty** on purpose.
- **Remove the loose beads** in the Wildlands (`_clutter` flowers). This also settles optional item 6.

| Region | Ground groups | Flowers | Anchors |
|---|---|---|---|
| Home | Clover, mid grass | White, butter, pink | Stump, stones |
| Sanctuary | Mown stripes, clover | Sunflower gold, white, poppy | Hay roll, stump |
| Frostveil | Snow humps, blue sedge | Pale blue, white, lilac | Ice shards, capped stones |
| Zephyr Reach | Cream feather grass | Coral poppies, white | Leaning tall grass, ribbon stake |
| Emberfall | Rust grass, ash patches | Yellow, dark red | Burnt stump, cracked rock |
| Rootwild | Ferns, deep clover | Cream, orange | Mushrooms, roots |
| Caravan side | Trampled patches, wheel marks | Mixed, few | Dropped crate, scrap of striped cloth |

Hay, ribbon stakes, roots, cracks and Caravan items are suggestions; I did not draw them.

**Mix patch colours 35-50% toward the ground they lie on.** My first try left scarlet stains in green land at the border.
Even after mixing, Emberfall's patches look slightly strong.

**Keep people and Siegelings clear**
- Nothing within 2.6 tiles of an actor. For roaming Siegelings use their roam radius plus 1.
- Nothing solid, and nothing taller than 0.8 (Bob's waist). Tall grass at most one group in three.
- No pure white, yellow or red bigger than a bloom: those belong to Bob, foes and signs.
- At least 1 tile from roads, water, doors and roadside wonders.

**Targets a test can measure**

| Off-road phone screens | Now | Prototype | Target |
|---|---|---|---|
| Groups on screen: poorest 5% / middle / richest 5% | 0 by design | 4 / 7 / 10 | **at least 3 / 6-8 / at most 11** |
| Different kinds: poorest 5% / middle | - | 2 / 3 | **at least 2 / 3** |
| C's five spots: calm share of the picture | 37-57% | 23-35% | **at most 36%** |
| C's five spots: biggest calm rectangle | 1.9-5.3% | 1.0-1.9% | **at most 2.5%** |

Count over a 5-tile grid of open spots at least 6 tiles from a road (180 screens in my run). A screen is 4.2 tiles to each side, 9
north and 5.5 south. Add: **each region's three most common kind-and-colour pairs must differ from its neighbours'**.

**Cost** [Measured]: 669 groups, 183k triangles stored in 70 cells of 16x16 tiles, and 9-25k more in
view at C's five spots. Main draws there 38-47 (35-42 before); main triangles 37-52k (26-33k before), so up to 2k over the
50k line. The Wildlands arrival went from 77 to 81 draws, one over its limit. Texture memory unchanged. **Load rose about
200 ms** (218 to 420, middle of five), because each blade is built one by one.
**So:** build about 12 group shapes once and copy them, turned and tinted, into each cell's arrays. A test of just that copy
took 17 ms in Node; it leaves out upload and patch mixing. Aim for **at most 60 ms and 170 triangles a group**
(mine average 273), which should bring both limits back [Inference].

**Trap:** faces that are "lit like the ground" must be wound upwards. With `DoubleSide`, a face wound the other way flips
its normal and turns black. My first wheel marks did this. Winding correctly also lets you drop `DoubleSide` for flat pieces.

## R2.5 Gloamwood and other one-colour realms (fix 4)

Colour difference here is plain Lab distance; dL is the difference in lightness alone.

**Rendered, view from the seal** [Measured]

| Against the ground | Now | Prototype |
|---|---|---|
| Landmark | 35 (dL -34) | **56** (dL -27) |
| Tree | 38 | **55** |
| Paving | **15** (dL +6) | **34** (dL +12) |

Now, the landmark is already much darker than the ground, but it shares its *hue*; so does everything else. And paving is
almost the same lightness as the ground, so streets do not lead. Changing the ground fixes both at once.

**Four rules**
1. **Ground gives up the realm's hue.** It takes the greyest colour in the picture. The realm's hue belongs to buildings.
2. **Paving is the lightest large layer:** at least 10 L above the ground as drawn.
3. **Landmark and trees sit below the ground in lightness**, and the landmark's sunny side is lighter than its trees.
4. **One warm accent, only where people live:** windows, lanterns, stall cloth, landmark's foot. About 3-5% of the picture,
   in small spots, as bright card that ignores the light (source 34).

**Gloamwood's colours** (authored)

| Layer | Now | Use | Tried? |
|---|---|---|---|
| Ground: middle, low, high | `#7078ac #545c92 #9290c4` | `#6b8c86 #4f6e70 #93b29c` | Yes |
| Look `grass` | `#767eb2 ...` | `#6f9088 #5b7c78 #86a698 #4c6a6a` | Yes |
| Look `sand` | `#9c98cc ...` | `#9db3a2 #8aa294 #b0c4b2 #7a9286` | Yes |
| Paving stones; mortar | `#b9add6 ...`; `#6d5f94` | `#d6cbe2 #c6bad6 #e6ddec #b7aaca`; `#7d6e98` | Yes |
| Front crown | `#8b74cc #6d57ae #5a4694` | `#c4b2f0 #8f79cc #6d57ae` | Yes; gain is small |
| Side; back crowns | `#7a63b8 ...`; `#5a4694 ...` | `#a48fdc #7b64b8 #5d489a`; `#7c67b6 #5d4a98 #8a75c0` | Yes |
| Landmark foot, lowest ring | `#8d80bc` | `#ffd79a`: a pool of lantern light | Yes; drew brown, so make it glow |
| Trees | `#3f7288 #548c9c #8a6fc0` | Keep the teal pair; use violet for one tree in six | No |
| Accent | `#f0a53c`, glow `#ffb648` | Keep | - |

The ground still says dusk, not night. The two spots C named, streets away from the seal, gain most (pictures 2-5). What is
left: the crowns' lit edge needs more. Add a thin strip of `#ffd79a` card along each front fold rather than lighter violet,
and light the moon (it draws brown now). In the last street view big lawns are still 66% calm in the lower third: use
section R2.4's groups in city lawns too (mushrooms, violet drifts, fallen leaves).

**Other realms: authored colours against their ground**

| Realm | Paving | Leaf | Roof | View |
|---|---|---|---|---|
| Frostveil | **5** (dL -4) | 52 | 61 | Weakest paving of all. Its hex outline saves it at the seal. Make side streets bluer: `#a9c3dc` |
| Zephyr Reach | 34 | **11** | 55 | Trees melt into grass. Lean on the pink and pale leaves |
| Hollow March | 17 | **11** | 34 | Same; use the amber leaf for one tree in three |
| Poison, Earth | 31-33 | **14-16** | 46-83 | Leaf close to ground, but roofs carry it. Fine |
| Dreamfold | 17 | 24 | 42 | Fine; teal accent does the work |
| Ironhold | 23 | 21 | **19** | Roofs close to ground. Darken roof to about `#3f7466` |
| Stormspire | 36 | 32 | 33 | Good model of a one-hue realm |
| Gloamwood now | 23 | 24 | 31 | All three middling, and all one hue |

**Target:** authored paving at least 15 from the ground, roof at least 25, and leaf at least 15 *or* one leaf colour in
three at least 30 away. Rendered at the seal in Gloamwood: landmark at least 50, trees at least 40, paving at least 30 and
at least 10 L lighter. Frostveil is the one realm where paving may be *darker* than the ground, since snow is the light.
Of these other realms I tried none; the replacement colours are suggestions.

## R2.6 Paving without seams (fix 5)

**Cause** [Code]. `groundSet` lays one unit plane per tile with `repeat 0.5`. Every tile therefore shows the same quarter of a
2x2-tile texture, chosen from four textures. The painter does wrap its stones, but the wrap edge is never used, so no two
neighbours can match. [Measured] Lightness step across a tile edge **50**, against **7** between neighbouring dots inside.

**Cure, tried.** One 384x384 sheet covering 4x4 tiles, with texture position taken from the tile's place in the world.
Stones sit on a wrapped, shaken grid (12 x 12), so each dot checks 25 stones, not 306.
- Step across the wrap edge: **10**, against 8 inside. No seams in any capture.
- Same memory as four 192 sheets. Two draws or fewer instead of up to six.
- Painting takes 54-123 ms. Whole load: Gloamwood 206 to **125 ms**, Emberfall 189 to **126 ms** (middle of five).
- `half()` must run first, then set `repeat` to 0.25, or it is reset.
- Works for Sanctuary too (seen in `sanctuary-spawn`). I changed `plaza` and `walk` only; the tile *fallback* for road, sand
  and grass has the same fault but shows no stones, so leave it.

The pattern repeats every 4 tiles. I could not see it in phone pictures; check 1920x1080, where C saw seams best. If it
shows, use source 31's broad light/dark wash. Do not add two-read blending: it would blur the cut edges of the stones.

**Target:** edge step no more than 1.5 times the inside step; load no slower than now.

**Same fault, one more place:** hamlets and Sanctuary use this painter too, so one change fixes all.

## R2.7 Optional items 6 to 9

- **6. Flowers:** done by R2.4. A bloom is a thin stem and five flat diamond petals round a dot, tilted to the camera, 0.13-0.18
  across. About 18 triangles. It reads as a flower at phone size.
- **7. Rocks and ponds:** put a dark ellipse 1.35 times the rock's width under it and sink the rock 10%. For ponds, keep
  the water tiles for collision but draw the *shore* from the soft mask: lift `light` around water so the pale sheet
  overlaps the bank, and lay reed groups on outer corners. Not tried.
- **8. Temples:** one flat add-on over the door, cut from the realm's landmark: flames, leaf fan, icicles, sail, shell,
  half gear, rings, bell glass, sun rays, crescent, folded diamond, small bell. One shape each, under 150 triangles.
- **9. A thing that notices Bob:** build three, and do them well.

| City | When Bob comes within 3 tiles | Lasts |
|---|---|---|
| **Hollow March** | The bell nods twice, as if to say hello | 1.6 s |
| **Emberfall** | The hearth puffs one extra smoke ring | 1.2 s |
| **Gloamwood** | The nearest lanterns swell from dim to bright, one after another | 1 s, stay lit while near |
| Dawnhaven | Sun fan opens a little | later |
| Zephyr Reach | Kite dips | later |
| Rootwild | A bird card pops out of a window | later |

Rules [Inference]: one per city; start on *entering* the circle, not every frame; wait 8 s before repeating; ease with a
settling swing; move or tint existing pieces only; no sound, button, reward or text. Under reduced motion, only Gloamwood's
glow may change, and at once. `moves[].step(group, t)` already gives the timer version; pass Bob's distance as a third value.
Gloamwood's version also helps fix 4. Test: far away nothing changes; inside the circle the part has moved after 0.5 s; back
at rest after 2 s; still under reduced motion.

## R2.8 Teach B, round 2 (in build order)

1. **Paving** (smallest, safest, and buys load time). Then **trapped saves** (C's fix 1, yours alone).
2. **Gloamwood's colours.** Tables only. Update `paintAtlasGround`, `CITY_PALETTES` and the landmark together, and view the
   flat fallback, which shares the first.
3. **Outside the gate**, one shared function for cities and hamlets.
4. **Group shapes**, once, in a new module. Use them in gate aprons, open country and big city lawns.
5. **Rocks, ponds, then three noticing things.** Temples if there is time.

**Done when**
- Paving: R2.6 target met in all 14 paved styles, and seen clean at 1920x1080.
- Gates: R2.3 targets met for 12 cities and all 12 hamlets at 390x844. No blank edge at 320x568, 844x390 or 1920x1080.
- Open country: R2.4 targets met, and `kinds`, `solid` and `circles` are identical before and after.
- A walk past ten wild Siegelings and all people: nobody has more than a tenth of their body behind dressing.
- Gloamwood: R2.5 rendered targets met.
- Budgets: cities 170 main draws; Wildlands 80 draws, 50k main triangles, 33 MB; load no slower than round 1's.
- Look at every picture in grey (source 33).

**Do not**
- Do not chase `calm.py` with noise or tiny scatter. Fewer, larger groups.
- Do not make the area outside the gate walkable, or put anything there that looks like a goal.
- Do not move arena pins. C and I agree.
- Do not copy the prototype: it has scratch names, wraps nothing, and builds slowly.

## R2.9 Not verified

- Real iPhone or graphics chip; live server; desktop, landscape and 320 px views.
- Wild Siegelings among the new dressing: my stand-in run had none, so the clearances are reasoned, not seen.
- Flat 2D view: my groups and aprons exist only in 3D. They are not solid, so the views still agree on collision.
- Load times come from one shared computer; compare them only with each other.
- Whether players feel the difference. No player test was run.

# Round 3 additions

Written after C's round 2 grade (95.0). Same labels. Everything [Measured] ran on a private copy of commit aa025b44 at
390x844 in headless Chromium with software rendering, on the 3D view alone (`campaign-area-fixture.html`).
Picture: `shots/a-r3-flat-sill-crate.webp` (flat Gloamwood before and after; crate in 3D twice and flat; Windrow and Dewmoor
gates, before and after each).

## R3.0 The short version

- C is right about `_treeMeshes`. **Nothing ever reads it**, so delete it rather than empty it.
- Four smaller faults of the same kind turned up. One can keep every old place alive: a picture that fails to load.
- The page-memory check is cheap (about 48 s) and fails clearly on today's code: 17 old places alive, against 0.
- The two green blocks are the square town sheet painted over a violet page. All twelve cities have the same fault.

## R3.1 New sources, all fetched and read

42. [three.js manual, how to dispose of objects](https://threejs.org/manual/pages/how-to-dispose-of-objects.html) [Read].
    Card memory is freed only by calling `dispose()`; a level change is named as a good moment. `renderer.info` counts
    textures, geometries and programs. It says nothing about JavaScript objects, which is why B's test passed.
43. [Chrome DevTools, heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots) and
    [memory problems](https://developer.chrome.com/docs/devtools/memory-problems) [Read]. A snapshot starts with a clean-up
    and holds only what is still reachable. "Retainers" names what holds an object. Start and end with a forced clean-up.
44. [Nolan Lawson, fixing memory leaks](https://nolanlawson.com/2020/02/19/fixing-memory-leaks-in-web-applications/) and
    [fuite](https://nolanlawson.com/2021/12/17/introducing-fuite-a-tool-for-finding-memory-leaks-in-web-apps/) [Read].
    One warm-up run, then repeat a set number of times and look for things that grow by that number. One clean-up may not
    be enough; he takes three.
45. [Playwright, `page.requestGC()`](https://playwright.dev/docs/api/class-page) [Read]. Its own example is ours: hold a
    `WeakRef` to the suspect, request a clean-up, expect it gone. It warns that collection is not guaranteed.
46. [MDN, WeakRef](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakRef) [Read]. A target
    just created or just read stays alive until the current job ends. So load, clean up and look in **separate** `evaluate` calls.

Not readable: the threejs.org `/manual/en/` pages and their GitHub sources (404), and the DevTools protocol page (empty text).

## R3.2 The leak, confirmed

[Measured] Laps of nine places (four cities, Wildlands, a shop, a hamlet, a cave, Frostveil), clean-up forced after each lap.

| After lap | Today: page memory | Today: old scenes alive | `_treeMeshes` gone | All R3.3 scene fixes |
|---|---|---|---|---|
| 1 | 71 MB | 7 of 8 | 17 MB | 10 MB |
| 2 | 127 MB | 14 of 17 | 17 MB | 10 MB |
| 4 | 238 MB | 28 of 35 | 17 MB, 1 old scene | 11 MB, none |

About 56 MB a lap, 6 MB a place. Only 8 MB of each lap is plain objects; 47 MB is typed arrays (shape data).
**`Runtime.getHeapUsage().usedSize` alone shows a seventh of the leak.** Add `backingStorageSize`, or read
`performance.memory.usedJSHeapSize`, which matched the sum here. Buffers on the card also grew by about 304 a lap, and
`renderer.info` did not show it. Places without trees were let go, which fits the cause.

## R3.3 Audit of everything else

**Fix these** (all in `campaign-world3d.js`)

| What | Where | Harm | Evidence |
|---|---|---|---|
| `_treeMeshes` | 3022, 3077, 5037-5039 | every place with trees, for ever | [Measured] |
| Waiters on a picture that fails | `_spriteTex` 1006, used by `_cutout` 2948 | `load` has no error callback, so each waiter keeps its mesh and **its whole old scene**. Live case: an Outer Knight's card art missing or offline (4156) | [Measured] 5 of 5 old scenes alive; 0 of 5 after the fix |
| `_emblems.scene` | `_emblemTex` 2451 | one old scene, until another place draws an emblem. A room or cave draws none, so the town stays | [Measured] always 1, never grows |
| Swapping the follower in one place | `setFollower` 3274 | old shape and strips stay on the card, one more shape per swap | [Measured] 107, 109, 111, 113 shapes; level after the fix |
| Instanced meshes never get `dispose()` | `_disposeScene` 1151 | their position and colour buffers wait for the browser's own clean-up | [Code]; once scenes can go, the buffers do go |

**Safe, leave alone** [Code unless marked]

| What | Why it is safe |
|---|---|
| `_spareTex` (lent sprite windows) | [Measured] level at 14 from lap 2; holds textures, not actors |
| `imgTex`, `atlasBags`, `knightTex`, `_paperTexes`, `_leafTex`, `haloTex`, `bubbleTex` | one entry per picture or name |
| `trees, circles, npcs, popups, doors, paperSpin, crystals, lampSpots, actors, cityMoves, _loose, _meadow` | replaced in `_newScene`; `buildings` too |
| `_pop`, `_stock`, `cover`, `apron` | replaced or cleared per place; hold at most one |
| three's own shadow-material store (keyed by material, never emptied in this version) | [Measured] level. It grows only for a **shadow-casting** see-through card with no `customDepthMaterial`, so always give one |
| `resize` listener, `ResizeObserver` | once per world, removed in `dispose()` |
| HD bridge `seen`, `found`, `padCache` | one small entry per place id; `seen` is the map fog and is meant to stay |
| Flat map `images`, `terrain`, `sayTimer`, window listeners | `images` cleared per place, one canvas, one timer; the map is built once per page |
| City `grainMap`; cover `made`, `seenCol`; wayside `sketches`; caves `sheets` | one per colour, kind or cave |
| Ground textures | freed through `CampaignWorldGround.free` |

The rest of the ground, cover, city, wayside, rooms and caves code hangs what it builds on the scene, or on lists above.

## R3.4 The memory check

Extend `campaign-world-detail-check.cjs`; keep the old card-count case, which guards the other half.

```js
async 'an old place can be forgotten'(b) {
  const p = await world(b);
  await p.evaluate(() => { window.left = []; const make = w3._newScene;
    w3._newScene = function () { if (this.scene) left.push(new WeakRef(this.scene)); return make.apply(this, arguments); }; });
  const LAP = [['fire'], ['shadow'], ['wildlands'], ['fire', 'fire-shop'], ['wildlands', 'dewmoor'], ['wildlands', 'hollow-gaze']], out = [];
  for (let i = 0; i < 3; i++) {
    for (const [a, inside] of LAP) { await p.evaluate(([a, n]) => { show(makeRun(a, n)); }, [a, inside || null]); await p.waitForTimeout(20); }
    for (let k = 0; k < 4; k++) { await p.requestGC(); await p.waitForTimeout(50); }
    out.push(await p.evaluate(() => [left.filter(r => r.deref()).length, performance.memory.usedJSHeapSize / 1048576]));
  }
  assert.equal(out[2][0], 0, 'old places are still held');
  assert(out[2][1] - out[0][1] < 5, 'page memory grows with every lap');
}
```

[Measured], four laps, run twice on the fixed copy with the same result to 0.1 MB:

| | Old places alive after laps 1-4 | Page memory, MB |
|---|---|---|
| Today | 5, 9, 13, 17 | 52, 89, 126, 162 |
| Fixed | 0, 0, 0, 0 | 9.7, 10.2, 10.4, 10.6 |

- **The alive count is the real test**: it is yes or no and names the fault. The 5 MB limit catches things other than scenes
  (today grows 73 MB between laps 1 and 3, the fixed copy 0.7).
- Lap 1 is the warm-up. Three laps are enough, about 36 s. Keep a town, a room and a cave in the lap: rooms and caves
  expose `_emblems`.
- The last place must not be counted: it is on screen. The wrapper above records a scene only when it is being left.
- `show(...)` must sit in braces, so its result is not sent back. Do not call `deref()` in the call that loads a place.
- Add the failed picture: load a town, call `w3._cutout('/img/not-there.webp', 3, 3, 1, 1)`, leave, expect the town gone.
- Prove it: put one `_treeMeshes` line back and see the case fail.

## R3.5 Flat Gloamwood, and the two green blocks

**Cause** [Code + Measured]. The flat view paints the ground from two tables. `paintTerrain` fills the whole page with
`PALETTES.shadow` (violet `#66508f`). Then `paintAtlasGround` paints `ATLAS_GROUND.shadow` (green `#577e69`), but clips it to the
blocked `#` squares of the 11 by 11 plan. So the walkable squares and everything outside the plan stay violet. In the bottom row
only the gate square is open, so the five `#` squares each side end as two green slabs with ruled edges.
It is in the other three towns I drew too (Emberfall, Dawnhaven, Zephyr Reach), and the code is shared by all twelve.

**Fix**, tried on four towns; no new colours needed:
1. In `paintTerrain`, for a town with an `atlas`, take ground, light and dark from `ATLAS_GROUND` and only the road from `PALETTES`.
2. Call `paintAtlasGround` **before** the roads are stroked, and drop its clip, so one sheet covers the page.
3. Show where Bob can walk as one paler sheet with round corners: collect the open squares, inset 22 px and joined to open
   neighbours, in one `Path2D`. Stroke it 50 px in the low colour, then stroke 42 px and fill with ground mixed 42% to light.
   Use `lineJoin: 'round'`. Avoid `ctx.filter`; I have not confirmed it on iPhones.
4. Run that sheet on below the gate square to the end of the page.

Leave `ATLAS_GROUND` itself alone; the 3D lawns use it. How far flat is from the 3D ground as seen on screen (Lab; median of
four spots; 3D Gloamwood `#57757b`, its paving `#b597cc`) [Measured]:

| | Gloamwood | Wind | Earth | Fire | Ice | Water |
|---|---|---|---|---|---|---|
| Page colour today | 42 | 49 | 38 | 37 | 32 | 31 |
| Same place with `ATLAS_GROUND` | 17 | 22 | 14 | 13 | 9 | 13 |

Gloamwood's flat road is already 9 away. Stormspire goes the other way (1 to 17) and Dreamfold slightly (11 to 16): still one
sheet, but look at both.

## R3.6 Hamlet sills

**Straight line** [Measured]. Windrow and Dewmoor have sand squares in their last two rows right up to the map's edge. The land
outside is a second sheet that knows nothing of them, so it starts as lawn. The line is where the two sheets meet.
**Fix**: in `loadArea`'s ground function, for a hamlet, return `'grass'` instead of `'sand'` in the last two rows
(`z > mapH - 3`), after the road and path tests. The ground shader then rounds the sand off by itself. Sand and grass collide
the same, so nothing else changes.

**Paving on the grass** [Code]. The pieces are placed against the road's *squares*, but the shader bends the drawn edge by up to
about half a tile. **Fix**: give `campaign-world-ground.js` a small `reads(kinds, W, H, 'road')` that repeats the shader's bend
(`MAP`, first lines) and its blur, and keep a piece only if every corner reads above **.62** (the drawn edge is .47).
Leave the random calls as they are, or every flower outside the gate moves. Put a note beside both copies of the bend.

[Measured] Cost: draws unchanged (98, 99 and 96), triangles slightly fewer.

## R3.7 The quest crate

One drawing for both views, a new `parcel` in `campaign-wayside.js`'s `DRAW` (the card builder in 3D, its sketch in flat):
- a torn cream scrap on the ground, about 1.3 tiles wide, so it never sits brown on brown;
- the crate, 0.64 wide, warm card with a paler lid, dark end straps and one red ribbon over the top;
- a gold pennant on a stick, tip at about 1.3 tiles. **Gold pennant = this is what you were sent for.** Use it nowhere else.

[Measured] 116 triangles; the ink lines are a second draw, so it is two draws against today's two boxes. Clear in green and in
orange land, and in flat. Registered height goes from 0.48 to 1.2 so the tag sits above the pennant. Circle and approach stay.

What went wrong first: a cream label on the front read as a small house with a door, and the pennant looked olive until its
`glow` was 1.7 (the sun is behind it).
Not needed: motion. If B wants some, sway the pennant, and hold it still under reduced motion.

## R3.8 Teach B, round 3 (in build order)

1. **Write the R3.4 check first** and watch it fail.
2. In `campaign-world3d.js`:
   - delete all three uses of `_treeMeshes`;
   - in `_newScene`, add `this._emblems = null`;
   - in `_disposeScene`, `if (o.isInstancedMesh) o.dispose()`;
   - in `_spriteTex`, pass an error callback that drops the waiters **and** the `imgTex` entry, so it is tried again next time;
   - in `setFollower`, dispose the old mesh, shadow and strip textures. Do not dispose `own`; it is lent.
3. Hamlet sills, two small edits. Then the flat towns. Then the parcel.
4. Correct the leak sentence in `progress.md` and `b-build.md`: round 2 freed the graphics card, but the page kept every place with trees.
5. If touching `campaign-ground-cover.js` anyway, break its 200-character lines.

**Done when**
- The new check passes, and fails with any one of `_treeMeshes`, `_emblems` or the error callback put back.
- C's own measure is level: the real `campaign.html` after 4, 8, 12 and 16 places.
- Flat: no violet page round a green square in Gloamwood, and no ruled edge by any of the twelve gates.
- All twelve hamlet gates: no straight colour change at the sill, no paving on grass.
- The parcel is found in both views at 390x844 in all three crate spots and at one hamlet errand.
- Existing checks still pass. On my copy: world-look 9 of 9 and saved spots in both views, with every change in; world-detail
  9 of 9 before I added the error callback and the follower clean-up.

## R3.9 Not verified

- The real `campaign.html`, a real phone, and memory across battles. My laps used the 3D view alone.
- Flat towns: seen as whole sheets for Emberfall, Dawnhaven, Zephyr Reach and Gloamwood; seen as a phone screen only for
  Gloamwood and Emberfall. The other eight are inferred from shared code. The flat picture shows my first try, with small nicks
  along the pale sheet's edge; joining squares as in R3.5 step 3 removed them.
- Hamlet gates: four looked at (Ashgrove, Windrow, Pinecrest, Dewmoor); city sills not changed or looked at this round.
- Dewmoor's outside road has a small upright step in its cream edge, before and after my change. Cause not found.
- The crate at a hamlet errand spot, and the seed sack, were not drawn.
- `performance.memory` gave exact figures in this Chromium; other builds may round it. The alive count does not depend on it.
