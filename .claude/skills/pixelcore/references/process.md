# Process: brief to finished work

**Read this when:** you plan the time of a build, are inside the look rounds, need the lever list `round.mjs` names,
want a critic pass, or a round keeps naming the same difference.

How to spend the time. The order matters more than speed: decide, block out, light, then detail and move. Never
polish a frame whose big shapes and light are still wrong. SKILL.md holds the workflow and the frame spec, and
`references/translate.md` the pass from any input to a plan; this file is the clock, the one-file blockout,
the look rounds and their levers. No step needs a reference image: with words alone the plan and the spec are the
target. Paths are relative to the skill folder. Commands assume `S=<skill folder>` (set it yourself) and that `PX_PORT`
is exported in the project folder; `scripts/new-project.mjs` prints the port. Px numbers are as at a 360 px short side.

## Contents
1. [Pick a plan by time budget](#1-pick-a-plan-by-time-budget)
2. [Brief → one page of decisions](#2-brief--one-page-of-decisions)
3. [References](#3-references)
4. [Blockout](#4-blockout)
5. [Light](#5-light)
6. [Detail: the quality levers](#6-detail-the-quality-levers)
7. [Motion](#7-motion)
8. [Sound, capture, check](#8-sound-capture-check)
9. [The build → look → fix loop](#9-the-build--look--fix-loop) — 9.1 [levers](#91-levers-where-the-rest-of-the-time-goes), 9.2 [a character or model sheet](#92-a-character-or-model-sheet)
10. [Judge against the reference](#10-judge-against-the-reference)
11. [Keep what is better, revert what is worse](#11-keep-what-is-better-revert-what-is-worse)
12. [Critic passes](#12-critic-passes)
13. [Time traps](#13-time-traps)

## 1. Pick a plan by time budget

**Use the whole budget. The first working version is a blockout, not the deliverable.** A first working
version usually arrives at 30–55 % of the budget, and stopping there is the commonest failure: the result falls below
the gallery's engine renders, with flat masses, round-blob texture, empty calm areas and small figures. The quality comes
from the look rounds after it works (§9), which are binding, so the clock and the rounds are one command,
`scripts/round.mjs`.

- **The budget** is the user's. If none is given, plan 45 min for a still or a UI screen and 90 min for a loop, a film
  or a small game, and say so in the first message.
- **Start the clock first.** Elapsed time is easy to misjudge. The first command of the job:
  ```sh
  node $S/scripts/round.mjs --start --budget 40          # writes .t0 = "<epoch seconds> <budget>", prints the milestones
  node $S/scripts/round.mjs --clock                      # elapsed / remaining and the next step, no shot
  ```
  `round.mjs` finds `.t0` in the project folder, up to two folders above it or one below; a folder that is a project
  (it holds `index.html`, `DECISIONS.md` or `engine/`) never reads another project's clock. Run from anywhere else, it
  names the running clock `--start` wrote down and says where to `cd`; `--clock` with no clock at all exits 2. A plain
  `date +%s > .t0` also works; pass `--budget` once and it is stored. `--start` on a clock that ran past its budget
  starts a new one. **A rework** (a scene that already has three rounds or a capture in `out/` older than the clock)
  has no build phase: NEXT names a lever from the first round, and `--complete` is not "early".
- **Stop adding at 80 %, never wait for it.** Every round's first line, its NEXT block and its last line on stderr
  carry the verdict (`NOT DONE at 61 %: 8 min of look rounds left`, then `CAPTURE NOW`), so a grep cannot hide it.
  Until then every minute goes to a named lever (§9.1): NEXT always names one and the section to read for it.
  Sleeping in a shell loop to reach 80 % is a failure, not a finish (§13). "It works", "the checks pass", "it looks fine" and "the last rounds were reverts"
  are not reasons to stop either. The only early finish: the user asked for speed. Marking levers spent never ends
  the rounds: `--done` needs evidence, and when every lever is spent NEXT re-opens the one with the largest measured
  gap, with the region it is in (§9.1). `round.mjs` warns when `out/NOTES.md` exists before the capture mark.
- **Capture once, early enough.** Record the deliverable when NEXT says CAPTURE NOW. That mark moves before 80 % when
  the last recording shows the capture is long (`record.mjs` writes its time into `<out>.json`; NEXT prints it):
  a 74 s game clip in step mode with audio takes about 4 min, well over twice what its length suggests. Time a long one once with
  `record.mjs … --dry-estimate`. A safety capture before the mark is fine, but keep working: when the code has not
  changed since, NEXT says to keep it; when it has, re-capture if time allows, else ship the earlier one and say so.
  While working, check a loop with `record --check` and a game with a short clip (`formats.md` §5, §3).

**Milestones.** The same shares hold for every deliverable; a game reaches "plays" later than a still reaches "lit".

| milestone | share | 30 min | 45 min | 90 min | 2 h+ |
|---|---|---|---|---|---|
| read SKILL.md + the 2–3 references for the job | ~8 % | 3 | 4 | 7 | 10–20 |
| decisions (§2) + anchor picked and measured (§3) | ~7 % | 2 | 3 | 6 | 15–120 |
| first working version: a lit blockout (still, loop, UI) | by ~35 % | 11 | 16 | 32 | |
| first working version: a game that plays start to end | by ~45 % | 13 | 20 | 40 | |
| look rounds against the anchor (§9, `round.mjs` every 3–8 min): forms, texture, calm areas, figures, motion | until 80 % | to 24 | to 36 | to 72 | |
| capture, checks, critic, notes (§8, §10, §12) | last 20 % | 24–30 | 36–45 | 72–90 | |

**Scope per deliverable.** What fits, so the look rounds still get their share. Every column adds to the one before.

| deliverable | 30 min | 45 min | 90 min |
|---|---|---|---|
| still or poster | locked camera, one key + 1–2 emitters, three value planes, every big mass a lit form | + a built sky or soft volume, one figure at its §1 size (`characters.md`), dressing where the eye goes | + a second light colour, full dressing, mix ramps for every big lit area, a critic pass |
| loop or film | 4–6 s locked loop, 1–2 things that move in whole cycles | + a figure that walks or works (`loopPath`, `walkAt`), air (`fx.veil`, weather) | 8–12 s; a camera pan (`loopPan`) or path, ambient life or a crowd, synth sound |
| small playable game | one screen: move, jump, one goal; synth sound; recorded with `--input` | 2–3 screens scrolling, one hazard, HUD, rigid check | a short level with a hazard or enemy, title and win screens, recorded with `--input --hud --audio` |
| UI screen | one screen over a lit still, every element in its four states, keyboard + pointer | + 2–3 tabs, a live scene behind, a recorded demo with `--input --hud` | + transitions, sound, every tab filled, a critic pass |
| character or model sheet | one rig, 4 real views (front, three-quarter, side, back) on a plain lit backdrop, one loop | + 5–8 views, walk and idle loops as GIFs cropped to the actor (`record --box`), a scale and palette row | + an action loop, the character in a lit scene, a critic pass |

Typical timings inside a 2 h build of a still + 6 s loop:
- reading engine source instead of docs costs 15–35 min. Read the references, not `assets/engine/`.
- the first full frame comes after ~20 min.
- after that, many short iterations: 24 renders + 9 sweep sheets fit in ~25 min, or 14 iterations in 14 min.
- deliverables and seam checks: ~5 min.

Budget rules:
- More time goes to references and light first, the look rounds second. Detail on wrong light is wasted.
- At 2 h and more, the same shares hold; the extra time goes to references (generate and lock, `references.md`), more
  look rounds and critic passes (§12).

## 2. Brief → one page of decisions

The page of decisions is the **frame spec** in SKILL.md (The frame spec): FRAME, INPUT, PLANES, SHAPES, FORMS,
MATERIALS, LIGHT, MOTION, PALETTE, FORMAT. Write it into `DECISIONS.md` before any code, keep the file's Deliverable
and Anchor lines (`round.mjs` reads them), and keep the user's own brief in its own file: the spec is your reading
of it. Every later argument is settled there. Three lines that are most often left vague:

- **The light story, as one sentence**, before painting: where the key stands and its colour, what it falls across,
  what casts, what glows, what the air does. It decides the key's two angles, the casters, the emitters and the haze,
  and every later light change is judged against it.
- **Sizes, as shares of the frame's shorter side.** Lay the frame out round its subject, not the subject into the
  space left over, and size everything else from it, never by eye. A thing under its pixel floor at the chosen frame
  (`references/translate.md`, Choosing the frame) is a reason to change the frame or the framing, not to draw smaller.
- **The palette count.** Count it before the page runs with `paletteBudget` (`light.md` §14): mix ramps and air ramps
  add up fast, and `buildPalette` throws past 256.

## 3. References

The TARGET of a build is, in this order: the user's own picture when there is one (it sets subject, layout and key);
else the plan and the frame spec. `references/translate.md` says what each kind of input is the authority for and
how to turn it into the plan. A style anchor is optional: a gallery frame chosen for ONE property the work needs
most (`gallery.md` §2 and its anchor table), never for its subject. `round.mjs --anchor <file or gallery name>` takes
it, brings it to the frame's pixel scale and remembers it; with no anchor named it picks the engine render closest in
key and colour and says which: a default, not a choice, and never a reason to drift toward that render's subject.
Measure what the user brought into numbers (`refkit stats`, `refkit palette`, `look --ref`, `refkit plan`) before
painting. Generating candidates and locking them belongs to long budgets only (`references.md` §3).

## 4. Blockout

Every big mass is a flat block on its own layer, at its final depth, in its final value plane. Use one key light and
one emitter. Add no texture and no detail. The goal is a frame that reads at thumbnail size. Lit, this is the first
working version: the start of the look rounds (§9), not the deliverable.

Runnable skeleton: a locked-camera still. Save it as `blockout.js` in a project made with `new-project.mjs`, load it
from a copy of `index.html` with `main.js` changed to `blockout.js`, and shoot it.

```js
// @ts-check
// Blockout: a still / locked-camera shot with every big mass as a flat block on its layer, one key, one emitter.
import { createApp, bakeScene, Z, rampFrom, buildPalette, registerPalette, hexToLinear } from './engine/pixelcore.js';

const W = 640, H = 360;                                                    // = the project's --size
const WALL = rampFrom([0x16141c, 0x4b4552, 0x8d8379, 0xd6cbb6], 12);      // main material, dark -> light
const AIR = rampFrom([0x232c44, 0x6f7f9c, 0xd2d8de], 7);                   // what is seen through the opening
const WARM = rampFrom([0x6e3418, 0xd88a3c, 0xfff0c4], 5);                  // the one emitter
registerPalette('blockout', buildPalette({ ramps: [WALL, AIR, WARM] }));

const scene = {
  camera: { x: 0, y: 0 },                                                  // locked: layer px = screen px
  enter(/** @type {any} */ app) {
    const baked = bakeScene({
      seed: app.seed, view: [W, H], size: [W, H],
      layers: [
        { name: 'sky', z: 1, parallax: 0.05 },                             // painted sky: exact colours, unlit
        { name: 'far', z: Z.BG2, parallax: 0.5 },
        { name: 'play', z: Z.SURFACE, parallax: 1, finish: true },
        { name: 'front', z: Z.NEAR, parallax: 1.25 },
      ],
      stages: [
        { name: 'sky', paint(ctx) { const S = ctx.layers.sky; for (let i = 0; i < 4; i++) S.rect(0, i * 45, W, 45, AIR[6 - i]); S.rect(0, 180, W, 180, AIR[2]); } },
        { name: 'far', paint(ctx) { const F = ctx.layers.far; F.rect(300, 120, 70, 90, AIR[1]); F.rect(380, 100, 40, 110, AIR[1]); } },
        { name: 'play', paint(ctx) {
          const P = ctx.layers.play;
          P.brush({ z: Z.WALL, occ: 0 }); P.rect(0, 0, W, 300, WALL[5]);   // back wall (behind the actors)
          for (let y = 80; y < 220; y++) for (let x = 280; x < 440; x++) P.erase(x, y);   // the opening
          P.brush({ z: Z.SURFACE, occ: 255 }); P.rect(0, 300, W, 60, WALL[4]); // floor
          P.brush({ z: Z.PROP, occ: 0 }); P.rect(150, 236, 4, 64, WALL[3]);                // lamp post: fixtures occ 0
          P.brush({ z: Z.PROP, occ: 0, emis: 230 }); P.rect(148, 228, 8, 8, WARM[3]);      // its flame
        } },
        { name: 'front', paint(ctx) { const N = ctx.layers.front; N.rect(0, 0, 40, H, WALL[0]); N.ellipse(560, 380, 120, 70, WALL[0]); } },
      ],
    });
    app.renderer.setEnvironment({
      palette: 'blockout', loop: 6,
      ambient: { near: [0.12, 0.11, 0.14], far: [0.2, 0.2, 0.26] },
      sun: { dir: [0.45, 0.89], color: hexToLinear(0xffd7a8), intensity: 1.2 },
      fog: { near: [0.2, 0.22, 0.3], far: [0.4, 0.44, 0.52], start: 0.6 },
      bloom: { threshold: 0.9, intensity: 1.4, radius: 8 },
      frame: hexToLinear(WALL[0]),
    });
    app.setLayers(baked.layers);
  },
  render(/** @type {any} */ r) {
    r.addLight({ x: 152, y: 232, color: hexToLinear(0xffb062), intensity: 1.1, radius: 120, kind: 'point' });
  },
};

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')),
  width: W, height: H, seed: 1, scenes: { main: scene }, initial: 'main', audio: null });
app.start();
```

```sh
sed 's/main.js/blockout.js/' index.html > blockout.html
node $S/scripts/serve.mjs --port $PX_PORT --detach
node $S/scripts/shot.mjs blockout.html --out shots/v01/a.png --view final,albedo,light,depth --scale 2
node $S/scripts/round.mjs blockout.html --anchor warm-interior-lamplight    # the first look round (§9)
```

Then judge the blockout:
- **Thumbnail test:** shrink the frame and the reference to 160 px wide and put them side by side. Masses, value
  planes and the light pool must already match. Use `--width`: `--to WxH` stretches a reference with another aspect.
  ```sh
  node $S/scripts/refkit.mjs resize shots/v01/a.png shots/v01/thumb.png --width 160
  node $S/scripts/refkit.mjs resize ref/anchor.png ref/thumb.png --width 160
  node $S/scripts/refkit.mjs sheet shots/v01/vs.png ref/thumb.png shots/v01/thumb.png --names ref,v01
  ```
- **What a blockout gets right:** the masses, the layers, the depths and the opening. In the albedo view the wall,
  floor and frame are three flat tones. **What it gets wrong, and should:** `look` fails it on flat share and
  contrast (measured: flat 80 %, local contrast 0.000). Do not chase checks yet.
- Rules that hold:
  - A recess painted after its surround is dropped by the z-test. Paint recesses first, or use
    `brush({ ztest: false })` (`scenes.md`).
  - With a locked camera, paint every layer in its own px. `ctx.toLayer` is for scrolling scenes.
  - Anything seen through an opening goes on a sky layer (z ≥ 0.97 is sky; `Z.SKY` is 1.0) with no `sky.glow`
    block. It keeps its exact colours (`light.md` §15).
  - Back walls, pillars and counters that a lamp must light past are painted `occ: 0`, as in the skeleton. Parallax-1
    layers paint `occ 255` by default, and a wall at `occ 255` hides every lamp behind it (`light.md` §15).

## 5. Light

Order: key → fill (ambient) → emitters → air (fog, shafts, fx beams) → bloom → grade. Change one family per
iteration. Field meanings and ranges are in `light.md`.

**Sweep instead of guessing.** Tune numbers through the URL with `env=`, a LightEnv patch merged into the scene's
env, and shoot variants into one labelled sheet:

```sh
node $S/scripts/shot.mjs blockout.html --out shots/v02/sweep.png --cols 3 \
  --vary base= \
  --vary 'amb.2={"ambient":{"near":[0.2,0.19,0.22]}}' \
  --vary 'sun.8={"sun":{"intensity":0.8}}'
```

Each variant also lands at `shots/v02/sweep_<label>.png`.

**Light × material needs in-between palette tones.** Additive or coloured light over a material snaps to whatever
palette entry is nearest. Without in-between steps it jumps hue. In the blockout above, the warm lamp pool shows a
bright orange outer ring. Adding one narrow mix ramp, 4 steps starting just above the wall's body tone, turns the
pool into warm-grey steps and removes the ring:

```js
registerPalette('blockout', buildPalette({ ramps: [WALL, AIR, WARM, rampFrom([0x857670, 0xb39684, 0xdcbc9c], 4)] }));
```

A WIDE mix ramp in the same place (6 steps reaching down to near-black) recolours the whole sun-lit wall brown. A
mix ramp catches everything near it in colour. Keep it narrow, then look at the full frame again. `litRamp` and
`mixRamps` compute these ramps from the env instead of by hand (`light.md` §14).

Rules that held across finished frames (fields in `light.md`):
- **Key against shade.** Aim for a key : shade luminance of about 1.7–2 : 1 on mid-tone albedo. A high fill with a
  weak key (about 1.2–1.4 : 1) looks flat whatever the colours.
- **A big emitter** (any large glowing opening or panel): `addAreaLight` samples just outside its outline, or
  `areasFromEmitters`. A single point light inside the emitter is soaked by the emitter's own occluders.
- **Silhouettes near strong lights:** bake them in steps 0–1 of their ramp, or mark them `unlit`, or they shift hue.
## 6. Detail: the quality levers

The look rounds (§9) spend most of the budget here. Each round's three biggest differences from the anchor almost
always come from this table; fix the biggest first. Detail goes where the eye goes (walkable tops, emitters,
interactables, the subject); keep about 70 % of the frame calm and 30 % detailed.

What the frame shows, why, and what to do instead is kept in three tables, by family, so a difference maps to a
primitive and not to a subject: `references/surfaces.md` (Failures and what fixes them: flat fills, wrong material,
face-on slopes, stamps, speckle), `references/motion.md` (Failures and what fixes them) and `style.md` §16 (common
misses). Light faults go by operator: `references/primitives.md` (Light operators: the "without it / when
wrong" column), with the fields in `light.md` §10–§15. Judge each large region for what it is MADE OF, not only its
tone (`references/translate.md`, Compare by region and by material).
Rules that hold while detailing:
- **Clusters, not speckle.** The smallest mark on a surface is 2 px. 1 px threads only when they are connected;
  points of light (stars, sparks, glints) may be 1 px. Find stray pixels with `look --maps` (red = isolated px). For
  thin rotating or toothed parts, use `occ 0` and flat shade.
- **Built surfaces read straighter than organic ones.** Break masonry and timber with hanging growth, chipped
  edges, thread marks and clutter. Value planes (big flat lit planes against mid-tone shadow) still matter more
  than texture.
- **Organic masses.** Soft noise puffs read as bubbles. Use `scallopLine` for round-part edges, `bladeFan` for
  pointed parts and `markMass` for many small parts.
- **Rotated shapes** must be inverse-mapped (`PixelBuf.ellipseRot`, `paintRotated`, `Plate.poly`). Forward-mapped
  rotation leaves a hole lattice that looks exactly like palette dither.

## 7. Motion

Games: simulation lives in `update(dt)` with fixed 1/60 s ticks. Films, loops and stills: make every motion a pure
function of `r.time` with whole cycles per loop, and set `env.loop` to the loop length. Replace `render` in the
blockout with this (and import `wave`, `cycle`, `makeStyle`):

```js
const LOOP = 6;                                                           // seconds; also env.loop
const ROPE = makeStyle({ z: Z.ACTOR, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
const BOB = makeStyle({ z: Z.ACTOR, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'round' });
// in the scene:
  render(/** @type {any} */ r) {
    const t = r.time;                                     // the seek time under __px.time(t): a pure function of t
    const a = 0.35 * wave(t, LOOP, 2);                   // 2 whole swings per loop
    const x = 470 + Math.sin(a) * 60, y = 40 + Math.cos(a) * 60;
    r.batch.style(ROPE); r.batch.line(470, 40, x, y, 1, WALL[2]);
    r.batch.style(BOB); r.batch.circle(x, y, 4, WALL[7]);
    r.addLight({ x: 152, y: 232, color: hexToLinear(0xffb062), intensity: 1.1, radius: 120, kind: 'point' });
    const k = Math.floor(cycle(t, LOOP, 1) * 12);         // a dust mote that steps 12 times per loop
    r.fx.rect(300 + k * 9, 150 + (k % 3) * 4, 1, 1, WARM[4], 0.8);
  },
```

Check the seam and the motion:

```sh
node $S/scripts/shot.mjs blockout.html --out shots/seam/t0.png --t 0
node $S/scripts/shot.mjs blockout.html --out shots/seam/t6.png --t 6
cmp shots/seam/t0.png shots/seam/t6.png && echo seamless
node $S/scripts/record.mjs blockout.html --out clips/loop.mp4 --seconds 6 --twice --motion
```

`record --motion` prints the mean change per frame and the seam (last → first frame change). For a seamless loop
the seam is close to the mean, about 1–1.6×. A scene that is not a loop measured about 3×.

**Flicker boils.** Measured on this scene: a ±10 % smooth flicker on the lamp tripled the pixels changing per
frame (0.20 % → 0.68 % of the frame), because every palette band edge round the pool moves. A stepped flicker
was calmer on average (0.31 %) but jumped 3.8 % of the frame at each step. Flicker the flame's own pixels (shape
and emissive) instead of its cast light. If the cast light must flicker, keep it small and slow, and look at the
`--motion` map. Timing and rigs are in `characters.md`; loop rules are in `formats.md`.

## 8. Sound, capture, check

- **Sound** (`sound.md`): synth placeholders cost nothing. The starter's `audio: { manifest: {} }` plays every id
  through a recipe. Generate real files last, only for ids that have a caller.
- **Capture** (`formats.md`):
  - `shot.mjs --scale 2|3` for stills;
  - `record.mjs` for mp4 / gif;
  - `build-single.mjs` for one shareable HTML file.
- **Check** (`checks.md`):
  - 0 console / GL errors;
  - determinism (`--twice`);
  - the loop seam;
  - `rigid.mjs` for scrolling scenes (`checks.md` §4); a played clip: `record.mjs --game`, the pilot's route lint;
  - `look.mjs` against the references;
  - frame time and load for games.

## 9. The build → look → fix loop

One iteration = one family of change → shoot → LOOK → write one line → keep or revert. Aim for 1–3 min per
iteration. Shooting takes about 0.6 s per capture; a look round (`round.mjs`) about 1 s.

1. **Shoot into a numbered folder**, always with the same views:
   `node $S/scripts/shot.mjs index.html --out shots/v07/a.png --view final,albedo,light --scale 2`.
2. **Look at the image itself** with the Read tool, every time:
   - the full frame at 1× (or ×2);
   - 2–4× crops of three places: the focal point, the darkest area and the busiest area. For example:
     `node $S/scripts/refkit.mjs crop shots/v07/a.png shots/v07/c1.png 200 120 160 90 --scale 4`
     (the crop is in the pixels of the file you pass).
   - the debug views. `albedo` shows painted light or a missing value plane. `light` shows the light shapes, rings
     and soaked emitters. `depth` shows a layer at the wrong z. `emissive` and `occluder` show what glows and what
     casts.
3. **After every 2–3 iterations, a look round** (binding, until the capture mark). One command does the work:
   ```sh
   node $S/scripts/round.mjs                                # the page is index.html; add --t / --step / --cam as shot.mjs
   ```
   It shoots final, albedo and light at 1× into `shots/rounds/rNN/`, writes `sheet.png` (the anchor beside the frame
   at the same pixel scale; albedo and light; 4× crops of the frame's 2 busiest places, its calmest lit place, its
   calmest dark place and the two tallest actor boxes, and the same of the anchor) and `vs-prev.png`. It prints the
   numbers with what each measures and the lever that moves it, every actor's lit-frame check (`characters.md`
   §0.6), the page's engine warnings (a light the budget faded, a light inside a solid, a back wall at `occ 255`),
   and last a block of at most 5 lines: `== NEXT (verdict) ==` with LOOK, DO, LEVER (the section to READ first) and
   TIME (the next round and the final capture). Read that block whole; it is the only part that tells you what to do.
   - LOOK at the sheet: the full frames first, then each crop pair. The busy crops show texture and form at pixel
     level; the calm crops show whether a big lit or dark area holds anything (`style.md` §16).
   - Write the **3 biggest differences**, biggest first, each with where it shows and its lever (§6), tagged with the
     lever id when it is one (`[plain]`): `round.mjs --note "…" "…" "…"` fills the LATEST round (the one just run)
     and prints which. Judge what the eye sees at 1×: a flat mass, round-blob texture, an empty calm area, a crude
     figure, rings in a pool. Not a metric.
     ```text
     ## round 03 · min 21/45 · vs source/daylight-fog-layers · shots/rounds/r03/sheet.png
     - r03.1 right cliff is a flat cut-out, anchor's masses are lit forms with ledges -> light.md §12 on the mid layer
     - r03.2 [plain] far plane is one fill, anchor's haze holds 2-3 faint silhouettes -> scenes.md §8.21
     - r03.3 [figures] walker is a capsule with stick arms, anchor's figures carry form -> characters.md §0
     ```
     `--round N` writes to another round; `--append "…"` adds a line to a round that has its notes; `--item 2 "…"`
     corrects line 2. Fewer than 3 notes drop the empty slots, so no `?` is left behind. A capture round's stub has
     one optional line instead of three `?`.
   - Fix difference 1 next, in 1–3 changes; the next round says whether it is gone. A difference that survives two
     rounds needs a different lever. When a word keeps coming back in your notes ("perspective", "faces", "tree
     repeats"), NEXT names it as the biggest difference left, even one you set out of scope. Notes are read by
     clause: a clause that says a thing was fixed, replaced, removed, rebuilt or repainted ("heaps instead of
     domes") does not count and clears the word's earlier rounds; "the sea now reads as stripes" is a difference.
   - **Read the measured rows before the notes.** After `value structure` the round prints `layout dE`, `far band`,
     `mid plane %`, `repetition %`, `motion by area`, `key motion` and `figures / clip`, each with a WARNING when
     open: `LAYOUT off`, `FAR BAND`, `REPETITION`, `STILL MASS`, `KEY STILL`, `FIGURE OVER THE SAMPLE` (`checks.md`
     §1). They see what the tone rows miss: a wrong-coloured third of the frame, a field of one stamped shape, a
     sea that never moves, a key that drifts in the numbers only, legs lost in one state. A figure off screen at the
     still is "off screen (not judged)", never a failure.
   - **A round is a look, not a screenshot.** A round under 2 min after one with no notes is refused (`--force`
     overrides); `shot.mjs` is the quick check. Rounds run about once a minute with empty notes are a
     screenshot loop: the anchor comparison never happens.
   - The anchor is remembered in `shots/rounds/anchor.txt`; `--anchor` changes it. When the brief's mood differs from
     the anchor's, add a key anchor (`--key bright-day`, `gallery.md` §2). **A photo or painting as `--anchor`** sets
     subject, layout and key only; style is judged against an engine render (`--style <name>`; `gallery.md` §2).
   - **The moment:** `--params "mode=b&n=2"`, `--t`, `--step` and `--cam` are remembered per shots folder, so every
     round shoots the same frame; `--params ""` clears them. `--frame <png>` runs a round on a capture you have.
   - **A UI screen:** `round.mjs --hud` keeps the UI in the shots. **Several screens or targets** (a model sheet and
     its scene, a menu and a map): `round.mjs --scene <name>` (its own `shots/<name>/`, anchor and LOG), alternating.
   - When a complete version exists (every element of the brief at its place and lit; a game that plays start to
     end; every view of a sheet; a film with every beat), say so once: `round.mjs --complete`. Files in `out/` or six
     rounds count too. NEXT names levers from §9.1 once that is true and 35 % of the budget has passed.
   - By hand, when you need other crops: `refkit.mjs sheet` with `--scale 1` makes every cell the first image's size,
     so a 2× shot is box-shrunk back to its exact 1× pixels; crops are in the pixels of the file you pass.
     ```sh
     node $S/scripts/refkit.mjs sheet shots/r03.png ref/anchor.png shots/v07/a.png --scale 1 --names anchor,v07
     node $S/scripts/refkit.mjs crop ref/anchor.png shots/r03_ref.png 240 120 160 90 --scale 4   # matching element
     node $S/scripts/refkit.mjs crop shots/v07/a.png shots/r03_v07.png 480 240 320 180 --scale 2  # same place, 2× file
     ```
   - `--label-path` labels each image with its parent folder, so iterations all named `a.png` stay apart in a sheet
     of several iterations: `refkit.mjs sheet shots/hist.png shots/v03/a.png shots/v07/a.png --label-path --scale 1`.
4. **Write one line per iteration** in `shots/LOG.md`: what changed, what got better, what got worse, keep or
   revert. This log becomes the method notes at the end.
5. **When a number says something is wrong but you cannot see where,** use `look.mjs --maps` (red isolated px,
   cyan flat areas, yellow largest flat region) and `record --motion` (where pixels change).

### 9.1. Levers: where the rest of the time goes

A revert means the lever is spent, not the work. Once a complete version exists, every NEXT names one lever and the
section to READ for it, ranked by what the round measured (figures that fail the lit check, actor boxes under the
size guidance, a big flat area, dead dark blocks) and filtered by deliverable. A lever **stays** until notes tagged
with its id show it was worked in 2 rounds (or it was named 4 rounds running); it is **spent** after 3 worked rounds
whose measured gap is not open, or with `round.mjs --done <id> "why"`. **Spent needs evidence**: the lever's own
number (value structure, flat %, edge density, light range, plane normals, motion cover, figures) must have closed
or moved since it was first measured; an open gap that has not moved is refused, with the numbers, and the evidence
is written under the SPENT line. A lever no number measures (sound, timing) is taken on the reason; one that does
not apply (no sound in a GIF brief): `--done <id> --na "why"`. There is no "all levers spent" before the budget
ends: NEXT re-opens the lever with the largest measured gap and names the region; with no gap open at all it names
the lever whose number is NEAREST its limit, and a lever named in the last 8 rounds counts for less, so they rotate.
Never idle instead. The measured rows feed the same levers: repetition and layout → `plain` (layout → `light` when a
region is off in value), far band, mid values and key motion → `light`, still masses → `motion`, figures over the
clip → `figures`. A SEAM warning is printed for a loop only (never for a game, a still, a UI or a sheet), and says
when the `--check` file it read is older than the code.

| id | lever (ranked) | what to do | READ | for |
|---|---|---|---|---|
| `figures` | figures and faces | the right body plan (non-humans are not a biped with another head), face and hands that read at 1× on the lit frame, 4–5 tones per part | `characters.md` §0, §0.6 | all |
| `views` | a real silhouette per view | front: both eyes, both legs; back: no face; three-quarter: near limbs on the near side; each view fills 60–80 % of its cell | `characters.md` §19, §0.7 | character |
| `timing` | action timing and follow-through | anticipation, a held key, overshoot and settle; contacts on the beat | `characters.md` §12, §5 | character, loop, film, game |
| `cloth` | cloth and hanging parts | coats, capes, straps as wave-cloth panels pinned at the top, a ramp step per fold | `characters.md` §20, §10 | character |
| `carried` | light the figure carries | kind spark on the hero band with a light follower; the carrier keeps its colours | `characters.md` §11 | character |
| `focal` | detail density at the focal area | 2–3 scales of marks, the strongest value contrast and the crispest edges where the eye lands | `style.md` §9, §6 here | still, loop, film, game, UI |
| `plain` | the biggest plain area | the calm crop: 2–4 large value steps, a far silhouette a step off the haze, soft fields, a shaped fog bank, moving light | `scenes.md` §8.21, §8.11 | still, loop, film, game, UI |
| `light` | the light view alone | pools that land on things, form inside the shade, no discs or rings (`--view lightstops`) | `light.md` §7, §12 | all |
| `framing` | framing ink with structure | shaped masses with a rim, 10–20 % of the frame; in a dark scene a rim from the key or a near emitter | `scenes.md` §8.10 | still, loop, film, game |
| `motion` | life: motion and reaction | one wind through everything that hangs or grows, things that part and ring when an actor passes, a light that answers an event, a flock, air in the light; cloth, hair, a breath, follow-through | `life.md` §1; `characters.md` §20, §0.1 | loop, film, game, UI, character |
| `sound` | sound | an ambience bed plus the events the eye sees; seamless over a loop | `sound.md` §9, §3 | loop, film, game, UI (not GIF/PNG only) |
| `states` | every UI state | hover, pressed, focus, disabled; transitions; icons 60–75 % of the slot | `formats.md` §7 | UI |
| `level` | level length and beats | the autopilot's clear time against the brief; a hazard, a gap, a ride, a set piece | `formats.md` §3 | game |
| `second` | a second shot | another moment, crop or close-up, in its own round (`--t`, `--cam`) | `formats.md` §4 | still |

**Order by deliverable.** The table's order holds for stills, UI and characters. A game is carried by its light and
by a world that moves and reacts before its detail: `figures`, `light`, `motion`, `timing`, `focal`, `plain`,
`framing`, `sound`, `level`. A loop or a film ranks `light` and `motion` above `plain`. Two measurements move a lever
to the front: **flat light** (the round's `light range` under 0.9 stops, or the fill over the ceiling: `light.md`
§10) names `light` and prints a WARNING each round; **too little life** (under 6 live kits on screen, or in a game
nothing reactive, or nothing that reacted during a piloted run, or a `motion cover` under 45 % of the screen tiles
or 20 % of a depth plane at a still camera: `life.md` §5) names `motion`, with the static regions. Above both: the
**value structure** off the reference (dark share, L p5, edge density: `checks.md` §1) is the top lever, `light`
for darks ("washed": cut the haze, `light.md` §4 day-stack) or `focal` for edges alone. The `LIGHT BY PLANE` hints
(a plane with flat normals, shade painted into albedo, no cast shadow on the play plane) join the `light` lever's why.

Before the last lever, take one fresh full-frame look at 1× and at 3× beside the anchor: the biggest difference
you have stopped seeing is usually the next round's first line.

### 9.2. A character or model sheet

The deliverable is the figure, so the rounds judge the figure. Read `characters.md` §0 (pick the body), §0.6, §0.7,
§19, §20, §11 and `formats.md` §6 first.
1. **Design before code** (3–5 min): thumbnail the silhouette of each view at 1×, and list what each view must show
   (both eyes from the front, no face from behind, which parts swap sides). A locked generator concept per
   `references.md` §3 when the brief allows one. Pick the body plan from the §0 table, never a biped for a non-human.
2. **Two targets, two folders:** the sheet and the scene each get `--scene` (`round.mjs --scene sheet --params
   "mode=sheet" --anchor creature-closeup --key sheet`, then `--scene street`), alternating, so the primary
   deliverable is judged every other round. The sheet's views come from `pose.yaw` and `turnaroundView`, lit by
   `sheetEnv()` (no ghost shadow on the backdrop).
3. **Loops** (walk, idle, an action) are whole cycles, checked with `record --check`, captured as GIFs cropped to the
   actor (`record.mjs … --gif --box <actor>`), upscaled by whole numbers.
4. The levers rotate through `views`, `figures`, `timing`, `cloth`, `carried`, `light` and `motion`.

## 10. Judge against the reference

Statistics can match while the picture does not: a mood score of 85 can sit beside a frame a viewer would score 55
(a correct block-in, not a match). Judge in this order, against the user's picture when there is one and
against the plan and the spec when there is not:

1. **Same scale, side by side.** `round.mjs` brings the target to the frame's pixel scale and sheets them together
   with 4× crops.
2. **Region by region, for material.** `refkit.mjs regions` compares each named region's mark direction, mark size
   and shade share and names the primitive that moves the worst one (`references/translate.md`, Compare by region and
   by material). At 4×, without knowing the brief, say what each large surface is made of.
3. **Numbers last.** `look.mjs frame.png --ref target.png` (`checks.md`). `refkit compare` measures mood only: below
   about 75 the mood or palette is wrong, and above about 80 it stops tracking what a viewer sees.
4. **Authority when sources disagree:** the user's words, then their own game or style, then the reference picture,
   then this skill's laws, then any example or gallery frame, then metrics. Clips win only on motion (phase order,
   amplitude); in a game, gameplay numbers override animation timing.
5. **Expect gaps the subject causes and write them down.** A fine-grid subject measures a higher local contrast than
   a calm reference, a many-hued one a higher hue entropy. Say what the gap is and why, then keep the calm areas calm.

## 11. Keep what is better, revert what is worse

- **Keep an approved state.** When a frame is clearly better than everything before it, snapshot the code and its
  captures:
  `mkdir -p approved/v07 && cp -R main.js src shots/v07 approved/v07/`. Shoot the approved state at fixed cameras
  and times (`--t`, `--cam`) and keep those images as the baseline.
- **Every change gets a before / after pair** at the same cameras, times and scale. Promote a change only when it
  is **better than the approved state, not merely different**: better region by region (§10), not only on a
  metric.
- **Revert at once when a change makes things worse**, even if it fixed the metric it targeted. Do not stack fixes
  on a regression. Copy the approved files back and try a different approach.
- **Know which build is being judged.** Compare against what the user actually looks at (same URL, port and
  build). A fix made on a stale copy is wasted.
- **One variable per iteration while tuning numbers.** Sweep (§5) when there are several candidates. When two
  metrics fight, the eye and the reference decide.

## 12. Critic passes

A critic is a fresh pass with no stake in the work: another agent, or you after switching context. It is read-only
on the code.
- **When:** after the light step (about 40 % of the budget), after detail, and before delivery. In a 30 min job,
  do one self-critic at minute 25.
- **What the critic receives:**
  - the brief page;
  - the references and their ignore lists;
  - the capture set (final + albedo + light, 1× and crops, side by side with the reference);
  - the previous verdict;
  - the instruction to LOOK at every capture.
- **Scale anchor:** 90+ means it could pass for the reference's own work; 70 means correct but plainly weaker; 50
  means a correct block-in.
- **Dimensions** (score each 0–100):
  - **style:** palette, hue spread, value planes, materials, edges, density, framing;
  - **light:** balance, pools and falloff, shadows, air, bloom, rigid background, boil at rest;
  - **motion:** timing, weight, secondary motion, seams;
  - **composition / readability:** focal point, actor readable at 1×;
  - for games, add **feel** (controls, camera, feedback) and **perf** (frame time, load, memory, errors).
- **Output:** JSON, so the next iteration can act on it. Every finding needs evidence (a capture and a crop) and a
  target number.
  ```json
  { "area": "light", "score": 62, "previousScore": 55, "summary": "…",
    "resolved": [{ "id": "L3", "status": "fixed|partial|open|regressed", "note": "…" }],
    "findings": [{ "id": "L4", "severity": "blocker|major|minor|polish", "title": "…",
                   "evidence": "shots/v09/c2.png: lamp pool is a hard orange ring", "suggestion": "mix ramp 4 steps",
                   "target": "no hue jump > 30° inside a pool", "files": ["main.js:palette"] }],
    "regressions": [] }
  ```
- **Act on it:** blockers and majors first, one finding per iteration, re-shoot the same captures, then re-run the
  critic on the changed areas only. Before trusting a scoreboard metric, check what it really measures: a metric
  that is true by construction proves nothing.

## 13. Time traps

The traps that cost the most time, and what to do instead:
- **Stopping early, or idling to the mark.** Besides stopping at the first working version (§1): stopping at 60–70 %
  because the last rounds were reverts, sleeping in a shell loop until 80 %, or stopping early for fear of the
  capture time. Every NEXT names a lever and its section; spend the minutes there (§9.1). Deliver early only when
  the user asked for speed.
- **Filtering the round's output.** Piping `round.mjs` through `grep`, `tail` or `cut` cuts off the section that
  names the fix. The output ends with one `== NEXT ==` block of at most 5 lines; read it whole.
- **Rounds as screenshots.** A round per single tweak (more than one a minute) wastes the budget: change several
  things per round (§9, step 3). A round follows one lever's 1–3 changes; an un-noted round under 2 min ago refuses
  the next one; `shot.mjs` is the quick check.
- **`--complete` on a blockout.** Marked at 18–25 % of the budget, it flips NEXT into levers before the work exists.
  Complete means every element of the brief at its place and lit; NEXT keeps the build advice until 35 %.
- **Recording the deliverable again and again, or guessing its time.** Five full recordings can eat a fifth of a
  30 min budget, and a guessed capture time freezes the content too early. Check with `record --check` or a short
  clip, time the final one with `record --dry-estimate`, and capture when NEXT says (§1).
- **Faking a light problem with overlays or palette tricks.** Star-shaped cores come from a back wall left at
  `occ 255`, and a key lamp vanishes silently over the light budget: no bloom or soft-light sweep fixes either. The
  round prints both engine warnings; read them before tuning (`style.md` §16).
- **No anchor because the user gave no reference.** Skipping the anchor saves no time, because `round.mjs`
  always has one: name a gallery render for the property you need (SKILL.md "Pick an anchor"), or it picks the closest.
- **Rebuilding what the kit has.** The parts most often rebuilt by hand: platformer physics and demo bots, pointer
  hit tests, smoke, sphere normals, wing rigs, swarms, pose sheets, music loops, GIF crop scripts and Node bake
  runners. The kit has `createPlatformer` with ladders, one-way ledges, rides and swimming plus `createPilot` (`framework.md` §10.5),
  `createUiHits` (`formats.md` §7), `fx.plume` (`scenes.md` §8.18), `fogBank` (§8.11), `treeTrunk` / `crownMass`
  and `varySet` (§8.28), `createRoom` and `shaftFan` (§8.27), `staggerOn` (§8.29), `shapeNormals` (`light.md` §16),
  `createPlan` for non-human bodies (`characters.md` §0.7), `createWing` and `loopFlight` (§16), `createFlock`
  (§10), `turnaroundView` and `sheetEnv` (§19), `createSequencer` (`sound.md` §3), `record --box` (`formats.md` §6)
  and `node-run.mjs` (`framework.md` §13). Search the references' contents lists before inventing.
- **A bake that hangs.** A swapped argument (`PixelBuf.line` takes `color, width`; `batch.line` takes `width, color`)
  would draw a line millions of px wide; `PixelBuf.line` throws a `RangeError` naming both orders instead. Any
  other endless loop prints "page busy … stuck in" with the stage and line; read that, or run
  `node $S/scripts/node-run.mjs main.js` (`framework.md` §5, §13).
- **Reading engine source before the docs** (15–35 min, §1). The references and the starter's header cover the
  first frame.
- **Wrong server or port.** The scripts refuse a relative URL when the server on the port serves another folder.
  Use the port `new-project` prints. A shot of the wrong project looks like "my change did nothing".
- **Sizes read off generated concepts.** Generated scenes draw actors 1.4–2× too big. Normalise every
  measurement to the actor's height, and size things from the brief.
- **Over-production.** Rendering eight options when one was wanted, or three art directions, costs time and
  attention. Pick one and say why, or ask.
- **Fan-out on a focused bug.** One agent with the reproduction and a metric beats a team. Fan out only for broad
  independent work.
- **Heavy parallel captures heat the machine.** Run at most 2–3 headless captures at once, and reuse frames on
  disk.
- **Generating assets ahead of callers.** Sound or art with no code calling it is wasted budget. Generate for ids
  that exist in code.
- **Long renders in one piece.** Build films in independently renderable parts with the same encode settings, then
  join them without re-encoding (`formats.md`).
