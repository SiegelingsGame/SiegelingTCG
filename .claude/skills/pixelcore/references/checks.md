# Checks: what can be measured

**Read this when:** a frame is ready to be measured; you need the threshold of a row `round.mjs` or `look.mjs`
printed; you want to see ONE light operator, one region or one motion alone; a check fails and you must decide
whether the frame or the band is wrong.

**Passing checks is not the goal. Matching the target (the user's brief and pictures, or the plan and the spec when
there are none) comes first. A check says where to look, not what to do. A frame can pass every band and still be
wrong; a frame that matches its target can fail a band, and then the band is wrong for that subject. Look at the
image first, and only then read the numbers.** Whole-frame numbers do not say what a surface is made of: region and
material checks are §11.

Commands assume `S=<skill folder>` (set it yourself) and `PX_PORT` exported in the project folder (`new-project.mjs`
prints the port). Every script prints a one-line summary and exits non-zero on failure. Px thresholds are as at a
360 px short side.

## Contents
1. [The checklist](#1-the-checklist)
2. [Style metrics: look.mjs](#2-style-metrics-lookmjs)
3. [Palette fit](#3-palette-fit)
4. [Rigid background light: rigid.mjs](#4-rigid-background-light-rigidmjs)
5. [Zero console and GL errors](#5-zero-console-and-gl-errors)
6. [Determinism and loop seams](#6-determinism-and-loop-seams)
7. [Motion and boil](#7-motion-and-boil)
8. [Frame time](#8-frame-time)
9. [Load time, memory, size](#9-load-time-memory-size)
10. [Measurement traps](#10-measurement-traps)
11. [One operator, one region, one motion at a time](#11-one-operator-one-region-one-motion-at-a-time)

## 1. The checklist

| check | command | pass | when |
|---|---|---|---|
| looks like the reference | `round.mjs` (sheet beside the anchor at the same scale + 4× crops), LOOK, 3 biggest differences in `shots/LOG.md` (`process.md` §9–10) | region by region, mostly a match | every 2–3 changes until `round.mjs` says CAPTURE NOW, at the end |
| budget used | `round.mjs --clock` (the verdict: `NOT DONE` / `CAPTURE NOW` / `OVER BUDGET`) | CAPTURE NOW before delivery, or the user asked for speed; no minute spent waiting. Spent levers never end the rounds: `--done` needs evidence and the largest open gap is re-opened (`process.md` §1, §9.1) | before you hand over |
| a UI judged with its UI | `round.mjs --hud` (one `--scene` per screen) | the UI's states, icons and panels beside the anchor, not only the scene behind | UI screens, every round |
| big masses are lit forms | `shot.mjs … --view final,normal,light` | facets on every big mass in `normal`; the key models it in `light` (`light.md` §12) | after the blockout, every look round |
| figures read on the lit frame | `round.mjs` prints each actor box's height and its lit-frame check (`figureCheckLit`, `characters.md` §0.6) and crops the two tallest; `figureCheck(fig, { role })` for the drawn figure, `fig.stats()` (`characters.md` §1) | "reads" for every actor; height, head and tones inside the row for its role | each figure, every round |
| no engine light warnings | `round.mjs` ("page warns", WARNING lines), `--view lightstops` | no light faded by the budget, none inside a solid, no back wall at `occ 255` (`light.md` §2, §4) | every round |
| the light has range | `round.mjs` rows `light range` and `ambient share` (`look.mjs` `lightStats`: the `light` view over the play band, p90 against p10) | ≥ 0.9 stops, floor ≤ 54 % of the key; `stats.ambientCeiling` 0 (`light.md` §10) | every round |
| the value structure holds | `round.mjs` row `value structure` (`look.mjs --ref`): dark share (Oklab L < 0.2), L p5 and edge density against the key reference, with the screen region furthest off | dark share within 3 points or 40 %, p5 within 6, edge density not 15 % under; OFF = the top lever, `light` (or `focal` for edges alone), "washed" when haze and fill sit over everything (`light.md` §4 day-stack) | every round with a reference |
| the picture matches by region | `round.mjs` row `layout dE` (with a reference): mean Oklab colour distance on a 64×36 grid (`refkit compare`'s layout dE), the worst of the nine screen regions by name, how each differs (lighter / darker, which hue) and both mean colours | under 22 % of the grid off by 14 or more; else `LAYOUT off`: a third of the frame can be the wrong colour while `value structure` says ok. Repaint the largest field in the regions named | every round with a reference |
| the far band keeps its darks | `round.mjs` rows `far band` (L spread p95 − p5 and darks p10 of every plane behind play, against the reference at the same px) and `mid plane %` (px with luma .135–.36) | spread no more than 25 % short of the reference's, darks no more than 7 L above; mid share within 4 points or 35 %. Else `FAR BAND`: real darks on the far layers (door voids, undersides, plank shadow; `fog.keepShade`, `light.md` §4) | every round with a reference |
| no mechanical pattern | `round.mjs` row `repetition %`: one-colour regions compared as size-normalised silhouettes; a shape with 3+ twins is repeated. Per plane, per screen region, with the share standing on shared baselines, against the reference's own worst | ≤ 14 % of a plane's or region's shapes, or the reference's worst + 10 points (a plane or a region is judged only once two families' worth of its shapes repeat: one family of four is over the limit by itself in a small sample; the cells of a tiled material are not shapes; read on the albedo view). Else `REPETITION`: a field stamped from one shape (rows of equal scallops measured 18–32 % against a reference's 0). Vary size 1 : 4 and more, break and overlap outlines, heap neighbours, leave the shared baseline (`style.md` §13). A model sheet repeats by design: read it, do not chase it | every round |
| nothing is stamped whole | `round.mjs` row `objects %`: areas of the frame that are a px-for-px copy of another part of it (empty sky levelled first: light over it is not an object); with a plan, the twins inside each `group` | under 4 % of the frame, and no area at 3 or more places; no group with twins. Else `OBJECTS`: one recipe with a seed per instance, silhouette first (`surfaces.md`, Recipes). A shaft's streaks over a plain mass can read as a copy: look before acting | every round |
| each named region reads as planned | `round.mjs --plan plan.json` rows `regions` (found by itself beside the page), and `rounds/rNN/regions.png` with each region enlarged | per region the worst of edge direction, mark size, shade share, tone, against the reference or the plan's own tone and pattern (a plan's `cell` is the unit's short side: the row expects the marks that cell makes) | every round, from the first lit frame |
| every plane is lit as a form | `round.mjs` table `LIGHT BY PLANE` (`look.mjs` with the `normal`, `light`, `albedo`, `sun` views beside the frame) | per depth plane: ≥ 50 % of px carry a non-flat normal (25 % on the play plane); light range ≥ 0.5 stops unless the albedo is flat too (light under 0.5 over an albedo of 1.5+ stops = shade painted in); some of the play plane in the key's cast shadow. Empty sky px are their own band, never the farthest plane's. Hints, never a FAIL (`scenes.md` §6 "give built things normals") | after the blockout, every round |
| motion covers the frame | `round.mjs` row `motion cover` (a still camera, `--still 2`); `record.mjs --game` / `--motion` print the same line for a clip | ≥ 45 % of 16×9 screen tiles and ≥ 20 % of every depth plane change; dead regions are named ("upper third: static") and move `motion` up (`life.md` §1, §5) | games, loops, films: every round |
| the large masses move | `round.mjs` row `motion by area` (`record.mjs --game` / `--motion` print it for a clip): px that ever change, and every plane over 8 % of the frame as moves / barely / static, with its stillest region | each mass ≥ 6 % of its own px changing (under 1 % = static). Else `STILL MASS`: tile cover counted 86 % while 17 % of the upper half ever changed. Slide a sea's rows (`createRowDrift`), crest marks a step lighter, faster high cloud, cloud shadow (`life.md` §1) | games, loops, films: every round |
| the key is seen to move | `round.mjs` row `key motion`: the `sun` (else `light`) view at the start, middle and end of the still sample, on px whose ALBEDO never changes | ≥ 3 % of the static px change. Gated only when the page claims a drifting cookie (`stats.key.cookie` and `drift` > 0) that does not show: `KEY STILL`. Fix: `sun.cookie.kind: 'cloud'`, contrast .3–.45, `far` for the planes behind (`light.md` §4). Not measured with `--frame` | daylight games, loops, films |
| the hero reads, face and cloth too | a `boxes()` row with `role: 'hero'` (`figureCheckLit(…, { role: 'hero' })`: an eye-sized mark in the head, a value range in it); `ribbonCheckLit` for a scarf or cape; `figureCover` + `occlusionOverClip` over a clip (`characters.md` §3.1) | "reads" with no face problem; 60 % of the cloth's points ≥ 0.12 (`colorDistance`) off what is behind it; hidden (under half showing) for ≤ 15 % of the clip and ≤ 0.5 s in one run | game heroes, every round and on the final clip |
| figures read in every state, part by part | `round.mjs` row `figures / clip` (the still sample), `record.mjs --game` ("figure over the clip", five samples a second): per actor and STATE, the lit check's problems by share of samples and the colour distance of head, body and legs to what is locally behind them (`__px.figures()` rows carry `parts`; `boxes()` rows `state`) | no problem and no part under 0.12 in over a third of a state's samples. Else `FIGURE OVER THE SAMPLE` (legs lost on dark props, a face washed by a lamp at one spot of the route): `characters.md` §0.6. "no masks: a hint" = report the actor with `actorBoxFrom` | every named actor, every round and on the final clip |
| the route is played, not hopped | `lintRoute(route)` before the run, `pilot.lint()` / `pilot.report().issues` after it (return the report from `inspect` and `round.mjs` prints the issues as a NOTE; `framework.md` §10.5) | no `standing-jump`, no `jump-over-nothing`, `stuck` false | every recorded game |
| the scene is alive | `round.mjs` row `life` (the page sets `__px.life = () => life.stats`; pilot it with `--step 60`, `--t` or `--input`) | ≥ 6 live kits on screen; a game: ≥ 1 reactive, and `reacted` > 0 after the run (`life.md` §5) | games, loops, films: every round |
| palette count | `paletteBudget(spec)` (`light.md` §14) | under 256 with room for the air's colours | when building the palette |
| style metrics | `look.mjs a.png --ref ref.png` | bands from the refs, with subject gaps explained | after light, at the end |
| palette fit | `refkit quantize` the ref with your palette, then `compare` | mean ΔE ≤ ~2–3, nothing important changes hue | when building the palette |
| rigid background | `rigid.mjs index.html` (fx air counts as light; `--air-planes` exempts small marks placed at a parallax, §4) | light re-formed ≤ 0.30 %, anything changed ≤ 7 % and content off its layer ≤ 0.1 % (`--max-off`) per background layer (the summary prints the worsts) | scrolling scenes, after every light change |
| locked camera | `rigid.mjs index.html --fixed` | report only: what changes behind the play plane | stills, films, loops |
| errors | `harness.mjs run … --strict`, `debugGL` | 0 console errors, 0 exceptions, 0 failed requests, 0 GL errors | every build you hand over |
| determinism | `record.mjs … --twice`; two shots + `cmp` | byte-identical | films, loops, stills |
| loop seam | while working: `record --check` (a verdict: OK / CHECK / FAIL); at the end: shot `--t 0` vs `--t T` + `cmp`, `record --motion` | identical; SEAM OK (≈ 1–1.6 × mean change) | loops |
| capture time | `record.mjs … --dry-estimate` once; later rounds read `<out>.json` | the final capture starts when NEXT says and ends before the budget (`process.md` §1) | films, games, long loops |
| boil at rest | `record --motion` | lamps lit, nothing moving: ≤ ~0.4 % of the frame changes per frame | lit scenes |
| frame time | harness `perf` step, `--uncapped` | p95 well under 16.7 ms, with headroom for weaker machines | games, interactive pages |
| gamepad | harness `{"pad": {"buttons": [0]}}` step (§8) | the game reacts to a standard-mapping pad as to the keys | games that promise a gamepad |
| load / memory / size | harness `eval` + `build-single.mjs` | ready, heap, GPU bytes, file size within the budget you set | shareable builds |

## 2. Style metrics: look.mjs

```sh
node $S/scripts/shot.mjs index.html --out shots/final/a.png --view final,depth   # depth lets look find the near frame
node $S/scripts/look.mjs shots/final/a.png --ref ref/closest.png
node $S/scripts/look.mjs shots/final/a.png --ref ref/a.png,ref/b.png --maps shots/final/maps
node $S/scripts/look.mjs shots/final/a.png --json > look.json    # --json with no file: only JSON on stdout
```

Measure engine captures at internal resolution (`--scale 1`). Luma L is Rec.709 luma of sRGB bytes, 0–1.

| metric | what it measures | generic band | `--dark` band | `--calm` band | when it fails, look at |
|---|---|---|---|---|---|
| `isolated` | px with no equal 4-neighbour | ≤ 2.5 % | ≤ 2.5 % | ≤ 2.5 % | `--maps` red px: light occlusion fans, rotated edges, dither, thin parts. Stars, sparks and glints are deliberate 1 px marks (`style.md` §3) and count here: report them, do not remove them |
| `flat` | share of 9×9 windows with L range < .04 (non-dark) | ≤ 22 % | ≤ 22 % | ≤ 50 % | big untextured areas, a light pool resolved to one tone |
| `contrast` | median 9×9 L range | ≥ .11 | ≥ .06 | ≥ .05 | flat albedo, too much fill light |
| `largestFlat` | largest one-colour region (non-dark) | ≤ 2.5 % | ≤ 2.5 % | ≤ 2.5 % | `--maps` yellow: a wall or sky band with no variation |
| `planeDark` / `planeMid` / `planeLight` | share of L < .135 / .135–.36 / ≥ .36 | dark ≤ 40 %, others info | info | dark ≤ 40 %, others info | value planes against the reference's |
| `black` | L < .045 | info | 5–30 % | info | crushed blacks (lift to the palette's ink) |
| `hueEntropy` | hue spread, 10° bins | ≥ 2.1 bits | ≥ 1.5 bits | ≥ 2.1 bits | one-hue mush, or a rainbow |
| `dead8` | 8×8 blocks with L range < .02 and mean < .135 | ≤ 15 % | ≤ 35 % | ≤ 30 % | featureless dark (a dark scene needs ink < room black < strands) |
| `frameVsScene` | near frame median L − scene median L | ≤ +.02 | ≤ +.02 | ≤ +.02 | a near frame lighter than the scene it frames |
| `hot` | L > .75 and S > .5 | ≤ .5 % | ≤ 1 % | ≤ .5 % | saturated highlights; only small emitters may be hot |
| `palette` | distinct colours | ≤ 256 | ≤ 256 | ≤ 256 | a missing palette snap |
| `lumP50`, `satP50` | median luma and HSV saturation | info | info | info | overall key and colour against the reference |
| `calmSteps` | value steps the flat (calm) areas hold: colours with ≥ 2 % of the flat px | info | info | ≥ 3 | one flat fill over a big calm area; give it 2–4 large steps with narrow seams (`scenes.md` §8.21) |

How the bands work:
- **Without `--ref`:** generic pixel-style bands, as in the table. Add `--dark` for night and cave scenes, `--calm`
  for frames with big calm areas on purpose (open sky, water, a plain wall over half the frame).
- **Upscaled exports** (a 2× or 3× file) are reduced to their native px first, so every metric and the palette count
  see the real art pixels. Bloom and additive fx add colours after the palette snap, so `palette` can exceed the
  registered palette on a correct frame.
- **With `--ref`:** each band is the range of the reference set, widened by 15 % plus a small absolute slack, on the
  side where failing is possible. `isolated`, `largestFlat` and `palette` always use the generic band, because
  generated or soft references are not comparable for them.
- **`--dark` and `--calm` together** for a dark frame with big calm areas on purpose.
- **Declared framing ink:** `--frame x,y,w,h` (repeatable, native px) or `--frame near` (every px nearer than `--near`
  in the depth view: shoot the frame with `shot.mjs --view final,depth`; a round's `final.png` has no depth) leaves a framing band out of `dead8` and `flat`, so the numbers show the dead areas inside the
  scene. The frame itself still needs shape and a rim (`scenes.md` §8.10).
- **Where the largest flat region is:** its box and colour are printed under the row; a net of thin lines (mortar,
  grout) is named as a net and not counted. `--maps` outlines it and the dead blocks.
- **Several references:** give them as `--ref a.png,b.png` or repeat `--ref`. `--ref a b` treats `b` as another frame to judge.
  Several diverse references make bands so wide that almost anything passes. `look` names the metrics whose
  references disagree by more than 2×. Measured: the starter passed 5 / 15 bands against one night-interior
  reference and 9 / 15 once a daylight reference was added. Judge against the closest reference alone too.
- **Near frame:** `look` reads `<name>_depth.png` next to the frame when it exists (z < `--near`, default .2).
  Otherwise it uses the outer 8 % ring.
- **Exit codes:** 0 all pass, 1 a metric failed, 2 bad arguments. `--no-fail` always exits 0.

What the numbers looked like in practice:
- **A blockout fails by design.** The flat-block still in `process.md` measured flat 80 %, contrast .000 and largest
  region 45 %. Check bands after the light and detail steps, not before.
- **The starter is plain on purpose.** A grey mechanism demo fails the flat and hue bands by design: it is never a
  target, and its numbers are not a baseline for yours.
- **Two finished scenes against engine renders:**
  - a dusk interior passed 13 / 15 bands. `isolated` was 2.9 % against references at 1.6–2.0, and saturation p50
    was .43, just above a band built from calmer references.
  - a sunlit scene under a fine lattice had flat 7.2 % (ref 16.4), contrast .35 (ref .14), dark plane 21 % (ref 10 %) and hue
    entropy 3.5 bits (ref 1.8). The subject, a fine lattice and plants, is busier and more colourful than the
    reference.
  - In both cases the right response was to keep calm zones calm and explain the gap, not to blur the subject.
- **Isolated pixels from point-light occlusion.** The march through teeth, rungs and rails draws fine streak fans
  that break into lone px. What fixed it (3.6 % → 2.3 %): those parts `occ 0`, `lights: { shadow: 2, soak: 40 }`,
  `lights.dither 0`, `grade.dither 0`, and flat shading on small rotating parts. `lights.wobble` 0 against .4 made
  no measurable difference.

## 3. Palette fit

Snap the reference to your palette before painting with it. If the reference cannot survive your palette, neither
will your frame. Export the registered palette from the page, quantize, compare:

```sh
cat > checks/palette.json <<'EOF'
{ "steps": [
  { "goto": "index.html" },
  { "waitFor": "window.__px && __px.ready", "timeout": 20000 },
  { "evalToFile": { "expr": "import('./engine/pixelcore.js').then((m) => JSON.stringify(m.getPalette('starter').map((c) => '#' + c.toString(16).padStart(6, '0'))))", "out": "checks/pal.json" } }
] }
EOF
node $S/scripts/harness.mjs run checks/palette.json
node $S/scripts/refkit.mjs quantize ref/a.png checks/ref_snapped.png --palette checks/pal.json
node $S/scripts/refkit.mjs compare ref/a.png checks/ref_snapped.png --diff checks/snap_diff.png
```

Replace `starter` with your registered palette name. Read `mean dE` from `quantize`; Oklab ΔE × 100, where about 2 is
just noticeable. Then LOOK at `snap_diff.png`. Measured: a night interior snapped to a grey and blue blockout palette
gave mean ΔE 4.2. The darks lifted because the palette had no near-black, and the moonlit blues went grey. `compare`
still scored it 81.9, so do not trust the score here. A palette built from the reference's own k-means ramps reached a
median ΔE ≤ 2.

## 4. Rigid background light: rigid.mjs

The rule: behind the play plane, every light, haze, fog, sky and dither term is a function of the pixel's own layer
position. A background layer may only translate when the camera moves. It must never re-form, and it must still look
lit.

```sh
node $S/scripts/rigid.mjs index.html --out shots/rigid/r.png            # scrolling scenes: pans 8 and 64 px
node $S/scripts/rigid.mjs index.html --moves "8;160" --axis x           # add a long pan
node $S/scripts/rigid.mjs index.html --still                            # + a still camera 15 ticks apart
node $S/scripts/rigid.mjs index.html --fixed --out shots/rigid/f.png    # locked camera: report only, exit 0
node $S/scripts/rigid.mjs index.html --nofx                             # weather drawn with r.fx left out
node $S/scripts/rigid.mjs index.html --noair                            # only fx marked as air left out (below)
node $S/scripts/rigid.mjs --selftest                                     # proves the check catches a known-bad mode
```

- **Pass:**
  - light re-formed ≤ 0.30 % of each background layer's px per move (`--max-light`);
  - anything changed ≤ 7 % (`--max-total`; bloom and animation count here);
  - content OFF ITS LAYER ≤ 0.1 %, at least 24 px (`--max-off`): albedo that changes under the paused move and is
    found again at one other shift is a body at another parallax (`object`) or one that stays on the screen
    (`screen`): a kit on a plane drawn without the camera (`life.draw(batch, 0, r.camera)`), a mover placed in world
    px on a far layer. It fails however small. Marks that shear line by line (a rigid `createPerspPlane` with
    `pNear` > `pFar`) are classed `rows`: reported, never gated;
  - with `--still`, light changed ≤ 1 %.
  - What a pass looks like (a plain scene of two background layers, 8 px and 64 px pans): light re-formed 0.00–0.01 %
    on each background layer; with a lamp lit and its spill on those layers 0.02–0.03 %, the rest bloom (up to about
    2 %). A run takes about 1 s.
- **Heat maps** (`--out`): red = light re-formed, blue = bloom, magenta = scene. A `.png` out is a prefix
  (`r_move_8_0.png`, `r.json`); a folder stays a folder.
- **Locked-camera work** (stills, films, loops): camera rigidity does not apply. Use `--fixed`: no camera moves, and
  it reports what changes behind the play plane over 15 ticks. Without it, per-frame fx air beams over a background
  layer "fail" (measured 7.5 % on a forced 64 px pan). That is fine for a locked camera and wrong for a scroller.
- **Intentional moving fx (rain, snow, grit, drifting fog banks, sparks) are not background light, and must not
  fail the check.** Without a switch, `rigid` counts every `r.fx` primitive over a background layer as light that
  re-formed (a fixture with screen-anchored rain: 2.8 %, FAIL). Two switches:
  - `--nofx` adds `?nofx=1`: the app drops every `r.fx` primitive and sets `app.fx = false`. Draw any other per-frame
    weather behind the play plane only `if (app.fx)`. The same fixture: 0.00 %, PASS. It also drops glows, streaks
    and blinking far windows drawn with `r.fx`, so those go unchecked.
  - `--noair` (narrower, preferred) adds `?noair=1`: draw weather and moving volumes under
    `r.fx.style({ air: true })` and every app drops just those (`renderer.fx.skipAir`); no page code needed. Glows,
    streaks and layer-anchored blinking stay in the check (`life.md` §3, `scenes.md` §8.19).
- **The kits and the check** (`life.md`): `createWeather` sheets and `createPerspPlane` rows are air PLACED AT A
  PARALLAX. By default `rigid` counts every air mark as light (the strict check) and says what it found and how
  much. `--air-planes` exempts SMALL marks that slide at their plane's rate (objects on a plane); never a veil (soft
  or large air: over 4 px both ways) and never air that stays on the same screen px. So a
  perspective plane keeps `pNear` > `pFar` (never flatten it to pass), or runs `rigid: true` (its marks are then
  objects in the albedo: "scene", not "light"). Kits on a `plane` and the movers are objects too. Under `--noair` a
  plane's baked plate must hold the picture alone (a plate that goes blank without its marks is not finished). Lamp spill (`env.areas`), `env.rim` and `fog.layers` are in the check as they are: a spill
  re-forms nothing while its anchor is fixed, and it changes level in steps only when its lamp does. A lamp that
  kindles DURING a move shows as changed px: run the check with the lamps in a steady state.
- **A background volume passes as it is** when its parallax and its shape are anchored to its own layer (`fx.veil`
  at the layer's parallax, `scenes.md` §8.18): a mist bank on the mid layer measured 0.00 %, PASS; the same bank with
  its noise anchored to the play plane 7.0 %, FAIL.
- **What breaks rigidity:**
  - screen-space noise or haze;
  - glows drawn per frame over far layers in screen px (draw them at `liveFromLayer`, `scenes.md` §8.19);
  - fx beams in a scrolling scene;
  - animated noise in fog;
  - a background layer with parallax exactly 1. It joins the play plane's scroll class whatever its z.
- **Bloom** of play-plane lamps sliding over a dark background counts in `--max-total` ("changed"), not in "light".
  If it fails there, lower `bloom.intensity` or `radius` near the background (`light.md` §5).
- **Rigid must not mean flat.** Background light is frozen per scene from many cameras, so it still has shape. If a
  fix makes the background dead, it is the wrong fix.

## 5. Zero console and GL errors

```sh
node $S/scripts/harness.mjs shot --url index.html --out shots/boot.png --wait-for "window.__px && __px.ready" --strict
```

- `--strict` fails on `console.error`, uncaught exceptions and failed requests. The summary line reads
  `0 console messages (0 errors), 0 uncaught exceptions, 0 failed requests`.
- `shot.mjs` and `record.mjs` exit 3 when the page threw.
- **GL errors are counted only with the renderer option `debugGL`.** It calls `gl.getError()` after every pass, so it
  is slow; turn it on from the URL:
  ```js
  const app = await createApp({ /* … */ rendererOptions: { debugGL: new URLSearchParams(location.search).has('debugGL') } });
  ```
  ```json
  { "steps": [
    { "goto": "index.html?debugGL=1" },
    { "waitFor": "window.__px && __px.ready", "timeout": 20000 },
    { "eval": "__px.step(120) && ({ glErrors: __px.stats().glErrors, passesOff: __px.stats().passesOff, contextLost: __px.stats().contextLost })" }
  ] }
  ```
  Pass: `glErrors 0`, `passesOff []`. A pass that failed to build falls back to a neutral texture and is listed in
  `passesOff`, so the frame looks "almost right" while light is missing.
- Check every size and format you ship: `new-project --size` presets, `?q=low|med|high`, and each scene or room.
  Check the single-file build too (`build-single.mjs`, opened over `file://` or served).

## 6. Determinism and loop seams

- **Same input, same frame.** Seeded rng only, never `Math.random`. Count time in ticks, never wall-clock time.
  ```sh
  node $S/scripts/shot.mjs index.html --out shots/det/a.png --t 2.5
  node $S/scripts/shot.mjs index.html --out shots/det/b.png --t 2.5
  cmp shots/det/a.png shots/det/b.png && echo deterministic
  node $S/scripts/record.mjs index.html --out clips/c.mp4 --seconds 4 --twice   # fresh page each pass, every frame compared
  ```
  `record --twice` ends with `--twice OK: all N frames byte-identical`, or `--twice FAILED` naming the first frames
  that differ (exit 1). It takes about 10 s for 180 frames.
- **Loop seam:** `--t 0` and `--t T` must be byte-identical. Then `record --motion` compares the seam (last → first
  frame) with the mean change per frame:
  - seamless loops measured 0.91–1.6 × the mean;
  - a non-loop measured 3 ×.

  Common breaks:
  - a time-driven env field without `env.loop` (light breath 4.2 s, shaft sway 24 s, breathe 6.5 s);
  - `createParticles`, springs or chains, which simulate state;
  - `windAt`, which is not periodic (use `loopWind`);
  - a fractional cycle count;
  - a one-time event keyed to the loop's start, or a stepped flicker whose step lands on the seam (`scenes.md` §8.29).

  `record --check --motion` ends with `SEAM OK / CHECK / FAIL` and the likely cause (`formats.md` §5).

## 7. Motion and boil

```sh
node $S/scripts/record.mjs index.html --out clips/rest.mp4 --seconds 4 --motion   # writes clips/rest.mp4.motion.png
```

`record.mjs --game` is the same for a PLAYED clip or a pan: no SEAM verdict (`--no-seam` alone drops just that), and
the camera is taken out: each tile is compared at its own plane's shift (the page's `state().cam` per frame, else
estimated from the frames, and it says so), so the map shows what moved in the world, not a solid field.

The motion map is the frame dimmed, with per-pixel change counts as heat. A boiling wall shows as a solid hot area,
flicker as hot palette-band edges, and noise as scattered hot px.
- **At rest, with lamps lit and nothing meant to move:** ≤ ~0.4 % of the frame should change per frame.
- **Measured:** ±10 % smooth flicker on one lamp raised the change from 0.20 % to 0.68 % of the frame. A
  large-wall interior with four flickering lamps changed about 5.6 % every frame.
- **Fix:** flicker the flame's own pixels, not its cast light (keep the cast light within ±5 %; stepped flicker in a
  loop with `stepFlicker`, `scenes.md` §8.12, §8.29). Never let fog, haze or a DAPPLE cookie drift in a lit scene
  (it morphs: every px re-snaps). The moving key of a day scene is cloud shadow (`sun.cookie.kind: 'cloud'`): flat
  masses that translate by whole px, so only their edges change (`light.md` §4).
- **A moving mass is not boil.** A sea whose rows slide, crest marks and cloud shadow change px every frame on
  purpose; judge boil on a frame with those kits still (`?nofx=1`, a paused life manager) or by the map's shape:
  boil is a solid hot area, a moving mass is hot edges.

## 8. Frame time

```sh
cat > checks/perf.json <<'EOF'
{ "steps": [
  { "goto": "index.html" },
  { "waitFor": "window.__px && __px.ready", "timeout": 20000 },
  { "perf": { "seconds": 4 } },
  { "eval": "__px.renderer.bench({ frames: 60 })" }
] }
EOF
node $S/scripts/harness.mjs run checks/perf.json --uncapped --strict
```

- **`perf`** prints ms per frame (avg, p50, p95, p99, max), frames over 20 / 34 ms, long tasks, heap MB and the
  renderer stats. `--uncapped` lifts the 60 fps cap, so the numbers are the real cost. Without it, every frame
  reads ≈ 16.7 ms.
- **`bench`** gives GPU ms per light pass by subtraction. The order of magnitude on a fast laptop GPU, for a plain
  640 × 360 scene with a lamp or two: a little over 1 ms in all, about three quarters of it bounce (gi), then the
  base pass, bloom, the key and (frozen) shafts. GI dominates; in a large game it was 80–88 % of the frame. The
  cost follows the px count: measure your own frame size, do not scale from this one.
- **Budget.** 60 Hz leaves 16.7 ms. Keep p95 ≤ ~8 ms on the development machine so a machine 2–4× slower still
  holds 60. Check `?q=low` and `?q=med` too. `?q=auto` lets the governor step tiers down after about 4 s of slow
  windows.
- **Per-frame allocation:** none in hot paths. Watch `heap.usedMB` across a long `perf` run: steady growth means
  per-frame garbage.
- `__px.stats().passMs` is CPU submit time per pass, not GPU cost. Use `bench` for the GPU.
- **Gamepad, headless.** A `{"pad": {"buttons": [0], "axes": [1, 0, 0, 0]}}` step plugs in a virtual standard-mapping
  pad (buttons: 0 A, 1 B, 2 X, 3 Y, 9 start, 12–15 d-pad; axes `[lx, ly, rx, ry]`) until `{"pad": null}`. Hold a button
  across a `wait` step, then `eval` the state the press should change, as with a key.

## 9. Load time, memory, size

```json
{ "eval": "({ readyMs: Math.round(performance.now()), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null, gpuMB: Math.round(__px.stats().gpuBytes / 1e6), glErrors: __px.stats().glErrors })" }
```

Put this step right after the `waitFor … ready` step of a harness script.

**Reference values for the starter** (orders of magnitude; the step above and `build-single` print yours):
- ready in a few hundred ms, JS heap about 20–25 MB, GPU textures about 60–70 MB;
- single-file build 2.47 MB (`build-single.mjs index.html --out dist/game.html`; it warns above 8 MB with
  `--budget`).

**Budgets to set before building something shareable:**

| what | budget | why |
|---|---|---|
| time to `__px.ready` | ≤ 2 s on the development machine | bake lazily per scene; slice bakes (`bakeSceneAsync`) behind a fade |
| JS heap | ≤ ~150 MB | baked layers are CPU buffers too; drop references to old scenes |
| GPU bytes | ≤ ~256 MB | four 640 × 360-class layers with a play plane 1.5 views wide already hold about 70 MB (`stats.gpuBytes` prints yours); a huge scrolling world needs smaller layers or splitting into scenes |
| single HTML file | ≤ 8 MB | audio inlined as base64 can push a build past 11 MB, and the tab freezes at ~700 MB |
| audio | streamed music and ambience; sfx decode capped at 16 MB | `sound.md` |

- After each scene change, re-measure `heapMB` and `gpuMB`. They must return to the same level, not climb.
- Audio: `__px.app.audio.stats()` should show `failed 0` and, for shipped files, an empty `missing` list (`sound.md`).

## 10. Measurement traps

- **A metric can be true by construction.** For example, "the frame is one colour" passes when the frame band is
  painted flat by definition. Before relying on a number, check what it actually measures.
- **Mood statistics saturate.** Above ~80 `refkit compare` stops tracking what a viewer sees (`process.md` §10).
- **Generated references are not pixel-exact.** Gallery renders hold ~2000 colours from bloom and dither, so palette
  size and isolated px are only roughly comparable. That is why those metrics use generic bands.
- **Light painted into albedo matches statistics and breaks everything else.** Check the `albedo` and `light`
  views: lighting a lamp must visibly change the frame.
- **Pass on the wrong build.** Make sure the URL, port and folder are the ones being judged. The scripts refuse a
  relative URL when the port serves another folder; override with an absolute URL or `PX_ANY_ROOT=1`.
- **Scripts that hang:** set `PX_TIMEOUT=<s>` for any script (macOS has no `timeout`), and `rigid.mjs --timeout`.

## 11. One operator, one region, one motion at a time

A look that is tuned as one blend cannot be debugged. Each operator has a view or a patch that shows it alone; use
them on the test strip (`references/primitives.md`, The test strip) and whenever a round names a light fault.

| to see | run | it must show | a metric proves little until |
|---|---|---|---|
| the forms | `shot.mjs index.html --out shots/n.png --view normal,depth` | every large mass reads without colour; relief inside surfaces; distinct depth bands | you have seen it go flat with the form removed |
| the material bytes | `--view albedo,material,occluder,emissive` | flat mid-tone albedo with no painted light; each response its own id; back walls not occluders; few emissive px | — |
| the key alone | `--view sun,shadow`, or `--vary 'key={"ambient":{"near":[0,0,0],"far":[0,0,0]},"lights":{"k":0}}'` | a lit side and a shade side on every mass; every standing thing throws a shadow the same way | the key's azimuth moved and the shadows followed |
| the fill alone | `--vary 'fill={"sun":{"intensity":0}}'` | shade that holds one readable step, near darker than far | — |
| lamps and bounce | `--view light,lightstops,gi` | every pool lands on a surface and falls off in steps; no emitter without a pool | a lamp moved and its pool followed |
| contact and crevice | `--view occlusion` | feet, joints, recesses and the plane behind a nearer one are anchored | `bakeOcclusion` removed and the frame floated |
| the air | `--view fog,haze,shafts` | each plane its own share; beams between planes; no haze on the play plane's darks unless meant | — |
| bloom and the snap | `--view bloom`, `--view prelut` against `final` | glow only round real emitters; no rings or hue jumps at the snap | — |
| a reflection | `--view material` (where `reflect` > 0) and `final` at 4× | what stands across the line, flipped, in the surface's own ramp; lights as streaks | the thing above moved or changed and the reflection did |
| one region's material | `refkit.mjs regions <render> [ref] --plan plan.json --sheet shots/regions.png` | the 4× crop reads as its material to someone who does not know the brief | — |
| stamps | `refkit.mjs objects <render>`; `objectSpread` on a set | no two whole things alike | a deliberate copy was flagged |
| one motion | `shot.mjs index.html --out shots/cycle.png --at a=0 --at b=8 --at c=16 --at d=24` | the extremes differ; whole px; no frame that is a blend which never existed | — |
| the rigid rule | `rigid.mjs index.html` | PASS with its default camera moves | a screen-anchored term was added and it failed |

Prove a metric responds to its knob before tuning against it: change the knob, re-run, and see the number move the
right way. A PASS means "not obviously off", never "matches".