# Brief: the walkable Adventure world (cities, interiors, Wildlands)

## Owner's request (2026-12-22, verbatim)
> Ok Perform the same test on the actual navigabable game map and cities, I want nice cities, interiors, a consistent
> vibrant world map with the same principles

"The same principles" are those of the finished `../paper-world-map/` loop (read its a-notes.md, design-brainstorm.md and
c-grades.md): the handmade paper look, light with a purpose, paper that does things, places recognisable at a glance,
progress shown in the world, and no friction getting around. The same five games inspire it. The new paper map
(`js/campaign-paper-map-art.js`, `../paper-world-map/shots/`) sets the promise the walkable world must keep: a realm on the
map and the same realm underfoot should plainly be the same place.

## Deliverables
1. **Research** (A): what makes walkable paper and miniature towns, rooms and overworlds loved, and how to do it in this engine.
2. **Design brainstorm** (B, `design-brainstorm.md`): a world style guide, one identity sheet per realm (city, room, road), ranked ideas,
   asset list and art prompts.
3. **Build** (B), in the real game renderer `campaign-world3d.js`:
   - **Cities:** Sanctuary and all twelve realms, each distinct, beautiful and matching its map landmark.
   - **Interiors:** shops, brokers, traders and homes that belong to their realm, plus Sanctuary's own three. Hamlets and caves in the same family.
   - **Wildlands:** one vibrant, consistent landscape whose land changes as you near each realm.
4. Also fold in C's four optional polish items for the paper map (end of `../paper-world-map/c-grades.md`).

## What it looks like today (orchestrator's reading of `shots/before-*.webp`)
- **Elder cities** (light, shadow, psychic, undead) are one identical green village with nothing of their element. The other nine have
  their own layouts (`CORE_ATLAS`, `OUTER_ATLAS`), Elder has none.
- **Core and Outer cities** differ mainly by a colour wash and a floor seal. The view at the city seal is mostly empty paving; the map's
  landmark (volcano temple, ice spires, windmill...) is not what you see. The arena is the same dark striped ring everywhere.
- **Interiors:** every shop, broker, trader and home is the same dark brown room with a different rug. Shelves are nearly empty, there are
  no windows, and on a phone the lower third of the screen is black.
- **Wildlands:** hard square patches of orange, sand and green in one palette from the ice gate to the fire gate; long empty stretches.
- **Sanctuary's plaza** is the best place in the game. Use it as the quality bar.
- Some buildings hide the player or the scene (gate roofs at the bottom of Elder arrivals; trees over city seals).

## Tools
- `capture.cjs` (this folder) photographs every place from fixed cameras through the real loaders and records draw calls, triangles and load
  time. About 15 to 30 pictures a minute here: software rendering, 4 cores, so capture subsets, never two runs at once.
  It uses a stub run: names say "Keeper". Baseline pictures: `/tmp/claude-0/s/698171045563/scratchpad/world/before/`.
- Static server for `src/main/resources/static` on port 8765 (orchestrator's; do not stop it).
- Existing checks: `tests/campaign-*-check.cjs`. Known failures that predate this work: building-cutaway and challengers.
- Runtime notes: `docs/campaign/*_ATLAS_RUNTIME.md`. Elder design plates and grids (unshipped draft): PR 1412,
  `gh api repos/SiegelingsGame/SiegelingTCG/contents/docs/campaign/ELDER_REGION_PAPER_POPOUT.md?ref=<head sha>`.

## Constraints
- **Inspiration, not imitation**, as before: no names, characters, art, layouts or signature looks from the five games; no downloaded assets.
- **Nothing that works may break:** story actors, doors, temples, quests, collisions, battle returns, saves. Everything the player must
  reach stays reachable. The flat 2D fallback must still work and agree on collision.
- No server rule or story changes. Read `docs/STORYBOARD.md`; leave its open questions open and flag what needs the owner. Elder place
  names in the draft are proposals: do not print unapproved ones in the game.
- **Phones first.** Hold draw calls, triangles, texture memory and load time near today's; state a budget and measure against it. The game
  has chunk culling (`_chunkScenery`), shadow and iOS history in `progress.md`: read those entries first.
- Bob, people and doors must stay readable against richer scenery. Reduced motion respected.
- `CLAUDE.md`: palette from `:root`, `?v=` bumps on every including page, `progress.md` entry, comments that say why.
- Open PRs 1419 and 1432 edit these files: put new work in new modules where sensible.
- The FAB dock stays the navigation system.

## Pass bar
C scores above 95/100. Safety stop at 5 rounds.

## Owner decisions (2026-12-22, during stage 1, verbatim)
> 1 yes, 2 yes, 3 yes small sign, 4. make the city emblems emblematic of the element notches

What each settles:
1. **Landmarks:** each city's arena becomes the realm's landmark building from the paper map. It keeps its name and door.
2. **Elder streets:** the four Elder cities get their own street layouts from draft PR 1412, in this loop (this replaces the "later" default).
   This approves the layouts, not the draft's proposed place names: leave those unprinted until the owner approves them.
3. **Winning a realm** leaves one small sign in its city.
4. **City emblems** (floor seals, crests on walls, banners and gates, room rugs) are drawn from the element notches players know from the
   cards: `src/main/resources/static/img/notches/notch-<element>.webp`. Same symbol, silhouette and colours, in the paper style, readable
   at a glance. One emblem per element everywhere in the walkable world, and the paper map's Sigil stamps should agree with it.
   Sanctuary keeps its own crest.

## Owner decisions (2026-12-22, during stage 2, verbatim)
> use the names from my draft PR, yes fix the caves

- **Elder district names:** use the names in draft PR 1412 for the four Elder cities. This replaces "leave those unprinted".
  Names already in the game, such as the realms and temples the server sends, still win where the two differ.
- **Flat-view caves:** fix them in this loop so they can be walked in the 2D fallback.
