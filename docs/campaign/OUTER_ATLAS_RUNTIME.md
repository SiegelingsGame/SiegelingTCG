# Outer Knight towns in Adventure

The four Outer Knight towns now use the same paper-popout atlas runtime as the core cities (see `CORE_ATLAS_RUNTIME.md`). Their grids are copies of the Outer plates in draft #1412 (`OUTER_REGION_PAPER_POPOUT.md` and `region-layouts.json` on the `dot/adventure-region-atlas` branch), with COMB shortened to B. As before, 200 map pixels per cell, north at the top, arrival at (10,5).

| Town | Element | City (C) | Temple (D) | Seal | Gates K / S | Lots (arena, market, house, fountain) |
| --- | --- | --- | --- | --- | --- | --- |
| Tideglass | water | (8,5) | (2,5) Conch Vault | Water drop with a wave | (3,8) / (6,8) | (7,6) (7,4) (9,6) (9,4) |
| Ironhold | metal | (6,3) | (1,5) Iron Foundry Depths | Shield | (3,2) / (6,2) | (5,3) (5,2) (5,4) (7,4) |
| Stormspire | electric | (6,7) | (3,7) Thunder Relay Tower | Bolt | (3,8) / (6,8) | (5,7) (5,6) (5,8) (7,8) |
| Venomfen | poison | (8,5) | (1,3) Glassroot Conservatory | Skull in a drop | (3,8) / (6,8) | (7,6) (8,4) (9,6) (9,4) |

Choices made for this pass:

- The story stays as it was on the old generic Realm City square: the same Knight figure (still the `squire-bob` stand-in), the same unnamed Realm rival (the veteran duelist, standing at the plate's V pin until beaten), the same temple unlock and the same Wildlands exit. No server or story change.
- Stormspire's Thunder Relay Tower cell is also the only path to the Arc Drain (B). Its temple is drawn slimmer and moved 50 px east so the path north stays open in both renderers.
- Tideglass grows trees only on cells beside a path, so the harbour reads as open water and shore.
- Bridges are the plate's boardwalk and trestle cells; they are decoration and do not change collision.
- All eight Outer gate cells sit on east-west lanes, so the HD gate barriers always run north-south.
- Puzzles, traversal unlocks, shortcuts, mini-games and new rewards from the plates are not part of this pass; the set pieces are scenery.

Checks: `tests/campaign-outer-cities-check.cjs` (same shape as the core-city check, plus the Realm rival) on a local static server, for HD phone, HD desktop and flat phone.

Since December 2026 the seals are the element's notch emblem, the arena lot carries the town's landmark, and the town centre is drawn as described in `WALKABLE_WORLD.md`. Grids, pins, doors and gates are unchanged.
