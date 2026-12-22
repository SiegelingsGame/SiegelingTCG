# Grades: walkable Adventure world

## Round 1

**Total: 91.5 / 100. Verdict: LOOP** (a pass needs more than 95).

| Area | Score | Why points came off |
|---|---|---|
| Faithful to notes and brief | 23.5 / 25 | -1: the Wildlands is lively on its roads but still plain off them, which the brief asked to fix. -0.5: idea 8, one paper thing per city that notices Bob, was not built; the moving parts only follow a timer. |
| Correctness | 23.5 / 25 | -1.5: a position saved in the Wildlands that now lies inside a new roadside thing traps Bob, in both views (below). |
| Wow | 18 / 20 | -1: the first picture of a city has a blank lower third. -0.5: away from the seal, cities share the same paving, lamps and temple shape in new colours. -0.5: Gloamwood's landmark sinks into its background. |
| Quality and polish | 12 / 15 | -1: straight ground edge and blank ground outside every gate. -1: visible square seams in the cobbles, plainest at 1920x1080. -1: stray-bead flowers, white gaps under rocks, stepped ponds and plain box props together. |
| Research depth | 14.5 / 15 | -0.5: A measured empty stretches along roads only. The notes set no target for open grass or for the ground outside a gate, and both are where the build is weakest. The five sources I opened all support what is claimed. |

### What I ran
- World-look (9 of 9), caves (8 of 8), core, Outer and Elder city walks (36 of 36), paper map (29) and Legendary pages: all pass. Java `Campaign*Test`, `node --check` on every campaign script and `git diff --check`: clean.
- Building-cutaway and challengers fail on the build and on 83585ad1. I did not run the three `GameJavaScriptRegressionTest` cases.
- My own scripts against the real `campaign.html` with a mocked API, in 3D and flat, at 390x844, 320x568, 844x390 and 1920x1080.
- Limits, not deductions: no real iPhone, no live server, software rendering only.

### What held up
- **Reach.** I flooded every city (won and not won), the hamlets, the Wildlands, Sanctuary and all rooms in both views, with quests active. Every actor in the cities, hamlets and rooms can be reached. In 3D the Wildlands' Rootwild arrow and Sanctuary's exit measured 60 and 75 px from the nearest open spot in my grid; both numbers are identical on 83585ad1, so they are not from this work. The walkable area is about the same as before.
- **Collision.** The flat view never blocks a spot that 3D leaves open. Rooms agree everywhere. The 2-3% difference in cities existed before.
- **Old saves in cities.** Positions from the old Elder squares go to the gate, in both views.
- **Doors and temples.** Shop entry and exit, and prompts at two temples, work in both views. I did not play the battle itself.
- **Emblems.** All twelve match the notch art in symbol, outline and colour at 100, 44 and 22 px. Undead's flame is narrower than the original but still reads.
- **Names.** All eight temple names are on the server, with the "the The" case tested. Every Elder district name comes from PR 1412.
- **Won sign.** It shows in won cities and not in Tideglass, which I left unwon. It is small, as asked.
- **Interiors.** The strongest part: four clearly different kinds, each in its realm's materials, no dark rooms.
- **Landmarks.** All twelve have distinct shapes and match the paper map.
- **Reduced motion.** Nothing moves over 1.5 seconds; with motion allowed, parts do.
- **Shader failure.** A refused shader gives the old tiles with no page error.
- **Leaks.** Geometry count is flat over 32 journeys. Textures rise by about one every eight journeys (29 to 32). Small; worth a look.

### Performance, measured against 83585ad1
One arrival per place. Load is milliseconds here, so only the comparison matters.

| Place | Load before / now | Draw calls before / now | Triangles before / now |
|---|---|---|---|
| Ironhold | 299-308 / 188-201 | 246 / 170 | 67k / 65k |
| Emberfall | 308-318 / 205-213 | 197 / 131 | 114k / 112k |
| Gloamwood | 204-205 / 213-214 | 382 / 176 | 133k / 106k |
| Dawnhaven | 202 / 199-211 | 381 / 140 | 129k / 92k |
| Wildlands | 278-280 / 267-285 | 153 / 144 | 128k / 94k |
| Sanctuary | 322-329 / 312-317 | 355 / 358 | 118k / 114k |

B's claims hold. Overruns, all small: Wildlands 32.3 MB against 32; two shops at 6.1k and 6.4k triangles against 6k; Tideglass arrival 145k all-pass triangles against 140k; hamlets up to 115k against 110k. Two spots B did not list pass the 50k main-pass limit: Hollow March's temple approach (57.8k) and Tideglass's temple (50.3k).

### Changed tests
- **Flush ground (core and outer):** justified. The old plane is gone; the new check still demands flat, non-casting ground.
- **Emblem 97% to 90%:** justified. The worst is 92% at Frostveil, from the feet of a figure on the rim.
- **Paper map fan:** justified. It finishes button animations before measuring.
- **Breaks I tried in a copy:** removing the won sign, removing the shader fallback and letting Bob through cave rock each failed the right check. Swapping the fire and ice colours did not: the check only asks that emblems differ from each other, not that they match the notches.

### The trap
Save a battle return at (2416, 3800) beside the orchard, (2400, 1780) at the boat or (3908, 3404) at the root arch, then load. Bob stands inside the object and cannot move in any direction, in 3D or flat. `CampaignAdventureMap.load` only rescues him indoors (line 607, `next.indoor && ...`). All 46 solid roadside things behave this way when he is placed at the centre. It needs a battle return saved before the update and used within three hours, so it is rare, and I expect the world map still gets him out (not tried). `progress.md` says such a player "is moved to the door or gate"; that is not true in the Wildlands.

### The arena pins (B's question)
Leave the pins alone. The landmark shows 74-78% from the seal in Rootwild, Zephyr Reach, Tideglass, Gloamwood and Dreamfold, enough to know the place, and in landscape Gloamwood's is in full view. Moving a pin changes the door, collision, routes and saved positions for a small gain. If more is wanted, slide only the art toward the street inside its lot and keep the door where it is.

### Fix list
**Needed to pass**
1. **[B]** In `load`, move Bob to the nearest open spot when any saved position is blocked, not only indoors. Test it in the Wildlands and correct the `progress.md` sentence.
2. **[A]** then **[B]** Outside every city and hamlet gate: end the ground on a torn edge, carry the road out of frame and dress the lower third. Tideglass, Emberfall and Gloamwood are the worst. A should give a target, such as the largest blank area allowed on the arrival screen.
3. **[A]** then **[B]** Open Wildlands: at (1500,3000), (3600,3000), (1700,1500), (900,3000) and (3500,1300) the screen is flat green with tufts and rocks. Add cheap printed detail in groups (flower drifts, tall grass, clover, stumps, paper scraps), different by region. A should set a target for off-road screens.
4. **[B]** Gloamwood: separate the layers. Make the ground greyer or greener, keep the paving pale, and give the landmark a lit edge or more amber. Streets away from the seal need it most.
5. **[B]** Cobbles: remove the square seams, in Sanctuary too if it shares the texture.

**Optional**
6. **[B]** Make loose flowers read as flowers, with a stem or a flat petal shape.
7. **[B]** Close the pale gap under rocks and soften the stepped pond edges.
8. **[B]** Give each realm's temple one detail of its own; dress the yellow-lidded and black-doorway boxes.
9. **[B]** Build idea 8 in two or three cities, off under reduced motion.
10. **[B]** Fade a tree that hides Bob, as at Gloamwood (900,1500).
11. **[B]** Compare each emblem's colours with its notch file in the test.
12. **[B]** The city name is cut to "Ember…" at 320x568 with the mini-map open.
13. **[B]** Trim the two temple approaches over 50k triangles and find the slow texture growth.

## Round 2

**Total: 95.0 / 100. Verdict: LOOP** (a pass needs more than 95). One required fix is left, and it is one line.

| Area | Score | Why points came off |
|---|---|---|
| Faithful to notes and brief | 24.5 / 25 | -0.5: Gloamwood's new ground is not in the flat view, though B says the two share it (below). |
| Correctness | 23 / 25 | -2: every place Bob leaves stays in memory, about 10 MB each. The fault is older than this work, but round 1 to round 2 nearly doubled it, and B reports the leak as closed (below). |
| Wow | 19 / 20 | -0.5: five landmarks are still cut by the screen edge (accepted). -0.5: quest crates are bare boxes on open ground. |
| Quality and polish | 14 / 15 | -0.5: straight ground seam and stray paving beside hamlet sills. -0.5: hard green blocks in flat Gloamwood. |
| Research depth | 14.5 / 15 | -0.5: A proposed limits for memory but, like me in round 1, only counted textures and shapes, so the larger leak was missed. |

### The five required fixes
1. **Trapped saves: fixed.** The root arch save that trapped Bob now puts him on open ground at (3920, 3434) in both views. I also tried 450 random spots in 18 places in the flat view and a smaller set in 3D. None left him inside something. Eleven flat spots and one 3D spot lay in closed-off corners big enough to walk in, and he was left there; he cannot walk to them, so no real save comes from there.
2. **Outside the gates: fixed.** I looked at all 24. Every one has a road out of frame, fences, plants and a torn edge. By `calm.py` the cities' lower third is 13-22% calm (target 30) and the biggest blank is 3.9% (target 6).
3. **Open country: fixed.** I used 12 spots of my own. Ten are 36% calm or less, and the others are 38% and 41%. They no longer look empty.
4. **Gloamwood: fixed in 3D.** Green dusk ground, pale paving and dark trees separate well in six side streets, in colour and in grey.
5. **Paving: fixed.** No seam at 1920x1080 in four cities, Sanctuary and a hamlet. Each realm now has its own cut, which also answers "all cities share one street".

### B's own gaps
- **Two spots one point over 36%:** does not matter. They look planted.
- **Gloamwood trees and lower limits:** does not matter. The ground changed, so the trees stand out by hue and lightness.
- **B's calm limits of 42% and 4%:** fair. The in-page ruler reads higher, and bare ground still fails it.
- **Open country and Gloamwood not seen in grey:** I checked Gloamwood; it reads.
- **Flat view not looked at:** this one matters a little. See fix 2.
- **Building-cutaway, 25 against 23:** noise. The pixels are a faint tint on Bob's shoes in both builds, 23 to 44 out of 765 now and 24 to 75 before. No tree is involved and a player cannot see it.

### The leak
`_treeMeshes` in `campaign-world3d.js` only ever grows (lines 3022 and 3077 add to it, nothing empties it on load). Each tree mesh points to its old scene, so the whole scene stays. Memory in use after a forced clean-up:

| Build | Per six places | After 30 places |
|---|---|---|
| 83585ad1 | about 23 MB | 131 MB |
| Round 1 | about 31 MB | 172 MB |
| Now | about 54 MB | 287 MB |
| Now, with the list emptied on load (my copy) | under 1 MB | 21 MB |

The real `campaign.html` grows the same way: 65, 105, 147, 187 MB after 4, 8, 12 and 16 places. A battle reloads the page and clears it, so it needs a long walk without fighting. It could close the page on a phone. The new test "every place is put away when Bob leaves it" passes because it counts only what the graphics card holds. I missed this in round 1.

### What I ran
- World-detail 9 of 9, saved spots, world-look 9 of 9, caves 8 of 8, city walks 36 of 36, Legendary pages and paper map: all pass. Building-cutaway and challengers fail as before. `node --check` and `git diff --check` are clean. I did not rerun the Java tests.
- **Breaks in a copy:** ignoring the clear circles (a wild Siegeling 28% hidden), putting Gloamwood's old ground back, and removing the 3D rescue each failed the right check.
- **Cover hiding people or Siegelings:** 2.6% at worst, in B's check. None hidden in my pictures.
- **Noticing Bob:** all three react and rest. Under reduced motion the bell and hearth stay still and the lanterns change once.
- **Sprite clones:** textures level off at 28. I saw no wrong or frozen person.
- **Load against round 1:** cities 123-211 ms against 256-416, Sanctuary 189-217 against 565-584, Wildlands 427-478 against 372-531. Triangles are lower everywhere; draws are 0-9 higher.
- **Small phone:** "Emberfall" now shows in full at 320x568.
- **Version numbers** match on every page that loads each file.
- Round 1's strengths still hold: landmarks, emblems, interiors, caves, doors and temples.
- Limits, not deductions: no real iPhone, no live server, software rendering only.

### Fix list
**Needed to pass**
1. **[B]** Empty `_treeMeshes` when a place is loaded. Add a check on page memory, or that an old scene can be let go, and correct the leak sentence in `progress.md` and `b-build.md`.

**Optional**
2. **[B]** Flat view: Gloamwood's lawns are still violet, with two hard green blocks beside the gate. Change the flat ground colour to match `ATLAS_GROUND`.
3. **[B]** Hamlets: at the sill the sand turns to grass along a straight line, and some paving pieces lie on the grass past the road's edge.
4. **[B]** Give quest crates a little dressing, as the note stands got.
5. **[B]** `campaign-ground-cover.js` has many lines over 200 characters; break them up for the next reader.

## Round 3

**Total: 98 / 100. Verdict: PASS** (a pass needs more than 95). Nothing below is needed to pass.

| Area | Score | Why points came off |
|---|---|---|
| Faithful to notes and brief | 25 / 25 | The two gaps I named in rounds 1 and 2 are closed. |
| Correctness | 24.5 / 25 | -0.5: one dock check failed once for B, and neither of us has shown why (below). |
| Wow | 19.5 / 20 | -0.5: five landmarks are still cut by the screen edge from the seal (accepted in round 1). |
| Quality and polish | 14.5 / 15 | -0.5: in the flat view, bridges are planks with two blue stubs across dry land, for example in Mirefen's city, Dawnhaven and Dreamfold. |
| Research depth | 14.5 / 15 | -0.5: B's two sources on light floors were read only as search extracts, as it says. |

### The required fix: memory
My own script walks the real `campaign.html` through eight kinds of place (towns, a shop, a hamlet, a cave, the Wildlands, Sanctuary), forces a clean-up, and counts old places still alive.

| | Round 2 | Round 3 |
|---|---|---|
| Old places alive after 8, 16, 24, 32 places | 6, 12, 18, 24 | 0, 0, 0, 0 |
| Page memory, MB | 71, 121, 171, 220 | 22, 22, 23, 23 |
| Shapes on the card as the follower changes | 108 up to 118 | 108 (106 with no follower) |
| After a picture that never loads | 26 alive | 0 alive |

- **Nothing is thrown away too early.** I photographed all eight places on the first and fourth lap. Seven match to within 614 of 329,160 pixels. Gloamwood differs only because the first visit began at another spot. Trees, emblems, people and palms are all there, and so is the last follower after seven changes.
- **Coming back after leaving the page**, as a battle does, puts Bob at his saved spot with the scene whole. I did not fight the battle; B's check does.
- **B's tests really catch it.** On round 2's code both memory cases fail (6, 11, 16 and 3, 7, 11 places alive). The three new look cases fail there too.

### The optional items
- **Flat towns:** I looked at all twelve, two spots each. Each is one sheet in its realm's colour, the road runs off the page below the gate, and Gloamwood's green blocks are gone. A room, a cave, a hamlet, Sanctuary and the Wildlands look right.
- **Collision:** the same in both views as in round 2 for all 26 outdoor places, read every 12 px.
- **Hamlet gates:** I looked at all twelve. There is no ruled line and no paving on the grass. Dewmoor's step is gone.
- **Quest crate:** easy to see in both views at all three spots. In the real page Bob picks it up from the same place, one request goes out, and it is gone afterwards in both views. It does not appear when its quest is not active.
- **Code:** `campaign-ground-cover.js` has no line over 140 characters, version numbers match on every page, and the untrue leak sentences are corrected in both files.

### The shield dock check that failed once
I ran the case once in the full suite, four times with six busy processes beside it, and four more times with the page slowed by up to 12 times. It passed every time, and the dock's labels never changed while Bob arrived. Two runs at 20 and 30 times slower were stopped by my time limit. This round's changes do not touch the dock. I see no dock fault, but B's reason ("Bob was still settling") is a guess that I could not reproduce.

### What I ran
- World-detail 14 of 14, saved spots, world-look 9 of 9, caves 8 of 8, city walks 36 of 36, Legendary pages and paper map all pass. `Campaign*Test` and `GameJavaScriptRegressionTest` pass. `node --check` and `git diff --check` are clean.
- I did not rerun building-cutaway and challengers, which failed before this work began.
- Budgets hold: cities 131 main draws and 46.6k triangles, Wildlands 72 and 37.0k, hamlets 58 and 31.0k.
- Limits, not deductions: no real iPhone, no live server, software rendering only.

### Fix list
**Needed to pass:** none.

**Optional**
1. **[B]** Have the dock check wait until the label stops changing, and print both labels if it fails, so the next failure explains itself.
2. **[B]** Flat view: draw a stream under each bridge, or leave the bridge out where there is no water. **Done after the grade: drawn as boardwalks, as in 3D.**
3. **[B]** Try a real iPhone before release, mainly for memory and frame rate.
