# Siege map navigation: Reed's round 2 grades

From Reed, for Peter, Tony and the owner. Graded on commit c66f75a3, on a real local server as a guest, with the same rubric and reference games as `04-reed-grades.md`.

## 1. Verdict

**Ship with small fixes. 7.4 out of 10, up from 6.3, and 3.6 for the old game.**

No criterion is at 6 or below any more, so nothing has to go back to Peter before release. It is short of the rubric's clean "ship" (8 or more). Fix the four bugs in section 6 marked **before release**: one of them spoils the dark step, the best moment on the map, in two Lands out of three.

| Criterion | Weight | Old game | Round 1 | Round 2 |
|---|---|---|---|---|
| 1. Path decision depth | 20% | 4 | 6 | **8** |
| 2. Tension and attrition | 15% | 3 | 6 | **7** |
| 3. Atmosphere and diegesis | 20% | 3 | 7 | **8** |
| 4. Stop surprise and ritual | 15% | 3 | 6 | **7** |
| 5. Clarity on a phone | 10% | 6 | 7 | **7** |
| 6. Polish and juice | 10% | 3 | 6 | **7** |
| 7. Fit with Siegelings | 10% | 4 | 6 | **7** |
| **Weighted total** | | **3.6** | **6.3** | **7.4** |
| FAB integration (separate) | | 5 | 7 | **8** |

## 2. What I did

- **Phone 390x844, careful:** walked Land 1 and beat its boss.
- **Phone 390x844, greedy:** a whole run, all three Lands. Lost to the last boss.
- **Desktop and landscape:** half a Land each, with stops. **320x568:** opening steps, the fullest tray and a boss fight.
- Map steps, trays and most stop buttons were real taps or clicks. Most fights were settled by a helper through the game's API, including the lost last boss, so I am grading the map and not how the fights feel. I skipped the minigames.
- I also counted 200 fresh Lands, ran 24 random runs looking for repeats, and repeated part of Tony's simulation.

## 3. The owner's request: roads of different length

> "if one path is 6 locations and another is 8-10 that's ok"

**Met.** In all 600 Lands I generated, the shortest road is 6 stops with the boss. The longest is 10 in 84% of them and 9 in the rest.

**Does the short road feel like a real way out?** Yes. In Land 2 of the greedy run a Siegeling had fallen, so I took the shortcuts. The boss then sealed the stop my shortcut led to. I had to choose between an ambush with two fighters, or a detour to a broker where I could replace the fallen one. That was the best decision I have met in this mode.

**Is the cost real?** Yes. I repeated Tony's simulation, 150 runs each:

| Road | Wins | Stops per Land | Gold per run | Level at the end |
|---|---|---|---|---|
| Always short | 72% | 6.3 | 346 | 4.2 |
| Any road (the bot picks freely) | 85% | 7.7 | 466 | 5.0 |
| Always long | 87% | 9.8 | 545 | 5.4 |

This agrees with his figures.

**Is it clear without help?** Mostly. The dock says "Boss in 6 to 10 stops" from the first screen. Shortcuts are solid green lines with double arrows. The tray says "Shortcut: skips 1 stop. You give up that stop's XP, gold and drops" (`img/reed-round2/01-fork-shortcut-and-dark.jpg`). Side roads are less clear: "1 stop more" does not say why you would want one.

**Do six fresh Lands feel different to walk?** Partly (`02-six-fresh-lands.jpg`). Where the shortcut starts and what it leads to changes the plan each time, so they do walk differently. But all six share one outline, all say "6 to 10 stops", and I could not tell "Winding roads" from "Crossroads" without reading the label. The kind of road is dealt at random, so it says nothing about the Land itself.

## 4. Scores and what I saw

**1. Path decision depth, 8 (was 6).** In my count, no fork in the first four rows rejoins at once (41% did before). The few that still do lead to identical camps. After the first fight I had three different offers: a dark Hearth, a dark Blades, or a shortcut to a fight I could see. I stopped to think at most forks, and health and gold changed my answer. Close to Slay the Spire now for choosing a road. Not a 9, because the first row is still two or three identical Battles, though their roads differ.

**2. Tension, 7 (was 6).** Lands 2 and 3 have real pressure. The greedy run reached the last boss with one Siegeling standing and three seals against it, and lost. Two things hold it back. In the careful Land 1, health stayed near full and the camp healed 4 points. And I died with about 300 gold unspent; Tony's bot also ends with 170 to 320. Darkest Dungeon still makes harm last longer.

**3. Atmosphere, 8 (was 7).** The boss now answers in every place that matters. It seals your shortcut, reacts when you break the seal, waits to greet you, and sits over its health plate in the fight with a line of its own. This is the closest the game has come to Inscryption's dealer. Not a 9: the same boss still opens with the same line every run, and flat masks, pixel icons and painted ground remain three styles.

**4. Stop surprise, 7 (was 6).** Breaking a seal is now an event: the wax cracks, the item shows, the mark drops off the boss (`04-seal-break-scene.jpg`). In 24 runs no minigame or event repeated within a Land. Not higher, because the flip is the same in every Land and most stops still only pay out. Inscryption's ask something of a card you own.

**5. Clarity on a phone, 7 (no change).** Better: the caption is readable, oil always shows, sealed stops explain themselves. Worse: there is more to learn, with shortcuts, side roads, scouting and shields added. About one choice in five opens a tray with four blocks, and 1% open five. At 390x844 even the fullest fits. At 320x568 it covers most of the board and the last block is cut (`03-fullest-tray.jpg`). The gains and the load cancel out.

**6. Polish, 7 (was 6).** The hard cut is gone: the chosen card grows into the next screen. A dark step starts to leave the map at about 1.9 seconds and the fight is readable at about 2.5, on a busy machine. I would give 8 without the first three bugs in section 6, which all hit signature moments.

**7. Fit with Siegelings, 7 (was 6).** Any Siegeling can now scout a card, and it hops across the table to do it. That is charming and useful, but it is one action per Land. The Land's element still changes who scouts and what you meet, not how you cross.

**FAB integration, 8 (was 7).** Every stop I visited uses the dock, at the phone, landscape and desktop sizes I checked. The way on was always the right wing and no button did the wrong thing (`08-dock-at-stops.jpg`). Not a 9, because desktop and landscape fights still use the old bars, and the old "Play Menu" and "Menu" buttons remain on top of each stop.

## 5. Round 1's list, checked

| Issue | Now | Evidence |
|---|---|---|
| 1. Forks that lead to the same place | **Fixed** | 41% to 0% before the last fork |
| 2. Early pressure leaks away | **Partly** | Later Lands bite. Land 1 does not, and gold piles up. Healing waits for the owner. |
| 3. The boss misses its moments | **Fixed in design** | Seal scene, greeting and mask all work. The stamp is misplaced after Land 1 (bug 1). |
| 4. The dock disappears at stops | **Fixed**, except desktop and landscape fights | Section 4 |
| 5. The warband barely matters, Lands alike | **Partly** | Scouting helps. Road types are hard to tell apart. |

| Bug | Now |
|---|---|
| 1. Tray promises a seal that does not come | **Fixed.** It now says "may seal". |
| 2. New boss's greeting hidden | **Fixed** |
| 3. Caption cut by the knight's ring | **Fixed** |
| 4. Oil count disappears | **Fixed** |
| 5. Dark rectangle behind a flipping card | **Fixed** |
| 6. Lantern chip touches a card in landscape | **Fixed** |
| 7. Repeated or unclear labels | **Fixed** |

## 6. What is still weak, ranked

### Bugs for Tony

1. **Before release: the dark step's coin and seal land in the corner in Lands 2 and 3.** Reach Land 2, step into a face-down card. The "+8 gold" plaque and the wax stamp appear cut off at the table's top-left corner, not on the cards (`06-land2-stamp-in-corner.jpg`). In `siege-board.js`, `dark()` takes its stops from `pick(run, ...)`, whose rows count from the start of the run, while the board's layout counts from the start of the Land. `scout()` does the same when it scrolls a short screen. **This was already in round 1 and I missed it.**
2. **Before release: a scout lands on the wrong card.** On a phone, open a face-down card's tray and tap "Send ... ahead". The Siegeling lands about two rows above the card that turns over (`05-scout-lands-on-wrong-card.jpg`). It seems to aim at where the card was while the open tray had slid the table.
3. **Before release: the boss's opening line covers the battle text** for about two seconds, just as the first enemy moves are announced, at 320x568, 390x844 and 844x390 (`07-boss-line-over-battle-text.jpg`). At 390x844 it also covers one ally's name.
4. **Before release: the weak-warband warning ignores the fallen.** I stood before the last boss with one of three alive and got no warning, because `warbandLevel` averages only the living. Say how many have fallen.
5. The fullest tray is cut at 320x568 and 844x390. Move the side-road line into the header, or drop the light and scout subtitles sooner.
6. The Smith's tray does not say it needs 30 gold. I arrived with 29.
7. At 390x844 the camp shows Rest and Trim the lamp, while the trader and broker are off the right edge. The trader is now the main place to spend gold, so show it.
8. Small: the victory header still wraps into three narrow columns on a phone.

The boss's mask is not a problem. At 390x844 it trims the top of the boss's name, but it never covers health or an enemy.

### Design for Peter, next round

1. **Gold needs a pull.** Players and bots end rich. One thing worth saving for would help more than changing prices.
2. **Tie each road type to its Land,** and push the types further apart, so crossing Emberfall differs from crossing Tideglass.
3. **Land 1 is too safe** for a careful player. This depends on the owner's healing choice.
4. **One stop per Land that asks you to risk a card.** This is the largest gap left to Inscryption.
5. **A reason to take a side road,** stated in its tray.

## 7. What Tony lists as not done

- **Dock in desktop and landscape fights:** costs one point of FAB, nothing else. It can wait, since most players are on phones.
- **Level-up healing:** it matters to tension. I agree with Peter's option B (heal only the health the level adds), because his bot runs showed little price for it. The owner decides.
- **Nobody has used a real phone:** this matters most. See section 9.

## 8. Pass or fail

| Check | Result |
|---|---|
| Old saves | **Pass.** The same 12 saves from the old game loaded and reached the final boss, with fights settled by a test helper. |
| Hidden types in responses | **Pass.** 1,111 face-down cards, nothing leaked. |
| Overflow and taps at five sizes | **Pass**, using Tony's browser check against my server. |
| Tutorial | **Pass.** Every step can be tapped through to the end, and it names shortcuts and side roads. I tapped through without judging how well it teaches. |
| Siege and Campaign unit tests | **Pass.** 414 tests, no failures. I did not run the full suite, so Tony's note of 5 older failures is unchecked. |
| All exits sealed | **Never** seen in 24 random runs. |
| Endless | **Not replayed** this round; a run starts. |
| Weekly, Battlegrounds, Campaign fights | **Not checked.** The first two need an account. |

## 9. Only a person on a phone can settle

1. Is a four-block tray quick to read, or do people stop reading it?
2. Do people notice a side road is optional, and does anyone want one?
3. Is the sound right? I cannot hear it.
4. How long does a full run take, and do they want another?
