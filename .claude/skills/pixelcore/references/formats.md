# Formats — game, still, poster, loop / film, animated character, UI screen

**Read this when:** you choose the deliverable's format and size; you build a game, a still, a poster, a loop, a
film, a character sheet or a UI screen; you capture stills, record video or build a single file.

Every format is the same engine and the same page: a scene in `createApp`, captured through `window.__px`. What
changes is the internal size, whether the camera moves, how time is driven and which script makes the deliverable.
Nothing in the engine assumes one size, aspect or view: sizes below are presets and worked examples.
API names: framework.md. Paths are relative to the skill folder; `S=<skill folder>`; run scripts as `node $S/scripts/<name>.mjs` from the
project folder (relative page URLs resolve against `http://localhost:$PX_PORT`).

## Contents
1. [Pick a format](#1-pick-a-format)
2. [Sizes and aspect presets](#2-sizes-and-aspect-presets)
3. [Game](#3-game)
4. [Still and poster](#4-still-and-poster)
5. [Loop and film](#5-loop-and-film)
6. [Animated character](#6-animated-character)
7. [UI screen](#7-ui-screen)
8. [Capturing stills: shot.mjs](#8-capturing-stills-shotmjs)
9. [Recording video: record.mjs](#9-recording-video-recordmjs)
10. [Single-file build and budgets](#10-single-file-build-and-budgets)
11. [Porting notes (untested)](#11-porting-notes-untested)

## 1. Pick a format

| format | camera | time | deliverable | checks |
|---|---|---|---|---|
| game | follows the actor, scrolls | real-time ticks, input | page / single HTML file | rigid.mjs, perf, 0 console errors |
| still | locked at (0, 0), scene = view | one seek `--t` | PNG ×N nearest | look.mjs vs refs |
| poster | locked; portrait or print size | one seek | PNG ×N, lettering baked or UI | look.mjs, read at 1× |
| loop | locked (or a closed path) | pure f(`r.time`), period T | MP4 + GIF | `record --check` (t 0 ≡ t T, seam), `--twice` |
| film | path camera, cuts = scenes | pure f(`r.time`) or ticks replayed | MP4 | `--twice`, rigid.mjs when it scrolls |
| animated character | locked, actor centred | cycle of T | frame strip / sheet, GIF | foot slide, loop seam |
| UI screen | locked; UI on a lit backdrop | ticks (menus animate) | PNG / MP4 with `--hud`, page | text at 1×, palette tones, every state shown |

## 2. Sizes and aspect presets

`node $S/scripts/new-project.mjs <dir> --size <preset | WxH>` writes the size into the starter's `// px:size` line. Any
WxH works (the renderer takes width / height as parameters); keep both even.

**Sizes follow the frame (`assets/engine/core/scale.js`).** The unit is `k = shorter side / 360` (1 at 640×360, 0.5 at
320×180, 0.75 at portrait 270×480). `const S = setFrame(w, h)` (or `scaleOf(app)`, `scaleOf(layer)` in a painter):
`S.px(26)` a length in whole px, `S.len(46)` a speed or float length, `S.count(120)` a count over the frame (scales
with area), `S.fx(0.7)` / `S.fy(0.2)` a place as a share of the frame. Write every size, distance, radius and speed
"as at 640×360" through them, as the starter does; keep line weights, dither cells and the smallest marks (1–2 px)
as plain numbers. The engine's own px DEFAULTS scale the same way; a number you pass is px of your frame, as given.
`unit: 1` (createApp, or any kit) pins the 640×360 numbers. Compose by shares of the frame, never by one frame's px.

| preset | internal | ×2 | ×3 | ×4 | ×6 |
|---|---|---|---|---|---|
| `16:9` (default) | 640×360 | 1280×720 | **1920×1080** | 2560×1440 | **3840×2160** |
| `16:9-small` | 480×270 | 960×540 | 1440×810 | **1920×1080** | 2880×1620 |
| `16:9-tiny` | 320×180 | 640×360 | 960×540 | 1280×720 | **1920×1080** |
| `4:3` | 480×360 | 960×720 | **1440×1080** | 1920×1440 | 2880×2160 |
| `1:1` | 360×360 | 720×720 | **1080×1080** | 1440×1440 | 2160×2160 |
| `9:16` | 360×640 | 720×1280 | **1080×1920** | 1440×2560 | 2160×3840 |
| `21:9` | 840×360 | 1680×720 | **2520×1080** | 3360×1440 | 5040×2160 |

**Choosing the size** is a design decision per work, made from the deliverable's aspect and the smallest thing that
must read: `references/translate.md` (Choosing the frame). A larger frame suits wide views with small figures; a
smaller one gives chunkier pixels and larger figures for the same effort. Only whole-number upscales keep pixels
square; the page does this itself (largest integer scale that fits, letterboxed), the scripts with `--scale` /
`--upscale`.

**What scales with the frame, and what does not.** Scales (through `S.px`, `S.len`, `S.count`): the size of forms,
radii, reaches, distances, pattern cells, glow and haze widths, camera windows, speeds, particle counts. Stays in
whole px: line weights, dither cells, the smallest marks, a tile, a font's glyphs. Never scales: seconds, Hz, angles,
ratios, ramp steps. What a change of size can break is a pixel floor (a pattern cell, a ridge or a part under 3 px
drops out; a figure under its role's height stops acting): re-check the smallest thing that must read.

**Composition by shape of frame.** A plan's places are fractions, so one plan loads at any size, but a composition
is not aspect-free: re-stage it. Wide: the planes carry depth sideways, the subject sits off centre with room in
front of it, framing masses close the ends. Tall: stack the planes vertically (a foreground base, the subject in the
middle third, depth and sky above), let one upright mass or a column of light carry the eye, and keep the lower
quarter calm for a caption or UI. Square: one subject, framing on two adjacent sides, fewer planes. Branch in code on
`S.w / S.h`, never on a px count, and capture every deliverable format at its own size.
## 3. Game

- Scene camera: `createCamera({ viewW, viewH })` updated in `scene.update` with the hero's box (`cam.update(dt,
  hero.body)`; `cam.setScene({ pxW, pxH })` once, `cam.snap(hero.body)` after a teleport), `scene.camera = cam` — the
  starter does exactly this. The scene wider than the view (a grid from `parseGrid`, 8 px tiles; slopes at any angle
  from a heightfield, framework.md §10.5). Paint background layers in their own px (`ctx.toLayer` maps
  world points onto them); behind the play plane nothing may depend on the camera (light.md, rigid background).
- Input: `createApp({ input: { preset } })`, framework.md §10.5; feedback through `createFeel`; saves through
  `createStore`.
- A world that answers: one `createLife` with one wind, the kits near the hero's path, `life.actor(hero.body, vx, vy)`
  every tick and one `bridgeLife` table for landings and hits (`life.md` §1). The round counts it (`__px.life`).
- Transitions: `app.switchTo(name)` (fade 11 + 2 + 14 ticks, held while the new scene's light freezes).
- Ship: `setAutoQuality(true)` (or link with `?q=auto`), the single-file build (§10), budgets below.
- Check: `node $S/scripts/rigid.mjs index.html` (background must not re-form on camera moves; `--nofx` when the game
  draws moving weather with `r.fx`), `harness.mjs run` with a `perf` step for frame times, zero console errors
  (`--strict`).

**Recording gameplay.** `record.mjs` in its default time mode seeks every frame (`scene.time(t)`, or a replay of
ticks with NO input): the actor never does what a player would. Gameplay is recorded in step mode with scripted input, so the same file gives the same video:

```sh
cat > clips/run.json <<'JSON'
[ { "at": 0, "hold": "right" },
  { "t": 0.9, "tap": "jump", "ticks": 14 },
  { "t": 2.4, "release": "right" }, { "t": 2.5, "hold": "left" },
  { "t": 3.6, "release": "left" } ]
JSON
node $S/scripts/record.mjs index.html --out clips/run.mp4 --seconds 5 --input clips/run.json --hud --audio --twice
node $S/scripts/shot.mjs index.html --out shots/jump.png --input clips/run.json --step 70 --hud    # one moment of it
```

- Write the route as a timeline (keys `at` ticks or `t` seconds, `hold release tap ticks click pointer down stick`;
  framework.md §10.5). Iterate on it like art: shoot `--step n` stills at the beats, fix the timing, record.
- `--hud` keeps the HUD (the default drops it); `--audio` muxes the sound the game played (§9).
- `--game` is the check for a played clip or a pan: `--motion` with the camera taken out (each tile compared at its
  plane's shift) and no SEAM verdict, plus the `motion cover` line (static regions by name). Before the final clip:
  the pilot's lint is empty (`pilot.report().issues`: no standing hop) and the hero is not hidden behind the fore
  layer in the opening seconds (`occlusionOverClip`, `characters.md` §3.1): move the start or the framing mass.
- **Short route (≤ ~20 s): a timeline.** Exact and cheap to edit.
- **Long level (a minute or more, jumps tied to the terrain): an autopilot.** A timeline breaks every time the level
  changes. Instead the game drives itself under `?demo=1`: `createPilot(hero, route)` walks a list of steps (walk
  to x, jumping gaps and walls; climb a ladder; board a ride and get off at a stop; wait; a running jump; your own rule) and
  the hero reads `pilot.input` instead of `app.input` (framework.md §10.5). It is deterministic, so `record --params
  demo=1 --mode step` gives the same video every time. Ladders, one-way ledges, lifts, floating decks and carts (`createRide`)
  and swimming (`SWIM`) are options of the shipped controller: do not write your own physics.
  Check it reaches the end without a browser first: `node $S/scripts/node-run.mjs main.js --params demo=1 --ticks
  5400 --state` (90 s of play in well under a second). Give it a few deliberate beats (a pause before a big jump, a
  slide, a backtrack for a pickup) so it does not read as a bot.
- Seeks and autopilots: `shot --t` and the default time mode replay ticks from scene entry; an autopilot inside
  `update` replays with them (in a factory scene, fresh on every entry), so `--t` works without your own `time()`. A game with `time()` must re-run its sim in it.
- Watch the contact sheet (`clip.mp4.sheet.png`) before the MP4: a missed jump shows at once.
- **Pickups, checkpoints, zones** (`createTriggers`) and **jumps that reach something in the air** (`jumpArc`):
  framework.md §10.5. Debug an autopilot in ONE run: `node-run.mjs main.js --params demo=1 --ticks 5400 --trace 30
  --fields x,y,picked` prints the state every half second; `--until "s.picked >= 5"` prints the tick it happens.
- **Length against the brief.** "About two minutes of play" means the autopilot's clean run takes ~2 minutes: measure it
  with `--until` on the end flag. Short? Add level beats from the kit before polishing: a gap series, a moving
  platform, a second hazard, a set piece where the camera holds.
- **Capture once, budget it first.** While working, record 4–8 s pieces or read the contact sheet. Before the full
  video, `record … --dry-estimate` prints the projected capture time (§9: the first frames are the cheapest). A
  safety copy may be captured early; then keep improving and capture again if the code changed and time allows.
  Never wait idle for a deadline: spare minutes go to the weakest part of the frame.

## 4. Still and poster

Locked camera at (0, 0) with `size: [W, H]` = the view: every layer's px IS a screen px, at any parallax. Keep
background parallax < 1 anyway (scroll classes). Give the scene `time() {}`; animate nothing that the still does
not need. Capture with a seek so the frame is reproducible:

```sh
node $S/scripts/shot.mjs index.html --out out/still.png --t 0 --scale 3          # 640×360 → 1920×1080
node $S/scripts/shot.mjs index.html --out out/still.png --view final,depth,light # also out/still_depth.png, _light.png
```

Poster: portrait (`--size 9:16`, 360×640) or a print-ratio WxH; plan the value planes first (a dark frame, a lit
plane, one hot accent). Print size = internal × N nearest: 360×640 ×6 = 2160×3840. Lettering:

```js
// Lettering that belongs to the WORLD (a sign, a plaque, a title carved or lit in the scene) is baked into a layer
// with the PixelBuf's brush, so the engine lights it (emis > 0 makes it glow and feed bloom / GI).
const BIG = scaleFont(FONT_BOLD, 3);                                     // whole-number scales only
const titleStage = (W, y, ink) => ({ name: 'title', paint(ctx) {
  const P = ctx.layers.play;
  P.brush({ z: Z.PROP, occ: 0, emis: 160 });
  stampText(P, 'NIGHT SHIFT', W / 2, y, { color: ink, font: BIG, align: 'center' });
  P.brush({ emis: 0 });
} });
// Lettering that sits ON the picture (credits, captions, HUD) is UI: exact colours, never lit or snapped.
function caption(ui, W, H, text, ink) {
  font.draw(ui, text, W / 2, H - 16, { font: FONT_UI, color: ink, align: 'center', shadow: 0x000000 });
}
```

Add `titleStage(W, 120, ink)` to the bake's `stages`, call `caption` from `drawUi`, and shoot with `--hud` (shot adds
`nohud=1` otherwise). The fonts are 5×7 / 3×5 caps; lowercase renders as small caps; `mirror: true` in `stampText`
gives text read from behind glass.

## 5. Loop and film

A loop of T seconds is seamless when everything that moves is a pure function of `t mod T` with WHOLE cycles per loop.
`core/period.js`: `cycle(t, T, n)` (0..1 saw, n rounded), `wave(t, T, n, phase)`, `pulse(t, T, n, phase, width)`,
`loopWind(x, t, T, amp)` (sway; `windAt` from the paint kit is NOT periodic), `loopParticles({ count, life, T, seed
}).each(t, fn)` (closed-form particles; `life` snaps to a divisor of T), `snapPeriod(p, T)`, `periodicEnv(env, T)`
(sets `env.loop = T`: the engine's own breath, shaft sway and streaks snap to divisors of T and every drift stops —
without it the default 4.2 s light breath breaks a 6 s seam). Actors that enter or leave the loop: `loopPath`
(characters.md §6.1); a camera that travels one way: `loopPan` (scenes.md §8.20); per-frame things on a background
layer: scenes.md §8.19. A complete 6 s loop:

```js
// main.js — a seamless 6 s loop with a locked camera: every motion is a pure function of r.time
import {
  createApp, bakeScene, Z, PARALLAX, rampFrom, buildPalette, registerPalette, hexToLinear,
  makeStyle, valueNoise, cycle, wave, loopWind, loopParticles, periodicEnv,
} from './engine/pixelcore.js';

const T = 6;                                                            // loop length, seconds
const INK = rampFrom([0x0b0d12, 0x3a4250, 0x9aa6b4], 10);
const EMBER = rampFrom([0x5a2a12, 0xff9a4a, 0xfff0d0], 5);
registerPalette('loop', buildPalette({ ramps: [INK, EMBER] }));
const S_POLE = makeStyle({ z: Z.PROP, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });    // by the fire: occ 0
const S_FLAG = makeStyle({ z: Z.PROP, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
const FX_ADD = { blend: /** @type {const} */ ('add') };                    // hoisted: no per-frame object
const sparks = loopParticles({ count: 40, life: 1.5, T, seed: 3 });  // life snaps to a divisor of T
const EMBER_LIN = hexToLinear(0xffa050);

const film = (app) => {
  const W = app.width, H = app.height, floor = H - 50, fx = Math.round(W * 0.35);
  return {
    camera: { x: 0, y: 0 },                                             // locked: layer px = screen px
    enter() {
      const baked = bakeScene({ seed: 2, view: [W, H], size: [W, H],
        layers: [
          { name: 'far', z: Z.BG2, parallax: PARALLAX.BG2 },             // parallax < 1 even when locked
          { name: 'play', z: Z.SURFACE, parallax: 1, finish: true },
        ],
        stages: [
          { name: 'ridge', paint(ctx) {
            const F = ctx.layers.far;                                   // its own px = screen px (no toLayer)
            for (let x = 0; x < W; x++) { const t = Math.round(H * (0.5 + 0.12 * valueNoise(x * 0.02, 1, 2))); F.rect(x, t, 1, H - t, INK[5]); }
          } },
          { name: 'ground', paint(ctx) { ctx.layers.play.brush({ z: Z.SURFACE, occ: 255 }).rect(0, floor, W, H - floor, INK[3]); } },
          { name: 'fire', paint(ctx) { ctx.layers.play.brush({ z: Z.PROP, occ: 0, emis: 255 }).rect(fx - 4, floor - 4, 9, 4, EMBER[2]); } },
        ] });
      app.renderer.setEnvironment(periodicEnv({                         // env.loop = T: breath, sway, drifts loop too
        palette: 'loop',
        sky: { top: [0.005, 0.006, 0.01], bottom: [0.03, 0.035, 0.05] },
        ambient: { near: [0.05, 0.055, 0.07], far: [0.14, 0.15, 0.19] },
        sun: { intensity: 0.15 }, fog: { near: [0.02, 0.022, 0.03], far: [0.05, 0.055, 0.07], start: 0.6 },
        bloom: { threshold: 0.9, intensity: 1.6 },
      }, T));
      app.setLayers(baked.layers);
    },
    time() {},                                                          // nothing to replay: render() reads r.time
    render(r) {
      const t = r.time, b = r.batch;
      const fl = 1 + 0.08 * wave(t, T, 5) + 0.04 * wave(t, T, 13, 0.3);  // whole cycles per loop
      r.addLight({ x: fx, y: floor - 10, color: EMBER_LIN, intensity: 1.5 * fl, radius: 150, kind: 'point' });
      b.style(S_POLE).rect(fx + 60, floor - 90, 2, 90, INK[2]);
      b.style(S_FLAG);
      for (let i = 0; i < 8; i++) {                                     // a flag: one column per 3 px, periodic sway
        const s = loopWind(i * 3, t, T, 1.6) * (i / 8);
        b.rect(fx + 62 + i * 3, floor - 88 + s, 3, 12, INK[6]);
      }
      r.fx.style(FX_ADD);                                               // sticky for the rest of the frame
      sparks.each(t, (i, age, r1, r2) => {
        const x = fx - 3 + r1 * 7 + Math.sin((age + r2) * 6.283) * 3, y = floor - 6 - age * 60;
        r.fx.pixel(x, y, EMBER[3], 1 - age);
      });
      const blink = cycle(t, T, 2) < 0.05 ? 1 : 0;                      // a blink twice per loop
      if (blink) r.fx.rect(fx + 100, floor - 30, 2, 2, EMBER[4], 1);
    },
  };
};

const app = await createApp({ canvas: document.getElementById('view'), width: 480, height: 270, // px:size
  scenes: { film }, initial: 'film' });
app.start();
```

Seam checklist (this loop: t 0 and t 6 byte-identical, 180 frames identical twice, seam 0.95 × the mean change):

```sh
node $S/scripts/record.mjs index.html --out s/check --seconds 6 --check          # fast, no video: t 6 == t 0, seam
node $S/scripts/record.mjs index.html --out out/loop.mp4 --seconds 6 --twice --motion --gif   # the deliverable, once
```

`--check` captures at 1×, prints the motion map's mean change and the seam, compares one extra frame at t = 6 with
t = 0, and ends with a verdict (exit 1 on FAIL):

| `SEAM` verdict | means | do |
|---|---|---|
| OK | t = T is byte-identical to t = 0, or the seam is an ordinary step (≤ the clip's 95th percentile) | nothing |
| CHECK | among the biggest steps in the clip | watch the loop point in the GIF; usually a stepped flicker |
| FAIL | bigger than any step inside the clip, or t = T is not t = 0 | find what resets or is not a whole number of cycles |

Usual causes: a cast-light flicker stepped a few times a second lands on a different step at t 0 (flicker the
emitter's own px, keep the cast light smooth or a whole number of cycles); a state that resets at the loop point
(below); a noise drift that is not a whole number of cells per loop.

**One-time events inside a seamless loop** (lights coming on, a door opening, a crowd arriving). A loop cannot hold
a change that happens once: at the seam it snaps back. Three patterns that keep the change and the seam:

| pattern | how | example |
|---|---|---|
| a rolling event | stagger the event across many instances so the total stays constant: each one runs its own cycle `cycle(t + i·T/n, T, 1)` (on for most of the loop, off briefly, at a different moment each) | strings of small lights relit one by one; windows going dark and light across a facade |
| hide the reset | the reset falls on a frame where something covers it: a passing figure, a flash, a cut, a camera move | a lamp lit behind a walker crossing in front of it at t 0 |
| show it through an actor | the state never changes; an actor ACTS it (reaches up, strikes, steps back) once per loop | a figure touching a lamp that is always lit |

**Sound for a loop or film.** A scene driven by `r.time` has no ticks to trace: give it a `score` (cues at times on
the loop, beds, a sequencer part) and `record --audio` renders it, seamless over whole loops (sound.md §9):

```js
const score = createScore({ loop: T, beds: [{ id: 'fire', gain: 0.4 }],
  cues: [{ every: T / 5, at: 0.1, play: 'hit', gain: 0.3, vary: 0.1 }, { at: 2.2, play: 'whoosh', gain: 0.6 }] });
// the scene above: return { score, camera: …, enter() { … }, time() {}, render(r) { … } };
```

`--motion` prints mean px changed per frame and the seam (last → first); a seam near 1 × the mean is invisible.
Lamps that flicker over large flat walls boil through the palette snap (measured: 5.6 % of the frame changing
every frame): keep a smooth flicker within ±5 %, or step it (≤ ±10 %) a few times per second.

**In a SEAMLESS loop (t = T equals t = 0) no simulated state: `createLife({ loop: T })` and `createWind({ loop: T })`
run every kit closed-form** (`life.md` §4); your own motion uses the `core/period.js` forms above. No
`createParticles`, springs, chains or ropes there. Games and films replayed from 0 simulate freely: use the kits.

**Films** (camera moves, shots, cuts): a camera move goes through `camera.interp`, because the camera reaches
`r.begin` before `render` runs:

```js
// A camera move in a film: createApp hands scene.camera to r.begin() BEFORE render() runs, so drive the camera from
// its interp(alpha, out) hook with the same clock the renderer gets (the seek time under __px.time / record).
function pathCameraFor(app, keys) {
  const path = createPathCamera(keys);                                   // [{ t, x, y, ease? }], smoothstep by default
  return {
    x: keys[0].x, y: keys[0].y,
    interp(alpha, out) {
      const t = app.timeOverride ?? (app.loop.frame + alpha) * STEP + app.timeOffset;
      path.at(t); out.x = path.x; out.y = path.y;
    },
  };
}
// scene: { camera: pathCameraFor(app, [{ t: 0, x: 0, y: 0 }, { t: 4, x: 640, y: 0 }, { t: 6, x: 640, y: 0 }]), time() {}, … }
// a scrolling scene: paint far layers in their own px (ctx.toLayer maps world points); run rigid.mjs on it
```

Cuts: one scene per shot, each recorded with `--from` / `--seconds`, joined with ffmpeg; or, inside one baked set, a camera path
with hard jumps between keys (two keys at nearly the same t) and drawing that picks the shot from `r.time`. A
simulated film (actors driven by ticks) needs no special code: without `scene.time`, a seek re-enters the
scene and replays round(t·60) ticks — exact, but slower for late t. Record with `--mode step` to capture the live
simulation from load instead.

## 6. Animated character

A cycle (walk, idle, attack) of one actor for a sheet, a GIF or a turnaround. View: small and square or wide enough
for the motion, e.g. `--size 160x120` for a 40–60 px actor, or a 1:1 preset scaled down. Locked camera, actor at a
fixed point, motion = f(`r.time`) with the cycle length T (a walk in place: feet move, the body does not travel; or
travel and wrap). A figure from parts: `createFigure` + `walkAt` (characters.md §3); rigs, poses, springs, gait
numbers: characters.md.

```sh
node $S/scripts/record.mjs index.html --out out/walk --seconds 1 --fps 12        # PNG frames + sheet.png + record.json
node $S/scripts/refkit.mjs sheet out/walk_strip.png out/walk/f_*.png --cols 12 --cell 160x120
node $S/scripts/record.mjs index.html --out out/walk.gif --seconds 1 --fps 25 --gif-upscale 4
# a character inside a bigger scene: crop every frame to its box from boxes() (union over the clip + 8 px)
node $S/scripts/record.mjs index.html --out out/idle.mp4 --seconds 2 --box hero --gif
node $S/scripts/record.mjs index.html --out out/wave.gif --seconds 2 --crop 260,150,96,120      # or a fixed rect
```

With `--box` / `--crop` the MP4, GIF, contact sheet and motion map are all of the crop, upscaled nearest-neighbour
(auto: MP4 shorter side ≥ 720, GIF ≤ 640 px on its longer side, so a 96 px crop becomes ×6). A walk that crosses the frame gives a wide
strip: record the cycle in place for a tight GIF.

12 fps reads as hand-timed animation, 24–30 fps as smooth motion. There is no alpha output: for a cut-out, keep the
backdrop to sky only and shoot `--view final,depth`; px whose depth view is black (sky, z 1) are background.

## 7. UI screen

Title screens, menus, inventories, HUD mock-ups, dialogue. The UI layer is drawn after the palette snap in exact
colours, on top of a lit scene: a backdrop scene (baked layers, light) plus a scene whose `drawUi` draws the kit
(framework.md §5, §10.4 for a menu overlay). Anything drawn in `drawUi` is never lit; the world behind it is.

**Panels the light reaches.** When the brief wants a fire, a lamp or a window to light the frame, the chest or the
board, the panel must be WORLD geometry: bake its frame, face and recessed slots into a layer at a prop z with occ 0,
and draw only text, icons, counts and the focus marker in `drawUi`.

```js
// in the backdrop scene's bake (a stage): a framed board with 6 × 3 recessed slots the room's lamps model
import { stampPanel, stampSlots } from './engine/pixelcore.js';
const board = { name: 'board', paint(ctx) {
  const P = ctx.layers.play;
  const face = stampPanel(P, 196, 40, 252, 150, { z: Z.PROP, frame: WOOD[6], face: WOOD[3], border: 4, lip: WOOD[1] });
  ctx.data.slots = stampSlots(P, face.x + 8, face.y + 22, 6, 3, 30, 6, { z: Z.PROP, frame: WOOD[5], face: WOOD[2] });
} };
// drawUi: icons and counts at ctx.data.slots[i] (layer px = view px with a locked camera at 0, 0); nothing else
```

- `stampPanel` gives the frame an outer lip facing out and an inner lip facing the centre, and sets the face deeper;
  a lamp to one side lights one lip and leaves the other dark. It returns the face box. `stampSlots` does the same per
  cell (1 px frame) and returns the cell boxes for `createUiHits` and icons.
- A panel left on the UI layer stays flat and unlit. If it is large, keep it MID-dark and quiet (the menu over a scene
  in the gallery is a small block of a few dark tones), never the brightest mass of the frame: a pale unlit
  parchment reads as a hole in the picture.
- **Glow on UI: stepped solid rings or real light, never low-alpha colour over dark.** `drawUi` blends after the
  palette snap, so a 30 % orange rect over a navy sky gives a grey-brown no palette tone holds (muddy). For a focus
  glow draw 1–2 solid rings in palette tones, and for light on the world add `r.addLight` at the item in `render`.
- Text measuring: `measureText(str, FONT_UI)`, and `font.wrap` / `countLines` / `textHeight` (framework.md §5).

**Layout grid.** Work on the internal grid, whole px only.

| internal size | outer margin | gutter | column | button / row height |
|---|---|---|---|---|
| 320×180 | 6–8 | 4 | 4 cols of ~73 | 11–13 |
| 480×270 | 10–16 | 6 | 6 cols of ~70 | 13–15 |
| 640×360 | 12–24 | 8 | 8 cols of ~70 | 13–17 |

Align every panel edge, text baseline and icon to that grid; one margin all round. Leave ≥ 40 % of the frame to the
lit scene unless the brief is a full-screen menu.

**Pixel fonts** (sizes in px at 1×):

| font | cap height | line advance | use |
|---|---|---|---|
| `FONT_TINY` | 5 | 7 | labels, counters, key-hint words, map names |
| `FONT_UI` | 7 (lowercase = 5 px small caps) | 10; menus 13 | body text, menu rows, buttons |
| `FONT_BOLD` | 7, 2 px stems | 11 | headings in a panel |
| `scaleFont(FONT_BOLD, 2–3)` | 14–21 | ×n | titles (whole-number scales only) |

Glyph coverage and `font.missingGlyphs()`: framework.md §5 (an uncovered character draws as a box). Read every string
at 1× before calling it done.

**Panels and tones.** `createUiTheme({ ink, fill, frame, frameLo, text, textHi, textDim, textOff, accent, … })` from
4–8 palette tones; few flat shared tones read as one picture, dozens of near-duplicates read as noise. `panel(ui, x,
y, w, h, theme.panels.window | tag | cell | strip)` (clipped corners, inner line, ornament dots), `divider`, `bar` /
`progressBar` for meters, `drawKey(ui, 'confirm', x, y, false, 1, theme)` for key caps (action names map through `theme.keyLabels`).
One accent colour, used for the focused item only.

**Icons.** An icon fills 60–75 % of its slot (18–24 px in a 30 px cell at 640×360): one silhouette per item kind, a
dark outline, 3–4 tones, read as a 1× crop. `makeIcon('..#../.#o#./#ooo#', { '#': INK, o: GOLD })` takes string art: rows split by `/`,
one character per px, `.` empty, each other character a colour from the map; `scaleIcon(icon, 2)` doubles it for a
detail panel. A grid of 14 px icons in 30 px cells reads as empty dark cells.

**States.** Every interactive element has four: idle, hover (also keyboard focus), press, disabled. Show each one at
least once in a demo. Hit regions do the bookkeeping:

```js
// a button column with pointer + keyboard states (update + drawUi of one scene; theme from createUiTheme)
const hits = createUiHits({ theme });                              // { keys: false } when a menu owns the arrows
const BUTTONS = [['play', 'PLAY'], ['opts', 'OPTIONS'], ['quit', 'QUIT']];
BUTTONS.forEach(([id], i) => hits.add(id, 180, 120 + i * 20, 120, 15));   // view px; add once for a static layout
hits.setDisabled('quit', true);
const scene = {
  update(dt, app) {
    const clicked = hits.update(app.input);                          // after input.update (createApp does that first)
    if (clicked === 'play') app.switchTo('play');
    if (hits.back) app.pop();
  },
  drawUi(ui, app) {
    for (const [id, label] of BUTTONS) { const r = hits.rect(id); drawButton(ui, r.x, r.y, r.w, r.h, label, hits.state(id), theme); }
    drawPointer(ui, app.input.pointer, theme);                       // a headless capture has no OS cursor
  },
};
```

- `hits.update` returns the id clicked this tick (released over the region it went down on, or confirm on the focus);
  `hits.state(id)` is `'idle' | 'hover' | 'press' | 'disabled'`; `hits.hover`, `hits.focus`, `hits.byKeys`.
- Arrows move the focus to the nearest region in that direction; the pointer takes the highlight whenever it moves.
- `createMenu` rows follow the pointer too: hover moves the cursor, a click selects or changes the row.
- Press = drawn 1 px lower and darker; hover = accent frame. Keep motion in whole px (a 1–2 px cursor bob, not a
  sub-pixel slide).

**Capturing a UI.** Shoot with `--hud` (the scripts add `nohud=1` otherwise). One state per still:

```sh
node $S/scripts/shot.mjs index.html --out shots/ui_hover.png --hud --input ui/hover.json --step 20 --scale 2
```

with `ui/hover.json` = `[{ "at": 0, "pointer": [240, 128] }]`. A UI demo video: a timeline that visits every state
(move over each button, press one, hover a disabled one, use the arrows, open a menu row), recorded with sound:

```sh
node $S/scripts/record.mjs index.html --out out/ui_demo.mp4 --seconds 8 --hud --input ui/demo.json --audio
```

Give the pointer 0.3–0.5 s per move and hold a press for 6–10 ticks, so each state is readable at 30 fps. Play UI
sounds on focus change and click (`app.audio.ui('ui_move')`, `'ui_select'`): `--audio` puts them in the MP4. A
screen with a mood also gets an ambience bed (`app.audio.loop('fire')`, `'wind'`; sound.md §2) under the clicks.

**Every state in one run.** `shot.mjs --at` steps one page through the timeline and writes each moment plus a sheet:

```sh
node $S/scripts/shot.mjs index.html --hud --input ui/demo.json --out shots/ui/sheet.png \
  --at idle=10 --at hover=40 --at press=52 --at disabled=80 --at open=130 --scale 2
```

`--at` honours `--box <name>`: each moment also writes `<out>_<label>_box-<name>.png` (the actor at that state).

**Timing a scripted demo** (60 ticks per second; `app.switchTo(name)` defaults):

| ticks after the switchTo call | what the screen does |
|---|---|
| 1–11 | fade out; the old scene no longer updates |
| 11 | the new scene enters (bakes) |
| 12–13 | hold on black (longer while its light freezes, at most 90 more ticks) |
| 14 | the new scene updates for the first time: input from here on reaches it |
| 14–28 | fade in; fully visible at 28 (0.47 s) |

`app.transitioning` is true until the fade-in ends. Put a click on the new screen ≥ 30 ticks after the click that
opened it.

**Several screens or scenes in one project** (a title and an inventory, two rooms): one `scenes` entry each, the first
picked from the URL so every script can open any screen directly:

```js
const app = await createApp({ canvas, width: 640, height: 360, scenes: { title, inv },
  initial: readParam(location.search, 'scene', 'title'), audio: { manifest: {} } });
```

```sh
node $S/scripts/shot.mjs 'index.html?scene=inv' --hud --out shots/inv.png --scale 2
node $S/scripts/round.mjs --scene inv --hud --anchor ui-menu-over-scene --key ui-grid   # shots/inv/: own rounds, anchor, LOG
node $S/scripts/round.mjs --scene title --hud --anchor ui-menu-over-scene
```

Alternate the screens' rounds. A UI look round always takes `--hud` (without it the round judges only the scene
behind the UI); a state reached by input takes `--input ui/state.json --step N`. A capture made elsewhere:
`round.mjs --frame <png>`.

## 8. Capturing stills: shot.mjs

```sh
node $S/scripts/shot.mjs <url> --out a.png [--view final,depth,…] [--t s | --step n] [--input steps.json] [--cam x,y] [--scale n] [--hud]
```

- Settled: the frame is re-rendered until the GI converges, then read back; same `--t` → same bytes. ≈ 0.6 s per
  shot on a hardware GPU.
- One view → `--out` exactly. Several → `final` at `--out`, every other view at `<out>_<view>.png`.
- `--params "demo=1"` (alias `--extra`) adds the app's URL params; `--env '{"sun":{"intensity":0.6}}'` shoots one
  LightEnv patch without a sheet.
- `--vary label=<JSON env patch>` or `label=<URL params>` (repeatable; `base=` = unchanged) shoots each variant to
  `<out>_<label>.png` and makes `--out` a labelled sheet (`--cols n`):
  `--vary base= --vary 'warm={"ambient":{"near":[0.12,0.08,0.05]}}' --vary 'nobloom=nopasses=bloom'`.
- `--t` seeks (`scene.time(t)`, or a replay of ticks with no input); `--step n` runs n live ticks; `--input file`
  applies a scripted-input timeline before `--step` (a game mid-jump, a hovered button).
- `--json` writes `a.json` beside `a.png` (stats + capture facts); `--page` also saves the presented page; `--live` skips
  `paused=1`; exit 3 = the page threw.
- `--box <name>` crops the first view to an actor box from the scene's `boxes()` (margin `--box-margin`, 12 px) and
  writes `a_box-<name>.png`, enlarged to ≥ 192 px tall: the moving hero, mid-jump, for a look round. `--bake` prints
  the scene's enter time and per-stage bake ms (framework.md §13).
- A page that never answers (an endless loop in a bake stage or init) is reported as "page busy for N s" with the bake
  stage and the stack, not as a missing contract (framework.md §13).
- Shared tooling: `serve.mjs --port $PX_PORT --detach` once per project (`new-project` prints the folder's stable
  port, or the next free one when that is taken); a relative URL is refused when the server on the port serves
  another folder (`PX_ANY_ROOT=1` overrides). Every `--help` prints the base URL it will use.
  `PX_TIMEOUT=<s>` puts a watchdog on any script.

## 9. Recording video: record.mjs

```sh
node $S/scripts/record.mjs <url> --out clip.mp4 --seconds 6 [--fps 30] [--upscale n | --size 1920x1080] [--gif] [--twice] [--motion | --game]
                          [--hud] [--input steps.json] [--audio] [--mode step]
```

- Frame-stepped and deterministic: per frame `__px.time(from + i / fps)` (time mode, the default) or `__px.step(60 /
  fps)` (`--mode step`; fps must divide 60), then a settled capture. Wall time does not change the result, but it adds
  up for long clips — plan for it:

  | clip | frames | capture time | per frame |
  |---|---|---|---|
  | UI-only screen 480×270, 4.8 s at 30 fps, `--audio` | 144 | 2.0 s | 14 ms |
  | a side-scroller level 480×270, 15 s at 30 fps (wide level, follow camera) | 450 | 6.2 s | 14 ms |
  | a plain four-layer scene 640×360 with a dozen live kits, 10 s at 30 fps | 300 | 8 s | 27 ms |
  | a full game 640×360, 12 000 px wide layers, 86 s at 30 fps, `--audio` | 2580 | 3.3 min | 77 ms |

  So a 60–90 s gameplay video costs 1–4 minutes of capture plus encoding. The per-frame cost grows as a game scene
  fills (36 ms early → 93 ms late in one 88 s capture), so do not scale from the first frames: `--dry-estimate`
  times frames at the start, middle and end and prints the projected total without recording (and writes
  `<out>.estimate.json`, from which `round.mjs` moves CAPTURE NOW earlier when the capture is long), and a second capture
  of the same file prints the last run's time first. During a capture it re-projects at 25 / 50 / 75 %. `--twice`
  doubles it; step mode with `--audio` adds the offline render.
- Output: `.mp4` (H.264, yuv420p, `--crf 16`), `.gif`, or a folder (PNG frames). Sidecars carry the full name:
  `clip.mp4.json` (facts + sha1 per frame), `clip.mp4.sheet.png` (contact sheet), `clip.mp4.motion.png` (`--motion`).
  ffmpeg is found on PATH or in `/opt/homebrew/bin`, `/usr/local/bin`, `/opt/local/bin`, `/usr/bin`, `/snap/bin`
  (`PX_FFMPEG=/full/path` overrides; every script that needs ffmpeg asks the same way). Without it (or with
  `PX_NO_FFMPEG=1`) the frames land in `clip.mp4.frames/` and record says where it looked.
- Upscale: nearest, integer. Default = the smallest n that brings the SHORTER side to 720 (360 → ×2, 270 → ×3, 180 → ×4; an upright 270 × 480 → ×3), never past 1920 px on the longer side;
  `--size WxH` = the largest n that fits, letterboxed to exactly WxH (480×270 → ×4 for 1920×1080). yuv420p stores
  colour per 2×2 px, so even upscales keep colour edges crisp.
- GIF: `--gif` (beside the MP4) or `--out x.gif`; palette from the clip, no dither; frame rate = `--fps`; own upscale
  `--gif-upscale n` (default keeps it ≤ 640 px on its longer side). GIF delays are whole hundredths of a second: 20, 25 or 50 fps
  are exact, 30 fps alternates 3 / 4 cs. Sizes measured on 6 s loops: busy 640×360 — GIF ×1 2.7 MB, ×2 6.8 MB,
  ×3 10.7 MB; MP4 ×3 crf 16 4.5–5 MB, ×2 crf 22 1.1 MB. Calm 480×360 — MP4 ×4 0.7 MB, GIF ×2 at 15 fps 0.7 MB.
  Calm 480×270 (§5): MP4 ×3 0.24 MB, GIF ×1 0.12 MB.
- `--twice`: records twice on fresh pages and compares every frame byte for byte (exit 1 on a mismatch); with
  `--audio` it compares the WAV too and, on a mismatch, prints how many samples differ and by how much.
- `--check`: no video, frames at 1× in a temp folder, `--motion` on, t = from + seconds compared with t = from, and
  a SEAM verdict (OK / CHECK / FAIL with the likely causes, §5). The fast loop check while working.
- `--crop x,y,w,h` (internal px) or `--box <name>` (an actor box from `boxes()`, union over the clip, `--box-margin`
  8): every output is of the crop (§6).
- `--params "demo=1&level=2"` passes the app's URL params (`--extra` is the same option; shot, rigid and node-run take
  `--params` too); `--env '<json>'` a LightEnv patch.
- The contact sheet is a thumbnail grid, its cells reduced in sRGB like a browser would; judge colour on frames.
- `--scale` is accepted as `--upscale`. The GIF keeps its own size: ≤ 640 px on its longer side unless `--gif-upscale n`.
- **`--hud`**: keep `drawUi` (HUD, menus, captions). Without it the UI is not in the video.
- **`--input steps.json`**: scripted input from frame 0 (§3, §7); implies `--mode step`.
- **`--audio`**: the sound, in the MP4 (AAC) and as `clip.mp4.wav`, rendered offline (an `OfflineAudioContext`);
  same input, same WAV. A scene with a `score` records in time mode and the score is rendered for the clip's window
  (seamless over whole loops). Otherwise the page runs muted with `?audiotrace=1`, every audio call is logged on the
  simulation clock, and `--mode step` is implied (a seek would replay sounds out of order). Needs an app with audio
  (`audio: { manifest: {} }` for synth sound). sound.md §9.
- **`--loudness -16`** (with `--audio`): measures the WAV (ffmpeg `ebur128`) and applies ONE constant gain to reach
  that integrated loudness, capped so the true peak stays ≤ −1 dBFS. A seamless loop stays seamless (a normalising
  filter that rides the level would not).

## 10. Single-file build and budgets

```sh
node $S/scripts/build-single.mjs index.html --out dist/name.html [--title t] [--embed data] [--audio] [--audio-bitrate 64k] [--exclude debug]
```

It walks the static imports from the page's module scripts, puts every module in an importmap as a `data:` URL,
inlines local CSS and classic scripts, and runs from `file://`. `--embed dir` serves those files to the app's own
`fetch('dir/…')`, decoded only when first requested (lazy). Audio is left out unless `--audio`; re-encode it with
`--audio-bitrate`. Warnings name what breaks inside a `data:` module: non-literal `import()`, `import.meta.url`,
fetches of files that were not embedded. Default size warning: 8 MB (`--budget`).

Orders of magnitude (hardware GPU; the same file on software GL in brackets); `build-single` prints the size of yours:

| build | file | ready after load | JS heap | GPU |
|---|---|---|---|---|
| a plain scene, 640×360, 4 layers 1.5 screens wide | ≈ 2.5 MB | ≈ 230 ms (350 ms) | ≈ 22 MB | ≈ 70 MB |
| §5 loop, 480×270, 2 layers | ≈ 2.5 MB | ≈ 160 ms | ≈ 9 MB | ≈ 33 MB |

A heavy single-file demo can take ~700 MB in the browser, load slowly, freeze the tab and then run slowly (base64
audio inlined up front, every scene's layers baked at load, the high light tier on a weak machine). Budgets for
anything you hand to someone else:

- **File** ≤ 8 MB; engine ≈ 2.5 MB of it (≈ 0.8 MB with direct module imports, framework.md §12). Audio is the
  usual offender: 64k MP3, lazy (`--embed` decodes on first fetch), music streamed per scene, never all decoded at
  start.
- **Load to first frame** ≤ 1 s on a laptop, ≤ 3 s on software GL. Bake only the first scene before `ready`; bake
  later scenes on entry (`bakeSceneAsync` behind a fade); `preloadPalette(name, { async: true })` before the bake.
- **Memory** ≤ 300 MB for the tab (≈ 100 MB JS heap, ≈ 150 MB GPU). Layers cost w × h × 8 bytes each: one 640×360
  screen of 4 layers ≈ 7 MB, a 10-screen level ≈ 70 MB — keep one scene's layers alive, release the previous
  scene's arrays, re-bake on return.
- **Quality** `setAutoQuality(true)` in the build (software GL ran `high` at 0.5 fps; AUTO reached `low` at ≈ 30 fps
  in 8 s). Prove it: open the built file with `harness.mjs run` (`--gpu swiftshader` for a weak machine) and read
  `performance.memory.usedJSHeapSize`, `__px.stats().gpuBytes` and a `perf` step.

## 11. Porting notes (untested)

Nothing here has been tried; these are the parts to carry and where they live.

- **The look is data + a pass order**, not WebGL: G-buffer (albedo, z byte, emissive, normal, occluder) →
  2D light (key with depth-offset shadows, GI from emissive px, frozen haze behind the play plane) → composite with
  fog by z → additive fx → bloom → palette snap with a world-anchored ordered dither between the two nearest entries →
  integer upscale. Any engine with render targets and a full-screen shader can host it.
- **Godot / Unity / other engines**: bake layers offline (`bakeScene` runs in Node: write `PixelBuf.albedo` / `aux` to
  PNGs) and import them as textures; reimplement composite + grade as one post shader; keep internal resolution and
  integer present; the palette LUT (`buildPaletteLUT` → a 64³ RGBA volume) can be exported as a 3D texture.
- **Canvas 2D** cannot run the lighting; it can show pre-rendered frames (record.mjs PNG sequences) only.
- **Keep**: fixed 1/60 s ticks, seeded rng, motion as functions of time for films, background light as a function of
  layer position (rigid), no light painted into albedo.
