# Core Adventure paper-popout regions

**Design reference, not runtime data.** Adapt the verified 11×11 layouts in the [region atlas](REGION_ATLAS.md). This sheet gives terrain and art teams a shared construction/interaction plan for Emberfall, Frostveil, Rootwild, and Zephyr Reach. No new area replaces an existing story location. Use these four as the visual baseline for the Outer and Elder sets.

[Outer Knight region plates](OUTER_REGION_PAPER_POPOUT.md) · [Elder Knight region plates](ELDER_REGION_PAPER_POPOUT.md)

## Shared visual and build rules

- Build the world like a full pop-up spread: continuous lower paper terrain, feathered low steps, layered ridges, then upright buildings cut against the skyline. Use a fixed elevated gameplay view from the south with north at the back. Keep the cream cut edges, visible V-folds, hinged paper structures and short ambient shadows.
- **Coordinates win over concept art.** Locked route, shortcut, dungeon and town pins keep their original row and column. Scenery/trim may overhang only blocked ground; reserve one open route width and a clear approach to every door. Use the existing building aperture to reveal Bob, never rely on it to rescue an obscured main road.
- Start by proving base navigation and collisions. Add reusable scenic plates outside corridors next, then animate one local teaching prop, one imported-skill gate, and one persistent return shortcut. The main Dungeon door is still subject to the prior story gate.
- Make **closed**, **open**, and **already unlocked** props distinguishable by silhouette as well as color. In reduced motion, swap paper poses without requiring playback. Store the first cache claim, unlocked gate and return shortcut separately. A replay resets its layout and rewards only once per attempt; it never rerolls a story Sigil.
- Main city is one larger fold; hamlets are 2–4 smaller folded roofs. Design lower left and right sides separately to avoid symmetric “scene selection” layouts. Keep day-one route clear without losing the JRPG town, minigame, optional trial and separate combat area.
- Mobile acceptance: player readable at north and south edges; at least one open movement cell at each entry; markers readable without text embedded in art; camera must not hide routes behind a tall temple or treetop. Test both sides of a gate and reopen from an existing save. Later interiors can become linked local plates without moving overworld entrances.

## Region plates

### Emberfall (Fire)

![Emberfall full paper popout concept](paper-popout/emberfall.png)

*Art direction plate. The grid pins below and the atlas remain the source of truth for exact routes.*

**Palette:** Ember roof #A74327, burnt ochre #CE8B3D, basalt #3C3333, honey paper #FFE2A2.

**Silhouette:** Temple stair centered in the background; city furnace and dense red roofs mid-right; ember trees and basalt paper terraces keep the roads readable.

**Paper layers:** Printed road and pressure arrows → three stepped basalt lifts → folded brick shops → fire banners, exhaust curls, raised cooling wheel.

**Movement:** undefined The dock-side sluice should visibly be dry. Current spins the wheel; three coral paper slats hinge flat into a cooled walk. Lower Smelter’s platform has a hand lever to lower the separate town-side lift.

**Activities:** Practice at the west forge. Pressurize the yard vents at the replay board; shift the vent order with folds on the pipes, leaving the west road open. Reward focus: Rare forge gear or Fire evolution crafting material.

**Subquest:** Trace Ashgrove's missing ore shipment; return it to the forge or reopen the village kiln first. Both routes restore the public path.

**NPCs:** Forge Squire in the yard; Hill Shepherd at Cinderrest; a Road Courier variant carries the ore lead.

**Reusable props:** Warm roof and chimney · Furnace arch · Cinder triangular basalt tile · Folded waterwheel/steam vent · Red quest pennant.

| Grid pin | Position | Feature |
|---|---|---|
| ⚔️ `FIR-COMB` | (3,7) | Cinder Maw rehearsal yard |
| 🏙️ `FIR-C` | (6,7) | Emberfall |
| 🚪 `FIR-G` | (10,5) | Road or regional gate |
| 💎 `FIR-X` | (3,9) | Lower Smelter |
| 🏘️ `FIR-T` | (8,5) | Ashgrove |
| 🏘️ `FIR-U` | (7,1) | Cinderrest |
| 🏛️ `FIR-D` | (1,5) | Cinder Temple |
| 🎮 `FIR-M` | (3,1) | Ember Forge: Temper Timing |
| 📜 `FIR-Q` | (8,3) | Ore for Two Fires |
| 🔁 `FIR-R` | (5,3) | Pressure Shift |
| 🧩 `FIR-P` | (7,5) | Teach Heat |
| 💬 `FIR-N` | (8,4) | Suggested local dialogue |
| 🥊 `FIR-V` | (3,6) | Suggested optional challenger |
| 🔒 `FIR-K` | (3,8) | Requires Current |
| ↩️ `FIR-S` | (6,8) | One-way unlock from FIR-X; remains open |

### Frostveil (Ice)

![Frostveil full paper popout concept](paper-popout/frostveil.png)

*Art direction plate. The grid pins below and the atlas remain the source of truth for exact routes.*

**Palette:** Glacier #7DB7D5, violet shade #46678E, paper snow #E7F6FC, amber lantern #E6A753.

**Silhouette:** Thin Glacier Temple profile toward the back left; Frostveil cozy mid-left; distinct sled hillside right. Use folded drifts and translucent pale-blue icing paper instead of a white map with no contrast.

**Paper layers:** Printed blue-snow paths and traction marks → snowbanks and ice shelf → frosted gables and tiny warm windows → large horizon ice planes and sled flags.

**Movement:** undefined Heat thaws the west freight latch; Frost is the local skill used to hold the second piston. An open blue latch is physically separate from the freight depot’s pullout stair to Frostveil.

**Activities:** Teach Frost in a marked shallow lane beside the south road. Whiteout Circuit reuses movable flags and inserts; the sled course has a no-timer practice run. Reward focus: Rare cold-weather gear or Ice evolution crafting material.

**Subquest:** Extend the existing Pinecrest lantern job with a route that discovers a safe lookout. Keep the quest’s current completion state.

**NPCs:** Hill Shepherd gives weather hints; the older Veteran Duelist waits at the trail shelter.

**Reusable props:** Snow roof and candle window · Ice door and piston · Sled course flag · Snow pine three-cutout pack · Freight depot pullout stair.

| Grid pin | Position | Feature |
|---|---|---|
| 🏘️ `ICE-U` | (3,3) | Frostpine |
| 🏙️ `ICE-C` | (6,3) | Frostveil |
| 🚪 `ICE-G` | (10,5) | Road or regional gate |
| 💎 `ICE-X` | (3,1) | Sealed Freight Depot |
| 🏘️ `ICE-T` | (8,5) | Pinecrest |
| ⚔️ `ICE-COMB` | (8,8) | Frozen Gullet side caverns |
| 🏛️ `ICE-D` | (1,3) | Glacier Temple |
| 🎮 `ICE-M` | (1,8) | Sled Slalom |
| 📜 `ICE-Q` | (6,8) | A Lantern for Pinecrest |
| 🔁 `ICE-R` | (3,8) | Whiteout Circuit |
| 🧩 `ICE-P` | (7,5) | Teach Frost |
| 💬 `ICE-N` | (8,6) | Suggested local dialogue |
| 🥊 `ICE-V` | (3,4) | Suggested optional challenger |
| 🔒 `ICE-K` | (3,2) | Requires Heat |
| ↩️ `ICE-S` | (6,2) | One-way unlock from ICE-X; remains open |

### Rootwild (Earth)

![Rootwild full paper popout concept](paper-popout/rootwild.png)

*Art direction plate. The grid pins below and the atlas remain the source of truth for exact routes.*

**Palette:** Fern #548555, bark #7C5436, soil #B38456, root cream #EAD89D.

**Silhouette:** Rootwild in the foreground below the big roots, with a temple woven into the northern ridge. Put trunk mass behind the city or on a blocked tile; keep clear camera holes for gates and player paths.

**Paper layers:** Printed soil/irrigation beds → stacked honeycomb roots and bark edges → houses and cave mouth → paper canopy with holes above paths.

**Movement:** undefined An empty basket cradle on the far west ledge previews the orchard. Gust lifts the basket pulley; a short paper stair unfolds down to Fernhollow from the cache side.

**Activities:** Practice Root on a low raised bed. Root Garden uses irrigation tiles; Burrow Routes toggles authored crawl entrances and encounter markers while preserving a safe exit. Reward focus: Rare guard gear or Earth evolution crafting material.

**Subquest:** Trace a blocked irrigation line, then pick which dry grove gets water first. Neither choice locks a route or reward permanently.

**NPCs:** Orchard Keeper tends the garden; Road Courier and Hill Shepherd cover the two hamlets.

**Reusable props:** Root arch and root tendril · Low timber roof · Rootheart stair block · Irrigation trough parts · Orchard basket lift and ladder.

| Grid pin | Position | Feature |
|---|---|---|
| 🏘️ `EAR-T` | (3,3) | Mossbank |
| 🏘️ `EAR-U` | (6,3) | Fernhollow |
| 🚪 `EAR-G` | (10,5) | Road or regional gate |
| 💎 `EAR-X` | (3,1) | High Canopy Orchard |
| 🏙️ `EAR-C` | (8,5) | Rootwild |
| ⚔️ `EAR-COMB` | (8,9) | Mossroot Cavern |
| 🏛️ `EAR-D` | (1,6) | Rootheart Temple |
| 🎮 `EAR-M` | (3,8) | Root Garden |
| 📜 `EAR-Q` | (6,8) | Which Grove Gets Water? |
| 🔁 `EAR-R` | (8,7) | Burrow Routes |
| 🧩 `EAR-P` | (7,5) | Teach Root |
| 💬 `EAR-N` | (8,6) | Suggested local dialogue |
| 🥊 `EAR-V` | (3,4) | Suggested optional challenger |
| 🔒 `EAR-K` | (3,2) | Requires Gust |
| ↩️ `EAR-S` | (6,2) | One-way unlock from EAR-X; remains open |

### Zephyr Reach (Wind)

![Zephyr Reach full paper popout concept](paper-popout/zephyr-reach.png)

*Art direction plate. The grid pins below and the atlas remain the source of truth for exact routes.*

**Palette:** Sage #8CAC7C, sky #82B8CD, sandstone #CAA96A, coral pennant #CC725C.

**Silhouette:** Skyspire Temple is a slim silhouette against the north-west horizon. The region reads as a walkable cliff network; not all terrain floats. Keep cut clouds low and outside crossings.

**Paper layers:** Printed path and wind arrows → creased sandstone cliff layers → sail-roof city and hollow entrance → swiveling sails, flagged launch post, vertical clouds at edges.

**Movement:** undefined Show an empty soil anchor at the far east hanging bridge, distinct from the roll-up return rope. Root anchors the hanging bridge; on the Eyrie side the rope unfolds back to Windrow.

**Activities:** Gust rotates one low sail near the entrance, then teaches timing. Kite Slalom is separate from the Three Updrafts variable course; the scout cave stays a distinct combat destination. Reward focus: Rare glide gear or a regional rare Wind Siegeling encounter.

**Subquest:** Find who moved the wind sock. Put it above the hidden downdraft to protect the town’s gliders.

**NPCs:** Gale Squire races kites; Trail Scout and Lantern Squire can reappear together as a Night Patrol challenge.

**Reusable props:** Folded cliff and rope bridge · Sail-roof house and wind vane · Air launch windsock · Temple spire · Roll-out rope ladder.

| Grid pin | Position | Feature |
|---|---|---|
| ⚔️ `WIND-COMB` | (3,7) | Whisper Hollow scout course |
| 🏘️ `WIND-T` | (6,7) | Windrow |
| 🚪 `WIND-G` | (10,5) | Road or regional gate |
| 💎 `WIND-X` | (3,9) | Lower Eyrie |
| 🏙️ `WIND-C` | (9,5) | Zephyr Reach |
| 🏘️ `WIND-U` | (9,2) | Galemoor |
| 🏛️ `WIND-D` | (1,3) | Skyspire Temple |
| 🎮 `WIND-M` | (3,1) | Kite Slalom |
| 📜 `WIND-Q` | (6,1) | The Missing Wind Sock |
| 🔁 `WIND-R` | (7,3) | Three Updrafts |
| 🧩 `WIND-P` | (7,5) | Teach Gust |
| 💬 `WIND-N` | (8,5) | Suggested local dialogue |
| 🥊 `WIND-V` | (3,6) | Suggested optional challenger |
| 🔒 `WIND-K` | (3,8) | Requires Root |
| ↩️ `WIND-S` | (6,8) | One-way unlock from WIND-X; remains open |
