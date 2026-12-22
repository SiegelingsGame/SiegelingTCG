# 08. Peter: plan for round 3

Written against the shipped build (`54a7bc12`). It answers the five design items in section 6 of [07-reed-round-2.md](07-reed-round-2.md). No game code changed. All tests ran in a scratch copy, played by Tony's simulation bot. A difference of under about 5 points between two runs of 240 is noise, and I treat it as such.

## 1. The short version

One new stop answers three of the five items. **Each Land gets one boss's table.** The boss picks three of your moves. You may stake one, with the odds lying face-up in front of you.

- **Win:** both copies come back with half again the power, at the same AP.
- **Lose:** the boss keeps both copies. Beat the boss and you get them back.
- **Gold makes it safer.** Each payment turns one black token gold. That is the thing to save for.

The table stands at the end of a side road, so it is also a reason to take one. Two smaller changes cover the rest: each Land owns its road type, with a new outline for each, and Land 1 fights hit harder.

| | Item | Answer | Where |
|---|---|---|---|
| 1 | Risk a card you own | The boss's table | Section 3 |
| 2 | Gold needs a pull | Paying to improve the odds at the table | Section 3 |
| 3 | A reason to take a side road | The table is on one, and the boss cannot see side roads | Section 4 |
| 4 | Roads that belong to a Land | Each Land has one road type, and each type its own outline | Section 5 |
| 5 | Land 1 is too safe | Harder hits in Land 1 only | Section 6 |

I put the card stop above gold, the reverse of the order I was given. Gold has no pull because nothing on sale matters much. The table creates the thing worth buying, so it has to be designed first.

## 2. What the tests said, before the designs

I built rough versions of every idea in the scratch copy and dropped the ones that failed. The two groups below use different maps, so compare within a group.

**On the shipped roads, 240 runs each**

| Version | Win | Unspent gold | Land 1 runs that fell below 60% health |
|---|---|---|---|
| Shipped build | 85.4% | 269 | 8% |
| Table on the map, never used | 85.0% | 253 | 5% |
| Win a **third copy**, paying for odds | 78.8% | 108 | 13% |
| Win **one fused card with double power**, paying for odds | 80.4% | 116 | 10% |
| Win a **named upgrade**, paying for odds | 84.6% | 117 | 11% |
| Boss starts every Land with one stop sealed | 87.1% | 245 | 5% |
| Land 1 foes hit 30% harder | 78.3% | 214 | 28% |
| Land 1 foes hit 30% harder with 20% more health | 72.5% | 193 | 29% |

**On the new roads, side roads unseen, 360 runs each**

| Version | Win | Unspent gold | Land 1 below 60% health |
|---|---|---|---|
| Walk away from every table | 81.1% | 235 | 10% |
| Both copies come back 50% stronger, no gold spent (3 in 5) | 76.9% | 217 | 14% |
| The same, paying for better odds | 83.9% | 110 | 13% |
| The same, plus Land 1 foes hitting 25% harder | 76.1% | 97 | 22% |

In that group, losing a stake also gave the boss a seal.

**The full plan: new roads, side roads unseen, no seal on a loss, Land 1 foes hitting 20% harder. 360 runs each**

| Habit | Win | Unspent gold | Land 1 below 60% health | Beat the first boss |
|---|---|---|---|---|
| Walk away from every table | 73.9% | 219 | 19% | 99% |
| Stake with no gold spent | 73.9% | 202 | 24% | 97% |
| **Pay for better odds** | **84.7%** | **106** | 16% | 99% |
| Pay, short roads only | 63.3% | 100 | 12% | 93% |
| Pay, long roads only | 83.6% | 129 | 20% | 98% |

What I take from this:

- **The prize has to beat the stop it replaces.** A table costs you a fight or a cache. A third copy and a fused card both looked good on paper, and neither paid for itself.
- **In the full plan, gold is worth carrying.** A free gamble came out level with walking away, so it is a real choice and not a trap. Paying came out about 11 points ahead. The true gap could be anywhere from about 5 to 17, and Tony should confirm it.
- **A loss should not also give the boss a seal.** With the seal, the free gamble came out 4 points below walking away. Without it, they were level. Both gaps are within noise, but the screen also has one thing less to explain.
- **Opening with a sealed stop does not make Land 1 harder.** The bot simply takes fewer dark steps. I dropped it.
- **Harder hits do make Land 1 dangerous.** Extra foe health on top mostly loses runs: 12% of parties died to the first boss or before it.
- **A player who ignores the tables has a harder game than today,** about 74% against 85%. That comes from the harder first Land and perhaps the new roads, which seemed to cost about 4 points on their own. Check the roads first.

**Where the rough version differs from the design below:** the bot staked only damage moves, always its best one. It could stake the same move again at the next table, and it had no minimum deck size. The rule that a move is marked only once will bring the paying figure down a little.

## 3. The boss's table (items 1 and 2)

![The table at 390x844, after a loss, and at 320x568](img/peter-r3-table-mock.jpg)

*The mock uses the real card picker, dock and card faces from the level-up screen, with sample art. All the new parts fit at 320x568 and 844x390. The upgrade badges cover part of the card's name, as they do on today's level-up screen.*

### What the reference games do

- **Inscryption's campfire** strengthens a card, and you may push your luck with the same card. In Kaycee's Mod the first warm-up is safe and the second has a 50% chance of the card being eaten ([map node guide](https://sites.google.com/view/kaycees-mod-general-info/tips/map-nodes)). The odds in the main story are quoted differently by different players (**unverified**).
- **The mycologists** fuse two copies of one card. **The sacrifice stones** move a power from one card to another and destroy the first. **Goobert** copies a card, often with a random change. Each works on something you already own, so you know its worth.
- **Teeth buy pelts, and pelts buy cards** at the trader, with golden pelts paying out in rare cards ([forum thread](https://steamcommunity.com/app/1092790/discussions/0/4522262234241413820)). Currency matters there because it leads to one memorable thing.
- **Slay the Spire's card removal** costs 75 gold and rises by 25 each time ([The Merchant](https://slaythespire.wiki.gg/wiki/The_Merchant)). It is always worth something, so gold is always worth something.

My reading of why the campfire works: the player chooses the card, the danger is in plain sight, and the worst case is a loss you remember. No designer quote I found confirms that.

### The design

**Where.** One per Land, face-up from the start, on a card that a side road leads to in rows 2 to 4. Ordinary roads reach it too. The boss never seals it.

**What is offered.** The boss names three of your moves, the strongest that qualify, from different Siegelings where it can. A move qualifies if:

- it is a damage, heal or shield card (no Evolution, signature, knight or draw cards);
- its owner is alive and keeps at least one other move;
- the deck keeps at least 6 cards without it;
- it does not already carry a boss's mark.

If nothing qualifies, the stop pays 15 gold and the boss says it is not interested. Whatever happens, the party earns the 10 XP of a good event, as it did in the tests.

**The stake is every copy of that move,** usually two. A player thinks "my Ambush", not "copy two of my Ambush", and level-ups already treat it that way.

| | |
|---|---|
| Win | Every copy comes back with **half again the power** (8 becomes 12, rounded up) at the same AP, and carries the boss's mark. A marked move cannot be staked again. |
| Lose | The boss keeps every copy **until you beat it**. Then they return to your deck. |
| Odds | Five tokens, face-up: three gold, two black. **3 in 5.** |
| Pay 40 gold | One black token turns gold: 4 in 5. |
| Pay 80 more | The last one turns: a sure thing. |

A sure thing costs 120 gold. Runs earn about 400, so a player can have it at one table, perhaps two, if they skip other shopping. The simulated player, buying what it could afford, spent about 160 a run at tables and ended with about 106.

**Screen.** Left wing "Walk away", right wing "Stake it". The odds, both outcomes and the price are on screen before the right wing is lit. Tokens carry a tick or a cross as well as a colour.

| Place | Text |
|---|---|
| Map tray | **The boss's table.** "Squire Vex will play you for one of your moves. 3 in 5, or better if you pay." |
| Gold outcome | **Gold: 50% stronger.** "Both copies: 8 → 12 dmg, still 2 AP." |
| Black outcome | **Black: Vex keeps both.** "Beat Vex to get them back." |
| Pay button | "Turn a black token gold · 40" |
| After a loss | "Vex holds Forgeclaw Ambush ×2. Beat Vex and they come back." This line also joins the boss's own tray. |

**What the boss says.** Three new lines each:

| Boss | Offer | You win | You lose |
|---|---|---|---|
| Squire Vex | Bet one you would miss. | Hey! That was mine already! | Finders keepers. Come and get it. |
| Squire Odo | Play sitting down. Best kind. | Fine. Take it. Yawn. | I will keep it warm for you. |
| Squire Bram | I know one game. This one. | Oh. Well done, you. | It is behind me now. Like everything. |
| Dame Cressida | Something dear to you, please. | How rude of you to win. | It suits me better, dear. |
| The Fallen Knight | I lost mine at a table like this. | Keep it longer than I did. | Now you know how it felt. |
| Ser Malachar | Lay it down. | It will not save you. | You know where to find it. |
| The Hollow Warden | Put it where the fire was. | It still has some warmth. | Cold hands hold it now. |
| Umbral Titan | Small thing. Show me. | Take it. I have plenty. | Mine. |
| Siegelord Vareth | Wager what you lead with. | Good. Bring it to me. | You armed me yourself. |

### Viability

| Piece | Files |
|---|---|
| New `NodeType.TABLE`, placed when a Land is entered, on a derived seed like `lands-v1` | `NodeType`, `SiegeService.enterNextLand`, `SiegeContentService.labelFor`, `SiegeScore.routePoints`, `SiegeWatch.Sign.of` |
| Open, pay, stake, leave; held cards; the return on a boss win | `SiegeService` (model it on the smith), `SiegeRun`, `SiegeController` |
| Never sealed, never changed by a neighbour or a Rift | `SiegeWatch.chooseSeal`, `SiegeContentService.partNeighbours`, `SiegeLand.themeMap` |
| The screen: the level-up picker with a token row and a pay button | `adventure.html`, `adventure.js` (`renderAmpChoice`, `STOP_WINGS`), `adventure.css` |
| Lines and icon | `siege-board.js` |

- **Old saves** get their first table when they enter their next Land, because placement happens then. Held cards are a new list in the save; missing means empty.
- **Weekly:** decide the token draw from the run seed and the Land, as a number from 1 to 5 that wins if it is no higher than the gold tokens. Everyone faces the same draw, and reloading cannot change it. Save as soon as the stake is made.
- **Leaving the warband:** if a Siegeling is swapped out while the boss holds its move, the move goes with it. The swap screen has to say so.
- **Extracting a team** must hand held cards back first, or a saved veteran loses them for good.
- **Tutorial:** it uses its own mock run, which has no table. Check it still completes.

**Cost:** the largest piece of the round, about half of it. **I would drop it if** testers walk away from more than two tables in three, or if paying does not beat walking away once Tony has 700 runs of each.

## 4. A reason to take a side road (item 3)

**Elsewhere:** a detour works in these games when you can see what you would be going for. Inscryption and Slay the Spire both show the type of every stop, so a longer route always has a visible reason. Our side road offers one more stop, usually unknown, and says only that.

**The design is one rule: the boss watches the road ahead, not the side roads.** A dark step along a side road still pays its gold but gives no seal, and cannot get a stop sealed. The other reason is the table, which a side road always leads to.

| Tray | Now | Round 3 |
|---|---|---|
| Ribbon | "Side road: 1 stop more" | "Side road: 1 stop more, unseen" |
| Cost half of the deal | "Squire Vex gains 1 seal. +12% health, +1 attack, and it may seal a stop ahead" | "Squire Vex gains **nothing**. It cannot see side roads." |

This replaces text and adds no block. In 240 runs the bot took side roads about twice as often (0.26 to 0.41 a Land) and won as often as before (85.8% against 85.4%).

- **Files:** `SiegeService.stepInTheDark` (skip the seal when both cards share a row), `darkPreviewHtml` in `adventure.js`, one line in the tutorial.
- **Cost:** small. **Drop it if** side steps pass one per Land, which would mean seals have become optional.

## 5. Roads that belong to a Land (item 4)

![Emberfall, Ironhold and Tideglass, drawn by the real board](img/peter-r3-roads-mock.jpg)

*The real board code at 390x844, with roads drawn by a changed `SiegeRoads`. The "Event" card marks where the table would stand. The stop types and bosses are samples.*

**Elsewhere:** Slay the Spire generates the map of all three acts the same way ([map guide](https://kosgames.com/slay-the-spire-map-generation-guide-26769/)). Its acts differ by enemies. We can do better cheaply, because our road types already exist.

| Road type | Outline | Cards | Stops | Lands |
|---|---|---|---|---|
| **Land of shortcuts** | Thin: 2 and 3 across | About 18 | 6 to 9 | Emberfall, Zephyr Reach, Stormspire, Gloamwood, Aurora Expanse |
| **Crossroads** | An hourglass with a two-card waist nobody can skip | About 23 | 6 to 10 | Ironhold, Frostveil, Dreamfold, Dawnhaven, Obsidian Grove |
| **Winding roads** | Wide: 3 and 4 across | About 25 | 6 to 10 | Tideglass, Rootwild, Hollow March, Venomfen, Gilded Hollow |

- **The Badlands** fits any type.
- **Every Land keeps a 6-stop way out,** as the owner asked. I left the longest road at 10.
- **How the match is made:** a run already deals its three road types up front. When a Land is entered, choose it from the Lands that own the type already on the map. No map has to be redrawn, the three types still each appear once in a run, and old saves keep their roads. A Rift picks from the same group. If no live Land fits, fall back to today's roll.
- **It works:** 300 draws of each type never needed the fallback map. The average draw took 2 to 8 ms, the worst 90 ms. There were 111, 214 and 269 different layouts. Nothing overlapped at 390x844, 320x568 or 844x390. Thin Lands need the limit on one-exit cards raised from 2 to 3.
- **Weak point:** Crossroads always came out with the same number of cards per row, though its links differed. One Land of each type per run hides this. Endless will show it.

**Files:** `SiegeRoads.attempt` and `sound`, `SiegeLand` (one new field and a filter in `roll`), `SiegeRoadsTest`. The counts of shortcuts and side roads stay as they are, so `leanOf` still reads old saves. **Cost:** small to medium. **Drop the waist if** players feel funnelled there; keep the tie to Lands either way.

## 6. Land 1 is too safe (item 5)

**Elsewhere:** in Slay the Spire and Darkest Dungeon, damage from an early fight is still with you in the next one, so early mistakes count. With full heals at level-up, ours often is not.

**The design:** foes in Land 1 hit **20% harder**, from the second fight on. The opening fight has its own fixed numbers and does not change. No extra health, no new rule and no new text.

It works with full heals because it makes each fight matter while it lasts. The table adds the second kind of danger: a held move is a loss that levelling up does not heal.

- **Files:** one number in `SiegeTuning`, applied beside `ROAD_FOE_SCALAR` in `SiegeService.startNodeBattle`.
- **Cost:** very small. **Drop it to 10% if** more than 5% of parties die in Land 1.

**Level-up healing.** `LEVELUP_HEAL_PCT` stays at 100 and nothing here depends on changing it. Partial heals would make damage carry from one fight to the next, so camps and the short road would matter more. If the owner chooses them, remove the 20% first and test again. I did not test the two together.

## 7. Trays: what goes to make room

| Tray | Change |
|---|---|
| Dark card | The light row and the scout row become **one row with two buttons**: "Light 3 cards · 1 oil" and "Fern looks at this one · free". This removes the fourth block. |
| Dark card on a side road | The cost half gets shorter. No new block. |
| Table | Name, one sentence, "Leads to". The same as a smith. |
| Boss | One line, only while it holds a move. |

No usual tray gains a block, and the four-block tray that Reed saw one time in five should be rare. On a phone each half of the merged row must stay at least 44px tall.

## 8. Balance: the range I want, and how to test it

| Measure | Target |
|---|---|
| Mixed roads, paying at tables | 80 to 85% |
| Mixed roads, never using a table | 74 to 80% |
| Short road | 62 to 70%, and at least 10 points below long |
| Long road | 80 to 86% |
| Paying at tables beats walking away | by 4 to 10 points |
| Staking with no gold | within 4 points of walking away |
| Unspent gold, mixed | under 150 |
| Parties beating the first boss | 95% or more |
| Runs that fall below 60% health in Land 1 | 15 to 30% |

**How:** teach the bot three table habits (walk away, stake free, pay first). Run 700 of each on mixed roads, then short and long with the paying habit. If walking away lands under 74%, lower the Land 1 bonus from 20% to 10% first. If paying still leads by more than 10 points, raise the prices to 50 and 100.

**Also test:**

1. A held move comes back after the boss, after a reload, and after an extraction.
2. A marked move still behaves in a battle where its owner evolves.
3. No hidden type reaches the browser. The table is face-up, so its type is allowed.
4. Two Weekly runs with the same choices get the same table and the same draw.
5. The tutorial completes.

## 9. The line

**Build now, in this order:**

1. The boss's table.
2. Side roads unseen.
3. Road types tied to Lands, with the three outlines.
4. Light and scout merged into one row.
5. Land 1 foes hit 20% harder. Do this last, once the rest is measured.

If time runs short, cut from the bottom.

**Later:**

- The boss plays your held move against you in its fight. This is the best idea I am leaving out: it is close to Inscryption's spirit, but it needs new combat work.
- A second kind of table, such as moving a named upgrade from one card to another.
- Named roads for each Land, such as lava tubes or tidal flats.
- Table prices that rise in Endless. Watch unspent gold there first.
- Partial heals, if the owner wants them.

## 10. Where I expect Tony to argue

1. **"Losing a move feels bad."** It is meant to sting, but it is chosen, its odds are shown, and it can be won back. If testers quit there, make the first table of a run 4 in 5.
2. **"Paying is too good, so everyone must do it."** It may be: 11 points is above my own target. The prices are the first thing to raise. It still competes with recruits, oil and the smith for the same gold.
3. **"A new stop type is a lot of code for one stop."** An Event could carry it, but the token row and the picker need their own screen anyway, and a type of its own gives it an icon on the map.
4. **"Unseen side roads are too generous."** There are two to four in a Land, and each costs a stop. The bot gained nothing measurable.
5. **"Tying Lands to types means fewer Lands can follow each other."** Each group has three or four ordinary Lands that are live in the repo's list. Venomfen and Dawnhaven are off in that list; the live dashboard may differ.
6. **"Thin Lands have fewer choices."** Fewer cards, but the same choices per card: 2.1 in all three types.
