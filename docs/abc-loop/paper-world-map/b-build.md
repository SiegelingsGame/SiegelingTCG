# B build, round 1

*Kept as a record. Where round 2 below differs (the Map button, the page's own Travel and X, the hidden dock), round 2 is what is in the game.*

## What was built
A pop-up paper atlas of all fourteen places. It replaces the tile grid in `/campaign` and opens from a **Map** button, the **M** key or the Caravan, in the Sanctuary, the Wildlands and inside every realm.

- Open realms stand in full colour. Sealed ones are unpainted card under a wax seal.
- Rival beaten adds a pennant, rallied adds a banner and lit windows, and a Sigil adds a gold stamp.
- The place the story points to is lit. If the choice is the player's, nothing is lit.
- Tapping a place shows it on a slip with one action: Travel, Show the road, Keep exploring, or none if sealed.
- Bob walks the roads to near places and glides to far ones. Any tap skips it.
- The covers open once, the first time. A realm that has changed since last time stands up when you next look.

## Files
| File | What |
|---|---|
| `src/main/resources/static/js/campaign-paper-map-art.js` | New. All drawing, in code |
| `src/main/resources/static/js/campaign-paper-map.js` | New. States, dialog, keyboard, travel. Makes no requests itself |
| `src/main/resources/static/css/campaign-paper-map.css` | New |
| `src/main/resources/static/js/campaign.js` | Hooks: `mountWorldMap`, `mountMapButton`, `mapObjective`. `walkToArea` split into request and arrival. Old overlay removed |
| `src/main/resources/static/campaign.html`, `css/campaign.css`, three campaign fixtures | Old overlay and dead styles removed; version pins raised |
| `tests/campaign-paper-map-check.cjs` | New. 13 checks |
| `docs/campaign/README.md`, `progress.md` | Updated |
| `docs/abc-loop/paper-world-map/shots/` | Eleven screenshots |

`docs/STORYBOARD.md` is unchanged: no story beat changed status.

## Decisions
1. **Open pop-up book, not a kraft sheet**, to match the owner's region plates.
2. **Two layouts**, tall and wide, chosen by the shape of the screen.
3. **Realms use `/enter-land` only.** `/area` would accept a sealed realm.
4. **First trip to a core realm is on foot.** Visits are remembered per run on the device. A save from before this change has no list, so an unrallied core realm already visited shows "Show the road" once more.
5. **Blocked indoors.** Travelling would silently drop the room and a village save.
6. **The goal text shares facts with the Quests tray.** The opening quest's wording now comes from one function.
7. **The dialog makes the rest of the page inert** and hides the dock and shield.

## Checks
| Check | Result |
|---|---|
| `node --check` on the three scripts, `git diff --check` | Pass |
| `campaign-paper-map-check.cjs` | 13 of 13 pass, 27 seconds |
| `campaign-core-cities`, `campaign-outer-cities`, `campaign-legendary-pages` | Pass, here and on the branch's starting commit |
| `campaign-building-cutaway`, `campaign-challengers` | **Fail, with identical output on the starting commit** |
| Java `Campaign*Test` | Pass |
| `GameJavaScriptRegressionTest` | 3 failures, the same 3 on the starting commit |
| Silhouettes at 60 pixels, and all states in greyscale | Looked at by me; all fourteen are distinct. No outside reader tried it |

The baseline is this branch's starting commit, copied out and run separately.

Opening time on this computer's Chromium at phone size: 214 ms the first time, 11 ms after. With the processor slowed four times: 858 ms, then 54 ms.

## Known gaps
- No real iPhone, no real screen reader, and no live server run. The API was mocked.
- The first opening may pause for most of a second on a slow phone while the page is painted. On large desktop pages the drawing is released on close, so it repaints each time.
- Once a journey starts it cannot be cancelled, because the server has already moved Bob. If the server is slow, the map can be closed after 12 seconds.
- Checked for overlap with the HUD on this branch only, not with PRs 1419 and 1432 merged. Both edit `campaign.js` and `campaign.css`.
- Two scripts add about 118 KB before compression.
- No sound.

# B build, round 2

## The map now belongs to the shield dock
The dock stays visible and usable under the map, with the page fitted above it at every size. It is the same dock, shield and flank code the walk already uses. There is no second set of controls.

| State | Left flank | Right flank |
|---|---|---|
| Just opened | Close, or Back if opened from the fan | Pick a place (dim) |
| A place chosen, travel allowed | Back | **Travel** (gold) |
| A core realm never walked to | Back | **Show road** (gold) |
| Sealed | Back | Sealed (dim) |
| On the way | Close (dim until 12 seconds pass) | Skip, then Travelling (dim) |
| Refused or offline | Back | **Try again** (gold) |

- **One action, one place.** The page's Travel button and X are gone. So are "Keep exploring" and the Map button's styles.
- **Back** goes one step: from a chosen place to Bob's own, then to the fan if you came from it.
- **Tapping the shield** closes the map, as it closes any tray. During a journey it skips. **Holding it** still opens the site menu over the map, and closing that returns to the map.
- **World Map** leads the SiegelinQ fan as a full-width paper button. In landscape the fan now uses six columns, so nothing scrolls (it did before).
- **The Map button under the minimap is removed.** It did the same job as the fan, it was the only map control outside the dock, and PR 1432's messages would have covered it. The M key and the Caravan remain. The cost is one extra tap.
- **Keyboard and screen readers.** Tab goes round the page, then left flank, shield, right flank. Everything else is unreachable. Dim flanks are marked disabled, but still explain themselves. The shield is announced as "Close the map". Escape closes. I dropped `aria-modal`, because the dock sits outside the dialog and would be hidden from a screen reader.

Code: `flanks()`, `back()`, `act()` in `campaign-paper-map.js`; `syncDock()`, `dockLeft()`, `dockRight()`, `setFlank()`, `FAN_ITEMS` and the shield handler in `campaign.js`.

## C's fix list

| # | Fix | How | Proof |
|---|---|---|---|
| 1 | Slip picture on rotation | Redrawn whenever its box or pixel ratio changes | Rotation check: chosen, refused, first opening |
| 2 | Bob's route on rotation | Route rebuilt from place names, progress kept. Also kept after landing while the server is slow | Rotation check: walked and flown trips, turned three times each, one request |
| 3 | "Rallied" is obvious | Hanging banner with gold rail and tick, drawn after all landmarks. Stamp raised. Two fixed slots | All marks clear of names and of each other at 15 sizes; greyscale looked at |
| 4 | Names at least 11px | Floor raised, places re-positioned | Every visible text on the page is at least 11px at 15 sizes |
| 5 | Goal never cut | No line limit | Longest goal at 15 sizes, including 844x390, 667x375 and 1366x768 |
| 6 | Clean edges | Corners, clouds, rays and halo kept inside the page; light waits for the covers; more headroom for the moons | Edge pixels checked for eight goals at four sizes |
| 7 | Brainstorm finished | Game names, seven full questions, prompts for sealed and lit landmarks, tall Bob, scraps | `design-brainstorm.md` |
| 8 | PRs 1432 and 1419 | Really merged in a scratch copy, see below | Full paper map check passes on both |
| 9 | Lumino City source | Steam quote | `b-research.md` |

A's two extra faults (goal cut at 844x390 and 1366x768; The Wildlands over Zephyr Reach at 375x553) are covered by rows 4 and 5. A's three touches are in: the banner unrolls, the slip teaches the marks, the chosen landmark lifts. Nothing on A's "do not add" list was added.

Also fixed: the page no longer changes size when you choose a place; a tap on a name always reaches that place; the "Next" flag moves to a spot where it hides no name and no mark.

## Scratch merge with the two open PRs
Done in a separate copy. Neither PR nor this branch's history was touched.

| PR | Conflicts with my work | Same conflicts without my work |
|---|---|---|
| 1432 | `campaign.html` and three fixtures: version numbers only | Same, except `campaign-cutscene-fixture.html`, which is new and also only a version number |
| 1419 | The same eight files | Yes, all eight |

- **To merge:** in the HTML files keep this branch's lines, then raise any number whose file changed on both sides above both. Keep both `campaign-paper-map` scripts, before `campaign.js`.
- 1419 also clashes with this branch's base in `campaign.css` and `campaign-world3d.js`, which has nothing to do with the map. I kept both sides of the CSS clash and this branch's side of the other, to test. Someone who knows that PR should settle it properly.
- With each merged, the paper map check passed, and so did 1432's own message check. The one failure on the way (the fan scrolled by 4px at 320x568 with 1432) is fixed.
- **No message or card can cover the map entry any more**, because it is in the fan.

## Checks

| Check | Result |
|---|---|
| `campaign-paper-map-check.cjs` | 28 of 28 pass, about a minute, four at a time |
| Do the new checks catch the faults? | Yes. I undid 22 fixes one at a time, and each was caught by the check meant for it. The old positions, old edges, old rotation faults and hidden dock are among them |
| Core-cities, outer-cities, legendary-pages | Pass |
| Building-cutaway, challengers | Fail, with identical output on the starting commit |
| Java `Campaign*Test` | Pass |
| `GameJavaScriptRegressionTest` | The same 3 failures as the starting commit |
| `node --check`, `git diff --check` | Pass |
| Screenshots | Fourteen, retaken and looked at: `shots/` |

Versions: `campaign.js` v69, `campaign.css` v66, the three paper map files v2.

## Known gaps
- No real iPhone, screen reader or live server. Rotation was a change of window size, not a turned device.
- At 320x568 the map is only about 300px tall. Everything is legible and clear, but it is busy, and the "Next" flag can cover part of a neighbour's picture.
- With PR 1432 I tested the message check and the map check, not that PR's whole feature.
- Holding the shield is a touch or mouse action. The fan's Hub button does the same from a keyboard.
- The first opening can still pause for most of a second on a slow phone (measured in round 1).
- No sound.
