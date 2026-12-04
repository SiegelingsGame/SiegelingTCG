# Light

**Read this when:** you light anything; a frame is flat, a lamp reads as a sticker, a far plane is as dark as a near
one, a pool has rings, a liquid or polished surface reads as paint, things float on the picture, or the palette snap
turns light into the wrong hue; you need one operator's fields or its debug view.

Light is a set of OPERATORS, each a separate cause with its own switch and its own view
(`references/primitives.md`, Light operators, has the table: operator, what switches it on, what to look at, how it
fails). This file is their reference: the model (§1), the key, fill, lamps and air (§2–§3, §6–§8), the rigid rule
(§5), every env field (§11), forms and palette under light (§12–§16), and the operators that read a px's material:
light props (§18), reflection (§19), baked occlusion (§20), the key in one call and spills from emitters (§21), baked
cast shadow and CPU shading (§22). §4
holds worked settings for a few moods: examples of operator settings to read, not a menu to choose a look from. Px
numbers in this file are written as at a 360 px short side unless they say otherwise; the engine scales its own defaults with the
frame, and a number you pass is px of your frame (`S.px(n)`).
Field table source of truth: `assets/engine/gfx/lightenv.js` (`LIGHT_ENV_FIELDS`). Commands assume
`S=<skill folder>` (absolute path) and run from your project folder.

- [1. The model on one page](#1-the-model-on-one-page)
- [2. Light kinds](#2-light-kinds)
- [3. Lighting a scene from scratch](#3-lighting-a-scene-from-scratch)
- [4. Mood recipes](#4-mood-recipes)
- [5. Rigid background light](#5-rigid-background-light)
- [6. Darkness map, gobos, caster rects](#6-darkness-map-gobos-caster-rects)
- [7. Area lights, landing light and light in the air](#7-area-lights-landing-light-and-light-in-the-air)
- [8. Loops and time-driven light](#8-loops-and-time-driven-light)
- [9. Quality tiers and cost](#9-quality-tiers-and-cost)
- [10. Pitfalls, with numbers](#10-pitfalls-with-numbers)
- [11. LightEnv field reference](#11-lightenv-field-reference)
- [12. Big masses as lit forms](#12-big-masses-as-lit-forms)
- [13. Big lit walls without rings or blotches](#13-big-lit-walls-without-rings-or-blotches)
- [14. Mix ramps: the colours light makes](#14-mix-ramps-the-colours-light-makes)
- [15. Plumbing rules: sky, occluders, frame, tiny emitters](#15-plumbing-rules-sky-occluders-frame-tiny-emitters)
- [16. Shape normals for built forms](#16-shape-normals-for-built-forms)
- [17. Light that changes during play](#17-light-that-changes-during-play)
- [18. How a material answers light](#18-how-a-material-answers-light)
- [19. Reflection](#19-reflection)
- [20. Contact and crevice occlusion](#20-contact-and-crevice-occlusion)
- [21. The key in one call; spills from emitters](#21-the-key-in-one-call-spills-from-emitters)
- [22. Cast shadow baked into a plane; shading a buffer without a browser](#22-cast-shadow-baked-into-a-plane-shading-a-buffer-without-a-browser)

## 1. The model on one page

Deferred 2D lighting at the internal resolution. You bake **unlit mid-tone albedo** (material colour only) plus,
per pixel, a **depth z** (byte; 0 = empty, 255 = sky), an **emissive** byte, a 2D **normal** and an **occluder**
byte. The engine computes all light. Never paint light or shadow into albedo: the `light` debug view must show the
structure of the picture on its own.

The frame splits at the back wall of the play band (`WALL` z .56; "behind" starts at .58):

| | play plane + foreground (z ≤ .56) | behind the play plane (BG1 .68, BG2 .80, BG3 .92, SKY 1.0) |
|---|---|---|
| key light | sun pass: depth-offset shadows + world-space cast shadows | everywhere; `sun.farWell` + shafts: only in the haze's well; baked key shade (`sun.farShadow`, §12) |
| bounce, emitters | GI per frame (radiance cascades) + world-space sky map | constant `gi.sky × gi.far` |
| point lights (`addLight`) | analytic surface term + GI | never |
| haze / god rays | – | frozen `shafts`, per layer, in layer px |
| fog | never | depth fog (+ optional mist) |
| darkness | `env.dark` × darkness map (world px) | constant `env.darkFar` |

```
frame: gbuffer → extract → sun → gi → shafts → composite → fx → bloom → grade + palette snap → ui → present
L    = ambient(z) + sun·sunVis·(face + wrap·N·toLight) + GI·(1 + normal·N·giDir)     face = sun.face (1)
lit  = albedo·(L + Σ point lights), scaled down WHOLE (hue kept) till its brightest channel ≤ litClamp
       + albedo·emissive·4·emissiveGain
out  = mix(lit, fogColour(z), fog(z)) + albedo·keyModelling·fog(z)·fog.form + shafts·smoothstep(zNear, zFar, z)
                                                                    (fog, fog.form, shafts: behind only)
sky  = sky pixels (z 255) are UNLIT: their colour × sky.gain + shafts
bloom: added in the grade; on a lit surface px 85 % of it lands as light (× albedo, bloom.land), sky / emitters: plain
grade: × exposure × tint → shoulder → sRGB → contrast → saturation → palette snap (Oklab nearest + dither)
```

Units: every LightEnv colour is **linear** `[r, g, b]` (`hexToLinear(0xffb36b)`); drawing APIs take sRGB
`0xRRGGBB`. Light 1.0 shows the albedo as painted, ~.25 reads as shade; a lit non-emissive px stops at `litClamp`
(default .7: white under any key ends as light grey — sunlit white wants ≥ 1, §14).
`ambient(z)` blends `ambient.near` at FRONT (.30) to `ambient.far` at the last background band (.92): a back wall at
WALL gets 42 % of `far`.

## 2. Light kinds

| kind | how you make it | lights | rigid? | use for |
|---|---|---|---|---|
| key (sun / moon) | `env.sun` | play plane; background everywhere (or in the shafts' well, or out of a baked key shade, §12) | yes (world caster mask) | daylight, moonlight, any one dominant direction |
| fill | `env.ambient.near/far`, `ambient.bg1..3` | everything | yes | shadow level; per-band background level |
| skylight | `env.gi.sky` (+ `skyBelow`) | play plane via a baked world-space sky map; background constant | yes | open scenes; 0 in closed ones |
| emissive pixels | bake `emis` (PixelBuf `brush({ emis })`, Batch style `emis`) | itself + bloom + GI (play band z .25–.56; background × `gi.bgGain`) | yes | flames, screens, crystals, lit windows |
| `addLight` `'plain'` | `r.addLight({ … })` per frame | GI only; a pool on surfaces once the scene is dark | yes | soft bounce from an emitter |
| `addLight` `'point'` | `kind: 'point'` | analytic falloff, occluded by solids, + GI, + `bloom.glow` | yes | lamps, fires, the hero lights (≤ 12 shown in full) |
| landing light | `kind: 'point', soft: true, aspect, gi` | a coreless pool where light from out of view lands (§7) | yes | a patch under a roof opening, a window's pool on a floor or bench |
| `addLight` `'spark'` | `kind: 'spark'` | 3 flat levels, weak only on the HERO band (draw the carrier at `Z.HERO`, or its own light floods it) | yes | a light an actor carries |
| `addLight` `'glow'` | `kind: 'glow'` | smooth patch in its own colour, lit scenes too | yes | magic, screens lighting a face |
| area light | `addAreaLight(r, {…})` | SOFT `'point'` samples on an outline, spaced so they merge (§7) | yes | windows, discs, screens, fire pits |
| haze / god rays | `env.shafts` | background + sky, frozen per scene | yes | light wells, sun through openings, rays from a surface above |
| fog | `env.fog` | background only | yes | depth separation |
| area glow | `env.areas[]` + `env.areaGlow` | background, columns and pools in each layer's own px (§11 across layers) | yes | glow rising from a pit, fire, opening; a lamp's spill |
| bloom | `env.bloom` | bright and emissive px; `bloom.glow` round `'point'` emitters | world-anchored | the presence of a flame in the air |
| additive fx | `r.fx.style({ blend: 'add' })` + `fx.band/poly/glow` | drawn per frame over anything | NOT when the camera scrolls | interior beams, motes, flashes (locked camera) |
| darkness map | `r.setDarkMap(…)` | dims key/fill per world px | yes | dark zones, gobos (lattice, foliage, blinds) |

`addLight` takes world px and linear colour: `{ x, y, color, intensity = 1, radius = 64, kind, soft, aspect, gi,
important, name }`. Fluence ≈ `intensity` at radius/9 with a 1/d tail; the analytic term reaches `cutoff · radius`
(2 × radius). A `'plain'` light makes a pool only with radius ≥ 24 and intensity ≥ `lights.pool.min` (.2). Call it
every frame between `begin` and `end` (up to 256 per frame).

**Budget.** 12 analytic lights are shown in full (`lights.budget`, max 16). Past that, lights rank by distance from
the view centre minus radius (sparks first, then `'point'`, `'glow'`, pools last) and the last ones fade out;
area-light samples count one each. Mark the scene's key lamp `important:
true` (it sorts ahead of all others) and give lights a `name`. When the budget fades a light, the renderer writes one
console line naming it, and `__px.stats().lightBudget` holds `{ candidates, used, dropped, droppedIdx }`.

**Never inside a solid.** A light whose position sits on a play-plane occluder px (occ ≥ 128 at z ≤ .58) is blocked
in every direction: a hard star-shaped core, the wall round it dark. The renderer names such lights once on the
console (`stats.lightsInSolid` counts them). The usual cause: a back wall painted on a parallax-1 layer, which starts
at `occ 255` (§15); `bakeScene` also warns when ≥ 8 % of such a layer is back-wall depth at occ 255.

| option | default | what it does | use |
|---|---|---|---|
| `soft` | false | NO CORE: a flat-topped pool (the light of a lamp standing a little in front of the surface) that peaks at the second step, no `bloom.glow` halo, a GI disc spread over ~30 % of the radius that fades to its rim | any light with no fixture to hide its core: area-light samples, landing light, a fill |
| `aspect` | 1 | the pool's height / width (analytic term) | .3–.5 a patch on a floor or bench; 2–3 a column on a wall |
| `gi` | 1 | the light's share of the GI (0 = analytic term only) | 0 for a flash; .2–.5 for a landing patch |
| `important` | false | ahead of every other light in the budget: never the one that fades | the key lamp, the window that lights the room |
| `name` | – | label in the renderer's budget and occluder warnings | any light you would want to find |

## 3. Lighting a scene from scratch

1. **One sentence of light story** before painting: where light enters, the one warm and the one cool thing, what
   stays dark. Choose OPEN (sky or background visible) or CLOSED (back wall everywhere: `gi.sky [0,0,0]`, no
   `shafts`).
2. **Palette with the light's in-betweens**: ramps dark → light per material, plus a ramp for every light colour ×
   material mix that covers big areas (`mixRamps`, §14: warm haze over cool stone needs its own 5–7 steps), plus
   `sky.top / bottom / glow` colours or near neighbours, plus the colours the AIR makes over the sky and far planes
   (`airRamps`, §14). 48–96 colours; count them before the page runs (`paletteBudget`, §14).
3. **Bake unlit mid-tone bodies** (albedo luma ≈ .22–.30, no top-lit ramp), correct z per layer, `occ 255` on solids
   only (a parallax-1 layer paints `occ 255` by default: back walls, fixtures and thin parts need `occ 0`, §15),
   emissive bytes on glowing px (walk-through emitters `occ 0`). Every big mass gets relief normals and material at
   three scales (§12) — one flat fill per mass reads as cardboard whatever the light does. Tone patches FOLLOW THE
   STRUCTURE (courses, boards, strata, blocks: §13), built forms get shape normals (§16).
4. **Fill low, key strong.** Start `ambient.near` .10–.20, key 1.1–1.6; target **lit : shadow ≥ 1.7 : 1** on mid
   albedo (tops : undersides 3 : 1 outdoors). Check the `light` and `sun` views.
5. **Bounce**: `gi.sky` .10–.25 outdoors (0 closed); `gi.emissiveGain` so a small emitter's pool reaches its radius
   (a 2 px cap needs ~2.5–3).
6. **Background**: `fog` 20–25 / 45–50 / 70–75 % on BG1 / BG2 / BG3 (bright daylight: less, with `fog.hue`, §4); the
   key lights every far layer — put parts of them in shade with a baked key shade (§12), never with normals turned
   away; a light well (`well` + `sky.glow`) and `shafts` only where a gap lets light in. Nothing time-driven there except
   cloud shadow placed in each layer's own px (`sun.cookie { kind: 'cloud', far }`, §4).
7. **Practical lights**: `'point'` lights per frame, ≤ 8 pool-sized per screen, colour that lifts each material
   along its own ramp (pale warm `[1, .72, .4]`, not deep orange).
8. **Darks, glow**: `toe` (no pure black), `actorLight`, `frame` (flat near-silhouette colour, §15); `bloom`
   threshold .9–1; `litClamp` .42–.7 under lamps so lit surfaces stay under the flame colours, 1–1.1 where sunlight
   falls on white (plaster, sails, pale stone: §14).
9. **Verify**: `shot --view final,light,sun,gi,haze,fog,bloom`; sweep with `--vary`; `rigid.mjs` for scrolling
   scenes; `record --motion` for boil.

**Reading the `light` view.** It shows the light × .5: light 1 (a surface in full light) is mid-light grey, light 2
is white. Px above 2 carry a diagonal hatch whose density is the stop: 1 line in 4 for light 2–4, 2 in 4 for 4–8, 3 in 4 for 8 and more.
Hatch bands = a pool brighter than the scale. A floor hatched everywhere is lit 2–8× everywhere: find the light that
floods it by switching lights off with `--vary`. For a view that never clips, use `lightstops`: every doubling of the
light is one equal step of grey (light 1 ≈ 67 %, 2 ≈ 78 %, 4 ≈ 89 %, 8 white, 1/8 ≈ 33 %), monotone, so two shots can
be compared px by px. Neither is the frame: the frame multiplies by albedo and stops lit px at `litClamp`.

Tune without editing code: every app made with `createApp` merges `?env=<URL-encoded JSON>` into the env, and
`shot.mjs --vary` shoots variants into one labelled sheet:

```sh
node $S/scripts/shot.mjs index.html --out shots/sweep.png --vary base= \
  --vary 'key16={"sun":{"intensity":1.6}}' --vary 'fill10={"ambient":{"near":[0.1,0.1,0.11]}}'
```

## 4. Mood recipes

**Worked settings, not a menu.** A mood is a set of OPERATOR settings, and each block below is one such set that was
run against the shipped engine on a neutral test scene at one frame size. Read them to see which operators carry a
mood and in what proportion; never pick a look from this list, and never take a block's colours, layout or px
numbers: derive the settings from your own brief (§3) and sweep them (`shot.mjs --vary`). Radii and distances are as
at a 360 px short side. In snippets `r` is the renderer, `t` the scene time (`r.time`), `lamps` your light fixtures
and `win` an opening `{ x, y, w, h }`, in world px; `'scene'` is your palette. `well.x` is in FAR-LAYER px (far layer
width = (sceneW − viewW) · parallax + viewW).

### Noon sun — OPEN
High white key, short hard shadows, cool sky fill, pale blue fog. A high sun lights TOPS: `sun.face` puts the faces
that look at the camera in half light so tops, ledges and lit flanks carry the key, and `fog.form` keeps that
modelling on the far planes. It needs forms to light: relief normals with ledges and shade normals on every big
mass, shape normals on built ones (§12, §16) — on flat normals this recipe only darkens the frame.

```js
// recipe: noon
const env = {
  palette: 'scene',
  sky: { top: hexToLinear(0x2c5a9c), bottom: hexToLinear(0xbad6ea) },
  ambient: { near: [0.1, 0.11, 0.14], far: [0.2, 0.23, 0.29] },
  sun: { dir: [0.25, 0.97], color: [1, 0.96, 0.88], intensity: 1.6, wrap: 1, face: 0.45, cast: { floor: 0.2, floorFar: 0.5 } },
  gi: { sky: [0.1, 0.12, 0.16], skyBelow: 0.15 },
  fog: { near: [0.2, 0.25, 0.34], far: [0.4, 0.48, 0.6], start: 0.5, density: 0.9, form: 0.6 },
  bloom: { threshold: 1 },
};
```

*Test* (stepped masses at BG1 / BG2 / BG3 + a block, a column and a dome): the light
view's p90 − p10 over a BG1 mass 0 → 28 and over a BG2 mass 0 → 45 (the 0: without `sun.face`, `fog.form` and ledge normals,
no modelling at all); a BG2 mass in the final frame 15 → 20 with `fog.form` 0 → 0.6. Built props that must show their
form in full sun go `occ 0`: with `occ 255` the play plane's cast shadow puts everything under their own top in shade.

### High-key daylight — OPEN
Bright open air over warm far masses (rock, brick, fired clay): the far planes get lighter with distance but keep
their own hue and their ledges. The plain noon fog turns such masses into pale grey boxes (it mixes every far px toward
one blue-grey); `fog.hue` gives the haze the material's own hue, `fog.form` keeps the key's modelling, and a lower
density keeps the value structure. Forms as in the noon recipe (ledges, `sun.face`).

```js
// recipe: highkey
const env = {
  palette: 'scene',
  sky: { top: hexToLinear(0x2a5c9e), bottom: hexToLinear(0xc4dcee) },
  ambient: { near: [0.16, 0.17, 0.2], far: [0.3, 0.32, 0.36] },
  sun: { dir: [0.3, 0.95], color: [1, 0.97, 0.9], intensity: 1.5, wrap: 1, face: 0.5, cast: { floor: 0.2, floorFar: 0.5 } },
  gi: { sky: [0.12, 0.14, 0.18], skyBelow: 0.15 },
  fog: { near: hexToLinear(0x9ab8d4), far: hexToLinear(0xc4d8ea), start: 0.5, density: 0.8, hue: 0.5, form: 0.7 },
  bloom: { threshold: 0.95, intensity: 1.2, radius: 8 },
};
```

*Test* (warm far masses with ledges at BG1–BG3): far bands' mean chroma 9 → 62, luma
p90 − p10 27 → 34 against a dense pale fog (density 1.1, no hue / form). Build the far ramps with `litRamp(…, { fog,
fogAmount })` per band (§14) so the hued haze has its entries.

### Golden hour — OPEN
Low warm key from one side, long shadows, violet shade, warm haze pouring through the gap in the sky.

```js
// recipe: golden
const SUN = [1, 0.66, 0.36], DIR = [-0.82, 0.57];          // light travels left and down: the sun is low on the right
const env = {
  palette: 'scene',
  sky: { top: hexToLinear(0x4a3050), bottom: hexToLinear(0xe8a888),       // + skyRamp (§10) or the bands jump hue
         glow: { x: 0.8, y: 0.62, radius: 0.5, color: hexToLinear(0xffe0b0), levels: 3, dither: 0.2 } },
  well: { x: 600, parallax: 0.25 },                         // far-layer px
  ambient: { near: [0.1, 0.08, 0.13], far: [0.3, 0.22, 0.28] },
  sun: { dir: DIR, color: SUN, intensity: 1.35, wrap: 0.5, cast: { floor: 0.18, floorFar: 0.5 }, farWell: 1 },
  gi: { sky: [0.12, 0.09, 0.1], skyBelow: 0.1 },
  fog: { near: [0.22, 0.12, 0.12], far: [0.55, 0.36, 0.28], start: 0.5 },
  shafts: { mode: 'parallel', dir: DIR, color: SUN, intensity: 0.3, levels: 2, streak: { contrast: 0.2 },
            sky: 0, glowWeight: 0 },                       // haze on the far layers only, even beams (no round source)
  bloom: { threshold: 0.92, intensity: 1.4, radius: 10 },
};
```

`farWell: 1` keeps the key inside the shafts' well (the far planes beside the gap stay in shade); without a shafts
block the gate is off and every far layer takes the key (the renderer warns once). Far planes lit with NO visible
haze: keep the block at `intensity: 0`, or drop `farWell` and shade parts with a baked key shade (§12). Over a
PAINTED sky the haze adds its own shapes: the round source of the well draws a disc edge and the levels draw arcs round
it (*test*: 64 % of the top sky rows changed by the haze); `sky: 0` leaves the painted
sky alone (2 %) and `glowWeight: 0` makes the beams even instead of a disc.

**Daylight over a layer stack: keep the darks, bake the far light, move the key.** A bright haze lifts every plane's
black to `share × haze colour` (`stack.planes[i].floor`); the default shares are a dusk fog and wash a day scene out
(*test*: dark share 0 % against 8 % in the picture the scene was built from). The gate is `round.mjs`'s `value structure` row (`checks.md` §1).

```js
// recipe: day-stack
const stack = layerStack({ planes: 4, near: 1, haze: { preset: 'day', color: 0xe8c8a0 } });   // floors .10 near … .42 far
const env = stack.apply({                                  // + fog.hue / form .5, keepShade, shadows, cloud shadow, shafts
  sky: { top: [0.2, 0.3, 0.6], bottom: [0.8, 0.7, 0.6] },
  sun: { dir: [-0.82, 0.57], color: [1, 0.7, 0.4], intensity: 1.3 },   // your own fields win over the stack's (below)
  rim: { plane: true, gain: 2 },                           // a LIT PLANE: 2 px where a big mass faces the key; no outline
});
// far planes, in their bake stage: bakeRim(ctx.layers.bg2, { dir: env.sun.dir, color: 0xffd9a0, plane: true, flank: 8 })
// after a frame: r.stats.key = { sun, shadows, cast, cookie, drift, cloud, cookieFar, shafts, rim, farShadow }: what
// the env ASKS of the key (cloud 1, rim 3 here). Whether it is SEEN to move: round.mjs, the `key motion` row.
```

- **Darks.** `haze: 'day'` fits the shares to value floors (`haze.floor: { near, far }` for your own); a stack warns
  when a floor passes `haze.limit` under a bright sky. Framing ink near `0x0c0e19`; shade sides and undersides by
  normals (`scenes.md` §6), and count on about 8 % of the frame under L 0.2 when the reference has it.
- **The key moves, and is SEEN to.** `light: 'day'` (it comes with the preset; `{ cookie, shafts, shadows }` for
  your numbers) sets CLOUD SHADOW on the play plane: `sun.cookie { kind: 'cloud', contrast: .34, scale: 240, speed:
  6 }`, a few large masses in flat levels that slide by whole px, plus shafts at .6 between bg1 and bg3 and cast
  shadows. A dapple at contrast .22 changes 1.4 % of the picture in 12 s: it moves in `stats.key` only. A
  dapple (`kind: 'dapple'`) is leaf light under trees; a sky is cloud. Lamps alone are not "animated light" by day.
- **Cloud shadow on the planes behind.** `layerStack({ haze: 'day', light: { cookie: { far: 0.6 } } })` (or
  `sun.cookie.far` .5–.8 in your env): every background plane shows its own field, evaluated at the px's OWN LAYER
  POSITION, smaller and slower by its parallax and squashed by `farAspect` (3: shadows lying on a sea or a plain).
  It moves in time, never with the camera: `rigid.mjs` passes. The stack still holds a dapple's `far` at 0.
- **What casts.** Only play-band receivers take a per-frame shadow, from px NEARER than them and from play-band
  solids (`occ` ≥ 128, ≤ 192 px toward the light). A hull at `Z.PROP` over a deck at `Z.SURFACE` with `occ 0` casts
  nothing. A figure's shadow needs a lit receiver behind it or `contactShadow` (`scenes.md` §8.25). Planes behind
  take baked shade only: `castKeyShade` + `sun.farShadow` (§12) and `bakeRim`.
- **Low sun.** An `occ: 255` solid is a slab: the key lights `cast.soak` px under its top and leaves the rest in its
  own umbra, and it shades everything `cast.dist` px down-light. Right for ground and ledges; under a sun below
  about 45° it turns a hull, an envelope or a tank grey and puts the whole deck in shade. Paint such a mass with
  `occ: OCC_CAST` (176) instead: it keeps the light its normals give it, is never shaded by its own body, and throws
  its shadow `sun.cast.casterDist` px (48; 24–64) onto what is under and behind it. Keep ground and ledges at 255.
  `sun.cast.self: false` makes every solid behave this way. With slabs under a low sun, also raise `cast.floor` to
  .35–.45 and cut `cast.dist` to about 100. A `'shadow'` view with more than half the play plane dark means a mass
  is shading itself.
- **Rim: a lit plane, not an outline.** `rim: { plane: true }`: an edge that faces the key along x is `round(width ×
  |dir.x|)` px wide, a top `round(width × |dir.y|)` (`width` 2, max 4), and only a mass at least `minThick` px (10)
  thick, into the mass and along the edge, takes it. Posts, poles, crate lips, ropes, nets and grass keep their own
  colour, and the foreground takes none unless you pass `fg`. Far planes: `bakeRim({ plane: true, minThick: 8 })`.
  The line modes stroke EVERY silhouette that faces the light: `rim.line: true` (one solid line, `solid` .5) and the
  plain edge (albedo × colour: dotted on ink) put a cream outline round crates, lattices and the framing ink. Use
  them only for a subject that is drawn outlined.
- **Darks under the day haze.** The preset sets `fog.keepShade` .5 (haze × (1 − k × shade)) and `sun.farShadowAir`
  .35 (the share of shafts and `env.areas` pools that still lands on full shade). Both act ONLY on a background px
  that carries baked key shade, with `sun.farShadow` set: mark door voids, deep undersides and the lee of a mass
  (`paintKeyShade`, `castKeyShade`, `buildWall({ deep: true, keyShade: 1 })`, `cliffFace({ deep })`). Without the
  marks nothing changes, and shafts and sun pools lift the far band back to one mid value (`round.mjs`: FAR BAND).
- **`stack.apply(env)` lays the stack's sun and shafts UNDER yours**, field by field (`sun.cookie`, `sun.cast`,
  `shafts.streak` too). One warning names every field where they differ (`sun.shadowLength 70 (stack: 120)`): read
  it once, it is a list of your overrides. Fog and ambient remain the stack's.

### Interior lamplight — CLOSED
Warm lamps inside, cool daylight through one window (an area light along its sides and sill).

**Back walls are `occ 0`.** A parallax-1 layer starts at `occ 255`, so a back wall painted on it without
`brush({ z: Z.WALL, occ: 0 })` is one big occluder: every lamp in front of it shows a hard star-shaped core and the
wall stays dark (no `soft`, GI or bloom setting fixes it). Back walls, tool panels,
shelves, fixtures and anything the actors stand in front of: `occ 0`. Only the floor, and solids that must cast a
shadow, keep 255. Check `--view occluder`: the back wall must be black. The baker and the renderer both warn (§2).

```js
// run: interior-walls — inside a bake stage (ctx): the back wall first, at occ 0; then the floor, a real occluder
const P = ctx.layers.play;
P.brush({ z: Z.WALL, occ: 0 });                       // back wall: lit by the lamps, blocks nothing
P.rect(0, 0, 640, 300, WALL[3]);
P.brush({ z: Z.SURFACE, occ: 255 });                  // the floor: the one solid here
P.rect(0, 300, 640, 60, FLOOR[2]);
```

```js
// recipe: interior
const env = {
  palette: 'scene',
  sky: { top: hexToLinear(0x9ab8e0), bottom: hexToLinear(0xe0ecff) },        // daylight seen through the window
  ambient: { near: [0.05, 0.045, 0.055], far: [0.12, 0.13, 0.16] },
  fog: { near: [0.35, 0.4, 0.5], far: [0.55, 0.62, 0.75], start: 0.5, density: 1.2 },
  sun: { intensity: 0 },
  gi: { sky: [0, 0, 0], emissiveGain: 2.2 },
  dark: 0.4, darkFar: 0,
  lights: { wobble: 0.3, soak: 40, shadow: 2 },
  bloom: { threshold: 0.9, intensity: 1.6, radius: 10, glow: { gain: 1.8, radius: 8, window: 10 } },
  toe: [0.006, 0.0055, 0.0065, 5], actorLight: [0.12, 0.11, 0.12],
  litClamp: 0.65, emissiveGain: 0.5,
};
// per frame (render): the key lamp is `important` (never faded by the budget when fills are added later)
for (const l of lamps) r.addLight({ x: l.x, y: l.y, color: hexToLinear(0xffb36b), intensity: 1.4, radius: 100, kind: 'point',
  important: l.key, name: l.name });
addAreaLight(r, { shape: 'rect', x: win.x, y: win.y, w: win.w, h: win.h, edges: 'lrb', offset: 2,
  color: [0.55, 0.7, 1], intensity: 0.35, radius: 120 });                     // soft samples on the frame (§7)
// the window's daylight where it lands on the floor (out of the opening's view): a coreless, wide, low-GI pool
r.addLight({ x: win.x + win.w, y: floorY - 10, color: [0.55, 0.7, 1], intensity: 0.6, radius: 90, kind: 'point',
  soft: true, aspect: 0.45, gi: 0.25 });
```

**The dark and shadow knobs in plain words** (every dark recipe uses them):

| knob | what it does | typical |
|---|---|---|
| `dark` | how dark the PLAY PLANE and foreground are where the darkness map says 255 (no map = everywhere): the key, the skylight and part of the fill dim by it; lamps, emitters and pools do not | 0.4 interiors, 0.5 night, 0.85 caves |
| `darkFar` | the same for everything BEHIND the play plane, as one constant (layers there never read the map). Unset = `dark` | 0 = a lit view through a window or a lit far town; 0.2–0.3 night; 1 cave |
| `darkAmbient` | share of the fill that dims with `dark` — the rest is a floor that keeps forms readable | 0.6–0.85 |
| `lights.soak` | how deep a lamp's light reaches INTO the solid a lit px belongs to (the body of a ground or a wall behind its lit edge) | 28; 40 against speckle |
| `lights.shadow` | px over which a lamp fades THROUGH any other solid on the way: small = hard, black shadows; larger = lighter, shorter ones | 6; 2 against speckle on thin parts; 12–16 with figures or props by a lamp |
| `lights.shadowMin` | the least share of a lamp that gets past any solid: the floor of every occluder shadow | 0; 0.25–0.45 when an `occ 255` thing stands near a lamp |
| `lights.penumbra` | a lamp's size for shadows: two more rays to its edges (± penumbra × distance), so an `occ 255` shelf, beam or prop throws a shadow with a half-tone edge that widens away from it, not a stepped hard wedge (3× the march cost) | 0; 0.15–0.25 by any solid a lamp lights past |
| `lights.normal` | how much a surface that faces the lamp gains over one that faces away (bevels, bumps, tilted blocks) | 0.3; 0.4–0.6 on structured walls (§13) |

### Other moods as operator settings

Five more sets, as rows: what the frame needs, and what each operator was set to when it worked. Intensities and
shares are plain numbers; lengths are shares of the frame.

| the frame needs | key | fill near / far | air | local light | shade, bloom, grade |
|---|---|---|---|---|---|
| no readable key: even light from above | `sun.intensity` 0.35, `wrap` 0.9, nearly overhead; `cast { floor: 0.45, floorFar: 0.75, spread: 0.2 }` | 0.3 / 0.45, neutral | `fog.start` 0.46, `density` 1.3, grey | none | `grade { saturation: 0.8, contrast: 0.95 }`; `bloom.threshold` 1.2 |
| dark and open: pools carry the picture | cool, 0.3; `cast { floor: 0.3, floorFar: 0.6 }` | 0.05 / 0.1, cool | `fog.start` 0.55, near black | warm `point` lamps, intensity 1.6, radius about a third of the short side; far emissive px at `emis` ≤ ~60 (§15) | `dark` 0.5, `darkFar` 0.2; a `toe`; `litClamp` 0.55; `emissiveGain` 0.6; `bloom { threshold: 0.9, halo: 0 }` |
| dark and closed: emitters only | `sun.enabled: false` | 0.04 / 0.05; `gi.sky` 0 | none | a plain light at each emitter, intensity 0.5; `gi.emissiveGain` 1.2; `lights.pool { k: 2.4, reach: 1.8 }` | `dark` 0.85, `darkAmbient` 0.85, `darkFar` 1; `toe`, `toeAlbedo`; `litClamp` 0.45 |
| a dense medium lit from above | from above, 0.9, `wrap` 0.7, dapples by `sun.cookie` | 0.1 / 0.2, in the medium's hue | `fog.start` 0.5, `density` 1.6; `shafts` from above the view, `levels` 3, with `streak` | none | the sky band lighter at the top |
| a flash in a dark open frame | 0.25, and + 2.2 for two frames | 0.07 / 0.13 | `fog.start` 0.48, `density` 1.2 | none | `pulse(t, loop, n, …)` drives `sky.gain`, `sun.intensity` and `gi.sky` together (edit the env object in place); `grade.saturation` 0.75 |


## 5. Rigid background light

**Rule.** Behind the play plane every light, haze, sky, fog, GI and dither term is a function of the pixel's own
LAYER position. Nothing there is recomputed per frame from the screen; a background layer may only translate at its
own parallax and be covered by nearer layers. And it must still look lit, not flat. Things may move IN TIME on a
background plane when they are placed in that plane's own layer px: kits and painted art on a `plane`, sliding rows,
cloud shadow with `cookie.far` (§4). `rigid.mjs` fails content that is off its layer, however small (`--max-off`).

**Why.** When the camera pans, screen-space light slides over the layers at the wrong rate and the background
re-forms: patches wobble, beams crawl over hills, contour bands swim through the palette snap. Measured on a
screen-space version: 9–87 % of background px re-formed per pan. Viewers read it as broken. The opposite fix —
no light behind at all — reads as flat cardboard.

**How the engine keeps it:** shafts are frozen once per scene (`setLayers` with fresh layers) by running the pass at a
row of cameras and storing mean + peak per layer px; sky glow and the well are evaluated at the pixel's home camera;
GI behind is the constant `gi.sky × gi.far`; fog height uses the home world y; dither is anchored per layer; the
play plane uses world-space caster, sky and darkness maps.

**What breaks it (your code):**
- anything per frame over background layers that depends on the camera or screen: a glow disc behind a lamp, an fx
  beam in a scrolling scene (*test*: 27.5 % of the layer seen through a window re-formed on a 64 px pan), a sky
  computed in screen px;
- animating any bg field (`shafts` shape, `well`, `sky.glow`, `fog`) — shape changes also re-freeze (up to ~20 ms);
- strong bloom in dark scenes: halos of lamps and of background emitters are world-anchored and slide against the
  layers (§10 has numbers);
- a background layer with parallax exactly 1 (it joins the play plane's scroll class whatever its z).

**What may move over the background:** bloom halos and particles. Draw weather and moving volumes under
`fx.style({ air: true })` (`rigid.mjs` counts it as light; `--air-planes` exempts small placed marks, `--noair` drops it: `checks.md` §4). Gates per layer per pan: re-formed light ≤ 0.30 %,
any change ≤ 7 %. The recipes above (*test*, 64 px pan): light 0–0.06 %, other change 1.5–4.4 % (bloom).

**Check** (scrolling scenes; pans 8 and 64 px; exit 1 on FAIL):

```sh
node $S/scripts/rigid.mjs index.html --out shots/rigid/r.png                 # PASS / FAIL + heat maps (light red)
node $S/scripts/rigid.mjs index.html --cam 200,0 --moves "8;64;0,16" --still # also a still camera 15 ticks apart
node $S/scripts/rigid.mjs index.html --fixed                                  # locked camera: lists what animates
node $S/scripts/rigid.mjs --selftest                                          # proves the check (known-bad mode FAILs)
```

Run it with lamps off AND on. A still, a film or a loop with a locked camera does not need the pan check: use
`--fixed`. Locked camera = layer px are screen px at any parallax; fx air light is fine there.

## 6. Darkness map, gobos, caster rects

**Darkness map** — darkness that belongs to places, in world space:

```js
// run: noon — a dark zone from world x 464 on, feathered over 8 tiles
env.dark = 0.85; env.darkFar = 0;                  // 255 in the map = dark 0.85; the background stays lit
// once, after setLayers: r.setDarkMap(cols, rows, data, { x, y, tile }) — one byte per tile, row 0 = top
const cols = 120, rows = 45, dark = new Uint8Array(cols * rows);   // 8 px tiles over a 960 × 360 scene
for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) dark[y * cols + x] = Math.max(0, Math.min(255, (x - 50) * 32));
r.setDarkMap(cols, rows, dark, { x: 0, y: 0, tile: 8 });
```

- Read bilinearly at each play-plane / foreground pixel's WORLD position; the background uses `env.darkFar` only
  (eased at `darkFarRate` 3.5 / s; 0.5–1 in dark scenes).
- With dk = `dark × map`: the key dims by dk, the skylight share of the GI by dk, the fill by `darkAmbient × dk`
  (default .6: 40 % of the fill survives, form stays). Point lights and emitter GI are not dimmed: they make pools.
  Set `darkFar` explicitly, or the background takes `env.dark` in full.
- The array is NOT copied: mutate it (feather borders over 2–8 tiles; ease a zone over ~1 s) and call
  `setDarkMap` again. `clearDarkMap()` when the scene changes. The map's mean also scales the GI skylight.
- Lit fx (`fx.style({ lit: true })`) dim with the map too.

**Gobo** (lattice, blinds, leaves) — the shadow model cannot cast a lattice (cast shadows march a solid 2D mask: a
band of ribs is solid; depth-offset shadows extrude, they do not project; `sun.cookie` is noise). Use the darkness
map at 1 px per texel with a transmission function, and reuse that function for beams, motes and mist:

```js
// recipe: gobo
const DIR = [0.56, 0.83];                                  // the sun ray (travel direction)
const sunAt = (x, y) => {                                  // 0..1: how much sun reaches world px (x, y)
  const u = x - (y * DIR[0]) / DIR[1];                     // where the ray crosses the roof line y = 0
  const k = ((u % 34) + 34) % 34;                          // rafters every 34 px, 5 px wide
  if (k < 5 || u < 40 || u > 820) return 0;                // rafter or outside the glazed span: shade
  const pane = Math.floor(u / 34) % 5;                     // a few whitewashed / dusty panes
  return pane === 1 ? 0.35 : pane === 3 ? 0.65 : 1;
};
const env = {
  palette: 'scene',
  sky: { top: hexToLinear(0x9ab8e0), bottom: hexToLinear(0xe0ecff) },
  ambient: { near: [0.1, 0.1, 0.11], far: [0.36, 0.34, 0.3] },
  sun: { dir: DIR, color: [1, 0.82, 0.55], intensity: 1.6, wrap: 0.5 },
  gi: { sky: [0.1, 0.1, 0.11], skyBelow: 0.2 },
  fog: { near: [0.4, 0.38, 0.32], far: [0.6, 0.56, 0.46], start: 0.55 },
  dark: 0.9, darkAmbient: 0.1, darkFar: 0,                // dark kills the key where the map says shade, keeps 90 % fill
};
// once, after setLayers: 1 byte per world px (tile 1) over the whole scene
const SW = 960, SH = 360, map = new Uint8Array(SW * SH);
for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) map[y * SW + x] = Math.round(255 * (1 - sunAt(x, y)));
r.setDarkMap(SW, SH, map, { x: 0, y: 0, tile: 1 });
// per frame (render): motes only where the sun reaches (same function: everything agrees)
r.fx.style({ blend: 'add', lit: false, z: 0 });
for (let i = 0; i < 60; i++) {
  const age = cycle(t, 6, 1, i * 0.618), x = 120 + ((i * 97) % 560) + 10 * Math.sin(6.283 * age), y = 80 + ((i * 53) % 220) - 20 * age;
  r.fx.pixel(x, y, 0xfff0c8, 0.55 * sunAt(x, y) * Math.sin(Math.PI * age));
}
```

Caveats: tile > 1 blurs thin bars (bilinear); only the play plane and foreground read it; make the lattice itself
`occ 0`.

**Caster rects** — static solids that objects own (a gate, a hatch) go into the world-space shadow mask so they
shade the play plane on or off screen. Values are copied; call again when the set changes; max 64; movers (lifts)
do not belong here (they shade from the frame while on screen):

```js
// run: noon
// once, after setLayers (and whenever the set changes):
r.setCasterRects(new Float32Array([400, 220, 16, 92,   600, 180, 40, 8]), 2);   // x, y, w, h in world px; null = none
```

## 7. Area lights, landing light and light in the air

**Area light.** One point light at the centre of a big emitter sits inside the emitter's own occluders, is soaked,
and lights nothing. `addAreaLight` spreads point lights round the outline. They are SOFT by default (`addLight`
`soft`): a flat-topped pool with no core, no `bloom.glow` halo and a wide GI disc that fades to its rim. Leave
`samples` out: `autoSamples` puts one per radius × .3 px of lit outline (3–12), so the flat tops overlap into one even
light instead of a row of pools. Put the samples ON the frame (`offset` 0–2, frame `occ 0`).

```js
// run: interior — a round window or backlit disc: soft samples on its frame
// per frame (render):
addAreaLight(r, { shape: 'disc', x: win.x + win.w / 2, y: win.y + win.h / 2, r: 36, offset: 2,
  color: [0.55, 0.7, 1], intensity: 0.5, radius: 150 });
```

Intensity is PER SAMPLE: start at ≈ .55 × a single light's. Every sample counts against the light budget (§2;
`important: true` on the area light keeps all its samples). Bake the emitter's frame / bars `occ 0`. `shape: 'disc'`
takes `r`, `ry`, `arc: [a0, a1]`, `angle`; `weights` scales single samples; `gi` scales each sample's GI share;
`soft: false` gives plain point lights (they need twice the samples).
Arcs on a flat wall are the edges of the pools: give the samples a radius well past the wall's height (the pool's
edge then falls off the wall) and texture the wall (§13). *Test* (a room with a 100 px roof opening, samples on
its lower edge): along the GI row under the opening, (max − min) / mean 0.19 with 3 samples that had a core (three hot
discs) → 0.04 with soft samples (the default).

**Landing light** — daylight from an opening that lands on a floor, a bench or a wall, the opening itself out of view
or far from the patch. Place a SOFT light where it lands: it has no core, so its own position is no brighter than the
plateau round it; `aspect` shapes the pool (.3–.5 flat on a floor, 2–3 a column on a wall), a low `gi` keeps its
bounce from making a hot disc in the GI. Put it a few px above the floor line (in the air in front of the surface).

```js
// run: interior — the light of a roof opening where it lands on the floor, round a figure standing in it
// per frame (render):
r.addLight({ x: 214, y: floorY - 12, color: [1, 0.96, 0.86], intensity: 0.7, radius: 90, kind: 'point',
  soft: true, aspect: 0.45, gi: 0.25 });
```

*Test* (the same room): brightest 3 × 3 at the landing light / mean of the ring round it 3.18 → 2.35 (no white dot
on the figure's legs); peak of the GI view there 246 → 223 and spread wide instead of a 12 px disc.

**Which air-light tool where:**

| where the beam must show | tool | rigid when scrolling |
|---|---|---|
| sky, background layers, through gaps | `env.shafts` (frozen) | yes |
| on a back wall ON the play plane (interior) | a soft fx volume (`fx.plume`, `turn: 'axis'`, `scenes.md` §8.18) or nested `fx.band` levels (below), drawn behind the actors, PLUS a landing light where it lands | no — locked camera only |
| glow round a flame | `bloom.glow` (gain ≤ 2, radius 7–10); small lamps: the table below | yes (world-anchored) |

Shafts composite as haze × smoothstep(zNear .5, zFar .95, z): a back wall at .56 gets ~5 %. Moving the wall to BG1
shows beams but the wall then gets constant background light only (lamps stop lighting it). For interiors with a
locked camera draw beams per frame — at a z just in front of the back wall, so actors and props stand IN FRONT of the
beam (an fx at z .2 is drawn over everyone behind .2):

```js
// run: interior — window beams on the back wall (locked camera): nested lengths = flat levels that fade along the beam
// per frame (render):
r.fx.style({ blend: 'add', lit: false, gain: 1, z: Z.WALL - 0.005 });
const bx = win.x + win.w / 2, by = win.y + win.h / 2, dx = -0.6, dy = 0.8;   // beam axis (unit) away from the window
for (const [len, a] of [[300, 0.014], [230, 0.016], [160, 0.02], [90, 0.024]])
  r.fx.band(bx, by, bx + dx * len, by + dy * len, win.w * 0.7, win.w * 0.7 + len * 0.25, 0xffe6c0, a);
```

Four nested lengths give four flat levels with binary edges, brightest at the opening; more levels at smaller steps
fade it more evenly. Hard edges read as an overlay over a textured wall: there the streaky plume of `scenes.md` §8.18
is the better air. Pair the beam with a landing light where it meets the floor: the beam is the air, the landing
light is the computed light on the surfaces and the actors standing in it. `fx.line` with width is a capsule (round
ends) — use `fx.band` (square ends). A window NEAR the viewer throws a fan, not parallel bands: `shaftFan` gives one
plume per gap between the bars, spread from a virtual source behind the opening; a room seen in perspective is the
one-point stage (`scenes.md` §8.27).

**Glow round emitters lands on the wall.** Bloom spreads an emitter's light a few px round it. Added as a veil, that
glow over a dark wall is one flat colour that hides the wall's texture, and a warm glow over a cool wall sums to a
grey the palette snaps to a grey or violet ramp: a "soap-bubble" disc round every small lamp and a grey-violet ring
round a bright window, which no other bloom knob removes. So 85 % of the glow on a surface px LANDS as light on its
material (`bloom.land` .85: glow × albedo × `landGain` 4, at most 1.5 × the plain add). The bricks round a lamp
brighten in their own hue × the lamp's, the joints stay dark, the window frame keeps its edge. Sky px and emissive px
keep the plain add (glow in the air, glow on the emitter). `land: 0` brings the veil back.

| small emitters (lamps 3–6 px, a string of lights, lit windows) | value |
|---|---|
| `bloom.halo` | 0 (halo .5, radius 10 draws a ~20 px disc round each lamp, *test*) |
| `bloom.radius` | 5–8 |
| emissive byte of the lamp body | 90–130 (230 blooms a 3 × 5 lamp into a pale ~12 px disc, *test*) |
| each lamp's light | `soft: true`, radius 30–40, `gi` 0–.2, intensity .3–.5: the pool on the wall is the glow (a soft light gets no `bloom.glow` halo, so that gain does not matter here) |

*Test* (a dark brick wall, a 130 × 150 window in a dark frame, nine 3 × 5 lamps; `land` 0 → .85):

| measure | veil | landed |
|---|---|---|
| joints in the glow ring round a lamp (brick − joint luma / the bare wall's; a flat disc ≈ 0) | 0.26 | 0.68 |
| joints in the band beside the window frame (wide glow) | 0.87 | 1.06 |

The grey-violet ring round the window became lit bricks, and the frame keeps its square edge.

**Lit fx in the dark.** `fx.style({ lit: true })` multiplies the fx colour by the scene light at that px: ambient +
key + GI. NOT the analytic term of `'point'` lights. So a lit veil, smoke plume or mark goes invisible where the scene
is dark, and a `'point'` light with `gi: 0` does not light it at all. A `'plain'` light's small GI disc shows inside a
lit veil as a bright disc.

| you want | do |
|---|---|
| a mark that must read in the dark (a floating symbol, a speech mark, sparks) | `lit: false`, colour from the palette |
| smoke or fog that glows near lamps and stays dark elsewhere | `lit: true`, `blend: 'alpha'`, `absorb` .3–.5; the lamps need `gi` > 0 (their GI is what lights it) and `soft: true` (a wide GI disc, no bright dot) |
| a veil that sits BEHIND the actors | `z` between the actors and the wall: `z: Z.WALL - 0.01` (z 0 draws over everything) |
| a veil over a dark sky that must still show | `lit: false` with a dark veil tone, or raise `ambient.far` |

## 8. Loops and time-driven light

Time-driven light: `lights.breath` (± .02 over 4.2 s), `shafts.streak.swayPeriod` (24 s) and `breathePeriod`
(6.5 s), drifts `fog.mistSpeed`, `sun.cookie.speed`, `shafts.streak.speed`, shaft noise. A 6 s loop with the
default breath does not close. Set `env.loop` to the loop length: every period snaps to a divisor of it and every
drift stops.

```js
// run: night — a 6 s seamless loop with flickering lamps
periodicEnv(env, 6);                // = env.loop 6: breath / sway / breathe periods snap to 6 / n, drifts stop
// per frame (render): keep the big pool steady (a flickering pool boils a whole wall) and flicker a small light at
// the flame: whole cycles per loop (7, 13, 29), ±8 %
for (const [i, l] of lamps.entries()) {
  const k = 1 + 0.04 * wave(t, 6, 7, i * 0.3) + 0.025 * wave(t, 6, 13, i * 0.7) + 0.015 * wave(t, 6, 29, i * 0.1);
  r.addLight({ x: l.x, y: l.y - 2, color: hexToLinear(0xffc890), intensity: 0.4 * k, radius: 60, kind: 'point' });
}
```

Checks: `shot.mjs --t 0` and `--t 6` byte-identical; `record.mjs --twice`; `record.mjs --motion` (seam = last→first
change, close to the per-frame changes; a flickering lamp over a wall shows as a solid hot area). *Test* (night, 6 s):
default breath → t 0 ≠ t 6, seam 453 px = 20 × the mean change; with `periodicEnv` → t 0 ≡ t 6, seam within the
frame-to-frame range. For films, every motion is a pure function of `r.time` (`core/period.js`: `cycle`, `wave`,
`pulse`, `loopWind`, `loopParticles`).

**A flash that stays local** (a muzzle, a spell, a forge burst, a lightning strike on the play plane). A light whose intensity swings feeds the GI,
and its bounce reaches the whole room: every far px near a palette boundary flips with it, which reads as speckle and
boil far from the source. Split it: a STEADY light carries the GI, the FLASH part has `gi: 0` (analytic term only,
local by construction: it reaches 2 × radius), and the bursting pixels of the emitter glow without feeding the light
(Batch style `emisGI: 0`) while a steady core of it keeps its GI footprint:

```js
// run: interior — a burst that flashes twice a second (t = scene time)
const S_CORE = makeStyle({ z: Z.PROP - 0.01, occ: 0, emis: 255, emisGI: 30, outline: null, shade: 'flat' });
const S_BURST = makeStyle({ z: Z.PROP - 0.012, occ: 0, emis: 255, emisGI: 0, outline: null, shade: 'flat' });
// per frame (render):
const flash = 0.5 + 0.5 * wave(t, 2, 1);
r.batch.style(S_BURST); r.batch.ellipse(src.x, src.y, 14, 4 + 4 * flash, 0, 0xffe0a0);       // the bursting part: no GI
r.batch.style(S_CORE); r.batch.ellipse(src.x, src.y + 1, 12, 3, 0, 0xffa040);                 // a steady core: steady GI
r.addLight({ x: src.x, y: src.y - 6, color: hexToLinear(0xff8a3a), intensity: 0.7, radius: 150, kind: 'point' });
r.addLight({ x: src.x, y: src.y - 6, color: hexToLinear(0xff8a3a), intensity: 0.9 * flash, radius: 150, kind: 'point', gi: 0 });
```

*Test* (the room of §7, breath 0): px changed between the flash's peak and its rest on the far side of the room
0.31 % → 0.00 % (the GI view does not change at all); its own side still swings (67 %). Check with
`record --motion`: the far wall must stay out of the motion map.

## 9. Quality tiers and cost

| tier | GI | use |
|---|---|---|
| `high` (default) | radiance cascades, 1 px probes, 5 cascades | the reference look; captures |
| `med` | the same on 2 px cells (≈ ¼ of the GI cost) | weaker GPUs |
| `low` | analytic: ≤ 32 lights with soft shadows + a blur of emissive px | integrated / software GPUs |

Frozen shafts (marched once per scene) and bloom do not change with the GI tier, so the tiers read as one picture.
Switch with `?q=high|med|low|auto`, `r.setQuality(q)`, `r.setAutoQuality({ floor: 'low' })` (AUTO steps down after
two slow 120-frame windows: > 10 % of frames over 18.5 ms), or `await r.calibrate({ budgetMs })`. Measure with `r.bench({ frames: 24 })` (GPU ms per pass by
subtraction; pause the loop first).

Measured with `r.bench()` at 640 × 360 (ms per frame, GPU), three test scenes:

| scene | high | med | low | where the time goes |
|---|---|---|---|---|
| daylight, 3 point lights (recent laptop GPU) | 1.1 | 0.7 | 0.5 | GI 0.8 / 0.4 / 0.2, sun 0.07, bloom 0.06 |
| night, many background emitters | 2.3 | 1.6 | 0.6 | GI 1.9 / 1.2 / 0.2 |
| interior, lamps + area light | 1.8 | 1.4 | 0.9 | GI 1.0 / 0.6 / 0.2, base 0.4 (on `low` the analytic lights dominate) |
| daylight, software rasteriser (SwiftShader) | ~107 | ~41 | ~28 | GI 91 on high: use `low` + AUTO |

GI cost grows with emitters and lights in view; frozen shafts cost ≤ 0.02 ms per frame.

Once per scene: palette LUT 35–70 ms (`r.preloadPalette(name)` early; cached per palette), frozen shafts 3 ms for a
one-screen scene and up to ~20 ms for a long scrolling one (hold a fade on `r.lightPending`), GI sky map over a few
frames. Captures call `r.settle()` first (GI history); scripts do this for you.

## 10. Pitfalls, with numbers

Numbers marked *test* were measured on the recipes above (640 × 360); the others were measured on other scenes.

| problem | cause | fix |
|---|---|---|
| **contour rings** round lights, sky glow, haze | a smooth falloff through the palette snap draws closed contours | on big walls: material texture first (§13); then `lights.wobble` .1–.4 + `lights.dither` ≤ .02 (defaults .4 / .02; 0 / 0 = rings); standing lights `levels 0` (`levels 3` = hard concentric discs, *test*); moving (spark) lights 3 flat levels; `sky.glow.levels 3` (`0` = a stack of contour rings, *test*); `shafts.levels 3` |
| **camouflage blotches** on a big lit wall | a flat wall + wobble: the bent contours are the only shapes on it; or tone patches from a free noise threshold (`valueNoise(x, y) > t`): round blobs whatever the wall is made of | texture that follows the structure: patterns with joints, `textureStep` (aligned by default, `{ block }` on a pattern), `patchStep`, `blockNormal`; `wobble` .12, mix ramps (§13) |
| **a mass reads as a flat cut-out** in daylight | one albedo, flat normals: the key light has nothing to model | `reliefNormals` + `sun.wrap` .9–1 (§12) |
| **noon flattens everything** | a high key adds the same light to every camera-facing px (N·L ≈ 0 for a vertical face), and the fog washes what is left | the noon recipe (§4): `sun.face` .35–.5, `fog.form` .6, relief with `ledges`, `shadeNormals`, lighter albedo; *test*: light-view spread over a far mass 0 → 28–45 |
| **bright dots round an area light** | plain point samples on a bare wall: each one's hot core and `bloom.glow` halo; too few samples for the outline (a row of pools, arcs on the wall) | soft samples (the default) on the frame, `samples` left to `autoSamples`, radius past the wall height (§7) |
| **a hot dot or disc where light lands** | a plain point light placed on a floor or a wall to stand for light from an opening: its core (and its GI disc) sits on the surface | `soft: true` (no core), `aspect` for the pool's shape, `gi` .2–.5 (§7 landing light) |
| **a flash speckles the whole room** | an emitter whose intensity swings feeds the GI: its bounce reaches every wall, which flips at palette boundaries | steady light for the GI + the flash part with `gi: 0`, bursting px `emisGI: 0` (§8; *test* far side 0.31 % → 0 % px changed) |
| **a black cone** or a **stepped hard wedge** behind a figure, shelf or prop by a lamp | `occ 255` near a point light: the light fades over `lights.shadow` (6) px of solid, so ~20 px of body stops it; one ray per px gives a 1 px stair edge | `occ 0` for figures, with `contactShadow` / `wallShadow` for their shadow (characters.md §4, §18); for solids that must block: `lights.shadow` 12–16 + `lights.shadowMin` .3–.45 (*test*: shadow / lit side 0.24 → 0.42) + `lights.penumbra` .15–.25 (a half-tone edge that widens away from the solid) |
| **a translucent fx shadow or darkening vanishes** | below ~.35 alpha a dark fx over a lit wall moves the colour less than the gap to the next palette entry: the snap puts it back | alpha ≥ .5 for shadows (`wallShadow` default .55); a time change by `createToneClock` / `blendEnv`, not a dark rect (§17) |
| **things just behind the play plane go dark** | past z .58 (`behind`) a px gets no point light and only the constant background GI | z .565–.575 (the gap band: lamps and GI reach it, it neither occludes nor emits into the light) or a little `emis`; §15 (*test*: mean luma 22 → 45) |
| **a silhouette in a lit window turns orange** | painted in a mid tone at the pane's depth: the lamps and the pane's own GI light it | paint it in the darkest step of its ramp (light × near-black stays near-black); §15 (*test*: chroma 142 → 50) |
| **the palette passes 256** / lit areas snap to strange hues | too many mix steps, or the mix ramps miss the steps a plane really paints | `paletteBudget(spec)` before the page runs; slice each ramp to body ± 2 OF THE STEPS YOU PAINT (§14) |
| **air over a saturated sky snaps to grey / lilac / mauve** | shaft haze, fog or a glow over a deep sky or water makes in-between colours the palette lacks | `airRamps(behind, env, o)` (§14); `veilTones` for fx volumes |
| **hue-jumping bands** in a sky | the env sky is a linear-rgb lerp top → bottom; in-between colours missing from the palette snap to unrelated ramps (violet / brown / pink stripes in a dusk sky, a dark red band in a blue night sky, *test*) | put the lerp's own colours in the palette (snippet below), or build the sky on a z 1.0 layer (`skyGradient`, `scenes.md` §8.9) |
| **hue shift under coloured light** | additive warm light / haze over cool material snaps to unrelated tan / khaki entries | a palette ramp per light colour × material mix that covers big areas (5–7 steps): `mixRamps` / `litRamp` (§14) |
| **painted sky fogged** to the fog colour | a sky layer at z < 0.97 is a lit, fogged far layer | paint skies at z ≥ 0.97: such px are written as byte 255 = sky (§15) |
| **lamps light nothing** past a wall / counter; **hard star-shaped cores** round every lamp or fill in a room | parallax-1 layers paint `occ 255` by default: a back wall painted there blocks every light in front of it | `occ 0` on back walls, counters, decks behind actors (§4 interior, §15). The renderer names a light that sits inside a solid; the baker warns at ≥ 8 % back-wall px at occ 255 |
| **tiny far lights bloom into discs** | a 1–2 px emitter over `bloom.threshold` gets a ~11 px halo | §15: emis ≤ ~60, or plain albedo on the sky layer |
| **the far layers take no key** | `sun.farWell` > 0 with a shafts block: only the haze's well takes the key | `farWell` 0 (without a shafts block the gate is off anyway, one warning). A well with no visible haze: shafts `intensity: 0`. Shade part of a band: §12 key shade |
| **a shaded part of a far mass is one flat value** | normals hand-set to face away from the key: the key goes, and so does every facet the relief had | `castKeyShade` / `paintKeyShade` + `sun.farShadow`, and `ambient.form` (§12) |
| **discs and arcs in the haze over a painted sky** | the haze is added over sky px too, and the well's round source plus the levels draw its edges there | `shafts.sky: 0`, `glowWeight: 0` (even beams), levels 2 (§4 golden; *test* sky px changed 64 % → 2 %) |
| **far masses go to pale grey boxes in bright daylight** | dense pale fog mixes every far px toward one colour: hue and value structure go | the high-key recipe (§4): density ≤ .8, `fog.hue` .4–.6, `fog.form` .6–.7, ledges (*test*: far chroma 9 → 62) |
| **sky glow levels over a painted sky** | a `sky.glow` block (levels default 3 with it) rebuilds the sky px from env numbers. Only px that still hold the sky pass's OWN gradient are rebuilt: a painted sky layer and anything drawn on the sky plane (clouds at `Z.SKY`, a `createCloudDrift` on a z 1 plane) keep their albedo | over a fully painted sky the block does nothing useful: drop it or set `levels: 0`; where the painted sky leaves gradient px open, the levels show there |
| **boil** (still frame flickers) | time-varying light re-snaps every frame: flickering or flashing emitters feeding the GI (§8 flash), a DAPPLE `sun.cookie` with speed > 0 (it morphs), lamp flicker over big walls (±13 % flicker changed 5.6 % of the frame every frame) | flicker ≤ ±5 % smooth, or ≤ ±10 % in a few steps per second; `emisGI` constant for flickering emitters (flicker in composite / bloom only); a dapple's speed 0 (a moving key is `cookie.kind: 'cloud'`, which translates by whole px: §4); target ≤ 1 % of the play plane per 0.25 s at rest; find it with `record --motion` |
| **soap-bubble halos**, a **grey / violet ring** round a lamp or a window over a dark wall | the glow added as a flat veil (`bloom.land` 0): it hides the wall and sums to a grey the snap sends to a grey ramp | keep `bloom.land` .85 (the default: the glow lands on the surface, §7). Still a disc: `bloom.halo` 0, radius 5–8, lamp emissive 90–130 (`halo .5, quant .08` = a flat ~30 px disc round a 4 px lamp, *test*) |
| **a lit fx vanishes** in the dark (smoke over a night sky, a symbol floating in a dark corner) | `lit: true` multiplies by ambient + key + GI there — not by point lights' analytic term | `lit: false` for marks; lamps with `gi` > 0 for a veil that should glow near them (§7) |
| **bloom sliding over a dark background** | bloom halos of play-plane lamps and of background emitters (lit windows) are world-anchored, not layer-anchored | night *test*: intensity 1.8 / radius 10 → 8–12 % of background px changed per 64 px pan (rigid FAIL); intensity 1.2, radius 6, halo 0, `emissive .3`, glow gain 1.4 / radius 6 → 5–7 % (PASS) |
| **murk** (crushed darks) | no toe in a dark scene | cave *test* without toe: 62 % of px in the dark plane, 45 % of 8 × 8 blocks dead. Add `toe` ≈ the LINEAR value of the second-darkest step of your dark ramp (≈ .004–.01) with K 5, `toeAlbedo [.3, .014, 0]`, `darkAmbient` .6–.85, `actorLight` |
| **one flat slate** instead of darks | toe too high | cave *test* toe .016 (K 5): flat share 2 % → 56 %, colours 21 → 15; a dusk frame went one grey at K 5. Add the toe last, small |
| **checker / stipple** | wide ordered dither at 1× (fires in dark mid-tones) | `grade.dither` 0–.06 (.4 = stipple on every wall, *test*), `ditherFar` 0, `lights.dither` ≤ .02; shadows are flat levels, never dithered |
| **flat light** | light painted into albedo, fill too high | lit : shadow 1.2–1.4 : 1 reads flat; aim 1.7–2 : 1 (sunlit interior: ambient .25 / sun 1.15 → flat; .09–.12 / 1.6 → right). The `light` view must show the picture's structure |
| **flat light, by the numbers** | the fill carries the picture: lit and shaded sides sit under a stop apart, pools do not read | `round.mjs` measures the `light` view over the play band: `light range` = log2(p90 / p10) in stops, `ambient share` = p10 / p90. Under 0.9 stops (a floor over 54 % of the key) the light lever moves first. Measured: lamp-lit rooms 2.5–5.4, exteriors 1.3–2.9, a high-key desert 1.04; flat-lit test pages 0–0.5. Lower `ambient.near`, raise the key, keep form in the shade with `ambient.form` and the toe |
| **the fill is over the ceiling** | `ambient.near` past half of the key (the sun + the strongest light of the frame) | `stats.ambientCeiling` holds fill / key while it is past 0.5 (0 = fine; the round prints it). `ambient.ceiling: true` adds one console line per scene while you light; fill 0.05–0.3 of the key |
| **a light that lights nothing** | the light sits inside its own emitter's occluders (one point light in a 190 px backlit disc) or its fixture (a lamp cap with `occ 255` throws dark wedges, *test*) | area-light samples outside the outline; fixtures / frames / bars `occ 0` |
| **speckle** (lone px) | point-light occlusion marching through teeth, rails, rungs | thin parts `occ 0`, `lights: { shadow: 2, soak: 40, dither: 0 }`, `grade.dither 0`: isolated px 3.6 % → 2.3 %; find them with `look.mjs --maps` |
| **lit surfaces snap to the flame colour** | non-emissive light above the hot palette entries; deep saturated lamp colour (55–70 % of lit px became one entry) | `litClamp` .42–.7; pale warm lamp colour `[1, .72, .4]` so each material climbs its own ramp; `warmCap` |
| **warm light on white goes grey or lavender** (plaster, a sail, pale stone under a low sun) | `litClamp` .7 stops white at a light grey (hue kept, value capped); a cool-tinted white albedo; no palette entries for white × the key, so the snap takes the nearest pale sky or haze entry | `litClamp` 1–1.1, a NEUTRAL white ramp, `litRamp(white, key, { litClamp })` in the palette (§14). *Test* (a white peak under a low warm sun): R − B of a lit white peak −2.6 → +5.0 |
| **dim warm-lit darks snap to a cool hue** | a dark material under a small warm light has no lit-dark entries; the snap takes the nearest dark of a sky or night ramp | a `litRamp` per emitter colour × dark material from its darkest steps (`from: 0, to: .5`, §14) |
| **silhouettes turn brown** near strong lights | thin dark bars receive the rim light | bake them in steps 0–1 of their ramp |
| **back wall ignores `ambient.near`** | fill is blended by z: WALL gets 42 % of `far` | move `near` and `far` together, or set `ambient.bg1..3` for bands |
| **background darkens with a darkness map** | without `darkFar` the background follows `env.dark` in full | set `darkFar` explicitly (0 = lit background, *test*) |
| **lights fade out**, the key lamp goes out when a fill is added | more than `lights.budget` (12) analytic lights per view: the last in rank (distance from the view centre − radius) fade | `important: true` on the key light; count area samples; ≤ 8 pool-sized lights per screen; `budget` ≤ 16. The renderer names each faded light once; `stats.lightBudget` (§2) |
| **tint everywhere** | tinted fill / `grade.tint` shifts every material (a green fill turned rust green-brown) | keep fill and tint near neutral; take hue from albedo, fog, sky, emitters |

Sky ramp that matches the env gradient (call it wherever you build the palette):

```js
// run: golden — the env sky gradient is a LINEAR-rgb lerp top → bottom: put exactly those colours in the palette
const skyRamp = (top, bottom, n) => Array.from({ length: n }, (_, i) =>
  rgbToHex(...top.map((c, k) => linearToSrgb(c + (bottom[k] - c) * (i / (n - 1))))));
registerPalette('scene', [...getPalette('scene'), ...skyRamp(env.sky.top, env.sky.bottom, 8)]);
```

## 11. LightEnv field reference

All optional; colours LINEAR. **For**: E open/exterior · I closed/interior · N night/dark · L loops · **bg** = shapes
light behind the play plane: keep it constant (never animate it). Ranges are where good frames have landed.

**Palette + grade**

| field | default | meaning | range · for |
|---|---|---|---|
| `palette` / `paletteB` / `paletteMix` | null / null / 0 | registered palette (or a stable colour array; null = no snap); second palette and cross-fade 0..1 | 24–96 colours |
| `grade.exposure` / `contrast` / `saturation` | 1 / 1 / 1 | before the shoulder / about 0.5 sRGB / 0 = grey | .8–1.2 / .9–1.1 / .75–1.1 |
| `grade.tint` | [1,1,1] | multiplies the image (shifts every material) | ~neutral |
| `grade.shoulder` | .6 | identity below, soft roll-off to 1 above | .5–.8 |
| `grade.dither` / `ditherFar` | .03 / 0 | dithered seam between two palette entries; behind the play plane (bg) | 0–.06 / 0 |
| `grade.bands` | 0 | > 0: light quantised to that many bands | 0 |

**Sky + well** (all bg)

| field | default | meaning | range · for |
|---|---|---|---|
| `sky.top` / `sky.bottom` | [.03]×3 / [.05]×3 | sky gradient, unlit, linear lerp | in the palette · E |
| `sky.gain` | 1 | sky brightness (flashes) | .5–1.5 |
| `sky.glow {x, y, radius, color}` | .5, .1, .6, black | glow blob: x, y view fractions, radius of view height; colour > 1 = HDR (bloom eats thin bars in front of it) | radius .45–.6 · E |
| `sky.glow {levels, dither, radiusY, ramp}` | 3 with a glow block else 0; .2; = radius; – | glow as 1–4 flat levels, layer-anchored dither seam, ellipse, colour per level; levels > 0 REBUILDS the sky pass's own gradient px (painted sky px and kits on the sky plane keep their albedo) | levels 3 · E |
| `well {x, y?, parallax}` | –, –, .25 | anchors the glow / shaft source in FAR-LAYER px (y for vertical scrolling) | one per sky gap · E |

**Fill + key**

| field | default | meaning | range · for |
|---|---|---|---|
| `ambient.near` / `ambient.far` | [.3]×3 / [.4]×3 | fill at z FRONT → at the last background band | near .05–.3, far .1–.45 |
| `ambient.bg1` / `bg2` / `bg3` | – | a background band's own constant fill (bg) | |
| `ambient.form` | 0 | the fill models normals: a facet facing up gets (1 + form) of it, facing down (1 − form); the form a mass keeps where no key reaches (rigid) | .4–.7 with relief |
| `fgLight` | .1 | share of key / GI the foreground nearer than .18 gets (rising to full at .28) | 0–.2 |
| `sun.enabled` / `sun.dir` | true / [.35, .94] | key on; direction the light TRAVELS (x right, y down) | E: mostly down; I / N: off or weak |
| `sun.color` / `sun.intensity` | white / 1 (.6 without a sun block) | key light | 0–1.6 |
| `sun.wrap` | .6 | normal wrap of the key (face + wrap·N·L); with relief normals (§12) it is how much the key models a mass | .3–.9; relief: .9–1 |
| `sun.face` | 1 | share of the key a CAMERA-FACING px gets; a facet tilted away gets face × its own nz (rolls into shade). < 1: tops, ledges and lit flanks carry the key, faces sit in half light | noon .35–.5 · E; 1 elsewhere |
| `sun.shadowLength / softness / bias / slack / maxDist`; `casterMin / casterClamp / farFade / shadowStrength` | 90 / .5 / .012 / .75 / 48; .24 / HERO / [WALL+.015, bgStart] / 1 | depth-offset shadows (shadow ≈ z gap × shadowLength px; needs ≥ 3 z bytes of gap); who casts | defaults |
| `sun.cast {dist, floor, floorFar, near, spread, soak, topDist}` | 160, .2, .55, [40,88], .06, [2.5,6], = dist | play-plane cast shadow: umbra level near / far from the caster, ray fan | floor .18–.45 |
| `sun.cast {casterDist, self}` | 48, true | FORM CASTERS: a play-plane solid painted `occ: OCC_CAST` (176) keeps its own light (never shaded by its own body) and throws its shadow `casterDist` px. For a hull, an envelope, a tank, a boulder; ground and ledges stay 255. `self: false` = every solid (§4 "Low sun") | casterDist 24–64 |
| `sun.cast.actorDist` | none (`keyLight` sets 24) | px a MOVER throws its shadow: everything the frame drew that is not the play layer's own px (a figure, a carried prop, a batch-drawn platform). Caps the depth-offset shadow and the cast march alike; the scene's own relief keeps `shadowLength`, `maxDist` and `cast.dist` | 16–32 |
| `sun.cookie {scale, contrast, speed, coverage, softness, wind, fps, far}` | 140, 0 (off), 0, .55, .5, [1,.25], 12, 0 | dappled patches (leaf light); contrast > 0 turns on; a dapple with speed > 0 morphs and boils (cloud shadow, the next row, slides instead) | contrast ≤ .3, speed 0 |
| `sun.cookie {kind, aspect, farAspect}` | 'dapple', 1.5, 3 | `kind: 'cloud'` = CLOUD SHADOW, the key that is SEEN to move: large masses (`scale` px wide, `scale / aspect` tall) in flat levels that translate by whole px (`wind` × `speed`). With `far` > 0 the planes behind show it too, each at its own layer position, scale and speed (rigid). `stats.key.cloud` | contrast .3–.45, scale 200–300, speed 4–10, far .5–.8 |
| `sun.farWell` / `farWellRange` | 0 / [.05, .35] | > 0 with `shafts`: background gets the key only where the frozen haze amount passes the range (the well); 0 = everywhere; no shafts block = gate off (warned) (bg) | 0; 1 with a well |
| `sun.farShadow` | – (off) | key share left in a baked key shade: behind the play plane the occ byte is how deep a px sits in the key's shadow (`castKeyShade`, `paintKeyShade`, §12) (bg) | .1–.25 |
| `sun.farShadowAir` | 1 | share of the shafts and area pools that still lands on a background px in FULL baked key shade (needs `sun.farShadow`): at 1 they lift the shade back to the plane's mid value (bg, rigid) | .2–.5; `haze: 'day'` sets .35 |
| `litClamp` | .7 | the brightest channel of non-emissive light; the colour is scaled whole (hue kept) | .42–.7 lamps; 1–1.1 sunlit white |
| `warmCap {clamp, knee, ratio}` | off (.45, .6, [1.15, 1.6]) | warm light stops at clamp through a shoulder | warm lamp scenes |
| `emissiveGain` | .5 | self-brightness: albedo × emis × 4 × gain | .25–1 |

**GI (bounce, emitters, skylight)**

| field | default | meaning | range · for |
|---|---|---|---|
| `gi.intensity` | 1 | scale of bounce + emitter light | .6–1.4 |
| `gi.emissiveGain` | 1 | how strongly emissive px light the scene | 1–3 (small emitters more) · N I |
| `gi.bgGain` | .3 | emitters on background layers, relative | |
| `gi.lightGain` | .35 | `addLight` disc gain | |
| `gi.sky` / `gi.skyBelow` | [0,0,0] / 1 | skylight radiance; share from below | E .1–.25, skyBelow .1–.3; closed 0 |
| `gi.far` | .55 | constant GI behind the play plane = sky × far (bg) | |
| `gi.absorption / bounce / solidDepth / emitMin / opaqueAt / emitterOpacity / bgOpacity` | .008 / 1 / 4 / .02 / .5 / .1 / 0 | transport | caves: absorption .012, solidDepth 6–12 |
| `gi.depthFalloff / normal / dirSign`; `cadence / cadenceFrom / lowPool / edgeFade` | 2 / .7 / 1; 2 / 0 / 1 / 0 | GI behind the wall, normal response; perf knobs | defaults |

**Fog + haze** (all bg)

| field | default | meaning | range · for |
|---|---|---|---|
| `fog {near, far, density, start}` | [.21]×3, [.52]×3, .825 (0 without a block), .46 | depth fog behind the play plane: f = 1 − e^(−2·density·d²), d = (z − start)/(1 − start); defaults → 24 / 48 / 70 % at BG1 / BG2 / BG3 | start .46–.6 |
| `fog.hue` | 0 | share of the material's own hue the fog colour takes (luma kept): warm masses stay warm in bright haze (rigid) | .4–.6 high-key · E |
| `fog.form` | 0 | share of the key's MODELLING (lit facets above a flat face, shaded ones below) kept through the depth fog; a function of the px's own normal and depth (rigid) | .4–.7 with relief behind · E |
| `fog.keepShade` | 0 | share of the haze taken off a background px in FULL baked key shade (needs `sun.farShadow`; door voids, deep undersides): the darks of a far plane survive a daylight haze (bg, rigid) | .4–.7; `haze: 'day'` sets .5 |
| `fog {heightFalloff, baseY, heightRange, mist, mistScale, mistSpeed, mistFps, emissiveCut}` | 0, view bottom, view height, 0, 90, 6, 10, 0 | height fog; quantised mist noise; far emitters cut through the fog | mist ≤ .05 · L: speed stops |
| `shafts.enabled / mode / dir / origin` | on when a block is given / auto / sun.dir / – | god rays: parallel (`dir`) or radial (`origin`, screen fractions, may be off-screen) | E, deep medium |
| `shafts.color / intensity / gain` | [1,1,1] / .75 / 1 | haze colour and strength | .3–1 |
| `shafts.sky` | 1 | share of the haze added over sky px | 0–.2 over a painted sky |
| `shafts.decay / density / zNear / zFar / zFrame` | .985 / 1.5 / .5 / .95 / .2 | march reach; volume depth range | decay .96–.99 |
| `shafts.occlusion / midOcclusion / softness / sourceDepth / farGain / glowWeight / skyLum` | .4 / .15 / .4 / 20 / .9 / 1 / 0 | volume definition | farGain 0 in interiors |
| `shafts.source {x, y, radius, radiusY, power}` / `sources[≤2]` | from sky.glow | bright source; radiusY ≫ radius + power 2 = flat-topped column | |
| `shafts.streak {scale\|count, contrast, speed, parallax, sway, breathe}` | {36, .26, 0, .1, 0, 0} | beam structure (frozen at t = 0) | contrast ≤ .3 |
| `shafts.levels / levelTop` | 3 / .9 | flat levels, binary beam edges at full res | 3 |
| `shafts.peak / peakNear / peakRange`; `noise / motes / fps / anchor / overlay` | 1 / 1 / [.45, .95]; 0 / 0 / 12 / world / – | frozen resolve (mean vs brightest per layer px); `overlay: 'far'` = KNOWN-BAD mode for testing rigid.mjs | defaults |

**Bloom**

| field | default | meaning | range · for |
|---|---|---|---|
| `bloom.enabled / threshold / knee / intensity` | true / .95 / .5 / 1.6 | glow source and strength | threshold .9–1.2, intensity 1–3 |
| `bloom.radius / halo / tight / emissive / sky / max / gain` | 10 / .1 / 1.4 / .8 / .1 / 6 / 1 | shape; `emissive` = how much emissive bytes bloom | halo ≤ .1; N: radius 6, emissive .3 |
| `bloom.quant / hyst / half / dither / ditherFar` | .05 / .2 / 0 / 0 / 0 | glow as flat levels with hysteresis | quant .05 |
| `bloom.land / landGain / landMax` | .85 / 4 / 1.5 | share of the glow that lands on a surface as light on its material (× albedo × landGain, ≤ landMax × the plain add); sky and emissive px keep the plain add | .85; 0 = a flat veil (§7) |
| `bloom.glow {gain, radius, window, threshold, knee, points, step, stepDither}` | {1.8, 8, 10, .02, .04, true, 0, 0} | smooth halo round `'point'` lights' emitters: a flame's presence in the air | gain ≤ 2, radius 6–10 |

**Analytic lights** (`addLight` kinds point / spark / glow; pools)

| field | default | meaning | range · for |
|---|---|---|---|
| `lights.enabled / k` | true / 3 | surface term on/off and strength | k 2–4 |
| `lights.falloff / cutoff / steps` | .55 / 2 / [[.635,1.1],[.32,.42],[.15,.15]] | u = e^(−d/(falloff·radius)) → value through steps; cut at cutoff·radius | |
| `lights.levels / fade` | 0 / .4 | flat levels (0 smooth, −1 three hard steps) | 0 for standing lights |
| `lights.color / tint / tintNear` | own / [1,1,1] / [1,1,1] | one colour for every point / spark light; multiplier; tint near the light | |
| `lights.soak / shadow / free / normal / stride` | 28 / 6 / 3 / .3 / 2 | soak: how deep light reaches INTO the solid a lit px belongs to; shadow: px over which it fades through OTHER solids (bigger = lighter shadows); free: px passed for free; normal: gain of a surface facing the light (plain words: §4 interior) | speckle: shadow 2, soak 40; props by a lamp: shadow 12–16 |
| `lights.shadowMin` | 0 | least share of a point light that passes other solids: the floor of every occluder shadow | .25–.45 by `occ 255` things |
| `lights.penumbra` | 0 | ± share of the distance the shadow rays fan to the light's edges: half-tone shadow edges (3× march cost) | .15–.25 |
| `lights.dither / wobble / wobbleScale` | .02 / .4 / 9 | dither seam; world noise that bends contours (0/0 = rings) | ≤ .02 / .1–.4 |
| `lights.breath / breathPeriod / arrive / budget` | .02 / 4.2 / 9 / 12 | swell ±share over s; ticks to come on; lights in full (`important` lights first, §2) | L: `env.loop` or breath 0 |
| `lights.spark {k, reach, lit, self, levels, dither, wobble}` | {.5, 1.5, .12, .2, 3, .1, .35} | carried light; weak on the HERO band | levels 3 |
| `lights.glow {k, reach}` | {1, .6} | kind `'glow'` | |
| `lights.pool {enabled, k, reach, min, own, normal, levels, dither, wobble}` | {true, 2.2, 1.8, .2, true, .55, 0, 0, = wobble} | `'plain'` lights as pools once the scene is dark | N: k 2–2.5 |

**Darkness, darks, time**

| field | default | meaning | range · for |
|---|---|---|---|
| `dark` / `darkGain` | 0 / 1 | darkness of play plane + foreground (× darkness map) | N .4–.95 |
| `darkAmbient` | .6 | share of the fill that dims with darkness (rest keeps form) | .6–.85; gobo .1 |
| `darkFar / darkFarGain / darkFarRate` | = dark / 1 / 3.5 | constant darkness behind the play plane, eased per s (bg) | set it explicitly with a map |
| `toe` | – | [r,g,b] darkest lit tone (soft max) or [r,g,b,K] fading lift | N: .004–.01, K 5 |
| `toeAlbedo` | – | [gain, refLuma, low]: dark keeps black-on-black form | [.3, .014, 0] |
| `actorLight` | – | least light an actor-band px (HERO … ACTOR) receives | ≈ open-shade level |
| `frame` | – | [r,g,b] or `{ color, z }`: EVERY px nearer than z (default .18: NEAR, FORE) outputs this one colour — no light, bloom, dither or detail (§15) | the palette's darkest ink; z .1–.18 |
| `loop` | 0 | seamless-loop length (s): periods snap to divisors, drifts stop | L: the clip length |

**Across layers** (spill, rim, fog per plane, focus; `scenes.md` §2.2)

| field | default | meaning | range · for |
|---|---|---|---|
| `areas[≤8] {x, y, w, h, color, gain, shape, falloff, onMaterial, level}` | – ; colour and gain from `areaGlow`, `'column'`, 1, 0, 1 | one spill of light on everything behind the play plane, in each layer's own px at the point's home camera. `'column'` rises from (x, y), `'pool'` is an ellipse w × h round it (three flat steps, edge bent by a layer-anchored noise). `falloff`: share kept per band further back (wall 1, bg1 f, bg2 f², …). `onMaterial`: share that lands × the layer's albedo. `level` 0..1 is held to 8 steps. Overlaps take the brightest, and a pool's edge noise is seeded by its own x, y, so the order of the list never changes a shape. From a kit: a lamp's `spill`, centred on the lamp's x, y (a hanger: the bob's REST point, pivot y + len + half the bob; `spill.dx / dy` move it, `spill.color` tints it), written by `life.areas(env)` in the order the kits were added (bg, rigid: keep x, y fixed) | pool w 80–160; falloff .6–.8; onMaterial .5–1 |
| `areaGlow {color, gain, levels, spread, height, shape, falloff, onMaterial, wobble}` | {[.2]×3, 1, [1,.55,.25], 1, 110, …, .25} | the defaults of every area; `wobble` bends a pool's edge (0 = clean ellipses) (bg) | pits, fires, openings |
| `rim {dir, width, color, gain, emissive, glow, fg, line, solid, bloom}` | off; `sun.dir`, 1, `sun.color`, 1, 0, 0, true, false, .5, false | light from BEHIND on silhouette edges: a play-plane or foreground px whose neighbour toward the light (`dir` = the way the light travels, snapped to 8 ways; 1–4 px) is a background px or the sky adds albedo × color × gain. `emissive` / `glow`: plus that share of the neighbour's emissive light / of the area glow there (light bleeding round an edge). `fg: false` = play plane only, `'all'` = the foreground also against the play plane. `line: true` (also on when `solid` / `bloom` is given): one undithered line, `solid` of it the light's own colour whatever the albedo, kept under the bloom threshold unless `bloom: true`; without it = albedo × rim, dithered (dotted on dark edge px). The `env.frame` band takes it too: its albedo then only feeds the rim | gain .4–1.5, width 1; glow ≤ 1 · E N |
| `rim {plane, minThick}` | false, 10 | the rim as a LIT PLANE (ask for this one): per px axis as wide as the edge faces the key (`width` 2 here, max 4), only on a mass ≥ `minThick` px thick into the mass and along the edge; the foreground takes none unless `fg` is given; `solid` defaults to .3; `stats.key.rim` 3 (§4) | width 2, minThick 8–14, gain 1–2.5 |
| `fog.layers {bg1, bg2, bg3: {density, amount, color}}` | – (the one fog curve) | a background band's own fog: `density` on the curve of `fog.density`, or `amount` = its share outright; `color` = one flat fog colour (else near → far). `layerStack` writes it (bg) | amount .2 / .45 / .7 |
| `dof {focus, range, strength}` | off; mid play band, its half depth + .02, .6 | focus on the play band and foreground ONLY: a px mixes toward the mean of its 3 × 3 neighbours of the same layer by how far its z lies outside focus ± range. Silhouettes stay crisp; nothing behind the play plane is blurred (bake softness there) | strength .4–.8 |
| `ambient.ceiling` | – (silent) | `true`, or the share of the key the fill must stay under (.5): one console line per scene when `ambient.near` is past it (§10) | `true` while lighting |

## 12. Big masses as lit forms

A big mass (a cliff, a tower, a hill, a hull, a trunk, a wall of rock) painted as one albedo with flat normals is a
cut-out: the key light lifts it evenly and nothing says it is round, faceted or ledged. Five moves, in this order,
make it read as a form — outdoors and indoors, by day and night, on the play plane and behind it:

| move | what it does | kit |
|---|---|---|
| 1. fields of the shape | distances to the edge, runs to air, sky exposure for ANY painted mask | `maskSurface(mask, w, h)` (organic, no grid) or `ctx.surface` (tile grid) |
| 2. break the silhouette at three scales | big: bites, ledges, overhangs of `S.px(10)`–`S.px(40)` (paint them into the mask); mid: 3–6 px erosion; small: caps, tufts, beards | your mask code, `erodeEdge`, `capColumn`, `beards` |
| 3. material at three scales | tone patches `S.px(40)`–`S.px(100)`, clumps / knobs `S.px(6)`–`S.px(10)` (never under 3 px), sparse 2 px marks — whole steps | `textureStep` (+ `edgeStep` for a worn top) |
| 4. relief normals | a faceted normal field: the engine's key and lamps model the mass; no gradient painted | `reliefNormals(pb, S, o)` |
| 5. a value plane per depth | farther = lighter body step, fewer tones, smaller detail; fog does the rest | body step per layer, `planeTones`, §14 for the palette |

```js
// run: noon — inside a bake stage (ctx): a far mass painted as a mask on its own layer, then given form
const L = ctx.layers.mid, P = new Plate(L.w, L.h), seed = 7;
ridgeline(P, { base: 0.55, amp: 0.3, tone: 1, seed });                       // or your own shapes: tone 1 = solid
P.ellipse(300, 150, 24, 16, 0);                                               // a big bite out of the flank (big scale)
const S = maskSurface(P.d, P.w, P.h, { edgeSolid: { bottom: true, left: true, right: true } });   // continues past the layer
L.brush({ z: 0.8, occ: 0, emis: 0, nx: 0, ny: 0 });
for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) {
  const i = y * S.w + x;
  if (!S.solid[i] || erodeEdge(S, i, x, y, seed)) continue;                   // mid-scale silhouette by subtraction
  const step = 5 + edgeStep(S, i, x, y, seed) + textureStep(x, y, seed, { grain: 1.5, mid: 0 });   // far: no clumps
  L.put(x, y, rampAt(STONE, step));
}
reliefNormals(L, S, { seed, round: 20, grain: 1.5 });                         // the key light now models the mass
```

**`reliefNormals` options** (defaults in brackets): `round` [10] px over which the outline rounds off — about half the
mass's thickness for a column, a boulder or a trunk (reads as a cylinder), 4–8 for a slab with flat faces; `bulge`
[0.8 × round] dome height; `bumps` [[0.02, 3.5], [0.065, 1.2]] = [frequency per px, height px] swells and knobs;
`grain` [1] stretches them along x (> 1 ledges and strata, < 1 vertical flutes); `facets` [8] directions × `tilt`
[[.4, .75]] levels + flat. The normal is quantised, so every facet takes ONE tone from the light: planes, never the
smooth gradient that the snap turns into rings. Lone facet px are joined (< 1 % left, *test*).

**What the key can model.** Behind the play plane the key adds `sun · (face + wrap · N·L)`; on the play plane it adds
the same times shadows. N·L is a 2D dot product with the direction the light comes FROM; `face` (`sun.face`, default
1) is what a camera-facing px gets:

| key | lit by it | use for form |
|---|---|---|
| high sun (dir y ≥ .9) | tops, ledges, the upper side of every bump — only if faces sit lower (`sun.face` .35–.5) | `ledges` (below), `grain` < 1 flutes or > 1 strata, `shadeNormals` under overhangs, `edgeStep` worn tops |
| sun at 25–45° | the flank that faces it | `round` ≈ half the width; `sun.wrap` .9–1 |
| lamps (`'point'`) | faces toward the lamp (`lights.normal` .3) | `round` 4–8, `bumps` small, `blockNormal` (§13): a lamp shows the edges of slabs and blocks |

*Test* (sun dir [.5, .866], wrap 1): a near tower's lit flank / far flank mean luma in the
light view 1.13 with relief, 1.00 without; with dir [.34, .94] the same tower gave 1.05 in the final frame — under a
near-vertical sun give the form to the ledges.

**A high sun, step by step** (the numbers are in the noon recipe, §4):

1. Albedo one step LIGHTER than for a low sun (the faces sit in half light): body luma ≈ .3–.4.
2. `reliefNormals(L, S, { round: 14, bulge: 8, bumps: [[0.008, 6], [0.028, 2.4]], grain: 0.4, ledges: { every: 26,
   lip: 2, shade: 3, gaps: 0.55, wobble: 3 } })` — broad vertical flutes (grain < 1) that the key picks out on the
   side it comes from, and LEDGES: an up-facing lip (lit) over down-facing shade rows (the step's own shadow on the face
   below), broken into stretches. Bright line, dark line, mid face: the value structure a noon cliff reads by.
3. `shadeNormals(L, S, { dir: env.sun.dir, reach: 70 })` — px the key cannot reach (under an overhang or an arch,
   inside a recess) face away from it. Behind the play plane the engine casts no shadows; this is how a far mass gets
   the shadow under its overhangs. It bakes the sun's direction: re-bake (or skip it) when the key turns a lot.
4. Tone patches along the strata (`textureStep` with `course` 4–6 and `run` 40–60 on rock: long thin lenses; a
   short run makes boxy rectangles, §13) and the plane's lit
   ramp built from the steps it REALLY paints (body ± 2 after any offset — a slice one step off sends the lighter
   patches to the next plane's fogged greys).
5. Env: `sun.face` .45, `wrap` 1, intensity 1.5–1.6, `fog.form` .6 (§4).

**Key shade: part of a band out of the key, still a form.** Behind the play plane the engine casts no shadows, and
turning normals away from the key (or `shadeNormals` over a whole region) kills every facet there: the shaded part
goes to one flat value. Bake the shade into the layer instead: `castKeyShade` marches toward the light through the
mass (an overhang, the next ridge or peak between a px and a low sun; `body` px for the deep part of a cut-away mass),
`paintKeyShade` takes any function of layer px (everything under a terrain line, the lower part of a big structure, a
cloud's shadow). Both write the occ byte, which behind the play plane means KEY SHADE once `sun.farShadow` is set: the
key there drops to that share, while the relief normals, the fill, `ambient.form` and the fog's `fog.form` keep the
form. Baked with the layer, so rigid.

```js
// run: golden — inside a bake stage (ctx): a far band whose valleys sit in the shade of its peaks under a low sun
const L = ctx.layers.mid, P = new Plate(L.w, L.h), seed = 5;
ridgeline(P, { base: 0.42, amp: 0.36, ridge: 0.8, tone: 1, seed });
const S = maskSurface(P.d, P.w, P.h, { edgeSolid: { bottom: true, left: true, right: true } });
L.brush({ z: Z.BG2, occ: 0, emis: 0, nx: 0, ny: 0 });
for (let i = 0; i < S.w * S.h; i++) if (S.solid[i]) L.put(i % S.w, (i / S.w) | 0, rampAt(STONE, 4));
reliefNormals(L, S, { seed, round: 18, bulge: 10, grain: 0.6 });
castKeyShade(L, S, { dir: DIR, reach: 140 });                              // the peaks' shadows on the band
paintKeyShade(L, (x, y) => (y > L.h - 60 ? 1 : 0));                         // its foot still in the shade of a far ridge
// env: sun: { …, farShadow: 0.12 }, ambient: { …, form: 0.6 }, fog: { …, form: 0.5 }
```

*Test* (far bands under a low sun, `farWell: 1`, no shafts block): they take the key (mean luma 112, 74 with the
gate on and no haze) and the baked shade sits where the peaks hide the sun; `rigid.mjs` PASS (0 % re-formed light
on every band at 8 and 64 px pans). The baker leaves occ 0 on every layer behind the play plane (also parallax-1
ones), so nothing is in shade until you paint it. An `occ` you set yourself on a far layer reads as shade too.

**Masks without a grid.** `maskSurface(mask, w, h, { cell, edgeSolid })` takes any per-px array (0 = air, > 0 =
material id: a Plate's `P.d`, or `layerMask(pb, { zMin, zMax, colors })` of what you already painted) and returns the
same fields as the grid's surface: `dist`, `distOut`, `up/dn/lf/rt`, `sky(x, y)` (traced on `cell` px, default 4),
`roofed`, `tops / undersides / walls` (row and column runs). `edgeSolid` says which borders the mass continues past
(default: none — the outside is air). No corners, slopes or ladders: an organic outline needs no tile chips.

## 13. Big lit walls without rings or blotches

A lamp's falloff is smooth; the palette snap cuts it into closed contours. On a small surface they read as light. On a
big flat wall they read as rings (a flat tone) or as camouflage blotches (a flat tone + `wobble`), and a coloured
light jumps hue between them. The other source of camouflage is the texture itself: tone patches from a free noise
threshold are ROUND BLOBS whatever the wall is made of. The fix is on the WALL, not in the light.

**The rule: texture follows structure.** Every tone patch is a union of the wall's own units — whole blocks, runs of a
course, whole boards, strata — so its edges run along joints, course lines and seams. Few patches, large, aligned;
never a round blob, never one tone per unit (a checkerboard).

| surface | patch tool | what the edges follow |
|---|---|---|
| any surface (default) | `textureStep(x, y, seed, { course, run })` — `align: 'rows'` is the default | course lines every `course` px, run ends every `run` px (staggered) |
| boards, bark, rain-washed render | `textureStep(…, { align: 'cols', course: boardWidth })` | vertical seams |
| a pattern (masonry, planks, panels) | `textureStep(…, { block: cell })` or `patchStep(cell.cx, cell.cy, seed)` (stretched along the courses, `aspect` 2.5) | whole blocks / boards / panels |
| a coat failing (plaster, paint, render, snow) | `blockBreak(x, y, { cell: [blockW, courseH] })` (paint/shape.js) | the blocks under the coat |
| soft organic matter only | `textureStep(…, { align: 'none' })` | nothing: round patches |

1. **Structure at a mid scale**: blocks, planks, panels or tiles with joints (`createMasonry`, `createPlanks`,
   `createPanels`), joints 2–4 depth bytes deeper. Every joint and every block step cuts a contour line, so the light's
   bands break on the material.
2. **Patches by the table above**, small marks on top (`textureStep` `small`); a coat that fails, fails by blocks.
3. **Each unit a little out of plane**: `blockNormal(cell, seed, { tilt: 0.4–0.5 })` — a whole-unit tilt plus 1 px
   bevels. The lamp's value then jumps at every seam (`lights.normal` × tilt) and its bands step board by board, the
   way a painter ends each band at a different height on each board; the bevels catch the light on every joint.
4. **Mix ramps** for every lamp colour × wall material (§14), 8–9 steps for the wall that fills the frame. Without them
   the pool of a coloured light alternates between its hue and a neutral grey.
5. **Light**: `wobble` .1–.15 once the wall is textured (the texture does the breaking; .3–.4 only for untextured
   surfaces), `lights.normal` .4–.6, `lights.dither` ≤ .1 (a seam that sits on the boards), `levels 0` for standing
   lamps; radius so pools leave dark between them (a wall lit edge to edge is flat).
6. **Relief** with a slab profile so the light catches the block edges: `reliefNormals(L, S, { round: 5, bulge: 3,
   bumps: [[0.03, 1.2]] })` on `maskSurface(layerMask(L), L.w, L.h, { edgeSolid: true })`; string courses and
   cornices as `ledges`.

```js
// run: interior — inside a bake stage (ctx): a big back wall that takes lamp light without rings or blotches (occ 0, §15)
const wall = createMasonry({ courses: [11, 9, 12, 10], joint: 26, jitter: 7, tall: 0.2, seed });
const L = ctx.layers.wall, zb = Math.round(Z.WALL * 255);
for (let y = 0; y < floorY; y++) for (let x = 0; x < L.w; x++) {
  const c = wall.at(x, y);
  blockNormal(c, seed, { tilt: 0.4 });                                       // each block a little out of plane
  L.brush({ z: Z.WALL, occ: 0, nx: BLOCK_N.nx, ny: BLOCK_N.ny });
  L.zb = zb + (c.joint ? 3 : 0);                                              // joints deeper: the light finds them
  L.put(x, y, c.joint ? WALLR[3] : rampAt(WALLR, 5 + textureStep(x, y, seed, { block: c, mid: 0, small: 0.02 })));
}
```

Vertical boards: the plank pattern with swapped axes, the cell's own axes swapped back for the normal:

```js
// run: interior — boards 12 px wide running up the wall
const boards = createPlanks({ width: 12, length: 150, jitter: 0.5, seed });
for (let y = 0; y < floorY; y++) for (let x = 0; x < L.w; x++) {
  const c = boards.at(y, x);                                                  // c.ly = across the board (layer x)
  blockNormal(c, seed, { tilt: 0.5, swap: true });
  L.brush({ z: Z.WALL, occ: 0, nx: BLOCK_N.nx, ny: BLOCK_N.ny });
  L.put(x, y, c.joint ? WOODR[1] : rampAt(WOODR, 4 + textureStep(x, y, seed, { block: { cx: c.cy, cy: c.cx }, mid: 0, small: 0.015 })));
}
```

*Test* (plaster over brick by a low warm sun; boards by
one small flame at night; before = free noise-threshold patches, flat normals):

| measure | before | after |
|---|---|---|
| plaster: share of the horizontal tone edges that lie ON a course line (albedo) | 0.29 | 0.63 |
| boards: tone edges ACROSS the boards per 1000 px (albedo; joints and nails not counted) | 45.2 | 22.9 |

*Test* (two warm lamps and a cool one on a 640 × 300 wall): one flat tone → contours
round a lamp spread 3.4 px (closed rings), the cool pool flips hue 3.4 times per ray (cyan / grey / cyan); masonry +
`textureStep` + mix ramps + `wobble` .15 → spread 5.1 px (broken on the blocks), 1.2 flips per ray.

## 14. Mix ramps: the colours light makes

The palette must hold the colours the LIGHT makes, not only the albedo you paint: a pale wall under a warm lamp, a
cool stone in sun, a far plane after its fog. Missing, they snap to the nearest unrelated ramp — khaki stone, rust
skin, a grey ring inside a cyan pool.

| helper | returns | use |
|---|---|---|
| `gradeColor(rgbLinear, env.grade)` | the sRGB colour the grade sends to the snap | predict any lit colour |
| `litRamp(ramp, light, o)` | `steps` colours dark → light: the material under `fill + light × u`, capped at `litClamp`, optionally fogged, graded | one material × one light |
| `mixRamps(ramps, lights, o)` | `litRamp` for every pair | the palette's light ramps |

`light` is linear colour × the strongest value it reaches: sun colour × intensity × (1 + wrap × .75) for a key;
lamp colour × intensity × `lights.k` (3) × ~.5 for a lamp's pool. `fill` = `env.ambient.near` (play plane) or the
ambient at the plane's z. A far plane: `fog` = the fog colour at its depth and `fogAmount` = its fog share (24 / 48 /
70 % at BG1 / BG2 / BG3 with the default fog). Pass `from: 0, to: 1` with a SLICE of the ramp (the steps that plane
really paints, body ± 2) rather than the whole ramp: fewer, closer entries per plane and no cross-family snaps.

```js
// run: noon — palette = material ramps + the sunlit play plane + one fogged ramp per far plane
const sunMax = env.sun.color.map((c) => c * env.sun.intensity * 1.75);
const slice = (r, b) => r.slice(Math.max(0, b - 2), b + 3);
registerPalette('scene', buildPalette({ ramps: [
  STONE, CAP,
  ...mixRamps([slice(STONE, 4), slice(CAP, 4)], [sunMax], { fill: env.ambient.near, steps: 6, from: 0, to: 1 }),
  litRamp(slice(STONE, 6), sunMax, { fill: env.ambient.far, fog: env.fog.far, fogAmount: 0.7, steps: 4, from: 0, to: 1 }),
] }));
```

Budget: materials × lights × steps (2 × 3 × 6 = 36 colours). Only the materials a light covers in big areas; props
snap fine to their own ramps. A palette built for one light does not fit another: retune the env, rebuild the ramps
(a sweep with a stronger fog turned a blue-grey far plane sand-coloured, *test*). Slice from the steps a plane REALLY
paints: if you paint `body + 1`, slice round `body + 1` (one step off, the lighter patches of a far plane snapped to
the next plane's fogged greys, *test*). The wall that fills the frame under a lamp wants 8–9 steps, not 6: with a
coarse ramp a lit tone falls closer to another family's entry and the snap takes it (a warm plaster went grey-mauve
at 6 steps, stayed in its family at 9, *test*).

**White under a warm key** (plaster, sails, paper, pale stone under a low sun). `litClamp` scales a lit px down whole until
its brightest channel is at the clamp: at .7 a white peak can never be brighter than a light grey, and its warm tint is
too faint to keep — the snap then takes the nearest pale entry, often a sky or haze tone (lavender, grey-blue). Three
moves: `litClamp` 1–1.1, a NEUTRAL white ramp (a blue-tinted white plus a warm key lands between two families), and the
white × key colours in the palette with the same clamp:

```js
// run: golden — sunlit white keeps the key's warmth
env.litClamp = 1;
const WHITE = rampFrom([0x6c7076, 0xaeb0b2, 0xdcdcda, 0xf6f6f2], 6);          // neutral, not blue
const keyMax = SUN.map((c) => c * 1.35 * 1.75);
const WHITE_LIT = litRamp(WHITE, keyMax, { fill: env.ambient.far, steps: 7, from: 0, to: 1, litClamp: env.litClamp });
```

**Dark materials under small warm lights** need their own lit-dark entries too: a `litRamp` of the material's darkest
steps (`from: 0, to: 0.5`) for each emitter colour, or a dim fire-lit stone snaps to the darks of a night sky ramp.

**Count before the page runs.** `paletteBudget(spec)` makes exactly what `buildPalette(spec)` makes, without the
throw: `count`, `left`, what each ramp ADDS after duplicates (`names` labels them), how many colours are near-twins of
another, and a plain `message` — near the cap (> 224) or over it, it names the biggest additions and what to cut.
`buildPalette` throws that same message past 256. Keep the spec in a module with no DOM so Node can count it:

```js
// palette-spec.js (imported by main.js and by the one-liner below)
import { rampFrom, mixRamps } from './engine/pixelcore.js';
export const STONE = rampFrom([0x1a1716, 0x4a423c, 0x8a7c6c, 0xc8b89c], 9);
export const SPEC = { ramps: [STONE, ...mixRamps([STONE.slice(2, 7)], [[1.6, 1.5, 1.4]], { steps: 8 })], names: ['stone', 'stone in sun'] };
```

```sh
node -e "import('./palette-spec.js').then(async (m) => { const p = await import('./engine/gfx/palette.js'); console.log(p.paletteBudget(m.SPEC).message); })"
```

**The colours the AIR makes.** God rays and haze (`env.shafts`) are ADDED over the sky and the far planes, fog MIXES
toward its colour; over a deep or saturated sky / water those in-between colours are missing and the snap sends a
beam or a fogged plane to grey, lilac or mauve. `airRamps(behind, env, o)` computes them like the composite (sky px ×
`sky.gain`, + haze colour × intensity × 0.4 × (1 + streak contrast) × level / levels, fog at each depth of `fogAt`,
extra additive light in `add`) and grades them like the renderer:

```js
// run: golden — the haze over the painted sky layer, and two fogged planes, in the palette
const SKYR = rampFrom([0x2a1c3c, 0x6a4058, 0xe0a080], 8);                  // the colours the sky layer paints
registerPalette('scene', buildPalette({ ramps: [SKYR, ...airRamps(SKYR, env, { fogAt: [Z.BG2, Z.BG3] })] }));
```

Volumes drawn with fx veils (mist, smoke, curtains) have their own helper: `veilTones` (paint/air.js). Which helper
covers which air term: the table in `scenes.md` §8.18. Haze over a saturated painted sky (the deep-medium and golden
recipes) needs `airRamps`.

## 15. Plumbing rules: sky, occluders, frame, tiny emitters

**Sky.** Only depth byte 255 is sky: unlit (its albedo × `sky.gain`), unfogged, the far layer's scroll class.
Painting at z ≥ 0.97 (`SKY_SNAP_Z`) writes 255 (`PixelBuf.brush`, the baker; the baker also warns), so a painted sky
layer at 0.98 or 0.995 is sky. Anything at z < 0.97 is a lit, fogged far layer. The env gradient (`sky.top /
bottom`) fills only px no layer painted: a full painted sky layer hides it, and `sky.glow` with `levels` > 0 repaints
every sky px from env numbers (§10). Build the sky yourself: `skyGradient` (undulating bands, narrow dithered seams,
a glow round the light) and `cloudField` (clouds lit from one side), `scenes.md` §8.9. Flat `ditherBands` read as
stripes.

**Occluders.** `occ` 255 blocks point lights (their occlusion march), the GI and casts the sun's play-plane shadow.
The baker's default brush: `occ 255` on every parallax-1 layer at z ≤ .58 (play, and any WALL / PROP layer you add at
parallax 1), `occ 0` on every layer behind that, parallax 1 or not (there the byte is key shade, §12). Paint `occ 0` on back walls, pillars behind actors, counters and decks a lamp must light
past, lamp fixtures, window frames and bars, rails, rungs, cables. `occ 255` only on what really stands between a
light and a surface (the ground, a wall the actor collides with). Check: `shot --view occluder` (occluders white).
Two guards: `bakeScene` warns (console + `stats.warnings`, share in `stats.wallOcc`) when ≥ 8 % of a parallax-1 layer
is back-wall depth (z ≥ .52) at occ 255, and the renderer names any light whose position sits on an occluder px.

**Plate tones.** `Plate.flush(pb, tones)` paints plate tone k with `tones[k − 1]`: plate index 0 is EMPTY, the list
starts at tone 1. A list written with a placeholder at `tones[0]` shifts every tone one step (clouds and skylines
turn black). `flush` warns when the plate uses a tone the list lacks, or when tone 1 would paint a black or empty
`tones[0]`.

**Frame.** `env.frame` turns EVERY px nearer than its z (default .18: NEAR .06 and FORE .14 join it) into one flat
colour: no light, no bloom, no dither, so detail painted there does not show, and a framing band of it reads as dead
space. `frame: { color, z: 0.1 }` moves the line (NEAR flat, FORE lit). A near layer that must show lit detail goes
past it: between .18 and .28 it gets `fgLight` (.1) of the key and GI rising to full at .28, so give it its own
emitters or rim light, or set `fgLight` .3–.5. What framing ink should look like: `style.md` §4.

**Depth inside a bake.** `PixelBuf` keeps the NEAREST paint per px: a write farther than what is there is dropped
without a word, whatever the paint order (ties go to the last paint). A lamp painted at its post's z + 0.01, glass at
the wall's z + 0.004 under a frame painted nearer, a highlight at the body's z after a nearer outline: all vanish.
Paint what must show on top at an EQUAL or NEARER z (`brush({ z: Z.PROP - 0.03 })`), or turn the test off for that
paint (`brush({ ztest: false })`, then back on). `bakeScene(…).stats.hidden` counts the px each stage painted under
nearer paint: a detail that went missing shows up there.

**Tiny emitters** (stars, far windows, sparks, 1–2 px). Bloom takes any px whose radiance passes `bloom.threshold`;
an emissive px adds albedo × emis/255 × 4 × `emissiveGain`. *Test* (the starter's bloom):

| 1–2 px star, pale albedo | px per star on screen |
|---|---|
| sky layer (z 1.0), plain albedo, emis 0 | 2 (as painted) |
| BG3, emis 60 | 2 |
| BG3, emis 220 | 92 (an ~11 px disc) |
| BG3, emis 220, `bloom.threshold` 1.2 | 77 |
| BG3, emis 220, `emissiveGain` .25 | 43 |
| BG3, emis 220, `bloom.emissive` .3 | 92 (no change: the radiance already passes the threshold) |

So: stars on the sky layer as plain albedo; far lights at emis ≤ ~60 (keep albedo × emis/255 × 4 × emissiveGain under
the threshold); only the few emitters that should glow get more.

**Just behind the play plane** (z .565–.575, the GAP BAND). Past z .58 (`behind`) a px gets no point light and only
the constant background GI: small pale things on a layer at .585 (motes, small pale flowers, hanging fruit, far
signs) go dark under the lamps of the play plane. Between WALL .56 and .575 a px still receives lamps and the GI but
neither occludes nor emits into the light (the play band ends at WALL): paint them there (a layer at 0.57 with parallax
1, or a z offset on the wall layer), or give them a little `emis` if they must sit on a far layer. *Test*
(a lamp over small pale things): mean luma 22 at z .585 → 45 at z .565 under the same lamp.

**Silhouettes in emissive windows.** Someone inside a lit window, bars, a plant on the sill: painted in a mid tone at
the pane's depth they take the pane's GI and the room's lamps and turn the light's colour (an orange figure that reads
as a glyph). Paint them in the darkest step of their ramp (luma ≲ .05): light × near-black stays near-black, the
silhouette stays a silhouette. *Test* (a lit window with a figure in it): mean chroma of the figure 142 → 50.

**Lone pixels.** The no-lone-pixel rule is for SURFACES, where a 1 px mark breaks up under light and snap. A point of
light on a dark field — a star, a spark, a glint, a far window — is a mark that reads at 1 px: paint it on the sky
layer (no finish pass), make it emissive (the join pass skips emissive px) or `ctx.keep(x, y)` it on the play layer.

## 16. Shape normals for built forms

Domes, columns, tanks, pipes, cones, crates, plinths, globes: paint ONE flat mid tone, then give the px a quantised
normal field of the form so the engine's key and lamps model it — and re-model it when the light moves. The normals
are snapped to a few facets (`quantNormal`: directions × tilt levels, flat centre), so each facet takes one flat tone:
planes of light, never the smooth gradient the palette snap turns into rings.

| kind | form | facets |
|---|---|---|
| `'sphere'` | ball, globe, bubble, round fruit (ellipse in the box) | 8 directions × 2 levels, the outer level turned half a sector (no spokes) |
| `'dome'` | the upper half of a sphere on the box's bottom edge: roofs, caps, mounds, helmets | as sphere |
| `'cylinder'` | column, trunk, tank, tower, bottle (vertical axis) | vertical bands: flat centre, `tilt` levels each side |
| `'cylinderX'` | pipe, log, barrel lying down | horizontal bands |
| `'cone'` | spire, pointed roof, pile (apex top centre) | tilted UP by its own slope: a high sun lights it |
| `'box'` | crate, block, plinth, sill, slab | `bevel` px bands face out, the face stays flat |

**Round forms over ~40 px are shaded in BANDS that follow the form, not in ring × sector facets.** The palette snap
gives every facet cell its own tone, and on a big dome, balloon or cloud lobe that reads as a low-poly mosaic.
`shapeNormals(…, 'sphere' | 'dome')` therefore switches by itself, for a box over 40 px on its short side, to
`bandNormal`: the bands are the lines of equal light on a ball for a notional key (a lit cap, crescents round it, a
shade crescent on the far edge), 5 by default, ONE normal per band. Pass the scene's key as `light` (picture
direction TOWARD the sun, e.g. `[0.6, -0.8]`; default up-left `[-0.5, -1]`): the bands keep their order for any key
within a quarter turn of it, and a lamp from the opposite side lights them in reverse. `bands: n` asks for bands at
any size; `bands: 0` or your own `facets` / `tilt` keeps the cells (cut forms, small balls). In your own loop:
`bandNormal(nx, ny, { light, steps })` writes `SHAPE_N` and returns the band (0 = crown); `bandShare` + `bandOf` let
you add a term (a crease, a mass-wide gradient) before the cut. Clouds and envelopes already do this (`heapMass`,
`heapFloor`, `buildCanvas`: `scenes.md` §6).

```js
// run: noon — inside a bake stage (ctx): flat albedo first, then the form's normals (only painted px are touched)
const L = ctx.layers.play;
L.brush({ z: Z.SURFACE + 0.01, occ: 0, nx: 0, ny: 0 });                       // occ 0: lit in full sun (§4 noon)
L.rect(470, 200, 22, 88, rampAt(STONE, 4));
shapeNormals(L, 470, 200, 22, 88, 'cylinder', { tilt: [0.3, 0.6, 0.85] });    // five vertical bands
L.ellipse(560, 300, 34, 30, rampAt(STONE, 4));
shapeNormals(L, 526, 270, 69, 31, 'dome');                                     // the box holds the upper half
L.rect(360, 254, 70, 46, rampAt(STONE, 4));
shapeNormals(L, 360, 254, 70, 46, 'box', { bevel: 3 });
```

`shapeNormals(pb, x, y, w, h, kind, o)` writes only px that are painted (z ≠ 0), inside the form and in `zMin..zMax`
— but EVERY such px, whatever material it is: a box drawn bigger than the form re-normals the art round it (a pale
rectangle on a roof). Size the box to the form, or paint the form at its own z and pass `zMin` / `zMax`. `shapeNormal(kind, u, v, o)` gives one normal (u, v −1..1 across
the box) in `SHAPE_N` for your own loops; `quantNormal(nx, ny, facets, tilt, stagger)` snaps any normal you compute.
A form under `sun.face` < 1 (noon) still reads: its rim facets (tilted, smaller nz) sit darker than its centre.
*Test* (a sun from the upper left and a warm lamp): a sphere's luma p90 − p10 0 (flat
normals: a cut-out disc) → 74; at most 17 distinct normals per form.

## 17. Light that changes during play

Two helpers, both pure functions of scene time (deterministic, `shot --t` works):

**Emitters that switch** — windows coming on one by one at dusk, a sign flickering on, a row of lamps lit in turn.
Bake each emitter at FULL emissive as usual, then:

```js
// run: night — after setLayers: the windows of the 'far' layer, in layer texels
const far = baked.layers.find((l) => l.name === 'far');
const sw = createEmitterSwitch(r, far, windows, { off: 0x1c1820 });          // all start at level 0 (dark panes)
// per frame (render): window i comes on at 3 + i × 0.35 s, over 0.5 s
sw.setAll((i) => clamp01((t - 3 - i * 0.35) / 0.5));
```

It remembers every px's baked emissive byte, writes baked × level into the layer's own arrays and re-uploads only
that rect (`updateLayerRect`: no re-freeze). Levels are quantised to `steps` (4) and a rect uploads only when its step
changes, so a ramp costs a few uploads per window. `off` swaps the albedo of the emitting px at level 0 (a dark pane
instead of pale glass in the fill). The GI, bloom and glow follow the next frame. The renderer must still reference the layer's arrays
(`setLayers` keeps them all by default; with a `keep` list, name the layer). The rest is unchanged: `rigid.mjs` sees no slide (nothing depends on the camera).

**An environment that blends** — day to dusk to night, a storm rolling in, lamps taking over from a window:

```js
// run: night — DAY and NIGHT are two full LightEnvs (same palette name, same shafts / well / glow shape)
const env = blendEnv({}, DAY, NIGHT, 0);
r.setEnvironment(env);                                                     // the renderer reads it every frame
// per frame (render):
blendEnv(env, DAY, NIGHT, smoothstep(10, 30, t));                          // 20 s from day to night
```

Every number and numeric array mixes (nested blocks too); strings and booleans switch at the middle; `out` keeps its
own arrays (no allocation after the first call). Blend colours and intensities freely (sun, ambient, fog colours, sky
top / bottom / gain, `gi.sky`, bloom, grade, `dark` / `darkFar`). Keep the SHAPE of the frozen background light the
same in both (shafts geometry, `well`, `sky.glow` position / radius / levels, fog start / density): a changing shape
re-freezes every frame (§5). A painted sky layer does not follow `sky.top` / `bottom`: recolour it between tone-index
keys with `createToneClock` (`scenes.md` §8.23), never with an fx rect over it. The palette must hold both ends: build it from
both envs' ramps (`litRamp` per env), or cross-fade two palettes with `paletteB` / `paletteMix`. *Test*
(18 windows, day → night over 2–10 s): windows lit at t 0 / 4 / 6 / 8 / 12 s = 0 / 3 / 9 /
15 / 18; sky luma 100 → 28.

## 18. How a material answers light

A px carries two more bytes than colour, depth, normal, occluder and emission: a **material id** (a row of light
props) and an **ao** byte (§20). The operators never ask what a px is, only what its row says. A scene that names no
material renders with plain shading (row 0).

```js
// light: materials, occlusion, a reflection about a column, the key in one call, spills (only an example: a shop front)
const S = setFrame(320, 180);
const back = new PixelBuf(S.w, S.h), wall = new PixelBuf(S.w, S.h);   // in a project: two layers of the bake
const BRICK = rampFrom([0x1c1418, 0x6a4a44, 0xc8a090], 7), GLOW = rampFrom([0x803810, 0xffa040, 0xfff0c0], 5);
paintSurface(back, shapeRect(0, 0, S.w, S.h), formFlat(), { ramp: BRICK, body: 2 }, { z: 0.8 });           // the plane behind
const front = shapeRect(S.fx(0.08), S.fy(0.15), S.fx(0.5), S.fy(0.8)), door = shapeRect(S.fx(0.2), S.fy(0.5), S.fx(0.12), S.fy(0.45));
paintSurface(wall, shapeOp(front, door, 'sub'), formFlat(), { ramp: BRICK, body: 3, pattern: patternOf('courses') }, { z: 0.5 });
paintSurface(wall, door, formFlat(), { ramp: BRICK, body: 1 }, { z: 0.56 });                               // a recess: 15 bytes deeper
paintSurface(wall, shapeRect(S.fx(0.36), S.fy(0.3), S.fx(0.16), S.fy(0.1)), formFlat(), { ramp: GLOW, body: 3, emis: 200 }, { z: 0.49 });   // glows
const pane = shapeRect(S.fx(0.62), S.fy(0.2), S.fx(0.3), S.fy(0.7));
paintSurface(wall, pane, formFlat(), { ramp: BRICK, body: 1, light: { reflect: 0.6, receive: 0.4, gloss: 0.5 } }, { z: 0.5 });
const glass = materialId({ reflect: 0.6, receive: 0.4, gloss: 0.5 });  // the same props always give the same id (1 … 31)
```

| prop | the composite does | failure it prevents |
|---|---|---|
| `receive` 0..2 (1) | `L = fill + receive × (key + bounce + lamps)` | a coloured lamp multiplying into a coloured surface as a third, muddy hue: give the surface `receive` 0.3–0.6 and let the light show as gloss and reflection |
| `gloss` 0..1 | adds the light's OWN colour in at most two flat levels where the normal faces the mirror direction of the key or of a lamp; held under the bloom threshold | polished, glazed and wet things reading as chalk. It needs a normal: a flat fill has no highlight |
| `transl` 0..1 | adds albedo × transl × (the key the front does not get: a px facing away from it, or a key behind the scene, + the area glow at the px's own layer position) | panes, membranes and thin masses reading as opaque card. It needs a source behind: `keyLight({ behind: true })`, or a spill (§21) |
| `reflect` 0..1 | a reflection lands only where `reflect > 0`, by that share (§19) | a mirror that covers things it should not |
| `unlit` | the albedo is the final tone: no key, fill, bounce, lamps, toe, bloom or dither; haze and fx still apply; it wins over `env.frame` | framing ink and plates that go black, glow or drift with every lamp. The ink and frame painters take `unlit: true` |

Set it through a `Material`'s `light` (`references/surfaces.md`), any painter's brush
(`pb.brush({ mat: { unlit: true } })`), or a per-frame style (`batch.style({ mat: materialId(props) })`). Values are
held in steps of 1/16; a page has 32 rows, and `materialId` throws past that (merge materials that differ by less
than a step). Look at `--view material`: every id is its own flat hue. An unlit tone is exact only while
`grade.saturation` is 1 and exposure stays under the shoulder; the page logs one line when it cannot be.

## 19. Reflection

One operator in two forms: any surface, on any plane, shows what stands across a LINE, flipped. The line is a row
(`axis: 'y'`: a floor, a liquid, wet ground, a polished ceiling) or a column (`axis: 'x'`: a pane, a polished wall).

```js
bakeReflection(dst, src, { axis, line, x, y, w, h, shift, tone, gap, jitter, row, stretch, smear, fade, strength,
  emis, field, t, keep, onMat, mode, side, seed })                 // → px written; BAKED into dst's own px: rigid
createReflection({ axis, line, x, y, w, h, on, onMat, src, tint, alpha, field, hz, lift, streaks, plane, gap, jitter, row,
  stretch, fade, smear, seed, z, streak })                         // → a live kit: update, light(x, y, color, radius), drawFx
```

```js
// light: a reflection about a column, baked
const mirrored = bakeReflection(wall, wall, { axis: 'x', line: S.fx(0.62), onMat: true, gap: 0.2, jitter: 0,
  tone: (c, under, reflect) => mixHex(under, c, reflect) });       // the pane shows the front beside it, by its reflect share
```

- **Each plane mirrors itself.** A plane behind the play plane bakes its own reflection into its own px:
  `bakeReflection(L, L, { line: ctx.toLayerY(name, lineWorldY), tone })`. It then scrolls with its plane and never
  re-forms. The reflective surface on a NEARER plane leaves those px open, or lays a tint over them. Only what stands
  in the play band is mirrored per frame: `createReflection({ src: [zNear, zFar] })` (what moves there, actors
  included, shows as the frame has it). The reason: one screen-space mirror of the whole frame slides against every
  far plane as the camera moves.
- **Order.** Bake a reflection AFTER everything it shows is painted. Default `mode: 'tint'` recolours px that exist
  and keeps their depth, normal and material, so paint the surface first; `'put'` writes empty px too.
- **Roughness** is breaks, not blur: `row` (px per broken row), `jitter` (px of sideways slip, growing to the far
  edge), `gap` (share of rows dropped at the far edge), `smear`, `fade` (an ordered dither, so tones stay ramp tones).
  `stretch` < 1 squashes the image, as a surface seen at a shallow angle does.
- **`tone(c, under, reflect)`** returns what a mirrored colour becomes: a step down its ramp, a mix toward the
  surface's own colour. Identity reads as a second object lying on the surface.
- **It moves by a field** (`references/motion.md`, Fields): `createReflection({ field })` shifts its rows by the
  field's whole-px answer `hz` times a second; a BAKED reflection that must move is a row warp over the baked band
  (`createWarp({ axis: 'rows', field, plane })`), not a re-bake.
- **Lights show as light.** Per frame, for each light on the far side of the line, `kit.light(x, y, color, radius)`
  draws its streak along the surface in the light's own colour (at most 16). With the surface's `receive` low, the
  lamp no longer tints the albedo: the surface stays in its ramp and the light reads as light.
- **The line itself moves with the field.** On a row mirror the field's `cols()` lifts the line in whole-px runs (a
  swell raises and lowers the edge of the image); on a column mirror its `rows()` at the line does. `lift` is a gain
  on that (1; `false` or 0 = the line stands still and only the copy shifts).
- **A streak runs away from the line**, on whichever side the surface lies: down or up from a row mirror, left or
  right from a column mirror (`fx.streakStyle({ dir })` is the same thing by hand). A column mirror also shows the
  light's mirror image as a flat glint; `streak: { glint: false }` drops it.
- **Limits.** Axis-aligned lines only; no refraction.

**Failure it prevents:** a reflective surface that shows nothing above it reads as a painted band, whatever its colour.

## 20. Contact and crevice occlusion

```js
bakeOcclusion(pb, { reach, gap, contact, crevice, levels, thin, relief, from, ox, oy, x, y, w, h, zMin, zMax })   // → px whose ao grew
```

```js
// light: contact and crevice occlusion, and a nearer plane shading the one behind
const grew = bakeOcclusion(wall, { reach: S.px(4) });               // the recess, the foot of the sign, the joints
const shaded = bakeOcclusion(back, { from: wall, reach: S.px(8), ox: 0, oy: 0 });   // the front's silhouette onto the plane behind
```

It reads depth bytes only, after painting, and writes the `ao` byte in flat `levels` (2), kept where it is already
deeper:

- **contact**: a px within `reach` of a px at least `gap` (4) depth bytes NEARER: the foot of a thing on what it
  stands against, the wall under an overhang. Deepest next to the nearer form, none at `reach`.
- **crevice**: a px with nearer px on two or more of its four sides: the inside of an opening, a joint, an inner corner.
  A recess too narrow to hold a `thin` × `thin` square (3 px) whose walls are no more than `relief` (12) depth bytes
  nearer is a JOINT of a pattern, not a crevice, and takes none: courses and boards would otherwise stipple the whole
  face. `thin: 0` counts every recess.
- **from**: another buffer whose silhouette shades this one, offset by `ox, oy` (plane A onto plane B behind it).

The composite dims the fill by it and, less, the key: `env.occlusion { fill: 0.6, key: 0.3 }`. It is a constant of the
layer's own px, so it holds on every plane and never re-forms. Emissive px take none. `reach` defaults to 3 px as at
a 360 px short side, scaled. Look at `--view occlusion` (white = open).

**Failure it prevents:** things that sit ON the picture and not IN it. Cast shadows say where the key is; contact
shade says that two things touch. A frame can have correct cast shadows and still read as stickers.

For a thing that moves, bake `ao` into its own art, and give it a per-frame contact shadow where it stands
(`references/characters.md`, Soft shadows for figures).

## 21. The key in one call; spills from emitters

```js
keyLight({ azimuth, elevation, behind, color, intensity, length, face, actor })   // → { sun, rim? }: a PATCH of existing env fields
keyFace(elevation, behind)                                           // → the share of the key a camera-facing px gets (what keyLight writes to sun.face)
areasFromEmitters(layer, { max, minPx, gain, shape, join, spread, minEmis, parallax, view, falloff, onMaterial })   // → env.areas entries
```

```js
// light: the key in one call, and spills from what glows
const patch = keyLight({ azimuth: 135, elevation: 35 });            // from the upper left, raking: long shadows, strong modelling
const patchBehind = keyLight({ azimuth: 90, elevation: 20, behind: true });   // behind the scene: fronts in half light, a lit rim
const env = mergeEnv({ ambient: { near: [0.2, 0.2, 0.25], far: [0.3, 0.3, 0.36] }, sun: { color: [1, 0.9, 0.8], intensity: 1.2 } }, patch);
const areas = areasFromEmitters(wall, { max: 4 });                  // env.areas = areas: the sign's pool on the planes behind
```

**`keyLight`** sets, together, the fields that must agree: `sun.dir`, `sun.face`, `sun.wrap`, `sun.shadowLength`,
`sun.cast.dist`, `sun.cast.actorDist`, and the rim when the light stands behind. `azimuth` is degrees round the picture (0 = the light
stands to the right, 90 = straight above, 180 = to the left); shadows fall the other way. `elevation` is degrees out
of the picture plane: 0 rakes along it (long shadows, faces in half light), 90 is straight on (every face lit, no
cast shadow: flat). `behind: true`: fronts sit in half light, silhouettes take a lit rim plane, depth shadows run
toward the viewer, and translucent materials glow. Merge the patch with `mergeEnv(env, patch)` (nested blocks are
merged, not replaced). Colour and intensity stay the env's unless given.

Two fields concern what MOVES. `sun.face` (from `keyFace`: 1 straight on, falling to 0.35 as the key rakes; `face`
overrides it) is the share of the key every camera-facing px takes, and a figure drawn flat is all such px: it sits
in the same half light as the walls round it, one tone per colour. `sun.cast.actorDist` (`actor`, 24 px as at a 360
px short side, less under a high key) caps the shadow of everything the frame drew that is not the play layer's own
px (a figure, a carried prop, a batch-drawn platform): under a low key the scene's relief still throws long shadows
while a figure throws a short one, not a band down the wall. Unset (an env written by hand) there is no cap.

Choose the key by what it must model, not by time of day: a low elevation for relief and texture, a high one for
calm; an azimuth across the main forms, never along them; behind for silhouettes and translucency. A plan's
`light.key` uses the same two angles (`references/translate.md`).

**`areasFromEmitters`** turns the clusters of emissive px of a baked layer into `env.areas` entries (at most 8, the
largest kept): each cluster becomes one spill at its centre, in its own mean colour, sized from its box (`spread` ×),
placed in world px through the layer's own parallax. It is a constant of the bake, so it is rigid. Without it, an
emitter behind the play plane glows as a disc that lights nothing; with a hand-placed area, the pool drifts off its
source the first time the layout changes.

**Failure these prevent:** a key whose shadow direction, face light and rim disagree (set by hand, five fields drift
apart), and emitters that are stickers.

## 22. Cast shadow baked into a plane; shading a buffer without a browser

```js
bakeCast(pb, { dir, length, perByte, gap, spread, soft, levels, strength, to, tone, from, ox, oy, sweep, x, y, w, h, zMin, zMax })   // → px that took shadow
shadeBuffer(pb, env, { scale, x, y, w, h, bg, lamps, depth })       // → { width, height, data }: an sRGB picture of one buffer, lit on the CPU
```

```js
// light: a cast shadow baked into a plane, and a nearer plane's shadow on the one behind
const DIR = keyLight({ azimuth: 135, elevation: 35 }).sun.dir;      // the way the light TRAVELS
const own = bakeCast(wall, { dir: DIR });                            // every lip, sill and standing form onto what is behind it
const thrown = bakeCast(back, { dir: DIR, from: wall, length: S.px(30), sweep: false });   // the front's silhouette, displaced whole
```

The per-frame cast shadow exists on the play plane only (§15); behind it a shadow has to be a constant of the
layer. `bakeCast` is that constant, for any plane and between planes. It reads depth bytes and silhouettes only.

- **In one buffer**: a px is in shadow when, walking from it toward the light, it meets a px at least `gap` (4)
  depth bytes NEARER within that caster's throw: `perByte` px per depth byte between the two, never more than
  `length` (48 px as at a 360 px short side, scaled).
- **From a nearer plane** (`from`, with `ox, oy` its offset): everything that plane holds throws `length` px.
  `sweep: false` throws its silhouette as a projection, displaced along the key, and **light through an opening** is
  the same call: where the nearer plane has a gap, the receiver keeps a lit patch of the opening's own size.
- **Where it is written** (`to`): `'ao'` (default: the occlusion byte, on any plane; `env.occlusion` dims by it),
  `'shade'` (the key-shade byte of a plane BEHIND the play plane, with `sun.farShadow`: only the key goes, fill and
  form stay, and `fog.keepShade` keeps it dark through a haze), `'tone'` (the albedo, through your
  `tone(color, level)`: an unlit surface).
- Flat levels (`levels` 2: none, half, full) with a half-tone band that widens away from the caster. Emissive px take
  none. It is rigid by construction.

`shadeBuffer` lights ONE baked buffer the way the composite does for fill, key, occlusion, receive, gloss, light
through, emission and unlit (`glossLevel(nx, ny, lx, ly, lz)` is its gloss term alone). It leaves out bounce, cast
and depth shadows, haze, shafts, bloom, the snap and fx, and its lamps are plain pools. Use it to LOOK at a surface or
a test strip from Node while you build (`scripts/lib/png.mjs` `encodePNG` writes the result); the page is still what
ships and what the checks read.

**Failure it prevents:** far planes whose forms float because nothing they hold shades anything, and openings that
let no light through.
