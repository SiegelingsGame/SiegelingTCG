# Siege map navigation, round 2: why it fell short and what to fix

From Peter, for Tony and Reed. It answers `04-reed-grades.md` (6.3 out of 10) and includes the owner's new direction: **roads in a Land may differ in length, about 6 stops for a player who needs to get out and 8 to 10 for one who wants more. The short road gives up drops and rewards.**

Nothing here has been built in the game. The numbers come from a throwaway copy of the code. Bot results are good for comparing one rule with another, not for predicting how people will do.

## 1. The short version

**The main cause is mine.** My first brief asked for two exits on every step. On rows of two to four cards, that forces neighbouring roads to rejoin. So a choice lasts one step, and the lantern shows things you cannot act on. The other weak areas have their own smaller causes, given below.

**The fix is the board's shape.** Keep eight rows. Make them alternate between 3 and 4 cards, so roads stay apart. Then add two kinds of link:

- A **pass** goes straight up and skips a row. The road gets shorter by one stop.
- A **side road** goes across to the next card in the same row. The road gets longer by one stop.

![Mock of the new shape on the real board code](img/peter-r2-roads-mock.jpg)

*Mock data drawn by the real board code. From left: a new Land; standing at a pass; standing at a side road; the same shape at 320x568. Links use today's thin dashes. Section 3 asks for clearer ones.*

### Plan, ranked by gain for cost

| | Change | Lifts | Cost |
|---|---|---|---|
| **1** | Roads that stay apart and differ in length | Path depth, tension, oil | Medium |
| **2** | Say the length, and warn when the warband is weak | Path depth, clarity, tension | Small |
| **3** | The dock at every stop | FAB, polish | Medium |
| **4** | The boss's missed moments, and smoother joins | Polish, surprise, atmosphere | Medium |
| **5** | Make oil worth buying: a small shield in fights you lit, and a trader who sells oil at every camp | Tension | Small |
| **6** | No repeated minigame in a Land, and any Siegeling can scout one card | Surprise, fit | Small |
| **Owner decides** | Level-up healing: full, or only the health the level adds | Tension | One number |
| | **--- line: stop here this round ---** | | |
| Wait | Paying gold to melt a seal | | |
| Wait | Changing foe health or damage to shorten runs | | |
| Wait | One crossing rule per Land; a map power for each element; staking a card; dock in desktop and landscape fights; the party standing in the scene at forks | | |

If time runs short, build 1 and 2 together and stop. They belong to one idea and are not worth much apart.

## 2. Path decision depth (6, first priority)

### Cause

If roads do not cross and every card has two exits, a row of four cards has only three different pairs of exits when the next row is also four wide. Two neighbours must share a pair. This is counting, not bad luck, so tuning cannot fix it.

It also means **Reed's exact request cannot be met in full**. "At least three cards a row" and "options share at most one next stop" only fit together if some cards at the edge have a single exit. Taken literally with two exits everywhere, his rule still rejoins 38% of the time.

### What the reference games do

- **Slay the Spire** lets rooms have one to three exits, and paths cannot cross ([wiki](https://slaythespire.wiki.gg/wiki/Map_Generation), [guide](https://kosgames.com/slay-the-spire-map-generation-guide-26769/)). It accepts single exits so that roads can stay apart.
- **FTL** is the closest match to the owner's direction. The exit is known, and each extra beacon is a chance for more scrap against a fleet that keeps advancing. Guides say to jump out just before the fleet catches you ([GOG forum](https://www.gog.com/forum/ftl_advanced_edition/tips_for_victory), excerpt).
- **Darkest Dungeon** lets you abandon a quest. Players report that you keep what you found, lose the quest reward and take some stress ([forum](https://steamcommunity.com/app/262060/discussions/0/458606877319171474)). The amount is **unverified**; players disagree on it.

### The rule to build

1. **Row widths** for rows 0 to 7 are `2,3,4,3,4,3,2,1` or `3,4,3,4,3,4,3,1`, chosen per Land.
2. **Ordinary links.** Going to a wider row, card `i` leads to `i` and `i+1`. Going to a narrower row, it leads to `i-1` and `i`, dropping any that do not exist.
3. **Row 5 to the camps** gives each card one link, spread so every camp is reached. The camps are identical, so a fork there is a choice about nothing.
4. **Three passes per Land.** Two run from row 4 to the camps: cards 1 and 2 when row 4 has four cards, cards 0 and 2 when it has three. One runs from row 2 to row 4, ending on one of those same two cards. This is what makes a 6-stop road.
5. **Two side roads per Land,** one way only: one in row 1 and one in row 3. In row 3, do not use the gap the pass runs through. If the gap touches the edge, start from the edge card, so a one-exit card gains a choice.
6. **The card at the end of the middle pass is dealt face-up** and is never an Elite. It is a landmark you can plan toward from the first step.
7. **A card that is the only way on turns face-up when you arrive.** It pays no dark gold and gives no seal, because it was not a choice.
8. **Neighbouring cards never show the same sign.** Every fork is between neighbours, so every fork offers two different things.
9. **Mirror the fixed cards by coin flip per Land.** Today the Elite is always on the left of row 4, so a regular player can read face-down cards.

A pass always runs through the empty middle of a diamond of links. That is why it never crosses a road or runs under a card.

### Why keep eight rows

Keep `SEGMENT_ROWS = 8` and change only the links.

- **Old saves load unchanged.** A stop already stores its own list of next stops. Old maps keep their old links.
- **The boss stays in view.** The board is the same height as now. Real extra rows would shrink or scroll it.
- Camps on row 6, the boss on row 7, Endless floors and foe strength by row all keep working.

Real 10-row Lands would break all of that and gain nothing the player can see.

### Model results

20,000 Lands, with a player choosing at random:

| | Now | New shape |
|---|---|---|
| Forks that rejoin at once | 46% (Reed measured 41%) | **0%** |
| Rows a choice stays apart | 0.84 | **1.43** |
| Steps with one exit, rows 0 to 4 | 0% | **8%** |
| Shortest road, boss included | 8 | **6 in every Land** |
| Longest road | 8 | **10 in 88% of Lands, 9 in the rest** |
| Random walks of 6 / 7 / 8 / 9 / 10 stops | all 8 | 4 / 24 / 60 / 12 / 1% |
| Walked into with every exit sealed, all steps dark | 0 | **0** |
| Boards different in shape | many | 28 |

Without passes and side roads, the same rows keep choices apart for 2.3 rows. Length costs some of that, because a shortcut has to rejoin. I think that is the right trade given the owner's direction.

Where the short way is still open:

| Standing on row | A shorter way is still reachable | Short and long (2+ stops apart) both on offer |
|---|---|---|
| 0 | 100% | 100% |
| 1 | 100% | 99% |
| 2 | 100% | 82% |
| 3 | 100% | 28% |
| 4 | 73% | 0% |

So a player can still bail out after three or four stops, not only at the start.

**Fit on screen.** In the real board code the gap between cards is 37px at 390x844 and 17px at 320x568, and no tap areas overlap at those sizes or at 844x390. Five cards across left no gap at 320px, so four is the limit. At 320x568 the board still scrolls, as it does today.

### Does the length matter? Bot results

| Habit | Runs | Win rate | Stops per Land | Fights per win | Card plays per win | Level at boss 3 | Gold per run |
|---|---|---|---|---|---|---|---|
| Always the short road | 240 | **62%** | 6.0 | 9.2 | 187 | 3.8 | 300 |
| Always the long road | 720 | **82%** | 9.9 | 15.5 | 269 | 4.9 | 502 |
| Short only when under 60% health | 720 | **83%** | 9.5 | 15.3 | 270 | 4.9 | 500 |
| Long until strong enough, then short | 720 | **77%** | 8.2 | 12.5 | 227 | 4.5 | 419 |
| No view on length | 240 | **80%** | 8.2 | 14.4 | 253 | 4.7 | 470 |

- **Rushing is a real cost, not a trap.** It gives up about 20 points of win rate, 40% of the gold and one level, and it still wins more than half the time.
- **"Short only when hurt" is not shown to be best.** It is level with the long road, within about 3 points of noise. The coordinator asked for it to win, and I could not make it. Two attempts to force it, harder-hitting foes and no level-up healing, did not separate them either.
- **The likely reason:** most losses happen at the third boss, not on the road. Leaving early saves a hurt warband from the road, then sends it to that boss weaker. A person also saves time and nerves, which a bot does not count.

What this means for the design: the short road works as an exit with an honest price. Do not describe it to players as the clever move.

### What it touches

| Place | Change |
|---|---|
| `SiegeContentService.generateSegments` | Widths, links, passes, side roads, mirror. Removes `THIRD_EXIT_PCT` and the sliding window. |
| `SiegeContentService.balanceRows` | Becomes "neighbours differ in sign". Runs again after a Land is themed, as now. |
| `SiegeWatch.lanternReach` | Must count **steps** from the party, not rows. The light then follows a pass and a side road. |
| `SiegeWatch.landIsDark`, `oilMatters` | Compare with `>=` rather than `>` on the row, because a side road leads to a card on the same row. |
| `SiegeWatch.chooseSeal` | No change. It already checks every link into a card. Camps are never sealed, so the last passes always stay open. The boss may seal the end of the middle pass, and should: the other exits stay clear. |
| `SiegeService.enterNode` | Turn a sole exit face-up on arrival. |
| `siege-board.js` | Draw passes and side roads so they read at a glance: a solid pale line with a chevron. At 320px a side road shows only 17px of line, so it needs the arrow. |
| `SiegeRunJournal` | Floor is the row plus one, so both ends of a side road log the same floor. Harmless; check the history screen. |
| Tests | `SiegeMapNavigationTest` (two exits, lantern reach), `SiegeLandTest`, the tutorial's mock map. |

**Scores.** Points come from stops entered and fights won, so a short road already scores less. No rule is needed. **Weekly** runs are seeded, so release this when the week turns over; otherwise players in one week get two different boards. **Endless** scores 20 points a floor by row, which a rusher could exploit. In 60 runs each they did not: the short road reached floor 19.3, the long road 20.3 and the mixed player 22.3. Look again if real players find a way.

### How Reed can tell it worked

- Forks that rejoin at once: under 5% on 200 generated maps.
- Every Land has a 6-stop road and one of 9 or 10.
- In his notes, he names a road he committed to at least once per Land, and once when he changed to a shorter one because of health.

### What could go wrong

- **The board looks regular.** There are only 28 shapes. Card types, Lands and seals vary it, but this is the main visual risk. Shapes that differ by Land are on the waiting list.
- **A side road looks like a mistake** if the arrow is weak. Check it first at 320px.
- **Rushing feels like the intended speed.** That is what item 2 is for.

## 3. Say the length, and warn when weak

### Cause

Reed's careful run skipped fights, reached the boss at level 1 to 2, lost, and "nothing on the map warned me". A short road without a warning would make this worse.

### The change

Three short lines, all in the dock and its trays:

- **Hint under the dock:** "Boss in 4 to 7 stops". The client can work this out from the links it already has.
- **Preview of a pass:** "Skips 1 stop. You give up its fight, XP, gold and drops." A side road says: "Adds 1 stop before you move up."
- **Boss tray, and the pass preview when it applies:** "Your warband is level 3. Aim for level 5 before this boss."

Suggested levels to aim for, from the rate at which bots beat each boss at each average level (runs from the 720-run batches):

| Boss | One level or more below | At the target | Target |
|---|---|---|---|
| Land 1 | Level 1: 86 to 100% | Level 2: 99 to 100% | **2** |
| Land 2 | Level 2: 60 to 87% | Level 3: 93 to 99% | **3** |
| Land 3 | Level 3: 33 to 56%. Level 4: 76 to 81% | Level 5: 91 to 95% | **5** |

Bot numbers are too precise to show a player. Show the level, never a percentage.

**Boss reaction.** One new line per boss when the party takes a pass, using the existing speech table in `siege-board.js`. Nine lines, no new rule. The boss should not add a seal for it: the player already pays by arriving weaker, and a hurt player should not be punished twice.

**Touches:** `SiegeTuning` (three target levels), `serializeWatcher` (send the target and the warband's average), `renderNodePreview`, `renderWatcherMenu`, the dock hint.

**Reed can tell** if, before taking a short road, he can say how many stops it is, what he loses, and whether he is under-levelled, without leaving the map.

**Could go wrong:** the warning nags. Show it only on a pass and in the boss tray. Battlegrounds veterans arrive at higher levels, so hide the warning there.

## 4. The dock at every stop (FAB, 7)

**Cause.** `siegeFabScreen()` in `adventure.js` only returns the map and battle screens. The dock was never told about the others.

**What the reference does.** Reed's note on Chaos Zero Nightmare is about keeping the party present at the moment of choice. Our version of that is simpler: the knight's face and the two wings stay put, and only their labels change.

**The change.** Add the stop screens to `siegeFabScreen()` and move each screen's own leave button into the right wing. `syncSiegeFab()` already does this with `endTurnBtn`, so the handlers stay the same. Left wing: Bag. Gold and oil stay on the rim.

| Screen | Right wing |
|---|---|
| Camp, caravan, broker, smith | `campLeaveBtn`, `caravanLeaveBtn`, `brokerLeaveBtn`, `smithLeaveBtn` |
| Cache | `cacheTakeBtn`, with `cacheDigBtn` on the left |
| Rewards, card upgrades | `rewardConfirmBtn`, `ampConfirmBtn`, with Skip on the left |
| Recruit | `gachaClaimBtn` |
| Event, rift | No right wing. The choices are the content, so keep them on the page. |

Do phones held upright first, then the other sizes. Desktop and landscape fights wait, because that battle layout is a separate job.

**Reed can tell** if he can play a whole Land on a phone and always find the way forward in the right wing.

**Could go wrong:** the dock covers the last option on a small phone. Pad those screens by the dock's height and check at 320x568.

## 5. Polish, and the boss's missed moments

**Cause.** Each moment was built as its own animation with its own wait. Nobody owned the joins between screens.

**What the reference does.** Inscryption's dealer plays the fights himself and wears the masks of bosses you have beaten ([guide](https://primagames.com/gaming/inscryption-boss-guide-leshy-angler-prospector-cabin)). The face across the table never leaves.

| Moment | Now | Change |
|---|---|---|
| Dark step | About 2.85s, ending in a second of waiting | Play the coin and the seal together. Aim for 1.7 to 1.9s. |
| Card to fight | Hard cut | The turned card grows to fill the screen, about 300ms, from the time saved above. |
| Piece on the card | Covers the icon | Stand it below the card's lower edge. |
| Broken seal | One line of text | About 1.2s on the map: the wax cracks, the item shows, the mark leaves the boss, then the line. |
| New boss's greeting | Plays behind the reward screen | Hold it until the Land screen closes. |
| Boss fight | The map's face is missing | Show the same mask from the map beside the boss's name, with one opening line. |

All of it reuses the masks and lines already in `siege-board.js`. Every new motion needs a reduced-motion version. Reed noted that some of the missing boss face may be missing art in the local copy, so check that live first.

**Reed can tell** if tap to fight takes under 2s on a dark step, and he can describe the broken seal as an event.

**Could go wrong:** the added scenes make runs longer. The broken seal happens about once a Land, so allow it 1.2s and no more.

## 6. Tension: oil, gold and healing

### Cause

- **Oil** buys only information. In Tony's own table, never lighting did as well as always lighting. I expected roads that stay apart to fix this. **They do not, at least for a bot** (table below).
- **Gold** has few places to go. Bots end with 230 to 310 unspent, and Reed ended with 419.
- **Level-ups** heal to full. This turned out to matter less than Reed and I thought. See below.

### What the reference does

In Darkest Dungeon, bright light also helps in the fight: monsters are surprised more often, while darkness pays more loot ([wiki](https://darkestdungeon.wiki.gg/wiki/Light_Meter)). Light there is not only information, and that is the part we left out.

### The change for this round

1. **A fight on a card you lit starts with +6 shield on each living Siegeling.** This mirrors part of the existing ambush, which gives foes +6 shield (and attack and speed, which I would not copy). Mark the card when the lantern lights it, whether the light was free or paid for. The tray says: "Lit: your warband starts with 6 shield." A card turned up any other way does not count. Old saves have no mark, so they get no bonus.
2. **The camp before each boss always has the trader.** Today it is 65%. Every road passes that camp, so every Land has a shop.
3. **The trader also sells one oil for 15 gold,** the caravan's price. The camp already sells cards, healing and upgrades.
4. **Oil stays on the rim** even when nothing is left to turn (Reed's bug 4).

Bot results on the new roads, 240 runs each:

| Habit | Win rate | Fights per win | Gold unspent at the end |
|---|---|---|---|
| Never light | 81% | 15.8 | 387 |
| Always light, no shield | 78% | 11.8 | 121 |
| Always light, +6 shield in lit fights | **87%** | 14.5 | 196 |

The shield is what makes oil pay. Its gain over no shield (9 points) is larger than chance usually gives. Its lead over never lighting (6 points) is on the edge, so Tony should repeat both with 700 runs. If always lighting ends more than 8 points ahead of a mixed habit, drop the shield to 4, because the dark must stay tempting.

**Touches:** a `lit` flag on `SiegeNode`, saved with the map; `lightLantern`; `startNodeBattle`, next to the ambush code; `openCamp`; the fight preview.

I did not simulate the trader change. The bot shops too simply to be believed.

### Level-up healing: the owner's decision

Both ways are ready. Build it as one number, `LEVELUP_HEAL_PCT`, set to 100 (today's rule) until the owner answers.

| | A. Keep full heals | B. Heal only the health the level adds |
|---|---|---|
| What the player feels | Levelling is a rescue | Damage lasts; a camp matters more |
| Win rate, always long | 82.5% | 82.9% |
| Win rate, short when hurt | 82.1% | 81.7% |
| Win rate, always short | 62.1% | 62.9% |
| Health on reaching the Land 1 camp, always long | 81% | 76% |
| Health on reaching the Land 3 camp, always long | 66% | 64% |

*240 runs each, same roads. Differences under about 6 points are noise.*

**B does not need an offset at today's foe strength.** The coordinator and I both expected it to make the mode harder. In these runs it did not, because wins, camps and boss rewards heal most of the damage anyway. B did cost 6 to 8 points when I also made foes hit harder, so do not do both.

**My recommendation is B,** because Reed felt the damage being erased and the bot shows little price for fixing it. The gain is also small, so A is a safe answer. Runs already in progress would switch to B at the next level-up. Battlegrounds was not tested with B; keep it at 100 there.

**Reed can tell** if he buys oil at least once by choice, ends a win with under about 150 gold, and hesitates over a card because of health.

**Could go wrong:** the shield and a guaranteed trader together make the mode too easy. If a mixed habit's win rate rises more than 5 points from today's, remove the trader's healing first, then lower the shield.

## 7. Run length

Reed estimated 50 to 65 minutes for a win. Slay the Spire wins were measured at about 31 to 43 minutes over 20 winning decks per character ([source](https://slaythespire.info/en/i-looked-into-the-time-required-for-a-single-run-broken-down-by-character/)).

**Roads of different lengths give the player control of the time. They do not shorten a typical win.** Compared with always taking the long road, a rusher's win uses 30% fewer card plays and a "strong enough, now go" win 16% fewer. If Reed's estimate fits the long road, that is very roughly 35 to 45 minutes and 42 to 55. This scales his estimate; it is not a timing.

**Do not cut foe health this round.** Cutting it by a fifth and raising damage saved only 4 to 8% of card plays. If runs still drag, the saving is in the 4 seconds or so each play takes on screen, not in the rules. Time real players first.

## 8. Stop surprise and Siegelings fit

**Causes.** `rollPuzzleType` picks one of three minigames with no memory, and 75% of events are the Land's own event. The Pathfinder needs a Siegeling whose element the Land favours, which only 12 of Reed's 60 starts had.

**Reference.** In Curious Expedition 2, different companions change what the journey costs you. The map should notice who you brought.

**The changes.**

1. A minigame type is dealt at most once per Land, and the Land's own event at most once per Land. This needs a short list of what this Land has shown, saved with the run. An old save starts with an empty list.
2. **Any living Siegeling can scout one adjacent card, once per Land.** Each element knows one sign, so four elements read Blades, four read Hearth and four read Strange. A Siegeling at home in the Land keeps today's free lantern instead. It uses the same once-per-Land flag, so there is nothing new to track.
3. The Siegeling hops from the dock to the card and turns it. Fallen Siegelings cannot scout.

Suggested split, to be argued with:

| Sign | Elements |
|---|---|
| Blades | Fire, Metal, Electric, Undead |
| Hearth | Water, Earth, Light, Wind |
| Strange | Ice, Poison, Psychic, Shadow |

**Reed can tell** if no minigame repeats in a Land, and a Siegeling's element helped him on the map in most Lands.

**Could go wrong:** free scouting makes oil less useful. It turns one card, only next to you, once a Land. If oil goes unused, cut this first.

## 9. Where I expect Tony to disagree

1. **"We removed single exits, and now you want them back."** Yes, at 8% of steps, and the card is turned face-up. My two-exit rule caused the bigger problem.
2. **"28 shapes is too few."** Possibly. I chose shapes that never cross and fit 320px. If you find more that pass the same checks, use them.
3. **"Side roads are extra clutter for one more stop."** Passes alone give roads of 6 to 8. The owner asked for 8 to 10, and side roads are the cheapest way there. If one has to go, drop the row 1 side road first.
4. **"If short-when-hurt is not the best play, why build it?"** Because the owner wants the exit, and an exit does not have to be optimal. It has to be honest.
5. **"The level warning tells players how to play."** It tells them what the boss expects. Reed lost a run for lack of it.
6. **"Docking every stop is a lot of work for a 7."** The owner asked for this navigation by name, and the button-moving code exists.
7. **"The middle pass can be sealed, so the exit can be shut."** Only the middle one. The last passes lead to camps, which are never sealed.
8. **"The lit-fight shield is an extra rule."** It is, and I tried to do without it. The new roads alone left oil no better than the dark.

## 10. Reed's bug list, passed on unchanged

1. **The dark tray promises a seal that does not come.** Step dark until two sealed stops are on the board, then open another face-down card. It still says "and it seals a stop ahead", but the limit of two means none is sealed. Text is at `adventure.js:9372`.
2. **A new boss's greeting is hidden.** Beat a boss without reloading and take the reward. The next boss speaks while the "Boss felled" screen covers the map, and the line is over when it clears (`06-new-boss-greeting-hidden.jpg`).
3. **Caption cut by the knight's ring** under the dock, at every size (`10-caption-and-chip-overlap.jpg`). It was there before this work, and the battle dock has it too.
4. **Oil count disappears** once every card in a Land is turned, even with oil left. Tony did this on purpose; I would undo it, because the camp then offers more oil without showing what you hold.
5. **A dark rectangle shows behind a card** while it flips (`04-lantern-frames.jpg`).
6. **Landscape 844x390:** the lantern chip touches the card in the bottom row.
7. **Wording:** "Skirmish / SKIRMISH", "Rift / RIFT", "HEARTH CARD · HEARTH CARD", and "WAS GRAVE LANTERN" on a sealed stop.

Two browser checks, `siege-mode-saves-check.cjs` and `siege-lands-tutorial-check.cjs`, fail here. The versions on `main` fail the same way against the old code, so this work did not cause it, but they protect nothing today.

**What my changes do to it.** None becomes moot by itself. Bug 2 is fixed by section 5, and bug 4 by section 6. Bug 3 becomes more important, because section 3 puts the stop count in that caption. Recheck bug 6 after the new shape, since the bottom row changes. Bugs 1, 5 and 7 stand as written.

## 11. How far to trust the numbers

- The bot plays fights simply. Its win rates are too high for a new player and its order is more reliable than its levels.
- At 240 runs, a difference under about 6 points could be chance. At 720 it is about 4.
- The bot runs used the shape above, except that row 5 cards could still fork between identical camps. That does not change what a run meets.
- Screen checks used mock maps, not a full run.
- Not tested: Weekly, Battlegrounds, Campaign fights, the trader, scouting, and anything about feel.
