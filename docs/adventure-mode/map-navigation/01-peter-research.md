# Siege map navigation: research (Peter)

Researched 22 December 2026. Companion to `02-peter-brief-for-tony.md`, which is the part to build from. This file is the evidence, and it is also where I come back to when Reed marks something weak.

How to read the confidence marks:

- **Sourced**: a linked page says it.
- **Measured**: I ran it against this repo.
- **Unverified**: I remember it, or only a search summary said it. Do not lean on it.

Several sites refused automated access (Fandom wikis, GameSpot, Game8, Prydwen, TechRaptor), so some facts come from search excerpts of those pages rather than the full page. Those are marked "excerpt". Short quoted phrases are from the linked page.

## 1. The five anchors

The owner linked four games and said five. **The fifth anchor, Hand of Fate, is my pick.** It sits between Inscryption and a map screen: a dealer across a table lays out a level as face-down cards, and you push a piece across them. It is a map made of cards, dealt by somebody, which is where a card game should look for its map.

### Inscryption (weighted heaviest)

**How the map works.** Act 1 is a Slay the Spire style branching route: you travel from the bottom to the top and pick one branch at a time ([Wikipedia](https://en.wikipedia.org/wiki/Inscryption), [Prima](https://primagames.com/gaming/inscryption-map-symbols-act-1-guide)). Nodes are card battles, card gains, and utility stops: backpack, campfire, woodcarver, mycologists, trader, sacrifice stones and altars. Regions end in bosses, and the bosses are the same dealer in different masks ([Pocket Tactics](https://www.pockettactics.com/inscryption/leshy), excerpt). One essay describes Leshy laying out a physical map, then pulling it away and putting out the combat board for a fight ([Medium](https://fayeseidlers.medium.com/inscryption-a-simple-game-about-deck-building-d49bc10cf034), excerpt). The wiki describes a figurine standing for the player on the map ([Act I](https://inscryption.fandom.com/wiki/Act_I), excerpt).

**The decision per step.** On paper it is a small one: which kind of stop. The interesting part comes after arrival, where the stop asks you to spend a card. You sacrifice one at the stones to move its power to another. You join two copies at the mycologists. At the campfire the first boost is safe and each further one risks the survivors eating the card ([Pro Game Guides](https://progameguides.com/inscryption/how-do-campfires-work-in-inscryption/), excerpt). Exact odds vary by source and version, so treat numbers as **unverified**.

**Why it is fun.** Three separate mechanisms:

1. *Somebody is playing against you.* A [DiGRA 2025 paper](https://dl.digra.org/index.php/dl/article/download/2474/2467/2503) describes the opening: one warm light over a wooden table, darkness on all sides, then "a pair of eyes opens in the darkness beyond the light". It argues that being addressed directly from across the table is what puts the player in the scene. The cheapest version of this is light, dark and two eyes. It needs no character model.
2. *Every node is an object being handled*, not a menu. The map is a thing on the table, and so are the scales, the pliers and the totem.
3. *The stops change cards you already love.* The stake is attachment, so a small decision feels large.

Daniel Mullins said much of the draw "exists outside of the rules of the game", naming the mysterious antagonist and the strange fixtures in the cabin ([Game Developer](https://www.gamedeveloper.com/design/inscryption---daniel-mullins-games)).

**What players complain about.** Later acts lose the cabin's grip: GameSpot's reviewer said Act 1 sets a bar the other acts do not reach, and that losing to the draw is frustrating ([GameSpot](https://www.gamespot.com/reviews/inscryption-review-house-of-cards/1900-6417788/), excerpt). The lesson is that the framing was carrying the game.

**Steal.** A presence who shares the map with you and reacts to what you do on it.

**Would not transfer.** Horror tone (this game has cute monsters and a hero called Squire Bob), a first-person 3D table, and permanently eating cards: some Siegelings here have only one move, so a burned card could leave one with nothing to do.

### Darkest Dungeon (pressure and attrition)

**How the map works.** Rooms joined by corridors, walked in steps, with a torch that burns down. From the [Light Meter wiki page](https://darkestdungeon.wiki.gg/wiki/Light_Meter):

- The light meter starts at 100. A step costs 6 in a new segment and 1 in an explored one.
- Bright light adds 15% to scouting. In the dark, heroes are surprised far more often (+40% at zero) and take up to 40% more stress.
- The dark also pays: extra curio loot runs from 25% in dim light to 95% at zero.
- You can lower the light on purpose, in steps of 25.

Entering a room triggers a scouting check that may reveal nearby rooms and corridors ([wiki glossary](https://darkestdungeon.wiki.gg/wiki/Glossary), excerpt).

**The decision per step.** Is it worth going on, and do I pay a torch to do it safely? Provisions are bought before the trip, so every torch burned was also a choice made in town.

**Why it is fun.** One meter carries information, danger and reward together. You are never managing "light"; you are deciding how greedy to be, and the screen dims to show it. Chris Bourassa said the game is at its best with a high level of risk and reward, and described the team reacting when players found a way to stall and clear stress safely ([GamesBeat](https://gamesbeat.com/darkest-dungeon-designers-really-arent-sadists-were-realists/), excerpt). A narrator comments on success and failure ([Steam page](https://store.steampowered.com/app/262060/Darkest_Dungeon/)).

**What players complain about.** The corridor walking itself is slow, and losses can feel dictated by dice (**unverified**, general memory).

**Steal.** Darkness as an offer. The dark must pay, or light is just a tax.

**Would not transfer.** Step-by-step walking, a second stress bar per creature, and buying supplies in advance. All three add screens and bookkeeping to a one-thumb game.

### Slay the Spire (the path decision)

**How the map works.** Up to six locations per floor, with 1 to 3 exits from each room. The base odds are 53% normal fight, 22% unknown, 12% rest, 8% elite and 5% shop. Treasure sits mid-act, and a rest floor sits before the boss ([Map Generation wiki](https://slaythespire.wiki.gg/wiki/Map_Generation)). Unknown rooms are decided on entry, and any result that has not come up lately gets more likely ([Map Location wiki](https://slaythespire.wiki.gg/wiki/Map_Location)).

**The decision per step.** Mostly made at the start of the act: count elites, rests and shops along each route and commit to a shape. Each step then asks whether your health and deck still support that plan.

**Why it is fun.** The map turns random fights into risks you chose. Anthony Giovannetti said the paths were "inspired by FTL" and that navigating the map adds risk, reward and planning ([Game Developer](https://www.gamedeveloper.com/disciplines/road-to-the-igf-mega-crit-games-i-slay-the-spire-i-)). It works because the stops pull against each other: an elite gives a relic but costs health; a campfire heals or upgrades, not both.

**What players complain about.** If one kind of stop is simply best, the map goes flat. In one [Steam thread](https://steamcommunity.com/app/646570/discussions/0/3160848559779551994) a player who always takes the route with most rest sites calls the decisions "kind of boring", while others in the same thread take as many elites as they can. That disagreement is the sign of a healthy map. In Slay the Spire 2 the team reworked generation to limit maps "overflowing with early monster rooms and not much else" ([PCGamesN](https://www.pcgamesn.com/slay-the-spire-2/patch-notes-regent-buffs)), so generator rules are design, not plumbing.

**Steal.** Stops that conflict, and rules that guarantee the conflict appears.

**Would not transfer.** Its length. Fifteen-odd floors across six columns does not fit 8 rows of 2 to 5 on a phone.

### Chaos Zero Nightmare (presentation quality)

**How the map works.** Its roguelike mode is called Chaos. The map changes each run, and guides tell you to read it first and choose a general route ([GameWith](https://gamewith.net/chaoszeronightmare/72522)). Areas are normal battle, elite battle, unidentified area (an event), safe zone (with or without a shop), waypoint, and boss ([GameWith area list](https://gamewith.net/chaoszeronightmare/70803)). A safe zone lets you rest or train, not both. A shop is shown by the shape of the safe zone icon, so it can be planned for. After a win there is a small chance a powerful monster intrudes, which you can flee or fight for strong gear.

**The decision per step.** Close to Slay the Spire's, with stress added: damage fills a stress gauge, and a full gauge breaks the character and turns their cards into breakdown cards until you play them away ([PlayDay review](https://playday.one/2025/12/01/chaos-zero-nightmare-review); [GameWith stress guide](https://gamewith.net/chaoszeronightmare/70806), excerpt).

**Why it is fun.** Mostly delivery: weighty sound, flashy but readable animation, characters who visibly suffer. The PlayDay reviewer called exploring the Chaos "rather addicting".

**What players complain about.** One roundup of reviews says presentation drops outside battle, where "the battlefield looks premium and the connective tissue looks bargain-bin", and tutorials are muddy ([FinalBoss](https://finalboss.io/chaos-zero-nightmare-looks-incredible-in-battle-but)). That is a warning for us, because a map *is* connective tissue. The gacha pressure is also widely disliked.

**Steal.** Every state change gets a designed moment with motion, sound and a held beat.

**Would not transfer.** Its art budget. Match its timing and feedback, not its asset count.

*Not verified:* I could not get a clear image or description of the Chaos map screen itself. The [official site](https://chaoszeronightmare.onstove.com/en) returned almost no text. Reed should look at video before scoring against it.

### Hand of Fate (my fifth)

**How the map works.** A cloaked dealer, "who acts both as your guide and nemesis", lays encounter cards face-down to make a board, and you move a piece from card to card ([PC Gamer](https://www.pcgamer.com/hand-of-fate-review)). The deck mixes your cards with his. Each move costs one food and heals a little; with no food, each move costs health instead ([Wikipedia](https://en.wikipedia.org/wiki/Hand_of_Fate_(video_game)) and reviews, excerpts).

**The decision per step.** Which face-down card, and how many more steps can I afford before I look for the exit?

**Why it is fun.** Turning a card over is a small drumroll you control, and it happens every step. The dealer means bad luck has a face, so a nasty card feels like his move and not like a random number.

**What players complain about.** Repetition. PC Gamer's reviewer soured on repeated encounters about two thirds of the way through, and other critics agree ([OpenCritic](https://opencritic.com/game/110/hand-of-fate), excerpt). Face-down cards stop being exciting once you know everything in the deck.

**Steal.** The flip.

**Would not transfer.** Fully blind cards. With no hint on the back there is no decision, only a lottery.

## 2. Fourteen more, chosen for different kinds of navigation

| # | Game | Kind of navigation |
|---|---|---|
| 1 | FTL | pursuing threat |
| 2 | Void Bastards | resource-limited hops |
| 3 | Loop Hero | building the road from cards, looping |
| 4 | Roguebook | fog painted away with ink |
| 5 | Darkest Dungeon II | road trip with branches |
| 6 | Nowhere Prophet | convoy, map revealed as you go |
| 7 | Curious Expedition 2 | open hex map, sanity as fuel |
| 8 | The Banner Saga | caravan that starves |
| 9 | Ring of Pain | dungeon as a ring of cards, two neighbours |
| 10 | Arkham Horror: The Card Game | locations as physical cards, a doom clock |
| 11 | Hades | doors that show their reward |
| 12 | Balatro | skipping as a priced choice |
| 13 | Monster Train | two bundled tracks |
| 14 | Griftlands | jobs and people instead of rooms |

**1. FTL.** *Map:* beacons joined by jumps, an exit, and a rebel fleet that advances every jump and swallows beacons ([Wikipedia](https://en.wikipedia.org/wiki/FTL:_Faster_Than_Light), excerpt). *Step decision:* one more beacon for scrap, or run? Guides say to jump out just before the fleet catches you ([GOG forum](https://www.gog.com/forum/ftl_advanced_edition/tips_for_victory), excerpt). *Fun because* the limit on greed is visible, moving, and shared by every choice. *Complaint:* distances are hard to judge, so guides suggest a measuring aid. *Steal:* a threat that moves when you move. *No transfer:* wandering a big sector. Our Lands are 8 rows deep and 2 to 5 wide.

**2. Void Bastards.** *Map:* a star chart where each hop costs one fuel and one food, and each ship lists its loot and enemies in advance (search excerpts, including [Giant Bomb](https://www.giantbomb.com/games/3030-70968/)). *Step decision:* dock, or spend supplies to drift past? *Fun because* the preview is honest and passing is a real option with a price. *Complaint:* the loop repeats (**unverified**). *Steal:* tell the truth on the label, then charge for skipping. *No transfer:* two fuels.

**3. Loop Hero.** *Map:* an empty loop. Fallen monsters drop land cards and you place them, so you build your own danger ([Game Developer postmortem](https://www.gamedeveloper.com/design/postmortem-loop-hero)). Placing cards also brings the boss closer. Retreating at camp keeps everything, elsewhere 60%, dying 30% ([Twinfinite](https://twinfinite.net/guides/loop-hero-return-to-camp-how/), excerpt). *Step decision:* how hard can I make the next lap? *Fun because* you are the author of the difficulty. *Complaint:* grindy and repetitive ([TechRadar](https://www.techradar.com/news/i-love-loop-hero-but-it-doesnt-respect-my-time-at-all), excerpt). *Steal:* the team's rule to "limit ourselves to a small number of elements, but polish each of them". *No transfer:* automatic combat over many laps.

**4. Roguebook.** *Map:* a mostly blank hex page. Limited brushes and inks reveal areas; winning a fight always gives more, and when it is gone you must face the boss ([PC Gamer](https://pcgamer.com/roguebook-review)). *Step decision:* where do I spend sight? *Fun because* information is a thing you hold, aim and use up, and fighting refills it. *Complaint:* what you uncover is still largely luck ([Gideon's Gaming](https://gideonsgaming.com/roguebook-review/), excerpt). *Steal:* sight as a spendable tool, not a passive stat. *No transfer:* a hex map to pan around with a thumb.

**5. Darkest Dungeon II.** *Map:* you drive a coach down branching roads between inns. *Step decision:* left or right. *Fun because* the road is a strong mood. *Complaint, and the most useful one here:* one [Steam thread](https://steamcommunity.com/app/1940340/discussions/0/4434444088611201975) says the first game's "press your luck" loop became "pick a path until you die". Others there disagree. *Steal:* the lesson. Atmosphere on top of a plain fork does not make the fork interesting. *No transfer:* driving as filler.

**6. Nowhere Prophet.** *Map:* nodes for a convoy that needs food and hope. Some nodes reveal new neighbours, which PC Gamer said gives a stronger sense of exploration than Slay the Spire ([PC Gamer](https://www.pcgamer.com/uk/nowhere-prophet-plays-like-a-cyberpunk-slay-the-spire/), excerpt). *Step decision:* follow known ground or open new ground? *Fun because* the map grows. *Complaint:* the travel resources matter less than they first seem ([Wccftech](https://wccftech.com/review/nowhere-prophet-review-going-somewhere-good), excerpt). *Steal:* arriving somewhere should show you something new. *No transfer:* two travel meters nobody needs.

**7. Curious Expedition 2.** *Map:* an open hex island; moving drains sanity, and rough terrain costs more ([TheXboxHub](https://www.thexboxhub.com/curious-expedition-2-review/), excerpt). *Step decision:* direct and costly, or round and cheap? *Fun because* the ground itself is a price list, and gear changes the prices. *Complaint:* combat is the weak half. *Steal:* companions and gear that change what travel costs. *No transfer:* free-form pathing.

**8. The Banner Saga.** *Map:* a caravan crosses a painted world while supplies and morale fall. Stoic described it as "a bit like King of Dragon Pass meets Oregon Trail" ([PC Gamer](https://pcgamer.com/the-banner-sagas-branching-narrative-and-travel-events-detailed-in-kickstarter-update), excerpt). *Step decision:* rest and eat, or push on? *Fun because* you see the line of people you are deciding for. *Complaint:* events can punish without warning (**unverified**). *Steal:* show the warband on the road. *No transfer:* long travel scenes.

**9. Ring of Pain.** *Map:* the dungeon is a ring of cards. You act on your left or right neighbour: fight it, or try to sneak past ([TheSixthAxis](https://www.thesixthaxis.com/2020/10/15/ring-of-pain-review/)). *Step decision:* two cards, nearly always. *Fun because* there is rarely a step without a choice, and the game shows the damage you would take. *Complaint:* shrines give no hint and the reviewer found them not worth the risk. *Steal:* two options every step with honest odds, and never a mystery with no clue. *No transfer:* merging map and combat.

**10. Arkham Horror: The Card Game.** *Map:* location cards on a table. An agenda gains doom each round and flips when full; a designer calls doom perhaps the primary driving force for tension in the game ([designer blog](https://www.goodreads.com/author_blog_posts/20638679-behind-the-curtain-enemies?tab=book), excerpt). *Step decision:* investigate more, or move before the clock turns? *Fun because* the enemy has a plan that advances without asking you. *Complaint:* setup and rules load (**unverified**). *Steal:* the opponent's progress shown as an object on the table. *No transfer:* upkeep phases.

**11. Hades.** *Map:* no map; each door usually shows what you will get behind it ([Kotaku](https://kotaku.com/hades-level-design-is-less-random-than-it-seems-1845254545), excerpt). *Step decision:* which reward do I need now? *Fun because* a choice takes two seconds and is always about your build. *Complaint:* little long-range planning (**unverified**). *Steal:* the reward symbol at the moment of choice, big enough for a thumb. *No transfer:* having no map at all.

**12. Balatro.** *Map:* small blind, big blind, boss. You may skip the first two for a tag, giving up the payout and a shop visit ([Balatro wiki](https://balatrowiki.org/w/Tags)). *Step decision:* is this bonus worth what I give up? *Fun because* the reckless option is printed on the button with its price. *Complaint:* the wiki generally advises against skipping more than once, so the option can fade out of view. *Steal:* put the bargain in plain words. *No transfer:* skipping a stop outright. Our Lands are too short to lose one.

**13. Monster Train.** *Map:* after a fight the track splits, and each side passes several stops ([PC PowerPlay](https://www.pressreader.com/australia/pcpowerplay/20200803/284666144474803), excerpt). *Step decision:* which bundle? *Fun because* you weigh two sets, so there is always something given up. Some fights also offer extra difficulty for a boon (search excerpt). *Complaint:* a thin map with little mood (**unverified**). *Steal:* opt-in danger with a stated prize. *No transfer:* a map with no identity.

**14. Griftlands.** *Map:* fixed locations whose availability shifts; you pick jobs, and people take sides ([Wikipedia](https://en.wikipedia.org/wiki/Griftlands), [Game Informer](https://www.gameinformer.com/review/griftlands/griftlands-review-great-friends-in-low-places), excerpts). *Step decision:* who do I help? *Fun because* stops are people. *Complaint:* main story beats repeat between runs. *Steal:* the foe at the end of the road has a name and an opinion. *No transfer:* relationship tracking.

**Also noted.** Across the Obelisk: one reviewer said that once you learn the maps, too little is random about which events appear and which path is right ([LessWrong review](https://www.lesswrong.com/posts/u3w2h5HerCFAwJJNj/spoiler-free-review-across-the-obelisk), excerpt). I also looked at Night of the Full Moon and Meteorfall for phone-first choice design, but could not confirm how their encounter choices work, so I left them out.

## 3. Patterns across all nineteen

1. **A good step has a cost on both sides.** Spire's campfire, FTL's fleet, Balatro's skip. Where one option is just better, the map goes dull.
2. **Partial information beats both full and none.** Spire shows types but hides what the unknown rooms are. Hades shows the reward. Ring of Pain's unhinted shrines are where a player feels cheated.
3. **Sight is best when you spend it yourself.** Roguebook's ink and Darkest Dungeon's torch are things you decide to use. A passive "vision range" stat is not a decision.
4. **Danger has to pay.** Darkness with better loot is a temptation. Darkness that only hurts is a chore.
5. **An opponent who moves turns luck into rivalry.** Leshy, the Hand of Fate dealer, the rebel fleet, the doom agenda.
6. **One meter is enough.** Nowhere Prophet's travel resources are the ones a reviewer found less central than they looked.
7. **Mood cannot rescue a dead fork.** Darkest Dungeon II's road is the clearest example.
8. **Repetition kills mystery.** Hand of Fate and Across the Obelisk both lose people when the same encounter turns up again.

## 4. The current Siege map, measured

I created 400 real guest expeditions through `/api/siege/run/new` and walked random paths through the first Land (**measured**; a Python copy of the generator over 20,000 Lands gave matching figures).

| Measurement, first Land | Result |
|---|---|
| Steps with only one exit (rows 0 to 5) | 49% |
| Forks per Land where the options are different types | 2.3 |
| Forks per Land that set a fight against a non-fight | 0.95 |
| Fights before the boss on a random path | 2.1, including the forced opener |
| Most fights possible, averaged over maps | 3.2 |
| Fewest possible, averaged over maps | 1.2 |

So half the time there is nothing to choose, and the basic roguelike question (fight for growth, or play safe?) comes up about once per Land.

Two causes in code:

- The generator gives each node one exit and only a 45% chance of a second (`SiegeContentService.java`, `generateSegments`).
- Land theming then turns 45% of the remaining mid-Land Skirmishes into the Land's feature stop (`SiegeLand.java:102`), so most maps fill up with friendly stops.

**Events repeat.** Outside puzzles (15%), an event is the Land's single named event 75% of the time (`SiegeService.java`, `openEvent`). That puts about 64% of event stops on the same scene, and in Stormspire, Hollow March, Dreamfold and Aurora Expanse the feature stop *is* an event.

**What it looks like.** See `img/before-mobile.png` (390x844) and `img/before-desktop.png` (1920x1080).

- On the phone the boss is off screen. The map is 840px tall in a 694px window, and mid-Land the boss icon sits behind the title bar.
- On the phone the map shows no health at all. The party strip is hidden (`siege-fab.css:1041`), so the number that should drive every route choice is missing.
- There is no player piece. Your position is a slightly different circle, and travelling is a tap followed by another screen.
- Nothing is hidden and nothing reacts. The painted Land behind the map is lovely and has no relation to the nodes on top of it.
- Smith, Caravan and Event have no colour in `NODE_TINT` (`adventure.js:129`), so they share the Skirmish's grey-blue ring.
- On desktop one click travels at once with no preview, the nodes are small on a very wide field, and the page title crowds the back link.

**What already works and must survive.** The bottom dock with its preview tray, the Lands and their art, the pixel stop icons, the Land transition, and the interactive stops themselves. The weak part is the space between stops.

## 5. Candidate mechanics rated for this game

Scores are 1 to 5 and are my judgement. For cost and risk, higher is worse.

| Mechanic (from) | Fun | Fit | Cost | Risk | Verdict |
|---|---|---|---|---|---|
| Every step has two exits that differ (Spire, Ring of Pain) | 5 | 5 | 1 | 2 | Do it first, whatever else ships |
| Face-down stops with a readable back (Hand of Fate) | 5 | 5 | 3 | 3 | Core |
| Lantern you spend to look ahead (Roguebook, Darkest Dungeon) | 5 | 5 | 3 | 3 | Core |
| The Land's boss watches and makes moves (Inscryption, FTL) | 5 | 5 | 3 | 3 | Core |
| A piece that walks the board (Inscryption) | 4 | 5 | 2 | 1 | Core |
| Party health on the phone map | 3 | 5 | 1 | 1 | Core, it is a missing basic |
| Push-your-luck campfire on a card (Inscryption) | 4 | 4 | 3 | 3 | Second wave |
| Army that overruns rows behind you (FTL) | 4 | 4 | 4 | 4 | Alternative direction |
| Building the road from a hand of cards (Loop Hero) | 4 | 3 | 5 | 5 | Alternative direction |
| Food or supplies per step (Hand of Fate, Banner Saga) | 2 | 2 | 3 | 3 | No, a tax without a choice |
| Stress per Siegeling (Darkest Dungeon, Chaos Zero) | 3 | 2 | 5 | 5 | No, that is a combat project |
| Hex or free-roam map (Curious Expedition 2) | 3 | 2 | 5 | 5 | No, wrong shape for a thumb |

## 6. What the owner will probably love, and why

- **Turning a card over.** It is the one touch that is both "card game" and "map", and it is satisfying to do with a thumb.
- **Somebody at the end of the road.** Squire Vex or the Hollow Warden watching from the dark, and moving a piece when you get careless. The owner asked for the Inscryption direction, and this is its heart. It also uses boss names the game already has.
- **Walking in the dark on purpose.** Darkest Dungeon's greed in a single tap.
- **The warband mattering on the map.** A Fire Siegeling should be useful in Emberfall before the battle starts.
- **Small and finished.** The owner said indie but fun. One idea with a full set of animation and sound will read as quality; five half-finished systems will not.

## 7. Could not verify

- Inscryption's exact campfire odds, and the precise look of its map (I found no page describing fog or how the map scrolls).
- The look of Chaos Zero Nightmare's map screen.
- Hand of Fate's exact food numbers beyond review excerpts.
- Anything marked **unverified** above.
