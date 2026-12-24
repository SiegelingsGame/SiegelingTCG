# B's cross-check of A (round 1)

Pages marked **read** were opened and read by B. Anything seen only as a search summary says so.

| Concept | Verdict | Evidence | What the build does |
|---|---|---|---|
| Tap to open, never zoom to open | Agrees with A | **Read**: Steam thread "Dungeon map, where?". Players there missed it: "who would guess that zooming in a world map will CHANGE the map after a certain zoom level", "annoying as hell to do it all the time again and again" | One tap on a landmark opens its page. No pinch, no zoom, no second button |
| How long the opening may take | Agrees on repeats, contradicts a long first opening | **Read**: NN/g on animation duration: 200-300 ms for big changes, 400 ms "a very slow animation", 500 ms "a real drag" | As built: 400 to 517 ms on repeats at 60 frames a second, 400 ms back (an earlier note here said 320 and 240, which was never true). It is over the 400 aimed for on three pages because the ground is printed one step to a frame; the dock works from the first frame. The first opening of each place is 650 ms, on purpose, and any tap finishes it. Reduced motion is instant |
| Animation helps people keep their bearings | Agrees | **Read**: Bederson and Boltman 1998: "animation improves users' ability to reconstruct the information space, with no penalty on task performance time". Their moves took one second on a nine-node tree, so it supports the idea and not our exact times | The tapped cutout itself travels to its place on the page, and home again |
| An illustrated map should bend the truth | Agrees, adds | **Read**: Rod Hunt on the Chessington map: "simplify the complex layout of the park to create an accurate and easy navigation tool" | Spots are spread apart but keep their compass order; streets are the real ones, bent to fit |
| Tunnel book for Rootwild | Agrees | **Read**: Wikipedia, Pop-up book: pages bound with "two folded concertina strips on each side"; also volvelles with "rotating parts" | Rootwild is a tunnel of leaf frames. Volvelle kept for Ironhold |
| Accessible map markers | Adds | **Read**: Leaflet accessibility guide: every marker needs a "unique and descriptive" name; "Nothing on the map tells users that these keys exist" | Each spot's spoken name holds what it is and its state; the page's own label says that arrow keys work |
| Sealed places read as unfinished unless clearly shut | Partly checked | Search summaries only; the thread fetched came back empty | Wax seal, "Sealed" on the slip and the dock, and a page that is plainly an unpunched press-out sheet |
| Gating exploration | Weak support | **Read**: Game Developer on Link to the Past: roadblocks give "some level of control over exploration". Says nothing about maps | Not relied on |

Not reachable: Wikipedia "Tunnel book" (404), PC Gamer on Starfield (text cut off).

## A's claims about the code, checked

- True: unbuilt tokens are only props; `run.sigils` carries the temple and Legendary of sealed realms; the "Rival Arena" sentence was wrong; service doors are in `run.rooms` only for the area Bob is in; core realms have no rival in town.
- B adds: the fountain cannot be used, so it is drawn and not labelled. Room names (Sunleaf Provisions and so on) come from the run, never retyped.
- B adds: a tap that skipped the opening covers also reached the landmark under the finger. Harmless before; with one tap opening a page it would have opened one by accident. Fixed.

Open contradictions with A: none that change the design. The 650 ms first opening is longer than NN/g would like; C may want to judge it.
