# Translate: from any input to planes, shapes, forms, materials, light and motion

**Read this when:** you start any work, whatever the user brought (words only, a photo, a painting, pixel art, a rough
sketch, a screenshot of their own game, a clip, or only a subject); the reference has perspective, gradients or
detail the engine does not draw as such; a render matches its reference in tone and still reads as the wrong thing;
you cannot tell when to stop comparing.

**Contents:** [1 One method](#1-one-method) · [2 What each input is the authority for](#2-what-each-input-is-the-authority-for) ·
[3 The decomposition pass](#3-the-decomposition-pass) · [4 Choosing the frame](#4-choosing-the-frame) ·
[5 Perspective becomes planes](#5-perspective-becomes-planes) · [6 Intent or accident](#6-intent-or-accident) ·
[7 The plan](#7-the-plan) · [8 The blockout](#8-the-blockout) · [9 Compare by region and by material](#9-compare-by-region-and-by-material) ·
[10 Decision points](#10-decision-points) · [11 When to stop](#11-when-to-stop) ·
[12 Three decompositions](#12-three-decompositions)

Commands assume `S=<skill folder>`. Tools: `scripts/refkit.mjs` (`plan`, `plan-check`, `regions`, `objects`,
`figure`, and the measuring commands), `assets/engine/world/blockout.js`. The six families a plan is written in are in
`references/primitives.md`.

## 1. One method

Every input goes through the same pass and comes out as the same thing: a **plan**, written in fractions of the frame,
that names planes, the shapes on each, the form and material of each shape, the light, and what moves. The plan
loads as a **blockout** (the composition at the right size in flat masses with simple forms and the lights placed),
which you then refine shape by shape with the surface primitives, compare **region by region**, and finish in look
rounds.

```
input ──▶ decomposition pass (§3) ──▶ plan.json (§7) ──▶ blockout (§8) ──▶ refine by region (§9) ──▶ look rounds
(any)      rows of primitives          validated          first lit frame    material, not only tone    process.md
```

The reason for one method: a builder who works straight from an image copies its surface (tones, a silhouette or
two) and loses its structure (which planes, which forms, where the light is); a builder who works straight from words
defaults to what the gallery shows. Writing rows of primitives first forces every thing in the frame to have a
plane, a form, a material and a light before any of it is painted.

**No reference image is ever required.** With words alone, the plan and the frame spec are the target, and every
check that would compare with a picture compares with the plan instead.

## 2. What each input is the authority for

| input | the authority for | you supply | traps |
|---|---|---|---|
| words only | what is in the frame: nouns become shapes, adjectives become materials and light, verbs become motion | everything else, decided from the subject's own materials, place and light, and written down | defaulting to subjects, palettes or layouts the gallery happens to show |
| a photo or a painting | layout, the key's direction and colour, colour mood, the forms of the masses | pixel handling; perspective re-staged as planes (§5); gradients as ramp steps; detail as marks of 2 px or more | tracing it; using it as a texture; keeping its lens accidents (§6) |
| a pixel-art reference | pixel size, ramp count, cluster size, edge handling, how much is outline | un-baking its painted light into albedo plus operators; your own subject | copying its sprites; mixing its grid with yours |
| a sketch or a layout | placement and proportion | form, material, light, motion; a drawn line is a shape boundary, never an outline to render | rendering the lines; reading hatching as texture |
| a screenshot of the user's own game | everything visible: grid, palette, plane count, camera, conventions, UI metrics | only what is new; match it before any default of this skill | "improving" their look; changing their frame size |
| a clip or a GIF | motion: phase order, relative amplitude, what follows what (`references/motion.md`, Timing from observation) | absolute speed, design | copying frames |
| a picture from an image generator | as a photo or painting (or as pixel art, if it is on a true grid) | the same | trusting its "pixels": most are not on a grid (`refkit grid` says) |
| several inputs that disagree | each for the property it was given for; the user's own words over all of them | a line in the spec saying which input wins for what | averaging them |

Precedence, said once: the user's explicit words > the user's own game or style > the reference picture > this
skill's laws > any example or gallery frame > metrics.

With an image generator you may make a target picture when the brief is words only (`references/references.md`, With
an image or video generator); it then enters this table as a painting. Without one, do not look for a substitute:
the plan is the target.

## 3. The decomposition pass

One pass, the same for every input. Write ONE ROW PER VISIBLE THING:

`PLANE | SHAPE | FORM | MATERIAL | LIGHT it takes or gives | MOTION`

1. **Squint for value.** Three to five value bands become the planes. Note each band's darkest and lightest tone
   (0–100) and which band holds the frame's darkest dark and lightest light. Measured: `refkit stats <img>`.
2. **Trace each big silhouette as a box or a short outline, in fractions of the frame.** Six to twenty masses. Note
   what overlaps what: that is the depth order, and it is the only depth a flat picture gives you for free.
3. **Name each mass's form from where its light and shade sit.** One tone across it: face-on. A tone that changes
   steadily across it, or edges that converge, or marks that get closer together: a tilted plane (which way does it
   face? where would its lines meet?). A lit side, a body and a shade side with a soft turn: round. Irregular
   patches of light and shade: relief. Repeating lit and shaded stripes: ridged.
4. **Name each material by its repeating unit and its response.** What unit repeats, how large is it against the
   frame, which way does it run? Does the surface show highlights in the light's colour (gloss), show what is across
   from it (reflection), glow from behind (translucent), glow by itself (emissive), or none (matte)?
5. **Find the light.** The key's direction from the shadows and the lit sides (is it in front of the scene or behind
   it?); its colour from a lit neutral; the shade's depth near and far; every local source and what it lands on; what
   the air does (haze by depth, beams); what reflects, about which line.
6. **Say what would move, and by which operator** (`references/motion.md`): what gives to air, what flows, what
   turns, what cycles, what flickers. A still input says nothing about motion: decide it from what each thing is
   made of and how it is held.
7. **Choose the frame** (§4).
8. **Write the plan** (§7) and the frame spec (SKILL.md, The frame spec).

From words only, steps 1–5 are decisions, not readings: make them the same way, in the same order, and write each
down with its reason. `refkit plan --template` prints the eleven questions to answer.

**Rule: the row is about properties, not names.** "Far ridge, relief, clumps at a fiftieth of the short side, matte,
takes haze, still" can be built at any size. "Mountains" cannot be built at all until someone turns it into that row.

## 4. Choosing the frame

The internal size is a design decision made per work; pixel art cannot be cropped closer or resampled afterwards.

1. **Take the aspect from the deliverable** (the user's screen, the platform, the reference's own shape). Any aspect
   works, portrait and square included.
2. **Find the smallest thing that must read** and its pixel floor: a pattern cell, a ridge or a facet 3 px; a part of
   a recurring object 3 px; a joint or an eye 1 px; a line of text its font's height; a figure that must act about 14
   px, a game's hero about 24 (`FIGURE_MIN_H`).
3. **Shorter side ≥ floor ÷ the share of the frame that thing takes.** A thing that must show a 3 px cell and spans a
   fiftieth of the short side needs 150 px or more.
4. **Then take the smallest size that satisfies it** and still shows at a whole-number scale on the target (a 1080 px
   output: 180, 216, 270, 360 or 540 high). Fewer px is more style and less work per frame; more px is more detail to
   keep consistent. The user's own game, or a pixel reference with a clear grid (`refkit grid <img>` prints its
   native size), decides this outright.

`node $S/scripts/new-project.mjs <dir> --size WxH`. Everything after this is written as fractions of the frame or
through the Scale (`references/primitives.md`, Sizes that scale), so a later change of size is one number, with the
floors re-checked.

## 5. Perspective becomes planes

The engine has no perspective camera. A reference drawn in perspective is re-staged, and three devices carry the
depth:

| in the reference | becomes | primitive |
|---|---|---|
| things farther away are smaller, paler, bluer, less detailed | planes, each with a size class, a value range, a haze share and a detail level | `layerStack`, `plane.detail`, `stack.tone` |
| a ground, a floor, a ceiling or a liquid running to a horizon | one surface whose rows converge | `formPlane({ horizon })`; things on it by `fieldOn` or `scatterSurface` (they shrink by `k`) |
| a wall running into the depth | one surface whose columns converge | `formPlane({ vanish: [x, y] })` |
| the top and side of a box seen from above | two more surfaces with oblique axes | `formPlane({ axes, normal })` |
| a room seen down its length | five surfaces meeting at one point | `createRoom`, `room.form(surf)` |
| a camera that moves into the scene | not available: parallax trucks and cranes only | `createPathCamera`; a cut for a change of distance |

Decide the eye line first (the horizon's y as a fraction of the frame): every converging surface shares it. A
top-down or three-quarter view is the same method with the ground as the face-on plane and upright things as pitched
or oblique surfaces; nothing in the engine assumes a side view.

## 6. Intent or accident

Before copying a property of an input, decide whether its maker meant it.

| in the input | usually | do |
|---|---|---|
| blur, grain, compression blocks, lens distortion, vignette | accident of the medium | drop |
| a watermark, a caption, an app's own chrome, a cursor | not part of the picture | drop (list them in the spec's BANNED line) |
| blown highlights, crushed blacks | accident of exposure | restore the range: the palette needs both ends |
| one hue over everything | sometimes the mood, sometimes the camera | ask the brief's adjectives; if they do not ask for it, keep the materials' own colours and put the hue in the light |
| an exact repeat of an object | in pixel art often a tile, in a photo a real duplicate | in a game's tile set keep it; anywhere else vary it (`references/surfaces.md`, Recipes) |
| outlines | a style choice in pixel art and sketches | keep only if the user's style has them; a sketch's lines are boundaries |
| painted shadows and highlights | how a still shows light | move them out of the albedo into the key, the fill and the lamps |

List what you drop in the frame spec, so a later round does not "fix" the render toward it.

## 7. The plan

A plan is plain JSON: places and boxes are fractions of the scene box, lengths (`cell`, `period`, `amp`, `radius`)
are fractions of the frame's shorter side, angles are degrees. One plan builds at any size.

```sh
node $S/scripts/refkit.mjs plan ref/input.png --size 480x270 --out plan.json --sheet shots/plan.png   # from any picture
node $S/scripts/refkit.mjs plan --template --size 270x480 > brief.json                                # from words: fill it in
node $S/scripts/refkit.mjs plan --brief brief.json --out plan.json --sheet shots/plan.png
node $S/scripts/refkit.mjs plan-check plan.json                                                       # missing: / invalid: / contradiction:
```

- **From a picture, the plan is a first pass of guesses** to read and correct, never a result. It reads planes by
  value, hue and height, shapes as regions of like colour with their traced outlines, forms from edge direction and
  shading, lamps from hot blobs that have a glow round them, the key from the lit sides of the masses, and mirror
  lines (level or upright) where the far half of a band repeats the near half. Known weaknesses: it has been tried
  on drawn pictures, not on photographs; depth in an interior is a guess from size, calm and enclosure; small lamps
  are missed; a reflection that is broken or dim is not found; a material's pattern is read from mark size alone.
  Open the `--sheet` (the picture, the plan drawn over it, the blockout) and fix every row against §3 before going on.
- **From words, the plan is your answers with every default made explicit.** A brief entry is loose (`form: 'plane'`,
  `pattern: 'courses'`, `tone: "#9ec4e0"`, `moves: 'warp'`, `reflect: 0.5`); the plan it becomes is exact. The
  template's `_fields` block lists what every entry may hold (a shape, a form, a pattern, a lamp, a mirror, a motion
  row, a region). **A colour in a brief is a number or `"#rrggbb"` text** (JSON has no `0x…`); the plan it becomes
  holds numbers only, and a colour written straight into `plan.json` must be one (`0x9ec4e0` is `10405088`). Text
  that is no colour leaves the shape without a ramp, and `plan-check` says `missing: … material.ramp`.
- **What a shape casts** when the brief does not say: a mass on the play plane or in front of it is a form caster
  (`cast: 'form'`: lit by its own form, a short shadow); a surface that runs to a `horizon` (a ground, a floor, a
  liquid) casts nothing, so shadows land on it; a light source and an opening never block light. Ask for
  `cast: 'slab'` only for ground or a ledge seen in SECTION: a slab's face sits in its own shadow under its lit top,
  which is right for the earth under a platform and turns anything seen from its front dark.
- **A pattern's `cell` is one number:** the unit's short side as a share of the frame's shorter side (a board's
  width, a course's height); the kind keeps its own proportions.
- A picture's plan is marked `tones: 'seen'` (its haze and light are already in its tones, so it loads with no depth
  fog). When you replace a shape's material with its own local colour, pull it to its plane with `stack.tone()` or set
  `tones: 'local'`.

```js
// translate: a brief (only an example: words only, "a glazed pump hall on a terraced slope at midday")
const BRIEF = { size: SIZE, scene: [1, 1], planes: ['mid', 'far'], backdrop: true,     // two planes behind the play plane, and a sky
  shapes: [
    { id: 'sky', plane: 'sky', box: [0, 0, 1, 0.6], tone: 0x9ec4e0, form: 'flat' },
    { id: 'ridge', plane: 'far', outline: [[0, 0.5], [0.3, 0.36], [0.62, 0.44], [1, 0.34], [1, 0.62], [0, 0.62]], tone: 0x7c8ea0, form: 'relief' },   // far: two or three values, no joints
    { id: 'slope', plane: 'mid', box: [0, 0.55, 1, 0.45], tone: 0x6c8a4c, form: { kind: 'plane', pitch: 55, ridged: { along: 'u', period: 0.06, profile: 'step' } } },
    { id: 'hall', plane: 'play', box: [0.3, 0.42, 0.4, 0.36], tone: 0xb8d4d0, form: 'flat', pattern: { kind: 'panels', cell: 0.06 }, transl: 0.5, reflect: 0.3 },
    { id: 'cap', plane: 'play', outline: [[0.28, 0.42], [0.5, 0.3], [0.72, 0.42]], tone: 0xc8e0dc, form: { kind: 'plane', pitch: 40 }, pattern: { kind: 'panels', cell: 0.06 } },
    { id: 'tank', plane: 'play', box: [0.76, 0.56, 0.12, 0.22], tone: 0x8c6a48, form: { kind: 'round', of: 'cylinder' }, pattern: 'boards' },
    { id: 'ground', plane: 'play', box: [0, 0.78, 1, 0.22], tone: 0x5a4a38, form: { kind: 'plane', pitch: 60, horizon: 0.5 }, pattern: 'courses' },
    { id: 'vine', plane: 'fore', box: [0, 0, 0.14, 0.7], tone: 0x1c2a1c, form: 'flat', unlit: true, moves: 'warp' },
  ],
  light: { key: { azimuth: 70, elevation: 55, color: 0xfff4dc, intensity: 1.2 }, fill: { near: 0.25, far: 0.4 }, haze: { color: 0xb8cce0, from: 0.15, to: 0.6 } },
  regions: [{ name: 'hall', box: [0.3, 0.42, 0.4, 0.36], shape: 'hall' }, { name: 'slope', box: [0.1, 0.56, 0.8, 0.2], shape: 'slope' }] };
const plan = planFromBrief(BRIEF, { size: SIZE });                 // what `refkit plan --brief` does (scripts/lib/plan.mjs)
const problems = validatePlan(plan);                               // what `refkit plan-check` prints; [] = it loads
```

The plan's fields (plan format 1: `version: 1` in the file): `size`, `scene`, `seed`, `tones`,
`palette { colors, ramps }` (at most 256 colours in all: past that a page fails when it loads), `planes [{ name, depth, parallax?, haze?, value: [lo, hi] }]` (depth 0 =
the play plane, up to 1 behind it, below 0 in front; `sky` is the open backdrop), `shapes [{ id, plane, shape, form?,
material?, role?, group? }]`, `light { key, fill, haze, lamps, mirrors }`, `motion [{ shape, op, field?, amp?,
period? }]` (`op`: move, turn, warp, flow, cycle, flicker), `regions [{ name, box, shape? }]`. A shape's `shape`,
`form` and `material` are exactly what `shapeOf`, `formOf` and `materialOf` take. `group` marks shapes that are
instances of one kind of object: the checks look for twins inside a group. `key.azimuth` is the screen angle the
light comes FROM (0 = from the right, 90 = from above, 180 = from the left); `elevation` 0 grazes the picture plane
(long shadows, strong modelling), 90 is straight at the fronts (flat); `behind: true` puts it behind the scene. These
are the angles `keyLight` takes.

## 8. The blockout

```js
// translate: the blockout
const B = blockoutScene(plan, { view: SIZE, paint });              // both from './engine/pixelcore.js' (or './engine/world/blockout.js')
const baked = bakeScene({ layers: B.stack.layers, stages: B.stages, view: SIZE, size: B.size, seed: B.seed });
const env = B.stack.apply({ ...B.env });                           // fog per plane + the plan's key, fill and sky; add your palette
// frame: for (const l of B.lamps) r.addLight({ x: l.x, y: l.y, radius: l.radius, color: hexToLinear(l.color), kind: 'point' });
// B.mirrors, B.motion and B.regions come back in px: the reflections to bake, the operators to attach, the boxes to compare
```

`paint` is `{ shapeOf, formOf, materialOf, paintSurface }` from `./engine/pixelcore.js`; without it every shape is a
flat fill in its body tone with one normal per form kind, which is the better first look at masses and light
(`refkit plan … --blockout out.png` renders that in Node with no browser, and so does the `--sheet`; `--forms` paints
through the primitives instead, patterns included). `B.warnings` lists what did not load as planned. A lamp's
`color` comes back as `0xRRGGBB`: a light takes LINEAR rgb, so pass it through `hexToLinear` (a plain number is
ignored and the light comes out white).

The whole page, as the first working version of any project (it replaces the starter's `main.js`; `plan.json` lies
beside it, and the same file is what `refkit regions` reads):

```js
// main.js: the plan as a first lit frame
import plan from './plan.json' with { type: 'json' };
import { createApp, setFrame, bakeScene, blockoutScene, buildPalette, registerPalette, hexToLinear,
  shapeOf, formOf, materialOf, paintSurface } from './engine/pixelcore.js';

const [W, H] = plan.size;
setFrame(W, H);                                                     // every default length follows the plan's frame
const B = blockoutScene(plan, { view: [W, H], paint: { shapeOf, formOf, materialOf, paintSurface } });
registerPalette('plan', buildPalette({ colors: plan.palette.colors }));   // later: + the mixed ramps the light needs
const ENV = B.stack.apply({ ...B.env, palette: 'plan' });           // key, fill and sky of the plan + one haze step per plane
const scene = (app) => ({
  camera: { x: 0, y: 0 },
  enter: () => {
    const baked = bakeScene({ layers: B.stack.layers, stages: B.stages, view: [W, H], size: B.size, seed: B.seed });
    app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('plan'); app.setLayers(baked);
  },
  render: (r) => { for (const l of B.lamps) r.addLight({ x: l.x, y: l.y, radius: l.radius, color: hexToLinear(l.color), kind: 'point' }); },
  inspect: () => ({ warnings: B.warnings, lamps: B.lamps.length, motion: B.motion.length, regions: B.regions.length }),
});
(await createApp({ canvas: document.getElementById('view'), width: W, height: H, rendererOptions: { depth: B.stack.depth },
  scenes: { main: scene }, initial: 'main' })).start();
```

`node $S/scripts/node-run.mjs main.js --ticks 30 --state` bakes and steps it with no browser (the bake time per stage,
the warnings); `shot.mjs index.html --out shots/first.png --view final,albedo,normal,light` is the first look
(`build-single.mjs` carries the JSON plan into the one file). Its palette holds the plan's own colours only, so the
snap may pull a hazed or lamp-lit tone to another ramp's colour: add the mixed ramps (`mixRamps`, `litRamp`) as soon
as the masses are right. From
here on the plan stays the map and this file becomes the scene: each `B.stages` entry is replaced by a bake stage of
your own, each `B.motion` row by an operator, each `B.mirrors` row by a reflection.

What the blockout must show before anything is refined, at 1× beside the input: the same big masses in the same
places; the same value order of the planes; the key on the same side; every lamp landing on something. What it will
not show: materials, edges, variation, motion. **Never polish a blockout whose masses or light are wrong:** every
later hour inherits the error.

Then replace the blockout's shapes one at a time with real surfaces (`references/surfaces.md`), biggest region first,
and attach the operators its `motion` rows name (`references/motion.md`). Keep the plan file true to what you build:
it is what the region checks read.

## 9. Compare by region and by material

**Rule: judge material, not only tone.** Whole-frame numbers (dark share, value percentiles, edge density, layout
distance) pass while a surface reads as the wrong stuff. Each named region is compared for what it is MADE OF.

```sh
node $S/scripts/refkit.mjs regions shots/now.png ref/input.png --plan plan.json --sheet shots/regions.png
node $S/scripts/refkit.mjs regions shots/now.png --plan plan.json              # no reference: against the plan itself
node $S/scripts/refkit.mjs objects shots/now.png                               # areas that repeat px for px
node $S/scripts/refkit.mjs figure shots/state.png --box x,y,w,h --state run    # a figure against what is behind it, part by part
```

Per region `regions` reads, on both pictures at the same scale: edge direction (0 level … 90 upright), mark size (in
units: px as at a 360 px short side), the share in shade, hairline share, edge density, lightness and hue. It prints
the worst number per region and a hint that names a PRIMITIVE:

| worst number | it means | the primitive that moves it |
|---|---|---|
| `edgeDir` | the marks run the wrong way (off by more than about 25°), or every way | the form's `pitch`, `yaw` or `roll`; a pattern with one direction laid in `u, v` |
| `markSize` | the repeating unit is the wrong size (off by more than about 1.6×) | the pattern's `cell`; the form's `du, dv` (a face drawn face-on shows its cell too large) |
| `shadeShare` | too much or too little of it lies in shade | the round form's `cut`; `massRecipe({ shade })`; the key's azimuth |
| `hairShare` | 1 px lines where the reference has masses, or the reverse | `detail`; a `keep` on marked darks; drop outlines |
| `edgeDensity` | busier or calmer than the reference | pattern `vary`, `wear`, the plane's `detail`; a second pattern scale |
| `L`, `hue` | tone or colour off | `body`; the ramp; `stack.tone` for the plane; the key's colour |

The `--sheet` puts each region at 4× beside the reference's, worst first. Open it: a number says where to look, the
crop says what is wrong. With no reference, `regions` compares each region with the plan's own tone and pattern
cell, and the 4× crop is judged by one question: **without knowing the brief, what is this surface made of?**

`regions` also lists whole shapes of one `group` that came out as twins (**nothing is stamped twice**:
`references/surfaces.md`, Recipes), and `objects` finds stamped areas with no plan at all.

A look round does this by itself once it knows the plan: `round.mjs --plan plan.json` (remembered for later rounds;
`plan.json` beside the page is found without the flag, `--plan none` forgets it; `--view x,y,w,h` says which part of
a wide scene the frame shows). It then prints one row per named region, the twins of each `group` and an `objects %`
row beside its whole-frame rows (value structure, layout, far band, repetition, motion by area), and writes each
region enlarged to `shots/rounds/rNN/regions.png`. Open that sheet every round and name its worst region in the
round's notes. `refkit regions` is the same comparison by hand, for one picture.

## 10. Decision points

| decide | when | how | why it matters |
|---|---|---|---|
| what the input is the authority for | before the pass | §2 | the commonest failure is taking pixel handling from a photo or subject from a style frame |
| the frame size | step 7 of the pass | §4 | it cannot be changed cheaply later, and it sets what detail is possible at all |
| how many planes | step 1 | value bands; 3–5 behind, 1–2 in front | too few: no depth; too many: none reads |
| surface or mark | per thing | will it be 3 px or more at this frame and plane? yes: a surface with a form; no: a mark in its parent's pattern, or nothing | sub-floor things turn to noise and cost bake time |
| where the key is, and whether it is behind | step 5 | shadows and lit sides; with words, from the time and place the brief gives | every form is modelled by it; changing it late re-opens every region |
| what must move | step 6 | every plane gets at least one thing that moves in its own px; the focal thing moves most | a still plane reads as a backdrop |
| the target of the look rounds | after the blockout | the user's picture when there is one (it sets subject, layout and key); else the plan and the spec | rounds against a picture of another subject pull the work toward that subject |
| a style anchor | optional | pick a gallery frame for ONE property you need most (`references/gallery.md`), never for its subject | an anchor's subject leaks into a build that stares at it |

## 11. When to stop

- **Stop the pass** when the plan validates, every visible thing has a row with all six columns, and the blockout
  matches the input in masses, value order and key at 1×. Budget: about a tenth of the time. A plan refined past that
  is a painting made the slow way.
- **Stop refining a region** when its worst number is inside its margin AND its 4× crop reads as its material to
  someone who does not know the brief. At most three passes on one region in a row; if it has not moved, the fault is
  upstream (its form, its plane's value range, the key), not in the pattern's options.
- **Stop the look rounds** when `round.mjs` says `CAPTURE NOW` (80 % of the budget, earlier for a long capture). A
  time box is a budget to spend, not a time to beat: with time left, the next largest region gap or the next lever is
  the work. Never loop "until a critic cannot tell it from the reference": a lit, moving frame is not a copy of a
  still.
- **Stop matching a reference** where it conflicts with the brief's words or with the laws (a painted shadow, a
  camera the engine does not have): write the difference in the spec and build the lawful version.

## 12. Three decompositions

Worked on purpose on three unlike inputs, at three frame sizes and three cameras. They are examples of the METHOD:
none of their subjects, palettes or layouts is a starting point.

**A. Words only, portrait 270 × 480: "an instrument maker's window on a wet night".** No picture: every row is a decision.

| plane | shape | form | material | light | motion |
|---|---|---|---|---|---|
| fore | a lintel and one jamb, a fifth of the width | flat | unlit ink, two tones, chipped edge | none (unlit) | still |
| play | the wall, full frame | flat, bevelled courses | `courses`, cell a 25th of the short side, wear | key from upper left, low; takes the window's pool | still |
| play | the window, a third of the width | flat | emissive panes, `panels`; frame matte | a lamp inside; spill on the paving | flicker in steps |
| play | three brass dials, different sizes | round (`sphere`, 3 bands) | glossy; needles as `keep` marks | gloss from the lamp | needles: parts on pivots, driven by a described motion |
| play | the paving, the lower quarter | plane to a horizon just above it | `tiles`; reflect, low receive, gloss | mirrors the window and the wall; streak under the lamp | a `noise` field shifts its rows |
| bg1 | the street beyond, a gap at one side | flat value planes | two tones, no joints (far) | haze; one far emitter with a spill | rain as particles in the gap |

**B. A photo, landscape 480 × 270: a quarry at midday.** The photo gives layout, key and colour; the pixel handling
is yours. Its perspective becomes one ground surface to a horizon and three planes of rock.

| plane | shape | form | material | light | motion |
|---|---|---|---|---|---|
| sky | upper third | flat | three bands, no gradient | unlit | a slow drift |
| bg2 | a far rim, an outline with a `step` edge | relief | two flat values, no cracks (far) | haze; baked shade side | cloud shadow, in the layer's px |
| bg1 | a mid bench, an outline | relief + facets | `cells`, sparse | key from the upper right; contact shade at its foot | still |
| play | the near face, two thirds of the height | plane, yawed 30° | `cells` + `streaks` down it; `chip` edge | depth shadow under each ledge | dust: particles at one ledge |
| play | the floor, running back | plane to a horizon at 0.42 | `grain`; rubble by `fieldOn` in 4 bands | cast shadow of the face | still |
| play | a pool at the floor's low point | flat | reflect, low receive | mirrors the face | a `ripple` field |

Dropped as accident: haze blur, the photo's blown sky, a fence at the edge. Kept: the yaw of the face (the photo's
strata run at about 30°, and `regions` will hold the render to that).

**C. The user's own game, 256 × 224, three-quarter top-down: add a boiler room to it.** The screenshot is the
authority for everything: its grid (8 px tiles), its 4-step ramps, its outlines, its lack of haze.

| plane | shape | form | material | light | motion |
|---|---|---|---|---|---|
| play | the floor, face-on (it IS the picture plane here) | flat | their tile, `panels` at one tile | their flat fill; one pool from the door | still |
| play | walls, the upper band | plane with `axes` measured off their wall tiles (height foreshortened as theirs is) | their brick, `courses` | key from above; no cast shadow (their style has none) | still |
| play | crates, a recipe in 4 variations | flat face + oblique top (`axes`) | their wood ramp; outline kept | contact shade only | a tarpaulin over them: a warp, 2 px, one wind |
| play | a skylight over the floor | flat | `transl`; their highlight colour as `gloss` | light through from above | a `pulse` when the door opens |
| fore | the door frame | flat | their darkest tone, unlit | none | still |

Here the skill's own defaults (three value planes, haze, no outlines) lose to the user's style on every row; what the
skill adds is form under their key, a material response for the skylight, and motion.
