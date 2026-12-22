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
(rooms, then fire and ice roads with zone light). Code: `a-prototype.diff`. It is scratch code to learn from, not to merge.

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
- `a-prototype.diff` leaves old code behind `if (0)`. Rewrite cleanly in the new modules.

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
