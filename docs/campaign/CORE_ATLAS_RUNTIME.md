# Core atlas in Adventure

The [original paper-popout plates and atlas pins](https://github.com/SiegelingsGame/SiegelingTCG/blob/5b4c19b6ea6725d8bf61de3ef3c1e69d8b235e4a/docs/campaign/CORE_REGION_PAPER_POPOUT.md) from #1412 now shape the four core maps. The runtime grids are copies of the pinned 11×11 source (COMB is shortened to B). The renderer reads 200 map pixels per cell, with north at the top and arrival at (10,5). Every first-visit path is derived from cardinal neighbors rather than inferred from the pictures.

| District | City | Temple | Local seal | Direction from plate |
| --- | --- | --- | --- | --- |
| Emberfall | (6,7) | (1,5) | Flame | City and furnace east; fork west to the forge and Cinderrest; north to basalt temple stairs. |
| Frostveil | (6,3) | (1,3) | Snowflake | City left of the Pinecrest road; Glacier Temple past Frostpine; icy eastern bridges and sled ridge. |
| Rootwild | (8,5) | (1,6) | Sprout | Low green hub, trails around it toward the hamlets and east cave; Rootheart Temple north. |
| Zephyr Reach | (9,5) | (1,3) | Wind swirl | Low city by the entrance; separate west and east branches, bridge and cliff scenery, western Skyspire approach. |

- Both renderers share the city and temple pins, region border, path connections, and elemental seal art. Reuse the Sanctuary-compatible HD gate and temple doorway, story conditions, and existing destinations. Decorative houses, flat paper terrain and trees never replace a story actor. The stand-ins for future atlas activities, hamlets and caves are scenery, not new shops, dungeons, or reward triggers; Wildlands entrances remain where they were.
- Terrain is one continuous paper wash rather than raised tiles. The terrain shape does not change walkability; both renderers still use the same collision grid.
- Both separated return barrier tiles start visibly closed; traversal skills, shortcut activation and repeatable rewards are not added by this art/layout change. Keep the existing temple quest gate. Pre-atlas battle-return positions fall back to the corresponding region entrance rather than trapping the player at obsolete coordinates. Story progression and saved teams are unchanged.
- Use the browser regression in `tests/campaign-core-cities-check.cjs` on a local static server. Check mobile HD, desktop HD and flat mobile before promoting outside a draft.

Since December 2026 the seals are the element's notch emblem, the arena lot carries the city's landmark, and the city centre is drawn as described in `WALKABLE_WORLD.md`. Grids, pins, doors and gates are unchanged.
