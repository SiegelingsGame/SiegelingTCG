# Adventure region atlas

**Status: first-pass design maps.** This is a build reference, not shipped terrain or a rewrite of the [storyboard](../STORYBOARD.md). Twelve elemental regions plus Sanctuary. The Wildlands connects the hub and existing core roads; it is not a fourteenth elemental region. The established Land IDs/names and four core temple names are kept. Other location names, traversal skills, drops, and town placements are proposals; the current story order, rival gates, and Knight trials stay intact.

[Machine-readable node and route list](region-layouts.json) · [World links](#cross-region-return-routes) · [First playable maps](#first-playable-maps)

[Core four paper-popout art and build guide](CORE_REGION_PAPER_POPOUT.md) · [Outer Knight paper-popout art and build guide](OUTER_REGION_PAPER_POPOUT.md) · [Elder Knight paper-popout art and build guide](ELDER_REGION_PAPER_POPOUT.md)

## Anime VS Discord map format

The spatial reference is the [Anime VS+ Discord map system](https://github.com/partychatgaming/animevs/blob/a9dd6752d68d2a5514b4f3aeefda41fd20670936/cogs/classes/maps/naruto_maps.py): an 11×11 emoji tile grid with a coordinate-based spawn, interactable tiles, and explicit exits. Its [Adventure renderer](https://github.com/partychatgaming/animevs/blob/a9dd6752d68d2a5514b4f3aeefda41fd20670936/cogs/classes/rpg_class.py) keeps the tile under the player separate from the player token. In this atlas, Bob's marker overlays the entry tile; it is not terrain. Each cell is exactly one move north, east, south, or west, with no diagonal corner cutting. The grids are for blockout and shared review, not a request to put Discord controls in the live 2.5D game.

The first-visit plans below are now physical grids: north is up; `r,c` is the zero-based row and column; `🧑` is Bob at spawn; `🧩` is the local puzzle/skill lesson; `💬` and `🥊` are optional local dialogue and challenge markers. Every region lists its walkable floor and blocked terrain. The entrance uses an explicit outward exit and dungeons use linked door coordinates. A settlement marker can open a separate 11×11 local sheet later.

## Map grammar

Map IDs stay stable through art, collision, scene authoring, saves, quests, and test cases. The tile grids specify spatial placement. The earlier abstract connections remain in JSON as an itinerary reference, not a collision map. A road tile may eventually become several full-build tiles. A `T`/ `U` town can be a small stop: rest point, a local, and a clue. Each map provides two towns in this pass; the spec permits one to three.

| Mark | Token | Meaning |
|---|---|---|
| 🚪 | G | Region entry/exit |
| 🏙️ | C | Main city and checkpoint |
| 🏘️ | T, U | Town or hamlet |
| ⚔️ | COMB | Cave or combat area separate from the dungeon |
| 🏛️ | D | Dungeon/temple |
| 🎮 | M | JRPG leisure activity, with untimed practice if applicable |
| 📜 | Q | Regional subquest location |
| 🔁 | R | Repeatable traversal/combat trial board |
| 💎 | X | Visible discovery that is locked on the first visit |
| 🔒 | Gate | Needs a skill learned in another region |
| ↩️ | Shortcut | Unlocks permanently from the far side |

Read a region as **enter → reach the city → learn the local action → solve the route → reach the dungeon (if story permits) → see an obvious “come back later” landmark → return with a different region's skill → open a shortcut**. Every city, town, local skill, combat zone, and dungeon approach is connected without another region's skill; existing story gates still apply. The replay trial is optional even on the first visit. For the hub, the dungeon is a proposed small training vault rather than a legendary temple.

## Traversal and saves

- Teach each action next to a safe example on the first visit and before asking the player to use it under pressure. For greybox purposes, the action is a permanent SiegelinQ ability flag; it does not depend on capturing or keeping a specific Siegeling in the active squad. Story unlocks and final names remain for approval.
- Cross-region pairs deliberately run both ways in places (Light/Shadow, Electric/Metal, Psychic/Undead). They are safe because only optional returns depend on the other side. No mandatory loop may require the skill it awards.
- Put a hint and a map pin at the near side of a return gate; preview the reward or landmark, not the entire solution. After the first clear unlock the visible reverse link; there must always be a walkable route to a checkpoint.
- Save opened gates, shortcuts, side quests, and reward claims by stable ID. Reset timers, crates, mirror angles, and route-specific enemies when retrying a trial, not the world map or story. Use icons plus shape, sound or text clues; extend or remove timing pressure in practice.

## Repeatable loot that stays worth earning

| Layer | Reward contract |
|---|---|
| First clear / return discovery | A hand-placed prize or regional recipe once per save. No reload reroll. |
| Standard replay | One completion pays supplies or regional marks. Change routes, tide, switches or enemy mixes using an attempt seed; keep rules and boundaries consistent. |
| Featured rare reward | A clearly advertised equipment or evolution-material choice, or an unlockable **rare Siegeling encounter**, which the player still has to win/catch. A bad roll never erases progress. |
| Guaranteed path | Proposed v0: three successful featured clears earn a deterministic choice or encounter lead (tune after playtests). A rare catch, key item or recipe changes later repeats to a different candidate or materials; never add a story-gate loot grind. |

**Story Sigils and evolution items are different.** Legendary/quest Sigils are one-time story progress. Repeatable trials can give evolution materials or an optional evolution Sigil reward only after the appropriate recipe/treasure system is confirmed; do not introduce a second item with the same UI name, overwrite inventory IDs, or farm story Sigils. Reward settlement should be once per attempt ID, including reconnects; rare milestones and unique claims persist per save. Fresh attempts begin at a board, not by setting the system clock. No timer or leaderboard is mandatory.

**Casting NPCs:** use the ten shipped sprite archetypes as a reusable pool. Each region places a handful of them with local jobs, nicknames, dialogue and recolors later; don't scatter copies of Bob. Keep the named rivals and story battles unchanged. A duo has two visible actors but one interaction, match, opposing lineup, result, and first-win reward. Use separate encounter IDs per region where intended, not two IDs for the members. Avoid a story character mysteriously appearing in two places; indicate traveling NPCs or use distinct locally named variants.

## Cross-region return routes

From this table, read **go there, learn the action, then return to the target region**. A return discovery never blocks the story path.

| Learn in | Ability | Return to | Discovery |
|---|---|---|---|
| Zephyr Reach | Gust | Sanctuary City | Watchwall Lookout |
| Tideglass | Current | Emberfall | Lower Smelter |
| Emberfall | Heat | Frostveil | Sealed Freight Depot |
| Rootwild | Root | Zephyr Reach | Lower Eyrie |
| Zephyr Reach | Gust | Rootwild | High Canopy Orchard |
| Frostveil | Frost | Tideglass | Mirror Bay Isle |
| Ironhold | Magnet | Stormspire | Highline Observatory |
| Stormspire | Charge | Ironhold | Counterweight Vault |
| Zephyr Reach | Gust | Venomfen | High Reed Nursery |
| Gloamwood | Veil | Dawnhaven | Moonless Cloister |
| Dawnhaven | Prism | Gloamwood | Sunshaft Archives |
| Hollow March | Spirit | Dreamfold | Locked Memory Annex |
| Dreamfold | Echo | Hollow March | Names Beneath the Bell |

## First playable maps

Start with **Frostveil → Tideglass** because a visible island and a temporary ice walkway make the backtrack easy to understand on a phone. Greybox the connected outdoor areas, not all of their art or dungeon rooms at once. Preserve story travel access; the test fixture may allow both regions for iteration.

1. Build `ICE-G → ICE-T → ICE-C`, the safe Frost teaching lane, and the side scaffold up to Glacier Temple. Existing Frostveil and temple routes remain the source for the baseline geometry.
2. Greybox `WAT-G → WAT-C → WAT-T`: two tide states, a safe local float crossing, a visible island and a frost gate. Place the Ferrykeepers where the player meets them from either dock entrance.
3. Open `WAT-T → WAT-X` with Frost, collect the first-visit discovery, then open `WAT-X ↩ WAT-U`. Verify that the shortcut and cache claim persist through reload, while falling/restarting returns to a dock. Tide state must not trap the player.
4. Run `WAT-R` twice with different salvage layouts and check that each attempt awards exactly once. Verify the advertised rare lead is earned by a clear milestone and the main quest/Legendary Sigils cannot be farmed.
5. Then add **Emberfall + Rootwild** to exercise a different environmental puzzle family before stamping this layout across the other eight regions and hub.

## Regional greyboxes

### 🏙️ Sanctuary City (hub)

```text
🌳 🧱 🧱 🧱 🧱 🧱 🌳 🧱 🧱 🧱 🧱
🧱 🧱 🧱 🎮 🧱 🧱 🧱 🧱 🧱 🌳 🌳
🌳 🧱 🧱 🟨 🧱 🧱 🌳 🌳 🧱 🟨 🧱
🧱 🧱 🧱 🟨 🌳 🟨 🥊 🏘️ 🔒 💎 🌳
🌳 🌳 🧱 🏛️ 🧱 🔁 🧱 🌳 🧱 🟨 🧱
🧱 🧱 🧱 🟨 🌳 🟨 🧱 🧱 🧱 🟨 🌳
🧱 📜 🟨 🟨 🟨 🟨 🟨 🏙️ ↩️ 🟨 🧱
🧱 🟨 🧱 🧱 🌳 🧩 🟨 🟨 🧱 🟨 🧱
🧱 🟨 ⚔️ 🟨 💬 🏘️ 🟨 🟨 🌳 🧱 🧱
🧱 🧱 🧱 🧱 🧱 🟨 🧱 🧱 🧱 🧱 🧱
🧱 🧱 🌳 🧱 🧱 🧑 🧱 🧱 🌳 🌳 🧱
```

**Grid key:** 🟨 walkable; 🧱 / 🌳 blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(4,3)`. 🔒 Gust gate at `(3,8)`. ↩️ shortcut at `(6,8)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `SAN-G` | Region entry | Old South Road / Sanctuary gate | `(10,5)` |
| 🏙️ `SAN-C` | Main city | Sanctuary City | `(6,7)` |
| 🏘️ `SAN-T` | Town 1 | South Gate Camp | `(8,5)` |
| 🏘️ `SAN-U` | Town 2 | Caravan Yard | `(3,7)` |
| ⚔️ `SAN-COMB` | Cave/combat | Old South Road practice ring | `(8,2)` |
| 🏛️ `SAN-D` | Dungeon | Arena Undercroft (optional training vault) | `(4,3)` |
| 🎮 `SAN-M` | Leisure | Shield Toss at the Fair | `(1,3)` |
| 📜 `SAN-Q` | Subquest | Lights Along the Road | `(6,1)` |
| 🔁 `SAN-R` | Replay trial | Gatekeeper Relay | `(4,5)` |
| 💎 `SAN-X` | Return discovery | Watchwall Lookout | `(3,9)` |
| 🧩 `SAN-P` | puzzle | Gate orientation | `(7,5)` |
| 💬 `SAN-N` | local | Suggested local dialogue | `(8,4)` |
| 🥊 `SAN-V` | challenger | Suggested optional challenger | `(3,6)` |

- **First visit:** Use the plaza map to follow the bell posts. Open the side wicket from inside so the way back from the practice ring is shorter.
- **Return route:** Learn **Gust** in Zephyr Reach. Run a pennant line up the outer wall, then ride its lift to the lookout. Unlock the wall stair back to the plaza.
- **Subquest:** Relight three route lanterns. Choose the final lantern's post to mark the path you use most; the Scout Lodge updates its sign.
- **Leisure / replay:** Toss the shield at three moving targets. The practice ring relay repeats with new bell orders; its rewards are supplies, not elemental Sigils. Reward focus: Field supply bundle or a choice of common practice gear.
- **Cast:** Road Courier gives directions; Veteran Duelist coaches. A patrol can host practice without replacing the foil’s first Siege.


### Emberfall (Fire)

```text
🪨 🌋 🪨 🪨 🪨 🪨 🪨 🌋 🌋 🪨 🪨
🪨 🪨 🪨 🪨 🌋 🏛️ 🪨 🪨 🪨 🪨 🪨
🪨 🌋 🌋 🪨 🪨 🟫 🪨 🪨 🌋 🟫 🪨
🪨 🎮 🟫 🟫 🟫 🟫 🥊 ⚔️ 🔒 💎 🪨
🪨 🟫 🌋 🪨 🪨 🟫 🪨 🪨 🌋 🟫 🪨
🪨 🟫 🪨 🔁 🟫 🟫 🌋 🪨 🪨 🟫 🪨
🪨 🟫 🌋 🟫 🪨 🟫 🟫 🏙️ ↩️ 🟫 🪨
🌋 🏘️ 🪨 🟫 🪨 🧩 🌋 🟫 🪨 🟫 🪨
🪨 🟫 🟫 📜 💬 🏘️ 🟫 🟫 🪨 🌋 🌋
🌋 🪨 🪨 🪨 🪨 🟫 🌋 🌋 🪨 🪨 🪨
🪨 🪨 🪨 🌋 🌋 🧑 🪨 🪨 🪨 🪨 🌋
```

**Grid key:** 🟫 walkable; 🪨 / 🌋 blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(1,5)`. 🔒 Current gate at `(3,8)`. ↩️ shortcut at `(6,8)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `FIR-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `FIR-C` | Main city | Emberfall | `(6,7)` |
| 🏘️ `FIR-T` | Town 1 | Ashgrove | `(8,5)` |
| 🏘️ `FIR-U` | Town 2 | Cinderrest | `(7,1)` |
| ⚔️ `FIR-COMB` | Cave/combat | Cinder Maw rehearsal yard | `(3,7)` |
| 🏛️ `FIR-D` | Dungeon | Cinder Temple | `(1,5)` |
| 🎮 `FIR-M` | Leisure | Ember Forge: Temper Timing | `(3,1)` |
| 📜 `FIR-Q` | Subquest | Ore for Two Fires | `(8,3)` |
| 🔁 `FIR-R` | Replay trial | Pressure Shift | `(5,3)` |
| 💎 `FIR-X` | Return discovery | Lower Smelter | `(3,9)` |
| 🧩 `FIR-P` | puzzle | Teach Heat | `(7,5)` |
| 💬 `FIR-N` | local | Suggested local dialogue | `(8,4)` |
| 🥊 `FIR-V` | challenger | Suggested optional challenger | `(3,6)` |

- **First visit:** Read pulsing steam vents, then use Heat to open one of two channels. The upstream gate diverts heat away from a public walkway; the walkway is safe when the lamp turns blue. Teach **Heat** here: Open thermal latches and redirect marked steam vents.
- **Return route:** Learn **Current** in Tideglass. Turn the dry cooling wheel and cross the lower smelter. Lower a lift back into Emberfall.
- **Subquest:** Trace Ashgrove's missing ore shipment; return it to the forge or reopen the village kiln first. Both routes restore the public path.
- **Leisure / replay:** Match the forge bell and release before the metal goes white. On Pressure Shift replays, vents switch sequence; yield is for readable routing, not mashing. Reward focus: Rare forge gear or Fire evolution crafting material.
- **Cast:** Forge Squire in the yard; Hill Shepherd at Cinderrest; a Road Courier variant carries the ore lead.


### Frostveil (Ice)

```text
🪨 🪨 🌨️ 🌨️ 🪨 🪨 🪨 🪨 🪨 🌨️ 🪨
🌨️ 🪨 🪨 🏛️ 🪨 🪨 🌨️ 🪨 🎮 🪨 🪨
🪨 ⬜ 🪨 ⬜ 🪨 🪨 🪨 🪨 ⬜ 🌨️ 🌨️
🌨️ 💎 🔒 🏘️ 🥊 ⬜ ⬜ ⬜ 🔁 🪨 🪨
🪨 ⬜ 🪨 🌨️ 🌨️ ⬜ 🪨 🪨 🪨 🪨 🌨️
🌨️ ⬜ 🪨 🪨 🪨 ⬜ 🪨 🌨️ 🪨 🪨 🪨
🪨 ⬜ ↩️ 🏙️ ⬜ ⬜ ⬜ ⬜ 📜 🪨 🌨️
🪨 ⬜ 🪨 ⬜ ⬜ 🧩 🪨 🌨️ ⬜ 🪨 🪨
🪨 🪨 🪨 🪨 🌨️ 🏘️ 💬 ⬜ ⚔️ 🪨 🪨
🪨 🌨️ 🌨️ 🪨 🪨 ⬜ 🪨 🪨 🌨️ 🪨 🪨
🪨 🪨 🪨 🪨 🪨 🧑 🪨 🪨 🪨 🪨 🪨
```

**Grid key:** ⬜ walkable; 🪨 / 🌨️ blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(1,3)`. 🔒 Heat gate at `(3,2)`. ↩️ shortcut at `(6,2)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `ICE-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `ICE-C` | Main city | Frostveil | `(6,3)` |
| 🏘️ `ICE-T` | Town 1 | Pinecrest | `(8,5)` |
| 🏘️ `ICE-U` | Town 2 | Frostpine | `(3,3)` |
| ⚔️ `ICE-COMB` | Cave/combat | Frozen Gullet side caverns | `(8,8)` |
| 🏛️ `ICE-D` | Dungeon | Glacier Temple | `(1,3)` |
| 🎮 `ICE-M` | Leisure | Sled Slalom | `(1,8)` |
| 📜 `ICE-Q` | Subquest | A Lantern for Pinecrest | `(6,8)` |
| 🔁 `ICE-R` | Replay trial | Whiteout Circuit | `(3,8)` |
| 💎 `ICE-X` | Return discovery | Sealed Freight Depot | `(3,1)` |
| 🧩 `ICE-P` | puzzle | Teach Frost | `(7,5)` |
| 💬 `ICE-N` | local | Suggested local dialogue | `(8,6)` |
| 🥊 `ICE-V` | challenger | Suggested optional challenger | `(3,4)` |

- **First visit:** Follow snow flags before accepting a slide. Frost makes marked meltwater into temporary walkways; warm reset alcoves let you retry without losing progress. Teach **Frost** here: Freeze marked shallow water and hold cooling pistons in place.
- **Return route:** Learn **Heat** in Emberfall. Thaw the depot latch; use Frost to hold the opposite piston. Shovel out the town-side service door.
- **Subquest:** Extend the existing Pinecrest lantern job with a route that discovers a safe lookout. Keep the quest’s current completion state.
- **Leisure / replay:** Sled gates score for control, not just speed. Whiteout Circuit changes the safe ice pattern and displays it before the attempt. Reward focus: Rare cold-weather gear or Ice evolution crafting material.
- **Cast:** Hill Shepherd gives weather hints; the older Veteran Duelist waits at the trail shelter.


### Zephyr Reach (Wind)

```text
☁️ ☁️ ☁️ ☁️ ⛰️ ☁️ ☁️ ☁️ ☁️ ☁️ ⛰️
☁️ ⛰️ ☁️ 🏛️ ☁️ ☁️ ☁️ ⛰️ ⛰️ ☁️ ☁️
☁️ ☁️ ☁️ 🟩 ⛰️ ⛰️ ☁️ ☁️ ☁️ 🟩 ☁️
☁️ 🎮 🟩 🟩 🟩 🟩 🥊 ⚔️ 🔒 💎 ☁️
☁️ 🟩 ☁️ ☁️ ☁️ 🟩 ☁️ ☁️ ☁️ 🟩 ☁️
☁️ 🟩 ⛰️ ☁️ ☁️ 🟩 ☁️ ☁️ ⛰️ 🟩 ☁️
☁️ 📜 🟩 🟩 🟩 🟩 🟩 🏘️ ↩️ 🟩 ☁️
☁️ ☁️ ⛰️ 🔁 ☁️ 🧩 🟩 🟩 ☁️ 🟩 ☁️
⛰️ ☁️ ☁️ ☁️ ☁️ 💬 ⛰️ ☁️ ☁️ ☁️ ☁️
☁️ ☁️ 🏘️ 🟩 🟩 🏙️ ☁️ ☁️ ☁️ ⛰️ ⛰️
⛰️ ☁️ ☁️ ☁️ ☁️ 🧑 ⛰️ ⛰️ ☁️ ☁️ ☁️
```

**Grid key:** 🟩 walkable; ☁️ / ⛰️ blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(1,3)`. 🔒 Root gate at `(3,8)`. ↩️ shortcut at `(6,8)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `WIND-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `WIND-C` | Main city | Zephyr Reach | `(9,5)` |
| 🏘️ `WIND-T` | Town 1 | Windrow | `(6,7)` |
| 🏘️ `WIND-U` | Town 2 | Galemoor | `(9,2)` |
| ⚔️ `WIND-COMB` | Cave/combat | Whisper Hollow scout course | `(3,7)` |
| 🏛️ `WIND-D` | Dungeon | Skyspire Temple | `(1,3)` |
| 🎮 `WIND-M` | Leisure | Kite Slalom | `(3,1)` |
| 📜 `WIND-Q` | Subquest | The Missing Wind Sock | `(6,1)` |
| 🔁 `WIND-R` | Replay trial | Three Updrafts | `(7,3)` |
| 💎 `WIND-X` | Return discovery | Lower Eyrie | `(3,9)` |
| 🧩 `WIND-P` | puzzle | Teach Gust | `(7,5)` |
| 💬 `WIND-N` | local | Suggested local dialogue | `(8,5)` |
| 🥊 `WIND-V` | challenger | Suggested optional challenger | `(3,6)` |

- **First visit:** Read wind socks, then use Gust on marked sails to change direction. A low suspended bridge teaches the action before the drop into Skyspire. Teach **Gust** here: Drive marked sails, rotors, and light cargo lifts.
- **Return route:** Learn **Root** in Rootwild. Grow an anchor at the empty ledge to steady a hanging bridge. Unroll an Eyrie rope back to town.
- **Subquest:** Find who moved the wind sock. Put it above the hidden downdraft to protect the town’s gliders.
- **Leisure / replay:** Steer a kite through rings or take the untimed practice lane. Three Updrafts changes wind direction and awards a trackable rare encounter lead. Reward focus: Rare glide gear or a regional rare Wind Siegeling encounter.
- **Cast:** Gale Squire races kites; Trail Scout and Lantern Squire can reappear together as a Night Patrol challenge.


### Rootwild (Earth)

```text
🌲 🌲 🌲 🌲 🌲 🪨 🪨 🌲 🌲 🌲 🌲
🌲 🌲 🪨 🪨 🌲 🌲 🏛️ 🌲 🌲 🪨 🌲
🪨 🟫 🌲 🌲 🌲 🌲 🟫 🌲 🌲 🌲 🌲
🌲 💎 🔒 🏘️ 🥊 🟫 🟫 🟫 🎮 🪨 🪨
🪨 🟫 🌲 🌲 🌲 🟫 🪨 🪨 🟫 🌲 🌲
🌲 🟫 🌲 🪨 🪨 🟫 🌲 🌲 🟫 🌲 🪨
🪨 🟫 ↩️ 🏘️ 🟫 🟫 🟫 🟫 📜 🌲 🌲
🌲 🟫 🌲 🟫 🪨 🧩 🌲 🌲 🟫 🌲 🪨
🌲 🪨 🌲 🟫 🟫 🏙️ 💬 🔁 🟫 ⚔️ 🌲
🌲 🌲 🌲 🌲 🪨 🟫 🌲 🌲 🌲 🌲 🌲
🌲 🪨 🪨 🌲 🌲 🧑 🌲 🌲 🪨 🌲 🌲
```

**Grid key:** 🟫 walkable; 🌲 / 🪨 blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(1,6)`. 🔒 Gust gate at `(3,2)`. ↩️ shortcut at `(6,2)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `EAR-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `EAR-C` | Main city | Rootwild | `(8,5)` |
| 🏘️ `EAR-T` | Town 1 | Mossbank | `(3,3)` |
| 🏘️ `EAR-U` | Town 2 | Fernhollow | `(6,3)` |
| ⚔️ `EAR-COMB` | Cave/combat | Mossroot Cavern | `(8,9)` |
| 🏛️ `EAR-D` | Dungeon | Rootheart Temple | `(1,6)` |
| 🎮 `EAR-M` | Leisure | Root Garden | `(3,8)` |
| 📜 `EAR-Q` | Subquest | Which Grove Gets Water? | `(6,8)` |
| 🔁 `EAR-R` | Replay trial | Burrow Routes | `(8,7)` |
| 💎 `EAR-X` | Return discovery | High Canopy Orchard | `(3,1)` |
| 🧩 `EAR-P` | puzzle | Teach Root | `(7,5)` |
| 💬 `EAR-N` | local | Suggested local dialogue | `(8,6)` |
| 🥊 `EAR-V` | challenger | Suggested optional challenger | `(3,4)` |

- **First visit:** Grow roots from clearly marked beds to carry pressure across gaps. At a fork choose whether to raise the walkable trail or the sluice ramp, then open their connecting path. Teach **Root** here: Grow climbable roots and anchors at marked soil.
- **Return route:** Learn **Gust** in Zephyr Reach. Lift orchard baskets to pull down the canopy stairs. Open a path through the tree crown back to Mossbank.
- **Subquest:** Trace a blocked irrigation line, then pick which dry grove gets water first. Neither choice locks a route or reward permanently.
- **Leisure / replay:** Arrange roots to irrigate three plants. Burrow Routes changes which gates and enemies are active but keeps the entrance and return marker fixed. Reward focus: Rare guard gear or Earth evolution crafting material.
- **Cast:** Orchard Keeper tends the garden; Road Courier and Hill Shepherd cover the two hamlets.


### Tideglass (Water)

```text
🪸 🪸 🌊 🌊 🌊 🌊 🌊 🪸 🌊 🌊 🌊
🌊 🌊 🌊 🌊 🪸 🌊 🌊 🌊 🌊 🌊 🪸
🌊 ⚔️ 🟨 🟨 🟨 🏛️ 🌊 🪸 🪸 🟨 🌊
🌊 🟨 🌊 🌊 🪸 🟨 🥊 🏘️ 🔒 💎 🌊
🌊 🟨 🪸 🌊 🌊 🟨 🌊 🌊 🪸 🟨 🌊
🌊 🎮 🟨 🔁 🟨 🟨 🌊 🌊 🌊 🟨 🌊
🌊 🌊 🟨 🌊 🌊 🟨 🟨 🏘️ ↩️ 🟨 🌊
🌊 🌊 🟨 🌊 🌊 🧩 🪸 🟨 🌊 🟨 🌊
🌊 🌊 📜 🟨 💬 🏙️ 🟨 🟨 🌊 🪸 🌊
🪸 🌊 🌊 🌊 🌊 🟨 🪸 🌊 🌊 🌊 🌊
🌊 🌊 🌊 🪸 🌊 🧑 🌊 🌊 🌊 🪸 🪸
```

**Grid key:** 🟨 walkable; 🌊 / 🪸 blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(2,5)`. 🔒 Frost gate at `(3,8)`. ↩️ shortcut at `(6,8)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `WAT-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `WAT-C` | Main city | Tideglass | `(8,5)` |
| 🏘️ `WAT-T` | Town 1 | Shellquay | `(3,7)` |
| 🏘️ `WAT-U` | Town 2 | Brinewatch | `(6,7)` |
| ⚔️ `WAT-COMB` | Cave/combat | Drowned Grotto | `(2,1)` |
| 🏛️ `WAT-D` | Dungeon | Conch Vault | `(2,5)` |
| 🎮 `WAT-M` | Leisure | Tide Fishing | `(5,1)` |
| 📜 `WAT-Q` | Subquest | Bells Beneath the Bay | `(8,2)` |
| 🔁 `WAT-R` | Replay trial | Salvage Window | `(5,3)` |
| 💎 `WAT-X` | Return discovery | Mirror Bay Isle | `(3,9)` |
| 🧩 `WAT-P` | puzzle | Teach Current | `(7,5)` |
| 💬 `WAT-N` | local | Suggested local dialogue | `(8,4)` |
| 🥊 `WAT-V` | challenger | Suggested optional challenger | `(3,6)` |

- **First visit:** Switch the local tide at a marked sluice. Cross at low tide, then raise the water to float to a second dock. A return bell resets without using real time. Teach **Current** here: Power water wheels and move floats in marked channels.
- **Return route:** Learn **Frost** in Frostveil. Freeze the shallow channel to the island you saw from the first dock. Lower a ferry plank back to Shellquay.
- **Subquest:** Recover a bell from the rescue marker and ring it at Brinewatch so the town reopens its ferry.
- **Leisure / replay:** Fishing has a tension rhythm. In Salvage Window, choose the low- or high-tide cache and fight or navigate out; the other route returns next attempt. Reward focus: Rare salvage gear or a rare tidal Siegeling encounter.
- **Cast:** Ferry Captain and Retired Ferryman appear together as the Ferrykeepers; Hill Shepherd adapts as a saltmarsh tender.


### Stormspire (Electric)

```text
🪨 🪨 🌩️ 🪨 🪨 🪨 🪨 🪨 🌩️ 🌩️ 🪨
🪨 🪨 🪨 🪨 🪨 🌩️ 🌩️ ⚔️ 🪨 🪨 🪨
🪨 🪨 🌩️ 🌩️ 🪨 🪨 🪨 🟪 🪨 🟪 🪨
🌩️ 🪨 🎮 🟪 🟪 🟪 🥊 🏛️ 🔒 💎 🪨
🪨 🪨 🟪 🌩️ 🪨 🟪 🪨 🪨 🪨 🟪 🌩️
🌩️ 🪨 📜 🟪 🟪 🟪 🌩️ 🌩️ 🪨 🟪 🪨
🪨 🪨 🪨 🌩️ 🌩️ 🟪 🟪 🏙️ ↩️ 🟪 🌩️
🌩️ 🌩️ 🪨 🪨 🪨 🧩 🟪 🟪 🪨 🟪 🪨
🪨 🪨 🟪 🔁 💬 🏘️ 🪨 🪨 🪨 🪨 🌩️
🪨 🌩️ 🏘️ 🪨 🪨 🟪 🪨 🌩️ 🌩️ 🪨 🪨
🪨 🪨 🪨 🪨 🌩️ 🧑 🪨 🪨 🪨 🪨 🪨
```

**Grid key:** 🟪 walkable; 🪨 / 🌩️ blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(3,7)`. 🔒 Magnet gate at `(3,8)`. ↩️ shortcut at `(6,8)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `ELE-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `ELE-C` | Main city | Stormspire | `(6,7)` |
| 🏘️ `ELE-T` | Town 1 | Copperbreak | `(8,5)` |
| 🏘️ `ELE-U` | Town 2 | Rainpost | `(9,2)` |
| ⚔️ `ELE-COMB` | Cave/combat | Arc Drain | `(1,7)` |
| 🏛️ `ELE-D` | Dungeon | Thunder Relay Tower | `(3,7)` |
| 🎮 `ELE-M` | Leisure | Storm Stack | `(3,2)` |
| 📜 `ELE-Q` | Subquest | Ground the Beacon | `(5,2)` |
| 🔁 `ELE-R` | Replay trial | Rolling Blackout | `(8,3)` |
| 💎 `ELE-X` | Return discovery | Highline Observatory | `(3,9)` |
| 🧩 `ELE-P` | puzzle | Teach Charge | `(7,5)` |
| 💬 `ELE-N` | local | Suggested local dialogue | `(8,4)` |
| 🥊 `ELE-V` | challenger | Suggested optional challenger | `(3,6)` |

- **First visit:** Turn junctions so a low-voltage pulse lights the safe path before bridging the gap. Telegraph active tiles by pattern and sound as well as color. Teach **Charge** here: Send a pulse through a marked circuit to start a device.
- **Return route:** Learn **Magnet** in Ironhold. Pull a conductor across an insulated break. Power the observatory lift and restore its direct ride back.
- **Subquest:** Ask residents which signal they lost, then restore the beacon’s town and rescue channels from separate paths.
- **Leisure / replay:** Stack contacts for a streak, with a slow mode. Rolling Blackout rearranges a small network to earn crafting marks once per completed run. Reward focus: Rare charge gear or Electric evolution crafting material.
- **Cast:** Lantern Squire works the night shift; Forge Squire variant repairs a junction; Night Patrol can challenge near Rainpost.


### Ironhold (Metal)

```text
🪨 🪨 🪨 ⚙️ ⚙️ 🪨 🪨 🪨 🪨 🪨 ⚙️
⚙️ ⚙️ 🪨 🪨 🪨 🏛️ 🪨 ⚙️ 🪨 🪨 🪨
🪨 ⬜ 🪨 🪨 ⚙️ ⬜ 🪨 🪨 🪨 🪨 ⚙️
🪨 💎 🔒 ⚔️ 🥊 ⬜ 🪨 ⚙️ ⚙️ 🪨 🪨
🪨 ⬜ 🪨 🪨 ⚙️ ⬜ ⬜ 🔁 ⬜ 🎮 🪨
🪨 ⬜ ⚙️ 🪨 🪨 ⬜ 🪨 🪨 ⬜ 🪨 🪨
🪨 ⬜ ↩️ 🏙️ ⬜ ⬜ ⬜ ⬜ 📜 🪨 🪨
🪨 ⬜ ⚙️ ⬜ 🪨 🧩 🪨 🪨 ⬜ ⚙️ 🪨
🪨 🪨 🪨 ⬜ ⬜ 🏘️ 💬 ⬜ 🏘️ 🪨 🪨
🪨 🪨 ⚙️ ⚙️ 🪨 ⬜ 🪨 🪨 🪨 ⚙️ 🪨
⚙️ 🪨 🪨 🪨 🪨 🧑 ⚙️ 🪨 🪨 🪨 🪨
```

**Grid key:** ⬜ walkable; 🪨 / ⚙️ blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(1,5)`. 🔒 Charge gate at `(3,2)`. ↩️ shortcut at `(6,2)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `MET-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `MET-C` | Main city | Ironhold | `(6,3)` |
| 🏘️ `MET-T` | Town 1 | Rivet Row | `(8,5)` |
| 🏘️ `MET-U` | Town 2 | Slagbank | `(8,8)` |
| ⚔️ `MET-COMB` | Cave/combat | Loose Rail Mine | `(3,3)` |
| 🏛️ `MET-D` | Dungeon | Iron Foundry Depths | `(1,5)` |
| 🎮 `MET-M` | Leisure | Rail Cart Sort | `(4,9)` |
| 📜 `MET-Q` | Subquest | The Lost Shift Ledger | `(6,8)` |
| 🔁 `MET-R` | Replay trial | Shift Change | `(4,7)` |
| 💎 `MET-X` | Return discovery | Counterweight Vault | `(3,1)` |
| 🧩 `MET-P` | puzzle | Teach Magnet | `(7,5)` |
| 💬 `MET-N` | local | Suggested local dialogue | `(8,6)` |
| 🥊 `MET-V` | challenger | Suggested optional challenger | `(3,4)` |

- **First visit:** Pull or push marked rail blocks onto paired plates. A visible weight scale shows the result before the player commits; reset levers return carts to stations. Teach **Magnet** here: Move tagged iron blocks, rails, and counterweights.
- **Return route:** Learn **Charge** in Stormspire. Power the dead winch, then drag the balance block. Open the maintenance cage straight back to town.
- **Subquest:** Find why a crew was logged in the wrong shaft, then send the correct route to Slagbank so workers unlock a storehouse.
- **Leisure / replay:** Sort mine carts by destination before they arrive at a crossing. Shift Change uses a new switch order, not a new permanent layout. Reward focus: Rare foundry gear or Metal evolution crafting material.
- **Cast:** Forge Squire is an apprentice; the retired Ferryman silhouette can be an older rail foreman variant later.


### Venomfen (Poison)

```text
🟪 🟪 🟪 🟪 🟪 🍄 🟪 🟪 🟪 🟪 🟪
🟪 🟪 🍄 🏛️ 🟪 🟪 🟪 🟪 🍄 🍄 🟪
🟪 🟪 🎮 🟫 🟫 🟫 🍄 🟪 🟪 🟫 🟪
🟪 🟪 🟫 🍄 🟪 🟫 🥊 🏘️ 🔒 💎 🟪
🍄 🟪 🟫 🟪 🟪 🟫 🍄 🟪 🟪 🟫 🟪
🟪 🟪 📜 🟫 🔁 🟫 🟪 🟪 🟪 🟫 🍄
🍄 🟪 🟫 🟪 🟪 🟫 🟫 🏘️ ↩️ 🟫 🟪
🟪 🟪 ⚔️ 🟫 💬 🧩 🟪 🟫 🟪 🟫 🍄
🍄 🍄 🟪 🟪 🟪 🏙️ 🟫 🟫 🟪 🟪 🟪
🟪 🟪 🟪 🟪 🍄 🟫 🟪 🟪 🟪 🟪 🍄
🟪 🍄 🟪 🟪 🟪 🧑 🟪 🍄 🍄 🟪 🟪
```

**Grid key:** 🟫 walkable; 🟪 / 🍄 blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(1,3)`. 🔒 Gust gate at `(3,8)`. ↩️ shortcut at `(6,8)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `POI-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `POI-C` | Main city | Venomfen | `(8,5)` |
| 🏘️ `POI-T` | Town 1 | Sporecross | `(6,7)` |
| 🏘️ `POI-U` | Town 2 | Reedwick | `(3,7)` |
| ⚔️ `POI-COMB` | Cave/combat | Sourmire Warrens | `(7,2)` |
| 🏛️ `POI-D` | Dungeon | Glassroot Conservatory | `(1,3)` |
| 🎮 `POI-M` | Leisure | Apothecary Blend | `(2,2)` |
| 📜 `POI-Q` | Subquest | The Missing Dose | `(5,2)` |
| 🔁 `POI-R` | Replay trial | Bloom Watch | `(5,4)` |
| 💎 `POI-X` | Return discovery | High Reed Nursery | `(3,9)` |
| 🧩 `POI-P` | puzzle | Teach Filter | `(7,5)` |
| 💬 `POI-N` | local | Suggested local dialogue | `(7,4)` |
| 🥊 `POI-V` | challenger | Suggested optional challenger | `(3,6)` |

- **First visit:** Use vents and a Filter action to cross tagged spore lanes. Safe islands remain visible, and refills reset at each breathe point rather than consuming an inventory item. Teach **Filter** here: Clear marked mist pockets or recover safe passage through them.
- **Return route:** Learn **Gust** in Zephyr Reach. Turn the bellows uphill to clear the reed nursery. Drop a dry footbridge to Sporecross.
- **Subquest:** Follow colored trail knots to locate a traveler’s missing remedy, then choose delivery by skiff or by the newly cleared footpath.
- **Leisure / replay:** Deduce a requested scent blend from three hints. Bloom Watch rotates spore lanes and tracks where a rare fen Siegeling has been seen. Reward focus: Rare antidote gear or a rare fen Siegeling encounter.
- **Cast:** Orchard Keeper variant as herblore mentor; Trail Scout flags the safe lanes.


### Dawnhaven (Light)

```text
🌻 🪨 🪨 🪨 🪨 🪨 🌻 🌻 🪨 🪨 🪨
🪨 🪨 🪨 🌻 🌻 🟨 🟨 ⚔️ 🪨 🪨 🌻
🌻 🟨 🪨 🪨 🪨 🟨 🪨 🌻 🪨 🪨 🪨
🪨 💎 🔒 🏛️ 🥊 🟨 🟨 🟨 🟨 🎮 🌻
🪨 🟨 🪨 🪨 🪨 🟨 🪨 🌻 🌻 🟨 🪨
🪨 🟨 🪨 🪨 🌻 🟨 🪨 🪨 🪨 🟨 🪨
🪨 🟨 ↩️ 🏙️ 🟨 🟨 🔁 🟨 🟨 📜 🪨
🪨 🟨 🪨 🟨 🟨 🧩 🪨 🪨 🪨 🪨 🪨
🪨 🪨 🌻 🪨 🪨 🏘️ 💬 🟨 🏘️ 🌻 🪨
🪨 🪨 🪨 🪨 🪨 🟨 🌻 🪨 🪨 🪨 🪨
🪨 🪨 🌻 🌻 🪨 🧑 🪨 🪨 🪨 🌻 🪨
```

**Grid key:** 🟨 walkable; 🪨 / 🌻 blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(3,3)`. 🔒 Veil gate at `(3,2)`. ↩️ shortcut at `(6,2)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `LIT-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `LIT-C` | Main city | Dawnhaven | `(6,3)` |
| 🏘️ `LIT-T` | Town 1 | Sunstep | `(8,5)` |
| 🏘️ `LIT-U` | Town 2 | Bell Terrace | `(8,8)` |
| ⚔️ `LIT-COMB` | Cave/combat | Gleam Quarry | `(1,7)` |
| 🏛️ `LIT-D` | Dungeon | Temple of the First Lantern | `(3,3)` |
| 🎮 `LIT-M` | Leisure | Prism Mosaics | `(3,9)` |
| 📜 `LIT-Q` | Subquest | A Light Through the Window | `(6,9)` |
| 🔁 `LIT-R` | Replay trial | First Light Circuit | `(6,6)` |
| 💎 `LIT-X` | Return discovery | Moonless Cloister | `(3,1)` |
| 🧩 `LIT-P` | puzzle | Teach Prism | `(7,5)` |
| 💬 `LIT-N` | local | Suggested local dialogue | `(8,6)` |
| 🥊 `LIT-V` | challenger | Suggested optional challenger | `(3,4)` |

- **First visit:** Walk a beam along marked receivers to create temporary light bridges. Use shapes and lit outlines to identify destinations independent of hue. Teach **Prism** here: Redirect marked light beams to power receivers and reveal paths.
- **Return route:** Learn **Veil** in Gloamwood. Cross the unlit portion of the cloister, then light its hidden receiver. Unbolt the stair to the city.
- **Subquest:** Repair a prism window and point its light toward the infirmary so the pilgrim can reopen it.
- **Leisure / replay:** Solve postcard-size prism mosaics without a timer. First Light Circuit rearranges receiver order and scores moves over speed. Reward focus: Rare healing gear or Light evolution crafting material.
- **Cast:** Veteran Duelist oversees the circuit; Orchard Keeper variant runs the infirmary garden.


### Gloamwood (Shadow)

```text
🌲 🌑 🌑 🌲 🌲 🌲 🌲 🌲 🌑 🌲 🌲
🌲 🌲 🌲 🌲 🌲 🌑 🌲 ⚔️ 🌲 🌲 🌲
🌲 🌲 🌑 🌲 🌲 🌲 🌲 🟪 🌑 🟪 🌲
🌲 🎮 🟪 🟪 🟪 🟪 🥊 🏛️ 🔒 💎 🌲
🌲 🟪 🌑 🌑 🌲 🟪 🌲 🌲 🌲 🟪 🌲
🌑 🟪 🌲 🌲 🌲 🟪 🌑 🌲 🌲 🟪 🌲
🌲 📜 🟪 🟪 🟪 🟪 🟪 🏘️ ↩️ 🟪 🌑
🌑 🌲 🌲 🔁 🌲 🧩 🟪 🟪 🌲 🟪 🌲
🌲 🌲 🌲 🌑 🌑 💬 🌲 🌲 🌲 🌲 🌑
🌑 🌑 🏘️ 🟪 🟪 🏙️ 🌲 🌑 🌲 🌲 🌲
🌲 🌲 🌲 🌲 🌑 🧑 🌲 🌲 🌲 🌲 🌑
```

**Grid key:** 🟪 walkable; 🌲 / 🌑 blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(3,7)`. 🔒 Prism gate at `(3,8)`. ↩️ shortcut at `(6,8)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `SHA-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `SHA-C` | Main city | Gloamwood | `(9,5)` |
| 🏘️ `SHA-T` | Town 1 | Wickshade | `(9,2)` |
| 🏘️ `SHA-U` | Town 2 | Nightmarket | `(6,7)` |
| ⚔️ `SHA-COMB` | Cave/combat | Veilbreak Woods | `(1,7)` |
| 🏛️ `SHA-D` | Dungeon | The Unlit Archive | `(3,7)` |
| 🎮 `SHA-M` | Leisure | Lantern Hide and Seek | `(3,1)` |
| 📜 `SHA-Q` | Subquest | Three Familiar Shadows | `(6,1)` |
| 🔁 `SHA-R` | Replay trial | Moving Cover | `(7,3)` |
| 💎 `SHA-X` | Return discovery | Sunshaft Archives | `(3,9)` |
| 🧩 `SHA-P` | puzzle | Teach Veil | `(7,5)` |
| 💬 `SHA-N` | local | Suggested local dialogue | `(8,5)` |
| 🥊 `SHA-V` | challenger | Suggested optional challenger | `(3,6)` |

- **First visit:** Switch between shade and lit paths with clearly outlined safe pools. Veil bridges marked shadow seams; leaving cover returns Bob to the last safe pool. Teach **Veil** here: Cross marked shadow seams and interact with sheltered switches.
- **Return route:** Learn **Prism** in Dawnhaven. Angle a beam to read a buried map by its shadow. Open the archive’s return hatch back into Nightmarket.
- **Subquest:** Use silhouette clues to reunite three wandering lantern carriers without confusing their overlapping routes.
- **Leisure / replay:** Find hidden siblings by pattern and sound in an untimed practice mode. Moving Cover rotates lantern routes and rewards an encounter lead. Reward focus: Rare stealth gear or a rare nocturnal Siegeling encounter.
- **Cast:** Trail Scout and Lantern Squire make a Night Patrol rematch; Road Courier variant carries clues.


### Dreamfold (Psychic)

```text
🌌 🌌 🌌 ✨ 🌌 🌌 🌌 🌌 🌌 ✨ ✨
✨ 🌌 🌌 🌌 🌌 🌌 ✨ ✨ 🌌 🌌 🌌
🌌 🟦 🌌 ✨ ✨ 🟦 🟦 🟦 ⚔️ 🌌 ✨
✨ 💎 🔒 🏛️ 🥊 🟦 🌌 ✨ 🟦 🌌 🌌
🌌 🟦 🌌 🌌 ✨ 🟦 🟦 🟦 🎮 🌌 ✨
🌌 🟦 🌌 🌌 🌌 🟦 🌌 ✨ ✨ 🌌 🌌
🌌 🟦 ↩️ 🏘️ 🟦 🟦 🌌 🌌 🌌 🌌 🌌
🌌 🟦 ✨ 🟦 🟦 🧩 🟦 🔁 🟦 🌌 🌌
🌌 🌌 🌌 🌌 🌌 🏙️ 💬 🟦 🟦 🏘️ 🌌
🌌 🌌 ✨ 🌌 🌌 🟦 🌌 🌌 📜 ✨ 🌌
🌌 🌌 🌌 🌌 🌌 🧑 ✨ 🌌 🌌 🌌 🌌
```

**Grid key:** 🟦 walkable; 🌌 / ✨ blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(3,3)`. 🔒 Spirit gate at `(3,2)`. ↩️ shortcut at `(6,2)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `PSY-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `PSY-C` | Main city | Dreamfold | `(8,5)` |
| 🏘️ `PSY-T` | Town 1 | Glasswake | `(6,3)` |
| 🏘️ `PSY-U` | Town 2 | Pillowcross | `(8,9)` |
| ⚔️ `PSY-COMB` | Cave/combat | Fractured Gallery | `(2,8)` |
| 🏛️ `PSY-D` | Dungeon | The Folded Observatory | `(3,3)` |
| 🎮 `PSY-M` | Leisure | Dream Tile Match | `(4,8)` |
| 📜 `PSY-Q` | Subquest | The Letter With No Address | `(9,8)` |
| 🔁 `PSY-R` | Replay trial | False Paths | `(7,7)` |
| 💎 `PSY-X` | Return discovery | Locked Memory Annex | `(3,1)` |
| 🧩 `PSY-P` | puzzle | Teach Echo | `(7,5)` |
| 💬 `PSY-N` | local | Suggested local dialogue | `(8,6)` |
| 🥊 `PSY-V` | challenger | Suggested optional challenger | `(3,4)` |

- **First visit:** Some doors share a shape but link to different halls. Use Echo at a marked node to preview its true partner. A fixed return arch never changes. Teach **Echo** here: Reveal linked destinations and hidden routes at marked anchors.
- **Return route:** Learn **Spirit** in Hollow March. Ask the caretaker’s echo to turn the annex key and fix one shortcut back to Glasswake.
- **Subquest:** Use the letter's physical clues to match a resident, then show what changes after they remember; no random guessing required.
- **Leisure / replay:** Mark pairs on a board that the player can relaunch freely. False Paths generates new door pairings from a small validated set. Reward focus: Rare focus gear or Psychic evolution crafting material.
- **Cast:** The Veteran Duelist appears as a memory mentor, with a Road Courier variant as the letter keeper.


### Hollow March (Undead)

```text
🪦 🪦 🪦 🪦 🪨 🪨 🪦 🪦 🪦 🪦 🪦
🪦 🏛️ 🟫 🟫 🟫 🟫 🪦 🪦 🪨 🪦 🪦
🪦 🟫 🪦 🪦 🪦 🟫 🪦 🪦 🪦 🟫 🪦
🪦 🟫 🪨 📜 🪦 🟫 🥊 🏘️ 🔒 💎 🪦
🪦 🟫 🪦 🟫 🪦 🟫 🪨 🪦 🪦 🟫 🪦
🪦 🟫 🪨 🟫 🪦 🟫 🪦 🪦 🪦 🟫 🪦
🪨 🎮 🟫 🔁 🟫 🟫 🟫 🏘️ ↩️ 🟫 🪦
🪦 🪦 🪦 🪨 🪦 🧩 🪦 🟫 🪦 🟫 🪨
🪨 🪦 ⚔️ 🟫 💬 🏙️ 🟫 🟫 🪦 🪦 🪦
🪦 🪦 🪦 🪨 🪨 🟫 🪦 🪦 🪦 🪦 🪨
🪨 🪨 🪦 🪦 🪦 🧑 🪦 🪨 🪦 🪦 🪦
```

**Grid key:** 🟫 walkable; 🪦 / 🪨 blocked. 🧑 spawn and south return exit at `(10,5)`; 🏛️ dungeon door at `(1,1)`. 🔒 Echo gate at `(3,8)`. ↩️ shortcut at `(6,8)` opens from the cache side.

| Pin | Role | Name | Grid (r,c) |
|---|---|---|---|
| 🚪 `UND-G` | Region entry | Road or regional gate | `(10,5)` |
| 🏙️ `UND-C` | Main city | Hollow March | `(8,5)` |
| 🏘️ `UND-T` | Town 1 | Bellrest | `(6,7)` |
| 🏘️ `UND-U` | Town 2 | Lantern Barrow | `(3,7)` |
| ⚔️ `UND-COMB` | Cave/combat | March of Mounds | `(8,2)` |
| 🏛️ `UND-D` | Dungeon | Crypt of the Last Watch | `(1,1)` |
| 🎮 `UND-M` | Leisure | Grave Bell Ensemble | `(6,1)` |
| 📜 `UND-Q` | Subquest | The Watch That Never Ended | `(3,3)` |
| 🔁 `UND-R` | Replay trial | Chimes of the Watch | `(6,3)` |
| 💎 `UND-X` | Return discovery | Names Beneath the Bell | `(3,9)` |
| 🧩 `UND-P` | puzzle | Teach Spirit | `(7,5)` |
| 💬 `UND-N` | local | Suggested local dialogue | `(8,4)` |
| 🥊 `UND-V` | challenger | Suggested optional challenger | `(3,6)` |

- **First visit:** Map out which spirits respond to each bell. Spirit lets Bob interact with their markers and open paired stair gates; inscriptions stay readable without audio. Teach **Spirit** here: Speak to marked echoes and open spirit mechanisms.
- **Return route:** Learn **Echo** in Dreamfold. Recover the missing section of the watch list by tracing two true names. Clear an ossuary stair to Bellrest.
- **Subquest:** Find who the Last Watch was waiting for. Deliver their message, then help the watch stand down on their own terms.
- **Leisure / replay:** Play short call-and-response bell patterns with a visual beat guide. Only the optional ranked replay uses a timer; practice teaches each phrase. Reward focus: Rare ward gear or Undead evolution crafting material.
- **Cast:** Hill Shepherd as a caretaker variant, Lantern Squire as a bellkeeper, the Ferryman as an elder guide at the crossing.
