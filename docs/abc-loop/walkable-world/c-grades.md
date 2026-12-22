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
