# Act 1 NPC sprite prompts (Quest 2 and the knighting)

Image prompts for the people in Quest 2 and the Act 1 finale (docs/STORYBOARD.md 1.6 to 1.8) who have no
sprite art yet. Each prompt asks for the sheets in the shapes the slicing tools in `tools/sprites/` already
read, so new art drops in without new code.

Until this art lands, the game stands in as follows:

- **Outer Knights:** the map shows the Knight's trainer card on a paper stand beside a marker, and the
  scenes frame the same card art.
- **Room keepers:** Mira, Smith Rowan and Scout Iona are drawn as the room's counter with a name.
- **Crowd:** the scenes use the rivals and the realm Knights as the crowd.

Cosmosis (catalog card `cosmicoracle`) already has card overlay art and sprites in the game, so it is not
listed here.

**Open questions for Alex.** The storyboard leaves these with Alex, so the prompts below keep them
open:

- The four Outer Knights' names. The prompts use the current card titles.
- Their looks beyond their element. The suggested looks are a starting point only. Match the trainer card
  art where it differs.

## Shared style (paste at the top of every prompt)

> Chibi anime game sprite sheet in the style of the existing Siegelings rival sheets: clean dark-brown ink
> outlines, flat cel shading with one soft shadow tone, warm saturated colours, big expressive eyes, head
> about one third of the body height. Off-white paper background (#f1ece4), no scenery. A soft grey floor
> oval under each figure. Labels in a bold dark-navy rounded sans serif. Every figure is the same height,
> scale and foot line across the sheet. No text other than the labels asked for.

## Sheet formats (what the tools read)

1. **Concept and actions sheet, 1448×1086 px.** Read by `build-rival-actions.py` and
   `build-stage-figures.py`.
   - Top left: the character's name in big italic caps, with "SPRITE CONCEPT SHEET" under it.
   - Left column: three EXPRESSIONS heads (calm, laughing, surprised); a three-view TURNAROUND (front,
     side, back); a COLOR PALETTE row of seven swatches.
   - Middle: one tall full-body hero pose.
   - Right of x = 840: six labelled rows (IDLE, WALK, ATTACK, CHEER, HURT, FAINTED), each with four frames
     of the full figure.
2. **Overworld walk sheet, 2048×768 px.** Read by `slice-campaign-knight-sheets.py` (use RIVAL_GRID).
   - A header row of eight direction labels: DOWN, DOWN-RIGHT, RIGHT, UP-RIGHT, UP, UP-LEFT, LEFT,
     DOWN-LEFT.
   - Under it, three rows of eight cells: idle, walk-a and walk-b, with the figure centred in each cell and
     standing on a floor oval.
3. **Townsfolk cutout.** One standing figure on transparency, about 100×192 px, matching
   `img/campaign/overworld/courier.webp`.

---

## The four Outer Knights

Each one needs a concept sheet (format 1) and a walk sheet (format 2). Outputs go to
`img/sprites/<id>/`: `stage.webp` (scene still), `actions.webp` and an 8-direction atlas. Their ATTACK row
is a sword or staff strike in the element's colour. They are older and plainer than the realm Knights:
practical road gear, worn armour, one striking element detail each.

### Frost Sage (Water, `trainer04`)

> [shared style] Character: FROST SAGE, the Water Outer Knight. A tall, lean older knight in a long
> sea-grey travelling coat over scaled blue armour, salt-white hair tied back, a calm stern face and pale
> eyes. Carries a slim curved blade with a wave-shaped guard. A tide-blue scarf moves like water. Palette:
> deep navy, sea grey, foam white, teal, brass. ATTACK: a low sweeping slash that throws a crescent of
> water. CHEER: a small approving nod with one fist raised. HURT: a stagger with the coat flaring. FAINTED:
> down on one knee, then flat, the scarf pooling. [Sheet format 1 and format 2.]

### Iron Warden (Metal, `trainer23`)

> [shared style] Character: IRON WARDEN, the Metal Outer Knight. Broad and solid, in heavy riveted steel
> plate gone dull with use, a short cape the colour of rust, a square jaw and a scar across one eyebrow.
> Carries a tower shield and a heavy short sword. Gear-tooth trim on the pauldrons. Palette: gunmetal,
> steel blue, rust red, soot black, polished silver. ATTACK: a shield bash, then an overhead chop with
> sparks. CHEER: raps the sword on the shield. HURT: braces behind the shield and is pushed back. FAINTED:
> sits down hard against the shield. [Sheet format 1 and format 2.]

### Volt Shepherd (Electric, `trainer08`)

> [shared style] Character: VOLT SHEPHERD, the Electric Outer Knight. A wiry, restless knight in a
> yellow-and-charcoal tabard over light chain mail, a crook-shaped lightning staff (a shepherd's crook
> with a copper coil), wild static-lifted hair, goggles pushed up on the forehead. Palette: storm
> charcoal, signal yellow, copper, white sparks, slate blue. ATTACK: plants the crook and a zigzag bolt
> leaps forward. CHEER: spins the crook overhead with sparks. HURT: jolted, hair standing on end. FAINTED:
> sprawled with little sparks fizzling out. [Sheet format 1 and format 2.]

### Venom Warden (Poison, `trainer32`)

> [shared style] Character: VENOM WARDEN, the Poison Outer Knight. Quiet and watchful, in dark leather
> armour with purple lacquered plates, a hooded half-cape, a mask over the lower face, and vials on a
> bandolier. Carries a thin rapier with a green-dripping edge. Palette: aubergine, fen green, black
> leather, bone, acid lime. ATTACK: a fast lunge leaving a green mist trail. CHEER: a slow two-finger
> salute. HURT: coughs and steps back through own mist. FAINTED: kneels, then folds sideways, the cape over
> them. [Sheet format 1 and format 2.]

---

## Room keepers (the side quest givers)

Each one needs a concept sheet (format 1). Swap its rows for IDLE (behind a counter, 4 frames), TALK (4),
GIVE (hands over an item, 4) and CHEER (4), and leave HURT and FAINTED empty. The room scenes only need the
counter poses, so no walk sheet. Outputs go to `img/sprites/<id>/`. The page draws them behind the room's
counter (`js/campaign-rooms.js`).

> **Mira, Provisions (`mira`):** [shared style] A cheerful shopkeeper in a green apron over a cream blouse,
> sleeves rolled, a pencil behind the ear, a basket of seed sacks and bread. Warm brown hair in a loose
> bun. Palette: moss green, cream, wheat, terracotta.

> **Smith Rowan, Forge (`smith-rowan`):** [shared style] A big, soot-smudged smith in a leather apron and
> heavy gloves, forearms like logs, a hammer on the shoulder, a short braided beard or tied-back hair. An
> anvil glow lights the figure from below. Palette: soot grey, ember orange, leather brown, iron.

> **Scout Iona, Lodge (`scout-iona`):** [shared style] A lean ranger in a hooded teal cloak with a map case
> and a signal horn, a feather in the hood, a spyglass on the belt. Palette: pine teal, bark brown, sky
> blue, flag red.

---

## The knighting (1.8)

### Herald of the Arena (`arena-herald`)

The herald announces the knighting from the Arena steps, and the scene can open on them in a later pass.
This needs a concept sheet (format 1) with IDLE, ANNOUNCE (scroll raised, 4 frames), BOW (4) and STARTLED
(4, looking up at the sky).

> [shared style] A herald in a gold-and-ivory tabard with the Sanctuary sun crest, a long trumpet with a
> banner, and a rolled scroll. Plumed cap. Palette: ivory, sun gold, royal blue, crimson.

### Festival crowd (`crowd-a` to `crowd-d`)

Four townsfolk cutouts (format 3), each with a second frame of the same figure looking up in fear, for
when the sky tears. Outputs go to `img/campaign/overworld/crowd-a.webp`, plus `crowd-a-afraid.webp` and so
on.

> [shared style, but single figures on transparency, about 100 by 192 px, no labels] Sanctuary City
> townsfolk dressed for a festival: (a) a baker with a flower garland; (b) a child on tiptoe holding a
> paper lantern; (c) an old soldier with a ribbon on the chest; (d) a musician with a small drum. Each has
> one cheering pose and one pose looking up, frightened.

---

## After the art arrives

1. Put the sheets in `tools/sprites/campaign-knight-source/` as `<id>-concept.jpg` and `<id>-walk.jpg`.
2. For the Outer Knights:
   - Add each id to `CELLS` in `build-stage-figures.py` and to the rival list in `build-rival-actions.py`.
   - Run both tools, then `slice-campaign-knight-sheets.py` and `build-sprite-atlas.py`.
3. In `campaign-world3d.js`, give the Outer Knight a `KNIGHT_NPCS` entry so it walks like the realm
   Knights. In `campaign.js` `outerScene()`, use `stage.webp` in place of the card art.
