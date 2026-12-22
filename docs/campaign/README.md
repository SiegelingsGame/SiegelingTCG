# Campaign Mode: Rally of the Realms

The story (acts, beats, cast, status) lives in [`docs/STORYBOARD.md`](../STORYBOARD.md).

Sellable single-player story: start as a **Squire**, pick one of four starters, travel the twelve elemental Lands in a **2.5D cutout overworld**, capture wild Siegelings in **Siege AP** fights, duel trainers and realm SiegeKnights on the **Arena Battle Table**, rally each kingdom, then face **Raidlord Akhar**.

## Fantasy

Raidlord Akhar threatens the Sanctuary Charter (Keep lore). You begin as Squire Bob’s peer — a Squire with one partner Siegeling — and earn your spurs by rallying every elemental realm to the final coalition.

## New game

| Element | Starter | Home Land | Evolution line |
|---|---|---|---|
| Fire | Sundile | Emberfall | Sundile → Raydile → Solgator |
| Earth | Cacty | Rootwild | Cacty → Jacked'ty → CactyJackedty |
| Ice | Fawny | Frostveil | Fawny → Chilldoe → Frostag |
| Wind | Breezee | Zephyr Reach | Breezee → Gagglestand → Hurricrane |

- Trainer identity: `squire-bob` (SiegeSquire).
- Roster seeds with the chosen starter; Arena preset opens at **N = 1**.
- First recommended Land matches the starter’s element.

## Dual combat

| Encounter | Engine | Notes |
|---|---|---|
| Open-world random encounters + Wild Grove / Palm Woods | `SiegeCombatEngine` via `/api/campaign/wild/**` (Siege AP) | Recruit on win; grass rolls while walking a realm (safe near buildings / Sanctuary) |
| Rival trainer / realm knight / Akhar | Battle Table via `GameService.newCampaignGame` → `/play?campaign=1` (Arena) | Preset warbands; knight keep + named NPC challenges stay Arena |

## Arena skirmish rules

- Party size **N ∈ {1…5}**; both presets **pre-placed**.
- SETUP: Strategies (spells), Deceptions (traps), knight abilities.
- BATTLE: core Speed / energy / ability loop.
- **Primary win**: wipe the enemy warboard (all N destroyed).
- HP: **50** for official realm knights and Akhar; reduced (default 25) for road trainers.
- Deck for skirmishes: Strategies + Deceptions only (Siegelings start on the board).

## Zone loop

1. Walk to a realm through the Wildlands, or open the paper **world map** (shield FAB, then **World Map**; the `M` key; or the Caravan) from the Sanctuary, the Wildlands or any realm. The map shows all fourteen places. Sealed realms offer no travel, and a core realm must be walked to once before the map will take Bob there. It is closed inside rooms and caves. The walking dock drives it: left flank Close or Back, right flank the chosen place's action, and the shield puts it away. Code: `js/campaign-paper-map.js` (behaviour) and `js/campaign-paper-map-art.js` (drawing).
2. Walking the open realm can trigger **random Siege encounters**; Wild Grove / Palm Woods remain opt-in gates. Captures grow the roster / Arena preset.
3. Rival trainers (Arena, small N, reduced HP).
4. Realm SiegeKnight (Arena, N=5, 50 HP) → **Rally** that Land. Approaching a knight/rival hotspot suppresses grass rolls so the Arena challenge stays available.
5. After enough rallies, **Akhar** unlocks (N=5, 50 HP, coalition modifiers).

## Presentation

Land backgrounds from `img/lands/{element}.webp`. Characters are OVERLAY cutouts / `SiegeSprites` paper standees (Keep / hub cutout pattern), Y-sorted for 2.5D depth. Not Swarm 3D.

## API (token `X-Campaign-Token`)

- `GET /api/campaign/options` — starters, resume token
- `POST /api/campaign/start` — `{ starterId }`
- `GET /api/campaign/run`
- `POST /api/campaign/enter-land` — `{ landId }`
- `POST /api/campaign/preset` — `{ cardIds: [] }`
- `POST /api/campaign/wild/start` | `play` | `end-turn` | `finish`
- `POST /api/campaign/arena/start` — `{ kind: rival|knight|akhar }` → `{ soloToken }`
- `POST /api/campaign/settle` — after Arena returns
- `POST /api/campaign/abandon`

## Content checklist

- [x] Four starters + Squire
- [x] Twelve Lands (SiegeLand ids)
- [x] Poison + Light SiegeKnights; activate POISON/LIGHT in live-elements
- [x] Raidlord Akhar finale + rally modifiers
- [x] Named realm NPCs: Lady Pyla (Fire), Ser Airek (Wind), Glacia (Ice) — Sanctuary walkabouts + home-realm duels
- [ ] Full rival trainer scripts per Land (starter set ships)
- [ ] Polished story VO / cutscenes


## Walkabout visibility and dialogue portraits

Sanctuary buildings and other eligible foreground structures have a soft visibility window
around Bob when they cover him. The rest of the building stays intact. This is a presentation
effect only: paths, solid boundaries, and interactions do not change.

Dialogue shows the current speaker's portrait from the character concept art when available.
Portraits belong to the speaker, not the person who started the dialogue, so they update when
the conversation changes hands. Narration and unidentified speakers do not reuse another
character's face.

## Legendary paper loading pages

The four original title pages still introduce the core realms. Eight additional
pages reuse the original card OVERLAY art as paper silhouettes: Water (Conchious),
Metal (Siegebot), Poison (Toxsleaf), Electric (Zeel), Light (Patience), Shadow
(Penitence), Psychic (Gos), and Undead (Mors). Neutral legendaries are excluded.

The current campaign unlocks the page when that realm's rally opens its shrine
(or its Sigil is already earned on an old save). The page plays once per save on
this device when Bob is in that realm; **Journal → Log** can replay unlocked
pages. Availability comes from saved campaign progression, not a client-side
unlock switch. Future story chapters can replace the eligibility rule in
`chapterPages()` without changing the scene renderer or assets.
