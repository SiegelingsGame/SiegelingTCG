# B's build, round 1, stage 1

## What was built

Tap a place on the World Map and its own pop-up page opens in the same book. **Rootwild** and **Sanctuary City** are drawn in full, all eight sealed realms share one press-out sheet, and the other twelve open pages work with a plain shared town kit.

| File | What it holds |
|---|---|
| `static/js/campaign-region-map.js` (new) | The table of what is there, the spreading of spots, the page and its clock |
| `static/js/campaign-region-map-art.js` (new) | All the art and the hand-made compositions (`SEEDS`) |
| `static/css/campaign-region-map.css` (new) | The page and its tags |
| `static/js/campaign-paper-map.js` | Opening and folding a page, the slip for a landmark, dock, keys, travel hand-over. "Rival Arena" sentence corrected |
| `static/js/campaign-paper-map-art.js` | Pen, scenery and book frame exported as `kit`. World ground compared pixel for pixel: identical |
| `static/js/campaign-adventure-map.js` | `doorPlan` exported, so the pages use the walk's own door positions |
| `static/js/campaign.js` | `where()`: Bob's real spot |
| `campaign.html`, `campaign-area-fixture.html` | New includes and `?v=` bumps |
| `tests/campaign-region-map-check.cjs` (new) | Nine checks |

## Decisions

- A sealed page is opened with an id and a name. It is never given the run, so it cannot leak it.
- The hero of a realm page is the world landmark, standing behind the Knight's square; the temple is its own building to the north.
- The Next flag stands by a landmark only when the run says which: the temple once the realm is rallied, the Knight when his duel or Sigil is due. Otherwise none.
- In the place Bob is in, the right flank reads "You're here" and does nothing.
- Travel drops the page at once and the hop plays on the world map. A refusal leaves the player there with "Try again".
- On the smallest screens the twelve Wildlands hamlets do not all fit as 44 px targets, so there they are drawn and cannot be tapped.
- On the smallest phones the House and Scout Lodge stand in front of Sanctuary's wall, because behind it they were hidden.

## Changed on purpose in the shipped check

`tests/campaign-paper-map-check.cjs`: a tap now opens a page, so checks about the world map use `t.pick()` (tap, then Back). The canvas count went from 3 to 5. Nothing else was loosened.

## Evidence

- Region check: all nine pass, about 33 s. Shipped map check: all pass, about 80 s.
- Proven able to fail: 22 deliberate breaks. Four went unnoticed at first. Two of those were harmless, because a second guard covers a beaten rival (removing both guards is caught) and one field is not used by the table. The other two led to stronger checks, which now catch them.
- Looking at mid-opening frames found a real fault: the world stood up again under the opening page. Fixed, and now checked frame by frame.
- Sizes checked for overlap, 44 px targets, page edges, scrolling and compass order: 390x844, 375x553, 320x568, 844x390, 667x375, 1920x1080, all fourteen pages.
- Pictures are in `shots/`.

## Known gaps after stage 1 (see stage 2 below)

- Twelve open pages are placeholders: same temple, shop and houses in the realm's colours.
- The first frame of an opening takes about 170 to 230 ms on this machine, which renders in software. The clock waits for it, so nothing is skipped. Later frames are 17 to 67 ms. Not measured on a phone; the goal of no frame over 50 ms is not shown to be met.
- Small Wildlands pages drop hamlets as targets, and cave names too.
- Rootwild's pale leaf frames at the top corners read a little like agave plants.

# Stage 2: Emberfall, Frostveil, Zephyr Reach, the Wildlands, and matching coasts

## Fixes asked for

1. Rootwild's corners: small rounded ferns and moss cushions. No serrated or hand-shaped leaves on any page.
2. Ribbon gap left alone.
3. Bob: the stage 1 shot at 320 had him in the Wildlands. His marker now has a gold ring and arrow, keeps a minimum size, and is given its own room in the layout. Checked at every size.
4. Sanctuary's wall follows the coast; every building stands inside it. A new check caught the trader behind the wall late in this stage. Fixed.
5. The page is built one job to a frame.

## The coast (owner decision)

- `CampaignPaperMapArt.coasts(layout)` is now the only source of an island's outline. The world map draws from it, and `closeUp(layout, id, room)` moves the same points with one scale and one shift. No page has a coast of its own, so it cannot be stretched.
- `waysTo` gives the bridge or trail with its shore, so it lands on the same side. Neighbour islands on a page are the real neighbours, at true size and distance.
- Spots are pushed ashore, then shrunk together until nothing overlaps. Compass order counts as an overlap.
- The opening carries the island from its place and size on the world map, cut out along its coast. The sea opens last. Back runs the same path the other way.
- All fourteen side by side: `shots/world-island-beside-page.webp`.

## The pages

| Page | Mechanism | Kit |
|---|---|---|
| Emberfall | Ridge folds up; a lava strip pulls from the crater to the sea and lights when rallied | Basalt and brick, forge shop, ore cart |
| Frostveil | Clear ice sheets slide in from both sides | Snow-block dome, sled, ice-roofed house |
| Zephyr Reach | Its own island in bands; plateaus rise on stilts, rope bridges, kites | Sail stall, wind wagon, balloon broker, pagoda house |
| Wildlands | The five neighbouring islands fold out as flaps along their real roads | Caravan post, five caves with their own mouths, hamlets in their realm's colours |

Rootwild's trader is now a toadstool cart, because it looked too much like the shared wagon in outline.

## Frames (390x844 at 2x, software rendering, worst of three runs)

| | First frame before | First frame now | Worst frame now |
|---|---|---|---|
| World map itself | 409 to 428 ms | 435 to 604 ms | same |
| Rootwild | 185 to 195 | 52 to 58 | 64 |
| Sanctuary | 179 to 190 | 50 to 62 | 71 |
| Emberfall / Frostveil / Zephyr | plain kit | 44 to 63 | 67 / 65 / 83 |
| Wildlands | plain kit | 64 to 74 | 82 |
| Tideglass | plain kit | 46 to 54 | 63 |

Two to four frames in an opening are over 50 ms here, so the 50 ms goal is **not met on this machine**. The world map was itself slower in these runs than before. Not measured on a phone.

## Checks

- `tests/campaign-region-map-check.cjs`: 15 pass, about 66 s. New: coast against the world map for all fourteen at 390x844, 320x568, 844x390 and 1920x1080; the opening's path; building outlines differ per realm; ground split over frames; everything inside the wall; unprinted spots.
- `tests/campaign-paper-map-check.cjs`: all pass, about 84 s. `campaign-world-look-check.cjs`: run in three city groups, all twelve pass. It was run before the last region page edits, which it does not load.
- Broken on purpose: 14 breaks earlier and 12 this time. Swapping two islands and stretching one are both caught. One break was missed (an opening that starts too small); the check was tightened and now catches it.
- **Changed, not loosened by accident:** the sealed check used to demand the same plan for all eight. The landmark now follows each realm's own coast, so it demands the same slots and a landmark in the middle. The wall check had been passing on nothing after the wall changed shape; it now measures the real wall. In the coast check the "just inside" comparison is skipped for Sanctuary, whose pale wall runs there.
- Points table: `CampaignRegionMap.unprinted(point, n)` gives a blank, unnamed spot. Checked that no name, line or kind of the hidden spot is left. No page uses it until stage 3.

## Trade-offs to look at

- Sanctuary's island is wide and short: about 345x222 on a 390 phone, and 290 wide at 320. Buildings are small there, and at 320 most shop names are dropped; the drawing, target and spoken name stay.
- Up to 390 wide, the twelve hamlets are drawn but cannot be tapped (before, only on the smallest phones). Phone landscape and up they can.
- Wide islands leave much sea on tall phones; neighbours and boats fill it.

## Known gaps

- The eight Outer and Elder pages have the right coast but still share the plain kit. Stage 3.
- Back while a page is still opening, and a third level, belong to stage 4.
