---
name: pixelcore
description: "Builds pixel-art scenes, games, films and seamless loops, stills, posters, UI screens and animated characters that are lit, layered and alive, on a bundled zero-dependency WebGL2 engine. Works for any subject from whatever the user brings (words alone, a photo, a painting, pixel art, a sketch, a screenshot of their own game, a clip), at any frame size. Composes everything from general primitives: depth planes; surfaces with a shape, a form and a material; computed 2D light with shadows, occlusion, reflections, gloss, haze and glow; motion operators for any painted shape. Procedural, no sprite sheets. Ships Node scripts for planning from a reference, capture, timed look rounds and recording. Use when the user asks for pixel art, retro or 16-bit visuals, a 2D game, side-scroller, platformer or top-down game, a pixel animation, walk cycle or creature, a parallax scene, 2D lighting, a pixel GIF, loop or wallpaper, or a pixel menu or HUD, even with no engine named. Not for vector, 3D or photoreal art."
license: MIT
metadata:
  version: "0.1.0"
---

# pixelcore

A method and the machinery for lit, layered, living pixel art: a WebGL2 engine with deferred 2D light
(`assets/engine/`), a plain grey starter (`assets/starter/`), Node scripts that plan, capture and check (`scripts/`),
references that teach the method (`references/`) and a gallery (`assets/gallery/`). The engine is mechanism: it ships
no subject, palette or layout. You compose every work from primitives, from the user's brief. **The brief always wins**
over anything here. Paths are relative to this skill's folder (`${CLAUDE_SKILL_DIR}`), written `$S` in commands.

## What a frame is

A frame is a **stack of planes**. Each plane holds **surfaces**. A surface is three independent choices: a **shape**
(which px), a **form** (which way each px faces, and its place on the surface) and a **material** (what it is made of,
how it answers light). **Light operators** run over the stack and read only bytes, never what a thing is. **Motion
operators** move shapes over time. The lit frame is **snapped to a palette**. Every subject, at every frame size, from
every kind of input, is a composition of these six families. Think in them: "a pitched plane in overlapping courses,
glossy, casting, behind a warped drape that reads the scene's wind" can be built; a noun has to be looked up, and the
lookup fails for the thing nobody listed.

## The six families

| family | what it is | ask of any thing | engine side | read |
|---|---|---|---|---|
| PLANE | a layer: depth band, parallax, value range, haze share, detail level | how far; does it scroll; how dark may its darks go | `layerStack`, `bakeScene` | `references/primitives.md`, `references/scenes.md` |
| SHAPE | a mask from any source, its edge broken on purpose | what is its silhouette; where is it quiet | `shapePoly`, `shapeProfile`, `shapeBlob`, `shapeEdge` | `references/surfaces.md` |
| FORM | per px: surface coordinates `u, v`, a normal, a depth offset | where would light and shade sit; which way does it turn | `formFlat`, `formPlane`, `formRound`, `formRelief`, `formRidged` | `references/surfaces.md` |
| MATERIAL | a ramp, a pattern laid in `u, v`, wear, emission, cast, light props | what unit repeats; matte, glossy, lit through, mirroring, unlit | `patternOf`, `paintSurface`, `createRecipe`, `stampSet`, `fieldOn` | `references/surfaces.md` |
| LIGHT OPERATOR | one cause in the lit frame, with its own switch and debug view | which operators touch it; which does it cause | `keyLight`, `addLight`, `bakeOcclusion`, `bakeReflection`, `areasFromEmitters`, the env | `references/light.md` |
| MOTION OPERATOR | a way a painted shape changes with time | what moves it; with what phase; does its light follow | `createPart`, `createWarp`, `createField`, `motionOf`, `life.attach` | `references/motion.md` |

`references/primitives.md` is the one file to read before any code: the model, a table that chooses primitives by a thing's
PROPERTIES, composing (one thing, many of a thing, far things), sizes that scale, and the contract for a primitive of your own.

## The laws

Each with its reason and what the frame looks like when it is broken.

1. **One art pixel = one internal pixel**, shown at whole-number scales. Resampling makes px of unequal size: it reads as a blurry upscale.
2. **No sprite sheets, no pre-drawn bitmaps.** A pasted image has its light painted in and no normals or depth: a sticker. References are measured, never used as textures.
3. **Light is computed, never painted.** Albedo is unlit mid-tone material in whole ramp steps. Painted shade is lit twice and ignores every lamp. The `light` view alone must show the picture's structure.
4. **Every surface has a shape, a form and a material.** A flat fill gives the light nothing to model: a cut-out, however good its colour.
5. **Depth is planes.** Distinct depth bands, parallax, a value range and a haze share per plane; about 70 % calm, 30 % detail, and calm is never empty. Behind the play plane light is **rigid**: a function of the px's own layer position, never of the screen, and it still looks lit. Screen-space light slides against far silhouettes and the depth collapses.
6. **Ramps and a palette that holds the colours light makes** (`mixRamps`, `litRamp`, `paletteBudget`). Without the mixed ramps the snap turns pools into rings.
7. **Clusters, not speckle.** Marks are 2 px or more; no lone px; no outlines on world art unless the user's style has them (a rim is a lit plane, never a stroke); texture follows structure. Noise blobs read as mould.
8. **Emissive accents are few, small and real lights**, each with something to land on; glow comes from bloom, never from a drawn halo.
9. **Motion in whole px, in held steps, from shared causes**, on a fixed 1/60 s tick; loops are pure functions of time and close to the byte. Sub-px motion shimmers; per-frame noise boils; private sines read as machinery.
10. **Any size, deterministic.** Sizes are fractions of the frame or go through the Scale (`S.px(n)`: n as at a 360 px short side); line weights and the smallest marks stay whole px. Seeded rng, never `Math.random`.

## From any input to a plan

One pass for words alone, a photo, a painting, pixel art, a sketch, the user's own game screenshot or a clip
(`references/translate.md`). Write one row per visible thing: `PLANE | SHAPE | FORM | MATERIAL | LIGHT | MOTION`.

1. Squint for value: 3–5 bands become planes. 2. Trace each big silhouette as a box or outline in fractions of the
frame; note what overlaps what. 3. Name each form from where its light and shade sit. 4. Name each material by its
repeating unit and its response to light. 5. Find the key (direction, in front or behind), every local source, the
air, what reflects. 6. Say what moves, by which operator. 7. Choose the frame: the smallest thing that must read sets
a pixel floor, the floor and its share of the frame set the size. 8. Write the plan and the spec.

| input | the authority for | you supply |
|---|---|---|
| words only | what is in the frame (nouns → shapes, adjectives → materials and light, verbs → motion) | everything else, decided from the subject and written down |
| photo or painting | layout, key, colour mood, forms | pixel handling; perspective re-staged as planes; gradients as ramp steps |
| pixel-art reference | pixel size, ramp count, cluster size, edges | its painted light un-baked into albedo plus operators; your own subject |
| sketch or layout | placement and proportion (a line is a boundary, never an outline) | form, material, light, motion |
| the user's own game | everything visible: grid, palette, camera, conventions | only what is new; match it before any default here |
| clip or GIF | motion: phase order, relative amplitude, what follows what | absolute speed, design |

**No reference image or image generator is required.** With words alone the spec and the plan are the target.
`refkit.mjs plan` turns a picture (a first guess, to correct) or a filled brief into `plan.json`, in fractions of the frame; `blockoutScene`
loads it as a first lit frame (the whole page to paste: `references/translate.md`, The blockout); `refkit.mjs regions` compares regions by what they are made of.

## The frame spec

Fill every line with numbers into `DECISIONS.md` before code (keep its Deliverable and Anchor lines: `round.mjs` reads them).

```
FRAME      W×H and why (the smallest thing that must read: … px, … of the short side); output scale; camera and view
INPUT      what the user brought, what each is the authority for, what is dropped as accident
PLANES     per plane: what is on it, value range, haze share, detail; which holds the darkest dark and the lightest light
SHAPES     the 6–20 masses as boxes or outlines in fractions; edge treatment; which recur (→ recipes)
FORMS      per mass: flat | plane (pitch, yaw, horizon) | round | relief, + ridged or facet
MATERIALS  per mass: ramp; repeating unit, its size as a share of the short side, its direction; response; cast
LIGHT      key (azimuth, elevation, behind?, colour); fill near / far; each lamp and what it lands on; air; reflections; contact
MOTION     per plane at least one mover: thing → operator → driver → period and amplitude; loop length
PALETTE    ramps dark → light, the mixed ramps light needs, the count (≤ 256), the accent and how rare it is
FORMAT     deliverable, length, files, budget · BANNED: what this build will not do or copy · QA: 3–8 regions, the target
```

Then audit it: **would I write this exact spec for any similar prompt?** If yes, push the silhouettes, the materials'
units, the palette and the motion toward this subject's own world. An open axis is decided from the subject's
materials, place and light, written down and said; one direction, not many.

## Start

```sh
S=<this skill's folder>                                      # absolute path
node $S/scripts/round.mjs --start --budget 45                # the clock, before anything else (min)
node $S/scripts/selftest.mjs                                 # once per machine: Node ≥ 22, Chrome, WebGL2, ffmpeg (optional)
node $S/scripts/new-project.mjs my-work --size 480x270       # ANY WxH and aspect; presets: 16:9 16:9-small 16:9-tiny 4:3 1:1 9:16 21:9
cd my-work && export PX_PORT=<the port it printed>           # free right now; use it for every script
node $S/scripts/serve.mjs --port $PX_PORT --detach           # safe to run twice
node $S/scripts/refkit.mjs plan ref/input.png --size 480x270 --out plan.json --sheet shots/plan.png   # a picture; words only: plan --template > brief.json, fill it, plan --brief brief.json --out plan.json --sheet …
```

`new-project` copies the engine, the grey starter (delete its `REPLACE ME` content) and `DECISIONS.md`. Keep the
user's brief file untouched. Read before the first frame, besides `references/primitives.md` and `references/translate.md`:

| deliverable | then read |
|---|---|
| still, poster | `references/surfaces.md`; `references/light.md` (the model, Lighting a scene from scratch, the operator sections) |
| loop, film | the still's list + `references/motion.md`; `references/formats.md` (Loop and film); `references/sound.md` (Films and loops) |
| game | the still's list + `references/motion.md`; `references/formats.md` (Game); `references/framework.md` (§5 Per-frame drawing; §10.5 A level with a working hero) |
| character, model sheet | `references/characters.md` (Start here; Reading at 1×; Views); `references/motion.md` (Cycles and states) |
| UI screen | `references/formats.md` (UI screen); `references/framework.md` (per-frame drawing: ui) |
| in the user's own style | `references/translate.md` (the user's game row; Intent or accident) first; their conventions beat every default |

Read references, not engine source, except the header comment of a module you are about to call (it lists every
option). `main.js`'s header lists the URL parameters every app honours; your own: `app.param('demo', false)`, passed
to scripts with `--params`. Every script has `--help` and exits non-zero on failure (3 = the page threw).

## Workflow

Decide, block out, light, move, then look. Never polish a frame whose big shapes or light are wrong.

1. **Clock** (`round.mjs --start`). 2. **Decompose** the input and write the **spec** and the **plan**
(`plan-check` clean). 3. **Blockout**: the plan as a lit frame; masses, value order and key match at 1×.
4. **Test strip**: one shape through form, material, each light operator and one motion operator at the final frame
size, read in the `albedo`, `normal`, `light` and `occlusion` views (`references/primitives.md`, The test strip).
Fix here; every later surface inherits it. 5. **Forms and materials**, biggest region first. 6. **Light, one
operator at a time**: key → fill → lamps → cast and contact → air → reflections → bloom → snap. 7. **Motion**: at
least one mover per plane, one wind. 8. **Look rounds** with `regions` until `CAPTURE NOW`. 9. **Capture once,
check, write honest notes**: what was made, the numbers that matter, what falls short and what was not verified.

```sh
node $S/scripts/round.mjs                                    # after every 2–3 changes, from the first lit frame on
node $S/scripts/round.mjs --note "…" "…" "…"                 # the 3 biggest differences, biggest first, under the round just run
node $S/scripts/round.mjs --plan plan.json                   # the same round with one row per named region and rounds/rNN/regions.png (found by itself beside the page)
node $S/scripts/round.mjs --complete                         # once: every element of the brief at its place, lit; a game plays
node $S/scripts/round.mjs --done plain "why"                 # a lever is spent: its measured gap closed or moved (--na: n/a)
```

`round.mjs` (1 s) sheets final, albedo and light with 4× crops, measures value structure, light per plane,
repetition, whether each large mass and the key move, each figure per state, and ends with ONE block `== NEXT
(verdict) ==`: LOOK, DO, LEVER, TIME. Read it whole and do it. Verdicts: `NOT DONE`, then `CAPTURE NOW` (80 %, earlier
for a long capture; time one with `record.mjs … --dry-estimate`) or `OVER BUDGET`. Fix the first difference; one your
notes keep naming is the biggest left. Never wait for the clock: a time box is a budget to spend, not a time to beat.
Stop a region after three passes that do not move it: the fault is upstream (its form, its plane's values, the key).
The budget is the user's; else 45 min for a still or UI screen, 90 for a loop, film or small game (say so).

| milestone | share | 30 min | 45 min | 90 min |
|---|---|---|---|---|
| read, decompose, spec, plan | ≤ 15 % | 5 | 7 | 13 |
| first working version (blockout lit, test strip proven; a game plays) | by 35–45 % | 11–13 | 16–20 | 32–40 |
| look rounds by region (`round.mjs` every 3–8 min) | until 80 % | to 24 | to 36 | to 72 |
| capture, checks, notes | last 20 % | 24–30 | 36–45 | 72–90 |

## Pick an anchor

Optional. With the user's picture, `round.mjs --anchor ref/theirs.png` sets subject, layout and key, and style is
judged against the closest engine render (`--style <name>`). With words alone the spec is the target, and a gallery
frame may serve as a STYLE anchor for the one property the work needs most; take the property, never the subject.

| the frame needs most | `--anchor` |
|---|---|
| many planes read through haze; big masses under a key | `daylight-fog-layers` |
| pools of local light on large surfaces, with no rings | `warm-interior-lamplight` |
| form held inside deep shade; one pool in darkness | `dark-cave-single-warm-light` |
| one emitter lighting its surroundings in cool air | `cave-haze-hanging-lantern` |
| many small emitters, each a real light | `cave-village-warm-windows` |
| a tall frame; a column of light | `vertical-shaft-light-column` |
| one large lit figure; a strong emitter low in the frame | `arena-creature-emitter` (detail: `creature-closeup`) |
| a figure or model sheet on a plain ground | `creature-closeup` with `--key sheet` |
| UI over a scene | `ui-menu-over-scene` |

A mood far from the anchor's: add a key anchor (`--key bright-day`, `day-interior`, `night-snow`, `night-wet`,
`dusk-lights`, `ui-grid`, `sheet`) and judge structure, modelling and light handling, never key or saturation.

## Quality levers

What separates a lit, material frame from a flat one; each round's differences map to one (`references/style.md` §16, Common misses).

1. **Judge material, not only tone.** A region can pass every whole-frame number and still be the wrong stuff. At 4×, without knowing the brief, say what each large surface is made of; `refkit.mjs regions` measures mark size, mark direction and shade share per region and names the primitive that moves each.
2. **Nothing is stamped twice**: never rows of one shape. Anything that recurs is a recipe drawn with a new variation per instance (`stampSet`, `objectSpread`), silhouette first; a field that recedes is `fieldOn` (surface spacing, size bands, far to near).
3. **A pitched plane is drawn tilted**: `formPlane` with the face's pitch and yaw, the pattern laid in its `u, v`; two faces of a fold are two surfaces. Face-on, sloping courses read as upright boards.
4. **A reflective surface shows what is above it**: `reflect` + a reflection of each plane in that plane (`bakeReflection`) + low `receive` + `gloss`. Without them a liquid is a painted band and a lamp over it turns muddy.
5. **Things touch**: `bakeOcclusion` after painting. **Light has causes**: `keyLight` sets the fields that must agree; emitters spill (`areasFromEmitters`); the rim is a lit plane (`rim: { plane: true }`); a big mass under a low key is `occ: OCC_CAST`; back walls and fronts are `occ 0`.
6. **Far is fewer, larger marks**: pass the plane's `detail`; patterns, facets and wear drop out under 3 px by themselves.
7. **Painters named after things are presets and worked examples** (`cliffFace`, `buildRoof`, `heapFloor`, `createRoom`), not the way to draw that subject: when one reads wrong, compose the thing from the primitives.
8. **Figures are a body plan chosen by the body's properties, at size, acting**: `references/characters.md` (Start here; bystanders act (§6.4)); things that carry figures: `references/life.md` (painted bodies and rides §2.1).

## Which reference to read

| question | read | kit |
|---|---|---|
| what is a frame made of; which primitive; a thing with no helper; sizes at another frame | `references/primitives.md` | `setFrame`, `scaleOf` |
| the user gave words, a photo, pixel art, a sketch, their game, a clip; plan, blockout, region checks; when to stop | `references/translate.md` | `refkit.mjs plan / regions / objects`, `blockoutScene` |
| shape, form, surface coordinates, materials, patterns, recipes, fields; a surface reads wrong at 4× | `references/surfaces.md` | `shape*`, `form*`, `paintSurface`, `stampSet`, `fieldOn` |
| light: any operator, its fields, its view, its failure; materials under light, reflection, occlusion | `references/light.md` | `keyLight`, `bakeReflection`, `bakeOcclusion`, env |
| animate any shape: split, operators, fields, follow-through, timing from a clip, cycles, states | `references/motion.md` | `createPart`, `createWarp`, `createField`, `motionOf` |
| planes in depth, the baker, parallax, placement; worked build blocks | `references/scenes.md` | `layerStack`, `bakeScene` |
| ready-made living things: sway, hang, flee, weather, liquid surfaces, movers on far planes | `references/life.md` | `createLife` and its kits |
| bodies and rigs, gaits, cloth, views, model sheets, figures read at 1× | `references/characters.md` | `createBiped`, `createPlan`, `createHero` |
| the look's rules with reasons; what usually goes wrong and the fix | `references/style.md` | — |
| time plan, look rounds, levers, a critic | `references/process.md` | `round.mjs` |
| format and size; game, loop, film, UI; recording | `references/formats.md` | `shot.mjs`, `record.mjs` |
| API by module, the page contract, input, extending, debugging a hang | `references/framework.md` | `window.__px`, `node-run.mjs` |
| what can be measured, per operator and per region | `references/checks.md` | `look.mjs`, `rigid.mjs` |
| measuring or generating references; anchors; sound | `references/references.md`, `references/gallery.md`, `references/sound.md` | `refkit.mjs` |

## Check the frame

Look first, at the size it ships and at 4×; numbers last. Each line names what shows it.

- **Planes**: `--view depth` shows distinct bands; value order holds when squinting; `rigid.mjs index.html` passes on anything that scrolls.
- **Shapes**: no ruled or repeated silhouette (`refkit.mjs objects`, the round's repetition row); calm areas exist and are not empty.
- **Forms**: `--view normal` reads without colour; every large mass shows a lit side and a shade side under the key alone.
- **Materials**: `--view albedo` is flat mid-tone with no painted light; each region at 4× reads as its material (`regions --sheet`); `--view material` shows the responses.
- **Light**: `--view light` shows the structure by itself; `shadow`, `occlusion`, `haze`, `bloom` each show their operator; no rings (`prelut` against `final`); every emitter lights something.
- **Motion**: every plane has a mover; `record.mjs … --check` reports no seam and no boil; whole px; a loop is byte-identical at t = 0 and t = T.
- **Frame**: 0 console and GL errors; whole-number output scale; the same seed and time give the same bytes; captured at its own size.

```sh
node $S/scripts/shot.mjs index.html --out shots/v.png --view final,albedo,normal,light,occlusion,material   # one operator per view
node $S/scripts/record.mjs index.html --out shots/chk.mp4 --seconds 6 --check    # seam and boil verdict, no video kept
node $S/scripts/record.mjs index.html --out out/loop.mp4 --seconds 6 --gif --twice --motion   # once, at CAPTURE NOW
node $S/scripts/look.mjs shots/rounds/r09/final.png --ref ref/input.png          # style metrics (`references/checks.md`)
```

**Checks are a floor.** A frame can pass every band and still be wrong; one that matches its target and fails a band
shows the band is wrong for this subject: explain the gap.

## Gotchas

- Depth z ≥ 0.97 is unlit sky. `env.frame` flattens everything nearer than its z to one ink: use an `unlit` material instead.
- Inside a bake the nearer paint wins whatever the order; `fieldOn` paints OVER what is there (lay it first). A brush's material is sticky: `paintSurface` resets it, your own `pb.brush({ mat })` does not.
- A scene module that builds kits at top level calls `setFrame(w, h)` first; a number you pass is px of YOUR frame.
- 32 material rows and 256 palette colours per page: past either the page throws when it loads (`plan-check` warns). A colour in a brief is a number or `"#rrggbb"` text; in `plan.json` it is a NUMBER; a light's `color` is linear rgb (`hexToLinear(0x…)`). In a plan `cast: 'slab'` is for ground seen in section only: a slab's face is in its own shadow.
- Painted parts and warps change layer px: call `.remove()` on each before a world is rebuilt (a seek, a scene switch).
- fx drawn with `lit: true` vanish in the dark; a mark that must read takes `lit: false`.
- Without `--hud` a shot, recording or round has no UI. A page that hangs: `node $S/scripts/node-run.mjs main.js`.
- Not verified is not done: say in the notes which checks you ran and which you did not.
