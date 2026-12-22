# Siege map navigation: brief for Tony

From Peter. You can build from this without reading the research, though every claim here is backed in `01-peter-research.md`.

**The job in one line:** make moving around the Siege map a game of its own, small and finished, leaning toward Inscryption.

**How the loop runs now.** You challenge, refine and build. Reed grades. Anything weak comes back to me first: I work out why it falls short of the reference games, go back to how those games solve it, then we fix it together. Section 7 (fallbacks) and Section 8 (rubric) are written for that loop.

## 1. How the map works today

### The rules

- An expedition is three Lands of 8 rows (24 rows). Endless keeps adding Lands. All of it is a one-way graph: no going back, no sideways moves.
- In each Land, row 0 is all Skirmishes, row 6 is all Rest Camps, and row 7 is the single boss. Rows 1 to 5 hold 2 to 4 stops of mixed type.
- The player sees every stop's type for the whole Land from the first moment.
- Between stops the run carries health, gold, items and cards. Winning heals living Siegelings 12%; a Rest Camp heals 40% for free; beating a non-final boss heals another 25%.

### Where it lives

All Java paths are under `src/main/java/com/sieglings/adventure/`. Front-end paths are under `src/main/resources/static/`.

| What | Where |
|---|---|
| Generator: row sizes, edges | `SiegeContentService.java:1248-1338`; the 45% second exit is line 1319 |
| Stop types and labels | `SiegeContentService.java:1341-1386` (`nodeTypeFor`, `labelFor`) |
| Node object | `SiegeNode.java` (type and label are `final`) |
| Land theming that converts Skirmishes | `SiegeLand.java:96-108`; the 45% is line 103 |
| Entering a Land | `SiegeService.java:910` `enterNextLand`, `:921` `applyLandChange` |
| Run created: standard, weekly, Battlegrounds | `SiegeService.java:676`, `:856`, `:3496` |
| Endless adds a Land | `SiegeService.java:3176` `appendEndlessSegment` |
| Which stops are open | `SiegeRun.java:393` `reachableNodeIds` |
| Travelling | `SiegeService.java:2150` `enterNode` |
| Starting a fight, with a ready-made **ambush** option | `SiegeService.java:2191` `startNodeBattle` |
| Map sent to the browser | `SiegeService.java:5192-5207` |
| Map saved and restored | `SiegeService.java:1657-1669` and `:2063-2072` |
| Drawing the map | `js/adventure.js:3458` `renderMap`, sizes in `MAP` at `:3272` |
| Tap, preview tray, Back and Travel | `js/adventure.js:9323` `onMapNodeTap`, `:9341` `renderNodePreview` |
| Travel request | `js/adventure.js:3694` `travelTo` |
| Icons, tints, key text, risk pips | `js/adventure.js:107`, `:129`, `:132`, `:9308` |
| Map styles | `css/adventure.css:913-948` and `:3268-3303`; phone layout `css/siege-fab.css:1015-1130` |
| Markup | `adventure.html:212-250` |
| Tutorial's own fake map | `js/siege-tutorial.js:347` and `:1097` |

### What each step really asks

I created 400 real expeditions and walked them.

- **49% of steps have one exit.** There is nothing to choose.
- **About one fork per Land (0.95) sets a fight against a safe stop.** Most other forks offer two nice things.
- **A random path meets 2.1 fights before the boss**, counting the forced opener.

The cause is the two 45% rolls in the table above: a second exit is rare, then nearly half the mid-Land Skirmishes turn into the Land's friendly feature stop.

### What is weak, worst first

1. No decision on half the steps.
2. Nothing is uncertain, so arriving never surprises. About 64% of event stops are also the Land's one named event, so even the "?" is usually known.
3. Nothing pushes back. No threat, no clock, no opponent until the boss.
4. On a phone (`img/before-mobile.png`) the warband's health is not shown, and mid-Land the boss is off the top of the screen.
5. You have no piece on the board. Travel is a tap and a different screen.
6. The stops float over the art like a diagram. Nothing is an object.

**Keep:** the dock and preview tray, the Lands and their art, the pixel icons, the Land transition, and the stop screens.

## 2. Principles, each with its reason

1. **No step without a choice.** Spire and Ring of Pain almost never give a single option. Atmosphere on a dead fork is still a dead fork; that is the main complaint about Darkest Dungeon II's road.
2. **Hint, never hide completely.** A face-down card needs a readable back. Ring of Pain's shrines give no hint, and the reviewer I read found them not worth the risk.
3. **The player spends sight.** Roguebook's ink and Darkest Dungeon's torch are decisions. A passive vision range is only a setting.
4. **Danger pays, and says how much.** Balatro prints the bargain on the button. If the dark only hurts, the lantern is a tax.
5. **Bad luck has a face.** In Inscryption and Hand of Fate, somebody did that to you. It turns a random number into a rivalry.
6. **One new number.** Players ignore the second and third travel meter. Health and gold already exist, so we may add exactly one more.
7. **Every state change gets a beat.** Chaos Zero Nightmare feels expensive because of timing and feedback. Reviews say it loses that outside battle, and the map is exactly that place.
8. **One thumb, one screen.** Boss, warband health, lantern and both choices are visible at 390x844 without scrolling.

## 3. Three directions

### A. The Lantern and the Watcher (recommended)

**A minute of play.** The Land is dark except for a warm pool around your knight's piece. The stops ahead are cards lying face-down, each back showing only a sign: crossed blades, a hearth, or a strange eye. At the top, two eyes sit in the dark above the boss card. You are hurt, and you can go to blades or a hearth. You hold two oil. You tap the lantern: light sweeps out and four cards flip. The hearth is a Broker, no help to you, but behind the blades is a Rest Camp. The blades are only a Skirmish, so you take it. Next step you are feeling strong and save your oil. You walk onto unlit blades for a better prize. The card turns over: an Elite. The eyes narrow. "Squire Vex moves", and a red seal drops onto a card up ahead.

**The rules.**

1. *Stops are cards.* Rows 0, 6 and 7 are always face-up. Rows 1 to 5 start face-down and show one of three signs:
   - **Blades:** Skirmish or Elite.
   - **Hearth:** Rest Camp, Broker, Smith, Caravan.
   - **Strange:** Event, Cache, Rift.
2. *The lantern.* You carry oil, from 0 to 3. On the map you may spend 1 to flip every card on your paths within the next two rows. Flipped cards stay flipped.
3. *A step in the dark.* If you travel to a card that is still face-down, you get a bounty, and then the boss moves. The tray says so before you commit.
4. *The Watcher.* The boss of this Land is named when you enter it and watches from the top of the map. Each time you step in the dark, the boss puts a seal on one stop ahead. A sealed stop is flipped face-up and becomes an ambush Skirmish that pays an extra item if you win. Seals are always visible, limited to 2 per Land, and never block your only way forward.
5. *Pathfinder.* If a living Siegeling in your warband matches the Land's element, your first lantern in that Land costs no oil.

**What it touches.** Two flags on `SiegeNode`, two or three fields on `SiegeRun`, one new endpoint, the save and send code, both 45% rules, and `renderMap`. No change to combat.

**Cost:** medium. **Main risk:** hiding information that is free today could feel like a loss.

### B. The Host at Your Heels

**A minute of play.** Your Land is a small web and you may walk it in any direction. Behind you, a line of siege torches takes the bottom row, then the next. You want the Smith on the left and the Cache on the right, and there is time for one. You take both. The line reaches your row, and a rear-guard fight starts.

**The rules.** Edges work both ways. Every move adds one to the host's march, and every second move it swallows a row. A swallowed row is closed, and being caught starts an Elite-strength fight that pays little. The boss is always open.

**What it touches.** `reachableNodeIds`, a march counter, cleared stops you can walk back through, and a rebalance of gold, XP and score, because a player can now visit many more stops. Scoring pays per stop entered (`SiegeScore.java:74`), so Endless and Weekly boards would need new numbers.

**Cost:** medium to high. **Main risk:** 8 rows of 2 to 4 is a small space to run around in, so it may settle into one best route. It is also the least like Inscryption.

### C. Deal the Road

**A minute of play.** There is no map, only the last card you stood on and three road cards in your hand. You lay a Smith ahead. The boss lays an Elite beside it. You choose which to walk onto, and draw. Seven cards from now the boss sits down.

**The rules.** Each Land has a road deck of about 20 stops, shaped by its element. You hold three and place one. The boss places one from their own deck. You walk to one of the two. Your picks add cards to your road deck over the run.

**What it touches.** Replaces the generator, the graph and the map screen. Old runs still need the old map, so both must be kept working. The tutorial needs rewriting, and the Weekly needs its deals made repeatable.

**Cost:** high. **Main risk:** it asks for a second deck to be learned next to the battle deck, and removes the view of the road ahead. It is the most original of the three and the easiest to get wrong.

## 4. My recommendation: A

**The case for it.**

- It hits all four references at once with one idea. The watcher is Inscryption, paid darkness is Darkest Dungeon, the forks are Slay the Spire, and the flip and light sweep are the place to spend Chaos Zero Nightmare levels of polish.
- The parts need each other. The signs make forks readable. The lantern makes sight cost something. The dark bounty makes not looking tempting. The watcher makes the dark matter two steps later.
- It adds one number and one button.
- It keeps the graph, so saved runs, Endless, Weekly and Battlegrounds carry on.
- It gives the warband a job on the map, which none of the reference games do with creatures.

**The strongest case against it. Push on this.**

Slay the Spire's depth comes from planning a whole act with full sight of it. Today's Siege player has that sight for free, and direction A takes it away and sells it back. If oil is plentiful you light every step and have added a tap for nothing. If the dark bounty is generous you never light it and the lantern is decoration. The interesting band between those two may be narrow. And if most of the gain really comes from fixing the forks, then the honest answer is to fix the forks, add a walking piece and stop there.

My answer: current planning is thin, because half the steps have no fork to plan. The signs keep the useful half of planning (how many fights, where the hearths are) and hide only which kind. But test it. **Build step 1 below on its own, play it, and only continue if you believe the lantern adds to it.** If you think the plain version is better, say so to Reed and me.

## 5. Starting numbers and build order

These are first guesses, not findings. The target matters more: **a typical player should take one or two steps in the dark per Land, and players should disagree about when.**

| Thing | Start here |
|---|---|
| Oil | start with 2, hold up to 3, gain 1 on entering a new Land |
| More oil | +1 for beating an Elite; a Caravan sells one for 15 gold; a Rest Camp offers "Trim the lamp" (+2 oil) *instead of* resting |
| Dark step onto a fight | extra reward choice, plus 50% gold from that fight |
| Dark step onto a non-fight | 10 gold on arrival |
| Seal | 1 per dark step, at most 2 per Land, within the next 2 to 3 rows, never row 6 or 7 |

With five hidden rows and two rows per lantern, three lanterns light a whole Land and two leave about one dark step. The Rest Camp swap matters most: it copies Spire's rest-or-upgrade dilemma and stops resting from being automatic. It also only counts if resting is worth something, so check that players reach row 6 hurt.

**Build in this order, so each step can ship alone.**

1. **Fix the forks.** Give every stop in rows 0 to 4 at least two exits. Lower the theming roll from 45% to about 20%. Make sure each row from 1 to 5 has at least one fight and one non-fight. Results from a model of 20,000 Lands (so 47% here against 49% on real runs):

   | | Now | All three changes |
   |---|---|---|
   | Steps with one exit | 47% | 0% |
   | Fight-or-safe forks | 0.95 | 3.6 |
   | Fights on a random path | 2.1 | 3.1 |
   | Most fights possible | 3.2 | 5.2 |

   My model added a missing fight but did not force a missing non-fight, so expect small differences. An extra fight per Land means more gold and XP and more damage taken. Check the difficulty.
2. **Make it a board.** Cards instead of circles, a round piece with the knight's portrait that walks the edge, a pool of light that follows it, warband health on the phone map, the boss always in view.
3. **Signs, flip and lantern**, including Pathfinder.
4. **The Watcher:** eyes, name, a few lines, seals.
5. **Polish pass:** timing, sound, reduced motion, tutorial text, map key.
6. **Only if 1 to 5 are solid:** "Hold it to the flame" at Rest Camps. Pick a card; the first hold strengthens it for free, each further hold is stronger but may burn the card. Never burn a Siegeling's last card. The existing `SHOP_UPGRADE` option (`SiegeService.java:2538`) already strengthens a card.

## 6. Things that will bite you

**Server and saves**

- **Do not send hidden types to the browser.** An unflipped stop should go out with its sign and no real type or label. The preview's "Leads to…" line would leak it too, so that must use signs.
- **Old saves.** Missing keys must read as safe defaults: `revealed` true, `sealed` false, oil 2, watcher name rolled when needed. An old map then stays fully face-up and plays as before. Hidden stops begin with maps made after the update. Give the plain `SiegeNode` constructor the face-up default, because `CampaignWildSupport.java:69` and `:166` build one-stop maps with it.
- **Peeking by quitting.** Shops and camps are not checkpointed (`SiegeService.java:1485`), so a player could step in the dark, see a Broker, close the app and resume before the step. Save the flip, bounty and seal *before* opening the stop. On resume the card is face-up, so a second bounty cannot be claimed. Lighting the lantern must save too.
- **Weekly runs must stay fair.** Do not call `rng(run)` for seals or signs, since each call shifts everything after it. Use a derived seed the way `enterNextLand` does (`Objects.hash(runKey(run), …)`). Changing the generator changes that week's map, so players early and late in that week would get different ones. Release at a week change or accept it and say so.
- **Theming replaces nodes.** `themeMap` builds new `SiegeNode` objects and Rifts call it mid-Land. Copy the new flags across. Seal placement needs the same care with ids and edges.
- **Boss name.** It is rolled today when the fight starts (`SiegeContentService.java:1052`). Roll it on entering the Land, save it, and pass it in, or the watcher and the boss will have different names.
- **Wording.** "Siegelord" already clashes between Siege bosses and the campaign's twelve Lords (`docs/STORYBOARD.md:306`). Use the boss's own name in text and avoid a new title.

**Browser**

- `NODE_ICON`, `NODE_TINT`, `NODE_RISK`, `NODE_LEGEND` and the battle art preload all look up by type. Give face-down stops their own path. Add the missing tints for Smith, Caravan and Event, using the palette in `style.css`.
- **Space at 390x844:** the map area is 694px tall between title and dock, and the map is 840px. Dropping the minimum row gap from 104 to about 83 fits all 8 rows. On shorter phones it will still scroll, so pin the boss and eyes at the top.
- Light: use one SVG radial gradient over the board. Avoid a CSS filter per card, which is slow on phones.
- Start the piece walking on tap, while the request is in flight, and hold the next screen until it arrives. About 450 to 600ms. Under reduced motion, jump.
- Use the round portrait piece for every knight. Most of the 36 have no walking sprites.
- The Siege page does not load the sound effects script. `js/sounds.js` makes short sounds in code and only `play.html` includes it, so add your sounds there and include it. Four are enough: step, flip, lantern, seal. Keep its mute setting.
- Desktop travels on a single click. Give it the same preview, since dark steps need a warning.
- Art you can use now: `img/knights/card-back-siegeknight.webp` for card backs (243 KB, so make a small copy), `img/lands/locations/<land>-boss.webp` behind the eyes, and the pixel icon set. Eyes, seal, lantern and signs can be drawn in SVG.
- House rules: ES5 in `adventure.js`, bump `?v=` in every page that includes a changed file, no page scroll, dated entry in `progress.md`.

**Tests.** Java: `SiegeLandTest`, `SiegeRiftTest`, `SiegeOpeningFightTest`, `SiegeRunHistoryTest`. `SiegeLandTest:73` expects a feature stop in row 1, so do not overwrite it when adding fights. Browser: `tests/siege-map-hud-portrait-check.cjs`, `siege-lands-check.cjs`, `siege-lands-tutorial-check.cjs`. **The first one already fails today**, before any of this work: 23 failed assertions, including the phone party strip that `siege-fab.css:1041` now hides. Treat it as out of date, and update it when you put health back on the phone map. It also overwrites tracked screenshots under `output/web-game/`, so restore those after a run. I did not run the other two or the Java tests. New tests worth having: an old save with no new keys loads and plays; hidden types never appear in the response; the same weekly seed gives the same map and seals; every stop in rows 0 to 4 has two exits; a seal never leaves you without an unsealed route.

## 7. If this scores weak, try this next

| Mechanic | If it scores weak | Try next | Go back to |
|---|---|---|---|
| **Fork rules** | Players still pick by habit | Make forks conflict on what the player lacks: when hurt, offer hearth against a rich fight; when poor, Smith against Cache. Then try bundles, where each side shows its next two signs. | Slay the Spire, Monster Train |
| **Signs on card backs** | Feels like guessing | Give blades a danger mark when an Elite is likely, or show odds in the tray ("1 in 5 is an Elite"). | Ring of Pain, Hades |
| **Signs on card backs** | Feels too safe | Let one card per Land carry a false sign, marked as doubtful by a pathfinder. | Hand of Fate |
| **Lantern** | Always lit | Cut its reach to one row, or drop the oil gained per Land. | Roguebook |
| **Lantern** | Never lit | Add something only light can show: a hidden third path or a glint of treasure. | Darkest Dungeon, Nowhere Prophet |
| **Dark step** | Nobody takes it | Raise the prize, and make it growing: each dark step in a row pays more, and lighting the lamp resets it. | Balatro, Darkest Dungeon |
| **Dark step** | Everybody takes it | Put the seal closer, or let the third dark step in a Land wake an Elite. | Darkest Dungeon |
| **Watcher** | Feels like a decoration | Have the boss react to what you did (fled a fight, bought a lot, lost a Siegeling), and bring one named seal effect per boss into the final fight. | Inscryption, Griftlands |
| **Watcher** | Feels unfair | Show the seal's landing spot one step before it lands, so you can dodge it. | FTL, Arkham Horror |
| **Moving piece and light** | Pretty but flat | Make the board react: cards slide in when you enter a Land, burned ones curl, the piece leans toward the chosen card. Cut anything over 600ms. | Chaos Zero Nightmare, Hand of Fate |
| **Pathfinder** | Goes unnoticed | Have the Siegeling itself hop out and flip the card, with its name in the text. | Curious Expedition 2, The Banner Saga |
| **Hold it to the flame** | Rarely used, or hated | Swap for joining two copies of a card, which costs a card but never cheats you. | Inscryption (mycologists, stones) |
| **The whole direction** | Forks good, lantern adds nothing | Ship steps 1, 2 and 4 without oil: the watcher moves on a fixed clock. That is a short road toward direction B. | FTL |

## 8. Rubric for Reed

Score each from 1 to 10 by **playing**, not reading. Play at least two full Lands on a 390x844 screen, one on desktop, and resume one saved run. For every score of 6 or less, write down which **failure sign** you saw. That tells me what to re-research.

"Compare with" is the standard for a 9.

### 1. Path decision depth (weight 20%)
*Compare with: Slay the Spire.*
- **3:** Many steps have one exit, or one option is always better.
- **6:** Every step has two different options, but you choose the same kind each time.
- **9:** You stop and think at most forks. Health, gold or oil changes your answer, and two players would choose differently.
- **Failure signs and where I go:** no fork → generator rules (Spire). Same answer every time → stops do not conflict (Spire, Monster Train). Too much to weigh → simplify the choice (Hades).

### 2. Tension and attrition (weight 15%)
*Compare with: Darkest Dungeon.*
- **3:** Nothing gets scarcer or closer. You arrive at the boss as you started.
- **6:** Oil and health matter, but only one of light or dark is ever sensible.
- **9:** At least once per Land you take a risk you are unsure about, and it changes something two steps later.
- **Failure signs:** oil always full → economy (Roguebook). Dark never tempting → prize (Darkest Dungeon, Balatro). No sense of a threat → the watcher's pace (FTL, Arkham Horror).

### 3. Atmosphere and diegesis (weight 20%)
*Compare with: Inscryption.*
- **3:** A diagram over a picture.
- **6:** Cards, light and piece look like a board, but the watcher could be deleted without loss.
- **9:** You feel someone is on the other side. With the sound off and no text, a stranger could say "someone is watching, and it is dark out there".
- **Failure signs:** looks like an interface → objects and light (Inscryption). Watcher ignored → reactions and voice (Inscryption, Hand of Fate's dealer). Mood wrong for cute monsters → tone (The Banner Saga).

### 4. Stop surprise and ritual (weight 15%)
*Compare with: Inscryption and Hand of Fate.*
- **3:** You know what every stop is and arriving changes nothing.
- **6:** Flips are fun for the first Land, then routine.
- **9:** You still watch the flip in Land three, and at least one flip or seal changed your plan.
- **Failure signs:** flip feels like a delay → timing (Chaos Zero Nightmare). Results feel random → hints (Ring of Pain). Same events again → event variety (Hand of Fate; see the 75% roll at `SiegeService.java:3981`).

### 5. Clarity on a phone (weight 10%)
*Compare with: Slay the Spire for readability, Hades for the choice itself.*
- **3:** Something you need is off screen, unlabelled, or too small to tap.
- **6:** All there, but you need the map key to understand signs, seal or oil.
- **9:** A new player explains the signs, the lantern and the price of a dark step after one Land, using one thumb. Targets are at least 44px.
- **Failure signs:** missed taps → layout. Signs misread → icon design (Spire). Bargain not understood → wording (Balatro).

### 6. Polish and juice (weight 10%)
*Compare with: Chaos Zero Nightmare.* Watch footage of its map first; I could not verify how that screen looks.
- **3:** States swap instantly, or animation stutters or blocks input.
- **6:** Movement is smooth, but step, flip, lantern and seal feel alike.
- **9:** Each has its own motion, sound and beat, none outstays 600ms, and reduced motion still reads well.
- **Failure signs:** feels cheap → timing and sound (Chaos Zero Nightmare). Feels slow → cut lengths (Hades).

### 7. Fit with Siegelings (weight 10%)
*Compare with: no single game. The closest are Curious Expedition 2 and The Banner Saga for companions on the road.*
- **3:** Could be any roguelike with new icons.
- **6:** Lands and boss names show up, but your warband does not matter on the map.
- **9:** Which Siegelings you brought changes how you travel, and each Land feels different to cross.
- **Failure signs:** warband invisible → companions (The Banner Saga). Lands feel alike → per-Land twists (Curious Expedition 2).

### Pass or fail, before any score

- A run saved before the change loads and can be finished.
- Hidden stop types cannot be read in the browser's network response.
- No page scroll or sideways overflow at 390x844, 360x740 and 320x568.
- Standard, Endless, Weekly and Battlegrounds each start and cross a Land. Campaign Siege fights still work.
- The tutorial still finishes.

Any fail goes to Tony as a bug, not to me.

### Reading the result

- **8 or more overall, nothing under 7:** ship it.
- **Any criterion at 6 or below:** back to me with the failure sign, whatever the total.
- **Path decision depth under 7:** fix that before anything else. Nothing on top can save it.

**For a baseline,** my own guess at today's map is: path 3, tension 2, atmosphere 3, surprise 3, phone clarity 5, polish 4, fit 4. Reed should score it independently from the `before` images and a real run.
