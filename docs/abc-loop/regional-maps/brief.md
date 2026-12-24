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
