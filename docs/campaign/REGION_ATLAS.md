# Adventure region atlas

**Status: first-pass design maps.** This is a build reference, not shipped terrain or a rewrite of the [storyboard](../STORYBOARD.md). Twelve elemental regions plus Sanctuary. The Wildlands connects the hub and existing core roads; it is not a fourteenth elemental region. The established Land IDs/names and four core temple names are kept. Other location names, traversal skills, drops, and town placements are proposals; the current story order, rival gates, and Knight trials stay intact.

[Machine-readable node and route list](region-layouts.json) · [World links](#cross-region-return-routes) · [First playable maps](#first-playable-maps)

## Map grammar

Map IDs stay stable through art, collision, scene authoring, saves, quests, and test cases. A line is a traversable connection, not distance, compass direction, or elevation. Parallel lines branch where IDs repeat. A `T`/ `U` town can be a small stop: rest point, a local, and a clue. Each map provides two towns in this pass; the spec permits one to three.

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
🚪 SAN-G ─ 🏙️ SAN-C ─ 🏘️ SAN-T ─ ⚔️ SAN-COMB ─ 🏛️ SAN-D
🏙️ SAN-C ─ 🎮 SAN-M
🏙️ SAN-C ─ 📜 SAN-Q ─ 🏘️ SAN-T
🏙️ SAN-C ─ 🏘️ SAN-U ─ 🏘️ SAN-T
⚔️ SAN-COMB ─ 🔁 SAN-R
🏘️ SAN-U ─ 🔒 Gust ─ 💎 SAN-X  ↩ 🏙️ SAN-C
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `SAN-G` | Region entry | Old South Road / Sanctuary gate |
| 🏙️ `SAN-C` | Main city | Sanctuary City |
| 🏘️ `SAN-T` | Town 1 | South Gate Camp |
| 🏘️ `SAN-U` | Town 2 | Caravan Yard |
| ⚔️ `SAN-COMB` | Cave/combat | Old South Road practice ring |
| 🏛️ `SAN-D` | Dungeon | Arena Undercroft (optional training vault) |
| 🎮 `SAN-M` | Leisure | Shield Toss at the Fair |
| 📜 `SAN-Q` | Subquest | Lights Along the Road |
| 🔁 `SAN-R` | Replay trial | Gatekeeper Relay |
| 💎 `SAN-X` | Return discovery | Watchwall Lookout |

- **First visit:** Use the plaza map to follow the bell posts. Open the side wicket from inside so the way back from the practice ring is shorter.
- **Return route:** Learn **Gust** in Zephyr Reach. Run a pennant line up the outer wall, then ride its lift to the lookout. Unlock the wall stair back to the plaza.
- **Subquest:** Relight three route lanterns. Choose the final lantern's post to mark the path you use most; the Scout Lodge updates its sign.
- **Leisure / replay:** Toss the shield at three moving targets. The practice ring relay repeats with new bell orders; its rewards are supplies, not elemental Sigils. Reward focus: Field supply bundle or a choice of common practice gear.
- **Cast:** Road Courier gives directions; Veteran Duelist coaches. A patrol can host practice without replacing the foil’s first Siege.


### Emberfall (Fire)

```text
🚪 FIR-G ─ 🏙️ FIR-C ─ 🏘️ FIR-T ─ ⚔️ FIR-COMB ─ 🏛️ FIR-D
🏙️ FIR-C ─ 🏘️ FIR-U ─ 📜 FIR-Q
🏙️ FIR-C ─ 🎮 FIR-M
🏘️ FIR-T ─ 🔁 FIR-R
⚔️ FIR-COMB ─ 🔒 Current ─ 💎 FIR-X  ↩ 🏙️ FIR-C
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `FIR-G` | Region entry | Road or regional gate |
| 🏙️ `FIR-C` | Main city | Emberfall |
| 🏘️ `FIR-T` | Town 1 | Ashgrove |
| 🏘️ `FIR-U` | Town 2 | Cinderrest |
| ⚔️ `FIR-COMB` | Cave/combat | Cinder Maw rehearsal yard |
| 🏛️ `FIR-D` | Dungeon | Cinder Temple |
| 🎮 `FIR-M` | Leisure | Ember Forge: Temper Timing |
| 📜 `FIR-Q` | Subquest | Ore for Two Fires |
| 🔁 `FIR-R` | Replay trial | Pressure Shift |
| 💎 `FIR-X` | Return discovery | Lower Smelter |

- **First visit:** Read pulsing steam vents, then use Heat to open one of two channels. The upstream gate diverts heat away from a public walkway; the walkway is safe when the lamp turns blue. Teach **Heat** here: Open thermal latches and redirect marked steam vents.
- **Return route:** Learn **Current** in Tideglass. Turn the dry cooling wheel and cross the lower smelter. Lower a lift back into Emberfall.
- **Subquest:** Trace Ashgrove's missing ore shipment; return it to the forge or reopen the village kiln first. Both routes restore the public path.
- **Leisure / replay:** Match the forge bell and release before the metal goes white. On Pressure Shift replays, vents switch sequence; yield is for readable routing, not mashing. Reward focus: Rare forge gear or Fire evolution crafting material.
- **Cast:** Forge Squire in the yard; Hill Shepherd at Cinderrest; a Road Courier variant carries the ore lead.


### Frostveil (Ice)

```text
🚪 ICE-G ─ 🏘️ ICE-T ─ 🏙️ ICE-C
🏙️ ICE-C ─ 🎮 ICE-M
🏘️ ICE-T ─ 📜 ICE-Q ─ 🏘️ ICE-U
🏘️ ICE-U ─ ⚔️ ICE-COMB ─ 🏛️ ICE-D
⚔️ ICE-COMB ─ 🔁 ICE-R
🏙️ ICE-C ─ 🏘️ ICE-U
🏘️ ICE-U ─ 🔒 Heat ─ 💎 ICE-X  ↩ 🏙️ ICE-C
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `ICE-G` | Region entry | Road or regional gate |
| 🏙️ `ICE-C` | Main city | Frostveil |
| 🏘️ `ICE-T` | Town 1 | Pinecrest |
| 🏘️ `ICE-U` | Town 2 | Frostpine |
| ⚔️ `ICE-COMB` | Cave/combat | Frozen Gullet side caverns |
| 🏛️ `ICE-D` | Dungeon | Glacier Temple |
| 🎮 `ICE-M` | Leisure | Sled Slalom |
| 📜 `ICE-Q` | Subquest | A Lantern for Pinecrest |
| 🔁 `ICE-R` | Replay trial | Whiteout Circuit |
| 💎 `ICE-X` | Return discovery | Sealed Freight Depot |

- **First visit:** Follow snow flags before accepting a slide. Frost makes marked meltwater into temporary walkways; warm reset alcoves let you retry without losing progress. Teach **Frost** here: Freeze marked shallow water and hold cooling pistons in place.
- **Return route:** Learn **Heat** in Emberfall. Thaw the depot latch; use Frost to hold the opposite piston. Shovel out the town-side service door.
- **Subquest:** Extend the existing Pinecrest lantern job with a route that discovers a safe lookout. Keep the quest’s current completion state.
- **Leisure / replay:** Sled gates score for control, not just speed. Whiteout Circuit changes the safe ice pattern and displays it before the attempt. Reward focus: Rare cold-weather gear or Ice evolution crafting material.
- **Cast:** Hill Shepherd gives weather hints; the older Veteran Duelist waits at the trail shelter.


### Zephyr Reach (Wind)

```text
🚪 WIND-G ─ 🏙️ WIND-C ─ 🏘️ WIND-T ─ 🏛️ WIND-D
🏘️ WIND-T ─ 🎮 WIND-M
🏘️ WIND-T ─ 🏘️ WIND-U ─ ⚔️ WIND-COMB
🏘️ WIND-U ─ 📜 WIND-Q
⚔️ WIND-COMB ─ 🔁 WIND-R
⚔️ WIND-COMB ─ 🔒 Root ─ 💎 WIND-X  ↩ 🏘️ WIND-T
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `WIND-G` | Region entry | Road or regional gate |
| 🏙️ `WIND-C` | Main city | Zephyr Reach |
| 🏘️ `WIND-T` | Town 1 | Windrow |
| 🏘️ `WIND-U` | Town 2 | Galemoor |
| ⚔️ `WIND-COMB` | Cave/combat | Whisper Hollow scout course |
| 🏛️ `WIND-D` | Dungeon | Skyspire Temple |
| 🎮 `WIND-M` | Leisure | Kite Slalom |
| 📜 `WIND-Q` | Subquest | The Missing Wind Sock |
| 🔁 `WIND-R` | Replay trial | Three Updrafts |
| 💎 `WIND-X` | Return discovery | Lower Eyrie |

- **First visit:** Read wind socks, then use Gust on marked sails to change direction. A low suspended bridge teaches the action before the drop into Skyspire. Teach **Gust** here: Drive marked sails, rotors, and light cargo lifts.
- **Return route:** Learn **Root** in Rootwild. Grow an anchor at the empty ledge to steady a hanging bridge. Unroll an Eyrie rope back to town.
- **Subquest:** Find who moved the wind sock. Put it above the hidden downdraft to protect the town’s gliders.
- **Leisure / replay:** Steer a kite through rings or take the untimed practice lane. Three Updrafts changes wind direction and awards a trackable rare encounter lead. Reward focus: Rare glide gear or a regional rare Wind Siegeling encounter.
- **Cast:** Gale Squire races kites; Trail Scout and Lantern Squire can reappear together as a Night Patrol challenge.


### Rootwild (Earth)

```text
🚪 EAR-G ─ 🏘️ EAR-T ─ 🏙️ EAR-C ─ 🏘️ EAR-U
🏙️ EAR-C ─ 🎮 EAR-M
🏘️ EAR-T ─ 📜 EAR-Q
🏘️ EAR-U ─ ⚔️ EAR-COMB ─ 🏛️ EAR-D
⚔️ EAR-COMB ─ 🔁 EAR-R
🏘️ EAR-T ─ 🔒 Gust ─ 💎 EAR-X  ↩ 🏘️ EAR-U
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `EAR-G` | Region entry | Road or regional gate |
| 🏙️ `EAR-C` | Main city | Rootwild |
| 🏘️ `EAR-T` | Town 1 | Mossbank |
| 🏘️ `EAR-U` | Town 2 | Fernhollow |
| ⚔️ `EAR-COMB` | Cave/combat | Mossroot Cavern |
| 🏛️ `EAR-D` | Dungeon | Rootheart Temple |
| 🎮 `EAR-M` | Leisure | Root Garden |
| 📜 `EAR-Q` | Subquest | Which Grove Gets Water? |
| 🔁 `EAR-R` | Replay trial | Burrow Routes |
| 💎 `EAR-X` | Return discovery | High Canopy Orchard |

- **First visit:** Grow roots from clearly marked beds to carry pressure across gaps. At a fork choose whether to raise the walkable trail or the sluice ramp, then open their connecting path. Teach **Root** here: Grow climbable roots and anchors at marked soil.
- **Return route:** Learn **Gust** in Zephyr Reach. Lift orchard baskets to pull down the canopy stairs. Open a path through the tree crown back to Mossbank.
- **Subquest:** Trace a blocked irrigation line, then pick which dry grove gets water first. Neither choice locks a route or reward permanently.
- **Leisure / replay:** Arrange roots to irrigate three plants. Burrow Routes changes which gates and enemies are active but keeps the entrance and return marker fixed. Reward focus: Rare guard gear or Earth evolution crafting material.
- **Cast:** Orchard Keeper tends the garden; Road Courier and Hill Shepherd cover the two hamlets.


### Tideglass (Water)

```text
🚪 WAT-G ─ 🏙️ WAT-C ─ 🏘️ WAT-T ─ ⚔️ WAT-COMB
🏙️ WAT-C ─ 🎮 WAT-M
🏘️ WAT-T ─ 📜 WAT-Q ─ 🏘️ WAT-U
🏘️ WAT-U ─ 🏛️ WAT-D
⚔️ WAT-COMB ─ 🔁 WAT-R
🏙️ WAT-C ─ 🏘️ WAT-U
🏘️ WAT-T ─ 🔒 Frost ─ 💎 WAT-X  ↩ 🏘️ WAT-U
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `WAT-G` | Region entry | Road or regional gate |
| 🏙️ `WAT-C` | Main city | Tideglass |
| 🏘️ `WAT-T` | Town 1 | Shellquay |
| 🏘️ `WAT-U` | Town 2 | Brinewatch |
| ⚔️ `WAT-COMB` | Cave/combat | Drowned Grotto |
| 🏛️ `WAT-D` | Dungeon | Conch Vault |
| 🎮 `WAT-M` | Leisure | Tide Fishing |
| 📜 `WAT-Q` | Subquest | Bells Beneath the Bay |
| 🔁 `WAT-R` | Replay trial | Salvage Window |
| 💎 `WAT-X` | Return discovery | Mirror Bay Isle |

- **First visit:** Switch the local tide at a marked sluice. Cross at low tide, then raise the water to float to a second dock. A return bell resets without using real time. Teach **Current** here: Power water wheels and move floats in marked channels.
- **Return route:** Learn **Frost** in Frostveil. Freeze the shallow channel to the island you saw from the first dock. Lower a ferry plank back to Shellquay.
- **Subquest:** Recover a bell from the rescue marker and ring it at Brinewatch so the town reopens its ferry.
- **Leisure / replay:** Fishing has a tension rhythm. In Salvage Window, choose the low- or high-tide cache and fight or navigate out; the other route returns next attempt. Reward focus: Rare salvage gear or a rare tidal Siegeling encounter.
- **Cast:** Ferry Captain and Retired Ferryman appear together as the Ferrykeepers; Hill Shepherd adapts as a saltmarsh tender.


### Stormspire (Electric)

```text
🚪 ELE-G ─ 🏙️ ELE-C ─ 🏘️ ELE-T ─ ⚔️ ELE-COMB
🏙️ ELE-C ─ 🎮 ELE-M
🏙️ ELE-C ─ 📜 ELE-Q ─ 🏘️ ELE-U
🏘️ ELE-U ─ 🏛️ ELE-D
⚔️ ELE-COMB ─ 🔁 ELE-R
🏘️ ELE-T ─ 🏘️ ELE-U
🏛️ ELE-D ─ 🔒 Magnet ─ 💎 ELE-X  ↩ 🏙️ ELE-C
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `ELE-G` | Region entry | Road or regional gate |
| 🏙️ `ELE-C` | Main city | Stormspire |
| 🏘️ `ELE-T` | Town 1 | Copperbreak |
| 🏘️ `ELE-U` | Town 2 | Rainpost |
| ⚔️ `ELE-COMB` | Cave/combat | Arc Drain |
| 🏛️ `ELE-D` | Dungeon | Thunder Relay Tower |
| 🎮 `ELE-M` | Leisure | Storm Stack |
| 📜 `ELE-Q` | Subquest | Ground the Beacon |
| 🔁 `ELE-R` | Replay trial | Rolling Blackout |
| 💎 `ELE-X` | Return discovery | Highline Observatory |

- **First visit:** Turn junctions so a low-voltage pulse lights the safe path before bridging the gap. Telegraph active tiles by pattern and sound as well as color. Teach **Charge** here: Send a pulse through a marked circuit to start a device.
- **Return route:** Learn **Magnet** in Ironhold. Pull a conductor across an insulated break. Power the observatory lift and restore its direct ride back.
- **Subquest:** Ask residents which signal they lost, then restore the beacon’s town and rescue channels from separate paths.
- **Leisure / replay:** Stack contacts for a streak, with a slow mode. Rolling Blackout rearranges a small network to earn crafting marks once per completed run. Reward focus: Rare charge gear or Electric evolution crafting material.
- **Cast:** Lantern Squire works the night shift; Forge Squire variant repairs a junction; Night Patrol can challenge near Rainpost.


### Ironhold (Metal)

```text
🚪 MET-G ─ 🏘️ MET-T ─ 🏙️ MET-C ─ 🏘️ MET-U
🏙️ MET-C ─ 🎮 MET-M
🏘️ MET-T ─ 📜 MET-Q
🏘️ MET-U ─ ⚔️ MET-COMB ─ 🏛️ MET-D
⚔️ MET-COMB ─ 🔁 MET-R
⚔️ MET-COMB ─ 🔒 Charge ─ 💎 MET-X  ↩ 🏙️ MET-C
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `MET-G` | Region entry | Road or regional gate |
| 🏙️ `MET-C` | Main city | Ironhold |
| 🏘️ `MET-T` | Town 1 | Rivet Row |
| 🏘️ `MET-U` | Town 2 | Slagbank |
| ⚔️ `MET-COMB` | Cave/combat | Loose Rail Mine |
| 🏛️ `MET-D` | Dungeon | Iron Foundry Depths |
| 🎮 `MET-M` | Leisure | Rail Cart Sort |
| 📜 `MET-Q` | Subquest | The Lost Shift Ledger |
| 🔁 `MET-R` | Replay trial | Shift Change |
| 💎 `MET-X` | Return discovery | Counterweight Vault |

- **First visit:** Pull or push marked rail blocks onto paired plates. A visible weight scale shows the result before the player commits; reset levers return carts to stations. Teach **Magnet** here: Move tagged iron blocks, rails, and counterweights.
- **Return route:** Learn **Charge** in Stormspire. Power the dead winch, then drag the balance block. Open the maintenance cage straight back to town.
- **Subquest:** Find why a crew was logged in the wrong shaft, then send the correct route to Slagbank so workers unlock a storehouse.
- **Leisure / replay:** Sort mine carts by destination before they arrive at a crossing. Shift Change uses a new switch order, not a new permanent layout. Reward focus: Rare foundry gear or Metal evolution crafting material.
- **Cast:** Forge Squire is an apprentice; the retired Ferryman silhouette can be an older rail foreman variant later.


### Venomfen (Poison)

```text
🚪 POI-G ─ 🏙️ POI-C ─ 🏘️ POI-T ─ 📜 POI-Q
🏙️ POI-C ─ 🎮 POI-M
🏘️ POI-T ─ 🏘️ POI-U ─ ⚔️ POI-COMB ─ 🏛️ POI-D
⚔️ POI-COMB ─ 🔁 POI-R
🏘️ POI-U ─ 📜 POI-Q
🏘️ POI-U ─ 🔒 Gust ─ 💎 POI-X  ↩ 🏘️ POI-T
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `POI-G` | Region entry | Road or regional gate |
| 🏙️ `POI-C` | Main city | Venomfen |
| 🏘️ `POI-T` | Town 1 | Sporecross |
| 🏘️ `POI-U` | Town 2 | Reedwick |
| ⚔️ `POI-COMB` | Cave/combat | Sourmire Warrens |
| 🏛️ `POI-D` | Dungeon | Glassroot Conservatory |
| 🎮 `POI-M` | Leisure | Apothecary Blend |
| 📜 `POI-Q` | Subquest | The Missing Dose |
| 🔁 `POI-R` | Replay trial | Bloom Watch |
| 💎 `POI-X` | Return discovery | High Reed Nursery |

- **First visit:** Use vents and a Filter action to cross tagged spore lanes. Safe islands remain visible, and refills reset at each breathe point rather than consuming an inventory item. Teach **Filter** here: Clear marked mist pockets or recover safe passage through them.
- **Return route:** Learn **Gust** in Zephyr Reach. Turn the bellows uphill to clear the reed nursery. Drop a dry footbridge to Sporecross.
- **Subquest:** Follow colored trail knots to locate a traveler’s missing remedy, then choose delivery by skiff or by the newly cleared footpath.
- **Leisure / replay:** Deduce a requested scent blend from three hints. Bloom Watch rotates spore lanes and tracks where a rare fen Siegeling has been seen. Reward focus: Rare antidote gear or a rare fen Siegeling encounter.
- **Cast:** Orchard Keeper variant as herblore mentor; Trail Scout flags the safe lanes.


### Dawnhaven (Light)

```text
🚪 LIT-G ─ 🏙️ LIT-C ─ 🏘️ LIT-T ─ 🏛️ LIT-D
🏙️ LIT-C ─ 🎮 LIT-M
🏘️ LIT-T ─ 🏘️ LIT-U ─ 📜 LIT-Q
🏘️ LIT-U ─ ⚔️ LIT-COMB ─ 🔁 LIT-R
🏛️ LIT-D ─ 🔒 Veil ─ 💎 LIT-X  ↩ 🏙️ LIT-C
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `LIT-G` | Region entry | Road or regional gate |
| 🏙️ `LIT-C` | Main city | Dawnhaven |
| 🏘️ `LIT-T` | Town 1 | Sunstep |
| 🏘️ `LIT-U` | Town 2 | Bell Terrace |
| ⚔️ `LIT-COMB` | Cave/combat | Gleam Quarry |
| 🏛️ `LIT-D` | Dungeon | Temple of the First Lantern |
| 🎮 `LIT-M` | Leisure | Prism Mosaics |
| 📜 `LIT-Q` | Subquest | A Light Through the Window |
| 🔁 `LIT-R` | Replay trial | First Light Circuit |
| 💎 `LIT-X` | Return discovery | Moonless Cloister |

- **First visit:** Walk a beam along marked receivers to create temporary light bridges. Use shapes and lit outlines to identify destinations independent of hue. Teach **Prism** here: Redirect marked light beams to power receivers and reveal paths.
- **Return route:** Learn **Veil** in Gloamwood. Cross the unlit portion of the cloister, then light its hidden receiver. Unbolt the stair to the city.
- **Subquest:** Repair a prism window and point its light toward the infirmary so the pilgrim can reopen it.
- **Leisure / replay:** Solve postcard-size prism mosaics without a timer. First Light Circuit rearranges receiver order and scores moves over speed. Reward focus: Rare healing gear or Light evolution crafting material.
- **Cast:** Veteran Duelist oversees the circuit; Orchard Keeper variant runs the infirmary garden.


### Gloamwood (Shadow)

```text
🚪 SHA-G ─ 🏘️ SHA-U ─ 🏙️ SHA-C ─ 🏘️ SHA-T
🏙️ SHA-C ─ 🎮 SHA-M
🏘️ SHA-T ─ ⚔️ SHA-COMB ─ 🏛️ SHA-D
⚔️ SHA-COMB ─ 🔁 SHA-R
🏘️ SHA-U ─ 📜 SHA-Q
📜 SHA-Q ─ 🏘️ SHA-T
🏛️ SHA-D ─ 🔒 Prism ─ 💎 SHA-X  ↩ 🏘️ SHA-U
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `SHA-G` | Region entry | Road or regional gate |
| 🏙️ `SHA-C` | Main city | Gloamwood |
| 🏘️ `SHA-T` | Town 1 | Wickshade |
| 🏘️ `SHA-U` | Town 2 | Nightmarket |
| ⚔️ `SHA-COMB` | Cave/combat | Veilbreak Woods |
| 🏛️ `SHA-D` | Dungeon | The Unlit Archive |
| 🎮 `SHA-M` | Leisure | Lantern Hide and Seek |
| 📜 `SHA-Q` | Subquest | Three Familiar Shadows |
| 🔁 `SHA-R` | Replay trial | Moving Cover |
| 💎 `SHA-X` | Return discovery | Sunshaft Archives |

- **First visit:** Switch between shade and lit paths with clearly outlined safe pools. Veil bridges marked shadow seams; leaving cover returns Bob to the last safe pool. Teach **Veil** here: Cross marked shadow seams and interact with sheltered switches.
- **Return route:** Learn **Prism** in Dawnhaven. Angle a beam to read a buried map by its shadow. Open the archive’s return hatch back into Nightmarket.
- **Subquest:** Use silhouette clues to reunite three wandering lantern carriers without confusing their overlapping routes.
- **Leisure / replay:** Find hidden siblings by pattern and sound in an untimed practice mode. Moving Cover rotates lantern routes and rewards an encounter lead. Reward focus: Rare stealth gear or a rare nocturnal Siegeling encounter.
- **Cast:** Trail Scout and Lantern Squire make a Night Patrol rematch; Road Courier variant carries clues.


### Dreamfold (Psychic)

```text
🚪 PSY-G ─ 🏙️ PSY-C ─ 🏘️ PSY-T ─ ⚔️ PSY-COMB ─ 🏛️ PSY-D
🏙️ PSY-C ─ 🎮 PSY-M
🏙️ PSY-C ─ 🏘️ PSY-U ─ 📜 PSY-Q
🏘️ PSY-U ─ ⚔️ PSY-COMB
⚔️ PSY-COMB ─ 🔁 PSY-R
🏛️ PSY-D ─ 🔒 Spirit ─ 💎 PSY-X  ↩ 🏘️ PSY-T
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `PSY-G` | Region entry | Road or regional gate |
| 🏙️ `PSY-C` | Main city | Dreamfold |
| 🏘️ `PSY-T` | Town 1 | Glasswake |
| 🏘️ `PSY-U` | Town 2 | Pillowcross |
| ⚔️ `PSY-COMB` | Cave/combat | Fractured Gallery |
| 🏛️ `PSY-D` | Dungeon | The Folded Observatory |
| 🎮 `PSY-M` | Leisure | Dream Tile Match |
| 📜 `PSY-Q` | Subquest | The Letter With No Address |
| 🔁 `PSY-R` | Replay trial | False Paths |
| 💎 `PSY-X` | Return discovery | Locked Memory Annex |

- **First visit:** Some doors share a shape but link to different halls. Use Echo at a marked node to preview its true partner. A fixed return arch never changes. Teach **Echo** here: Reveal linked destinations and hidden routes at marked anchors.
- **Return route:** Learn **Spirit** in Hollow March. Ask the caretaker’s echo to turn the annex key and fix one shortcut back to Glasswake.
- **Subquest:** Use the letter's physical clues to match a resident, then show what changes after they remember; no random guessing required.
- **Leisure / replay:** Mark pairs on a board that the player can relaunch freely. False Paths generates new door pairings from a small validated set. Reward focus: Rare focus gear or Psychic evolution crafting material.
- **Cast:** The Veteran Duelist appears as a memory mentor, with a Road Courier variant as the letter keeper.


### Hollow March (Undead)

```text
🚪 UND-G ─ 🏘️ UND-T ─ 🏙️ UND-C ─ 🏘️ UND-U
🏙️ UND-C ─ 🎮 UND-M
🏘️ UND-T ─ 📜 UND-Q
🏘️ UND-U ─ ⚔️ UND-COMB ─ 🏛️ UND-D
⚔️ UND-COMB ─ 🔁 UND-R
🏘️ UND-U ─ 🔒 Echo ─ 💎 UND-X  ↩ 🏘️ UND-T
```

| Pin | Role | Name |
|---|---|---|
| 🚪 `UND-G` | Region entry | Road or regional gate |
| 🏙️ `UND-C` | Main city | Hollow March |
| 🏘️ `UND-T` | Town 1 | Bellrest |
| 🏘️ `UND-U` | Town 2 | Lantern Barrow |
| ⚔️ `UND-COMB` | Cave/combat | March of Mounds |
| 🏛️ `UND-D` | Dungeon | Crypt of the Last Watch |
| 🎮 `UND-M` | Leisure | Grave Bell Ensemble |
| 📜 `UND-Q` | Subquest | The Watch That Never Ended |
| 🔁 `UND-R` | Replay trial | Chimes of the Watch |
| 💎 `UND-X` | Return discovery | Names Beneath the Bell |

- **First visit:** Map out which spirits respond to each bell. Spirit lets Bob interact with their markers and open paired stair gates; inscriptions stay readable without audio. Teach **Spirit** here: Speak to marked echoes and open spirit mechanisms.
- **Return route:** Learn **Echo** in Dreamfold. Recover the missing section of the watch list by tracing two true names. Clear an ossuary stair to Bellrest.
- **Subquest:** Find who the Last Watch was waiting for. Deliver their message, then help the watch stand down on their own terms.
- **Leisure / replay:** Play short call-and-response bell patterns with a visual beat guide. Only the optional ranked replay uses a timer; practice teaches each phrase. Reward focus: Rare ward gear or Undead evolution crafting material.
- **Cast:** Hill Shepherd as a caretaker variant, Lantern Squire as a bellkeeper, the Ferryman as an elder guide at the crossing.
