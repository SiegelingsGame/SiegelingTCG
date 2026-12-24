# Brief: a regional map for every place on the paper world map

## Owner's request (2026-12-24, verbatim)
> Now in the world map add regional maps for each location you can see by tapping a location. In the same artistic popup
> style. Use the same 3 agents

It came with an iPhone screenshot of the live world map (`shots/before-world-map-iphone.webp`): Sanctuary City chosen, four core
realms open, eight sealed, Rootwild marked Next, Back and Travel on the dock.

## What we take it to mean
- Tapping any of the **fourteen** places opens that place's own map: a second pop-up page in the same paper atlas (same paper,
  outlines, labels, book, slip, dock). It should feel like opening a deeper page of the same book, not a new screen.
- "Each location" means all fourteen: Sanctuary City, the Wildlands, and Emberfall, Rootwild, Frostveil, Zephyr Reach, Tideglass,
  Ironhold, Stormspire, Venomfen, Dawnhaven, Gloamwood, Dreamfold, Hollow March.
- The regional map shows **what is really there** for Bob: the same streets and places the game walks him through.
- Inside a region, tapping a landmark says what it is and its state in this run. Travel stays on the dock for the region.

## Seed material
No new links were given. Reuse the principles in `docs/abc-loop/paper-world-map/a-notes.md` and `docs/abc-loop/walkable-world/a-notes.md`.
A's new research is about **zooming from a world map to a regional map**: nested atlases, city and theme-park maps, pictorial and
pop-up maps, how games move between map levels, landmark hierarchy, label density on phones, fog and spoilers. 10-15 sources really read.

## Deliverables
1. `a-notes.md` (A), ending in "What will wow you" and "Teach B".
2. `b-research.md`, `design-brainstorm.md`, the build and `b-build.md` (B).
3. `c-grades.md` (C).

## Where the game stands
- The world map: `js/campaign-paper-map.js` (dialog, states, `flanks()`, `back()`, `act()`, `select()`), `js/campaign-paper-map-art.js`
  (all art, drawn in code: `Art.PLACES`, `Art.landmark`, `Art.pieces`, `Art.sticker`, `Art.route`), `css/campaign-paper-map.css`. Wired in `js/campaign.js`.
  Today a tap on a place selects it (`select(id)`) and fills the slip below; the right flank travels; Back returns to Bob's place, then the fan.
- **The true layout** of each place is in `js/campaign-adventure-map.js`:
  - Twelve realms: `CORE_ATLAS`, `OUTER_ATLAS`, `ELDER_ATLAS`: 11x11 grids with tokens and approved names. C town square, T and U hamlets,
    D Legendary Temple, G gate, V rival or challengers, B cave or course, X, M, Q, R, P setpieces, K and S closed squares, plus `lots`,
    `bridges`, `cityLots` (shop, broker, trader, home), `ATLAS_GROUND` colours, rivers.
  - Sanctuary: `sanctuary(run)`: Arena, houses and shops, fountain, wall, south gate, knights.
  - Wildlands: `WILD_ROADS`, `ROADS`, `WILD_W/H`, `CampaignRooms.villages`, caves, meadows, Caravan post, waystones.
  - Reuse this data from one source (expose it; do not retype it), so the map cannot drift from the streets.
- Grid names include unbuilt activities (quests M, Q, R, P, X, B may be scenery only). Check what the game really lets Bob do.
  **Never promise an activity that does not exist**; show such spots as scenery or leave them out, and say which in `b-build.md`.
- Run state: `run.lands[]` (unlocked, rallied, rivalCleared, templeNext, templeStep, templeSteps, templeName, sigilEarned), `run.sigils[]`,
  `run.rooms[]`, `run.challengers[]`, `run.placeQuests[]`, `run.wilds`, `run.story`, `run.area`, `run.interior`.
- Prior loops' tools: `tests/campaign-paper-map-check.cjs` (mocked API, `walk()`, `makeRun()`), `docs/abc-loop/walkable-world/capture.cjs`.

## Constraints
- **Same style:** the shipped map's paper, line weight, palette, type, springs, shadows and sounds of motion. Side by side, one artist.
- **Belongs to the shield FAB dock** (owner's rule). Back steps from a region to the world map, then the fan. Travel, Show road, Sealed
  and Try again stay on the right flank, never duplicated on the page. No second navigation system.
- Travel must not get slower to reach: one tap on a place, then Travel, as today.
- **Server decides travel.** No new route, no server or story-gate change.
- **Sealed realms:** do not spoil what is inside. Safe default: the page opens as blank, unprinted paper with the realm's landmark
  silhouette and seal, and says how it opens. Do not name its interior places. Do not settle `docs/STORYBOARD.md` open questions.
- **Inspiration, not imitation.** No names, characters, art or layouts from references; no downloaded assets. Art is made in code.
- Every one of the fourteen must be distinct and recognisable, not one template recoloured. Repeated kit parts are fine.
- Phone first: 390x844, 375x553, 320x568, landscape 844x390 and 667x375, desktop 1920x1080. 44px targets, no overlapping labels,
  no page scroll, safe areas, keyboard, screen reader, reduced motion. Nothing draws while nothing moves. Build a region's art when it is
  first opened, not all fourteen up front, and free what is not in use; no long frame when one opens.
- `CLAUDE.md` applies: `?v=` bumps on every including page, `node --check`, `progress.md`, ES5-flavoured style of the file being edited.
  Prefer a new module (for example `campaign-region-map.js` and its art file) over swelling the existing ones.
- Tests: extend with a new check per behaviour; each must be shown to fail when its behaviour is broken. Checks finish in about a minute;
  heavy rendering one job at a time. `campaign-notification-position-check.cjs` already fails on main (Save ArenaTeam stays disabled).
- Agents do not commit, push, or post anywhere. Never touch the owner's email or private details. Only stop processes you started.

## Pass bar
C scores above 95/100. Safety stop at 5 rounds.

## Orchestrator's working defaults after A, round 1 (the owner can change any of them)
- Tokens M, Q, R, P, X, B and hamlets T, U are unnamed scenery. Discovery banners in the walking view are left alone.
- Sealed pages hide the temple's name too.
- Knights without a settled name are "SiegeKnight".
- The "Rival Arena" sentence is wrong on the map's own slip, so correct it there, since this work rewrites that slip. Leave the Quests tray.
- One tap opens the page.

## Owner addition (2026-12-24, during B's stage 2, verbatim)
> Smooth transition between map sizes in world map, also add local maps and update the ingame map and map display

### What we take it to mean (orchestrator's reading; the owner may correct it)
1. **Three map sizes, one continuous move.** World, regional, local. Going in or out feels like one camera moving through one paper
   world: the tapped thing stays on screen the whole way and grows into the next page; Back runs the same path in reverse. No cut, blank
   frame, jump in the book, slip or dock, and no label popping. It can be interrupted and reversed part-way. Reduced motion: a short fade.
2. **Local maps.** A third level: the ground close up. Where Bob stands, it is the true street plan at walking scale with Bob's live spot and
   heading, doors, people he can talk to, and the current quest spot. Reached from a region page (choose a landmark that has somewhere
   to go into, or the "you are here" Bob), and from the corner map. Levels to cover: each town's square and streets, Sanctuary's
   quarters, the Wildlands' hamlets and roads near Bob, and the five caves. Shops and houses are single rooms and need no map.
   For a place Bob is not in, the local map shows its fixed ground only, never live people. Sealed realms have none.
   Respect what the walking view hides: unfound caves, meadows, chests and hamlets stay unfound (its fog and `found` marks).
3. **The in-game map and map display.** The corner map while walking (`paintMini` and friends in `campaign-hd-map.js`, and
   `paintMinimap` for the flat view in `campaign-adventure-map.js`) is a dark square with thin lines today. Redraw it as a small piece of the same paper
   map: paper ground, cream edge, readable roads, landmark cut-outs, Bob's own marker with heading, the next goal marked, or an arrow at the edge when it is
   off the map. A tap opens the big map at the local level where Bob stands; Back then climbs local, regional, world. The place
   name and gold bar beside it should belong to the same family.
   Keep: its fog and discovery, the Settings switch that hides it, its size and corner (other HUD parts are laid out around it), its cost while walking.

## Owner decision (2026-12-24, during B's stage 2, verbatim)
> The shape of the island in region view should match the world map for sure

What it settles: every region page's land is **the same island outline as on the world map**, at every size and in portrait and landscape, taken
from the same data (not redrawn by eye), so a player recognises the place by its coast alone. It replaces today's shared rounded oval.
- Bridges and roads leave the coast on the same side as on the world map.
- The outline scales with its own proportions. Do not stretch it to fill the sheet; let sea, neighbouring coasts, boats or cut-paper margins use the rest.
- Buildings, labels and targets fit inside that coast (labels may overhang the sea). Where streets and coast disagree, move the streets, keeping compass order.
- Sealed pages use the outline too: the world map already shows it.
- It also carries the smooth transition: the island itself grows from its place on the world map to the page, and back.
- Applies to all fourteen, the finished pages included, and to C's "faithful" score. Test it by comparing outlines, not by eye.

## Owner decision (2026-12-24, during B's stage 2, verbatim)
> Local maps for each location including caves that fill as you go, some shops can sell maps that have full visibility
> otherwise only main landmark of area

What it settles (this replaces "sealed and far places show fixed ground only" in the local-map section above):
- **A local map for every location:** Sanctuary City, the Wildlands, the twelve realm towns, and the five caves.
- **It fills in as Bob walks.** Before that it is blank paper with only the area's **main landmark** printed (a town's landmark; the Arena
  for Sanctuary; the signpost for the Wildlands; a cave's mouth). Ground, streets, doors, people and secrets are inked in where he has been.
- **A bought map shows everything** in its area at once: streets, doors, hamlets, meadows, cave chambers and chest spots.
  It is still true to the run (an opened chest is drawn open). People still show only near Bob.
- What he has walked must **survive leaving, reloading and closing the game**. Today `seen` and `found` in `campaign-hd-map.js` live only in memory.
- The corner map and the local map show the same knowledge.

This needs a **server change, which the owner's request covers**: maps for sale and owned. Everything else on the server stays as it is.
- Follow the existing shop path: `CampaignPlaces.Stock`, `buyRoomItem`, gold, journal line, `persist`. A map is **not** a held item: it must not enter `run.items`,
  the Items tab, the trader's barter or the Arena. Keep owned map ids on the run (old saves load with none), send them in the run view, and refuse a second purchase.
- A sealed or unvisited area's map is never offered, and its contents never sent. The server alone decides what is owned.

Orchestrator's defaults (the owner can change any): Sunleaf Provisions in Sanctuary sells the city, the Wildlands and Hollow Gaze Cave; each realm's own shop sells
its town, plus the cave of its element (`CampaignPlaces.caveLand`). Hamlets, brokers and traders sell none. Prices: town 10, cave 15, Wildlands 25 gold.
Walked ground is kept on the device under the run's token, small and quantised (a bit per tile), like the map's other records.
Region pages keep showing their landmarks: the blank-until-walked rule is for local maps and the corner map.

## Owner decision (2026-12-24, during B's stage 2, verbatim)
Asked: "Should bought maps show chest spots?" and "Should region pages stay fully drawn?" Answer:
> Yes, except outer regions so keep it progression based

What it settles: bought maps show chest spots. Region pages of Sanctuary City, the Wildlands and the four core realms are fully drawn.
**The Outer realms' region pages fill in with progress** (orchestrator's reading: the four Elder realms, further out still, follow the same rule).
Default steps for those eight, from facts the page already has; the owner may change them:
1. **Sealed:** blank paper, landmark silhouette, seal (as now).
2. **Open, never visited:** the coast and colour, the main landmark and the Wildlands gate. Everything else is an unnamed blank slot.
3. **Visited:** streets, the four doors, the rival and the Knight's place are printed. The temple is a blank slot, unnamed.
4. **Rallied, or its town map bought:** the whole page. Buying the map prints the temple with its doors still shut.
As on sealed pages, what is not printed yet is not in the DOM, aria text or canvas text either.

## Orchestrator's correction (stage 4)
The Wildlands and the caves are never sealed, so their maps are on sale from the start, before Bob has been there: that is when a map is worth buying.
Only sealed realms are refused. (A realm's town map is sold inside that town, so it is always visited.) This replaces "a sealed or unvisited area's map is never offered".

## Owner decision (2026-12-24, round 2, verbatim, with a screenshot of the Wildlands page)
> Wildlands can show that those directions head towards frostveil etc but the landmarks shouldn't appear on the map

What it settles: on the Wildlands page, at **every** size, the five neighbours' landmark drawings (Frostveil, Zephyr Reach, Emberfall, Rootwild, Sanctuary City)
are gone. Each road out ends in a **direction sign**: a small paper signpost where the road meets its bridge, with an arrow along the road and the place's name.
This replaces "neighbours stand on their own islands" and "every realm's landmark at its bridge".
- The neighbours' coasts may stay at the page edge as plain scenery, with no landmark, town or label on them.
- Caves, hamlets, the caravan and the crossroads are the Wildlands' own places and get the room this frees.
- Orchestrator's reading: the Wildlands' **local map** follows the same rule (a sign at each gate, not the realm's landmark), so the two agree.
  The world map is unchanged. A sign stays tappable, spoken ("Road to Frostveil"), and carries the Next flag when the goal lies that way.

## Owner decision (2026-12-24, round 2, verbatim, with two iPhone screenshots of the live maps)
> Update the left flank to tell you which map size you are going to. Update the center fab image to represent closing the map screen

What it settles, on all three map sizes:
- **Left flank names where it goes:** on a local map "Region map"; on a cave map "Region map" (the Wildlands page); on a region page "World map".
  On the World map nothing is larger: it names the screen it returns to ("Menu" when opened from there, "Adventure" otherwise). Never a bare "Back". The word and icon change with the camera, and match if a move is reversed.
- **The centre S shows closing** while a map is open: the same medallion with a clear close mark, spoken "Close map". One tap leaves the map from any size and returns to the walk. It changes back to the S on closing.
- If the player came straight to a local map by the corner map, the left flank still goes up one size; the centre closes.

Seen in the screenshots, also to fix: (1) the page title sits under iOS's blurred status-bar edge and looks smeared: keep it clear of that area on an iPhone home-screen app;
(2) the Wildlands slip says "The gold flag is the way to your next goal" while no flag is on the page: only say it when a flag is drawn, and draw one when the goal lies off the known ground.
