# Outer Knight paper popout regions

**Art direction and build reference.** Second set after the [four core regions](CORE_REGION_PAPER_POPOUT.md), in existing Outer trial order: Water, Metal, Electric, Poison. Same physical book size, southern camera, folded cardstock, cream edge trim and landmark readability. Use the [emoji atlas](REGION_ATLAS.md) and [machine-readable tile definitions](region-layouts.json) for exact footpaths and coordinates. All images are visual reference plates, not a terrain texture or collision source. No changes to the Outer Knight affiliations, onboarding, trial combat mode, or story gates.

[Continue to the four Elder Knight region plates](ELDER_REGION_PAPER_POPOUT.md).

Each world has separate arrival, hub city, two villages, a dungeon entrance, cave/combat entry, mini-game, subquest, replay trial and optional return route. Build from **base terrain → walkable roads → thin raised layers → landmark massing → gates and movement props → small dressing**. Keep roads wide enough to read through foreground silhouettes, and avoid putting mist, tall rigging or effects over the travel lane. Animated folds should have a ready pose for reduced-motion mode.

## Tideglass (Water)

![Full Tideglass paper-popout concept](paper-popout/tideglass.png)

**Outer Knight content ID:** `trainer04` (unchanged).

**Palette:** Sea-glass teal, Delft blue, pale limestone, coral flags and salt-white cut edges.

**Paper layers:** Printed shore paths → layered tide sheets → folded harbor houses and wharf piles → conch-rib vault, buoy flags and curled foam.

**Route, puzzle, and gate states:** A local wheel changes between two discrete tide states. Raised floats and stranded dock posts preview the other state; a return bell can always recover the spawn-side crossing. The separate Frost gate is the pale shallow channel east of Shellquay. From Mirror Bay Isle, unfold the ferry plank toward Brinewatch and save its open state.

**Side quest:** Recover a bell from the rescue marker and ring it at Brinewatch so the town reopens its ferry.

**Leisure and replay:** Fishing has a tension rhythm. In Salvage Window, choose the low- or high-tide cache and fight or navigate out; the other route returns next attempt. Reward focus: Rare salvage gear or a rare tidal Siegeling encounter. Keep unique evolution items and story Sigils separate.

**NPCs:** Ferry Captain and Retired Ferryman appear together as the Ferrykeepers; Hill Shepherd adapts as a saltmarsh tender.

**Reusable paper props:** Conch-rib arch, dual-height wharf, hinge sluice, double-face tide marker, frost sheets and fold-down ferry plank.

| Pin | Row, column | Feature |
|---|---|---|
| 🏘️ `WAT-T` | (3, 7) | Shellquay |
| 🏘️ `WAT-U` | (6, 7) | Brinewatch |
| 🚪 `WAT-G` | (10, 5) | Road or regional gate |
| 💎 `WAT-X` | (3, 9) | Mirror Bay Isle |
| 🏙️ `WAT-C` | (8, 5) | Tideglass |
| ⚔️ `WAT-COMB` | (2, 1) | Drowned Grotto |
| 🏛️ `WAT-D` | (2, 5) | Conch Vault |
| 🎮 `WAT-M` | (5, 1) | Tide Fishing |
| 📜 `WAT-Q` | (8, 2) | Bells Beneath the Bay |
| 🔁 `WAT-R` | (5, 3) | Salvage Window |
| 🧩 `WAT-P` | (7, 5) | Teach Current |
| 💬 `WAT-N` | (8, 4) | Suggested local dialogue |
| 🥊 `WAT-V` | (3, 6) | Suggested optional challenger |
| 🔒 `WAT-K` | (3, 8) | Frost gate |
| ↩️ `WAT-S` | (6, 8) | Saved shortcut from WAT-X |

**Build check:** Verify the Drowned Grotto, fishing quay and both towns remain discoverable. Run Salvage Window at both tides; changing tide must not duplicate a payout or strand Bob.

## Ironhold (Metal)

![Full Ironhold paper-popout concept](paper-popout/ironhold.png)

**Outer Knight content ID:** `trainer23` (unchanged).

**Palette:** Oxidized sage, gunmetal cardstock, copper patina accents and warm amber windows.

**Paper layers:** Printed rail texture next to pale pedestrian strips → riveted terraces → folded foundry walls and two small mill towns → cutout gears, hanging weights and mine flags.

**Route, puzzle, and gate states:** Teach Magnet with a visibly tagged rail block and a reset handle. At the west vault, Charge powers the dead winch; the metal block shifts once the circuit lights. There is a separate maintenance cage that opens from the vault and remains available back to Ironhold.

**Side quest:** Find why a crew was logged in the wrong shaft, then send the correct route to Slagbank so workers unlock a storehouse.

**Leisure and replay:** Sort mine carts by destination before they arrive at a crossing. Shift Change uses a new switch order, not a new permanent layout. Reward focus: Rare foundry gear or Metal evolution crafting material. Keep unique evolution items and story Sigils separate.

**NPCs:** Forge Squire is an apprentice; the retired Ferryman silhouette can be an older rail foreman variant later.

**Reusable paper props:** Worker roof, folded steel rails, tagged rail block, paired pressure plates, riveted lift cage.

| Pin | Row, column | Feature |
|---|---|---|
| ⚔️ `MET-COMB` | (3, 3) | Loose Rail Mine |
| 🏙️ `MET-C` | (6, 3) | Ironhold |
| 🚪 `MET-G` | (10, 5) | Road or regional gate |
| 💎 `MET-X` | (3, 1) | Counterweight Vault |
| 🏘️ `MET-T` | (8, 5) | Rivet Row |
| 🏘️ `MET-U` | (8, 8) | Slagbank |
| 🏛️ `MET-D` | (1, 5) | Iron Foundry Depths |
| 🎮 `MET-M` | (4, 9) | Rail Cart Sort |
| 📜 `MET-Q` | (6, 8) | The Lost Shift Ledger |
| 🔁 `MET-R` | (4, 7) | Shift Change |
| 🧩 `MET-P` | (7, 5) | Teach Magnet |
| 💬 `MET-N` | (8, 6) | Suggested local dialogue |
| 🥊 `MET-V` | (3, 4) | Suggested optional challenger |
| 🔒 `MET-K` | (3, 2) | Charge gate |
| ↩️ `MET-S` | (6, 2) | Saved shortcut from MET-X |

**Build check:** Check that moving a block does not permanently close the only route back. Rail Cart Sort and Shift Change use separate registrations; changing a replay layout never moves the vault or the mine door.

## Stormspire (Electric)

![Full Stormspire paper-popout concept](paper-popout/stormspire.png)

**Outer Knight content ID:** `trainer08` (unchanged).

**Palette:** Deep rain-blue, lavender cloud paper, pale stone and bright punched brass.

**Paper layers:** Printed safe paths over patterned circuit plates → stepped stone shelves → blue roof city and a tall relay tower → low folded rain clouds, brass masts and lightning tabs.

**Route, puzzle, and gate states:** Teach Charge with a visible low-voltage pulse and show energized tiles by their striped shape. Magnet bridges the broken conductor at the northeast gate. Only from Highline Observatory does Bob restore the direct lift down to Stormspire.

**Side quest:** Ask residents which signal they lost, then restore the beacon’s town and rescue channels from separate paths.

**Leisure and replay:** Stack contacts for a streak, with a slow mode. Rolling Blackout rearranges a small network to earn crafting marks once per completed run. Reward focus: Rare charge gear or Electric evolution crafting material. Keep unique evolution items and story Sigils separate.

**NPCs:** Lantern Squire works the night shift; Forge Squire variant repairs a junction; Night Patrol can challenge near Rainpost.

**Reusable paper props:** Directional junction, sliding brass conductor, three fold states for energized tile, vertical relay antenna, paper elevator.

| Pin | Row, column | Feature |
|---|---|---|
| 🏛️ `ELE-D` | (3, 7) | Thunder Relay Tower |
| 🏙️ `ELE-C` | (6, 7) | Stormspire |
| 🚪 `ELE-G` | (10, 5) | Road or regional gate |
| 💎 `ELE-X` | (3, 9) | Highline Observatory |
| 🏘️ `ELE-T` | (8, 5) | Copperbreak |
| 🏘️ `ELE-U` | (9, 2) | Rainpost |
| ⚔️ `ELE-COMB` | (1, 7) | Arc Drain |
| 🎮 `ELE-M` | (3, 2) | Storm Stack |
| 📜 `ELE-Q` | (5, 2) | Ground the Beacon |
| 🔁 `ELE-R` | (8, 3) | Rolling Blackout |
| 🧩 `ELE-P` | (7, 5) | Teach Charge |
| 💬 `ELE-N` | (8, 4) | Suggested local dialogue |
| 🥊 `ELE-V` | (3, 6) | Suggested optional challenger |
| 🔒 `ELE-K` | (3, 8) | Magnet gate |
| ↩️ `ELE-S` | (6, 8) | Saved shortcut from ELE-X |

**Build check:** Validate active tile cues with sound muted and in grayscale. Removing a junction blocker may unlock the northeast access, but the return lift must remain locked until it is restored at the observatory.

## Venomfen (Poison)

![Full Venomfen paper-popout concept](paper-popout/venomfen.png)

**Outer Knight content ID:** `trainer32` (unchanged).

**Palette:** Olive moss, jade water, bruised plum fungi and warm ivory boardwalks.

**Paper layers:** Printed safe boardwalks → thin swamp/tide sheets and root banks → stilt markets and translucent cardstock conservatory → separate reed clusters and semi-transparent curling mist only outside safe paths.

**Route, puzzle, and gate states:** Teach Filter with intermittent safe islands and a no-cost refill. Gust drives the bellows at Reedwick’s nursery gate; unfold a separate dry footbridge from the nursery down to Sporecross. The repeatable mist course may use different vent orders but the fixed boardwalk state does not reset.

**Side quest:** Follow colored trail knots to locate a traveler’s missing remedy, then choose delivery by skiff or by the newly cleared footpath.

**Leisure and replay:** Deduce a requested scent blend from three hints. Bloom Watch rotates spore lanes and tracks where a rare fen Siegeling has been seen. Reward focus: Rare antidote gear or a rare fen Siegeling encounter. Keep unique evolution items and story Sigils separate.

**NPCs:** Orchard Keeper variant as herblore mentor; Trail Scout flags the safe lanes.

**Reusable paper props:** Stilt house, folded reed cluster, glazed greenhouse arch, bellows with open/closed folds, double-face vent and dry footbridge.

| Pin | Row, column | Feature |
|---|---|---|
| 🏘️ `POI-U` | (3, 7) | Reedwick |
| 🏘️ `POI-T` | (6, 7) | Sporecross |
| 🚪 `POI-G` | (10, 5) | Road or regional gate |
| 💎 `POI-X` | (3, 9) | High Reed Nursery |
| 🏙️ `POI-C` | (8, 5) | Venomfen |
| ⚔️ `POI-COMB` | (7, 2) | Sourmire Warrens |
| 🏛️ `POI-D` | (1, 3) | Glassroot Conservatory |
| 🎮 `POI-M` | (2, 2) | Apothecary Blend |
| 📜 `POI-Q` | (5, 2) | The Missing Dose |
| 🔁 `POI-R` | (5, 4) | Bloom Watch |
| 🧩 `POI-P` | (7, 5) | Teach Filter |
| 💬 `POI-N` | (7, 4) | Suggested local dialogue |
| 🥊 `POI-V` | (3, 6) | Suggested optional challenger |
| 🔒 `POI-K` | (3, 8) | Gust gate |
| ↩️ `POI-S` | (6, 8) | Saved shortcut from POI-X |

**Build check:** There must be visible safe ground independent of color and no mandatory consumable. Retry Bloom Watch, reload the region, and verify the nursery shortcut, item rewards and main quest state are independent.

