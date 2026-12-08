# Campaign Storyboard: Bob's Road to the Iternal Lord

The single source of truth for the campaign story. It is meant for anyone working on the
project: Claude, Codex, Cursor, other agents, and people.

- **Before** you build anything that touches the story (cutscenes, dialogue, quests, characters, bosses), read the act and beat it belongs to.
- **After** you ship it, update that beat's **Status** and add a line to the [Dev log](#dev-log).
- If the story itself changes, edit the beat here first, then build. Don't let code and this file drift apart.

Status legend: ✅ shipped (merged and deployed) · 🔶 in review (open PR) · 🛠 in progress · ⬜ planned · ❓ needs a decision (see [Open questions](#open-questions)).

---

## Logline

Squire Bob wants to become a SiegeKnight. He is passed over when the four Knights he rode with
knight their own squires, Bob's rivals, instead. He earns a second chance as the personal squire
of an Outer Knight. Then the cosmic Siegeling **Cosmosis** tears the world open. Bob takes the
Trials of Iternity, bonds with the legendary **Iternity** (no one has done that in centuries) and
becomes the **Iternal Lord**. He then faces the jealous rival who secretly bonded with Cosmosis.

## Elements

| Group | Elements | Who belongs to it |
|---|---|---|
| Core (the starters) | Fire, Earth, Ice, Wind | The four SiegeKnights of the opening, their squires (the rivals), the starters |
| Outer | Water, Metal, Electric, Poison | The Outer Knights. One of them takes Bob as personal squire |
| Elder (the old orders) | Light, Shadow, Psychic, Undead | Woken by Cosmosis's cataclysm. Their knights and legendaries are the Elder Trials |
| All twelve | — | The twelve **Siegelords**, one per element: the Trial of Lords |

Weakness chart, for reference (from `CLAUDE.md`): Fire > Ice > Wind > Earth > Fire; Water > Fire/Ice;
Metal > Earth/Wind; Electric > Wind/Fire; Poison > Ice/Earth; Shadow > Psychic > Light > Undead > Shadow.

### Which Outer Knight takes Bob (set by the first starter)

| Starter | Element | Outer Knight's element | Content id today |
|---|---|---|---|
| Sundile | Fire | Water | `trainer04` (water realm knight) |
| Fawny | Ice | Metal | `trainer23` (metal realm knight) |
| Breezee | Wind | Poison | `trainer32` (poison realm knight) |
| Cacty | Earth | Electric | `trainer08` (electric realm knight) |

## Cast

### Bob and his partner
- **Squire Bob** (`squire-bob`): the player character. He wants to be a squire, then a Knight, and ends as the Iternal Lord.
- **The starter**: whichever of Sundile, Cacty, Fawny or Breezee comes to Bob in the prologue. This choice decides Bob's affinity Knight, his Outer Knight and (proposed) his final rival.

### The four SiegeKnights (core elements)
| Knight | Element | Home realm | Legendary | In-game id |
|---|---|---|---|---|
| Lady Pyla | Fire | Emberfall | Pylord | `pyla` |
| Tweeg | Earth | Rootwild | Gymstone | `tweeg` |
| Glacia | Ice | Frostveil | Glaciemperor | `glacia` |
| Ser Airek | Wind | Zephyr Reach | Aerovane | `ser-airek` |

### The rival squires
Each rides with one of the four Knights in the prologue, and each is knighted at the end of Act 1.
They may become playable characters later (not decided).

| Rival | Archetype | Look | Signature move | Knight (proposed ❓) | Art |
|---|---|---|---|---|---|
| **Tessa** | the duelist | copper bob, red vest, wooden practice sword | quick sword lunge | Lady Pyla (Fire) | [concept](story/rivals/tessa-concept.webp) · [8-dir](story/rivals/tessa-moves.webp) |
| **Kellan** | the defender | plum hoodie, cargo shorts, round buckler | shield shove | Tweeg (Earth) | [concept](story/rivals/kellan-concept.webp) · [8-dir](story/rivals/kellan-moves.webp) |
| **Milo** | the trickster | silver hair, amber goggles, teal windbreaker | bait with a sidestep, then dart in | Glacia (Ice) | [concept](story/rivals/milo-concept.webp) · [8-dir](story/rivals/milo-moves.webp) |
| **Nia** | the tactician | twin puffs, white headband, green scarf, field vest | wind feint | Ser Airek (Wind) | [concept](story/rivals/nia-concept.webp) · [8-dir](story/rivals/nia-moves.webp) |

Each rival has a six-action concept sheet (idle, walk, attack, cheer, hurt, fainted) and an eight-direction
movement sheet in Bob's layout: 3 rows × 8 columns (down, down-right, right, up-right, up, up-left, left, down-left).
The sources live in `docs/story/rivals/`. To use them in game, cut them like Bob's sheet:
`img/sprites/<id>/overworld-sheet.webp`, then `tools/sprites/build-stage-figures.py` for the paper cutout.

### Later cast
- **The Outer Knights** (Water, Metal, Electric, Poison). Today they are roster trainers (`trainer04`, `trainer23`, `trainer08`, `trainer32`) and need names and art ❓.
- **The Elder Knights** (Light, Shadow, Psychic, Undead): `trainer35`, `trainer07`, `trainer29`, `trainer26`. Their legendaries are Patience, Penitence, Gos and Mors.
- **The twelve Siegelords**: one per element. None exist in campaign content yet. The name "Siegelord" is already used for Siege-mode bosses (`SiegeContentService`), so keep the two consistent or rename one ❓.
- **Iternity**: the legendary of the Trials. No Lord has bonded with it in centuries. New card and art needed.
- **Cosmosis**: the cosmic legendary whose arrival causes the cataclysm. It ends bonded to the rival. New card and art needed.
- **Raidlord Akhar** (`raidlord-akhar`): the current Act 1 villain, behind the raiders on the Old South Road. Where he fits in this story is ❓.

---

## Act 1: The Squire's Road

### 1.1 Prologue: the Old South Road ✅
Bob tags along with four SiegeKnights and their squires. They find Siegelings caught in raider cage
traps and lie in wait. The raiders return and are beaten, and the cages open. The freed Siegelings
shy away from the squires, but one comes to Bob: the starter pick. The Knight of that element steps
forward (Bob's affinity Knight) and invites Bob along.
- Paper pop-up diorama, beats `approach → ambush → secured → squires → shy → choose → affinity → invite`.
- Code: `js/campaign.js` (`PROLOGUE`, `PROLOGUE_ORDER`), `js/campaign-intro.js` (`paperStage`), `css/campaign.css` (`.pp-story`).
- PRs: #1385 (paper prologue ✅), #1386 (layout in depth rows 🔶).
- ⬜ Swap the two generic retinted squires for the four rivals (Tessa, Kellan, Milo, Nia), each standing by their Knight.

### 1.2 To Sanctuary City 🔶
The three Siegelings Bob didn't pick each go with the Knight of their element. The party walks to
Sanctuary City, and the paper scene zooms through the gate into the 2.5D city. The Knights go to
register their teams at the Arena before heading home. Until then they can be found around town:
Ser Airek at the Arena steps, Pyla at the forge, Tweeg at the provisions shop, Glacia by the fountain.
Talking to one starts a short chat, and then they leave. Leaving the city sends the rest home.
- Beats `depart → arrive`, then `enterCityFromPaper()`. City Knights: `CampaignRun.cityKnights`, `POST /api/campaign/city-knight`, dialogue trees `city-<knight>`.
- PR: #1387 🔶.
- ⬜ The rivals in town too (registering at the Arena, a first jab at Bob).

### 1.3 The first quest: the realms and the temples ✅ (current game loop)
This is the existing campaign: rally the realms, pass each temple's four trials (Siege, Arena, Siege, Arena),
beat its Legendary and earn its Sigil. The affinity Knight's realm comes first.
- Code: `CampaignContent` (`REALM_KNIGHT_BY_LAND`, `TEMPLE_TRIALS`, `LEGENDARY_BY_ELEMENT`), `CampaignService`.
- ❓ How much of the current loop counts as "the quest": one realm, all four core realms, or Akhar too?

### 1.4 Passed over ⬜
Bob comes back to find that the three other Knights have each knighted one of the rival squires.
A Knight can only knight **two a year**, so there's no room left there. Bob goes back to his affinity
Knight, the first one to see something in him, and learns that this Knight has knighted a rival too.
- Story moment: a cutscene in Sanctuary (paper style or 2.5D), plus a knighting ceremony at the Arena.
- Rivals change from squire to SiegeKnight (new title, maybe new outfit).

### 1.5 The Outer Knight's recommendation ⬜
One of the Outer Knights, chosen by Bob's first starter (see the [table](#which-outer-knight-takes-bob-set-by-the-first-starter)),
is looking for a new squire and only takes recommendations. Bob's affinity Knight recommends him.
- New: the Outer Knight's NPC, dialogue tree and realm intro.

### 1.6 The Trial of Four (personal squire) ⬜
Bob serves as the Outer Knight's personal squire and faces another trial of four. If he does well,
he will be knighted.
- ❓ What the four trials are: the four Outer realms (Water, Metal, Electric, Poison), or four tests in the Outer Knight's realm? The temple trial structure (`TEMPLE_TRIALS`) can be reused.

### 1.7 The Cataclysm ⬜ (end of Act 1)
As the trial ends, **Cosmosis** appears and causes a cataclysm that shakes the world and wakes the
old orders (Light, Shadow, Psychic, Undead). They know they can't stand against it alone, and they
conclude they must call on **Iternity**. But no Knight, or rather Lord, has bonded with Iternity in centuries.
- ❓ Is Bob knighted before the cataclysm hits, or does it interrupt the ceremony?
- World-state change: visual corruption or effects on the overworld, and new areas open.

---

## Act 2: The Trials of Iternity

### 2.1 The worldwide notice ⬜
A notice goes out to the whole world: any Knight or Lord may try to bond with the legendary Siegeling.
It will be a great battle, and many may be hurt or die. Many try and fail. Bob's friends believe he can do it.
- Scenes of other challengers failing. Rivals may appear here.

### 2.2 The Elder Trials ⬜
Bob must beat the Light, Shadow, Psychic and Undead Knights and their legendaries:
Patience, Penitence, Gos and Mors.
- Content exists as realm knights and legendaries (`trainer35/07/29/26`, `LEGENDARY_BY_ELEMENT`). It needs story wrappers and gating.

### 2.3 The Trial of Lords ⬜
A "final four" style tournament: Bob must beat the twelve Siegelords, one per element.
- ❓ Format: bracket, gauntlet, or a choice of order? Is there a rest or roster change between rounds?

### 2.4 Bonding with Iternity ⬜
The Lords allow Bob to battle Iternity. When he wins, he bonds with it and becomes the **Iternal Lord**.

---

## Act 3: Cosmosis

### 3.1 The hunt ⬜
Bob, now the Iternal Lord, sets out to find Cosmosis.

### 3.2 The betrayal ⬜
One of Bob's rivals from the beginning, still jealous of him, has secretly bonded with Cosmosis
through a ritual. That bond lets Cosmosis track Bob's party.
- Which rival: set by the starter Bob chose (proposed ❓: the rival knighted by Bob's affinity Knight, the one who took "his" place).

### 3.3 The final battle ⬜
Bob and Iternity against the rival and Cosmosis. In the end both legendaries disappear.

### 3.4 Ending ⬜
The end of the game (epilogue and credits).

---

## Open questions

1. **Rival ↔ Knight pairing**: the table above follows each rival's colours (Tessa red = Fire, Kellan = Earth, Milo = Ice, Nia's wind feint = Wind). Confirm or reassign.
2. **Which rival betrays Bob**: proposed "the rival of Bob's affinity Knight". Confirm.
3. **Outer Knight mapping**: Water against Fire is a counter on the weakness chart, but Metal for Ice, Poison for Wind and Electric for Earth are not. Is that intended, for theme over counters, or should the mapping follow the chart?
4. **Raidlord Akhar**: keep him as the Act 1 finale, fold him into the raider plot, or retire him?
5. **Scope of the "first quest"** (1.3) and **the Trial of Four** (1.6).
6. **Names and art** for the Outer Knights, Iternity and Cosmosis.
7. **Siegelord naming**: it clashes with the Siege-mode boss tier.
8. **Spelling**: this file uses *Iternity* and *Iternal Lord* (earlier notes had Iterity and Itenity). Confirm.
9. **Playable rivals**: possible later. If so, should their sheets ship in the same layout as Bob's? (They already match.)

## Dev log

Newest first. One line per change that moves a beat: date, beat, PR, what changed.

| Date | Beat | PR | Change |
|---|---|---|---|
| 2026-12-08 | — | this PR | Storyboard created, rival concept art added (`docs/story/rivals/`), `AGENTS.md` points every agent here. |
| 2026-12-08 | 1.2 | #1387 🔶 | Depart and arrive paper beats, zoom through the gate into the 2.5D city, Knights waiting in town (talk, then they leave). |
| 2026-12-08 | 1.1 | #1386 🔶 | Prologue cutouts laid out in rows of depth: all four Knights, cages and Siegelings visible in portrait. |
| 2026-12-08 | 1.1 | #1385 ✅ | Prologue rebuilt as a full-screen paper pop-up diorama. |
