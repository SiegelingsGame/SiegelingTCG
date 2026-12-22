# Siege map navigation, round 3: what was built

From Tony, for Reed, Peter and the owner. It answers `08-peter-round-3.md`. All five items are built and committed. Nothing was cut.

| | Item | State |
|---|---|---|
| 1, 2 | The boss's table: stake a move, spend gold on it | Built |
| 3 | Side roads the boss cannot see | Built |
| 4 | Each Land owns its kind of roads | Built |
| | Light and scout in one row | Built |
| 5 | Land 1 foes hit harder | Built, at 10%, not Peter's 20% (section 6) |

## 1. Settled with Peter

| Peter's plan | What we agreed |
|---|---|
| 120 gold makes the table a sure thing | **No table is ever certain.** 4 in 5 is the most gold can buy. |
| Pay 40, then 80 more, both for better odds | **Two different things to buy.** "Safer odds" (40) turns one black token gold. "Bigger prize" (80) makes a win 75% stronger instead of 50%. Buy either, both or neither. Gold is taken only when you stake. |
| The first table is like the others | **Land 1's table starts at 4 in 5,** so a new player's first one usually goes well. Only the bigger prize is sold there. |
| Crossroads always pinch in the same row | **The two-card waist can sit low, in the middle or high.** |
| A held move goes if its owner leaves | It comes back even if the owner evolved or fell. It is lost only if the owner is swapped out, and the swap screen says so first. |

**My own changes:**

- **No move is picked for you.** "Travel" on the map and "Stake it" at the table are the same button, so a double tap would have staked a move by accident.
- **The last move is safe.** If a Siegeling has only one kind of move, the boss asks for one of its two copies.
- **"Your only copy" and the other badges sit above the card,** so they no longer cover its name.
- **The table takes its place from an ordinary stop.** If the only card a side road leads to is its row's one fight, the fight moves next door, so the row keeps a fight.

## 2. The boss's table

One in every Land, face-up from the start, and at the end of a side road more than 8 times in 10. The boss names up to three of your strongest moves. Pick one, buy better terms if you like, and stake it.

- **Win:** every copy is stronger for good and carries a ◆. It cannot be staked again.
- **Lose:** the boss keeps it until you beat that boss. Its tray and its map card say what it holds.
- **Walk away:** free, and you still get the visit's XP.
- **Nothing to stake:** the boss pays 15 gold.

| Before | Paid | Won | Lost | The boss holds it |
|---|---|---|---|---|
| ![](img/round3/01-table-before.jpg) | ![](img/round3/02-table-paid.jpg) | ![](img/round3/03-table-won.jpg) | ![](img/round3/04-table-lost.jpg) | ![](img/round3/05-boss-holds-a-move.jpg) |

**The draw stays on the server.** It comes from the run's seed, so a reload cannot change it and everyone in a Weekly meets the same one. The browser gets the result only after the stake is saved. One limit: a Weekly player who plays the same week again can remember it, as with any seeded run.

**A held move survives** a reload, a save, the owner evolving or falling, ending an Endless run, and the last boss. Each case has a test.

## 3. Side roads the boss cannot see

A dark step along a side road pays its gold and gives no seal. The tray says "Side road: 1 stop more, unseen" and "Squire Vex gains Nothing. It cannot see side roads."

![](img/round3/06-side-road.jpg)

The test bot takes one about 0.3 times a Land, well under the one per Land at which Peter would drop the rule.

## 4. Each Land owns its kind of roads

| Kind | Outline | Lands |
|---|---|---|
| Land of shortcuts | Narrow, 2 and 3 across, 5 outlines | Emberfall, Zephyr Reach, Stormspire, Gloamwood, Aurora Expanse |
| Crossroads | Squeezes through 2 cards, 10 outlines | Ironhold, Frostveil, Dreamfold, Dawnhaven, Obsidian Grove |
| Winding roads | Wide, 3 and 4 across, 6 outlines | Tideglass, Rootwild, Hollow March, Venomfen, Gilded Hollow |

The Badlands takes any kind. Rounds 1 and 2 drew the links and took whatever outline worked, so a few outlines came up again and again. Now the outline is picked first and the links are drawn until they pass the checks. 300 draws of each kind gave 114, 249 and 267 different maps.

![](img/round3/07-land-of-each-kind.jpg)

**Every Land still has a 6-stop way out.** The longest road is 9 or 10 stops (8 at the least). Starting a run, with all three Lands drawn, took 10 to 72 ms on this machine.

## 5. Light and scout in one row

Two halves, side by side, each at least 44px tall. When nobody can scout, the light has the full row.

| 390x844 | 320x568 |
|---|---|
| ![](img/round3/08-light-and-scout.jpg) | ![](img/round3/12-light-and-scout-320.jpg) |

## 6. Balance

700 simulated runs per row. The test bot plays the rules on the server and picks its own roads. Each figure is good to about 3 points either way. These are the numbers for the committed build: its game classes are byte for byte the ones measured.

| Habit | Win | Aim | Unspent gold | Beat the first boss | Below 60% health in Land 1 |
|---|---|---|---|---|---|
| Never use a table | **84.1%** | 78% or more | 275 | 99% | 13% |
| Stake, pay nothing | **86.1%** | within 4 of never | 251 | 99% | 17% |
| Pay at tables | **89.3%** | 80 to 85% | 123 | 100% | 13% |
| Pay, short roads only | **72.0%** | 62 to 70% | 108 | 96% | 8% |
| Pay, long roads only | **90.1%** | 80 to 86% | 157 | 100% | 16% |

- **The table is worth using but not needed.** Paying is worth 5 points over never using it, inside Peter's 4 to 10. A free stake is worth 2.
- **Gold has a use.** A paying player ends with 123, against 251 to 275 for one who does not.
- **It is as hard as the live game** for a player who ignores tables (84% now, 83% before). Paying, short and long roads all end 2 to 4 points easier than Peter's range.
- **Land 1 is only a little less safe.** 13 to 17% of runs drop below 60% health, against 8 to 9% with the old roads and no harder hits. Peter wanted 15 to 30%.

**Why 10% and not Peter's 20%.** I measured 20% as well, 700 runs each:

| Land 1 foes hit | Never use a table | Stake, pay nothing | Pay | Land 1 below 60% health |
|---|---|---|---|---|
| **10% harder (committed)** | 84.1% | 86.1% | 89.3% | 13 to 17% |
| 20% harder | 77.4% | 83.4% | 84.4% | 17 to 19% |

20% is closer to Peter's ranges, but it costs a player who ignores tables about 7 points, just under the coordinator's floor of 78%, and the owner has not asked for a harder game. 15% should land between the two; I did not run it. It is one number, `FIRST_LAND_DAMAGE_SCALAR` in `SiegeTuning`.

**Walking away.** A bot that goes to every table and then leaves won 77.1%. Most of that gap is the stop it wastes by going there, so Peter and I use "never use a table" as the fair comparison.

`LEVELUP_HEAL_PCT` is still 100. The owner has not chosen.

## 7. Checks

- **Java:** the full suite on the committed build, 1,117 tests, none failing and one skipped, as before. New tests cover the table's rules, every held-move case, side roads, the outlines, and which Land gets which roads. A real round 2 save, made with the live code, finishes its Land and meets a table in the next two.
- **Browser:** `tests/siege-map-navigation-check.cjs` now plays the table (win, lose, pay, walk away, and what the boss holds), at 390x844, 360x740, 320x568, 844x390 and 1920x1080 against a real local server. All pass on the committed build.
- **Tutorial:** clicked through to the end at 390x844 and 320x568, no script errors.
- **Swap warning:** checked with sample data at three phone sizes. It pushed a button under the dock on a sideways phone, now fixed.
- **Already broken before this round:** the older browser checks `siege-anim-sprite`, `siege-lands`, `siege-lands-tutorial`, `siege-landscape-screens`, `siege-merc-at-stops`, `siege-mode-saves` and `siege-stun-telegraph` fail in the same way on the round 2 code. I left them.

| 320x568 | Sideways | Desktop |
|---|---|---|
| ![](img/round3/09-table-320.jpg) | ![](img/round3/10-table-landscape.jpg) | ![](img/round3/11-table-desktop.jpg) |

## 8. Not done, not checked, worth knowing

- **Nothing has been played on a real phone,** or by a person who did not build it.
- **Refresh after release.** A Siege tab left open from before the release cannot show a table. A refresh fixes it.
- **No going back without care.** The old server cannot read a save that has a table in it.
- **The Weekly's maps change** for runs started after the release. Runs in progress keep theirs.
- **Many starters have one kind of move,** so the first table often offers a single copy of it.

## 9. After Reed's round 3

Reed gave this build 7.9 and listed seven small fixes (`10-reed-round-3.md`). All seven are in. No mechanic or balance number changed.

| Reed's list | Now |
|---|---|
| 1. A returned move is never told | It comes first after the boss, on a screen of its own with the card in colour, and waits for a tap. A level-up or a reload cannot replace it. |
| 2. The map hides what the boss holds | A small grey card sits by the boss's head until the move is back. It covers no seal, name, eye or speech bubble at any size. |
| 3. The won card is cut off in landscape | Full size, badge whole. |
| 4. The table's map tray has no odds or prices | Both are in its text. No block added. |
| 5. The broker's swap warning sits behind the dock | The list scrolls the warning into view. |
| 6. The tutorial does not name the table | One line, with side roads. |
| 7. The tick covers "Your only copy" | The tick is part of the badge, which also says "Stakes 1 of 2" where one copy is at stake. |

| Move returned | Held on the map | Landscape win |
|---|---|---|
| ![](img/round3/13-move-returned-before-after.jpg) | ![](img/round3/14-boss-holds-on-map-before-after.jpg) | ![](img/round3/15-landscape-win-before-after.jpg) |
