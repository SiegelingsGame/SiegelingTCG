## Round 1

**Total: 92 / 100. Verdict: LOOP** (a pass needs more than 95).

| Area | Score | Why points came off |
|---|---|---|
| Faithful to notes and brief | 23 / 25 | -1: in `design-brainstorm.md` the inspiration column gives codes ("S3, R7"), not game names, so you cannot see which game led to which idea; "Owner, question 1" and "question 3" point to a list that is not in that file. -0.5: the art prompts cover only the open version of each landmark, but the map needs sealed and lit versions too, and Bob at 300 tall and the scrap textures are on the asset list with no prompt. -0.5: A's T6 asked for the Map button to be checked against PRs 1419 and 1432. B did not check. PR 1432 moves walking messages to `top: 126px`, centred, up to 360 wide. On a 390-wide phone that can cover the Map button (about 122 to 166 down). |
| Correctness | 23 / 25 | -2: rotating the phone while the map is open breaks two drawings (below). Everything else I tried held. |
| Wow | 19 / 20 | -1: the reward for beating a Knight is hard to see. The banner is drawn behind the landmark: at 390x844 only a pole shows at Dawnhaven, Gloamwood and Rootwild, and only a sliver at Tideglass and Hollow March. |
| Quality and polish | 13 / 15 | -1: place names are 9.5px at 390x664 (a phone with browser bars showing), 375x553, 320x568, 844x390 and 667x375, and 10.5px at 390x844. -0.5: at 667x375 the goal is cut off ("Choose your ne…"). -0.5: art is sliced at the page edge (side clouds, the goal's light rays; the rays also poke out beside the closed covers), and stray blue triangles show in the book's corners. |
| Research depth | 14 / 15 | -1: B cites the SIGGRAPH record for "about ten feet tall, laser cutting, real lights and motors". The page says none of that. |

### What I ran
- `campaign-paper-map-check.cjs`: 13 of 13 pass, 25 seconds. Core-cities and outer-cities pass. `node --check` and `git diff --check` are clean.
- Building-cutaway and challengers fail with the same assertion on the starting commit, which I exported and served separately. B's claim holds.
- My own scripts at 390x844, 390x664, 375x553, 320x568, 768x1024, 844x390, 667x375, 1366x768 and 1920x1080.
- Not run: Java tests (no Java changed), a real iPhone, a screen reader, a live server.

### What held up
- **Travel rules.** Realms go only to `/enter-land`, the Sanctuary and the Wildlands only to `/area`, one request per trip. Sealed realms offer no travel. The phases match `CampaignService.enterLand`.
- **Failures.** A 502 page, a refusal and a dropped connection all keep the map open with a readable message. After 12 seconds the map can be closed, and Bob still arrives, even with a menu open.
- **Movement.** Opening with a key held stops Bob, and he does not drift afterwards.
- **Odd data.** Missing sigils, story and opening cause no errors. HTML in a realm name is shown as text.
- **No leaks.** Twenty open and close cycles add no elements.
- **HUD.** The Map button overlaps nothing on this branch at any size tried.
- **Look.** It reads as handmade paper at once. Sealed and open are obvious, Bob is easy to find, and all fourteen landmarks are distinct. Nothing imitates the five games.
- **Conventions.** Version numbers raised everywhere needed, `progress.md` updated, element colours match, no conflict with `STORYBOARD.md`.

### Sources checked
Confirmed: Phonopolis and Papetura on Steam, Nintendo Life's version comparison, Game Developer on Lumino City, PCGamesN, one Steam player quote, Senses, It's Nice That, Kill Screen, Nintendo Everything, "Fast Travel Sucks", "The map is not the territory", PQINA. Wrong: SIGGRAPH, above. Could not open: Eurogamer and Game8.

### Fix list, in priority order
1. **[B] Redraw the slip picture when the page changes size.** Open at 390x844 and rotate to 844x390: the picture is squashed flat. Rotate the other way and it is stretched tall. `refit()` never calls `shot()`.
2. **[B] Rebuild Bob's route when the page changes size mid-journey.** Rotating during a trip from the Wildlands to Tideglass leaves the trail starting near Venomfen, because `trip.route` and the running clip keep the old coordinates. Add a rotation test covering 1 and 2.
3. **[B] Make "rallied" obvious.** Bring the banner clear of the landmark at all twelve realms, and keep the name label from covering the Sigil stamp. Check at 390x844 with all realms rallied, with and without Sigils.
4. **[B] Raise place names to at least 11px at every size**, with no overlaps, and add that to the test.
5. **[B] Never cut off the goal.** Shorten the text or allow a third line at 667x375, and test the longest goal.
6. **[B] Clean the page edges.** Stop slicing clouds and rays, hide the rays while the covers are shut, and remove the blue corner triangles.
7. **[B] Finish the brainstorm.** Name the game behind each idea, write the owner questions out in full, and add prompts for sealed and lit landmarks, the taller Bob and the scrap textures.
8. **[B] Check the Map button with PRs 1432 and 1419 applied in a scratch copy**, and move it or record the change needed at merge.
9. **[A] Find a source that does state Lumino City's size, laser cutting, lights and motors**, and add it to `a-notes.md`, which also gives "about ten feet tall" with no source beside it. **[B]** then corrects the SIGGRAPH line in `b-research.md`.

## Round 2

**Total: 97.5 / 100. Verdict: PASS.**

| Area | Score | Why points came off |
|---|---|---|
| Faithful to notes and brief | 25 / 25 | Nothing. The owner's shield dock requirement is met in full (see below). |
| Correctness | 24.5 / 25 | -0.5: at 320x568 with Sanctuary City as the goal, the "Next" tag sits to the right of its name and directly under Rootwild's, so it can be read as Rootwild's. |
| Wow | 19 / 20 | -1: on short screens (844x390, 667x375) neighbours' names cover parts of landmarks: Frostveil's name hides the top of the Wildlands signpost, Gloamwood's hides part of Stormspire. |
| Quality and polish | 14 / 15 | -0.5: the World Map button uses the ring symbol that also means gold in the HUD and "Pick a place" on the dock; it does not say "map". -0.5: with its button gone, the slip is about a third empty for places with a short message. |
| Research depth | 15 / 15 | Nothing. The Lumino City claim now has a source that says it. |

### Shield dock, driven with my own script
- **Opening:** from the fan, the M key and the Caravan, and from the fan inside the Tideglass realm. Indoors, the fan button closes the fan and Bob says "Step outside to read the map."
- **Left side:** Close from M or the Caravan; Back from the fan or with a place chosen. Back steps from place to map to fan, then the fan closes. Journal, Squad, Sigils, Settings, Follower and Bag follow the same Back pattern at 390x844, 320x568 and 844x390.
- **Right side:** Pick a place, Travel, Show road, Sealed, Skip, Travelling and Try again all appeared at the right time. Dim ones send nothing.
- **Shield:** a tap closes the map, or skips during a trip. A hold opens the site menu over the map; Escape returns to the map with the same place chosen. (Holding for about 1.4 seconds or more closes the site menu on release. It does the same without the map, so it is not counted.)
- **Keyboard:** Tab goes places, left side, shield, right side, goal, then round again. Escape closes. Nothing stays locked afterwards.
- **Server:** a slow reply lets you close the map, and Bob still arrives. A 502 gives a readable message and Try again. One request per trip.
- **Dock position:** it does not move or fade when the map opens or closes.
- **Fan:** at 320x568 the cut labels ("FOLLO…") are the same on the starting commit. The new row fits at all four sizes I viewed, with and without Akhar.

### Earlier items
| # | Item | Status |
|---|---|---|
| 1 | Slip picture on rotation | Fixed. Picture and box have the same shape after each turn. |
| 2 | Route on rotation | Fixed. Bob arrives correctly after three turns. |
| 3 | Rallied banner | Fixed. A ticked banner is clear at all twelve realms, and names no longer cover the Sigil. |
| 4 | Names at least 11px | Fixed. No text under 11px on the map or dock, and no names overlapping, at 14 sizes. |
| 5 | Goal cut off | Fixed. A 100-character goal, longer than any real one I saw, fits at 14 sizes. |
| 6 | Page edges | Fixed. No sliced clouds or rays, no blue triangles, nothing beside the shut covers. |
| 7 | Brainstorm | Fixed. Games named, seven full questions, missing prompts added. |
| 8 | PRs 1432 and 1419 | Done. B reports a scratch merge with each; I read the record and did not repeat it. |
| 9 | Lumino City source | Fixed. I opened the Steam page and the quote is there. |
| A | Goal cut at 844x390 and 1366x768 | Fixed, same check as 5. |
| A | Wildlands name over Zephyr Reach at 375x553 | Fixed, same check as 4. |

### B's two choices
- **Removing the minimap's Map button: right.** It duplicated the fan and sat outside the dock. It costs one tap, and question 7 puts that to the owner.
- **Dropping `aria-modal`: right.** The dock is outside the dialog, so the attribute could hide it from a screen reader. Everything else is locked while the map is open.

### Better looking, or busier?
Better. The X and the big slip button are gone, and the map keeps nearly the same height. A late game shows up to 24 badges, which is busier, but each one says something the round 1 poles did not. The short landscape screens are the most crowded.

### Tests
- All 28 paper map checks pass, as do the core, outer and legendary checks. `node --check` is clean.
- I undid six fixes one at a time in a scratch copy: the 11px floor, slip redraw, route rebuild, goal limit, Back to fan, and the realm travel address. The matching check failed every time.
- Two more of A's new sources, Game Developer and Android, say what A reports.
- Not tested: a real iPhone, or a live server.

### Optional fixes, in priority order
1. **[B]** At 320x568, attach the "Next" tag to its own place's name, for example above it or joined to its edge.
2. **[B]** Give the World Map button a folded map or compass symbol not used for gold.
3. **[B]** On short landscape screens, move or shrink landmarks so names cover less of their neighbours.
4. **[B]** Shorten the slip, or centre its text, when there are no marks to show.
