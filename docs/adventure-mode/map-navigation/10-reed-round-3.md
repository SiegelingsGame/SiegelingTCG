# Siege map navigation: Reed's round 3 grades

From Reed, for Peter, Tony and the owner. Graded on commit 4c3064f8, on a real local server as a guest, with the same rubric and reference games as `04-reed-grades.md` and `07-reed-round-2.md`.

## 1. Verdict

**Ship with small fixes. 7.9 out of 10,** up from 7.4 in round 2, 6.3 in round 1 and 3.6 for the old game.

Nothing scores below 7. It sits just under the rubric's clean "ship" (8 or more). The boss's table works, and all eight of my round 2 bugs are gone. Fix the three items marked **before release** in section 7. Two of them hide the best part of the new stop from the player.

**Do not start a round 4 yet.** Put this in front of real players first (section 8).

| Criterion | Weight | Old game | Round 1 | Round 2 | Round 3 |
|---|---|---|---|---|---|
| 1. Path decision depth | 20% | 4 | 6 | 8 | **8** |
| 2. Tension and attrition | 15% | 3 | 6 | 7 | **8** |
| 3. Atmosphere and diegesis | 20% | 3 | 7 | 8 | **8** |
| 4. Stop surprise and ritual | 15% | 3 | 6 | 7 | **8** |
| 5. Clarity on a phone | 10% | 6 | 7 | 7 | **8** |
| 6. Polish and juice | 10% | 3 | 6 | 7 | **8** |
| 7. Fit with Siegelings | 10% | 4 | 6 | 7 | **7** |
| **Weighted total** | | **3.6** | **6.3** | **7.4** | **7.9** |
| FAB integration (separate) | | 5 | 7 | 8 | **8** |

## 2. What I did

- **Phone 390x844, won at the table:** walked Land 1, won a stake, used the stronger card in a fight on screen, beat the boss and reached the second table.
- **Phone 390x844, lost at the table:** lost a move, beat the boss without it, then walked Land 2 to its last camp with two of three Siegelings down.
- **Tables at 320x568, 844x390 and 1920x1080,** boss fights at the first two, and the fullest tray at three sizes.
- 150 fresh Lands counted, and 4 x 240 runs of Tony's simulation.
- Map steps, trays and table buttons were mostly real taps. Most fights were settled by a helper through the game's API, so I am grading the map and not how the fights feel.

## 3. The boss's table

**Is it a real choice or an obvious yes?** Both, depending on the Land.

- **Land 1: an obvious yes.** It is 4 in 5, the prize is permanent and a loss is temporary. There is nothing else to decide, because the one thing on sale costs 80 gold and only 7 of 47 test runs had that much. That is fine as a lesson. It is not yet tense.
- **Land 2: a real choice.** I arrived with 155 gold and two of three Siegelings down. Safer odds cost 40, the bigger prize 80, and reviving one Siegeling at camp costs 35 or 70. I stopped and did the sum. I bought the odds and kept the rest.

**Does it read at a glance?** Yes. Five tokens with ticks and a cross, "4 in 5", then a green box and a red box with the exact numbers: "Both copies: 8 → 12 dmg, still 2 AP" and "Bram keeps both. Beat Bram to get them back" (`img/reed-round3/01-table-first-and-second.jpg`). I needed no help text. All of it fits at 320x568 (`11-table-320.jpg`).

**Is the draw good?** Yes. A light runs along the tokens, slows and stops in about 2 seconds, and a tap skips it. The loss is the best frame in the mode: the card turns grey, the black token swells and the boss says "Finders keepers. Come and get it." (`02-table-won-and-lost.jpg`).

**Is the loss felt?** At the table, yes. After it, no. Back on the map **nothing shows that the boss holds your move** (`03-after-a-loss-map-shows-nothing.jpg`). You learn it only by tapping the boss's head, or in the tray just before its fight.

**Is getting it back felt?** **No.** I beat the boss with one Siegeling standing and the game never told me my move had returned (`04-move-returned-but-not-shown.jpg`). The server does write the line, but a level-up replaces it with its own. I logged 13 boss wins before the last Land, and a level-up came first in 11. The move really is back in the deck each time.

**Is the gap to Inscryption closed?** Mostly narrowed, not closed. You now risk a card you own against someone who mocks you. Inscryption still wins on place: its campfire is a scene. Ours is the level-up screen with a small boss's head in the corner.

**Is paying worth it?** Gold now has somewhere to go, but I could not confirm that paying beats a free stake.

| Habit (240 runs each, good to about 5 points) | Win |
|---|---|
| Never use a table | 83.8% |
| Go there and walk away | 77.1% |
| Stake, pay nothing | 87.9% |
| Pay | 85.4% |

Tony's 700 runs put paying 3 points ahead of a free stake, which is also near noise. Walking away is costly in both, so a player should know the odds **before** travelling there. The map tray does not give them.

## 4. Scores and what I saw

**1. Path decision depth, 8 (same).** The table gives each Land a face-up place to aim for, and it stood at the end of a side road in all 150 Lands I counted. "Squire Bram gains Nothing" is a clear reason to take one. Not a 9: the first row is still two to four identical Battles, and one of my routes was two caravans in a row.

**2. Tension, 8 (was 7).** A lost move changes the next several fights and a level-up does not heal it. That is the slow harm Darkest Dungeon does well. Gold is now pulled between the table and reviving the fallen. Not a 9: Land 1 is still gentle, and the loss goes out of sight.

**3. Atmosphere, 8 (same).** The boss has new lines at the table and they are good. The place itself is plain, and a boss still opens each Land with the same line.

**4. Stop surprise, 8 (was 7).** This is the first stop that asks something of a card you own and then makes you wait for the answer. One per Land is about right. Other stops still mostly pay out.

**5. Clarity on a phone, 8 (was 7).** Light and scout now share a row, and the fullest tray fits at 320x568 and 844x390 (`09-trays.jpg`). Every number at the table is on screen. Not a 9: there is one more thing to learn, and the tutorial never mentions the table.

**6. Polish, 8 (was 7).** In round 2 I said three bugs were holding this at 7. All three are fixed. The draw is a proper beat. The clipped card in section 7 is new, but only on a sideways phone.

**7. Fit with Siegelings, 7 (same).** Half of this improved. Each Land now owns its roads, and the counts back it up: about 18 cards in a Land of shortcuts, 21 at a Crossroads, 25 on Winding roads. I felt the change going from Gloamwood to Rootwild (`05-nine-lands.jpg`). I still could not tell a Crossroads from Winding roads without the label. The other half, who you brought, is still one scout per Land.

**FAB, 8 (same).** The table uses the dock properly: "Walk away" left, "Stake it 120" right, with the price on the button. Desktop and landscape fights still use the old bars.

## 5. My round 2 list, checked

| Design item | Now | Evidence |
|---|---|---|
| Gold needs a pull | **Mostly fixed** | A paying bot spends 155 a run at tables. Whether it pays off is unproven. In Land 1 there is usually nothing it can buy. |
| Roads tied to each Land | **Mostly fixed** | Three outlines, tied to Lands. Two of them look alike. |
| Land 1 too safe | **Partly** | See below |
| A stop that risks a card | **Fixed** | Section 3 |
| A reason for side roads | **Fixed** | Gold with no seal, and the table at the end |

**Land 1 still feels too safe for a careful player.** On my winning route the party stayed at about three quarters health or better, and the camp put it back to full. Only the boss hurt it, taking one Siegeling down. In my runs 10 to 19% of parties fell below 60% health there, against 8% before. I would not raise the damage again to fix it. Tony's test at 20% cost players who skip tables 7 points, and a new player should live through their first Land. The table can carry the danger there instead, once its loss stays visible.

| Bug | Now |
|---|---|
| 1. Coin and seal land in the corner in Lands 2 and 3 | **Gone** (`06-dark-step-fixed-lands-2-and-3.jpg`) |
| 2. Scout lands on the wrong card | **Gone** (`07-scout-fixed.jpg`) |
| 3. Boss's line covers the battle text | **Gone.** It speaks first, then the moves run. |
| 4. Warning ignores the fallen | **Gone.** "2 of 3 Siegelings down. A camp can revive them for gold." |
| 5. Fullest tray cut | **Gone** |
| 6. Smith's price missing | **Gone.** "An upgrade costs 30 gold. You have 15." |
| 7. Camp trader off screen | **Gone.** It has its own row. |
| 8. Victory header in three columns | **Gone** |

## 6. The coordinator's questions

- **The "S" in the dock:** not a bug. The dock does this for every menu opened from it, and the lantern's tray did the same in round 2. It does look odd beside card trays, which keep the knight's face.
- **"1 OF 2 COPIES":** a little unclear until you pick the card. Then the red box explains it: "Vex keeps one. The other copy stays with you." "Stakes 1 of your 2" would say it at once.
- **Four blocks in the boss's tray:** fine. What it holds comes first, and nobody has to read this tray in a hurry.
- **Pay buttons:** clear. Bought is solid gold, available is dark, too expensive is dimmed and says so. The price also joins the "Stake it" button.

## 7. What is left, ranked

### Plain bugs and small fixes for Tony

1. **Before release: tell the player their move is back.** Give it a line that a level-up cannot replace. Best is the card itself, in colour again, on the way out of the boss fight.
2. **Before release: show on the map that the boss holds a move.** A small card beside the boss's head would do.
3. **Before release: the won card is shrunk and clipped at 844x390.** The badge reads "TRONGER FOR GOO" (`08-landscape-win-card-clipped.jpg`). The result card's strip is only 111px wide.
4. Put the odds and prices in the table's map tray, since walking away wastes the stop.
5. At the broker on a 390x844 phone, the warning that a swap loses the held move sits partly behind the dock until you scroll (`10-swap-warning-smith-camp.jpg`).
6. Name the table in the tutorial, in the same step as shortcuts and side roads.
7. At 320x568 the tick covers the end of "Your only copy".

### Design for Peter, only after real players

1. **Make the table a place.** The boss across from you, your card between you.
2. **Something small to decide at the first table,** when nobody has 80 gold.
3. **Let who you brought change the road** more than once a Land.
4. **Separate Crossroads from Winding roads** by eye.
5. **The boss plays your held move against you.** Peter's own idea, and still the best one waiting.

## 8. Round 4, or players?

**Players first.** What is left is either a small fix or a question of taste that another round of grading cannot settle. A round 4 now would probably move the score by a few tenths. Five people on phones would tell us more. Fix items 1 to 3, release, then watch.

## 9. Pass or fail

| Check | Result |
|---|---|
| Held move after a reload | **Pass**, on screen |
| Held move back in the deck after the boss | **Pass** in all 17 wins I logged, but not shown (section 3) |
| Swapping out the owner | **Pass** in Tony's tests. On screen I saw the warning, partly hidden on a phone, and did not make the swap. |
| Owner evolving, run ending | **Pass** in Tony's tests, which I ran. Not seen on screen. |
| A round 2 save | **Pass** in Tony's test with a real saved run. Not loaded in a browser. |
| Hidden types in responses | **Pass.** 1,021 face-down cards, nothing leaked. |
| Browser check at five sizes | **Pass**, Tony's script against my server |
| Siege, Campaign and Gauntlet tests | **Pass.** 446 tests, no failures. I did not run the full suite. |
| Tutorial | **Pass.** Tapped through to the end at 390x844. |
| Endless | A run starts. Not played. |
| Weekly, Battlegrounds | **Not checked.** They need an account. |

## 10. Only a person on a phone can settle

1. Does anyone ever walk away from the table? If nobody does, it is not a choice.
2. Does losing a favourite move feel exciting or unfair?
3. Do people pay, and which of the two things do they buy?
4. Is Land 1 too easy for someone who has never played?
5. Is the sound of the draw right? I cannot hear it.
6. How long does a run take, and do they start another?
