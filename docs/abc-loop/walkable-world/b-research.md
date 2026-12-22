# Agent B: research check, walkable world (stage 1)

I ran my own searches on A's main ideas and read the code behind A's claims. "Follow" says which side I build to.

## Web research

| Idea | Result | What I do |
|---|---|---|
| Patch three.js's Lambert material for soft ground instead of stacking meshes | **Agrees.** [three.js forum: patched materials and cache keys](https://discourse.threejs.org/t/defines-vs-customprogramcachekey/43711): a patched material needs its own cache key when variants differ. [Splat shader issue](https://discourse.threejs.org/t/issue-with-splatmap-shader/15541): patches break when three.js's inner text changes | One patched material, own cache key, compiled once off-screen first; tiles if it fails |
| Land and light change by distance | **Agrees, and adds a rule.** [Minecraft's biome guide](https://learn.microsoft.com/en-us/minecraft/creator/documents/vibrantvisuals/biomecustomization) blends *light* by where the viewer is but *water* by where the surface is, so other biomes are seen from afar; if the player stops half way, so does the blend | Light follows the camera; ground and leaves follow their own place. No timers: standing still never drifts |
| Keep fog and sun tints gentle | **New.** [Fortnite's biome lighting guide](https://dev.epicgames.com/documentation/en-us/fortnite/day-sequence-3-south-biome-in-unreal-editor-for-fortnite): "The change should be subtle" | Ground carries the region; light only leans that way |
| Rooms need one warm focus, not even light | **Agrees.** [Roblox indoor lighting tutorial](https://create.roblox.com/docs/tutorials/use-case-tutorials/lighting/enhance-indoor-environments): warm ambient first, then a few focal lights; one light per *group* of candles because point lights cost most on weak phones | Two or three real lights as today; every other glow is painted card |
| Strong glow in a dark room | **Warns.** The same search turned up a developer note that bright emissive sources in the dark hurt readability ([Chains of the Eternals](https://medium.com/@Eternals_MMORPG/lighting-chains-of-the-eternals-5454f9b5db6a), search summary only, not read in full) | Gloamwood is dusk, not night |

I did not repeat A's reading on the five games: the paper-map round covered them and nothing here depends on new facts about them.

## A's code claims, checked in the code

| Claim | Verdict |
|---|---|
| Elder cities miss `CITY_PALETTES`, `AREA_LOOK`, `WALL_PAPER` and any street grid | **True** |
| `ELEMENT_LOOK` is only used by the unused `loadRealm` | **True** |
| Shelves are solid boxes with the goods buried inside | **True** (`loadInterior`) |
| Collision and minimap read `kinds`; drawing is separate | **True**, so the ground can change freely |
| Tile ground, painted sheet and streets meet in straight lines | **True** |
| "Any furniture move must change both renderers" | **True, and worse than A says.** The 3D room also adds barrels, plants, sacks and tables that the flat room does not have, and rounds every footprint out to whole tiles. The two rooms already disagree today. I give both views one furniture list and one collision function |
| Walled cities get wall crests and banners | **New fact:** only Sanctuary and the four Elder squares have walls. Core and Outer cities (`atlasArea`) have none, so an Elder city that gets its own streets loses its walls too. `WALL_PAPER` rows for Elder matter only until then |
| Texture sizes: plaza 2048, painted ground 1920 | **True.** The painted ground holds only broad washes and faint lines, so 1024 is enough |
| `capture.cjs` misses fold lines and the Elder centre | **True**, fixed in slice 0 |

## Where I depart from A
1. **Bend the grid, not the threshold.** A's prototype moved the cut line a little and kept long straight seams. I shift the
   place where the shader *reads* the grid by up to half a tile, so whole roads wander like hand-cut strips.
2. **No sand in the Wildlands.** A suggested dropping the square sand patches or drawing them as scraps. I draw them as sheets
   of lighter meadow card, so the empty stretches get layered paper instead of orange squares.
3. **Emblems** changed after A wrote: the owner wants them drawn from the element notches. A's crest ideas are dropped.

## Open contradictions with A
None that block the build.

# Round 2 research (B's own searches)

| Concept | A's position | What I found | Verdict |
|---|---|---|---|
| Group ground detail, leave rests | Three to eleven groups a screen, never even sprinkling | Environment artists say the same: clumps guide the eye, the empty part between them matters ([80.lv](https://80.lv/articles/environment-art-tips-from-anthony-vaccaro/), [scatter notes](https://decnet-games.github.io/AI-Level-Scatter-Doc/docs/features/ai-storytelling-feel.html)) | Agrees |
| Layers by lightness, checked in grey | Lab distance targets plus a grey look | Most readability failures are failures of value; check without colour ([Game Developer](https://gamedeveloper.com/design/how-to-reduce-visual-confusion-in-your-game), [Bugnet](https://bugnet.io/blog/readable-game-art-why-clarity-beats-detail)) | Agrees |
| Marks under things | Dark foot under rocks | Decals at the base of objects and at joins are the cheap place to spend detail ([pipeline notes](https://www.strayspark.studio/blog/environment-art-pipeline-megascans-nanite)) | Agrees |
| Reduced motion | Only Gloamwood's glow may change, at once | WCAG 2.3.3 covers movement set off by the user; an instant change of state is an accepted stand-in ([W3C](https://w3.org/WAI/WCAG21/Understanding/animation-from-interactions)) | Agrees |
| Fading what hides the player | Fade the tree | Usual form is a line or capsule between camera and player with an inner and outer radius ([Godot Shaders](https://godotshaders.com/shader/camera-occlusion-dither/), [Unreal forum](https://forums.unrealengine.com/t/3d-capsule-cone-mask-in-material-solution-for-seeing-through-obstacles/90335)) | Agrees; ours is the same shape with one fade a tree |
| Texture count | A growing count is a leak | New to A: the three.js manual says some textures stay after a clean-up and are reused, so only growth that never levels off counts ([manual](https://threejs.org/manual/en/cleanup)) | New: test for levelling off, not for zero |

No contradiction with A this round. Limit of the evidence: these are practitioner articles and forum posts, not studies, apart from the W3C page.

# Round 3: my own searches and checks

| Concept | A says | What I found | Follow |
| --- | --- | --- | --- |
| What to count | Heap usage plus `backingStorageSize`, or `performance.memory`, which matched | The protocol describes `backingStorageSize` as the memory behind array buffers and external strings ([Selenium's protocol docs](https://www.selenium.dev/selenium/docs/api/dotnet/webdriver/OpenQA.Selenium.DevTools.V143.Runtime.GetHeapUsageCommandResponse.html)). `performance.memory` is rounded on purpose and refreshed only now and then ([Chromium source](https://chromium.googlesource.com/chromium/blink/+/HEAD/Source/core/timing/MemoryInfo.cpp)). Here it read 61.0 at every step | Contradicts A on `performance.memory`. The debugger's two figures are used |
| Causes of the leak | `_treeMeshes` and four smaller ones | All five are real in the code. The failed-picture fix has two halves (drop the waiters, forget the picture); either alone lets the old places go, and with neither the check fails | Agrees |
| Ground Bob can walk on | A paler sheet with a dark lip | A light floor against a darker surround is common practice ([My.Games](https://medium.com/my-games-company/top-down-shooter-level-design-how-map-design-supports-game-mechanics-6ae39fdd095d)); contrast everywhere defeats itself ([Game Developer](https://gamedeveloper.com/design/how-to-reduce-visual-confusion-in-your-game)) | Agrees: small step, Bob keeps the strongest contrast. Read from search extracts, practitioner articles only |
| Dewmoor's upright step | Cause unknown | A wheel mark laid over the road's cream edge | New |
