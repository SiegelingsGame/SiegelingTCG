# B research, round 1

My own searches and code reading, set against `a-notes.md`. Source codes such as R6 or M9 are A's.

## Concepts

| Concept | Verdict | My evidence | What I followed |
|---|---|---|---|
| **Travel from every place on the map** (A: R5, R6) | Agrees, with a correction | [Game8](https://game8.co/games/Paper-Mario-The-Thousand-Year-Door/archives/455881) and [Nintendo Everything](https://nintendoeverything.com/how-to-unlock-the-pipe-room-in-paper-mario-the-thousand-year-door/): the remake's pipe room opens after the first chapter, then grows a chapter at a time. One pipe appeared only after returning to the Door with the Crystal Star. So it is *earned*, and not quite free of chores. | Travel is earned: walk to a core realm once, then jump to it. |
| **Faster travel is simply better** | Partly contradicts A | [Fast Travel Sucks](https://gamedeveloper.com/design/fast-travel-sucks) calls it "a crutch". [The map is not the territory](https://cxong.github.io/2025/04/the-map-is-not-the-territory): it makes players "feel more powerful, and the world feel smaller", and works as a reward. | "Show the road" for unwalked core realms. The hop is short and skippable, but it exists, so the distance is felt. |
| **Paper believability comes from flaws, seams and shadow** (R2, M11) | Agrees | [It's Nice That on Phonopolis](https://www.itsnicethat.com/features/amanita-design-phonopolis-illustration-graphic-design-project-090626): "a sort of believability that we are looking at a paper model". General paper-layering guides: each sheet has its own shadow, and a bigger gap reads as more depth. | Every terrace, landmark and tree has a cut edge, a dark outline and its own shadow. Coasts are uneven. |
| **How Phonopolis builds its layers** (A section 6: not found) | New | The same article, and [Kill Screen](https://www.killscreen.com/amanita-design-built-a-dystopian-city-out-of-real-cardboard-then-digitized-it/): photographed sets first, then a 3D engine textured from real painted card, moving like stop-motion. | Flat pieces with grain and a baked light. No 3D scene for the map. |
| **Lumino City as one continuous model** (R7) | Agrees | [Steam, the developer's own words](https://store.steampowered.com/app/205020/Lumino_City/): "To create the environment, a ten foot high model city was built by hand and by laser cutter, with each motor and light wired up individually, bringing the scenes to luminous life." (Round 1 cited a SIGGRAPH record here. That was wrong: it only records a hands-on session on crafting a physical set.) I did not find the depth-of-field criticism myself. | One page, no scrolling, no second level. No blur anywhere. |
| **Hidden hot-spots annoy** (R8, R9) | Agrees | Papetura reviews such as [Ladies Gamers](https://ladiesgamers.com/papetura-review/) praise the art, but fault slowness and getting lost. | Every place always has its name, a real button and a reason when closed. |
| **Paper Cut Mansion: beautiful, but thin** (R1, R3) | Agrees, with two additions | [Senses](https://www.senses.se/en/review-paper-cut-mansion/) names the missing in-game map as a main drawback. An OpenCritic excerpt says the confusion "wears away the longer you play". | The strongest single argument for this feature: a paper world needs a readable map. |
| **One quiet palette** (R11, R12) | Partly contradicts A | Some Papetura reviewers found the near-single colour tiring. | Unpainted card is only for sealed realms. Open realms get full colour. |
| **Canvas cost** (M9) | Agrees, new limit found | [PQINA](https://www.pqina.nl/blog/total-canvas-memory-use-exceeds-the-maximum-limit/): iOS 15 caps all canvases together at 384 MB. A canvas should be shrunk to 1x1 to free it. | Two page canvases of at most 5.5 million pixels each. A large page is released on close. |
| **Accessible map points** (M12) | Agrees, new detail | WebAIM: point features on maps are often unreachable by keyboard. web.dev and MDN: use real buttons. | Fourteen real buttons, Tab order, and arrows that go to the nearest place in that direction. |

## A's code claims, checked

| Claim | Result |
|---|---|
| The old overlay sat inside `#screenWorld`, so it could not show in a realm | True. It also left out Frostveil, Zephyr Reach and Emberfall. |
| `/area` has no unlock check | True. `CampaignService.setArea` accepts any land id, with no check of seal or phase. |
| `rivalCleared` does not mean visited | True. `finishSpar` adds the foil's road to `clearedRivalLandIds`. |
| Travel drops interior state | True. Both calls set `interior` to null and clear the village save. |
| `enter-land` refuses sealed realms | True. "`<name>` is still sealed." It does not check where Bob is. |

## Where I did not follow A

1. **The sheet.** A asked for a folded kraft field sheet. The owner's own region plates (PR 1412) are open pop-up books: leather cover, page stack, cream cut edges, layered cliffs. I matched those, so the map looks like part of the same set.
2. **Positions.** A's table gave one layout. I moved places so terraces and names fit, and added a second, wide layout for landscape and desktop.
3. **Sealed look.** A asked for grey-brown and flat. I used unpainted card, a shorter pop-up and a wax seal, because a realm lying fully flat could not be recognised.
4. **File names.** `campaign-paper-map*`, as the task suggested, not `campaign-world-map*`.

# Round 2

I refetched A's key sources and tested A's claims in the running game before using them.

## Sources

| Source | Result |
|---|---|
| Steam, Lumino City | Confirmed. The sentence A quotes is there |
| [PCGamesN](https://www.pcgamesn.com/lumino-city/lumino-city-pc-review) | Confirmed: "a massive three metre tall model of the city out of card, cloth, and clay" |
| [Kill Screen](https://www.killscreen.com/juding-new-trailer-lumino-city-papercraft-game-end-all-papercraft-games/) | Partly. My fetch confirmed a motorised cardboard set, but did not return the "10-foot" wording. The size does not depend on it |
| [Apple typography](https://developer.apple.com/design/human-interface-guidelines/typography.md) | Confirmed: 11 pt minimum on iPhone |
| A's Game Developer, cartography, Mapbox and Android rows | Not refetched this round |

## A's round 2 claims

| Claim | Verdict | What I found and followed |
|---|---|---|
| Fixes 1 and 2: `refit()` never redraws the slip picture or the route | Agree | Reproduced. Also found: after landing, with the server still slow, Bob jumped back to where he started. The route is now kept until he arrives |
| Fix 3: draw the banner after its landmark | Agree, not enough | A neighbour drawn later still covered it. All marks are now drawn after all fourteen landmarks. Bob had to move too: he stood on the stamp |
| Fix 4: three small position nudges give no overlaps | Partly disagree | True for names. False once banners, pennants and stamps are counted, for example Stormspire's banner against Gloamwood's name. The dock then took more height. I measured every name and mark at 20 screen sizes and searched for positions that clear them all by about 2 px |
| Fix 5: goal also cut at 844x390 and 1366x768 | Agree | Reproduced. No line limit now |
| Fix 6: corners, clouds, covers, rays | Agree, one missed | The moons at the top of the page were also sliced when their realm was lifted. The page has more headroom |
| Fix 8: move PR 1432's message lower | No longer needed | The Map button is gone. See `b-build.md` |
| Three small touches | Agree, all built | |
| "Do not add" list | Agree, followed | |

## New faults of the same kind that I found
- Choosing a place could resize the page by about 7 px, because longer words made the slip taller. The slip now has room for the longest ordinary words.
- A roof in front of a name could take the tap meant for that name.
- On short screens the "Next" flag covered the place below. It now picks the first spot that hides no name and no mark.

## The shield dock: how the game already does it

| Convention | Where | Used for the map |
|---|---|---|
| A tray changes the flanks, and never adds its own buttons | `syncDock()`, `trayAction()` in `campaign.js`; Home and Siege music flanks in `progress.md` | Yes |
| Left is Close at the top level, Back when deeper | SiegelinQ trays | Yes, plus Back to Bob's own place |
| Gold means there is something to do; dim means there is not | Walking flanks, "Look around" | Yes |
| Tapping the shield puts the open tray away | `setPrimaryClickHandler` | Yes |
| Holding the shield opens the site menu | `shield-navigation.js` | Yes, over the map |
