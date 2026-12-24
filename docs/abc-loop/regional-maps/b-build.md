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

## Known gaps

- Twelve open pages are placeholders: same temple, shop and houses in the realm's colours.
- The first frame of an opening takes about 170 to 230 ms on this machine, which renders in software. The clock waits for it, so nothing is skipped. Later frames are 17 to 67 ms. Not measured on a phone; the goal of no frame over 50 ms is not shown to be met.
- Small Wildlands pages drop hamlets as targets, and cave names too.
- Rootwild's pale leaf frames at the top corners read a little like agave plants.
