# Primitives: what every frame is made of

**Read this when:** you are about to build anything, before the first line of scene code; the thing you need has no
helper named after it; a frame reads flat, stamped, as the wrong material or as stickers on a backdrop; you want to
write a painter or a kit of your own.

**Contents:** [1 The model](#1-the-model) · [2 The six families](#2-the-six-families) ·
[3 Choosing by properties](#3-choosing-by-properties) · [4 Planes](#4-planes) ·
[5 Surfaces: shape, form, material](#5-surfaces-shape-form-material) · [6 Light operators](#6-light-operators) ·
[7 Motion operators](#7-motion-operators) · [8 Composing](#8-composing-one-thing-many-things-far-things) ·
[9 Sizes that scale](#9-sizes-that-scale) · [10 The test strip](#10-the-test-strip) ·
[11 A primitive of your own](#11-a-primitive-of-your-own) · [12 What the engine will not do](#12-what-the-engine-will-not-do) ·
[13 The rest of the names](#13-the-rest-of-the-names)

Paths are relative to the skill folder. Code imports from `./engine/pixelcore.js` unless a path is given. The module
headers named here hold every option; this file says which primitive to reach for and why.

## 1. The model

A frame is a **stack of planes**. Each plane holds **surfaces**. A surface is three independent choices: a **shape**
(which px belong to it), a **form** (which way each px faces and where it sits on the surface) and a **material**
(what it is made of and how it answers light). **Light operators** run over the whole stack and read only bytes,
never what a thing is. **Motion operators** move shapes over time. The lit frame is **snapped to a palette**.

Every subject, at every frame size, is a composition of these. The engine names no subject, and neither should your
plan: "a pitched plane in overlapping courses, glossy, casting" can be built; "a kiln" has to be looked up, and the
lookup fails for the next thing nobody listed.

What a baked px carries, and who reads it:

| bytes | written by | read by |
|---|---|---|
| albedo `0xRRGGBB`, a whole step of your ramp, UNLIT | the material | every light operator; the palette snap |
| depth byte (z 0 near … 1 far; ± 6 bytes of relief inside a surface) | the plane + the form + the pattern | depth shadow, contact occlusion, haze, parallax, what hides what |
| normal `nx, ny` (2D; 0, 0 faces the viewer) | the form | key, lamps, bounce, rim, gloss |
| occluder byte (0 none · `OCC_CAST` a form that keeps its own light · 255 a slab) | the material (`occ`) | cast shadow, lamp occlusion, shafts |
| emissive byte | the material (`emis`) | bloom, bounce, spills from emitters |
| material id + `ao` byte | the material (`light`), `bakeOcclusion` | receive, gloss, light through, reflection, unlit, occlusion |

Two consequences run through everything below. **Paint material, never light:** a shade side painted into the albedo
is lit a second time by the engine and cannot follow a lamp. **A flat fill has no bytes to light:** with no normal and
no depth step, every operator returns one value, and the mass is a cut-out however good its colour.

## 2. The six families

| family | what it is | ask of any thing | engine side | read |
|---|---|---|---|---|
| PLANE | a layer: a depth band, a parallax, a value range, a share of haze | how far is it; does it scroll; how dark may its darks go | `layerStack`, `bakeScene`, `stack.tone` | §4, `references/scenes.md` |
| SHAPE | a mask: an outline, a profile, a field, a region of something painted; its edge broken on purpose | what is its silhouette; where is it quiet | `shape*` | `references/surfaces.md` |
| FORM | per px: surface coordinates `u, v`, their stretch `du, dv`, a normal, a depth offset | where would light and shade sit; which way does it turn from the viewer | `form*` | `references/surfaces.md` |
| MATERIAL | a ramp, a pattern laid in `u, v`, wear, emission, what it casts, how it answers light | what unit repeats on it; is it matte, glossy, lit through, mirroring | `patternOf`, `Material`, `LightProps` | `references/surfaces.md` |
| LIGHT OPERATOR | a term of the lit frame, switched on by bytes or by the env | which operators touch this; which does it cause | `keyLight`, `addLight`, `bakeOcclusion`, `bakeReflection`, env | §6, `references/light.md` |
| MOTION OPERATOR | a way a shape changes with time | what moves it; with what phase; does its light follow | `createPart`, `createWarp`, `createField`, `motionOf` | §7, `references/motion.md` |

Why each exists, and what a frame looks like without it:

- **Plane.** Depth in this style is overlap, parallax and value, not perspective. Without distinct planes a frame is
  one wall of detail: nothing recedes and nothing scrolls against anything.
- **Shape.** The silhouette is read first, at any size. A ruled or repeated outline reads as a stamp before the eye
  reaches what is inside it.
- **Form.** Light needs a direction per px. Without a form the key has nothing to model and the builder paints
  shading by hand, which then fights every lamp.
- **Material.** Tone alone does not say what a thing is; the size, direction and regularity of its marks and the way
  it takes light do. A liquid in the right colour with a matte response reads as mud.
- **Light operator.** Each one is a separate, inspectable cause (a debug view shows it alone). A look that is tuned as
  one blend cannot be debugged; a missing operator can be named.
- **Motion operator.** A thing that should move and does not reads as a backdrop. A kit named after a thing covers
  that thing; an operator covers every shape you can paint.

## 3. Choosing by properties

Look at the thing (in the reference, or in your head from the brief) and answer by what you SEE, not by its name.
Examples in brackets are only examples; the row applies to anything with that property.

| the thing… | shape | form | material | light and motion it usually needs |
|---|---|---|---|---|
| faces the viewer squarely and is flat (a board, a banner at rest, a far cut-out) | rect, poly or a mask, edge treated | `formFlat`, or `formBevel` when it has thickness | pattern in px; wear | contact occlusion where it meets what is behind |
| is flat but turned away: its top, bottom or one side is farther (a floor seen in depth, a sloping face, a side wall) | the quad it covers on screen | `formPlane({ pitch, yaw })`; with `horizon` or `vanish` when its rows or columns converge | the same pattern as face-on: it foreshortens by itself | its facing decides its light: two faces of one fold must differ |
| is round about an axis or a centre (a column, a vessel, a ball, a cap) | ellipse, profile or poly | `formRound({ of })`: bands that follow the form | pattern wraps; crowding toward the limb | gloss if it is polished; a band of bounce on the shade side |
| is an irregular mass with no ruled edge (a boulder, a heap, a clump, a drift) | `shapeBlob`, `shapeLobes`, or a field | `formRelief` (near) or `formRound` with your own band cuts (far) | clumps, cells or streaks at the size its lumps have | shade side with real width; contact shade at its foot |
| has a profile that flares, tapers or waists (a trunk, a spire, a bottle, a limb) | `shapeProfile` | `formRound({ of: 'cylinder' })` in its box | streaks or grain along its axis | a lit edge toward the key; sways from its foot |
| is built of repeated members (courses, slats, laps, pleats, steps) | the face they cover | `formRidged(base, { profile })` on whatever the base is | the matching pattern (`courses`, `boards`, `tiles`, `scales`) | each member's drop edge is depth, not a drawn line |
| is cut into angular faces (crystal, split rock, crumpled sheet) | blob or poly with `chip` edge | `formFacet(base)` | `cells`, sparse | one tone per facet; drops out when small |
| glows | any | flat or round | `emis` > 0, small, top of its ramp | a real light at its place; spill on the planes behind; flicker |
| lets light through (a pane, a membrane, thin cloth, a leaf mass against the sky) | any | any | `light: { transl }` | a key behind it, or a spill; it warms where lit from the back |
| mirrors what is across a line (a liquid, a wet or polished floor, a pane) | the region that shows the reflection | flat, or a plane to a horizon | `light: { reflect, receive < 1, gloss }` | a reflection per plane; a field to move it |
| must keep one exact tone whatever the light (framing ink, a title, a UI plate) | any | any | `light: { unlit: true }` | none: it ignores key, fill and lamps |
| recurs many times | one RECIPE, varied per instance | per part | per part | `stampSet`; never one painted instance copied |
| covers ground into the distance | the ground's region | `formPlane` with `horizon` | pattern on the ground itself | `fieldOn`: size and contrast fall in bands toward the horizon |
| hangs, stands or drapes and gives to air | as painted | as painted | as painted | `createWarp` with the shared wind field, pinned where it is held |
| turns about a point (a lid, a jib, a limb, a pointer) | one piece per rigid part | as painted | as painted | `createPart` with a pivot, a parent and a motion |

A thing with two properties takes both rows: a row of glowing openings on a far face is "flat, turned away" for the
face and "glows" for each opening. When no row fits, §11.

## 4. Planes

A plane is a baked layer with its own depth band, parallax, haze share and value range. `layerStack` makes the layer
definitions, the depth model and one haze step per plane from a few numbers; `references/scenes.md` (Layers and depth
bands, The layer stack) holds the options.

```js
// primitives: planes
const S = setFrame(480, 270);                                      // any size; every length below follows it
const stack = layerStack({ planes: 3, near: 1, sky: true, haze: { color: 0x9aa4b0, to: 0.7 }, quiet: true });
const far = stack.planes[2];                                       // { name, z, parallax, haze, detail, floor, … }
const farTone = stack.tone(far.name, 0x4a5868);                    // a bake colour pulled toward that plane's haze
```

Decide per plane, in this order, and write each down:

1. **Depth order and count.** Three to five planes behind the play plane read as depth; one or two in front frame
   it. More than the eye can count merge. A fixed camera still needs them: overlap and value do the work.
2. **Value range.** Each plane farther back has lighter darks and a smaller range (`plane.floor` is the tone its black
   is lifted to). The darkest dark and the lightest light of the frame belong to one plane each; decide which.
3. **Detail.** `plane.detail` runs 1 (nearest) to about 0.4 (farthest). Hand it to every material and recipe on that
   plane (§8): far things lose joints and wear and keep two or three flat values and their marked darks.
4. **What crosses planes.** A nearer plane shades the one behind (`bakeOcclusion({ from })` where they touch,
   `bakeCast({ from })` along the key, with the light an opening lets through), an emitter spills on the
   planes behind it (`areasFromEmitters`), haze thickens with depth, shafts sit between two planes
   (`stack.between`). These links are what make a stack read as one space and not as cards.

**The rigid rule.** Behind the play plane every light, haze, shadow and reflection term is a function of the px's own
position in its layer. Nothing there is computed from the screen, so nothing re-forms when the camera moves. Things
may move in time on a far plane when they are placed in that plane's own px (`plane: stack.planes[i]` on a kit).
`node $S/scripts/rigid.mjs index.html` checks it. The reason: a far plane whose light slides against its own
silhouettes reads as a projection on a screen, and the depth collapses.

## 5. Surfaces: shape, form, material

One call paints any surface on any plane; `references/surfaces.md` has every source, kind and option.

```js
// primitives: one surface
const pb = new PixelBuf(S.w, S.h);                                 // in a project: ctx.layers.<name> inside a bake stage
const LOAM = rampFrom([0x1c140e, 0x6a5238, 0xc8b088], 7);
const face = shapeEdge(shapePoly([S.fx(0.2), S.fy(0.7), S.fx(0.6), S.fy(0.7), S.fx(0.52), S.fy(0.4), S.fx(0.28), S.fy(0.4)]),
  { kind: 'wobble', seed: 4 });                                    // SHAPE: which px, with a broken edge
const slope = formRidged(formPlane({ origin: [S.fx(0.2), S.fy(0.7)], pitch: 50 }), { along: 'u', profile: 'round', period: S.px(14) });
const skin = { ramp: LOAM, body: 3, pattern: patternOf('clumps', { cell: S.px(16), seed: 4 }), wear: 0.15,
  occ: OCC_CAST, light: { gloss: 0.2 } };                          // MATERIAL: ramp, pattern in u, v, wear, cast, response
const written = paintSurface(pb, face, slope, skin, { z: 0.5 });   // → px written
```

The three are independent on purpose (here: a furrowed bank, damp enough to catch the light). Swap the form and the
same shape and material stand face-on; swap the material and the same slope is boards, turf or sheet metal; swap the
shape and it is another thing altogether. A painter that fuses them (one function per thing) can only draw that
thing, one way, at one size.

## 6. Light operators

Each operator is switched on by bytes a surface wrote or by a block of the light env, and each has a debug view that
shows it alone (`shot.mjs --view <name>`, or `?view=<name>` on the page). Tune one at a time, in this order: a later
one cannot rescue an earlier one that is wrong. Fields and worked settings: `references/light.md`.

| operator | does | switched on by | look at | without it / when wrong |
|---|---|---|---|---|
| key | one directional light that models every normal | `keyLight({ azimuth, elevation, behind })` → `env.sun` | `sun`, `light` | no form anywhere; with a key straight on, every face is equally lit |
| fill | the floor under the key, near and far | `env.ambient { near, far }` | `light` | too high: the key does nothing and the frame is flat; too low: shade is a hole |
| lamps | local lights with falloff in steps, blocked by occluders | `r.addLight({ x, y, radius, color })` per frame, or a lamp kit | `light`, `lightstops` | emissive px that light nothing read as stickers |
| bounce | emitters and lit surfaces light what is near them | `env.gi` (on by default) | `gi` | pools with hard edges and dead shade beside them |
| cast shadow | solids on the play plane block key and lamps | material `occ` (255 or `OCC_CAST`), `env.sun.cast` | `shadow`, `occluder` | things float; a back wall at 255 swallows every lamp in front of it |
| depth shadow | nearer px shade farther px along the key | depth bytes; `sun.shadowLength` (`keyLight` sets it) | `shadow` | lips, ledges and overhangs have no underside |
| contact and crevice | a baked `ao` byte dims fill (and key, less) where forms meet | `bakeOcclusion(pb, { reach })` after painting | `occlusion` | things sit ON the picture, not IN it; joints and feet are unanchored |
| baked cast shadow | what a form throws on what stands behind it along the key, on ANY plane and from a nearer plane onto a farther one; light through an opening | `bakeCast(pb, { dir, from, sweep, to })` after painting | `occlusion`, `light` | far planes whose forms float; openings that let no light through |
| rim | the key on the edge of big masses that face it | `env.rim { plane: true }`; far planes: `bakeRim` | `light` | silhouettes merge into what is behind; as a 1 px stroke it reads as an outline |
| haze | each plane takes a share of the air colour | `layerStack({ haze })` → `env.fog.layers` | `fog` | far planes as dark as near ones: no depth |
| shafts and air glow | light seen in the air between planes | `env.shafts`, `env.areas` | `shafts`, `haze` | light sources with no beam or bloom of air round them |
| spill | an emitter's pool on the planes behind it | `areasFromEmitters(layer)` → `env.areas` | `haze`, `light` | far openings glow as discs that light nothing |
| receive | how much key, bounce and lamp a px takes | material `light.receive` (< 1 keeps its own ramp) | `material`, `final` | a coloured lamp multiplies into a coloured surface and gives a third, wrong hue |
| gloss | the light's own colour in flat levels toward its mirror direction | `light.gloss` + a normal | `final` at 4× | polished and wet things read as chalk |
| light through | lit from behind: albedo × light | `light.transl` + `keyLight({ behind: true })` or a spill | `final` | panes, membranes and thin masses read as opaque card |
| reflection | a region shows what is across a line, flipped | `light.reflect` + `bakeReflection` / `createReflection` | `final`, `material` | a reflective surface that shows nothing above it reads as a painted band |
| unlit | albedo is the final tone | `light.unlit` (ink and frame painters: `unlit: true`) | `material` | framing ink and plates drift with every lamp |
| bloom | glow round what is brighter than the threshold | `env.bloom`; emissive bytes | `bloom` | drawn halos; or everything glowing |
| snap | the lit frame goes to the nearest palette colour, dithered in seams | `env.palette`, `grade.dither` | `prelut` against `final` | rings round lamps: the palette lacks the colours light makes (`mixRamps`) |

Rules that hold for every operator. **Behind the play plane each one is baked or a function of the px's own layer
position** (§4). **Each plane mirrors itself:** a far plane bakes its reflection into its own px
(`bakeReflection(L, L, { line })`), and only what stands on the play plane is mirrored per frame. **A lamp is a light,
not a sprite:** every emissive mark has an `addLight` or a spill, and every light has something to land on within its
radius.

## 7. Motion operators

Motion is a function applied to a painted shape. Choose it by how the thing is held and what drives it;
`references/motion.md` has the method (split, drive, share a field, add follow-through, time it from observation).

| the thing… | operator | call |
|---|---|---|
| keeps its shape and changes place | rigid move | `createPainted` + `moveTo`, or a mover kit carrying it |
| keeps its shape and turns about a point | part with a pivot | `createPart({ art, pivot, angles })`, `.turnTo(deg)` |
| is several rigid pieces, one hung from another | parts in a chain | `createPart({ parent, at })` |
| bends, with one edge held | warp by a field | `createWarp({ field, axis, pin })` |
| is pushed by something shared (air, a swell, heat, a shock) | field | `createField(kind, o)`, read by warps, parts and reflections |
| lags what it hangs from, overshoots, settles | sprung follow | `part.follow(src, { f, z, drag })` |
| repeats a gait or a beat with several limbs | cycle | `createCycle(n, { pattern })`, `cycleStep`, `cycleLimb` |
| has modes it blends between, and one-off actions | states | `createStateBlend(names)`, `createBodyStates` |
| was observed in a clip or can be described | motion | `motionOf({ period, amp, lag, ease })`, `motionFromSamples` |
| rides another thing | carrying | `life.attach(child, parent, dx, dy)` |
| gives way to a passer-by | reaction | `react` on parts and warps; the `'disturb'` field |
| is a surface whose marks travel | flow | `createRowDrift`, a `'wave'` or `'noise'` field under a warp |
| is many small things | particles and flocks | the emitter and critter kits in `references/life.md` |

Three laws, with reasons. **Whole px:** a shape moved by a fraction is resampled and shimmers; every operator places
in whole px and warps in whole-px runs. **Held steps:** fields answer `hz` times a second (8 by default), so what they
move changes in steps and never boils. **One source:** everything that gives to air reads the SAME wind field, so the
scene moves as one body; five private sines read as five machines.

## 8. Composing: one thing, many things, far things

**A thing is a list** of `{ shape, form, material }` parts, far to near; `paintSurfaces(pb, list)` paints one.

**Many of a thing is a recipe, never a copy.** A recipe is a function that returns the parts of ONE instance, composed
in the instance's own unit box, so it draws at any place, size, plane and detail, and every instance is its own
variation.

```js
// primitives: many of one kind
const SLATE = rampFrom([0x14161c, 0x505868, 0xb8c0cc], 7);
const post = createRecipe((v, R) => [
  { shape: shapePoly(R.quad(-0.3, 0, 0.3, 0.8)), form: formFlat(), material: R.mat({ ramp: SLATE, body: 3, pattern: patternOf('boards', { along: 'v' }) }) },
  { shape: shapePoly(R.pts([-0.5, 0.8, 0, 1, 0.5, 0.8])), form: formPlane({ origin: R.pt(0, 1), pitch: v.pitch }), material: R.mat({ ramp: SLATE, body: 4 }) },
  R.has('opening', 0.6) && { shape: shapeRect(...R.box(-0.1, 0, 0.1, 0.35)), form: formFlat(), material: { ramp: SLATE, body: 0 }, keep: true },
], { pitch: [20, 55] }, { size: [40, 56] });                       // size as at a 360 px short side; scaled with the frame
const places = [0.15, 0.4, 0.62, 0.86].map((f) => ({ x: S.fx(f), y: S.fy(0.9) }));
const row = stampSet(pb, post, places, { seed: 7, z: 0.5, detail: 1 });
const spread = objectSpread(row);                                  // 0 = two instances read as the same thing
```

- The instance frame `R`: x −0.5 … 0.5 across the foot, y 0 at the foot … 1 at the top. `R.pt`, `R.pts`, `R.quad`,
  `R.box`, `R.len` turn fractions into px; `R.has(name, chance)`, `R.rnd`, `R.pick` are seeded per instance; `R.mat`
  applies that instance's tone step, wear, detail and seed.
- Every recipe varies in `wide`, `tall`, `lean`, `sag`, `wear` and `tone`; your spec adds knobs. **Vary the silhouette
  first, tone last:** two instances with the same outline and different colours are still twins.
- `stampSet` draws each instance alone first, measures its likeness to the ones before it as a WHOLE thing
  (`regionSign`, `signLikeness`; `LIKENESS_TWIN` = 0.88) and re-draws it while it reads as a copy. A mirrored copy
  counts as a copy.

**Far things are fewer, larger marks.** Pass the plane's `detail` (0..1). A part with `lod` above it is left out; a
part under 3 px both ways is left out; below 0.34 hairlines go unless marked `keep` (an opening, an underside), `edge`
treatments stop, patterns drop their joints, and `far` forms replace near ones. The reason: detail that is under 3 px
on screen turns to noise, and noise on a far plane pulls it forward.

**A field that recedes** is a recipe scattered ON a surface, not rows of stamps:

```js
// primitives: a receding field
const back = new PixelBuf(S.w, S.h);                               // in a project: the layer of the plane it lies on
const ground = formPlane({ origin: [S.fx(0.5), S.h], horizon: S.fy(0.4), pitch: 60 });
const lump = massRecipe({ ramp: SLATE, edge: 'hard', shade: 0.4 });           // or any recipe of your own
const field = fieldOn(back, ground, shapeRect(0, S.fy(0.5), S.w, S.fy(0.5)), lump, { minDist: S.px(46), bands: 4, minK: 0.2, thin: [0.35, 1], z: 0.7 });
```

`fieldOn` spaces places in the surface's own px (so they crowd toward the horizon and never share rows), cuts drawn
size into clear `bands`, lowers contrast and detail band by band, thins the farthest band (`thin: [far, near]` is the
share of places kept; `minK` the smallest drawn size, as a share of full size), and paints far to near in
painter's order (it paints OVER what the buffer holds: lay the field first, then what stands in front of it).
`massRecipe({ edge: 'soft' | 'hard', shade, lit })` is the general mass such fields are made of: by ramp and options
alone it is vapour, foliage, snow, rubble or rock. Its `shade` is the share of each form that lies in shade, so the
shade side keeps its width at every size.

## 9. Sizes that scale

The engine runs at any internal size and aspect. The unit is `k = shorter side / 360`.

```js
// primitives: scale
const A = createScale(320, 180), B = createScale(270, 480);       // k 0.5 and 0.75
const sizes = [A.px(40), B.px(40), A.len(26), A.count(100), A.fx(0.5)];   // 20, 30, 13, 25, 160
```

| write | as | scales |
|---|---|---|
| a form's size, a radius, a distance, a reach, a pattern cell, a glow width | `S.px(n)`: `n` as at a 360 px short side, whole px, at least 1 | yes |
| a speed, an acceleration, a float length | `S.len(n)` | yes |
| a count spread over the frame | `S.count(n)` | by area |
| a place | `S.fx(f)`, `S.fy(f)`: a share of the frame | by definition |
| a line weight, a dither cell, the smallest legible mark (1–2 px), a tile | a plain whole number | never |
| seconds, Hz, angles, ratios, colours, ramp steps | plain | never |

`const S = setFrame(w, h)` first in a scene module (`createApp` also sets it; a module that builds kits before
either gets the defaults of a 360 px short side, and `setFrame` warns once when it finds that out); a painter can ask `scaleOf(layer)`.
**Only defaults scale:** a number you pass to the engine is px of your own frame, so pass it through `S`. In a plan
(`references/translate.md`) places are fractions of the scene and lengths fractions of the shorter side, so one plan
builds at any size. What does not survive a change of size is the pixel floor: a feature that must read needs its
whole px (an eye 1 px, a joint 1 px, a pattern cell 3 px, a part of a recipe 3 px, a facet or a ridge 3 px). Choose
the frame so the smallest thing that must read reaches its floor; never shrink the thing below it.

## 10. The test strip

Before any content, prove the pipeline on the smallest thing: ONE shape taken through form, material, each light
operator and one motion operator, at the final frame size. Every later surface inherits what this fixes, and a fault
found here costs one edit instead of a rebuild.

1. One plane behind, the play plane, one surface from the brief's main material (§5), about a fifth of the short side.
2. `--view albedo`: flat mid-tones, whole ramp steps, no shading painted in. `--view normal`: the form reads in the
   normals alone. `--view depth`: the surface sits where its plane is, with relief inside it.
3. Key only (lamps off, fill low): the form models. Add fill until the shade side holds one readable step.
4. One lamp: its pool lands on the surface and falls off in steps; `--view light` shows structure by itself.
5. `bakeOcclusion`, then `--view occlusion`: the foot and the joints are anchored.
6. The palette: `prelut` against `final` shows no rings and no hue jumps (add the mixed ramps the light needs).
7. One motion operator on the shape; record two seconds: whole px, no boil, no pop.
8. Look at the lit strip at 4×. If it does not read as its material here, it will not in the scene.

`references/scenes.md` (The bench) has a page to paste blocks into; in a new project the starter scene is the strip
once its `REPLACE ME` content is yours.

## 11. A primitive of your own

When no row of §3 fits, in this order: **compose** (two parts with different forms; a base form under `formRidged`,
`formFacet` or `formHeight`; `patternSum`), **write the function** (a `Pattern` is `(F, M) => whole step`; a field is
`fieldOf((x, y, t, out) => …)`; a shape is `shapeFn`; a form is an object with `at(x, y, F)`), and only then a new
painter or kit. Whatever you write keeps the contract, because the contract is what makes it lightable, rigid and
size-independent:

1. **It writes every channel:** albedo from a ramp, a depth byte, a normal, an occluder, emission, light props.
   A painter that writes colour alone makes a cut-out.
2. **Its albedo is unlit** and in whole ramp steps. Shading comes from the form (the one exception: an `unlit`
   material, which nothing else will shade).
3. **It is a pure function of px and seed.** No `Math.random`, no time at bake, no camera anywhere.
4. **Its default lengths come from the frame** (`scaleOf(...).px(n)`); line weights stay whole px; an argument is px
   of the caller's frame.
5. **Behind the play plane it is rigid:** it works in the plane's own layer px and changes with time only.
6. **It names no subject** and holds no colour: the caller's ramp, the caller's proportions.
7. **It allocates nothing per frame** if it runs per frame.
8. **It is proven on the test strip** (§10) on two unlike things at two frame sizes before it is used in a scene.

## 12. What the engine will not do

No meshes, no perspective camera, no per-px parallax: a pitched plane is `u, v`, a 2D normal and a few depth bytes.
No reflection about a slanted or curved line, no refraction. No free rotation or scaling of painted art per frame:
turns are pre-turned steps, tilts are whole-px shears. No per-frame shadows or screen-space effects behind the play
plane (they would re-form with the camera). No per-px gloss maps: five light props, 32 material rows a page. When a
brief seems to need one of these, re-stage it as planes (`references/translate.md`, Perspective becomes planes).

## 13. The rest of the names

Everything above is what a builder reaches for first. These are the helpers and tables behind them, all on the barrel
(`engine/pixelcore.js`); the file named holds the full comment.

| name | what it is | file |
|---|---|---|
| `frameScale()` · `unitOf(w, h)` | the ambient frame's Scale · `k` as a plain number with no allocation (code that runs every frame) | `core/scale.js` |
| `frameState()` · `peekFrame()` | what the ambient frame has been asked so far (`early`: answers given before any `setFrame`; `setFrame` warns once when those do not fit the frame it sets) · the ambient Scale read without counting | `core/scale.js` |
| `castStride(k)` | the px step of the play-plane cast march at unit `k` (8 at k = 1; a tool that measures shadows uses it as its tolerance) | `gfx/passes/sun.js` |
| `paintBlockout(ctx, layer, colorOf)` | the collision grid of a bake as flat tiles, one tone per material: a first look at a level before any surface exists | `world/bake.js` |
| `scaleTable(table, lengths, src, whole)` | a copy of a preset table with its length keys × `k` (and the `whole` keys on whole px) | `core/scale.js` |
| `REF_SIDE`, `REF_AREA` | the 360 px side and the area that `k` and a Scale's `.count(n)` are measured against | `core/scale.js` |
| `scaleFeel(feel, src)`, `FEEL_LENGTHS` | a platformer feel table for another frame size (opt-in: a game on 8 px tiles keeps the table) | `phys/mover.js` |
| `CAMERA_LENGTHS` | the camera tuning keys that are px or px/s (the camera scales them with its view) | `world/camera.js` |
| `materialProps(id)` · `materialField(id, n)` | the light props of a material row as an object · one field by number (0 receive, 1 gloss, 2 transl, 3 reflect, 4 unlit) for per-px code | `gfx/material.js` |
| `materialCount()`, `materialVersion()`, `materialsUnlit()`, `materialBytes()`, `resetMaterials()` | the table's state for a renderer or a tool; `resetMaterials()` forgets every row (tests, a tool that builds many scenes in one process) | `gfx/material.js` |
| `MAT_MAX`, `MAT_STRIDE`, `MAT_RECEIVE_SCALE`, `MATERIAL_TABLE` | 32 rows, 8 floats a row, the receive scale of the GPU table, the table itself | `gfx/material.js` |
| `shapeSurface(shape)` | a Shape as the Surface record the grid edge treatments (`erodeEdge`, `edgeStep`) read, in the shape's own px | `paint/form-shape.js` |
| `wearStep(F, M)` | the wear term of a material alone, for a pattern of your own | `paint/form-material.js` |
| `RECIPE_KNOBS` | the six knobs every recipe is varied by: `wide`, `tall`, `lean`, `sag`, `wear`, `tone` | `paint/compose-recipe.js` |
| `FIELD_KINDS` · `MOTION_EASES` | the kinds `createField` takes · the ease names `motionOf` takes | `live/field.js`, `anim/motion.js` |
| `planStack(plan)` | `layerStack` options from a plan, when you build the stack yourself | `world/blockout.js` |
| `planShapeBox(desc)`, `planTone(shape, ramps)`, `blockoutNormal(form, u, v, out)` | a plan shape's box in scene fractions, its body tone, and the normal the flat blockout gives it | `world/blockout.js` |
| `PLAN_VERSION`, `PLAN_MAX_COLORS`, `PLAN_FORMS`, `PLAN_ROUND`, `PLAN_PATTERNS`, `PLAN_OPS`, `PLAN_FIELDS`, `PLAN_ROLES`, `PLAN_EDGES` | the vocabulary `validatePlan` accepts | `world/blockout.js` |
