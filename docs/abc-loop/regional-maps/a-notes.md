# A notes, round 1: a regional map behind each of the fourteen places

How to read this file:
- **[Evidence]** is stated by a page I opened and read. Quotes are exact.
- **[Repo]** was read in this repository on 2026-12-24. Line numbers are of that day's files.
- **[Measured]** came from a small script of mine run on the repo's own grids. Nothing was built.
- **[Inference]** is my own conclusion. Teach B is all inference unless marked.

Not repeated here: paper look, light, springs, label floor (11px), marks and rotation are in `../paper-world-map/a-notes.md`;
each realm's colours and identity are in `../walkable-world/a-notes.md` section 8. Both still hold.

**The finding in one paragraph.** Players like a second map level when it opens where they pointed, shows streets and
services, and remembers where they were. They complain when the level changes as a side effect of zooming, when it resets,
and when a city map shows no buildings. Our own code adds two traps: the approved grids name about a hundred spots of which
**most do nothing**, and the server sends every sealed realm's temple and Legendary by name. So the page's worth is not detail.
It is: *what can I do here, and where is it?*, drawn as a pop-up you would open for its own sake.

---

## 1. Sources

19 opened and read. **Full** = the article's whole body. **Part** = the parts named. Older notes' sources are not counted.

### Moving between map levels
| # | Source | Read | Takeaway |
|---|---|---|---|
| Z1 | [Steam thread: "So...what happened to Local Map?"](https://steamcommunity.com/app/2623190/discussions/0/604154837573044650) (Oblivion Remastered) | Part: first 15 of 32 posts | Local map hides behind zooming the world map. One player wants "a keybind each for local and world map, and zoom capability in each without the zooming causing any switching". Another dislikes that reopening "will reset to the world map". |
| Z2 | [Steam thread: "Dungeon map, where?"](https://steamcommunity.com/app/2623190/discussions/0/604154270792689880) | Full (12 posts) | "who would guess that zooming in a world map will CHANGE the map after a certain zoom level". "annoying as hell to do it all the time again and again". |
| Z3 | [Gamepressure: how to use that local map](https://www.gamepressure.com/newsroom/using-local-map-in-oblivion-remastered-confuses-players-heres-how/z57dd6) | Full | The other side: calls the same zoom switch "rather intuitive as to modern game standards". Yet the site needed a guide for it. |
| Z4 | [PC Gamer: Starfield's city maps](https://www.pcgamer.com/starfield-city-maps) | Full | City maps where "buildings and streets aren't represented at all". A player: "I spent 45 minutes looking for a gun store because the maps refused to tell me if one existed". |
| Z5 | [GamesRadar: the Starfield map is not going down well](https://www.gamesradar.com/the-starfield-map-is-not-going-down-well) | Full | Same complaint: no city layouts, so finding a place is "distractingly hard work". One player accepts a blank map for uncharted places, but not for cities. |
| Z6 | [Stamen: the map in Breath of the Wild](https://stamen.com/?p=19280) (two working cartographers) | Full | Zoom is "docked to certain levels". Zoomed out, "only labels for major regions are shown". The mini-map shows town shops and inns on entering a village. Map icons share the design of the thing in the world. Duplicate labels are a known flaw. |
| Z7 | [Stamen: the map in Elden Ring](https://stamen.com/cartographers-play-video-games-a-review-of-the-map-in-elden-ring/) | Part: map-level, fog and icon passages | Praises "being able to see into the fog of war areas slightly- it's not a complete blank slate". Criticises guide icons that stay after a goal is done, and calls two parallel maps "a bit confusing and jarring". |
| Z8 | [Hornbæk, Bederson, Plaisant 2002: zooming with and without an overview](https://courses.ischool.berkeley.edu/i247/s04/resources/p362-hornbaek.pdf) | Part: abstract, discussion, advice | 32 people. 80% preferred having an overview "to keep track of their position", but were faster without it on the map that had labelled *levels*. Switching between two windows cost time. |
| Z9 | [Bederson & Boltman 1998: does animation help build mental maps](https://www.cs.umd.edu/hcil/trs/98-11/98-11.pdf) | Part: abstract, method, discussion | Animating the viewpoint "improves users' ability to reconstruct the information space, with no penalty on task performance time". Small study, a family tree, one-second moves. Some said it slowed them down. |
| Z10 | [NN/g: animation duration](https://www.nngroup.com/articles/animation-duration/) | Part: all but the closing section | "200–300 ms can be appropriate" for a big screen change; 400 ms is "very slow"; at 500 ms "a real drag". The more often it is seen, the shorter. Leaving should be quicker than arriving. |

### Pictorial, park and tourist maps
| # | Source | Read | Takeaway |
|---|---|---|---|
| P1 | [Airikka & Masoodian 2019: survey of 35 illustrated city maps](https://acris.aalto.fi/ws/portalfiles/portal/37508449/A_Survey_of_the_Visual_Design_of_Cartographic_and_other_Elements_of_Illustrated_Tourist_Maps.pdf) | Full | What goes wrong, named: small pictures with too much detail, icons that look alike, pictures that "do not stand out from the background", decoration that draws "too much attention" or blocks information, colours never explained. Advice: be "moderately expressive". |
| P2 | [National Geographic: National Parks maps](https://www.nationalgeographic.com/science/article/heres-why-national-parks-maps-are-some-of-the-best) | Full | "the first thing it has to be is pretty." A hidden shared grid under every map, yet "Every map is custom made ... 'One-size-fits-all design doesn't apply.'" "More detail isn't always better"; some things are left off on purpose. |
| P3 | [ICA MapCarte: Sam McKim's park souvenir maps](https://mapdesign.icaci.org/tag/theme-parks/) | Full | Labels sit "effortlessly in the design"; characters and running water give life; people replay a visit and plan the next one from it. |
| P4 | [Rod Hunt on briefing illustrated maps](https://rodhunt.com/different-types-styles-uses-of-illustrated-3d-isometric-maps-created-by-rod-hunt) | Part: his process and the park, city and landmark examples. A professional's sales page. | "Clarity of navigation is essential ahead of the detail". For a park: "playing with scale". For a landmark map: plain ground, highly drawn landmarks. |

### Paper engineering
| # | Source | Read | Takeaway |
|---|---|---|---|
| E1 | [Davis Publications: investigating paper engineering](https://www.davisart.com/sites/default/assets/File/investigating-paper-engineering.pdf) | Most of a two-page teaching plan | A pop-up "must adhere to both pages in a spread"; that is why it moves as the page opens. Complicated books are "several simple processes" combined. The V-fold is one of them. |
| E2 | [Maisonneuve: The Wow Factor](https://maisonneuve.org/article/2005/09/15/wow-factor) (Robert Sabuda) | Part: first two thirds | One big moment per spread, started as a plain white model and refined up to ten times. The magic is that "your hands make that magic happen". Lift-the-flap books "relied on the element of surprise". |

### Locked and hidden
| # | Source | Read | Takeaway |
|---|---|---|---|
| L1 | [Game Developer: King Knight's map](https://gamedeveloper.com/design/king-knight-s-map-building-secret-paths) (Yacht Club Games) | Part: the map half | "focused on one screen each, as we wanted them to feel both unique and digestible", "almost like a paper map". Hiding routes made planning impossible, so they made all paths visible: "all the information they need to make decisions". |
| L2 | [Game Maker's Toolkit: designing mysterious games](https://gmtk.substack.com/p/the-secret-to-designing-mysterious) | Part: locked doors, rules, landscape | A locked door asks "what's behind the door? And how do I open it?" Too many at once can overwhelm. |
| L3 | [Game Developer: touring Super Mario World](https://gamedeveloper.com/design/touring-super-mario-world-in-2014) | Part: only the overworld paragraph | Secret stages are hidden, then revealed "as silhouettes once the player has cleared a number of nearby stages". |

[WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) (part) confirms 24px is the minimum rule and 44px the enhanced one. We keep 44.

### Not read, so not used
- Kotaku on Far Cry 5, Final Fantasy XV and Starfield maps: 403. I saw only search summaries.
- Grabler et al. 2008, *Automatic Generation of Tourist Maps* (EPFL, Stanford, Berkeley copies): 405, 404, no reply. The best-known paper on this; its rules are **not** cited here.
- Material Design's research post on container transform: the page came back empty.
- The World's pop-up video article: empty. Attractions.io's map interview: redirected to an index. TV Tropes, Interface Spoiler: 403.
- I found no study of map label density on phones and no source on how paper engineers plan a *town* spread. Those numbers below are mine.

---

## 2. Concepts and context

### 2.1 Changing level
- **[Evidence]** The complaint is not "two levels". It is a level that changes as a *side effect* (Z1, Z2) or loses your place (Z1).
  Labelled levels helped people find things and get less lost (Z8). A moving viewpoint helped them remember the layout (Z9).
- **[Evidence, conflict]** Z9 used one second. Z10 calls half a second a drag. Z10 is about screens you see often, and Z9 about learning a space.
  **[Inference]** Same movement, two speeds: a slower first opening of each place, then quick.
- **[Inference]** So: a tap opens a level, never a pinch. The thing you tapped is what grows. Back lands on the same place, still chosen.

```
Tap Rootwild on the world map
  world:   other places fall flat ──┐
  the tapped tree-house stays up ───┼─ slides and grows into the page's own landmark
  region:  sheet opens under it, town pops up from the gate northwards
Back: the town folds, the tree-house shrinks to its island. World map, Rootwild still chosen.
```

### 2.2 What earns a label
**[Evidence]** Players want services by name (Z4), readable small pictures that differ (P1), and only the big names at the wide level (Z6).
**[Repo]** Here is what each grid token really does.

| Token | Meaning | Does it do anything? | On the page |
|---|---|---|---|
| G | Gate to the Wildlands | Yes | Label **The Wildlands** |
| C | Town square: the realm's Knight | Yes | Label with the Knight's name (core), **SiegeKnight** (Outer, Elder) |
| D | Legendary Temple | Yes, only once rallied (`campaign-adventure-map.js:241-247`) | Label always when open; door shut until rallied |
| lots | Shop, Broker, Trader, a house | Yes (`cityDoors`, :193) | Label |
| V | Realm rival | Outer and Elder only, until beaten (:229-232) | Label **Realm rival** while there |
| T U | Hamlets | **No** | Small houses, no name |
| M Q R P B | Puzzles, quests, a cave, a course, a lesson | **No** | Scenery, no name |
| K S X | Closed streets and the square behind them | **No.** X cannot be reached in any of the 12 grids | A closed paper street, no name |
| N | Junction | Overflow for challengers | Nothing |

Proof that M, Q, R, P, X, B do nothing:
- They are pushed only as `atlas-setpiece` props, never as actors (`campaign-adventure-map.js:265-267`; actors are built at 226-252).
- The 3D kit builds them "without promising unbuilt quest interactions" (`campaign-world3d.js:2411`).
- `atlasWalk` makes K, S and `#` solid (:80). **[Measured]** Walking the grids from G reaches every square except K, S and X.
- `docs/campaign/CORE_ATLAS_RUNTIME.md` and `OUTER_ATLAS_RUNTIME.md` call them scenery and barriers.

**Surprise.** The HD corner map already shows these names. `campaign-world3d.js:3786` registers T U B D M Q R, and `campaign-hd-map.js:216`
prints "Discovered: Ember Forge: Temper Timing" when Bob walks near. Not ours to change here, but it is not a licence to repeat it.

**Duplicate-name trap.** Four core realms' scenery shares names with **real** Wildlands places: hamlets Ashgrove, Cinderrest (real one: Cinder Rest),
Pinecrest, Frostpine, Windrow, Galemoor, Mossbank, Fernhollow; caves Cinder Maw, Frozen Gullet, Whisper Hollow, Mossroot Cavern.
Naming them on a realm page would send Bob to the wrong map. They belong on the Wildlands page only.

### 2.3 What the page can know
- **Shops.** `CampaignPlaces.roomsView` (`CampaignPlaces.java:157`) sends shop, broker, trader and home **only for the area Bob is in**. For the other realms,
  the run holds no "Coalbright Supply". So write **Shop, Siegeling Broker, Roadside Trader, House** and use the real name when `run.rooms` has it. Do not retype the table.
- **Rally.** The broker and the trader draw stock from the realm's own element (`CampaignService.roomOffers`, near :356). For "rally 2 more Earth Siegelings"
  they are a true answer. I found no wild Siegeling placed inside a realm town by `atlasArea`, so do not draw "wild Siegelings here".
- **Challengers.** `run.challengers` is for the current area only. Leave them off, or show them only when Bob is here.
- **Temple.** `run.sigils[]` has templeName, templeStep, templeSteps, templeNext and the Legendary for **all twelve realms, sealed ones too** (`CampaignService.java:2333-2349`).
  That is the leak to test for.
- **Layout.** `describeArea({ ...run, area: id, interior: null })` returns the roads, trees, props, actors and `atlas` for any place from the one source.
  **[Measured]** I ran it in a scratch script for Emberfall, Tideglass and Hollow March while "standing" in the Sanctuary: gate, Knight and rival came back correctly.
  **But no shop, broker, trader or house**, because `cityDoors` (:193) filters `run.rooms`, and the server sent none for that realm. Take those four from `cityLots`,
  or half the page is silently missing. Sanctuary City has the same gap for its broker, trader and Wren’s House when Bob is elsewhere (fallback positions sit in `cityDoors`).
  `ATLAS`, `cityLots`, `ROADS`, `WILD_ROADS`, `paintAtlasFloor` are private today, so B needs one line of exports.

### 2.4 True scale does not quite fit a finger **[Measured]**
I placed the usable points at true scale on the likely drawing area and looked for pairs closer than 44px.

| Drawing area | Realms with a clash | Typical clash | Wildlands: gates, Caravan, 5 caves, 12 hamlets (23) |
|---|---|---|---|
| 350x505 (390x844) | 5 of 12 | temple and rival 32px; Rootwild broker and trader 32px | 1 clash |
| 333x270 (375x553) | 10 of 12 | square and shop 30px | 14 |
| 296x280 (320x568) | 10 of 12 | square and shop 27px | 19 |
| 520x250 (844x390) | 2 of 12 | gate and square 23px | 10 |

Without hamlets, the Wildlands' 11 points have 1 or 2 clashes on every small size.
**[Inference]** So use the grid as the *start*, then push points apart, keeping who is north or west of whom. Park and landmark maps do this openly (P4).
These areas are my estimates of the sheet after title, slip and dock. B must re-measure.

### 2.5 Sealed places
- **[Evidence]** A locked door makes two questions: what is behind it, and how do I open it (L2). Seeing a little into the fog is enticing (Z7). A blank map is accepted for unknown land, not for a town (Z5).
- **[Inference]** Answer only the second question. The page is unprinted: fold lines, die-cut slots where buildings will stand, the blank landmark, the wax seal, the one sentence.
  The slots must be the **same generic set on all eight**, or they give away the street plan.
- **[Repo]** `unlockNeighbors` (`CampaignService.java:2243`) picks which realm opens by list order. Do not say which one is next.

### 2.6 Corrections to the brief
1. **"Same streets and places" is right for streets, wrong for names.** Half the approved names in each grid are scenery.
2. **"C town square, V rival or challengers".** In the four core realms V has **no rival**: Tessa, Milo, Kellan and Nia stand on the Wildlands road. Only Outer and Elder realms have one in town.
3. **`run.lands[]` does not carry the temple fields.** They are in `run.sigils[]`, and in `run.currentLand` for the current realm only.
4. **`run.rooms[]` cannot name another realm's shop** (2.3).
5. **An existing sentence is wrong.** "Its rival is waiting at the Rival Arena" (`campaign-paper-map.js:88`, also twice in `campaign.js`). No walkable realm has a Rival Arena.
   Inside a core page this would send Bob into town to look for someone who is on the road. Page text should say "Its rival waits on the Wildlands road" (core) or "in town" (Outer, Elder).

### 2.7 Open questions I could not settle
- Whether drawn landmarks at about 40px stay readable for shop, broker, trader and house together (P1's "icons resemble each other"). Test with the all-black shape test already in `Art.silhouette`.
- Real frame time and memory on an iPhone. Nothing was built.

---

## 3. The fourteen places

Every open realm also has: **The Wildlands** gate (south), **Siegeling Broker**, **Roadside Trader**, a **Shop** and a **House**. North is up. Positions are grid row/column of an 11x11 town.
"Shop / house" are the exact names, to use only when `run.rooms` has them. The scenery column is what B may draw but **must not name**.

| Place | Truly there: Knight, temple, shop / house | Scenery only (unnamed) | Never name | Visual hook: one mechanism of its own |
|---|---|---|---|---|
| **Emberfall** (fire) | Pyla 6/7 · Cinder Temple 1/5 · Coalbright Supply / Tavi’s House | Two hamlets, forge, smelter yard, cave mouth | Ember Forge, Cinder Maw, Lower Smelter, Ashgrove, Cinderrest | **Staircase fold**: the town climbs in steps to a volcano; a smoke card slides out of the crater |
| **Rootwild** (earth) | Tweeg 8/5 · Rootheart Temple 1/6 · Underleaf Goods / Alba’s House | Two hamlets, garden, burrows, orchard | Mossroot Cavern, Root Garden, High Canopy Orchard, Mossbank, Fernhollow | **Layered tunnel**: four leaf frames, one behind another; the tree-house stands in the last one |
| **Frostveil** (ice) | Glacia 6/3 · Glacier Temple 1/3 · Snowcap Stores / Edda’s House · frozen river with bridges | Two hamlets, sled run, depot | Frozen Gullet, Sled Slalom, Sealed Freight Depot, Pinecrest, Frostpine | **Fan of ice blades** opening like a hand; a pale river cuts the page in two, joined by bridges |
| **Zephyr Reach** (wind) | Ser Airek 9/5 · Skyspire Temple 1/3 · Kite & Cord / Sella’s House · river to the east | Two hamlets, kite field, upper terrace | Whisper Hollow, Kite Slalom, Lower Eyrie, Windrow, Galemoor | **Terraced cliffs, and a kite on a real string** that lifts as the page opens |
| **Tideglass** (water) | SiegeKnight 8/5 · Conch Vault 2/5 · Shell Quay Supply / Ludo’s House | Two hamlets, pier, grotto, far island | Drowned Grotto, Tide Fishing, Mirror Bay Isle, Shellquay | **Three sliding wave strips**; the shell unrolls. The only page that is more water than land |
| **Ironhold** (metal) | SiegeKnight 6/3 · Iron Foundry Depths 1/5 · Rivet Row Goods / Dell’s House | Two hamlets, rails, mine | Loose Rail Mine, Rail Cart Sort, Counterweight Vault, Rivet Row | **Paper wheel**: one big gear turns a quarter under a window; rails join the blocks |
| **Stormspire** (electric) | SiegeKnight 6/7 · Thunder Relay Tower 3/7 · Copper Coil Supply / Remy’s House | Two hamlets, coil yards, high observatory | Arc Drain, Storm Stack, Highline Observatory, Copperbreak | **Telescoping mast**: rings rise one by one, wires fan to every roof. No flashing |
| **Venomfen** (poison) | SiegeKnight 8/5 · Glassroot Conservatory 1/3 · Reedwick Remedies / Nim’s House | Two hamlets, reed beds, nursery | Sourmire Warrens, Apothecary Blend, High Reed Nursery, Reedwick | **Clear dome** in ribs over a boardwalk; houses on stilts over dark water |
| **Dawnhaven** (light) | SiegeKnight 6/3 · Temple of the First Lantern 3/3 · Sunrise Supply / Dara’s House | Two hamlets, quarry, bells | Gleam Quarry, Prism Mosaics, Moonless Cloister, Sunstep | **Sun-ray fan** rising behind an arch; ring streets; long low shadows |
| **Gloamwood** (shadow) | SiegeKnight 9/5 · The Unlit Archive 3/7 · Veilwood Stores / Orla’s House | Two hamlets, woods, night stalls | Veilbreak Woods, Lantern Hide and Seek, Sunshaft Archives, Nightmarket | **Hooded trees that part**; lit windows are holes cut in dark paper |
| **Dreamfold** (psychic) | SiegeKnight 8/5 · The Folded Observatory 3/3 · The Dream Cabinet / Oren’s House | Two hamlets, gallery, false paths | Fractured Gallery, Dream Tile Match, Locked Memory Annex, Glasswake | **Mirror fold**: a faded copy of the skyline hangs upside down across the crease |
| **Hollow March** (undead) | SiegeKnight 8/5 · Crypt of the Last Watch 1/1 · Lantern Goods / Elsie’s House | Two hamlets, mounds, small bells | March of Mounds, Grave Bell Ensemble, Bellrest, Lantern Barrow | **Rolling hill strips**, a bell in a timber frame that swings once. Gentle: no skulls |
| **Sanctuary City** | Arena (Manage ArenaTeam, trials at its door), Sunleaf Provisions, Ember & Anvil, Scout Lodge, Siegeling Broker, Roadside Trader, Wren’s House, fountain, south gate | Towers, wall, plain houses | Iternity, Cosmosis and any Act 2 beat, unless `mapObjective` already says it | **Walled ring**: wall stands first as one strip, then roofs inside it, the Arena last. The only round page |
| **The Wildlands** | Four realm roads, Sanctuary gate, Caravan post; 5 caves; 12 villages with rest and save; 4 road rivals; wild Siegelings | Trees, ruins, lakes, camp | Raider ambush details, unfound quest objects | **Wide fold-out spread**: a long concertina, four painted regions meeting at the crossroads |

Exact Wildlands names, from the server and `describeArea`:
- **Caves:** Hollow Gaze Cave, Cinder Maw, Frozen Gullet, Mossroot Cavern, Whisper Hollow.
- **Villages:** Dewmoor, Fernhollow, Crossgate Stop, Windrow, Pinecrest, Ashgrove, Tinker Wagons, Harrow Rest, Mossbank, Galemoor, Cinder Rest, Frostpine.
- **Road rivals:** Tessa (Emberfall), Milo (Frostveil), Kellan (Rootwild), Nia (Zephyr Reach). One of them, the foil, waits by the Sanctuary gate until the first friendly battle.

Quest objects, `run.placeQuests` with stage ACTIVE, are already named in the Quests tray, so a marker for an **active** one is safe.

Outer and Elder Knights: `STORYBOARD.md` open question 1. Say **SiegeKnight**, never a stand-in name from the code.

---

## 4. What will wow you

Ranked by wonder for the effort. All **[Inference]**, with the source of each idea.

1. **The thing you tapped becomes the place you enter.** The little tree-house stays standing while its neighbours fall flat, then grows into the big one on Rootwild's page.
   Back, it shrinks home. One sprite moving on two canvases already on screen. It is also the best cure for getting lost (Z9, Z1).
2. **Fourteen mechanisms, not fourteen colours.** One big move per page (E2), attached to the same centre fold (E1): stairs, fan, tunnel, wheel, mast, mirror.
   All can be faked in canvas with one scale or rotation per layer. Judge them as plain white shapes first, the way Sabuda starts.
3. **The town assembles from the gate, the way you would walk it.** Gate, square, shops, temple last. It teaches the route while it shows off.
4. **Your progress is built into the paper.** The temple's paper doors are shut until the realm is rallied, then hang open with "Trial 2/4". Your banner hangs over the square after the Knight.
   Foil on the temple after the Sigil. People replay a visit from such maps (P3).
5. **The unprinted page.** A sealed realm opens on bare card with empty slots and a wax seal. The day it opens, the slots are full. A promise, with no spoiler.
6. **Bob on the page, where he really stands.** When he is in that realm, his cutout is at his true spot. It answers "you are here" at both levels.
7. **A corner tab of the page you came from.** A thumbnail of the world map in the page corner with this island lit. Orientation inside the detail view, as Z8 advises.

If only three survive: 1, 2 and 4.

---

## 5. Teach B

Numbers without a source tag are my starting values. Change them if a screenshot says so.

### 5.1 The model
| Step | Touch | Left flank | Right flank |
|---|---|---|---|
| World map | Tap a place: it is chosen **and its page opens** | Back: Bob's place, then the fan, as now | Travel, Show road, Sealed, as now |
| Region page | Tap a landmark: chosen, slip changes | **Back: world map, same place still chosen** | **The same action for the region**, whatever landmark is chosen |

- Tap, then Travel stays two touches. The right flank must work **from the first frame** of the opening, not after it.
- Tap during the opening finishes it at once. Never swallow the tap.
- A landmark never travels, never opens a shop. The slip tells; Bob walks. (No new route.)
- Reopening the map starts on the world map, on Bob's place. Do not remember a region page.
- Alternative if one-tap opening feels jumpy: first tap chooses, second tap on the same place opens. It keeps the world map calmer, but hides the feature (Z2: "you'd probably never find it"). I recommend one tap. Keyboard: Enter opens the page, and the right flank stays reachable by Tab.
- The existing check expects a tap to leave the player on the world map. Change that test on purpose, and say so.

### 5.2 Order of work
1. **Expose, do not copy.** One line of exports from `campaign-adventure-map.js`. Bump `?v=` in `campaign.html` and `campaign-area-fixture.html`.
2. **A plain table per page**, `points(run, id)`: `{ key, name, kind, state, x, y }`, built from `describeArea` and `cityLots`. No drawing. Test this first.
3. **Spread the points** (5.3). Draw white shapes and labels only. Look at all fourteen at 390 and 320.
4. **The hook** for each page, still in white. Stop and compare: can you name the page with no colour and no text?
5. Colour, from `STOCK` and `ATLAS_GROUND`. Reuse `pen`, `sticker`, `landmark`, `unpaint`, shadows and light from `campaign-paper-map-art.js`.
6. States, slip, dock. Then motion. Then keyboard and small sizes.

### 5.3 Layout numbers
| | 390x844 | 375x553 and 320x568 | 844x390, 667x375 | Desktop |
|---|---|---|---|---|
| Labels on a realm page | up to 8 | up to 6 | up to 8 | all |
| Sanctuary City | up to 9 | up to 7 | up to 9 | all |
| The Wildlands | 6 (four realms, Sanctuary City, Caravan) + 5 caves | the 6 | the 6 | plus villages |
| Label text | 12px, floor 11 | 11px | 11px | 14 to 17px |
| Label width | at most 118px, two lines allowed | at most 96px, two lines | 118px | 180px |
| Main landmark height | 28 to 34% of the sheet | 30% | 40% | 34% |
| Shop, broker, trader, house | 40 to 48px drawn | 32 to 38px | 32 to 38px | 72px or more |

- **Realm labels in order of importance:** temple, Knight, Wildlands gate, Shop, Siegeling Broker, Roadside Trader, House, rival (when there).
  Where 6 is the limit, House and rival lose their label first but **keep their drawing, target and spoken name**.
  Exception: the rival outranks the Shop while it is the realm's next step.
- **[Measured]** in Chromium at bold 11px: "Siegeling Broker" and "Roadside Trader" 89px, "Sunleaf Provisions" 102px, "Temple of the First Lantern" 146px, "The Folded Observatory" 131px.
  So temple names wrap to two lines. On small phones shorten only to **Broker** and **Trader**. Never cut a name with dots.
- **Targets:** 44x44, no overlap. Start from the grid, push apart, clamp to the sheet. Compass order must survive:
  if A is two or more squares north (or west) of B in the grid, it stays north (or west) on the page.
- Wildlands villages: a small roof each, all alike, all 44px where they fit. On small phones there is no room for 23 fingers (2.4), so make them scenery there, and
  tell the truth in the slip: "Twelve villages with a fire to rest by." On 390 a village's name shows on the slip after a tap.
- Roads: draw only the ones that join two labelled things, plus one short stub into each scenery corner.
- Scenery is quieter than landmarks: no ink outline over 1px, less contrast, no text, no glow (P1).

### 5.4 The slip and the dock
- **Nothing chosen inside:** the region's own slip as today, with the Rival, Knight, Sigil track.
- **A landmark chosen:** its small picture, name, what it is, one line of state. At most 2 lines at 320. No button on the slip.

| Landmark | Slip line (facts from the run) |
|---|---|
| Wildlands gate | The road back to the Wildlands. |
| Knight, not rallied | "Rally this realm by winning a duel here." |
| Knight, rallied | Rallied to your banner. |
| Rival, Outer and Elder | Waiting in town. |
| Temple, not rallied | The doors open once the realm is rallied. |
| Temple, rallied | Trial 2 of 4, Siege. Then: The Legendary waits. Then: The Sigil is yours. |
| Shop | Supplies for the road. |
| Broker, Trader | Siegelings of this realm join from here. (`pool` falls back to other elements when the realm's are all owned or switched off, so do not say "only".) |
| House | A neighbour’s home. |

- **Do not write "beat the rival first".** I found no rule that enforces it: the Knight fight checks only the phase (`CampaignService.java`, the last `else` of the arena start, near :850),
  and `clearedRivalLandIds` never gates it. The Quests tray gives it as advice.
- **Legendary's name:** only when `templeNext` is LEGENDARY or DONE, as the street already does.
- **Dock:** nothing new. Back's spoken name should say where it goes: "Back to the world map".

### 5.5 Sealed pages
- On the page: title, blank landmark, wax seal, eight identical empty slots, fold lines. In the slip: the shipped sentence. Right flank: Sealed.
- No landmark buttons at all. No temple, shop, Knight or Legendary name in the DOM, in `aria-*`, in canvas text or in a data attribute.
- Build from `{ id, name, sealed }` only. Do not pass the run in. A function that never receives a secret cannot print it.
- The seal gives a small shake on tap, as today. Do not repeat a scolding message.

### 5.6 Time
| Move | First time for this place in this run | After that | Reduced motion |
|---|---|---|---|
| Open | 650ms | 320ms | 0, or a 120ms fade |
| Back | 240ms | 240ms | 0 |
| The page's own mechanism | inside the opening; may trail by 400ms | same | finished pose |
| Landmark chosen | the shipped 420ms wobble | same | none |

- Input works throughout. After the last frame, `frames` and `paints` stop rising.
- Keep "opened before" in the existing `sieglingsPaperMap` record, under the run's token.

### 5.7 Weight
- Draw one region at a time. Build it on tap, keep at most the last two, drop the rest. Drop all when the map closes, on the same rule the world map uses.
- Split the drawing: ground on one frame, landmark next, small sprites a few per frame. Goal: no frame over 50ms on the test machine at 4x CPU slowdown.
- Reuse the two existing canvases if the hand-over allows it. A third pair at full size costs up to 5.5 million pixels each.

### 5.8 Accept when
1. All fourteen open by touch, by keyboard and with reduced motion, and Back returns with the same place chosen and focused.
2. From the world map, tap plus the right flank sends exactly one travel request, even 50ms into the opening.
3. Fourteen all-black shapes: a person can name at least 12 from the shape, given the list.
4. At 390, 375, 320, 844 and 667 wide: no label over a label or outside the sheet, no target under 44, none overlapping, no scroll.
5. In every open realm, the page has the gate, Knight and rival that `describeArea` gives, the four doors from `cityLots`, and the temple (shut before rally). It has them **while Bob stands in another realm**. No scenery name appears.
6. Sealed pages hold none of the forbidden words.
7. The page's order of north and west matches the grid.
8. Nothing draws one second after opening. Canvases are gone after closing.

### 5.9 Testing traps
- **The test run cannot leak.** `makeRun()` in `tests/campaign-paper-map-check.cjs:12` puts temple names in `sigils` but no `legendary`. Add a Legendary with a nonsense name to every sealed realm, open every sealed page, and search the DOM, the aria text and every string passed to `fillText`.
- **`makeRun()` has `rooms: []`.** Everything will say "Shop", which is also what a real remote realm does. Test one realm with its real rooms and one without.
- **`run.challengers` and `run.currentLand` describe the current realm.** View Emberfall while standing in Rootwild, and check nothing from Rootwild shows.
- **Test the longest labels:** Dawnhaven (temple), Sanctuary City, and the Wildlands with everything open.
- **Every state per page:** open, rival beaten, rallied, trial 1 to 4, Legendary, Sigil, Bob here, Next here. The banner and the word Next must not cover labels.
- **Rotate during the opening,** and Back during the opening. Both should end on a whole page.
- **Text that says "exists" is not enough.** Check the pixel box of each label, not only that its name is in the DOM.
- **Break it to prove it:** pass the run to the sealed page, swap two points, let the loop run on, delay Travel until the opening ends. Each must turn a check red.
- `campaign-notification-position-check.cjs` was already failing. Do not count it as yours.

---

## 6. For the owner only
1. **Names of unbuilt things.** Walking near a scenery spot already announces "Discovered: Ember Forge: Temper Timing". Keep that, or hide until built? The pages will stay silent either way.
2. **Twin names.** Twelve names, such as Ashgrove and Cinder Maw, are both real Wildlands places and scenery inside a realm. Is that meant?
3. **The "Rival Arena" line** is wrong on the live world map and in the Quests tray. May B correct it?
4. **Outer and Elder Knights' names** stay open. The pages say SiegeKnight until you choose.
5. **Sealed pages** hide the temple's name too. Tell us if you would rather tease it.

None of these blocks round 1.

## 7. Not verified
- Nothing was built or run in a browser except text widths, and those used this machine's fonts, not an iPhone's.
- Sheet sizes in 2.4 are estimates. `describeArea` was run for three remote realms outside a browser, but not for the Wildlands (it needs `campaign-wayside.js` loaded).
- "Icons that look alike" and "one tap feels right" need eyes on a phone.

---

# Round 2 additions (2026-12-24)

Answers C's item 7 and feeds items 1, 3, 5 and 6. Same tags as round 1. **[Seen]** is my own look at the shots in `shots/`.
Where round 1 disagrees with the owner's later decisions (island coasts, the four steps, maps for sale), the brief wins.

## R2.1 Sources

| # | Source | Read | Takeaway |
|---|---|---|---|
| F1 | [Paste: Hollow Knight's map system](https://www.avclub.com/hollow-knights-ingenious-map-system-ensures-theres) | Full | The bought map is "at best a faint impression": landmarks and teases. Filling it "builds a history of your own ventures" and "affirms that I have been there". |
| F2 | [SUPERJUMP: Getting Lost (by Design)](https://www.superjumpmagazine.com/getting-lost-by-design-in-hollow-knight/) | Full | Buying a map gives an *itch* to turn rough pencil into finished ink. Bought markers show only places already visited. Death never takes map progress away. |
| F3 | [Unwinnable: Cartography is Hollow Knight's Greatest Reward](https://unwinnable.com/?p=64066) | Full | Buying a map while lost brings relief. "A filled-in map feels like an accomplishment, a reward on par with" an upgrade. |
| F4 | [Retronauts: Etrian Odyssey V](https://retronauts.com/article/611/etrian-odyssey-v-a-diy-tribute-to-the-art-of-game-mapping) | Part: about the first two thirds | Steps colour the tiles by themselves; the player adds the rest. Finishing a floor pays out. A completion check that judged him wrongly spoiled it for the author. |
| F5 | [Game Developer: the collectible conundrum](https://gamedeveloper.com/design/the-collectible-conundrum) (blog) | Full | Players need *some* way to find things, then some work to reach them. One game's area map showed all collectibles roughly, but the map itself had to be found. |
| H1 | [Game Developer: minimap rotation](https://gamedeveloper.com/design/minimap-rotation) (blog) | Full | Turning maps suit following a line. A still map suits large areas walked many times, because it helps people learn the place. |
| H2 | [Game Developer: where should we place the mini map?](https://www.gamedeveloper.com/disciplines/-where-should-we-place-the-mini-map-) (blog, 66 games) | Part: findings and advice | Role-playing games show only the near surroundings. Do not cover the playfield. Strong contrast between things that differ. Mind colour blindness. |
| H3 | [Zagata & Medyńska-Gulij 2024: mini-map design in 100 popular games](https://ica-abs.copernicus.org/articles/7/189/2024/ica-abs-7-189-2024.pdf) | Full (2-page abstract) | Most common: player in the centre, 2.1 to 3% of a 16:9 screen, some with arrows at the rim. It counts habits; it does not test what works. |
| H4 | [Epic: designing for mobile](https://dev.epicgames.com/documentation/fortnite/designing-for-mobile-in-fortnite?lang=en-US) | Part: screen, controls, HUD | "Less on screen, not more." Maps belong at the top centre or should be collapsible. Touch things at least 44 points. |
| L4 | [Bobák et al. 2024: where people want labels](https://arxiv.org/pdf/2407.11996) | Part: abstract, density study, discussion | Nearly 800 people. A name directly **above** its point was preferred; directly above or below tied best to its point. Median comfortable density: 12.5% of the whole map, 16.3% in a crowded part. Plain city maps, not pictures. |
| L5 | [Barth et al. 2015: leader lines](https://arxiv.org/pdf/1509.00379) | Part: introduction, results | 31 people. Lines with one square bend were matched fastest. People liked a flat diagonal bend best. Two bends were worst in everything. Names stood outside the picture. |
| L6 | [Barth, Niedermann, Nöllenburg, Strash: temporal map labeling](https://arxiv.org/pdf/1609.06327) | Part: related work, rules | A moving map's names should not flicker, not jump, not overlap. Each has one unbroken span of zoom in which it shows. |
| R1 | [Agrawala & Stolte: Rendering Effective Route Maps](https://graphics.stanford.edu/papers/routemaps/) (paper draft) | Part: sections 1 to 3.1 | Good hand-drawn routes change **length**, **angle** and **shape**, and keep the **turns**. Four things must not happen: false crossings, lost crossings, a left turned into a right, a changed overall shape. |
| R2 | [Wu et al. 2020: survey on transit map layout](https://www.ac.tuwien.ac.at/files/pub/metromapsurvey-2020.pdf) | Part: design rules, route choice | Many people complain when two stops swap north and south. Designers enlarge crowded middles, space stops evenly, cut the number of bends. Connections never change. |

**Gaps.** I found no source testing corner maps on phones, and none judging shops that sell a *complete* map. Advice on those two is inference.
Game Informer's "More than just dots on a map" gave an empty page.

## R2.2 What they add up to

**Filling in.**
- **[Evidence]** The pleasure is a record of your own steps (F1), a visible jump from rough to finished (F2), and never losing ink (F2).
- **[Inference]** What is built already does this: scalloped ink edge, main landmark first, ink kept on the device. Keep it live, not batched at a save point.
  If you add one thing, mark the moment an area is finished: one quiet line in the slip. No percentage, no reminder of what is missing, and count only ground Bob can reach (F4's lesson).

**Bought maps.**
- **[Evidence against the settled choice]** F1, F2 and F5 all praise maps that hold something back. The owner has decided otherwise, so the question is what keeps walking worthwhile.
- **[Inference]** Three things, all built, must stay: walked ground is brighter than bought ground; a chest is drawn shut or opened but its **contents are never told**; people show only near Bob.
  Keep the two states apart by more than tint. The scalloped edge does that; do not lose it on dark cave paper.

**Corner map.**
- **[Evidence]** Still, north up, Bob in the middle, near surroundings only: matches H1 and H2 for a place walked many times.
- 104 px is 3.3% of a 390x844 or 844x390 screen, just over H3's usual 2.1 to 3%, and about 6% at 320x568. **[Inference]** Do not grow it. It is a button, so do not shrink it under 88 either.
- Leave off all names, chests and scenery under 6 px. Roads, doors, Bob, goal.

## R2.3 Where the build argues with this

1. **Bob is covered in our own shots. [Seen]** In `local-cave-bought-390.webp`, "Opened chest" sits on Bob's hat. The cause is in `name()` (`campaign-local-map.js`):
   covering Bob costs 14, and a place is accepted under 26. So it is *allowed*, not a slip.
2. **A name can lose its owner.** The same function moves a name to fit the window, charges 8, and never asks whose drawing is nearest.
3. **Two gold arrowheads on the corner map. [Seen]** In `hud-wild-390.webp` Bob's heading and the goal pointer are nearly the same shape and colour. H2 asks for strong contrast between different things.
4. **At 1920 the page mixes two rules. [Seen]** Zephyr Reach, Emberfall and Rootwild stand on their own islands; Frostveil and Sanctuary City stand on the Wildlands.
   Zephyr Reach, Emberfall and Rootwild then get a road *and* a bridge over the sea: a false crossing (R1).
5. **World names pop on the way in** (C's item 3), against L6.

## R2.4 Teach B

### C item 1: roads and hamlets inside the fixed coast
**Cause, from the code [Repo].** `warp()` drags the ground after each landmark. Realm landmarks sit near or past the shore, so their roads follow them out to sea.
Then `streets()` adds `off`, the proper stretch to the bridge. That makes two routes.

**Rule:** the coast and bridge feet are fixed, everything else gives way. Keep turns, joins and left/right; give up length and exact angle (R1, R2).

1. **Fit first, warp second.** Send each real point outward from the middle by its share of the way to the edge of the real square, onto the same share of the way to the coast in that direction:
   `share = max(|x-2500|/2300, |y-2220|/1960)`, then `r = min(1, share) * 0.92 * distanceToCoast(angle)`. Take the angle after scaling to the coast's box. `reach()` already gives the distance.
   **[Measured]** I ran this in a scratch page on the real coast at the region check's six sheet sizes: **0 of 525 road samples and 0 of 23 places fell outside** at every size, and compass order held for every pair at least 300 map units apart.
   The 11 main places still had 4 to 7 pairs closer than 44 px on the four small and phone sheets, 0 on the two wide ones. So a spreading step is still needed, *inside* the coast.
2. **Spread along the road, not across the map.** Push a crowded hamlet or cave along its own road, or inland. Never outward. Re-check inside-ness after `warp`; if a point leaves, halve its push until it does not.
3. **One crossing for each neighbour.** Cut the real road at its last bend before the gate. Run one gentle curve from there to the bridge foot. The `off` stretch replaces the last leg; it is not added to it.
   Rootwild and Sanctuary share the south-east shore, so join their roads inland of the two feet. Caravan's branch keeps its true side of the Frostveil road.
4. **One rule for where realms stand.** Best: every realm's landmark is a **gate marker on the Wildlands side, at the foot of its bridge**, at every size. It is what Bob walks to, and all five fit the coast.
   The neighbour's coast beyond stays scenery. If you prefer them on their own islands, then all of them, and no road beyond the bridge foot.
5. **Hamlets by their road.** Keep which road, which side, and the order from the crossroads. Even out the gaps (R2). Wagons and milestones go only on road that is inside the coast, never within 12 px of a bridge.
6. **Check:** sample every street each 2 px at six sizes; outside only on the bridge's own strip; exactly one shore crossing per neighbour; same joins and same left/right as the real roads; no pair swapped north-south or west-east.
   Break it by restoring the old last leg.

### C item 3: names during a move
- Each name has one span: on the way in, world names go 1 to 0 over the first 35% of the move, and region names 0 to 1 over the last 35%. Between them the page is wordless; the title carries the name.
- Read opacity from the camera's one number, so turning round is right for free. A name never moves on its own; it rides its landmark.
- Bob, the banner and the Next flag use the same clock. The tapped landmark's name goes first, since the title now says it.

### C item 5: names on dense sheets
1. **Bob is a wall, not a cost.** Reject any box that touches his drawing, his ring or his heading blade, plus 4 px. Same for the goal flag.
2. **Ownership test.** Reject a box if any other drawing is nearer to it than its own, or if it is more than 10 px from its own. Do this *after* fitting it to the window.
3. **Try in this order:** below (the house style, and as clear as above in L4), above, right, left. Then two lines, for names over 14 letters. "Temple of the / First Lantern" goes from about 146 px wide to about 75. Then leave it off.
4. **Who goes first:** next goal, the chosen thing, main landmark and temple, gate, shop and services, caves, meadows, hamlets, houses. A chosen name may push out a lower one.
5. **How many:** aim for names covering 12% of the sheet, 16% in the busiest part (L4). **[Measured, estimate from letter counts]** All eleven main names are about 11% of the 390 Wildlands page but 24% at 320. So six at 320, as built, is right. Do not squeeze in more.
   Bought Wildlands at 320: name what is near Bob and what is chosen; let the meadows stay unnamed.
6. **Leader lines: not here.** They earn their place when names stand in a margin (L5), and a 320 sheet has none. Desktop only, if ever: one bend, never two, none crossing.
7. A name left off is still spoken and still tappable, and the slip prints it after a tap.

### Smaller
- **C item 6:** keep the first opening. Repeats at 400 ms are fine to ask for; round 1's Z10 calls 400 "very slow" for frequent moves, so 320 is better if it stays smooth. Write down what is built.
- **C item 9:** "You need 25 gold" in place of a grey Buy. F3's point is that a map is wanted most when lost, so do not leave him guessing.
- **C item 10:** the city's gate is south, its bridge north. Draw the wall path from gate to bridge, in plain sight.
- **Corner map:** make the goal pointer a small gold **flag on a dark disc** at the rim, or give Bob's heading a cream blade. Shape must differ, not only colour.

## R2.5 Not verified
The fit in item 1 was run as arithmetic on the real coast; nothing was drawn, and the spreading step was not tried. Percentages of label cover are from letter counts. No phone was used.
