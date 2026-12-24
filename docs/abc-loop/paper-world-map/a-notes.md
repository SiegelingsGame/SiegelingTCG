# A notes, round 1: paper worlds, and a paper world map for Siegelings Adventure

How to read this file:
- **[Evidence]** is stated by a page I fetched and read. Quotes are exact.
- **[Search only]** came from a search result or an excerpt on another page. Treat it as a lead.
- **[Inference]** is my own conclusion.
- **[Repo]** was read in this repository on 2026-12-22 (line numbers are approximate).

**The finding in one paragraph.** All five games are loved for the same reasons: the world looks *made*, light
gives it depth, and paper *does* things (folds, peels, slides). Most of their complaints are also shared, and they are
about **getting around**: slow walks you cannot skip, places you cannot tell are tappable, backtracking, moves you cannot
cancel, feeling lost. So the opportunity is a map that is as delightful as the paper and faster than any of the five.

---

## 1. Sources

### Seeds (5 of 5 read)

| # | Source | One line | Takeaway |
|---|---|---|---|
| S1 | [Paper Cut Mansion, Steam](https://store.steampowered.com/app/1004370/Paper_Cut_Mansion/) | Horror roguelite in a cardboard house, Oct 2022. 65% of 67 English user reviews positive; Metacritic 73. | Lovely paper alone does not carry a game. |
| S2 | [Paper Mario: TTYD, Nintendo](https://www.nintendo.com/us/store/products/paper-mario-the-thousand-year-door-switch/) | RPG where the hero folds into a plane, tube or boat and turns sideways. The remake advertises "updated quick-travel pipes". | Paper is a *verb*. Fast travel became a selling point. |
| S3 | [Lumino City, Steam](https://store.steampowered.com/app/205020/Lumino_City/) | Puzzle adventure filmed in a real model city, Dec 2014. 85% of 629 positive. | One continuous, handmade place. |
| S4 | [Papetura, Steam](https://store.steampowered.com/app/593640/Papetura/) | Two-hour wordless adventure in handmade paper. 92% of 1,172 positive. | Light and silhouette do the talking. |
| S5 | [Phonopolis, Steam](https://store.steampowered.com/app/1206070/Phonopolis/) | Painted-cardboard city, 20 May 2026. 95% of 895 positive; Metacritic 84 (Steam's own listing data). Players "turn walls, shuffle floors... or tear paper curtains". | The scenery is the control. |

### Reviews, interviews and making-of (read)

| # | Source | Takeaway |
|---|---|---|
| R1 | [Nintendo Life on Paper Cut Mansion](https://www.nintendolife.com/reviews/switch-eshop/paper-cut-mansion) | Art "easily the part of the game that stands out"; layouts change but goals do not, so it "wears as thin as the paper the characters are cut from". |
| R2 | [PC Gamer on Paper Cut Mansion](https://www.pcgamer.com/cardboard-gets-scary-in-horror-roguelike-paper-cut-mansion) | Real cardboard figures scanned to 3D. Studio: "It's the blemishes and defects that give Paper Cut Mansion its unique and unsettling atmosphere." |
| R3 | [Push Square on Paper Cut Mansion](https://www.pushsquare.com/reviews/ps5/paper-cut-mansion), [COGconnected](https://cogconnected.com/review/paper-cut-mansion-review-reams-of-fun/), [OpenCritic](https://opencritic.com/game/13909/paper-cut-mansion) | "There just isn't enough variety". A critic excerpt on OpenCritic: getting around is "a little disorienting because there is no map or landmarks to get your bearings". |
| R4 | [Nintendo Life on TTYD](https://www.nintendolife.com/reviews/nintendo-switch/paper-mario-the-thousand-year-door) and its reader comments | Rogueport is "one of the best hub towns in any game we've ever played"; "dogeared walls waiting to be torn". Backtracking was one of the biggest criticisms; new shortcuts ease it. |
| R5 | [Game Informer on TTYD](https://gameinformer.com/review/paper-mario-the-thousand-year-door/back-and-forward) | "With limited options for fast travel, the process was often tedious". New lighting makes "a huge difference". |
| R6 | [Nintendo Life, GameCube vs Switch](https://www.nintendolife.com/guides/paper-mario-the-thousand-year-door-gamecube-vs-switch-all-version-differences-and-new-features) | Fast travel went from two unmarked, ability-gated rooms to one room with numbered pipes, each with floor matching its destination, unlocked automatically per chapter. |
| R7 | [Game Developer: Lumino City at the IGF](https://www.gamedeveloper.com/design/road-to-the-igf-state-of-play-s-i-lumino-city-i-) | Luke Whittaker on a model built with an architect and laser cutting. Depth of field was narrowed "to focus your attention on the foreground"; any place should be recognisable from an abstract side-on picture in a few colours. |
| R8 | [Eurogamer on Lumino City](https://www.eurogamer.net/lumino-city-review) | "one of constant discovery and delight", but hot-spots are "poorly placed, largely invisible, and annoying to navigate". |
| R9 | [PCGamesN on Lumino City](https://www.pcgamesn.com/lumino-city/lumino-city-pc-review) | A few things that "look blurry and in the background are actually selectable and required". The route is a one-way trip. |
| R10 | [Game Developer: crafting Papetura](https://www.gamedeveloper.com/design/crafting-world-paper-papetura) | Tomasz Ostafin prototypes in Blender, folds real models, photographs each under several lights so lights can be switched in game. One paper colour, so silhouette must identify things. |
| R11 | [Adventure Gamers: behind Papetura's paper](https://adventuregamers.com/article/papetura-behind-the-paper-art) | "paper models were pure form, and the only thing that gave them color and depth is light"; scenes "simplified to not overwhelm the eyes". |
| R12 | [PC Gamer on Papetura](https://www.pcgamer.com/this-indie-developer-spent-6-years-sculpting-a-game-from-5000-pieces-of-paper/) | Thin petals and thick walls let light through differently. |
| R13 | [Adventure Game Hotspot on Phonopolis](https://adventuregamehotspot.com/review/6589/phonopolis) | Colour climbs from raw beige below to vivid at the top; floors slide "like matchboxes"; target icons and a smart cursor mark hotspots. |
| R14 | [Radio Prague: Amanita interview](https://english.radio.cz/amanita-designs-phonopolis-game-wins-prestigious-prize-san-francisco-8812364) | Painted cardboard photographed and used as textures on 3D models in Unity. "The players can actually see that the materials are real." |
| R15 | [Wccftech on Phonopolis](https://wccftech.com/review/phonopolis/) | "gorgeous", with optional adaptive hints; some puzzles become random clicking. |

### Maps, paper engineering and web techniques (read)

| # | Source | Takeaway |
|---|---|---|
| M1 | [Even the Ocean: designing a world map](https://buttondown.com/melodicambient/archive/even-the-ocean-designing-a-game-s-world-map-f26edf282d99/) | Rivers and mountains split the world into about four chunks with few directions out of the city; trips feel far but take 30 to 60 seconds; unique colour leads the eye. |
| M2 | [Retroware: Donkey Kong Country 3's map](https://articles.retroware.com/2021/07/30/donkey-kong-country-3-how-a-map-makes-all-the-difference/) | Point-to-point maps were "glorified menus, mechanically speaking". Direct control gives a sense of place; map motifs should match what is in the level. |
| M3 | [Game Developer: No More Wrong Turns](https://www.gamedeveloper.com/design/no-more-wrong-turns) (map passages) | Filling in a map is a reward; mark unvisited areas differently; a map held by the character keeps immersion; 3D maps are harder to read. |
| M4 | [Overworld Overload, part 2](https://www.gamedeveloper.com/business/overworld-overload-an-analysis-of-link-to-the-past-s-light-world-part-2) | Item-gated roadblocks channel the player; new items later open shortcuts and whole regions. (That this *feels* like travel and progress is my inference.) |
| M5 | [DIS '20 study of 123 games' maps](https://par.nsf.gov/servlets/purl/10174384) (abstract and discussion only) | Maps make complex worlds manageable; annotation gives players back some creativity. |
| M6 | [Science Friday: pop-up engineering](https://www.sciencefriday.com/educational-resources/pop-up-book-engineering/) | V-fold: two equal glue angles, line of symmetry over the gutter; it opens and closes with the page. |
| M7 | [V-style pop-ups, SIGGRAPH 2011](https://cg.cs.tsinghua.edu.cn/people/~xianying/Papers/V-Popup/index.html) (abstract page only) | A valid pop-up is rigid, does not self-intersect, and stays inside the closed page. |
| M8 | [CSS-Tricks: CSS 3D gotchas](https://css-tricks.com/things-watch-working-css-3d/), [MDN transform-style](https://developer.mozilla.org/en-US/docs/Web/CSS/transform-style) | Overflow, clip-path, masks and opacity below 1 flatten `preserve-3d`. |
| M9 | [MDN: optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas) | Pre-render to an offscreen canvas, layer still and moving parts, use whole pixels. |
| M10 | [Creative Bloq: SVG filters](https://www.creativebloq.com/netmag/how-go-beyond-basics-svg-filters-71412280) | `feTurbulence` lit by `feDiffuseLighting` makes rough paper. |
| M11 | [Blender Studio: papercraft woods](https://studio.blender.org/blog/devlog-papercraft-woods/) | Exaggerated silhouettes, slightly wrong alignment and visible seams make paper believable. |
| M12 | [WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html), [ARIA modal dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), [WCAG C39 reduced motion](https://www.w3.org/WAI/WCAG21/Techniques/css/C39) | 44x44 targets; focus moves in, is trapped, returns to the opener; honour `prefers-reduced-motion`. |

**Count.** 5 seeds + 15 review/interview rows + 12 map/technique rows = **32 numbered sources** (some rows hold two or three pages).
Lighter support, also fetched: [Nintendo's seven details](https://www.nintendo.com/us/whatsnew/7-new-details-in-paper-mario-the-thousand-year-door/),
Nintendo Everything's pipe-room guide, Kill Screen on the Lumino set, Retroware on Papetura, Into Indie Games on Phonopolis, Wikipedia on four of the games.

### Player reviews (read on Steam's community pages)
These are individual voices, not a representative sample. Links sit beside each quote in section 2.
TTYD is not on Steam, so its player voices are reader comments under R4.

### Blocked or not read
- **403:** New Game Network (Papetura), UCL Bartlett (Lumino City), Trusted Reviews, Boing Boing, BAFTA, Bournemouth University, Polygon's Lumino documentary, TouchArcade's Amanita interview, Backloggd, Reddit, GameFAQs.
- **404 or no connection:** Metacritic user reviews for TTYD, an old Adventure Gamers Lumino URL, lumino-city.com.
- **Empty or stub:** Steam's review JSON endpoint, God is a Geek (Papetura), The Future Laboratory (paywall), amanita-design.net.
- [Pure Nintendo on Paper Cut Mansion](https://purenintendo.com/review-paper-cut-mansion-nintendo-switch/) failed as a direct fetch; I saw only extracted quotes through a fetch tool. It is not used as evidence.

---

## 2. The five games

### 2.1 Paper Cut Mansion
- **What is great.** Every figure is a scanned cardboard model, flaws included (R2). Three dimensions "occupy the same physical space" with different rules (R1).
- **Why people like it.** "Genuinely memorable art style" ([player](https://steamcommunity.com/profiles/76561198019557045/recommended/1004370)).
- **Criticism.** "Style over substance" ([player](https://steamcommunity.com/id/AdventurerAlm/recommended/1004370)). "I just felt so lost and I didn't understand why I was doing anything" ([player](https://steamcommunity.com/id/VampireHusbando/recommended/1004370)). "every play feels almost exactly the same" ([player](https://steamcommunity.com/profiles/76561198042325274/recommended/1004370)). A critic blames the missing map and landmarks (R3).
- **Map lesson [Inference].** The cautionary tale. Each realm needs a landmark nobody could confuse, and the map must always say *where you are* and *why you would go there*.

### 2.2 Paper Mario: The Thousand-Year Door
- **What is great.** Folding is ability, travel and joke at once (S2). The hub hides "hidden pipes waiting to be unfolded" (R4).
- **Why people love it.** "Love this game to pieces" (reader, R4). Critics praise writing, hub and light; the remake is at 88 on Metacritic [Search only, via Wikipedia].
- **Criticism.** Backtracking, for twenty years. A reader on the original: "That is my biggest complaint by far", calling one errand "clearly just padding" (R4). Another reader *liked* one long walk back for its "sense of helplessness", so distance has value when the story wants it.
- **Map lesson.** The cleanest before/after in this research (R6): one place to travel from, every destination visible and marked, each entrance *looking like* where it leads, unlocked automatically by progress. **[Inference]** Copy the principle: destination identity at the point of departure, and no extra chore to earn fast travel.

### 2.3 Lumino City
- **What is great.** A real model: "a ten foot high model city was built by hand and by laser cutter, with each motor and light wired up individually" (S3, the developer's own Steam text). It was filmed by camera (R9). Eurogamer writes of games that bear the "smudged fingerprints of the people who made them" (R8).
- **Why people love it.** "If I was a person that was made from cardboard, I would want to live in Lumino City." ([player](https://steamcommunity.com/id/pointnclickster/recommended/205020))
- **Criticism.** Nearly all movement:
  - "A lot of the time you don't know where you can and can't go" ([player](https://steamcommunity.com/profiles/76561198067154536/recommended/205020)), who adds that a wrong click cannot be corrected until you arrive.
  - "the lengthy animations of moving around the map, and the fact that you cannot skip those scenes was for me the deal breaker" ([player](https://steamcommunity.com/profiles/76561198090027670/recommended/205020)).
  - "you cannot cancel an action once you started it" ([player who still recommends it](https://steamcommunity.com/id/hipsoppel/recommended/205020)).
  - Blurred things that were in fact required (R9).
- **Map lesson.** Seeing a far destination from here builds longing (R7). **[Inference]** Three hard rules: every travel animation can be skipped; a choice can be changed; nothing selectable is ever blurred or unmarked.

### 2.4 Papetura
- **What is great.** Plain paper, given colour and mood only by light (R11). Shapes stay simple so the eye rests.
- **Why people love it.** "I think it gives the experience more soul" ([player](https://steamcommunity.com/profiles/76561197995669628/recommended/593640)); the lighting is "SO beautiful" ([player](https://steamcommunity.com/id/paimona/recommended/593640)).
- **Criticism.** "a lot of slow backtracking" ([player](https://steamcommunity.com/id/voodoodragon/recommended/593640)); "slow walking and backtracking" ([player](https://steamcommunity.com/id/atomicdragonsofmars/recommended/593640)). One player finds the surroundings one-tone.
- **Map lesson [Inference].** Light is a signpost. Warm light behind paper can mean "alive, yours, go here" with no text. Pair it with shape and words, and keep realm colours, so it never becomes one-tone or colour-only.

### 2.5 Phonopolis
- **What is great.** Painted cardboard with "every fold and crease in the corrugation" visible (R13). Walls peel, floors slide and turn.
- **Why people love it.** "best approached like a toy book, where weird and wondrous things happen if you push this button or pull this lever" ([player](https://steamcommunity.com/id/thirith_ch/recommended/1206070)). "Like playing a puzzle box." ([player](https://steamcommunity.com/profiles/76561198032601770/recommended/1206070)). An 88-year-old says these games make them "feel young again" ([player](https://steamcommunity.com/profiles/76561197970553547/recommended/1206070)).
- **Criticism.** Trial and error; one player dislikes that scenes and the city view do not match in style ([player](https://steamcommunity.com/id/hvudacz/recommended/1206070)).
- **Map lesson.** Colour can carry world order (raw to vivid). **[Inference]** The map must look like the world you walk in, or the join will feel wrong. Give it a few toy-like responses, but never hide travel behind one.

### 2.6 Side by side [Inference]

| | Loved for | Complained about | Principle for our map |
|---|---|---|---|
| Paper Cut Mansion | Flawed, real cardboard | Lost, repetitive | Unique landmarks, "you are here", a reason to go |
| Thousand-Year Door | Paper as a verb, a hub with secrets | Backtracking | One travel sheet, entrances that look like destinations |
| Lumino City | One handmade place, far views | Slow, uncancellable, invisible spots | Skippable, retargetable, always labelled |
| Papetura | Light, calm shapes | Slow walks, one-tone | Light as state, few shapes, strong colour families |
| Phonopolis | Toy-like mechanisms | Trial and error, style mismatch | Touch responds, never hides the way; match the game's look |

---

## 3. Concepts and context

### 3.1 Definitions
- **Landmark (weenie):** a tall, unmistakable shape that pulls you toward it. Must read at 60px as a flat silhouette.
- **V-fold:** a piece creased down the middle, glued across the gutter, that stands when the page opens.
- **Parallel fold / tab:** a box or strut that stands up parallel to the gutter.
- **Diegetic map:** a map that exists in the fiction. Ours belongs to Squire Bob.
- **State as material:** progress shown by what the paper *is* (folded, standing, lit, stamped), not by a badge alone.

### 3.2 What the game does today [Repo]
```
#screenWorld (sanctuary, wildlands)         #screenLand (inside a realm)
  #cmWorldOverlay  <- current "map",          no map at all
  navy tile grid, hides ice/wind/fire
  opened only by the Caravan post (3600,1090)
```
- `fillRealmOverlay` ~507, `showRealmOverlay` ~524, `travelToLand` ~671, `walkToArea` ~675, `applyRun` ~102, `renderWalking` hides the overlay ~1503, `busy` ~2855, all in `js/campaign.js`.
- **The overlay lives inside `#screenWorld`, so it can never show inside a realm.** The new map must be a top-level element.
- `canvas.cm-hud-mini` (`campaign-hd-map.js` ~146-220) toggles `is-big` on tap. It is a canvas with no button role, and the `cm-no-minimap` setting hides it. Its fog lives in memory only.
- `applyRun` calls `renderWalking`, which reloads the area. Do not call it just to refresh the map.

### 3.3 The server contract [Repo, `CampaignService.java`]

| Destination | Call | Server rule |
|---|---|---|
| Any realm | `POST /api/campaign/enter-land {landId}` | Phase must be WORLD, LAND, RALLY or AKHAR_READY; land must be unlocked or rallied, else "`<name>` is still sealed." **No location check**, so it already works from anywhere. |
| Sanctuary, Wildlands | `POST /api/campaign/area {area}` | Always accepted. Clears `interior` and `villageSave`; going anywhere but the Sanctuary clears `cityKnights`. |

- **Trap.** `/area` also accepts *realm ids with no unlock or phase check*. The map must never send a realm to `/area`: that would walk straight past a seal. Flag it to the owner as a loose spot; do not fix it in this work.
- `run.lands[]` rows carry `id, name, elements, background, unlocked, rallied, rivalCleared`. `run.sigils[]` carry `landId, earned, shrineOpen, templeNext, templeSteps`.
- Neighbour unlocking follows **list order** (fire, ice, wind, earth, water, electric, metal, shadow, undead, psychic, poison, light), not geography. Read state only from the run; never compute or promise "next to unlock" on the map.
- Refused phases are WILD_BATTLE, ARENA_BATTLE, VICTORY, OVER, NEW_GAME.

### 3.4 Real geography [Repo]
The Wildlands is 5000 x 4200 units. Zephyr Reach is west, Emberfall east, Frostveil north, Rootwild southeast, the Sanctuary at the south gate (2500,4126), the crossroads at (2500,2100), the Caravan post northeast.
Outer and Elder realms have **no canonical direction**: they are reached by caravan. Their positions below are a design choice for the owner to confirm.

### 3.5 Paper kit already in the house [Repo]
`campaign-intro.js` ~88-240 draws ink edge, cream cut border, flat fill and hard shadow. It is private to that file, so copy the small part you need:
```js
var INK = '#2b203a', CARD = '#fffdf6', SHADE = 'rgba(43,25,58,.24)';
function paper(g, path, fill, o) {
  o = o || {}; var e = o.edge == null ? 3 : o.edge, s = o.shadow == null ? 4 : o.shadow;
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (s) { g.translate(s * .35, s); path(g); g.fillStyle = SHADE; g.fill();
    if (e) { g.lineWidth = e * 2 + 2; g.strokeStyle = SHADE; g.stroke(); } g.translate(-s * .35, -s); }
  path(g);
  if (e) { g.lineWidth = e * 2 + 2.4; g.strokeStyle = INK; g.stroke();
    g.lineWidth = e * 2; g.strokeStyle = o.card || CARD; g.stroke(); }
  g.fillStyle = fill; g.fill(); g.restore();
}
function springUp(p) { p = Math.max(0, Math.min(1, p)); var c = 2.2;
  return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }
// A landmark hinged at its base: s = 0 flat on the sheet, 1 standing.
function hinge(g, x, y, s, draw) { g.save(); g.translate(x, y);
  g.transform(1, 0, (1 - Math.min(1, s)) * .45, Math.max(.02, s), 0, 0); draw(g); g.restore(); }
```
Also reusable: `paintCityEmblem(g,x,y,r,element)` and `WILD_ROADS` in `campaign-adventure-map.js` (`CampaignAdventureMap.paintCityEmblem` is exposed; `WILD_ROADS` is private, but `CampaignAdventureMap.describeArea(...)` is exposed and returns the Wildlands with its `roads`), `img/sprites/squire-bob/stage.webp` (124x205, shows sharply up to about 41px wide at 3x), `img/campaign/overworld/*.webp`.
Region plates from draft PR 1412 (Emberfall's stair-temple under a peak, Frostveil's crystal temple, Tideglass's shell vault) are the owner's own landmark language: match it. They are 3MB concept PNGs on an unmerged branch, so do not ship them.

### 3.6 Rendering choice

| Option | For | Against | Verdict |
|---|---|---|---|
| One big CSS 3D scene | True folds | iPhones have already painted this game's paper stage flat and crashed the tab at 315-400 layers (`progress.md`) | No |
| Second three.js scene | Real light | Second WebGL context beside the live world | No |
| One generated picture | Rich | State cannot live inside it; heavy; labels baked in | Optional underlay later |
| **Baked Canvas 2D + real buttons** | Crisp, light, stateful, matches house style | Folds are faked in 2D | **Yes** |

```
dialog (fixed, 100dvh, above HUD, below #bt-cover 9000)
 |- header: title + objective ribbon + close
 |- sheet (flex 1, min-height 0)
 |    canvas A: ground, sea, roads, grain        drawn once per size
 |    canvas B: 14 landmarks + Bob               redrawn only while something moves
 |    buttons:  14 real <button>s with labels
 '- slip: selected place + one action
```

### 3.7 Pitfalls
1. A beautiful menu that is still a menu (M2). Geography, roads and Bob's position prevent that.
2. Whole-realm art as tiles: twelve land thumbnails are about 0.9MB together. Load at most the selected one.
3. Colour-only state. `--electric` on kraft is 1.01:1 and `--metal` 1.85:1 (measured). Colours live in fills with ink edges; text is ink `#2b203a` on kraft `#f1e3c0` (12.0:1) or cream `#fffdf6` (15.1:1).
4. The FAB floats above fixed layers. Check nothing on the slip sits beneath it.
5. `M` is unclaimed by movement but keydown runs globally: ignore it in inputs, dialogue, cutscenes, menus and while busy.
6. Bob keeps walking if a key is held when the map opens. Call `setOverworldActive(false)` and `clearInput()`.
7. Seams between realms are plain decoration. Do not draw a scar, wall or cataclysm: those storyboard beats are open.
8. SVG turbulence run live is slow on phones [Inference]. Use the 180px noise tile the intro uses, drawn once.

### 3.8 Open questions for the owner

| # | Question | Safe default for this build |
|---|---|---|
| Q1 | May players jump to a core realm they have never walked to? The server allows it. It skips the road's challengers. | Core realms not yet *visited* offer **"Show the road"** (closes the map, banner gives the direction). Once visited, travel is instant. See T5 for how "visited" is known. |
| Q2 | Where do Outer and Elder realms sit? | Outer in a middle band, Elder along the far edge; no compass claims in text. |
| Q3 | Does the map change after Cosmosis (storyboard 1.8, 3.4)? | No change. Leave a clean place to add it. |
| Q4 | Elder landmarks and place names come from an unmerged draft. | Use shapes, not the draft place names. |
| Q5 | Should `/area` refuse sealed realms? | Report only. |
| Q6 | Fast travel out of the Sanctuary ends the four Knights' visit, as walking out does. | Same behaviour, since it is the same call. |

---

## 4. What will wow you (ranked) [all Inference]

1. **The map remembers what you did, in paper.** Sealed realms lie folded flat under a wax seal. Open one and its landmark *stands up*. Beat the Knight's rival and a pennant appears. Rally it and its windows light from behind. Earn its Sigil and a foil stamp is pressed on. The next time you open the map after a win, *that one piece* moves, once. Anyone can see their whole campaign in one look.
2. **Squire Bob's field sheet: the real world on one page.** All fourteen places at once on a phone, with the actual Wildlands roads, the Sanctuary where the south gate really is, and Bob standing where you are. It unfolds from its creases the first time, then opens instantly.
3. **Two taps, then a paper glide.** Tap a place, tap Travel; Bob's cutout hops along the printed road, or folds into a glider for far realms. Under 1.2 seconds, and any tap skips it. The five games' most common complaint, answered.
4. **Light says where to go next.** One place glows: the current objective. It always comes with a ribbon in words ("Next: win a Sigil in Emberfall").
5. **Every landmark is a silhouette you know.** Emberfall is a stair under a smoking peak, Tideglass a shell, Dreamfold a folded dome. Tap one and it wobbles on its hinge; press and it leans.
6. **Handmade flaws, on purpose.** Slightly off-square cuts, pencil ticks, a tape strip on the worn crease. Seeded, so the map is always *your* map.
7. **Later: hidden tabs.** One small paper tab per realm that peeks at a secret after you rally it. Needs content, so brainstorm only.
8. **Later: your own marks.** Stickers you can place (M5 says annotation gives players creativity back).

---

## 5. Teach B

> **Round 2:** T0 to T9 below are the round 1 lesson and are built. Where they differ from section 7, **section 7 wins**: positions (T1), marks (T1, T4), label size (T5), rotation (T2, T7). The current to-do list is 7.4.

Build in this order. Do not start motion before T6 works with none.

### T0. Files and boundaries
- New: `static/js/campaign-world-map.js` (IIFE, ES5 like `campaign.js`), `static/css/campaign-world-map.css`, `static/campaign-world-map-fixture.html`, `tests/campaign-world-map-check.cjs`.
- Small hooks only in `campaign.js` and `campaign.html`. PRs 1419 and 1432 edit both.
- Expose `window.CampaignWorldMap = { open(opts), close(), isOpen(), sync(run) }`. Pass callbacks in (`getRun`, `canOpen`, `travel(id)`, `onOpen`, `onClose`); the module makes **no fetches**.
- Retire the old grid: `showRealmOverlay(true)` opens the new map; remove `#cmWorldOverlay` and its dead CSS and handlers.

**Accept:** Caravan post opens the new map; `grep cmWorldOverlay` finds nothing live; the console is clean.

### T1. Places table and view model
One table owns all positions, in percent of the sheet:
```js
var PLACES = [ // id, x%, y%, ring
  ['light',14,9,'elder'], ['shadow',38,7,'elder'], ['psychic',62,7,'elder'], ['undead',86,9,'elder'],
  ['water',13,30,'outer'], ['electric',37,26,'outer'], ['metal',63,26,'outer'], ['poison',87,30,'outer'],
  ['ice',50,45,'core'], ['wind',14,56,'core'], ['fire',86,56,'core'], ['earth',79,76,'core'],
  ['wildlands',50,64,'hub'], ['sanctuary',45,86,'hub'] ];
```
I checked this arithmetically: 84x72px boxes do not overlap or leave the sheet at 390x560, 360x520 and 430x650, nor do 84x62 boxes at 375x430. Real label widths still need a browser check. On desktop, cap the sheet at about 760px wide and put the slip beside it.

One pure function, `placeState(run, id)`, decides everything:

| State | When | Paper | Words on the slip | Action |
|---|---|---|---|---|
| `sealed` | not unlocked, not rallied | Flat, grey-brown, wax seal | "Sealed. Beating an open realm's rival can open the way to others." | None; the slip explains |
| `open` | unlocked | Standing, own colours | "Open" | Travel |
| `knight` | `rivalCleared` | Standing, pennant | "Its SiegeKnight awaits" | Travel |
| `rallied` | `rallied` | Windows lit, flag | "Rallied" | Travel |
| + `sigil` | sigil `earned` | Foil stamp | "Legendary Sigil earned" | adds to the above |
| + `here` | `run.area === id` | Bob stands on it | "You are here" | "Keep exploring" closes |
| + `next` | current objective | Warm glow, ribbon | "Next" | adds to the above |

Rallied beats knight beats open beats sealed. The sealed wording is true to `unlockNeighbors` (~2243: a rival cleared or a rally opens the previous and next realm in list order); do not name which realm opens it. Take `next` from the same source the Quests tray uses (`campaign.js` ~2620); if it has no place, show words and no glow. Never guess.

**Accept:** unit cases for every row; a fresh run shows the four core realms open and eight sealed; **no realm is missing** (the old overlay hid three).

### T2. Dialog shell
- Top-level `<div role="dialog" aria-modal="true" aria-labelledby>` in `campaign.html`, outside both screens. Fixed, `100dvh`, `overflow:hidden`, safe-area padding, z-index above menus (70-90) and below the battle cover (9000). Hide the walking dock and FAB while open.
- Opening pauses the world and clears input. Closing resumes only if no menu or chapter page is open, using the existing `setOverworldActive` condition.
- Focus goes to the current place, is trapped, and returns to the opener. Escape closes. A visible 44px Close button.

**Accept:** at 390x844, 360x640 and 1920x1080 nothing scrolls or clips; Bob does not move while it is open, even with a key held; focus returns.

### T3. Ground (canvas A)
Kraft sheet with torn-look edge, two crease lines, noise tile at about .18. Three tinted ground sheets for the rings, a river or ridge between rings to divide the world into chunks (M1). Roads: scale the real Wildlands polylines into the core area; outer and elder get dashed caravan lines. Bake at `min(devicePixelRatio, 2)`; redraw only on resize.

**Accept:** the ground is drawn once per open and once per resize (count it); the canvases total at most 2, and the map adds under 20 composited layers.

### T4. Fourteen landmarks in code (canvas B)
Each is 6 to 12 `paper()` shapes inside 84x64, sun from upper left, muted fill with one element-colour accent from `:root`.

| Place | Silhouette | Place | Silhouette |
|---|---|---|---|
| Sanctuary | Crenellated ring wall, fountain, banner | Ironhold | Two chimneys, half gear |
| Wildlands | Signpost at a crossroads, two trees | Stormspire | Thin relay mast, zigzag |
| Emberfall | Stair-temple under a smoking peak | Venomfen | Reeds, glass bell house |
| Rootwild | Great arching root with a door | Dawnhaven | Sunburst arch on three steps |
| Frostveil | Crystal spires, snowy firs | Gloamwood | Hooded tree crowns, one lantern |
| Zephyr Reach | Slim tower on a cliff, kite sail | Dreamfold | Dome of folded facets, crescent |
| Tideglass | Spiral shell over a quay | Hollow March | Bell frame, ringed stones |

These follow the owner's own region names and plates, not any of the five games.

**Accept:** a silhouette sheet (all black, 60px) where a fresh reader can match most to their names; sealed and rallied versions differ in **shape**, not only colour (check in greyscale).

### T5. Buttons, slip, travel
- Fourteen real buttons over the canvas, at least 44x44, each with a visible name and an `aria-label` such as "Emberfall, fire realm, open, you are here". Sealed places stay focusable so they can explain themselves; use no `disabled`.
- DOM order: Sanctuary, Wildlands, core, outer, elder. Arrow keys jump to the nearest place in that direction; Tab also works.
- First tap selects (slip updates in an `aria-live="polite"` region). The slip's one gold button acts. Selecting another place just reselects.
- Travel: realms use `travelToLand(id)`, hubs use `walkToArea(id)`, inside `busy()`. Lock the button and show "Travelling..." while waiting. On refusal **keep the map open** and show the server's own sentence on the slip. On success close, then let `applyRun` load the area.
- **Visited** (Q1): treat a core realm as visited if `rallied`, its Sigil is earned, it is the current area, or its id is in a localStorage list keyed by run token and updated whenever `applyRun` sees `run.area`. Wrap storage in try/catch; if unavailable, the player simply gets "Show the road". Outer and Elder realms are always direct, as the Caravan does today. **Do not use `rivalCleared`:** winning the friendly spar at the Sanctuary gate (`finishSpar`, ~1382) clears a core realm's rival without Bob ever going there.

**Accept (mocked API):** travel to an open outer realm sends exactly one `enter-land`; double-tap still sends one; a sealed realm sends **zero**; no request ever sends a realm id to `/area`; a 400 leaves the map open with the message; a hub sends `/area`.

### T6. Entrances
- A real "Map" button (44px, label or `aria-label`) by the minimap in both screens, present even when the minimap setting is off. Keep the minimap's own enlarge tap.
- Key `M` opens and closes. The Caravan post still opens it.
- `canOpen`: walking on `#screenWorld` or `#screenLand`; not busy; no menu, dialogue, cutscene, chapter page or intro; phase in the four allowed; **not inside a room or cave**, because travel would silently drop `interior` and a village save. There, a banner says "Step outside to read the map."

**Accept:** opens from the Sanctuary, the Wildlands and a realm; does nothing in each blocked case; the button overlaps no HUD element at 360x640 and 390x844 (minimap, music pill, joystick, and the PR 1419 and 1432 positions).

### T7. Motion, last
| Moment | Time | Rule |
|---|---|---|
| First unfold ever | up to 900ms | Any tap finishes it |
| Later opens | up to 250ms | No unfold |
| New state since last open | about 600ms, one piece | Once; stored per run token |
| Travel hop or glide | up to 1200ms | Any tap skips. Send the request at the start, so motion never adds waiting |
| Tap wobble | 180ms | Never delays the slip |

`requestAnimationFrame` runs only while something moves. With `prefers-reduced-motion`, everything is in its final pose at once. Clear timers on close.

**Accept:** no frame callbacks at rest; skipping never causes a second request; under reduced motion the first painted frame is final; opening, closing and reopening ten times leaves one dialog and no growth in canvases.

### T8. Verify and ship
- `node --check`; the new Playwright test at 360x640, 390x844 and 1920x1080 with fresh, mid-game and everything-rallied runs; label boxes do not intersect; the existing `tests/campaign-core-cities-check.cjs` and `campaign-outer-cities-check.cjs` still pass.
- Bump `?v=` on every page that includes an edited file; keep the fixture's name ending in `-fixture.html`, which `firebase.json` already keeps off Hosting; add a `progress.md` entry with evidence.
- Look at real screenshots beside `wildlands.png`: same ink edge, same palette warmth.
- Say plainly that no physical iPhone was used, if that is so.

### T9. The brainstorm document (`design-brainstorm.md`)
**Accept:** at least 20 ideas across map, navigation and assets; each names its inspiring *principle* (with a source number from section 1), its Siegelings meaning, its cost, and its risk; ranked, with a pick and reasons for the runners-up; anything touching story is marked "needs the owner".

The asset list needs what, display size, pixel size at 3x, format, and code or art. Starting point:

| Asset | Display | Ship as |
|---|---|---|
| Ground, creases, roads, seal, pennant, foil stamp, glider | varies | Code |
| 14 landmarks | about 72x64 | Code now; optional WebP 216x192 later, under 15KB each |
| Bob marker | about 34x56 | Existing `stage.webp` |
| Paper texture | tiled | Code, 180px noise tile |
| Optional painted ground | 390x560 | WebP 1170x1680, under 200KB, no text, no landmarks |

Prompt pattern, in Siegelings' own terms (never name the five games or their studios):
> Emberfall landmark for a squire's field map: a honey-coloured stair climbing to a small basalt temple under a smoking ember peak. Cut cardstock pieces with a cream cut edge and a thin dark plum outline, hard short shadow to the lower right, light from the upper left. Roof ember red #A74327, ochre #CE8B3D, basalt #3C3333. Reads clearly at 60 pixels. Single object, transparent background, no text, no characters.

### Not in this round
Hidden tabs, player stickers, a scarred map, new server routes, Outer or Elder Knight names, changes to unlock rules.

---

## 6. What I could not verify
- TTYD player views come only from comments on one review page; no Nintendo developer interview was found.
- How Phonopolis builds its layers or what frame rate its characters use. Critics describe it; I found no technical source.
- I found no single authoritative article on world-map UX. Section 3 joins several partial sources with my own judgement.
- Nothing was tested on an iPhone. The iOS warnings come from this project's own `progress.md`.
- The layout check is arithmetic, not a rendered page.

---

## 7. Round 2 additions

Aim: C's fix list. I read the parts of B's code behind each fix, viewed four of the screenshots, fetched new sources, and **tried the fixes in a scratch copy**. No game file was changed.
- Trial result: `shots/a-round2-prototype.webp` (left to right: B's round 1 at 390x844, then the trial at 390x844, 320x568 and 375x553).
- Trial code: `a-round2-prototype.diff`. It is rough proof, not finished work. Rewrite it in the house style.

### 7.1 Fix 9: the Lumino City facts

**Settled. All four facts are true and all four are on the seed page I had already read (S3).** The slip was citing them without a source, and B then attached the wrong one.

Cite this, word for word, from [Lumino City on Steam](https://store.steampowered.com/app/205020/Lumino_City/) (the developer's own description, re-fetched this round):

> "To create the environment, a ten foot high model city was built by hand and by laser cutter, with each motor and light wired up individually, bringing the scenes to luminous life."

The same page also says: "it's handmade entirely out of paper, card, miniature lights and motors."

| Fact | Second source, also read |
|---|---|
| Ten feet, motorised | [Kill Screen](https://www.killscreen.com/juding-new-trailer-lumino-city-papercraft-game-end-all-papercraft-games/): "filmed on a fully motorized, 10-foot tall cardboard set" |
| Height | [PCGamesN](https://www.pcgamesn.com/lumino-city/lumino-city-pc-review): "a massive three metre tall model" |
| Laser cutting | [Game Developer](https://www.gamedeveloper.com/design/road-to-the-igf-state-of-play-s-i-lumino-city-i-): architect Catrina Stewart's "modelmaking techniques like laser cutting" |

**For B, `b-research.md`:** replace the SIGGRAPH link with the Steam link. Nothing needs to be dropped. The [SIGGRAPH record](https://history.siggraph.org/?p=71730) supports only that State of Play ran a hands-on session on "crafting a physical set (like Lumino City)".

**Recheck of my own notes.** I searched the saved pages again for the specific claims in 16 of the rows (R2, R6, R7, R8, R10, R12 to R15, M1 to M4, M11, S2, S3). They hold, with three corrections:
- M4's row stated a feeling the article does not state. Reworded, with the inference marked.
- The "about ten feet tall" line in 2.3 had no source. Fixed above.
- M6 (Science Friday) teaches the v-fold, but it does **not** state a rule for keeping pieces inside the page. It poses it as a question (see 7.3). Do not cite it for a rule.

### 7.2 New sources (all fetched and read, map or relevant passages)

| # | Source | What it says |
|---|---|---|
| N1 | [Apple: typography](https://developer.apple.com/design/human-interface-guidelines/typography.md) | iOS text: default 17 pt, **minimum 11 pt**. To avoid truncation, let a label use as many lines as it needs. |
| N2 | [Penn State cartography: label placement](https://courses.ems.psu.edu/geog486/node/557) | Two tests: legibility and association. Be consistent. "Stagger" labels rather than line them up. Break lines only at natural breaks. Halos and leader lines sparingly. |
| N3 | [UN / ICA names course](https://unstats.un.org/unsd/geoinfo/UNGEGN/docs/_data_ICAcourses/_HtmlModules/_Selfstudy/S16/S16_04a.html) | "Text should not obscure relevant map information". Automatic placement solves 50% to 90%; "Good legibility always requires manual processing." |
| N4 | [Mapbox: label placement](https://docs.mapbox.com/help/dive-deeper/optimize-map-label-placement/) | Collision avoidance can silently *hide* labels. So test for overlap, but never solve it by hiding a name. |
| N5 | [Game Developer: polishing a level select](https://www.gamedeveloper.com/art/polishing-a-level-select-screen-process-and-implementation) | Changing a button from grey to black on unlock was "not very rewarding, and worst of all, not a very clear message". They moved to picnic baskets: closed, opened, and glowing for current. Shape first. |
| N6 | [Game Developer: Chessarama's redesign](https://www.gamedeveloper.com/design/chessarama-redesigned-a-peek-into-our-new-interface) | Clearer status for "locked, completed, all challenges made", and **separate badges** for completing a level and completing everything in it. |
| N7 | [Geodessey devlog: level map](https://feitizogames.itch.io/geodessey/devlog/56371/designing-a-level-select-interface) | "saving high contrast only for selected or interactable elements". |
| N8 | [Super Mario Wiki: Super Mario World](https://www.mariowiki.com/Super_Mario_World) | A beaten castle is destroyed *on the map itself*. Finishing the hardest zone re-colours the whole map. Progress is a change of scene, not only an icon. |
| N9 | [Wikipedia: bleed](https://en.wikipedia.org/wiki/Bleed_(printing)) | Art must either run past the trim or stop short of it. Art that ends *at* the cut leaves "a thin area of white on the edge". |
| N10 | [Science Friday](https://www.sciencefriday.com/educational-resources/pop-up-book-engineering/), re-read | Asks: "If a pop-up extends outside the closed card, what changes could you make to the pop-up or card to keep the pop-up inside the card?" |
| N11 | [Android: saving UI state](https://developer.android.com/topic/libraries/architecture/saving-states) | "A user expects a screen's UI state to remain the same throughout a configuration change, such as rotation". Save "a minimal amount of data necessary, such as an ID, to recreate" the rest. |
| N12 | [MDN: ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver), [web.dev: canvas pixels](https://web.dev/articles/device-pixel-content-box) | An element's own size change is the signal; canvas pixels must be reset from it. |
| N13 | [WCAG: orientation](https://www.w3.org/WAI/WCAG21/Understanding/orientation.html) | Do not lock to portrait. Some users' devices are mounted. So rotation is a real case, not an edge case. |

**Not found:** a source on keeping an *in-flight animation* across rotation, or a stated paper-engineering rule for page edges. Those two pieces of guidance are my inference from N9 to N12. Blocked: Mixam on bleed (403), Adobe on bleed (404), an MIT pop-up module (404).

### 7.3 What this means for our map [Inference]

1. **Two fixed slots.** Left foot of the landmark = Knight. Right foot = Sigil. Always in front, always the same place, at all twelve realms (N2 consistency, N6 separate badges). Round 1 drew the banner *behind* the art, so twelve silhouettes hid it twelve different ways.
2. **Shape carries it, colour decorates it.** A Metal banner on grey Ironhold or a Shadow banner on violet Gloamwood cannot rely on hue. Cream edge, ink outline, gold rail and a tick do the work (N5).
3. **Names are the floor, not the remainder.** Fix text at 11px, then arrange the map around it (N1, N3).
4. **Decoration either stops short of an edge or clearly crosses it.** Never ends on it (N9).
5. **Remember places, never pixels.** Keep `from` and `to`; work out coordinates from the current layout (N11).

### 7.4 Teach B: round 2, by fix number

"Tried" means it ran in my scratch copy in Chromium.

**Fix 1. Slip picture on rotation. Tried.**
In `refit()`, where `pk !== popsKey`, call `shot(view.places[selected])` if something is selected. The canvas is then reset from its own new size.
- *Before:* after rotating 390x844 to 844x390 the canvas held 168x160 pixels in a 416x140 box. *After:* 416x140 in 416x140.
- **Test:** after rotating each way, `.cpm-shot` `width` and `height` equal client size x pixel ratio (within 1). The selected place, its status text and keyboard focus are unchanged.

**Fix 2. Route on rotation. Tried.**
In the same block, if `trip.route` exists, rebuild it with `Art.route(L, view.run.area, trip.id)` and give it to the running `travel` clip. Keep the clip's `start`, so progress `p` carries on.
- *Before:* the trail ran off the bottom of the page. *After:* it runs from the Wildlands to Tideglass. One request was sent in both cases.
- **Test:** rotate mid-trip with a slow reply, for one walked route and one glide. First and last route points match the new layout's two places; one request in total; the map closes and Bob arrives. Rotate twice in one trip as well.

**Fix 3. Make "rallied" obvious. Tried.**
- Draw a hanging swallow-tail banner **after** the landmark: centre `x - .43w`, top `y - .5w`, width `.27w`, height 1.5 x width. Layers: ink outline, cream edge, element colour, gold rail, cream tick with an ink outline.
- Raise the Sigil stamp from `y - .02w` to `y - .15w`, clear of the name. Put the rival's small pennant in the same left slot, also in front. The banner replaces it, so a realm shows two marks at most.
- **Test:** at 390x844 and 320x568 with all twelve rallied, with and without Sigils: the banner and stamp boxes do not meet any name label, and at least 95% of each banner's pixels show. In greyscale, open, rival-beaten, rallied and rallied-with-Sigil are four different pictures at a glance.

**Fix 4. Names at 11px or more. Tried.**
- `Math.max(9.5, ...)` becomes `Math.max(11, ...)`.
- On small pages (`max-width: 360px` or `max-height: 700px`): drop the colour dot, use tighter side padding (.38em), no tilt.
- Three position nudges: `light` and `undead` tall y 14 to 16; `wind` wide x 27 to 25.5.
- I tried breaking two-word names onto two lines. **Do not:** the taller labels hid the Sigil stamp and Bob.
- *Measured, all rallied:* no overlaps and nothing off the page at 390x844, 390x664, 375x553, 320x568, 360x640, 768x1024, 844x390, 667x375 and 1366x768. Round 1 also had one overlap C did not list: The Wildlands over Zephyr Reach, 6x15px at 375x553.
- **Test:** those nine sizes; computed size at least 11; no two labels meet; none leaves the sheet; all fourteen visible. The page's other small text needs the same floor: `.cpm-track` drops to 10.5px at 350px wide.

**Fix 5. Never cut the goal. Tried.**
- C saw this at 667x375. It **also happens at 844x390 and 1366x768**.
- Take the line limit off `.cpm-quest span` and let the strip grow. In landscape the slip beside it has room. In portrait the longest goal still fits two lines at 320 wide.
- The longest real goal is "Travel to Zephyr Reach and rally 2 more Wind Siegelings (0/2)."
- **Test:** put that text in at all nine sizes: `scrollHeight <= clientHeight`, and the Travel button is still fully on screen.

**Fix 6. Clean edges. Partly tried.**
- *Blue corners (tried, gone):* in `paintGround` the four torn edges each start at the page's very corner, so they cross and leave spikes. Start and stop each run one inset (`e + 2u`) in from the corner.
- *Side clouds (tried, whole):* they sit at 1.2% and 98.5% of the page, so the canvas cuts them. Use 5.5% and 94.5% on wide pages, 4.5% and 95.5% on tall.
- *Rays behind closed covers (tried in code, not watched):* skip `lamp()` until the unfold clip passes .8, then let it fade in.
- *Rays sliced at the side (not tried):* shorten each ray to the distance from its centre to the inner page edge, less 4u. Edge realms then get a slightly flattened burst that is whole, rather than a round one that is cut.
- **Test:** no painted pixel of clouds or rays touches the canvas's left, right or bottom edge column, with the goal set to each of Dawnhaven, Zephyr Reach, Emberfall, Venomfen and the Sanctuary. During the first unfold, sample beside the covers: no ray colour. Look at all four corners at 3x zoom.

**Fix 8. The Map button and PR 1432 (read the PR's diff, not run).**
PR 1432 puts `.cm-toast` at `top: 126px`, centred, up to 360 wide, for 2.8 seconds, with `pointer-events: none`. So taps still reach the Map button, but a message wider than about 200px covers it at 390 wide. Suggested merge change: while walking, start the toast below the button (about 174px plus the safe area). Check it against the party cards and the speech strip in the scratch merge. If B leaves the other PR alone, write the exact line needed into `b-build.md`.

**Fix 7** is B's document work. For the inspiration column: S1, R1 to R3 = Paper Cut Mansion; S2, R4 to R6 = Paper Mario: The Thousand-Year Door; S3, R7 to R9 = Lumino City; S4, R10 to R12 = Papetura; S5, R13 to R15 = Phonopolis. M and N codes are map or craft sources, not games.

### 7.5 Three small touches worth adding [Inference]

No new files, no added waiting, nothing new at rest.

1. **The banner unrolls.** When a realm is newly rallied, use the existing one-time change clip to drop the cloth from its gold rail, then show the tick. It is the largest reward on the map and currently has no moment of its own. Reduced motion: already hanging.
2. **The slip teaches the marks.** In the Rival, Knight, Sigil row, replace the three identical ticks with the same small pennant, banner and stamp used on the page. A player learns the marks by tapping once, so no legend is needed. Keep the words and the hidden "done" text.
3. **The chosen landmark lifts.** While selected, draw it about 6% larger with a longer shadow, as if picked up. It ties the page to the slip, costs one still frame, and must not cover its own marks or a neighbour's name.

### 7.6 What not to add
- **A legend, percentage or star count.** The marks explain themselves on the slip.
- **More badges.** Two marks per realm is the limit at 11px names.
- **Idle motion:** swaying banners, drifting clouds, glinting foil. The page at rest draws nothing, which is a real strength.
- **Hidden or shortened names, or blur,** to solve crowding.
- **A re-coloured or scarred map** after a story win (N8 is tempting). It belongs to open storyboard beats and needs the owner.
- **Extra confirm taps, a second page, sound or new art files** this round.

### 7.7 Limits of this round
- Chromium with a mocked API only. No real iPhone, and rotation was a viewport resize, not a turned device.
- The trial was measured with every realm rallied and open. Sealed and mixed pages still need B's own test.
- I did not run B's 13 checks against the trial.
- Round 2 source count: 13 new rows (one is a closer re-read). Total: 45 numbered rows.
