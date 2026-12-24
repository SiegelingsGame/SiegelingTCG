# Sundile's review

## Round 1 (review only, no code changed)

### Score: 51 / 100

| Area | Points | Arena basic | Arena advanced | Siege | Landing tray | Overall |
|---|---|---|---|---|---|---|
| Knew what to do | 25 | 16 | 13 | 19 | 18 | **16** |
| Understood why | 25 | 11 | 9 | 14 | 15 | **12** |
| Nothing broke | 20 | 11 | 12 | 14 | 18 | **12** |
| Pace and wording | 15 | 4 | 4 | 6 | 9 | **5** |
| Could play alone | 15 | 6 | 5 | 7 | 8 | **6** |
| **Total** | 100 | 48 | 43 | 60 | 68 | **51** |

Overall is a judgement weighted to Arena basic and Siege, not an average.

Why so low: Arena teaches several rules wrongly, takes 71 steps, and has dead ends on small and landscape phones.
Siege is clearer to follow but never says how you lose.

### How it was checked
- Copy read against the engine. File and line are given for each claim.
- Arena basic walked with `tests/arena-tutorial-walk.cjs` at 390x844 (finished, no stalls), 320x568 (2 stalls, last seen at `t3-knight`, stopped by me before the end) and 844x390 (5 stalls, gave up in round 3).
- Arena advanced walked at 390x844 with a scratch copy of the walker.
- Siege walked at 390x844 as far as the broker (step 40 of 50), with a rough script of mine. The rest was read in code only.
- Landing Play tray opened on a 390x844 phone.
- **Not checked:** 1920x1080 anywhere, Siege at other sizes, the Siege steps after the broker on screen.
- The local server has no Firestore, so cards came from the files. The live site has different numbers: live Sundile is 9 HP, Speed 4 and Falcool is Speed 6, so **live, the enemy acts first in round 1**. Copy must not assume you go first.

### Step counts

| Tutorial | Steps now | Words, about | Target |
|---|---|---|---|
| Arena basic | 71 (plus 7 silent waits) | 1,730 | 30 to 34, under 750 words |
| Arena advanced | 28, about 20 of them a button tour | 520 | 8 to 10 |
| Knight pop-up tour, stacked on both | 5 or 6 | | 0 during a tutorial |
| Siege | 50 (plus 9 silent routes) | 1,910 | 30 to 34, under 900 words |

Paths: tutorial files are in `src/main/resources/static/js/`. Java files are in `src/main/java/com/sieglings/`.

---

## Arena: misunderstandings, worst first

### A1. "Moves spend energy." False. NEEDED
- Engine: a move's cost is a level you must reach. It is never spent (`service/BattleService.java`, `resolveBattleAction` comment). Only Strategies spend.
- Harm: players hoard energy and pass turns they could use.
- `row-confirm` now: "Tap **Confirm** to use the ability and spend its energy, or **Change Row**…"
  New: "Tap **Confirm** to hit this row, or **Change Row** to pick another."
- `row-target` now says "for a single energy cost". Delete that phrase.
- `first-options` now: "Each ability shows its effect, target and energy cost. **Free** abilities use zero energy. The weakness preview includes any bonus damage."
  New: "These are its moves. **Free** ones always work. Others need that much energy on your board. **Moves never use energy up**, so every Siegeling can use its best one."
- `play-mode-picker.js:23` now: "…build elemental energy, then spend it to break their board."
  New: "Connect your Siegelings notch-to-notch to power stronger moves and break their board."

### A2. "Energy piles up each round." False. NEEDED
- Engine: the pool is worked out again from the board (`service/EnergyService.java`, `recalculateEnergy`). One link is worth 1. It does not add 1 more every round.
- `t2-notches` now: "Facing notches form a **link**. Connected Siegelings generate energy each round while the link remains in place."
  New: "Two notches facing each other make a **link**. Same element: **+1 energy** while the link stands. It does not grow each round. More links, more energy."
- `t2-link-same`: cut. It repeats the line above and was skipped in every walk.

### A3. How you win and lose is not taught properly. NEEDED
- Engine: each player has 50 HP. A Siegeling's fall costs **its owner** 5 (Common), 6, 7, 8 or 10 (Legendary) (`model/GameState.java:188`). If your board is empty, enemy attacks hit your HP directly (`BattleService`, `enemyBoardEmpty`). At 0 you lose.
- The empty-board rule and "0 HP loses" are never said. `kill` only talks about knocking out the enemy.
- `kill` now: "Knocking out a Siegeling deals **Siege Damage** to its owner's HP. Rarer Siegelings deal more…"
  New: "When a Siegeling falls, **its owner** loses HP: 5 for a Common, up to 10 for a Legendary. That includes yours. **Empty board? Attacks hit you directly.** At 0 HP you lose."
- `hud` now: "Your **3×3 board** is below the opponent's. The bars show each player's **HP**, remaining deck and energy."
  New: "Your board is the bottom 3×3. **Bring the enemy from 50 HP to 0 to win.**"

### A4. Why most cells refuse a card. Never taught. NEEDED
- Engine: after your first Siegeling, a new one must link to a friend or touch a socket (`service/PlacementService.java:62-105`). Five Siegelings at most.
- Harm: in the first real match a card is picked, no cell lights up and nothing explains it.
- `t2-place` new: "Lit cells are the only legal ones. A new Siegeling must **link to a friend** or **touch a socket** on the edge."
- Add to the round 3 placement step: "You can have **5** Siegelings at most."

### A5. "The Knight's active is once per match." False for this Knight. NEEDED
- Engine: Squire Bob is `oncePerGame=false` (`service/TrainerCatalogService.java:138-141`). It comes back each round (`GameService.java:1490`). In the live data only 3 of 29 Knights are once per match.
- It also cannot be used in round 1 when you go first (`GameService.java:833`). The `knight` step sends the player there anyway. The tray then reads "Turn 1 starts with a Siegeling placement" and "Unavailable", after the player has already placed one.
- `knight`: cut from round 1. Teach the Knight once, in `t3-knight`.
- `t3-knight` now: "…has an active ability available. Tap **Knight**, then **Use Ability** on the right wing. Your Setup action count stays the same."
  The button on screen says **Choose Target**, not Use Ability.
  New: "**{Knight}** helps every round, starting in round 2. It costs no action. Tap **Knight**, then the **gold button**, then a friend."
  Release it when the ability is used, not when the tray opens. Allow a skip if there is no legal target.
- `adv-hud-knight` now: "The **active** can be used once and shows **Ready**…"
  New: "**Ready** means you can use it this round. A few Knights only get one use per match. Their card says so."

### A6. "A Deception springs later." False. NEEDED
- Engine: it happens at once, in your own Setup, and only if the enemy holds enough energy (`GameService.java` `castSpell`, about 797-815). Nothing waits face down.
- Harm: anyone from another card game will expect a hidden trap, and will wait for it.
- `t3-deception` now: "A **Deception** springs when its condition is met, and the number it prints is the **opponent's** energy, not yours."
  New: "A **Deception** works **right away**. Its number is energy the **enemy** must have, not you. Tap **{card}**."
- `t3-deception-set`: rename "Set the Deception" to "Play the Deception".
  New: "They have enough. Tap the **gold button**, then an enemy."
- Merge `t3-deception-energy` into it.
- Optional, UI: the card button verb is `Set` for these cards (`game.js:7970`, `7989`). `Play` would be truer.

### A7. How many things you can do in Setup. Half true. NEEDED
- Engine: actions = 1 + the energy you had **when Setup started** (`model/GameState.java:225-240`). Energy gained later this Setup adds none. Placing, evolving and playing a card cost 1 each. Claiming and the Knight are free.
- `setup` now: "…You get one Setup action plus one for each unit of energy in your pool." It comes before the player knows what energy is. Cut it.
- `t3-acts` now: "…Each Setup gives you one action plus one for each unit of energy in your pool. Tap the badge…"
  New, moved to the start of round 2: "This number is your **actions**: 1, plus 1 for each energy you **started** Setup with. Placing, evolving or playing a card uses one. Your Knight and claiming are free."

### A8. What going first stops you doing. Never taught. NEEDED
- Engine: the player who goes first can only place in round 1. No Strategies, no Deceptions, no Knight (`GameService.java:745`, `833`).
- Add to `endturn`: "In round 1 the first player can only place a Siegeling. Tap **End Turn**."

### A9. What a Strategy costs and when it comes back. NEEDED
- Engine: Strategies do spend. The energy is back at your next Draw (`GameService.java:568`). Until then your moves have less to work with.
- `t3-wipe` add: "Strategies **spend** energy. It comes back next round, so this battle your moves have less."
- First use of each word: "**Strategy** (a spell)" and "**Deception** (a trap)". The game's own card preview still says SPELL and TRAP.

### A10. Sockets keep paying. Never taught. Optional
- Engine: once a notch has touched a socket, that socket pays 1 for the rest of the match, even if the Siegeling leaves (`EnergyService` class doc, `GameState.mergeExternalSocketActivations`).
- This also explains why claiming works. `t3-claim` add: "Its sockets stay lit, but its links are gone."
- Its sockets are called "wells" in the Energy tray. Pick one word.

### A11. Why a move is grey. NEEDED
- The UI says "Need 1 more". No step explains it.
- `gate-row` or `t2-battle` new: "Grey move? You need more energy of that colour. If nothing is usable, tap **Pass**."

### A12. The claim lesson throws away the new evolution. Optional
- In the walk the player claims Raydile, evolved one round earlier, then clears the enemy board. They are left with one Squire Bud.
- New: ring a plain Fire Siegeling when there is one. Otherwise say: "Normally claim a weak one. Here Ashfall is worth it."

## Arena: things that break or hide

| # | What | Fix | |
|---|---|---|---|
| B1 | **844x390, `target`:** the tip covers the only enemy, the one you must tap. | Never place the card over a cell that can be tapped. Use the empty side. | needed |
| B2 | **844x390, `t3-pick`:** Only the top edge of Squire Bud shows in the hand panel. The rest is under the bottom bar, and the walker's taps hit nothing. The walk ended here. A player might tap the sliver or scroll. | Scroll the card into view on arrival. | needed |
| B3 | **844x390, `first-stack` and `status`:** tapping the enemy card did not finish the step after 6 tries. Only Skip got past. | Cut the steps (see the plan). | needed |
| B4 | **320x568, `badge-chip` and `badge-all`:** the Burn tag is below the screen, behind the dock. The ring is off the bottom. | Cut the steps. | needed |
| B5 | **`adv-cast-deception`:** after the card opens, the ring stays on the hand card hidden behind the tray. The hint says only "Cast Shatter Seal". The next tap is **Choose Target**. | Reuse the staged target from `t3-deception-set`. | needed |
| B6 | **`badge-burn-sheet`:** the tip says "Burn" while the ringed box says "Max HP Up". In the walk the first tag was Max HP. | Cut the step, or ring the Burn tag itself. | needed |
| B7 | **Every step that needs a tap also shows a green "Got it".** It does not finish the step. It only shrinks the tip. "Waiting for you" sits next to it. | On those steps, no green button. Show the action, such as "Tap Draw", and a small "Hide". | needed |
| B8 | **Knight pop-up tour** opens on top of the coach in rounds 1 and 3. Two tutorials, two counters, two styles. | Turn it off while a tutorial runs. | needed |
| B9 | **Burn chapter** outlasts the battle. Its last steps show on the next Draw screen. | Fixed by the cuts. | needed |
| B10 | Tips appear while the DRAW PHASE banner or the blur is still on (`hud`, `pick`, `t2-cost`, `t3-draw`). | Wait for the banner to end. | optional |
| B11 | The counter said 72 and jumped from 61 to the end. "Step 9 of 72" also puts people off. | Show chapters: "Round 1 of 3". | optional |

## Arena basic: proposed shape, about 32 steps

| Chapter | Keep | Cut or merge |
|---|---|---|
| Start (4) | `welcome`, `mulligan`, `hud` with the goal, `draw` | `phases` into `draw`; `mulligan-redraw`; `setup` |
| Round 1 Setup (3) | `pick`, `place`, `endturn` | `knight` moves to round 3 |
| Round 1 Battle (5) | `battle` (fastest first), `first-options`, `first-choose`, `target` with the weakness line, `kill` | `first-action-ready`, `first-actor`, `first-health`, `first-speed`, `first-action-badges`, `first-pass`, `first-next`, `matchup`, all Burn and badge steps, `preview-close` |
| Round 2 (9) | `t2-draw`, action count, `t2-pick`, `t2-place`, `t2-notches`, `t2-evolve`, `t2-evolve-place`, `t2-end`, one battle step | `t2-cost`, `t2-setup`, `t2-link-same`, `t2-evolve-pick`; `row-target` and `row-confirm` only when a row move is chosen |
| Round 3 (10) | `t3-draw`, `t3-pick`, `t3-link-combo`, `t3-deception`, `t3-deception-set`, `t3-claim`, `t3-wipe`, `t3-knight`, `t3-end`, `done` | `t3-energy`, `t3-combo`, `t3-energy-close`, `t3-strategy`, all `ashfall-*`, `t3-strategy-close`, `t3-acts`, `tools` |

- `place` new: "Notches are the coloured dots on a card. Point one at a **socket** on the edge to get **1 energy**. Tap the **gold cell**." NEEDED. "Notch" has no meaning to a new player yet.
- `target` new: "Tap a glowing enemy. **Weak** means +1 damage. **Strong** means 1 less." This replaces a 67-word step and a 50-word step. NEEDED
- `t2-evolve` new: "A Siegeling that has lasted **one whole battle** can evolve. **Raydile** needs **2 Fire**. Evolving does not use it up. Tap **Raydile**, then **Sundile**." NEEDED
- `battle` must not say who goes first. New: "The fastest Siegeling acts first, whoever owns it. When yours is up, its moves appear." NEEDED
- `done` new: a five-line recap. "0 HP loses. Links and sockets make energy. Moves never spend it, Strategies do. Fallen Siegelings cost their owner HP. Keep someone on the board." NEEDED
- Words to drop: "right wing", "tray", "dock", "survivors", "afflictions". Say "the button at the bottom right". NEEDED

## Arena advanced: proposed shape, 8 to 10 steps
- Now it names buttons. It teaches no new decision. NEEDED: cut `adv-hud`, `-action`, `-pass`, `-preview`, `-queue`, `-log`, `-energy`, `-speed`, `-sound`, `-quit`, `-close`. Keep one step: "Tap your Knight for **Hints**, the **Log** and **Energy**."
- Fill it with Shield, Burn and badges (moved from basic), combo points, claiming choices, sockets that stay lit, and reading a grey move. NEEDED
- `t3-link-combo` stays in basic but must say it plainly: "Different elements linked make a **combo point**, not energy." NEEDED

---

## Siege: misunderstandings, worst first

### S1. How you lose is never said. NEEDED
- Engine: you lose the fight, and the expedition, when **your Knight** falls. Each Siegeling that falls deals **5** to the Knight. With none left, foes hit the Knight (`adventure/SiegeCombatEngine.java:33-46`, `SiegeService.java:3493-3510`).
- The practice fight never hurts the Knight (`siege-tutorial.js:592`, `963`). It teaches the opposite by example.
- `passive` now: "Your SiegeKnight does not attack. He is the button at the bottom: the ring round him shows his **HP** on the left and his **Ultimate** charge on the right…"
  New: "This is your Knight. **If your Knight falls, the run is over.** Each Siegeling you lose costs the Knight **5 HP**. With no Siegelings left, foes hit the Knight directly."
- Make the practice fight take 5 from the Knight when a Siegeling falls. NEEDED, so copy and play agree.

### S2. The Ultimate looks quick. NEEDED
- Engine: it needs **20** charge (`SiegeBattle.java:24`). The practice needs 6 and is filled for you in round 2 (`siege-tutorial.js:86`, `983`).
- `endturn` now has 54 words on charge. New: "**End Turn**: foes do what they showed, then you draw a new hand. Unspent AP charges your Knight's **Ultimate**."
- `ultimate` add: "We filled it for practice. In a real run it takes **20** charge, so expect it once in a long fight."
- Show 20 on the practice bar.

### S3. "Fallen Siegelings come back." Nobody says they do not. NEEDED
- Engine: they stay down after the fight. A camp can revive them for gold (`SiegeService.java:2702`). Rest heals 40%, and only the living (`SiegeService.java:2780`).
- `camp-a` now: "A camp gives one free **Rest** (healing the whole warband)…"
  New: "**Rest** is free. It heals your Knight and every Siegeling **still standing**. Fallen ones stay down until you pay to **revive** them here. **Take the rest.**"
- The practice should heal the real 40%, not a flat 12. Optional.

### S4. How evolving works. Incomplete. NEEDED
- Engine: spending AP on a Siegeling fills its gauge of 5. Then you must **draw and play its Evolution card** (`SiegeCombatEngine.java`, about 593 and 1008).
- `evolved` now: "You normally earn it mid-fight by spending AP on that Siegeling until its 🌟 gauge fills…"
  New: "Evolved: more HP and better moves **until the fight ends**. Normally you fill its 🌟 by playing its cards, then play its **Evolution card**. The Ultimate skips both."

### S5. Arena's weakness rule does not carry over. NEEDED
- Engine: no elemental weakness in Siege (`SiegeCombatEngine.java:25`).
- `hand` add: "Unlike Arena, no element is weak to another here."

### S6. What an intent aims at. NEEDED
- Engine: it aims at the **spot**. If someone else stands there, they take the hit.
- `intents` now ends: "…heal it, or kill the attacker first."
  New: "Each foe shows what it will do and **who it will hit**. A ▼ marks the target. Knock the foe out first, shield the target, or swap its place."

### S7. The speed wall. NEEDED
- `speed` is 145 words with a ten-row table. It fills most of the phone before the first card is played.
- New: "The team with more total **Speed** goes first each round. The ◆ **Advantage** marker gives one Siegeling's cards a small bonus." Drop the table.

### S8. Hand size. Optional
- The practice deals 5. A real turn deals 6, up to 8 (`SiegeBattle.java:22-23`). Match it if easy.

### S9. How a run ends well. NEEDED
- Engine: an Adventure has three bosses. Beating the third wins and banks the team (`SiegeService.java:3410-3425`).
- `boss` new: "Beat the **boss** to reach the next stage. Beat **three** and you win, and keep this team."

## Siege: things that break or confuse

| # | What | Fix | |
|---|---|---|---|
| C1 | `branch-3` and `other-lane-3` say "Same deal as Merc Post → Ember Forge". The player may have gone the other way, and never saw those names as a lesson. | "One last fork. Both ways visit both stops." | needed |
| C2 | Skipping `broker-a` and `broker-b` while still at the broker sends you back to `broker-a`, now "Step 40". | Do not route until the player is on the map. | needed |
| C3 | `dark` is 148 words about things not on screen: lantern, oil, seals, blind steps, side roads. | Cut. Show a two-line tip the first time a real run shows a face-down card. | needed |
| C4 | `done` is 105 words, mostly about Battlegrounds. The landing page calls that "Coming soon" (`index.html:226`). | "You are ready. Keep your Knight alive, rest when hurt, and beat three bosses." | needed |
| C5 | Rider lines such as "Flow: heal the Advantage holder for 2" are on foes from the first second and never explained. | Covered by S7. | optional |

## Siege: proposed shape, about 32 steps
- **Get to the first fight by step 4.** Now it is step 12. Keep `welcome`, `map`, `navigate`, then fight. NEEDED
- Cut `land`, `land-open`, `land-rules`, `land-change`, `key`, `key-read`. One line in `map`: "Tap the banner to read this Land's bonus." NEEDED
- Move `warband` and `warband-cards` to after `recruit`, as one step. Optional
- Merge `passive` and `passive-cards`. Merge `camp-b`, `caravan-b`, `broker-b` and `equip-c` into the step before each. NEEDED
- The practice makes the player visit every stop by walking both lanes. Three "other lane" steps exist only for that. Make the practice map a straight road with one fork. Optional

---

## Landing Play tray
- L1. **Adventure "Tutorial" is not a tutorial.** It opens four lines of text. The label promises the same thing as the other two. Rename the button **First steps**. NEEDED
- L2. Its words assume you have played. New list. NEEDED
  1. "Follow the knights and choose your first Siegeling."
  2. "Drag the stick to walk. Go up to someone and tap the button at the bottom to talk."
  3. "Tap **Quests** if you are lost. Glowing stones save your game."
  4. "Your first battle walks you through the moves."

  "Glowing" needs a check in game before it ships.
- L3. **Arena "Tutorial" opens a mode menu**, with Tutorial already chosen. The player must find **Start Tutorial Match**. Start the match straight away. NEEDED
- L4. `play.html:872` says "First win: pack + 250 coins". The reward is for **finishing** the tutorial, and needs an account and a starter pack (`service/PlayerProgressionService.java:225-245`). New: "Finish it: pack + 250 coins (sign in to claim)". NEEDED
- L5. Nothing tells a new player where to begin. Put a small "Start here" on Arena or Adventure. Optional, and the owner's pick.

---

## Tests to update with the changes
- `tests/arena-tutorial-copy-check.cjs` and `tests/siege-lands-tutorial-check.cjs` check current copy and steps. They will need to follow.
- `tests/arena-tutorial-walk.cjs` reads an `ADV` setting but never uses it, so nothing tests the advanced tutorial. NEEDED: make it work, and run basic and advanced at all four sizes.
- There is no full Siege walk. NEEDED before anyone can score "Nothing broke" at 20.

## For the owner (rules and data, outside this loop)
1. **Deceptions drain your own energy.** The card checks the enemy's pool, then takes the cost from **yours** (`GameService.java:814`). An Ice player using Shatter Seal loses 3 Ice for the round. It looks like a bug.
2. "Player 1 cannot cast on turn 1" is only written to the log. The player going first is not told.
3. Practice data differs from live. Round 1 plays out differently on the live site, because Falcool is faster than Sundile there. Someone should walk the tutorial on live data.
4. Shellpack at the practice broker shows "3 dmg" and, below it, "Deal 1 damage to 1 enemy".
5. Names differ by screen: Strategy and spell, Deception and trap, socket and well.
6. `CLAUDE.md` is out of date. Evolving does cost an action, and the weakness list has gaps.
