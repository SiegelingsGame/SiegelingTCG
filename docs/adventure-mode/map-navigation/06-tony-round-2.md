# Siege map navigation, round 2: what was built

From Tony, for Reed and Peter. It answers `05-peter-round-2.md`. Sections are filled in as each item is finished; the state of each is in the table.

| | Item | State |
|---|---|---|
| 1 | Roads that stay apart and differ in length | Built |
| 2 | Say the length, warn when the warband is weak | Built |
| 3 | The dock at every stop | Built, at every size |
| 4 | Boss's missed moments, smoother joins | Built |
| 5 | Oil worth buying | Built |
| 6 | No repeated minigame, any Siegeling scouts | Built |

## 1. Settled with Peter

Peter's section 9 listed eight likely arguments. I accept all but the second:

| Point | Outcome |
|---|---|
| Single exits are back | Accepted. 6 to 7% of steps, and the card turns face-up as the stop before it closes. |
| 28 shapes is too few | **Changed.** See below. |
| Side roads are clutter | Accepted. They are drawn so they do not look like the thread roads. |
| Short-when-hurt is not the best play | Accepted. The short road is an honest exit, not a trick. |
| The level warning | Accepted, only on a shortcut and in the boss's tray. |
| Dock at every stop | Accepted. |
| The middle shortcut can be sealed | Accepted. The last ones lead to camps, which never are. |
| The lit-fight shield | Accepted, subject to the 700-run check. |

Peter then answered my changes and asked for two more checks, both added: a shorter road must be open from every card up to the fourth row (I had three), and roads must be tested as lines on a 320px and a 390px screen, not only by card order. Peter also ran four shortcuts in one Land: a rusher won 65% against 62% with three, which is within noise.

## 2. More shapes (the coordinator's concern)

`SiegeRoads` draws a Land at random and throws it away until it passes every check. Drawing takes about 2 ms.

**The checks:** no crossing links, no road under a card, at most four cards across, at most three ways on, no fork that rejoins at once, shortest road exactly 6 stops, longest 9 or 10, at most two one-exit cards in the first five rows, a shorter road still open from every card up to the fourth row, at most two landmarks.

**The three Lands of a run lean three ways,** in shuffled order, and the Land's title says which:

| Lean | Shortcuts | Side roads | Random walks of 6 / 7 / 8 / 9 / 10 stops | Has a 10-stop road | Different shapes in 30,000 draws |
|---|---|---|---|---|---|
| Land of shortcuts | 4 | 2 | 5 / 33 / 50 / 11 / 1% | 58% | 9,185 |
| Crossroads | 3 | 3 | 3 / 25 / 52 / 18 / 2% | 96% | 12,054 |
| Winding roads | 3 | 4 | 3 / 23 / 50 / 22 / 3% | 100% | 17,418 |

- **38,657 different shapes** turned up in 90,000 Lands, mirror images counted once. There are more; that is how many were found.
- **Two Lands of one run never share a shape or an outline** (the cards per row). Before the outline check, 29% of runs had two Lands with the same outline.
- Endless picks a different lean and outline from the Land before.
- Weekly is still the same for everyone: the draw uses the run's own seeded numbers.

**Landmarks.** A shortcut that ends on a face-down row ends on a face-up card, never an Elite.

**Neighbouring cards never show the same sign,** and every row has a fight and something else. When a row breaks that, the fewest cards are retyped. 92% of forks therefore show two signs; the rest are a single way up beside a shortcut or side road, where the choice is the length.

**Unseen cards cannot be read by place.** The Elite's end of the row, and the Land's own stop, are now a coin flip.

**Old saves** keep the links they were saved with. `src/test/resources/siege/round1-save.json` is a real save from the round 1 build, with two seals and one oil; a test loads it and walks it to the boss and past.

## 3. Saying the length

- **Under the dock:** "Choose your path · Boss in 4 to 7 stops". It was cut by the button's ring at every size (Reed's bug 3), so the dock now sits about 10px higher on phones, in battle too.
- **On the board:** a shortcut is a solid green line with a double arrowhead, a side road a solid blue one with a single arrowhead. Ordinary roads stay dashed thread.
- **In the tray:** "Shortcut: skips 1 stop. You give up that stop's XP, gold and drops." or "Side road: 1 stop more", and how many stops the boss is from there.
- **Warning:** "Your warband is level 1. Aim for level 2 before this boss." Targets are Peter's 2, 3 and 5. It is hidden in Battlegrounds and after the third Land, which nobody measured.
- The boss has a new line for a shortcut, and the map key and How Siege works explain both roads.

## 4. The dock at every stop

- Camp, trader, caravan, broker, smith, cache, rewards, card upgrades, new companion, results, events, rifts and puzzles all use the map's dock. **The way on is always the right wing.** Left is Bag, or Skip and Dig Deeper where a stop has a second choice.
- The buttons are the real ones, moved into the dock, so nothing about what they do changed. An event or rift keeps its choices on the page, and its wings stay Bag and Warband.
- The knight's button opens the same menu as on the map. At a stop it also lists Bag and Warband, because a wing may be taken.
- Gold and oil stay on the rim, so each page drops its own gold count. The lantern is only lit from the map.
- I did every size at once, not phones first: the map's dock already worked everywhere. Fights on desktop and landscape still wait, as Peter said.
- **Also fixed:** the smith's price and Choose button were cut off in landscape (they were before this work too).

## 5. The boss's moments, and the joins

- **Breaking a seal has a scene,** about 1.2 seconds on the map: the wax cracks in two, the item inside shows, the mark drops off the boss, then the boss speaks.
- **The boss is in its fight.** The same head sits over its health plate, and it says one opening line, after the round banner.
- **A new boss waits** for the "Boss felled" card to lift before it greets you (bug 2).
- **A dark step takes 1.7 to 1.9 seconds** from the tap to the next screen, down from about 2.85. The seal lands while the coin is still rising. A tap still skips it.
- **The chosen card grows into the next screen,** at every stop, so the map never cuts away.
- The party's piece stands at the card's near edge and no longer covers its name.
- The dark slab behind a turning card is gone (bug 5).
- With reduced motion the card growth, crack and drop are skipped; the item, seal count and lines still show.

## 6. Oil worth buying

- **A fight the lantern showed you starts with a small shield** on each living Siegeling, whether the light was free or paid for. The card carries a small shield mark, and its tray says "Lit: your warband starts with 6 shield." A card turned up any other way does not count, and neither does an event that turns into a fight.
- **The camp before every boss always has the trader** (it was 65%). A trader sells one oil for 15 gold while there is still dark road ahead.
- A full lantern refuses more oil and refuses the camp's lamp, so nobody pays or skips sleep for nothing.
- **The oil stays on the dock's rim to the last boss** (Reed's bug 4). It used to turn into the deck count once a Land had nothing left to light.

## 7. No repeats, and scouts

- **A Land never deals the same puzzle, cache game or event twice.** The list is saved with the run. An old save starts with an empty one.
- **Any living Siegeling can scout one card next to the party, once a Land.** Fire, Metal, Electric and Undead know Blades. Water, Earth, Light and Wind know Hearth. Ice, Poison, Psychic and Shadow know Strange. The face-down card's tray offers "Send Applehead ahead. Free", the Siegeling hops from the knight's button to the card, and the card's tray opens again, now readable.
- A warband with somebody at home in the Land keeps its free lantern instead. Both use the same once-a-Land flag.
- A scouted card is looked at, not lit: no shield, and the run of dark steps is not broken.
- The lantern's tray lists which signs your Siegelings know. How Siege works explains all twelve elements.

**Level-up healing** is one number, `SiegeTuning.LEVELUP_HEAL_PCT`, left at 100 (today's rule) for the owner to decide.
