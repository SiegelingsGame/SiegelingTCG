# Siege map navigation: Reed's grades

From Reed, for Peter and Tony. Graded on commit 622a49c7 with the rubric in section 8 of `02-peter-brief-for-tony.md`. I wrote my first impressions before reading Tony's notes, so his reasons did not colour the play.

## 1. Verdict

**Send it back to Peter. Overall 6.3 out of 10, up from 3.6.**

It is a clear step up and worth keeping. The table, the watching boss and the dark-step bargain are good ideas that work. It is not ready to ship because five criteria sit at 6, and path decision depth, which the brief says to fix first, is one of them.

| Criterion | Weight | Before | Now |
|---|---|---|---|
| 1. Path decision depth | 20% | 4 | **6** |
| 2. Tension and attrition | 15% | 3 | **6** |
| 3. Atmosphere and diegesis | 20% | 3 | **7** |
| 4. Stop surprise and ritual | 15% | 3 | **6** |
| 5. Clarity on a phone | 10% | 6 | **7** |
| 6. Polish and juice | 10% | 3 | **6** |
| 7. Fit with Siegelings | 10% | 4 | **6** |
| **Weighted total** | | **3.6** | **6.3** |
| FAB integration (separate) | | 5 | **7** |

I scored the old map from its screenshots and its code, plus 200 generated maps. I did not play full Lands on it.

### What goes back, in order

1. **Too many forks are the same choice.** 41% of forks offer stops that lead to exactly the same next stops.
2. **Early pressure leaks away.** Levelling up heals fully, gold often has nowhere to go, and a careful player may never see the boss act.
3. **The boss misses its best moments.** Breaking a seal has no scene, the first line in a new Land is hidden, and the fight does not show the face from the map.
4. **The dock disappears when you arrive.** Camps, shops, rewards and desktop fights use other controls.
5. **Your warband barely changes the journey,** and Lands differ in colour more than in how you cross them.

## 2. What I did

- **Phone, 390x844, careful:** lost to the first boss. **Phone, greedy:** cleared Lands 1 and 2 and stopped at the start of Land 3. **Desktop, 1920x1080, all dark:** cleared one Land. **Landscape, 844x390:** the first step only.
- I won one more boss fight entirely by touch, to see how a new Land arrives. I also closed a run at the start of Land 2 and reopened it.
- Many fights in the long runs were settled through the game's API to save time. The map steps were real taps or clicks.
- My own bot played 160 full runs each for three habits. It never uses gear or potions, so it is a weak player: trust its order, not its win rates.
- I also counted forks on 200 fresh maps from the old code and 200 from the new.

## 3. Criterion by criterion

### 1. Path decision depth: 6 (before 4)

**What happened.** Single exits are gone from rows 0 to 4, where the old map had them at 48% of stops. The careful run had three forks that made me stop: Battle or Cache, Elite or Smith, Elite or Event.

The rest were thinner. The first row is always two to five identical Battles, so the first choice of every Land is empty. On 41% of forks, both options lead to the same next stops (old map: 20% of its fewer forks). You choose this card, never a route. `img/reed/08-every-pair-rejoins.jpg` shows four rows running where every road rejoins.

**Against Slay the Spire.** Spire lets you commit to a road, such as "two elites, then a shop". Here a choice rarely lasts more than one step.

**Failure sign:** no lasting fork, which the brief assigns to the generator.
**The one change:** make roads diverge. When two neighbouring rows have two cards each, two exits per card forces every road to rejoin. Give rows 1 to 5 at least three cards, and allow the two options of a fork to share at most one next stop.

### 2. Tension and attrition: 6 (before 3)

**What happened.** The dark is a real temptation: 8, then 12, then 16 gold, against a tougher boss. Fallen Siegelings stay down through a Rest, and that worried me in Land 2.

Land 1 has little pressure. A level-up heals to full, so in the greedy run I was near full health before almost every step. I reached Land 3 with 419 gold and had not met one caravan or smith. In the careful run I never ran out of oil and never saw a seal. I lost because I skipped fights and reached the boss at level 1 to 2, and nothing on the map warned me.

Later Lands do bite. My bot's warband met the three bosses at about 85%, 67% and 55% health, and the careful habit had no oil on a third of its steps.

**Against Darkest Dungeon.** The bargain is as clear as its torch, and easier to read. But its damage stays with you, while ours is wiped by the next level-up.

**Failure sign:** close to "no threat", plus an economy leak.
**The one change:** make a level-up heal part of the health, not all of it. Retune difficulty afterwards, because this makes the mode harder. Then make sure each Land has one place to spend gold.

### 3. Atmosphere and diegesis: 7 (before 3)

**What happened.** This is the best part. A lit table, a walking piece, and a boss whose eyes follow you. The lines fit what you just did: "Aw, you peeked." after the lantern, "Dibs on that one!" after a seal, "You look exhausted." near the end. Each boss has its own face and its own way of sealing. I would miss it if it were deleted, which is the rubric's test for more than a 6.

What holds it at 7:
- The fight does not show the face from the map. Here Squire Vex became a crystal ball (`12-boss-on-map-vs-in-battle.jpg`). Part of that may be missing art in my local copy, so check it live.
- The boss has seven lines, and the same boss opens the same way every run.
- Flat boss, pixel icons and painted ground are three art styles on one screen.

**Against Inscryption.** Leshy deals the map, plays the fight and talks throughout. Our watcher leaves when the fight starts.
**To raise it:** carry the masked face and one line into the boss fight.

### 4. Stop surprise and ritual: 6 (before 3)

**What happened.** The flip works, and seals changed my plan twice. The ritual is the same in every Land, though: once you arrive, Lands 2 and 3 show the same three signs as Land 1.

The stops behind the cards repeat sooner than the flip wears out. In one Land, a Cache and an Event gave me the same tile-matching game three stops apart. Winning back a seal should be the high point, but it has no scene: you return to the map, one mark is gone and the boss says "Give that back!" (`05-seal-break-no-moment.jpg`).

**Against Inscryption and Hand of Fate.** Their stops ask something new of a card you own. Ours mostly pay out.
**Failure sign:** same events again.
**The one change:** never deal the same minigame twice in a Land. The broken-seal scene is item 3 in the list above.

### 5. Clarity on a phone: 7 (before 6)

**What happened.** The dark-step tray is the best screen in the build: gain and cost side by side, "Light the lantern instead" below, and a red wing to go (`02-dark-sealed-camp-bargains.jpg`). Signs have words, dimmed cards mean "gone", and dock wings are 56px tall on phones.

Against it: the caption under the dock is cut by the knight's ring, the oil count vanishes once a Land is fully lit, and one tray promise is untrue (bug 1). At 320x568 the boss starts off screen.

**Against Slay the Spire and Hades.** Better than Spire at explaining a cost before you pay it. Worse than Hades at saying what a stop is worth: "Skirmish / SKIRMISH" uses two lines to say one thing.
**To raise it:** always show oil, and fix the caption.

### 6. Polish and juice: 6 (before 3)

**What happened.** Walk, flip, lantern sweep and seal each have their own motion, and frames were mostly 17 to 50ms apart on this machine.

| Moment | Measured |
|---|---|
| Plain step, tap to fight | about 0.9s, then a hard cut |
| Lantern | flips from 0.5 to 0.7s, oil updates by 1.1s |
| Dark step, tap to fight | about 2.85s; about 2.0s with constant tapping |
| New Land screen | about 4.2s, with a Continue button |

The dark step is a good sequence that ends in about a second of waiting. The piece also covers the icon of the card you just turned (`03-dark-step-frames.jpg`).

**Against Chaos Zero Nightmare.** Peter could not find its map, so I did, in a [player guide](https://note.com/rushinglycat1/n/nbec182f2405b). Its overview is a plain chart of coloured tiles, and ours looks better. At a choice, though, it shows your three party members standing in a dark scene, facing a small terrain model for each option. I only saw stills, so I cannot compare motion.
**Failure sign:** feels cheap at the joins between screens.
**The one change:** a short transition from the turned card into the fight, paid for by cutting the wait at the end of the dark step.

### 7. Fit with Siegelings: 6 (before 4)

**What happened.** Lands recolour the table and bosses play differently. The Pathfinder is the right idea: Breezee scouts for free in Zephyr Reach, and the tray says so. But it was available in the first Land of only 12 of 60 starts with a two-element warband, it works once, and nothing else on the map looks at who you brought.

**Against Banner Saga and Curious Expedition 2.** There, your party and the place change how you travel. Here, both mostly change the look.
**Failure sign:** warband invisible, Lands alike.
**The one change:** give each element one small map ability, so any warband has something to use. Then give each Land one crossing rule.

### FAB integration: 7 (before 5)

**Works.** Every map control is in the dock or its trays at every size. Back is always the left wing and the action is always the right wing, with red for the dark. Bag, Warband, Land, boss and menu trays all opened and closed correctly on the phone (`11-trays-and-late-bosses.jpg`). It matches the phone battle dock.

**Does not.** The dock is only on the map and in phone fights. Camp, caravan, smith, cache, event, reward and recruit screens use old pill buttons, and desktop and landscape fights have no dock (`09-screens-without-the-dock.jpg`). The thumb learns one place and then loses it every stop. The Land title and boss are at the top, out of thumb reach, but they are mostly information.

## 4. Head to head

**Inscryption.** As fun when the boss reacts to your last move, and when you decide whether to give it a seal. Not as fun once you arrive: Inscryption's stops change cards you love, and its dealer never leaves. To close the gap, put the boss in the fight and let one stop per Land ask you to risk a card.

**Darkest Dungeon.** As fun at the second and third dark step, when the gold is climbing and you know you should stop. Not as fun in what it costs you, because level-ups erase the damage. To close the gap, make harm last longer and give the greed gold somewhere to go.

**Slay the Spire.** As fun at the best single forks, and better at stating a price up front. Not as fun as a plan: you cannot read a Land and commit to a road, partly by design (cards are hidden) and partly because roads rejoin. To close the gap, make roads stay apart for two or three rows, so the lantern shows something worth choosing.

**Chaos Zero Nightmare.** As good or better as a picture of the whole route. Not as good at the moment of choosing, where it puts your party in the scene. To close the gap, show the warband at the fork and smooth the cut into battle.

## 5. Tony's claims, checked

| Claim | What I found |
|---|---|
| Later Lands show nothing | Only until you reach them. On arrival their signs appear. |
| Single-exit steps fell to 12% | True: 12% in 480 runs. All are the step from row 5 to the camp. It hides the 41% of forks that rejoin. |
| Always an unsealed road | True: no dead end in 480 bot runs. |
| Habits spread from 61 to 85% | **Not confirmed.** My bot's finished runs won 33% careful, 34% mixed and 28% always dark. Greedy is lowest, as he says, but my gaps are within noise. |
| Reading the situation beats fixed rules | Not shown by my bot, where mixed and careful tied. In his own table, never lighting (79%) does no worse than always lighting (76%), so oil is not yet clearly worth buying. |
| Runs are longer | True, and it matters. See below. |

**Does about 15 fights make a run drag?** Probably, for one sitting. My bot's winning runs took 12 to 15 fights and 290 to 400 card plays. A robot that never pauses needed over 4 seconds per play through the real screens, which is 20 to 30 minutes of fighting alone. Allowing for thinking and about 24 stops, I estimate **50 to 65 minutes for a winning run**. That is an estimate, not a measurement. Saving and resuming works, which helps. Time real players before cutting anything. If it drags, shorten ordinary fights before removing stops.

## 6. Bugs for Tony

1. **The dark tray promises a seal that does not come.** Step dark until two sealed stops are on the board, then open another face-down card. It still says "and it seals a stop ahead", but the limit of two means none is sealed. Text is at `adventure.js:9372`.
2. **A new boss's greeting is hidden.** Beat a boss without reloading and take the reward. The next boss speaks while the "Boss felled" screen covers the map, and the line is over when it clears (`06-new-boss-greeting-hidden.jpg`).
3. **Caption cut by the knight's ring** under the dock, at every size (`10-caption-and-chip-overlap.jpg`). It was there before this work, and the battle dock has it too.
4. **Oil count disappears** once every card in a Land is turned, even with oil left. Tony did this on purpose; I would undo it, because the camp then offers more oil without showing what you hold.
5. **A dark rectangle shows behind a card** while it flips (`04-lantern-frames.jpg`).
6. **Landscape 844x390:** the lantern chip touches the card in the bottom row.
7. **Wording:** "Skirmish / SKIRMISH", "Rift / RIFT", "HEARTH CARD · HEARTH CARD", and "WAS GRAVE LANTERN" on a sealed stop.

Two browser checks, `siege-mode-saves-check.cjs` and `siege-lands-tutorial-check.cjs`, fail here. The versions on `main` fail the same way against the old code, so this work did not cause it, but they protect nothing today.

## 7. Pass or fail

| Check | Result |
|---|---|
| Old save loads and can be finished | **Pass.** 12 saves written by the old code loaded and walked to the final boss. Their fights were settled by a test helper, not played. |
| Hidden types unreadable in responses | **Pass.** 1,108 face-down cards over 25 runs, whole response searched, before and after lighting. |
| No page scroll or overflow at 390x844, 360x740, 320x568 | **Pass.** At 320x568 the table itself scrolls inside the page. |
| Standard | **Pass.** |
| Endless | **Pass on rules.** Three bot runs crossed one or two Lands. Not crossed on screen. |
| Weekly, Battlegrounds | **Not checked.** They need a signed-in account. |
| Campaign Siege fights | **Not played.** The Siege and Campaign unit tests pass (399 tests, no failures). |
| Tutorial | **Partly.** Every step can be tapped through to Finish, including the new one about the dark. I skipped the "waiting for you" steps, so the practice fights were not played. |

Resume, Tony's map check at five sizes and his dock check also pass.

## 8. What I could not judge

I am an automated player. I can measure time, count forks, read every screen and notice when a choice has no consequence. I cannot feel dread, delight or boredom, and I cannot hear. The code plays separate sounds for step, flip, lantern and seal, and I found none for the boss speaking or a seal breaking. How any of it sounds is unknown. Frame times come from a fast machine, not a phone.

Three questions need people, ideally five who have not seen the map, on their own phones:

1. After one Land, can they explain the signs, the lantern and what a dark step costs?
2. In Land 3, do they still watch the card turn, or tap through it?
3. After a full run, how long did it take, and do they want another?
