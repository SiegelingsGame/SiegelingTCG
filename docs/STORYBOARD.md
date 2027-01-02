# Campaign Storyboard: Bob's Road to the Iternal Lord

The single source of truth for the campaign story. It is meant for anyone working on the
project: Claude, Codex, Cursor, other agents, and people.

- **Before** you build anything that touches the story (cutscenes, dialogue, quests, characters, bosses), read the act and beat it belongs to.
- **After** you ship it, update that beat's **Status** and add a line to the [Dev log](#dev-log).
- If the story itself changes, edit the beat here first, then build. Don't let code and this file drift apart.
- Don't settle an [open question](#open-questions) yourself. Ask the owner, then record the answer here.

Status legend: ✅ shipped (merged and deployed) · 🔶 in review (open PR) · 🛠 in progress · ⬜ planned · ❓ needs a decision.

---

## Logline

Squire Bob wants to become a SiegeKnight. After he earns his first four Sigils, the four Knights
knight his rivals instead, and Bob is recommended to serve an Outer Knight. His knighting
ceremony is interrupted by the cosmic Siegeling **Cosmosis**, which tears the world apart. Still
"Squire" Bob, he watches champion after champion fail to bond with the legendary **Iternity**,
until his friends convince him to try. He passes the Elder Trials and the Trial of Lords, bonds
with Iternity as the **Iternal Lord**, and defeats Cosmosis and the rival who betrayed him. Then,
in the false peace that follows, **Raidlord Akhar** strikes. What is left of the kingdoms band
together, rebuild while the raiders tear things down, carry the war to Akhar, and build the wall.
The game ends with no more divided kingdoms, and a world to rebuild.

## Structure at a glance

| Act | Arc | Ends with |
|---|---|---|
| **1. The Squire's Road** | Quest 1: the first four Sigils, then the knighting ceremony where the rivals are knighted and Bob is recommended to an Outer Knight. Quest 2: training with the Outer Knight, dungeons, four trials with the Outer Knights. | Bob's knighting, interrupted by Cosmosis |
| **2. Cosmosis** | Bob, technically knighted but not truly a Knight, watches others fail to bond with Iternity. His friends convince him to finish his trials: the Elder Trials (his real knighting), then the Trial of Lords. He bonds with Iternity. | Battle with Cosmosis and the rival who bonded with it. Both legendaries disappear |
| **3. Akhar** | Peace is feigned. Akhar is revealed. The surviving kingdoms band together and rebuild while the raiders destroy. They carry the war to Akhar and build the wall. | One united world, to be rebuilt |

## Elements

| Group | Elements | Who belongs to it |
|---|---|---|
| Core (the starters) | Fire, Earth, Ice, Wind | The four SiegeKnights of the opening, their squires (the rivals), the starters |
| Outer | Water, Metal, Electric, Poison | The Outer Knights. One of them takes Bob as personal squire |
| Elder (the old orders) | Light, Shadow, Psychic, Undead | Woken by Cosmosis's cataclysm. Their Knights and legendaries are the Elder Trials |
| All twelve | — | The twelve **Siegelords**, one per element: the Trial of Lords |

Weakness chart (from `CLAUDE.md`): Fire > Ice > Wind > Earth > Fire; Water > Fire/Ice;
Metal > Earth/Wind; Electric > Wind/Fire; Poison > Ice/Earth; Shadow > Psychic > Light > Undead > Shadow.

## Tables set by Bob's starter

These tables live in code in `js/campaign-story.js` (the client) and in `CampaignContent` (the server).
Change them there and here together.

### Who takes Bob's place, and who knights whom (Quest 1's knighting ceremony)
Bob's affinity Knight knights the rival whose element **beats Bob's starter**: the foil. That rival's
own Knight takes the squire the affinity Knight passed over. The other two Knights keep their own squires.

| Bob's starter | Lady Pyla (Fire) knights | Tweeg (Earth) knights | Glacia (Ice) knights | Ser Airek (Wind) knights | **Took Bob's place (the foil)** |
|---|---|---|---|---|---|
| Sundile (Fire) | Kellan | Tessa | Milo | Nia | **Kellan** (Earth beats Fire) |
| Cacty (Earth) | Tessa | Nia | Milo | Kellan | **Nia** (Wind beats Earth) |
| Fawny (Ice) | Milo | Kellan | Tessa | Nia | **Tessa** (Fire beats Ice) |
| Breezee (Wind) | Tessa | Kellan | Nia | Milo | **Milo** (Ice beats Wind) |

The foil is also the rival who later bonds with Cosmosis (beat 2.6). Until then they are the friendliest
of the four toward Bob (`CampaignStory.foilFor`; their road chat is warm), so the betrayal lands as an
"of course... I was starting to trust you" shock: hinted at, but not expected.

### Which Outer Knight takes Bob (Quest 2)
The Outer Knight's element beats Bob's starter, so the training covers his partner's weakness.

| Bob's starter | Outer Knight's element | Content id today |
|---|---|---|
| Sundile (Fire) | Water | `trainer04` |
| Fawny (Ice) | Poison | `trainer32` |
| Cacty (Earth) | Metal | `trainer23` |
| Breezee (Wind) | Electric | `trainer08` |

## Cast

### Bob and his partner
- **Squire Bob** (`squire-bob`): the player character. He wants to be a squire, then a Knight, and ends as the Iternal Lord.
- **The starter**: whichever of Sundile, Cacty, Fawny or Breezee comes to Bob in the prologue. It decides Bob's affinity Knight, the foil rival and his Outer Knight.

### The four SiegeKnights (core elements)
| Knight | Element | Home realm | Legendary | In-game id |
|---|---|---|---|---|
| Lady Pyla | Fire | Emberfall | Pylord | `pyla` |
| Tweeg | Earth | Rootwild | Gymstone | `tweeg` |
| Glacia | Ice | Frostveil | Glaciemperor | `glacia` |
| Ser Airek | Wind | Zephyr Reach | Aerovane | `ser-airek` |

### The rival squires
Bob first meets them on the Wildlands road after Sanctuary City (beat 1.3). Each Knight sent their squire
ahead to guard the road to their realm. They may become playable characters later (not decided).

| Rival | Archetype | Look | Signature move | Squire of (road) | Art |
|---|---|---|---|---|---|
| **Tessa** | the duelist | copper bob, red vest, wooden practice sword | quick sword lunge | Lady Pyla (Emberfall road) | [concept](story/rivals/tessa-concept.webp) · [8-dir](story/rivals/tessa-moves.webp) |
| **Kellan** | the defender | plum hoodie, cargo shorts, round buckler | shield shove | Tweeg (Rootwild road) | [concept](story/rivals/kellan-concept.webp) · [8-dir](story/rivals/kellan-moves.webp) |
| **Milo** | the trickster | silver hair, amber goggles, teal windbreaker | bait with a sidestep, then dart in | Glacia (Frostveil road) | [concept](story/rivals/milo-concept.webp) · [8-dir](story/rivals/milo-moves.webp) |
| **Nia** | the tactician | twin puffs, white headband, green scarf, field vest | wind feint | Ser Airek (Zephyr Reach road) | [concept](story/rivals/nia-concept.webp) · [8-dir](story/rivals/nia-moves.webp) |

In-game art: `img/sprites/<id>/`. It holds the 2.5D walk atlas (`atlas.webp`), the paper cutout (`stage.webp`) and
the action sheet (`actions.webp`: idle, walk, attack, cheer, hurt, fainted, 4 frames each). Sources are in
`tools/sprites/campaign-knight-source/`, and the tools are `slice-campaign-knight-sheets.py`, `build-sprite-atlas.py`,
`build-stage-figures.py` and `build-rival-actions.py`.

### Later cast
- **The Outer Knights** (Water, Metal, Electric, Poison). Today they are roster trainers (see the table above) and need names and art ❓.
- **The Elder Knights** (Light, Shadow, Psychic, Undead): `trainer35`, `trainer07`, `trainer29`, `trainer26`. Their legendaries are Patience, Penitence, Gos and Mors.
- **The twelve Siegelords**: one per element. They don't exist in campaign content yet. The name "Siegelord" is already used for Siege-mode bosses (`SiegeContentService`) ❓.
- **Iternity**: the legendary of the Trials. No Lord has bonded with it in centuries. The dashboard card is Neutral, with Psychic, Light, Undead, and Shadow notches. Art in the scenes is `/img/siegelings/iternity.webp`.
- **Cosmosis**: the cosmic legendary whose arrival causes the cataclysm. It ends bonded to the foil rival. Its card is in the catalog as `cosmicoracle` (Psychic, Legendary), with card overlay art and sprite images (owner, 2026-12-08); the 1.8 scene uses that art.
- **Raidlord Akhar** (`raidlord-akhar`): behind the raiders from the very first scene. He reveals himself in Act 3, once the world thinks it is safe.

---

## Act 1: The Squire's Road

### Quest 1: The first four Sigils

#### 1.1 Prologue: the Old South Road ✅
Bob tags along with four SiegeKnights. They find Siegelings caught in raider cage traps and lie in wait.
The raiders return and are beaten, and the Knights open the cages. The freed Siegelings turn to Bob and one
comes to him: the starter pick. The Knight of that element (Bob's affinity Knight) invites him along. The
other three bond with the Knights of their elements and leave with them. No other squires are in this
scene, and the named rivals are **not** in it either.
- Paper pop-up diorama, beats `approach → ambush → secured → shy → choose → affinity → invite → depart → arrive`.
- Code: `js/campaign.js` (`PROLOGUE`, `PROLOGUE_ORDER`), `js/campaign-intro.js` (`paperStage`), `css/campaign.css` (`.pp-story`).
- PRs: #1385 ✅, #1386 (cutouts in rows of depth) ✅, #1395 (depth drawn in 2D for iPhone) ✅, squires removed 🔶.

#### 1.2 To Sanctuary City ✅
The three Siegelings Bob didn't pick go with the Knights of their elements. The party walks to Sanctuary
City, and the paper scene zooms through the gate into the 2.5D city. The Knights register their teams at
the Arena before heading home, and Bob can find them around town: Ser Airek at the Arena steps, Pyla at the
forge, Tweeg at the provisions shop, Glacia by the fountain. Each has a short chat, then leaves. Leaving the
city sends the rest home. A new game always starts **inside** the city, just within the south gate, with the optional
goal "Find the Knights (n/4)" on screen until he leaves or has met all four.
- Code: beats `depart → arrive`, `enterCityFromPaper()`, `CampaignRun.cityKnights`, `POST /api/campaign/city-knight`, dialogue trees `city-<knight>`.
- PR: #1387 ✅.
- 🛠 Optional city visits (1.2 and 1.4). Wren draws the Arena crowd in Sanctuary. Each elemental city has a
  resident with a short local story, a supply shop, a Siegeling broker and a caravan trader. These conversations
  stay available in free roam and do not advance the main story. See `campaign-dialogue.js` (`households`).

#### 1.3 The rivals on the road 🔶
The foil is the first one Bob meets: they wait just outside the Sanctuary gate and stop him **every time he
leaves**, until he wins. It is his first battle, a friendly **Siege** that doubles as the Siege tutorial (the foil coaches it, one tip a round).
Winning clears the foil's road post. The other three guard the Wildlands roads to their Knight's realms, each
with a first-meeting chat and an **Arena** duel, and each stops him every time he passes until beaten; none of these
talks can be declined. Once Bob has sparred, they tell him squires don't battle like
that, they settle it in the Arena: the first clue that the foil is different. The foil is warm toward Bob; the
others needle him.
- Code: `spar-rival` and `road-rival` actors (`campaign-adventure-map.js`), `spar-<rival>` and `road-<rival>` dialogue trees, `CampaignService.startSpar` (`POST /api/campaign/spar`, `CampaignWildSupport.startSpar`), the coach on the Siege page (`adventure.js renderSparCoach`, `CampaignStory.SPAR_TIPS`), `CampaignContent.ROAD_RIVAL_SQUIRE` / `FOIL_ROAD_BY_STARTER_LAND`.
- PRs: #1390 ✅ (road rivals), #1391 🔶 (the foil at the gate).

#### 1.4 The realms and the first four Sigils ✅ (current game loop)
Bob rallies the four core realms. In each he beats the realm Knight, passes the temple's four trials (Siege,
Arena, Siege, Arena) and beats its Legendary for a Sigil.
- Code: `CampaignContent` (`REALM_KNIGHT_BY_LAND`, `TEMPLE_TRIALS`, `LEGENDARY_BY_ELEMENT`, `SIGILS_TO_UNLOCK_AKHAR`), `CampaignService`.
- Akhar's fortress no longer opens at four Sigils (`CampaignContent.AKHAR_OPEN_IN_QUEST_ONE = false`); he returns in Act 3.

#### 1.5 The knighting reveals: passed over 🔶
Each time Bob brings a realm's Sigil back to its Knight, a cutscene shows that Knight has **already knighted**
the rival who got there first (see [the table](#who-takes-bobs-place-and-who-knights-whom-quest-1s-knighting-ceremony));
the new knight stands beside them from then on. Bob's affinity Knight is the last, and never mentions a
knighting. With all four Sigils Bob arrives as they knight the **foil**, the friend from the gate. A Knight
knights only **two a year**, so there's no place left; the affinity Knight recommends Bob to an Outer Knight,
who takes him as squire. **The game ends here for now** (end card "Quest 1 complete"), and free roam goes on.
- Code: `CampaignService.showSigil` (`POST /api/campaign/show-sigil`), `CampaignRun.knightingsSeen` / `outerKnightId`, `runView.story`, `CampaignStory.REVEAL` (the lines), `js/campaign-cutscene.js` (the scene), `campaign.js playKnighting`.
- ⬜ The Outer Knights still use their trainer-card art; they need cutouts like the Knights.

### Quest 2: The Outer Knight

#### 1.6 Personal squire 🛠
Bob becomes the personal squire of the Outer Knight chosen by his starter (see
[the table](#which-outer-knight-takes-bob-quest-2)). He trains with them and clears some dungeons.
- Built (branch `claude/act1-quest2-knighting`): after Quest 1 the Outer Knight waits by the Sanctuary fountain
  and calls Bob over; talking plays the oath scene (Bob kneels, "I have no use for a squire anyone else
  wanted"). Training is driving the raiders out of two Wildlands caves (the cave ambushes). The Outer Knight's
  chat says where things stand.
- Code: `CampaignService.swearSquire` (`POST /api/campaign/outer/swear`), `outerNext`, `CampaignRun.squireSworn`,
  `CampaignStory.QUEST2.meet`, `campaign.js talkToOuterKnight / playOuterMeet`, dialogue tree `outer-knight`.
- ⬜ The Outer Knights stand in as their trainer card on a paper stand; sprite prompts are in
  `docs/story/act1-npc-sprite-prompts.md`.

#### 1.7 The four Outer trials 🛠
Bob faces four trials with the Outer Knights (Water, Metal, Electric, Poison). If he does well, he will be knighted.
- Built: in Sanctuary City, Siege (Water), Arena (Metal), Siege (Electric), Arena (Poison), following
  `TEMPLE_TRIALS`. Each opens with a short scene on that Knight's land (title card, the Knight steps up) and,
  once passed, a stinger back on the map (the Knight salutes, the Outer Knight says what is left).
- Code: `startOuterSiege` (`POST /api/campaign/outer/siege`), `ArenaKind.OUTER`, `outerKnightEncounter`,
  `outerTrialCleared`, `CampaignWildSupport.startOuterTrial`, `CampaignStory.QUEST2.trialIntro / trialPassed`,
  `campaign.js startOuterTrial / outerTrialStinger`.

#### 1.8 The interrupted knighting 🛠 (end of Act 1)
At Bob's knighting ceremony, **Cosmosis** appears and causes a cataclysm that breaks the world apart and wakes
the old orders (Light, Shadow, Psychic, Undead). Bob is technically knighted, but in Act 2 he is not truly a
Knight: everyone still calls him "Squire" Bob.
- Built: the scene at the Sanctuary Arena (a doorway on the Arena steps, or "Take me to the Arena" with the
  Outer Knight). Festival lanterns and petals, the foil cheering from the front row, another rival heckling,
  the Outer Knight's speech, "Kneel", the oath cut off at "I name you, Sir...", the sky tears, Cosmosis looks
  through, every Sigil goes dark, the Knights get the people out, the foil stays and says "It is beautiful"
  (the clue for 2.6), towers fold like pop-up pages, and the blade still finds Bob's shoulder: "Sir Bob.
  Knight of nothing yet." End card "Act 1 complete". **The game ends here for now**; free roam goes on.
- Code: `knightingCeremony` (`POST /api/campaign/outer/knighting`), `CampaignRun.actOneComplete`,
  `runView.story.cosmosis` (catalog art), `CampaignStory.QUEST2.knighting`, `campaign.js playFinale`.
- ⬜ World-state change: the overworld is scarred, and new areas open (Act 2).

---

## Act 2: Cosmosis

#### 2.1 The worldwide notice ✅
The old orders know they can't stand against Cosmosis alone. Only **Iternity** can, but no Knight, or rather
Lord, has bonded with it in centuries. A notice goes out to the whole world: any Knight or Lord may try. It will
be a great battle, and many may be hurt or die.

#### 2.2 Watching others fail ✅
"Squire" Bob watches challenger after challenger try to bond with Iternity and fail.
- Rivals may appear among the challengers.

#### 2.3 His friends convince him ✅
Bob's friends believe he can do it, and convince him to complete his trials and earn his real knighting.

#### 2.4 The Elder Trials ✅
Bob beats the Light, Shadow, Psychic and Undead Knights and their legendaries (Patience, Penitence, Gos, Mors).
This is the knighting that counts.
- These Knights and legendaries already exist as realm content (`trainer35/07/29/26`, `LEGENDARY_BY_ELEMENT`). They need story wrappers and gating.
- First slice (2.1-2.4, PR #1425): after the Act 1 end card the Outer Knight stays by the Sanctuary fountain. Talking
  to them plays the notice; the Arena doorway plays the failed bonding; the Outer Knight's next talk plays the
  friends scene; then eight Arena duels at the Sanctuary Arena (each Elder Knight, then their Legendary, warded like a
  Sigil fight), each Legendary adding its realm's Sigil. After the fourth, "The Knighting That Counts" and an end card
  that says the Trial of Lords is still to come. Server: `CampaignService.act2Next` / `advanceAct2` / `ArenaKind.ELDER`;
  client: `CampaignStory.ACT2`, `campaign.js` `talkToAct2` / `act2Arena`. Debug (`?debug=1`): "sigils" lands on the Quest 1 send-off, "squire" on the Outer Knight's oath, "ceremony" on the knighting Cosmosis interrupts, "act1" starts Act 2, "elder" starts the Elder Trials.
- Iternity is the Iternity card in the game's data (the Neutral Legendary, art `/img/siegelings/iternity.webp`): the scenes
  show its art in the sky (`CampaignContent.ITERNITY_NAME`, `CampaignStory.ACT2.iternity`). Placeholder until decided:
  Bob's friends (open question 6: for now the two rival squires who are not the foil). The herald has no art yet (a blank
  silhouette). Light is switched off in the bundled live elements, so
  the Light trial needs Light turned on to field the Radiant Warden and Patience.

#### 2.5 The Trial of Lords ✅
A "final four" style test: Bob must beat the twelve Siegelords, one per element. The Lords then let him battle
Iternity. He wins, bonds with it, and becomes the **Iternal Lord**.
- Built (PR #1429): after the Elder Trials the Outer Knight offers the Trial of Lords at the Sanctuary Arena. Twelve
  Arena duels against the existing SiegeLord-tier trainers (level 7, one more Siegeling than Bob up to five, all of
  their element), in three rounds of four: Fire, Earth, Ice, Wind / Water, Metal, Electric, Poison / Light, Shadow,
  Psychic, Undead. A loss partway through a round sends Bob back to that round's first Lord (the "final four"
  reading, `CampaignContent.LORD_ROUND_RESTARTS_ON_LOSS`). Then Iternity, warded like a Sigil fight plus 6 health, with
  escorts from across the elements. Beating it bonds it (`CampaignRun.iternityBonded`), Bob is the Iternal Lord, and an
  end card points Bob to his Outer Knight for 2.6. Scenes: the twelve gather (first time), each Lord's intro, a stinger
  per round, Iternity's descent, the bonding (the foil's seat is empty: a clue for 2.6). Server:
  `ArenaKind.LORD`, `CampaignService` "2.5 The Trial of Lords"; client: `CampaignStory.ACT2.lords*` /
  `iternity*`, `campaign.js` `startLordTrial` / `lordTrialStinger`. Debug (`?debug=1`): "elders" lands on the first
  Lord, "lords" on the Iternity fight.
- Placeholders until decided: the round names (`LORD_ROUND_NAMES`: The Core Lords, The Outer Lords, The Elder Lords),
  the Lords' lines, and the word "Siegelord" itself (open question 2). Iternity is not a Siegeling in the bundled
  catalog, so until it is, the strongest other Legendary fights in its place, renamed and wearing its art, and nothing
  joins Bob's roster when it bonds. Light and Poison are switched off in the bundled live elements, so the Light and Poison
  Siegelords (Solar Sovereign, Plague Regent) need those elements turned on; until then those duels fall back to
  "The Siegelord of Light / Poison" and a mixed pack.

#### 2.6 Cosmosis and the rival 🔶 (end of Act 2)
Bob goes after Cosmosis. The foil rival, still jealous of him, has secretly bonded with Cosmosis through a
ritual, and that bond is how Cosmosis tracked the party. The reveal is an expected shock: "of course... I was
starting to trust you." In the final battle, Iternity and Cosmosis both disappear.
- Built (draft PR): after the bonding, talking to the Outer Knight plays "The Hunt": every time the party moved, the
  seam in the sky pulsed, so something is telling Cosmosis where they are; Iternity's light bends down toward the
  Sanctuary Arena (`CampaignRun.act2Hunted`). The Arena doorway then plays the reveal at night: the foil stands in a
  glowing ritual ring, says why (everyone looked at Bob, nobody at them), Cosmosis opens the seam above them, and Bob
  says "Of course... I was starting to trust you." The final fight (`ArenaKind.COSMOSIS`): the foil as trainer (their
  road's trainer at level 7) with Cosmosis (the `cosmicoracle` card, fighting as "Cosmosis") and a pack of the foil's
  element, five Siegelings in all, with Cosmosis in the center and the escorts built off its notches. Iternity opens in the center of Bob's half and can be benched, which leaves the team weaker. Warded like a Sigil fight plus 6 health. A loss keeps everything. A win (`CampaignRun.cosmosisDefeated`)
  plays the ending on the map: Iternity rises to meet Cosmosis, the two lights fold into one and vanish, the seam closes,
  and an "Act 2 complete" card says Act 3 is still to come. Server: `CampaignService` "2.6 Cosmosis and the rival",
  `act2Next` HUNT / COSMOSIS / DONE; client: `CampaignStory.ACT2.hunt` / `reveal` / `finale`, `campaign.js`
  `startCosmosisFight` / `cosmosisStinger`. Debug (`?debug=1`): "iternity" lands on the hunt, "cosmosis" on the reveal and the final fight.
- Placeholders until decided (open question 7): how the hunt plays (one scene by the fountain for now), where Bob finds
  the foil (the Sanctuary Arena at night), the ritual's details and the foil's lines, what happens to the foil after
  the fight (they are left kneeling in the ring), and whether Bob keeps Iternity's card and the Iternal Lord title once
  Iternity is gone (for now nothing is taken from him).

---

## Act 3: Akhar

#### 3.1 Peace, feigned ⬜
The world thinks the worst is over. Then **Raidlord Akhar**, behind the raiders since the Old South Road,
reveals himself.

#### 3.2 Banding together ⬜
What's left of the kingdoms must band together. They rebuild the world while Akhar's raiders tear it down.

#### 3.3 War on Akhar ⬜
The coalition carries the war back to Akhar.
- The current Akhar fight (`raidlord-akhar`, coalition modifiers from rallies) is a starting point.

#### 3.4 Building the wall ⬜
They build the wall.
- ❓ What the wall is: a defence for the united kingdoms, a rebuilding project, or the last level?

#### 3.5 Ending ⬜
The game ends with no more divided kingdoms: one world, and a world to rebuild.

---

## Open questions

1. **Names and art** for the Outer Knights. (Iternity: the game's Iternity card and its art, owner 2026-12-13. Cosmosis: the catalog card `cosmicoracle` and its art, owner 2026-12-08.)
2. **Siegelord naming**: it clashes with the Siege-mode boss tier.
3. **Spelling**: *Iternity*, as the game's Iternity card spells it (owner 2026-12-13: "Itenity is a card in the game"). *Iternal Lord* follows it.
4. **The wall** (3.4): what it is and how it plays.
5. **Playable rivals**: possible later. Their sheets already match Bob's layout.
6. **Bob's friends** (2.3): who convinces him? The non-foil rivals, the Knights, the Outer Knight?
7. **The end of Act 2** (2.6): how the hunt plays, where Bob finds the foil, the ritual, the foil's fate, and whether Bob keeps Iternity's card and title after it disappears.

## Dev log

Newest first. One line per change that moves a beat: date, beat, PR, what changed.

- 2027-01-02 · the cities · #1504 · Walking into a city plays a first-person arrival with three painted moments of how its element shapes daily life (`campaign-city-arrival.js`). Everyday life only: no beat, clue or quest is in them.
- 2026-12-31 · the hamlets · #1484 · The six side houses of every hamlet open, with eight country households to visit (`campaign-homes.js`). Everyday life only: no beat, clue or quest is in them.
- 2026-12-31 · Sanctuary City · #1483 · Sanctuary rebuilt as a walled town on a grid (Arena Row, Market Street, Homes Lane, a fountain circus, a market and a park), with 28 houses to visit and five Sanctuary households of their own. Everyday life only: no beat, clue or quest is in them. The Arena, the fountain and the south gate keep their story roles, in new places.
- 2026-12-30 · the realm cities · #1482 · 108 households to visit behind the city doors, with small talk of their own (`campaign-homes.js`). Everyday life only: no beat, clue or quest is in them.
- 2026-12-30 · all of Act 1 · #1481 · Everyone Bob can talk to remembers him: new greetings, reactions to cleared caves, beaten squires and won Knights, and questions about what somebody else told him (Pyla and Bram's ladle, Glacia's lantern for Aldous). No beat changed. Lines in `campaign-dialogue-voices.js`.
| Date | Beat | PR | Change |
|---|---|---|---|
| 2026-12-30 | 1.2, 1.3 | #1481 🔶 | A new game starts inside Sanctuary City with the optional goal to find the Knights. The foil's fight at the gate is mandatory on every exit, and the road squires stop Bob on every pass. After a loss at the gate: a rematch, or back inside. |
| 2026-12-25 | debug | (this PR) 🔶 | Debug jumps (`/campaign?debug=1`) land on the send-off, the Outer Knight's oath, the interrupted knighting, the twelve Lords, Iternity, and the Cosmosis fight, and a later save can jump back. |
| 2026-12-15 | 1.2, 1.4 | Local 🛠 | Added 13 household conversations, from Wren’s Arena posters to the bells of Mirror Bay, and optional shop, broker and trader visits. |
| 2026-12-15 | 2.6 | (this PR) 🔶 | Cosmosis and the rival: the hunt with the Outer Knight, the foil's reveal at the Arena at night, and the final fight (the foil with Cosmosis and their element, warded). A win ends Act 2: Iternity and Cosmosis vanish and the sky closes. Debug grant "iternity" skips to the hunt. |
| 2026-12-14 | 2.5 | #1429 ✅ | The Trial of Lords: twelve Siegelord duels at the Sanctuary Arena in three rounds of four (a loss restarts the round), then Iternity, which bonds with Bob and makes him the Iternal Lord. Scenes for the gathering, each Lord, each round and the bonding; end card says Cosmosis is still to come. Debug grants "elders" and "lords" start at the first Lord and at Iternity. |
| 2026-12-14 | 2.1-2.4 | #1427 ✅ | Iternity in the Act 2 scenes is the game's Iternity card: its art stands in the sky in the bonding and the true knighting, in place of the blank silhouette. Its name is no longer marked as a placeholder. |
| 2026-12-13 | 2.1-2.4 | #1425 ✅ | Act 2 first slice: the worldwide notice, the failed bonding at the Sanctuary Arena, the friends' talk (placeholder friends) and the four Elder Trials as eight Arena duels (Knight, then Legendary), ending with the true knighting and a "Trial of Lords next" card. Debug grant "act1" starts a run here. |
| 2026-12-11 | 1.5, 1.6, 1.8 | (this PR) 🔶 | Act 1 playtest fixes: swearing the oath sends the raiders back into every Wildlands cave, so the Outer Knight's training counts only caves cleared after the oath. The foil's spar win line points Bob to his home Knight first. The oath and finale scenes play only after the save succeeds, and a missing portrait draws a blank silhouette instead of Bob. |
| 2026-12-08 | 1.6, 1.7, 1.8 | — 🛠 | Quest 2 to the end of Act 1 (local branch, not pushed): the Outer Knight's oath by the fountain, cave training, four Outer trials with intro scenes and stingers, and the knighting interrupted by Cosmosis with an "Act 1 complete" end card. Cutscene player rebuilt for camera shots, moods, effects, poses and title cards. Four new Chapter 1 side jobs and a "work" line for the room keepers. NPC sprite prompts in `docs/story/act1-npc-sprite-prompts.md`. |
| 2026-12-08 | 1.3, 1.5 | #1391 🔶 | The foil waits at the Sanctuary gate for a friendly Siege (Bob's first battle, the Siege tutorial, coached by the foil); the other rivals call it out ("we battle in the Arena"). Knighting-reveal cutscenes for each Sigil, the ceremony with the foil, Bob assigned to his Outer Knight, "Quest 1 complete" end card, free roam after. Akhar sealed until Act 3. |
| 2026-12-08 | all | #1388 | Owner's decisions recorded: three-act structure (Act 3 is Akhar); rivals first met on the road, not in the prologue; knighting and foil table by starter; Outer Knight mapping now follows counters (Fire→Water, Ice→Poison, Earth→Metal, Wind→Electric); the cataclysm interrupts Bob's knighting. |
| 2026-12-08 | 1.3 | #1390 ✅ | Rival squires guard the Wildlands roads: 2.5D characters, first-meeting chats (warm for the foil), road duels named after them. Art pipeline for the rival sheets. |
| 2026-12-08 | — | #1388 | Storyboard created, rival concept art added (`docs/story/rivals/`), `AGENTS.md` points every agent here. |
| 2026-12-08 | 1.2 | #1387 ✅ | Depart and arrive paper beats, zoom through the gate into the 2.5D city, Knights waiting in town (talk, then they leave). |
| 2026-12-08 | 1.1 | #1386 ✅ | Prologue cutouts laid out in rows of depth: all four Knights, cages and Siegelings visible in portrait. |
| 2026-12-08 | 1.1 | #1385 ✅ | Prologue rebuilt as a full-screen paper pop-up diorama. |
