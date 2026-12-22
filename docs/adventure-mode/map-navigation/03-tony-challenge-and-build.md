# Siege map navigation: the challenge and the build

From Tony, for Reed. It answers `02-peter-brief-for-tony.md`. Reed's commands are at the end.

## 1. Did the lantern earn its place?

Peter's own objection was the right one: maybe the forks are the whole win, and the lantern only sells back sight the player had for free. I tested it with a bot that plays full runs through the real rules, under five habits: always light, never light, light when hurt, greedy (always the dark card), and mixed.

- **Forks do most of the work on choice.** One-exit steps fell from 36% to 12%, and forks between a fight and something safe rose from 1.0 to about 3.5 a Land.
- **Forks alone are not enough.** They made the game much easier (win rate 77 to 84% before, 93 to 98% after), because the player simply takes more of what they want. Something had to push back, and it should come from the map.
- **At that difficulty the lantern was decoration too.** All five habits landed within 5 points of each other, so lighting or not lighting hardly mattered.

So I kept the lantern, made the dark cost something the player carries into the boss fight, and raised the difficulty until the habits pulled apart. They now span 61 to 85%.

## 2. Accepted, changed, rejected

| Peter's plan | Verdict | Why |
|---|---|---|
| Two exits, theming 45% to 20%, a fight and a non-fight in every row | Accepted | Rows 0 to 4 fork. Row 5 leads to one camp, so the Land closes in on the boss. |
| Cards, piece, pool of light, health, boss in view | Accepted | |
| Three signs, 2-row lantern, oil 2 of 3, Pathfinder | Accepted | |
| Flat bounty, 50% more gold on dark fights | Changed | Gold is now paid at once and grows: 8, 12, 16. Lighting the lantern resets it. Streaks make "one more" tempting. |
| A seal only blocks a stop | Changed | **The boss also wears it**: +12% health and +1 attack each. This is what stops the greedy habit winning. |
| A broken seal pays an item | Changed | It pays the item *and* takes the seal off the boss. A sealed stop is now something to go after, not only to avoid. |
| Seals fall anywhere near | Changed | Each boss has one stated habit (hearths, strange stops, or the busiest road). You can read it and plan. |
| At most 2 seals per Land | Changed | At most 2 *on the board*. Extra dark steps still go onto the boss, so there is no free dark after the second. |
| Elites only later | Changed | Possible from row 2, so an unlit Blades card is a real risk early. |
| Hold it to the flame | Not built | Step 6. Steps 1 to 5 were worth more polish. |

## 3. The rules as shipped

1. A Land is 8 rows. The openers, the camps and the boss are face-up. Rows 1 to 5 are face-down and show **Blades** (battle or Elite), **Hearth** (camp, broker, smith, caravan) or **Strange** (event, cache, rift). Later Lands show nothing.
2. **Lantern.** One oil turns over every card on your paths in the next two rows, for good. Start with 2, hold 3. A new Land or a beaten Elite gives 1, a caravan sells 1 for 15 gold, and a camp lets you trim the lamp for up to 2 *instead of* resting.
3. **Pathfinder.** A living Siegeling whose element the Land favours lights once per Land for free.
4. **Step in the dark.** Pays 8 gold at once, 4 more for each in a row. A fight entered blind also offers an item. The boss takes a seal.
5. **Seals.** Each gives the boss +12% health and +1 attack. While fewer than 2 are on the board, it also turns a stop within 3 rows into an ambush where the enemy strikes first. There is always an unsealed road.
6. **Break a seal** by winning the ambush: take an item, and the boss loses that seal.
7. A dark step is saved before the card turns. Quitting neither undoes it nor pays twice.

## 4. Why the controls sit where they do

The map now uses the shield FAB dock at every size. Landscape and desktop used to have their own bars.

| In the dock | How |
|---|---|
| Bag, Warband | The two wings at rest. Warband carries a health bar per member. |
| Gold, oil | Chips on the rim. Oil is pips, like the battle's charge chip, and opens the Lantern tray (Back, Light). When a Land has nothing left to turn, the chip shows the deck count again. |
| Dark-step warning | The stop tray, with what you gain, what the boss gains, and "Light the lantern instead". The wings become Back and a red **Step in**. |
| Sealed stop, boss | Same tray, "Break it" or "Travel". |
| Key, Land, War Deck, music, help | The Expedition tray behind the knight. |

The dock face is the knight at rest and in a stop's tray, and turns to the S when a menu opens. That is what the battle dock already did, so I kept it. The piece on the board is the same portrait.

**Left on the board, on purpose:** the walk, the flip, the seal landing, and the boss's eyes. They happen *to* a card, so the eye should be on that card. The boss is also a button that opens its tray, because it is a character across the table and not a setting. On phones the table slides so an open tray never covers the card it is about.

## 5. Numbers

All from `SiegeMapSimulation`, a bot playing whole Standard runs through `SiegeService`. 300 runs each is about ±2.3 points. It is a bot: trust the order of the habits more than the values.

| Stage | Always light | Never | When hurt | Greedy | Mixed |
|---|---|---|---|---|---|
| Before this work (no lantern; 100, 600 and 300 runs) | 77 to 84% | | | | |
| New map, old difficulty (200 runs) | 94.5 | 96 | 98 | 93 | 98 |
| XP 15 and 35 only (200 runs) | 89 | 91.5 | – | 83.5 | 95.5 |
| XP 15 and 35, foes +12%, seal 12% (200 runs) | 69 | 72.5 | – | 56 | 77 |
| **Shipped**: XP 16 and 36, foes +8%, seal 12% (300 runs) | **75.7** | **79.3** | **84.7** | **61.0** | **82.0** |

Shipped, by habit: gold per run is 360 (always), 489 (mixed), 594 (never) and 615 (greedy). The mixed bot takes 2.1 dark steps and lights 1.6 times a Land, and meets the boss with 1.2 seals. Reading the situation beats every fixed rule, and greed is richest and dies most. "When hurt" and "mixed" are too close to separate.

Endless (120 runs) is unchanged in depth: average floor 21.6 before and 21.6 to 21.7 after.

## 6. Tuning

Everything is in `SiegeTuning.java`: `LANTERN_*` (oil, cost, reach), `DARK_STEP_GOLD` and `_GROWTH`, `SEALS_ON_BOARD`, `SEAL_REACH`, `SEAL_BOSS_HP_PCT`, `SEAL_BOSS_ATTACK`, `ELITE_SHARE_BY_ROW`, `ROAD_FOE_SCALAR`, `XP_BATTLE_WON`, `XP_ELITE_WON`.

- Nobody steps in the dark: raise `DARK_STEP_GOLD_GROWTH`.
- Everybody does: raise `SEAL_BOSS_HP_PCT`.
- Always lit: `LANTERN_LAND_OIL` to 0.
- Whole mode too hard or easy: `ROAD_FOE_SCALAR`. The +12% trial cost several points against the shipped +8%, so move it in small steps.

Then rerun the simulation:

```bash
./mvnw -q -Dtest=SiegeMapSimulation -DargLine="-Dsim.runs=300 -Dsim.policy=MIXED -Dsim.mode=STANDARD" \
  -Dsurefire.failIfNoSpecifiedTests=false test 2>&1 | grep "^SIM"
```

## 7. Known limits

- **Runs are longer.** The mixed bot fights 14.8 times a run, against 9.3 before. Part is the bot choosing fights, but expect longer sessions. This is the thing I would watch first.
- To pay for the extra fights, foes past the opener have 8% more health and damage, and battles give less XP (25 to 16, Elites 50 to 36). Battlegrounds and saves already in progress get this too, and Battlegrounds was not simulated.
- The new generator changes the current week's Weekly map. Release on a Monday.
- Weekly and Battlegrounds need an account, so I could not open them in a browser here. Weekly fairness is covered by a Java test.
- On a 320px phone the table scrolls: the far rows fade under the boss's strip.
- Stops (camp, caravan, broker) keep their old screens in landscape and desktop, so the dock is only on the map there.

## 8. For Reed: running it

```bash
cd /home/user/SiegelingTCG
PORT=8080 ./mvnw spring-boot:run        # no Firestore needed for a guest run
```

Open `http://localhost:8080/siege`, choose Siege, a SiegeKnight and a warband, and begin. The map is the first screen. Use a 390x844 touch viewport first. The first row is always a face-up fight; the lantern and the dark start after it.

Checks, with the server up:

```bash
SIEGE_URL=http://localhost:8080 SIEGE_SHOTS=/tmp node tests/siege-map-navigation-check.cjs   # real server, real taps
node tests/siege-map-hud-portrait-check.cjs    # dock and rotation, injected state; rewrites output/, so restore it
./mvnw -q -Dtest=SiegeMapNavigationTest test   # the rules
```

Pictures are in `img/`: `before-*` and `after-*`, all of the running build.
